<script setup lang="ts">
import { ArrowRight, Eye, Play as PlayIcon, Swords, Trophy, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import { usePeel } from '../shared/PeelCard'
import PeelCard from '../shared/PeelCard.vue'
import { unlocated, unseen } from './belief'
import { BARON, COPIES, COUNTESS, GUARD, KING, MAID, nameOfCard, PRIEST, PRINCE, PRINCESS, roleOf, ROLES } from './data'
import Desk from './Desk.vue'
import { outcome } from './explain'
import GuessSheet from './GuessSheet.vue'
import Letter from './Letter.vue'
import MiniCard from './MiniCard.vue'
import Recap from './Recap.vue'
import RoleCard from './RoleCard.vue'
import { type LoveAction, type LoveState, mustCountess, needsTarget, targetsOf, waitingFor } from './rules'
import SeatPanel from './SeatPanel.vue'

const props = defineProps<{ session: GameSession<LoveState, LoveAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
/** 观战与复盘时底部固定显示 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const seated = computed(() => props.session.mySeat !== null)
const replaying = computed(() => props.session.mode === 'replay')
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)

/** 自己摸到的那张先盖着，自己掀。总是手里的最后一张 */
const { state: peel, closed: sealed, cover, open: uncover, drop: bare } = usePeel(() => seated.value && !replaying.value && !props.session.result && !props.session.players[me.value]?.autopilot)
watch(me, bare)
/** 赢下整场：最后一手演完，信才飞出去 */
const won = useWin(() => props.session)
const sent = ref(false)
watch(won, (now) => { if (!now) sent.value = false })

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<LoveState>(props.session.state)
const animating = ref(false)
/** 台面中央正在展示的牌 */
const spot = ref<{ key: number; seat: Seat; card: number; guess: number | null; verdict: '' | 'hit' | 'miss'; note: string } | null>(null)
const duel = ref<{ key: number; a: Seat; b: Seat; mine: number | null; theirs: number | null; loser: Seat | null; open: boolean; note: string } | null>(null)
/** 只有自己看得到的弹层：神父偷看、国王换牌 */
const secret = ref<{ key: number; title: string; cards: Array<{ card: number; label: string }>; note: string } | null>(null)
const fx = ref<{ seat: Seat; kind: string } | null>(null)
const folded = ref(false)
const queue: Array<{ events: GameEvent[]; state: LoveState }> = []
let alive = true, serial = 0
let closeSecret = () => {}
onBeforeUnmount(() => { alive = false; closeSecret() })
/** 积压时加快，AI 连着走也不让人干等 */
const pace = () => (queue.length > 2 ? 0.4 : queue.length ? 0.7 : 1)
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms * pace()))
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 后台标签页里动画可能迟迟不结束，超时就继续 */
const fly = (from: Element | null, to: Element | null, duration = 380) => Promise.race([flyTo(from, to, { duration: duration * pace() }), wait(duration + 200)])
function edit(change: (s: LoveState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as LoveState; change(s); shown.value = s }
const setCount = (s: LoveState, seat: Seat, d: number) => { const p = s.players[seat]!; p.count = Math.max(0, p.count + d) }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 页面在后台或积压太多：不演了，直接到最新
    if (!document.hidden && queue.length < 5) for (const e of events) { if (!alive) return; await perform(e, state, events) }
    else bare()
    spot.value = duel.value = fx.value = null
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}
/** 某座位的手牌在屏幕上的位置：自己的是大卡，别人的是缩略。cardOf 取具体那张牌当起飞点，不带上面的标签 */
const handOf = (seat: Seat) => find(seat === me.value ? '.hand' : `[data-hand="${seat}"]`)
const cardOf = (seat: Seat, card?: number | null) => (seat === me.value ? find(`.hand [data-card="${card}"] .role-card`) ?? find('.hand .role-card') : find(`[data-hand="${seat}"] .slot:last-of-type .role-card`)) ?? handOf(seat)
const deckTop = () => find('[data-deck] .layer:last-of-type')
async function toPile(seat: Seat, card: number, how: 'drop' | 'out') {
  play('card')
  await fly(cardOf(seat, card), find(`[data-pile="${seat}"]`), 360)
  edit((s) => { const p = s.players[seat]!; const at = p.hand.indexOf(card); if (at >= 0) p.hand.splice(at, 1); setCount(s, seat, -1); p.pile.push({ card, how }); for (const row of s.known) row[seat] = null; s.shown[seat] = [] })
}

async function perform(e: GameEvent, final: LoveState, batch: GameEvent[]) {
  const mine = e.seat === props.session.mySeat && !replaying.value
  const note = (text: string) => { if (spot.value) spot.value = { ...spot.value, note: text } }
  // 我的手牌要动了、要和人比了，盖着的先亮出来
  if (e.type !== 'draw' && (mine || e.target === props.session.mySeat || e.type === 'deal' || e.type === 'round')) bare()
  switch (e.type) {
    case 'deal':
      folded.value = false
      spot.value = duel.value = null
      // 新一局：先清空桌面，再逐人发牌
      shown.value = { ...final, phase: 'play', recap: null, turn: e.starter, log: [], left: final.left + 1, players: final.players.map(() => ({ hand: [], count: 0, out: false, safe: false, pile: [] })) }
      await nextTick()
      play('slide')
      for (let i = 0; i < final.players.length; i++) {
        const seat = (e.starter + i) % final.players.length
        void fly(deckTop(), handOf(seat), 340)
        play('card')
        await wait(130)
      }
      await wait(230)
      edit((s) => { s.players.forEach((p, i) => { const hand = final.players[i]!.hand; p.count = 1; p.hand = i === e.starter ? hand.slice(0, -1) : hand }) })
      await wait(260)
      break
    case 'draw':
      spot.value = duel.value = null
      // 轮到新的人：保护到期、行动标记移过去
      if (final.phase === 'play' && final.turn === e.seat && e.from === 'deck') edit((s) => { s.turn = e.seat; s.players[e.seat]!.safe = final.players[e.seat]!.safe })
      play('card')
      await fly(e.from === 'aside' ? find('[data-aside] .role-card') : deckTop(), handOf(e.seat), 340)
      if (mine && e.card) cover()
      edit((s) => { setCount(s, e.seat, 1); if (e.card) s.players[e.seat]!.hand.push(e.card); if (e.from === 'aside') s.buried = false; else s.left = Math.max(0, s.left - 1) })
      await wait(120)
      break
    case 'play': {
      const to = e.target === null ? '' : `，目标是${e.target === e.seat ? '自己' : nameOf(e.target)}`
      play('card')
      if (mine) vibrate(10)
      const flight = fly(cardOf(e.seat, e.card), find('.mark'), 360)
      edit((s) => { const p = s.players[e.seat]!, at = p.hand.indexOf(e.card); if (at >= 0) p.hand.splice(at, 1); setCount(s, e.seat, -1) })
      await flight
      spot.value = { key: ++serial, seat: e.seat, card: e.card, guess: null, verdict: '', note: `${nameOf(e.seat)}打出${nameOfCard(e.card)}${to}` }
      play('slide')
      await wait(e.card === COUNTESS || e.card === PRINCESS ? 950 : 780)
      edit((s) => { s.players[e.seat]!.pile.push({ card: e.card, how: 'play' }) })
      break
    }
    case 'fizzle': note('其他人都被保护着，没有效果'); play('error'); await wait(900); break
    case 'shield':
      edit((s) => { s.players[e.seat]!.safe = true })
      fx.value = { seat: e.seat, kind: 'shield' }
      note(`下个回合前，没人能选${nameOf(e.seat)}`)
      play('gem')
      await wait(850)
      fx.value = null
      break
    case 'public':
      note(nameOf(e.seat) + '公开留牌' + nameOfCard(e.card))
      await wait(900)
      break
    case 'scout':
      if (mine && e.card != null) await reveal('侍女探路，牌堆顶是', [{ card: e.card, label: '' }], '仅你可见，下家将摸走这张牌')
      else { note(nameOf(e.seat) + '放弃保护并探路'); await wait(500) }
      break
    case 'guess':
      if (spot.value) spot.value = { ...spot.value, guess: e.guess, note: `猜${nameOf(e.target)}是${nameOfCard(e.guess)}${e.second ? '或' + nameOfCard(e.second) : ''}…` }
      play('tick')
      await wait(760)
      // 猜了两个角色：章要盖在真正猜中的那张上
      if (spot.value) spot.value = { ...spot.value, guess: (e.hit && e.second && batch.find((x) => x.type === 'out' && x.seat === e.target)?.card) || e.guess, verdict: e.hit ? 'hit' : 'miss', note: e.hit ? `猜中了，${nameOf(e.target)}出局` : `没猜中，${nameOf(e.target)}不是${nameOfCard(e.guess)}${e.second ? '，也不是' + nameOfCard(e.second) : ''}` }
      play(e.hit ? 'stamp' : 'pop')
      if (e.target === props.session.mySeat) vibrate(e.hit ? [20, 40, 20] : 10)
      await wait(e.hit ? 620 : 780)
      break
    case 'peek':
      fx.value = { seat: e.target, kind: 'eye' }
      play('gem', 3)
      note(`${nameOf(e.seat)}看了${nameOf(e.target)}的手牌`)
      if (e.card && mine) {
        await wait(260)
        spot.value = null
        await reveal(`${nameOf(e.target)}手里是`, [{ card: e.card, label: '' }], '只有你看得到')
      } else await wait(950)
      fx.value = null
      break
    case 'duel': {
      spot.value = null
      const result = e.loser === null ? '点数相同，都没事' : `${nameOf(e.loser)}点数小，出局`
      duel.value = { key: ++serial, a: e.seat, b: e.target, mine: e.mine, theirs: e.theirs, loser: e.loser, open: false, note: `${nameOf(e.seat)}和${nameOf(e.target)}比手牌` }
      play('slide')
      await wait(560)
      play('stamp')
      if (e.target === props.session.mySeat || mine) vibrate([12, 30, 12])
      if (duel.value) duel.value = { ...duel.value, open: true, note: result }
      await wait(e.mine && e.theirs ? 1500 : 1200)
      break
    }
    case 'drop':
      note(`${nameOf(e.seat)}弃掉${nameOfCard(e.card)}`)
      await toPile(e.seat, e.card, 'drop')
      await wait(520)
      break
    case 'swap': {
      play('slide')
      await Promise.all([fly(cardOf(e.seat), handOf(e.target), 480), fly(cardOf(e.target), handOf(e.seat), 480)])
      const other = mine ? e.target : e.seat
      if (e.gave && e.got && !replaying.value) {
        const [got, gave] = mine ? [e.got, e.gave] : [e.gave, e.got]
        edit((s) => { s.players[me.value]!.hand = [got] })
        spot.value = null
        await reveal(`你和${nameOf(other)}换了手牌`, [{ card: got, label: '换来' }, { card: gave, label: '交出' }], `${nameOf(other)}也知道你手里是${nameOfCard(got)}`)
      } else { note(`${nameOf(e.seat)}和${nameOf(e.target)}交换了手牌`); await wait(600) }
      break
    }
    case 'out':
      fx.value = { seat: e.seat, kind: 'out' }
      play('error')
      if (e.card) await toPile(e.seat, e.card, 'out')
      edit((s) => { const p = s.players[e.seat]!; p.out = true; p.safe = false; p.hand = []; p.count = 0 })
      note(e.card ? `${nameOf(e.seat)}出局，亮出${nameOfCard(e.card)}` : `${nameOf(e.seat)}失去公主，出局`)
      await wait(720)
      fx.value = null
      break
    case 'round':
      await wait(260)
      play('combo', final.phase === 'over' ? 6 : 3)
      if (final.phase === 'over') sent.value = won.value
      break
  }
}
/** 自己才能看的牌：点一下或过几秒收起 */
function reveal(title: string, cards: Array<{ card: number; label: string }>, note: string) {
  return new Promise<void>((resolve) => {
    const key = ++serial
    secret.value = { key, title, cards, note }
    const timer = setTimeout(() => closeSecret(), cards.length > 1 ? 3600 : 3000)
    closeSecret = () => { clearTimeout(timer); closeSecret = () => {}; if (secret.value?.key === key) secret.value = null; resolve() }
  })
}

// ---------------- 座位 ----------------
const rivals = computed(() => Array.from({ length: shown.value.players.length - 1 }, (_, i) => (me.value + 1 + i) % shown.value.players.length))
const seatProps = (seat: Seat) => {
  const s = shown.value
  return {
    seat, name: nameOf(seat), player: s.players[seat]!, badges: s.badges[seat]!, goal: s.goal, active: s.phase === 'play' && s.turn === seat && !props.session.result,
    known: seated.value ? s.known[me.value]![seat] : null, can: aiming.value && targets.value.includes(seat), why: aiming.value ? blockOf(seat) : '', fx: fx.value?.seat === seat ? fx.value.kind : undefined,
  }
}
function blockOf(seat: Seat) {
  if (targets.value.includes(seat)) return ''
  const p = shown.value.players[seat]!
  return p.out ? '他这一局已经出局' : p.safe ? '侍女保护着他，到他下个回合才解除' : seat === me.value ? '这张牌不能对自己用' : ''
}

// ---------------- 手牌与三步操作 ----------------
const ready = computed(() => seated.value && !replaying.value && props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result)
const acting = computed(() => ready.value && shown.value.phase === 'play')
const hand = computed(() => shown.value.players[me.value]!.hand)
const hiddenCount = computed(() => (hand.value.length ? 0 : shown.value.players[me.value]!.count))
/** 选中的是第几张；两张可能是同一种牌 */
const picked = ref<number | null>(null)
const aim = ref<Seat | null>(null)
const card = computed(() => (picked.value === null ? null : hand.value[picked.value] ?? null))
const kept = computed(() => (picked.value === null ? null : hand.value[1 - picked.value] ?? null))
const targets = computed(() => (acting.value && card.value !== null ? targetsOf(shown.value, me.value, card.value) : []))
/** 第 2 步：等着点一位玩家 */
const aiming = computed(() => targets.value.length > 0 && aim.value === null)
/** 第 3 步：等着选猜哪个角色 */
const guessing = computed(() => acting.value && card.value === GUARD && aim.value !== null)
/** 什么都不用再选，点「打出」就行 */
const armed = computed(() => acting.value && card.value !== null && !aiming.value && !guessing.value)
/** 盖着的那张还没看过，提示、记牌都当作不知道 */
const seen = computed(() => (sealed.value ? hand.value.slice(0, -1) : hand.value))
const forced = computed(() => mustCountess(seen.value))
const banned = (c: number) => forced.value && c !== COUNTESS
const reset = () => { picked.value = null; aim.value = null }
/** 点了不能打的牌：提示抖一下 */
const nudge = ref(0)
watch(() => props.session.state, () => { reset(); nudge.value = 0 })
/** 按「牌 + 第几张相同的」取 key：打出一张后，留下的那张不会重新翻一遍 */
const keyOf = (i: number) => `${hand.value[i]}-${hand.value.slice(0, i).filter((x) => x === hand.value[i]).length}`

function choose(i: number) {
  // 按在盖着的牌上只是翻开；去点另一张，就当已经看过了
  const blind = sealed.value && i === hand.value.length - 1
  uncover()
  if (blind || !acting.value) return
  if (banned(hand.value[i]!)) { play('error'); nudge.value++; return }
  if (picked.value === i) { if (armed.value) submit(); else reset(); return }
  picked.value = i
  aim.value = null
  play('tick')
  // 只有一个人可选就不用再点一次
  if (targets.value.length === 1) aim.value = targets.value[0]!
}
function target(seat: Seat) {
  if (!aiming.value || !targets.value.includes(seat)) return
  aim.value = seat
  play('tick')
  if (card.value !== GUARD) submit()
}
function submit(guess: number | null = null, second?: number, scout = false) {
  const c = card.value
  if (!acting.value || c === null) return
  const action: LoveAction = { type: 'play', card: c }
  if (aim.value !== null) action.target = aim.value
  if (guess !== null) action.guess = guess
  if (second !== undefined) action.second = second
  if (scout) action.scout = true
  props.session.dispatch(action)
  reset()
}
/** 退一步：有几个人可选就回到选人，否则重新选牌 */
function stepBack() { if (guessing.value && targets.value.length > 1) aim.value = null; else reset(); play('tick') }

const VERB: Record<number, string> = { [GUARD]: '猜谁的手牌？', [PRIEST]: '看谁的手牌？', [BARON]: '和谁比大小？', [PRINCE]: '让谁弃牌？', [KING]: '和谁交换手牌？' }
const say = computed<{ step: string; text: string }>(() => {
  const s = shown.value, plain = (text: string) => ({ step: '', text })
  if (s.phase === 'over' || props.session.result) return plain('整场结束')
  if (s.phase === 'rest') return plain(ready.value ? '看清结果后，开始下一局' : replaying.value || !seated.value ? '这一局结束' : '等其他人看完结果')
  if (!acting.value) {
    const turn = nameOf(s.turn), mine = s.players[me.value]!
    if (replaying.value || !seated.value) return plain(`第 ${s.round} 局，${turn}的回合`)
    if (s.scoutPeek?.viewer === me.value && s.scoutPeek.round === s.round && s.scoutPeek.target === s.turn)
      return plain('仅你可见，' + turn + '摸到了' + nameOfCard(s.scoutPeek.card))
    if (mine.out) return plain(`你这一局已经出局，看${turn}出牌`)
    if (s.turn === me.value) return plain(animating.value ? '正在结算…' : '等待确认…')
    return plain(mine.safe ? `侍女保护着你，等${turn}出牌` : `等${turn}出牌`)
  }
  if (sealed.value) return { step: '', text: '刚摸的牌还盖着，点一下翻开' }
  if (card.value === null) return { step: '1', text: forced.value ? '手里有国王或王子，必须打出女伯爵' : '选一张打出，另一张留在手里' }
  if (aiming.value) return { step: '2', text: `${nameOfCard(card.value)}：${VERB[card.value]}` }
  if (guessing.value) return { step: '3', text: `猜${nameOf(aim.value!)}手里是什么` }
  if (card.value === PRINCESS) return { step: '', text: '打出公主会立刻出局' }
  if (needsTarget(card.value) && !targets.value.length) return { step: '', text: `其他人都被保护着，${nameOfCard(card.value)}打出没有效果` }
  if (card.value === PRINCE && aim.value === me.value) return { step: '', text: `其他人都被保护着，只能弃掉自己的${kept.value ? nameOfCard(kept.value) : '手牌'}重摸` }
  if (aim.value !== null) return { step: '', text: `对${nameOf(aim.value)}用${nameOfCard(card.value)}${card.value === BARON && kept.value ? `，用${nameOfCard(kept.value)}去比` : ''}` }
  return { step: '', text: `${nameOfCard(card.value)}：${roleOf(card.value).text}` }
})
/** 看过我现在这张牌、还没出局的人 */
const watchers = computed(() => (seated.value && !replaying.value ? shown.value.shown[me.value]!.filter((v) => !shown.value.players[v]!.out).map((v) => ({ name: nameOf(v), card: shown.value.known[v]![me.value] })).filter((w) => w.card !== null) : []))
const seenBy = (c: number, i: number) => (hand.value.indexOf(c) === i ? watchers.value.filter((w) => w.card === c).map((w) => w.name) : [])

// ---------------- 台面与速查 ----------------
/** 复盘的全明牌视角不扣自己的手牌，只看公开的牌 */
const left = computed(() => { const s = shown.value; const table = sealed.value ? { ...s, players: s.players.map((p, i) => (i === me.value ? { ...p, hand: seen.value } : p)) } : s; return seated.value ? unlocated(table, me.value) : unseen(table, null) })
const cellTip = (c: number) => { const held = seated.value ? seen.value.filter((x) => x === c).length : 0; return `${c} ${nameOfCard(c)}，还有 ${left.value[c]} 张没露面|共 ${COPIES[c]} 张${held ? `，你手里 ${held} 张` : ''}。${roleOf(c).detail}` }
const feed = computed(() => [...shown.value.log].map((m, i) => ({ key: `${shown.value.round}-${i}`, m, text: outcome(m, nameOf) })).reverse())
const waiting = computed(() => { const list = waitingFor(shown.value); return seated.value && shown.value.ready[me.value] ? `已准备好，等${list.map(nameOf).join('、')}` : `等${list.map(nameOf).join('、')}继续` })
const canGo = computed(() => ready.value && shown.value.phase === 'rest')
const clock = () => tableNow(props.session, props.conn)
</script>

<template>
  <div ref="root" class="ll" :class="[`n${rivals.length}`, { aiming }]">
    <Desk />
    <div class="felt">
      <section class="rivals" data-tour="step-2" aria-label="对手"><SeatPanel v-for="seat in rivals" :key="seat" class="spotted" v-bind="seatProps(seat)" @pick="target(seat)" /></section>

      <section class="stock" aria-label="牌堆">
        <span class="deck" data-deck :data-tip="`牌堆还剩 ${shown.left} 张|轮到摸牌时牌堆已空，这一局就结束，比手牌大小`"><RoleCard v-for="i in Math.max(1, Math.min(3, Math.ceil(shown.left / 3)))" :key="i" class="layer" :card="null" :style="{ '--i': i - 1 }" /><b class="num">{{ shown.left }}</b></span>
        <span class="aside" data-aside data-tip="开局暗弃的一张|谁都不知道是什么。只有牌堆空了又有人被王子点到时，才会摸走它"><RoleCard v-if="shown.buried" :card="null" /><small>{{ shown.buried ? '暗弃' : '已摸走' }}</small></span>
        <span v-if="shown.open.length" class="open"><span><MiniCard v-for="(c, i) in shown.open" :key="i" :card="c" /></span><small>开局明弃</small></span>
      </section>
      <ol class="feed" aria-label="最近行动"><li v-for="f in feed" :key="f.key"><i :style="{ background: roleOf(f.m.card).tone }">{{ f.m.card }}</i><span><b>{{ nameOf(f.m.seat) }}</b>打出{{ nameOfCard(f.m.card) }}，{{ f.text }}</span></li><li v-if="!feed.length" class="quiet">第 {{ shown.round }} 局开始，还没有人出牌</li></ol>

      <section class="tracker" data-tour="step-3" aria-label="还没露面的牌">
        <small>还没<br />露面</small>
        <span v-for="r in ROLES" :key="r.id" class="cell" :class="{ spent: !left[r.id] }" :style="{ '--tone': r.tone }" :data-tip="cellTip(r.id)" data-tip-tap><span><i>{{ r.id }}</i><b class="num">×{{ Math.max(0, left[r.id]!) }}</b></span><em>{{ r.name }}</em></span>
      </section>

      <section class="bar" :class="{ turn: acting || canGo }" aria-live="polite">
        <p :key="nudge" :class="{ shake: nudge && acting && forced }"><i v-if="say.step">第 {{ say.step }} 步</i><span>{{ say.text }}</span></p>
        <div class="acts">
          <UiButton v-if="canGo" variant="primary" @click="session.dispatch({ type: 'ready' })"><PlayIcon :size="16" />下一局</UiButton>
          <UiButton v-if="folded && shown.recap" @click="folded = false"><Trophy :size="16" />看结果</UiButton>
          <template v-if="acting && card !== null">
            <UiButton @click="stepBack"><X :size="16" />取消</UiButton>
            <UiButton v-if="aiming && targets.includes(me)" @click="target(me)">选自己</UiButton>
            <UiButton v-if="armed && card === MAID && shown.scout && shown.left" size="sm" data-tip="侍女探路|放弃保护，私看下家将摸走的牌。" @click="submit(null, undefined, true)">探路</UiButton>
            <UiButton v-if="armed" :variant="card === PRINCESS ? 'danger' : 'primary'" @click="submit()">{{ card === PRINCESS ? '仍要打出' : '打出' }}</UiButton>
          </template>
        </div>
      </section>

      <SeatPanel class="self" v-bind="seatProps(me)" own @pick="target(me)" />
      <div class="hand" data-tour="step-1" :aria-label="`${nameOf(me)}的手牌，${shown.players[me]!.count} 张`">
        <button v-for="(c, i) in hand" :key="keyOf(i)" type="button" class="grip" :class="{ ready: acting && !banned(c), chosen: picked === i, dim: acting && (banned(c) || (picked !== null && picked !== i)) }" :data-card="c" :aria-pressed="picked === i" :aria-disabled="!acting || banned(c)" :aria-label="sealed && i === hand.length - 1 ? '刚摸的牌还盖着，按一下翻开' : `${c} 点${nameOfCard(c)}，${roleOf(c).detail}`" @click="choose(i)">
          <PeelCard :state="i === hand.length - 1 ? peel : 'none'" nested @open="uncover"><RoleCard :card="c" lift /><template #back><RoleCard :card="null" /></template></PeelCard>
          <span v-if="picked === i" class="stay">打出</span><span v-else-if="picked !== null" class="stay calm">留下</span>
          <span v-if="seenBy(c, i).length" class="seen" :data-tip="`${seenBy(c, i).join('、')}知道你有这张|打出或换掉它之后就安全了`"><Eye :size="13" />{{ seenBy(c, i).length > 1 ? `${seenBy(c, i).length} 人看过` : `${seenBy(c, i)[0]}看过` }}</span>
        </button>
        <span v-for="i in hiddenCount" :key="`b${i}`" class="grip"><RoleCard :card="null" /></span>
        <p v-if="!hand.length && !hiddenCount" class="none">{{ shown.players[me]!.out ? '这一局已出局' : '等待发牌' }}</p>
      </div>
      <span class="mark" aria-hidden="true" />
    </div>

    <!-- 中央展示：谁打了什么、猜了什么 -->
    <div v-if="spot" :key="spot.key" class="spot" :class="spot.verdict" aria-hidden="true">
      <div class="show"><span class="big flip"><RoleCard :card="spot.card" /></span><template v-if="spot.guess"><ArrowRight class="to" :size="26" /><span class="big flip"><RoleCard :card="spot.guess" /><b class="stampy">{{ spot.verdict === 'hit' ? '猜中' : spot.verdict === 'miss' ? '不是' : '？' }}</b></span></template></div>
      <p>{{ spot.note }}</p>
    </div>
    <!-- 男爵：两张牌对撞 -->
    <div v-if="duel" :key="`d${duel.key}`" class="spot clash" :class="{ opened: duel.open }" aria-hidden="true">
      <div class="show">
        <span class="big from-left" :class="{ beaten: duel.open && duel.loser === duel.a }"><small>{{ nameOf(duel.a) }}</small><RoleCard :key="String(duel.open && duel.mine)" :card="duel.open || seated && duel.a === me ? duel.mine : null" /></span>
        <Swords class="to" :size="30" />
        <span class="big from-right" :class="{ beaten: duel.open && duel.loser === duel.b }"><small>{{ nameOf(duel.b) }}</small><RoleCard :key="String(duel.open && duel.theirs)" :card="duel.open || seated && duel.b === me ? duel.theirs : null" /></span>
      </div>
      <p>{{ duel.note }}</p>
    </div>

    <GuessSheet v-if="guessing" :kept="shown.search?.[me] ? kept : null" :name="nameOf(aim!)" :left="left" :known="shown.known[me]![aim!] ?? null" :played="shown.players[aim!]!.pile.map((d) => d.card)" @guess="submit" @cancel="stepBack" />
    <Recap v-if="shown.recap && !folded" :key="shown.round" :s="shown" :name-of="nameOf" :can-go="canGo" :clock="clock" :waiting="waiting" @go="session.dispatch({ type: 'ready' })" @fold="folded = true" />

    <Letter v-if="won && sent" />
    <!-- 只有自己看得到的牌 -->
    <button v-if="secret" :key="`s${secret.key}`" type="button" class="secret" aria-label="看完了，收起" @click="closeSecret()">
      <span class="glow"><b>{{ secret.title }}</b><span class="pair"><span v-for="(c, i) in secret.cards" :key="i" :class="{ gave: i }"><RoleCard :card="c.card" /><small v-if="c.label">{{ c.label }}</small></span></span><em><Eye :size="14" />{{ secret.note }}，点一下收起</em></span>
    </button>
  </div>
</template>

<style scoped>
.ll { position: relative; isolation: isolate; height: 100%; overflow: hidden; container-type: size; }
i, em { font-style: normal; }
.felt { --cw: min(29cqw, 20.4cqh, 128px); --deck: 38px; position: relative; display: grid; grid-template: 'rivals rivals' auto 'feed feed' minmax(0, 1fr) 'tracker tracker' auto 'bar bar' auto 'self hand' auto 'stock hand' auto / minmax(0, 1fr) auto; gap: 7px 10px; height: 100%; padding: 4px 10px max(10px, env(safe-area-inset-bottom)); }
/* 对手少时上面有空，牌堆放回台面中间，自己的弃牌区多留一些 */
.n2 .felt { grid-template: 'rivals rivals' auto 'stock feed' minmax(0, 1fr) 'tracker tracker' auto 'bar bar' auto 'self hand' auto / minmax(0, 1fr) calc(var(--cw) * 2 + 9px); }
.n1 .felt { grid-template: 'rivals rivals' auto 'stock stock' auto 'feed feed' minmax(0, 1fr) 'tracker tracker' auto 'bar bar' auto 'self hand' auto / minmax(0, 1fr) calc(var(--cw) * 2 + 9px); }

.rivals { grid-area: rivals; display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
.n3 .rivals, .n4 .rivals, .n5 .rivals { grid-template-columns: 1fr 1fr; } .n3 .spotted:nth-child(3) { grid-column: span 2; }
.rivals > .spotted { --mini: 34px; --slot: 32px; padding: 4px 8px; }
.felt > .self { grid-area: self; --mini: 34px; }

.stock { grid-area: stock; display: flex; align-items: center; justify-content: center; gap: 12px; min-width: 0; min-height: 0; }
.deck { position: relative; flex: none; width: var(--deck); aspect-ratio: 360 / 520; margin: 4px 5px 0 0; } .layer { position: absolute; inset: 0; transform: translate(calc(var(--i) * 2px), calc(var(--i) * -2.5px)); }
.deck b { position: absolute; left: 50%; bottom: 8%; min-width: 26px; padding: 0 6px; border-radius: 9px; background: #211b16e6; color: var(--ivory); font-size: 13px; line-height: 19px; text-align: center; translate: -50% 0; }
.aside { flex: none; display: grid; justify-items: center; gap: 3px; width: calc(var(--deck) * .72); } .aside > .role-card { rotate: -9deg; } .aside small, .open small { color: var(--text); font-size: 11px; line-height: 1.3; white-space: nowrap; }
.open { flex: none; display: grid; justify-items: center; gap: 4px; --mini: 36px; } .open > span { display: flex; gap: 3px; } .open .mini { flex: none; width: var(--mini); }
.feed { grid-area: feed; display: flex; flex-direction: column; gap: 5px; width: min(420px, 100%); min-height: 0; margin: 0 auto; padding: 4px 4px 10px; overflow-y: auto; list-style: none; scrollbar-width: none; mask-image: linear-gradient(#000 calc(100% - 16px), transparent); }
.feed li { flex: none; display: flex; gap: 7px; color: var(--text); font-size: 12.5px; line-height: 1.5; } .feed li:first-child { color: var(--text-h); margin-top: auto; } .feed li:last-child { margin-bottom: auto; }
.feed i { flex: none; display: grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; color: var(--ivory); font-size: 11px; font-weight: 750; } .feed b { font-weight: 650; }
.feed .quiet { color: var(--text); }
.mark { position: absolute; left: 50%; top: 42%; width: 70px; height: 100px; translate: -50% -50%; visibility: hidden; }
/* 五位对手：第五位右边空着的半行让给最近行动 */
@container (max-width: 539.98px) { .n5 .feed { width: auto; margin: -72px 0 0 calc(50% + 3px); } .n1 .stock { gap: 18px; padding-top: 4px; } }

.tracker { grid-area: tracker; display: flex; align-items: stretch; justify-content: center; gap: 4px; }
.tracker > small { flex: none; align-self: center; width: 27px; color: var(--text); font-size: 11px; line-height: 1.35; }
.cell { flex: 1 1 0; display: grid; justify-items: center; align-content: center; min-width: 0; max-width: 92px; min-height: 42px; border: 1px solid var(--border-strong); border-bottom: 3px solid var(--tone); border-radius: 9px; background: var(--surface); }
.cell > span { display: flex; align-items: center; gap: 2px; } .cell i { display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; background: var(--tone); color: var(--ivory); font-size: 11px; font-weight: 750; line-height: 1; } .cell b { color: var(--text-h); font-size: 13px; letter-spacing: -.02em; font-weight: 750; line-height: 1.4; }
.cell em { color: var(--text-h); font-size: 11px; line-height: 1.4; white-space: nowrap; } .spent { opacity: .42; }

.bar { grid-area: bar; display: flex; align-items: center; justify-content: center; gap: 6px 10px; min-height: 46px; }
.bar p { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px 14px; border-radius: 16px; color: var(--text-h); font-size: 14px; line-height: 1.45; }
.turn p { background: var(--accent-solid); color: var(--on-accent); font-weight: 600; } .turn p i { flex: none; padding: 0 8px; border-radius: 8px; background: #fffdf733; font-size: 12px; line-height: 20px; }
.acts { flex: none; display: flex; gap: 7px; } .acts:empty { display: none; } .acts :deep(button) { padding-inline: 14px; }

.hand { grid-area: hand; display: flex; align-items: flex-end; justify-content: center; gap: 9px; min-width: calc(var(--cw) * 2 + 9px); min-height: calc(var(--cw) * 1.4445 + 8px); padding-top: 8px; }
.grip { position: relative; flex: none; width: var(--cw); padding: 0; border: 0; border-radius: 9px; background: none; cursor: default; transition: transform .28s var(--ease-spring), opacity .2s, filter .2s; }
@media (prefers-reduced-motion: no-preference) { .grip { animation: turn-up .42s var(--ease-out) backwards; } }
@keyframes turn-up { from { opacity: 0; transform: perspective(600px) rotateY(88deg) translateY(12px); } }
.grip { --peel-r: 7% / 4.9%; }
.ready { cursor: pointer; } .ready .role-card { outline: 2.5px solid var(--accent); outline-offset: 1.5px; }
.chosen { z-index: 2; transform: translateY(-5px); } .chosen .role-card { outline-width: 4px; } .dim { filter: brightness(.7) saturate(.7); }
.stay { position: absolute; left: 50%; top: -8px; padding: 0 11px; border-radius: 10px; background: var(--paint-red); color: var(--ivory); font-size: 12.5px; font-weight: 700; line-height: 21px; white-space: nowrap; box-shadow: 0 0 0 1.5px var(--ink); translate: -50% 0; } .calm { background: #6b5f52; }
.seen { position: absolute; right: -4px; bottom: 36%; display: flex; align-items: center; gap: 4px; max-width: calc(100% + 4px); padding: 0 8px; overflow: hidden; border-radius: 10px 0 0 10px; background: #2d6699; color: var(--ivory); font-size: 11px; font-weight: 600; line-height: 21px; white-space: nowrap; }
.none { align-self: center; color: var(--text); font-size: 13px; }

/* 中央展示层，不接收点击 */
.spot { --bw: min(31cqw, 21cqh, 150px); position: absolute; z-index: 15; left: 50%; top: 45%; display: grid; justify-items: center; gap: 10px; width: max-content; max-width: 96cqw; padding: 16px 20px 13px; border: 1.5px solid var(--border-strong); border-radius: 24px; background: var(--glass); box-shadow: var(--shadow-3); backdrop-filter: blur(14px); translate: -50% -50%; pointer-events: none; }
.show { display: flex; align-items: center; gap: 12px; } .to { color: var(--text-h); }
.big { position: relative; display: block; width: var(--bw); } .big small { display: block; overflow: hidden; margin-bottom: 4px; color: var(--text-h); font-size: 13px; font-weight: 650; line-height: 1.4; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.spot p { max-width: 84cqw; color: var(--text-h); font-size: 15px; font-weight: 650; line-height: 1.45; text-align: center; }
.stampy { position: absolute; left: 50%; top: 42%; padding: 0 14px; border: 3px solid currentColor; border-radius: 12px; background: #fffdf7f0; color: #6b5a4c; font-size: 21px; font-weight: 850; line-height: 36px; white-space: nowrap; translate: -50% -50%; rotate: -11deg; } .hit .stampy { color: #c03a1d; } .miss .stampy { color: #6b5f52; } .miss .show .big:last-child > .role-card { filter: grayscale(.8) brightness(.82); }
.beaten > .role-card { filter: grayscale(.75) brightness(.7); }
@media (prefers-reduced-motion: no-preference) {
  .spot { animation: come .26s var(--ease-spring) backwards; }
  .flip { animation: flip .42s var(--ease-out) backwards; } .hit .stampy, .miss .stampy { animation: thump .3s var(--ease-out); }
  .from-left { animation: ram-left .62s cubic-bezier(.6, 0, .3, 1) backwards; } .from-right { animation: ram-right .62s cubic-bezier(.6, 0, .3, 1) backwards; }
  .opened .to { animation: spark .4s var(--ease-out); } .opened .big > .role-card { animation: flip .36s var(--ease-out) backwards; }
  .beaten { animation: topple .5s .16s var(--ease-out) forwards; }
  .hit { animation: jolt .36s; }
}
@keyframes come { from { opacity: 0; transform: scale(.86); } }
@keyframes flip { from { transform: perspective(700px) rotateY(90deg); } }
@keyframes thump { from { opacity: 0; transform: scale(2.4); } }
@keyframes ram-left { 0% { opacity: 0; transform: translateX(-130%) rotate(-16deg); } 70% { opacity: 1; transform: translateX(22px) rotate(5deg); } 100% { transform: none; } }
@keyframes ram-right { 0% { opacity: 0; transform: translateX(130%) rotate(16deg); } 70% { opacity: 1; transform: translateX(-22px) rotate(-5deg); } 100% { transform: none; } }
@keyframes spark { 0% { transform: scale(2.6); color: var(--amber); } }
@keyframes topple { to { transform: translateY(9px) rotate(-7deg); } }
@keyframes jolt { 25% { transform: translateX(-8px); } 50% { transform: translateX(7px); } 75% { transform: translateX(-4px); } }

/* 神父与国王：烛光弹层，只给自己看 */
.secret { position: absolute; z-index: 25; inset: 0; display: grid; place-items: center; width: 100%; padding: 12px; border: 0; background: radial-gradient(closest-side, #8a4a35c7, #211611e6); color: var(--ivory); }
.glow { display: grid; justify-items: center; gap: 12px; } .glow > b { font-size: 17px; } .glow em { display: flex; align-items: center; gap: 6px; color: #ffe3b0; font-size: 13px; }
.pair { display: flex; align-items: flex-end; gap: 18px; } .pair > span { width: min(38cqw, 30cqh, 190px); } .pair .gave { width: min(27cqw, 21cqh, 132px); opacity: .82; } .pair small { display: block; margin-top: 6px; font-size: 13.5px; font-weight: 600; text-align: center; } .pair .role-card { box-shadow: 0 0 0 2.5px var(--gold), 0 0 38px #f6b46a99; }
@media (prefers-reduced-motion: no-preference) { .secret { animation: dusk .24s backwards; } .pair > span { animation: flip .5s .1s var(--ease-out) backwards; } .pair .role-card { animation: shimmer-glow 1.4s ease-in-out infinite alternate; } }
@keyframes dusk { from { opacity: 0; } }
@keyframes shimmer-glow { to { box-shadow: 0 0 0 2.5px #ffe9a8, 0 0 60px #f6b46acc; } }

/* 手机竖屏但很矮（复盘时底部有控制条）：全部收紧，手牌只留点数和名字 */
@container (max-width: 539.98px) and (max-height: 470px) {
  .felt { --cw: min(18cqw, 16cqh); --deck: 21px; gap: 5px 10px; padding-block: 2px 6px; } .aside small { display: none; }
  .rivals > .spotted, .felt > .self { --mini: 27px; --slot: 27px; padding: 4px 7px; } .n5 .feed { margin-top: -64px; }
  .bar { min-height: 30px; } .bar p { padding-block: 3px; }
}
/* 桌面与平板 */
@container (min-width: 700px) and (min-height: 480px) {
  .felt, .n1 .felt, .n2 .felt { --cw: min(18cqw, 25cqh, 178px); --deck: min(9cqw, 12cqh, 84px); grid-template: 'rivals rivals rivals' auto 'stock feed feed' minmax(0, 1fr) 'tracker tracker tracker' auto 'bar bar bar' auto 'self hand .' auto / minmax(0, 1fr) auto minmax(0, 1fr); gap: 12px 24px; padding: 10px 22px 20px; }
  .rivals, .n3 .rivals, .n4 .rivals, .n5 .rivals { display: flex; justify-content: center; gap: 12px; } .rivals > .spotted { --mini: 40px; --slot: 44px; flex: 0 1 330px; padding: 9px 11px; }
  .stock { flex-wrap: wrap; align-content: center; justify-content: flex-end; gap: 10px 18px; padding-right: 10px; } .open { --mini: 42px; }
  /* 和手牌一样宽：再宽就把左边的牌堆挤出去了 */
  .feed { width: calc(var(--cw) * 2 + 16px); max-width: 100%; margin: 0; font-size: 14px; } .feed li { font-size: 13.5px; }
  .tracker { gap: 7px; } .cell { min-height: 48px; } .cell i { width: 18px; height: 18px; font-size: 12px; } .cell b { font-size: 16px; } .cell em { font-size: 12.5px; } .tracker > small { width: 32px; font-size: 12.5px; }
  .bar p { padding: 8px 20px; font-size: 15.5px; }
  .felt > .self { --mini: 40px; align-self: end; justify-self: end; max-width: 330px; } .hand { gap: 16px; }
}
/* 手机横屏：左边所有人、提示与速查，右边牌堆与手牌；自己的座位接在对手后面 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .felt, .n1 .felt, .n2 .felt { --cw: min(18cqw, 47cqh, 150px); --deck: 25px; grid-template: 'rivals stock feed' 46px 'rivals hand hand' minmax(0, 1fr) 'bar hand hand' auto 'tracker hand hand' auto / minmax(0, 1fr) 62px calc(var(--cw) * 2 - 65px); gap: 5px 12px; padding-block: 2px 8px; }
  .rivals, .n1 .rivals, .n3 .rivals { --cols: 2; } .n2 .rivals, .n4 .rivals, .n5 .rivals { --cols: 3; }
  .rivals, .n3 .rivals, .n4 .rivals, .n5 .rivals { grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); align-content: start; gap: 5px; } .n3 .spotted:nth-child(3) { grid-column: auto; }
  .rivals > .spotted, .felt > .self { --mini: 28px; --slot: 28px; padding: 4px 7px; }
  .felt > .self { grid-area: rivals; justify-self: end; align-self: start; width: calc((100% - 5px) / 2); min-height: 65px; } .n2 .felt > .self, .n4 .felt > .self, .n5 .felt > .self { width: calc((100% - 10px) / 3); } .n3 .felt > .self, .n4 .felt > .self, .n5 .felt > .self { margin-top: 70px; }
  .n1 .rivals > .spotted, .n1 .felt > .self, .n2 .rivals > .spotted, .n2 .felt > .self { --mini: 36px; --slot: 38px; min-height: 92px; padding: 7px 9px; }
  .stock { gap: 8px; } .aside small, .open small { display: none; } .open { --mini: 28px; } .feed { width: 100%; padding: 0; mask-image: none; } .feed li { font-size: 11.5px; line-height: 1.4; }
  /* 对手少：最近行动放到左边的空处，右上留给牌堆和明弃的牌 */
  .n1 .felt, .n2 .felt { grid-template: 'rivals stock' 46px 'rivals hand' 47px 'feed hand' minmax(0, 1fr) 'bar hand' auto 'tracker hand' auto / minmax(0, 1fr) calc(var(--cw) * 2 + 9px); }
  .hand { align-self: end; } .bar { min-height: 42px; } .bar p { padding-block: 5px; font-size: 13.5px; }
  .spot { --bw: min(19cqw, 42cqh, 150px); top: 50%; gap: 6px; padding: 10px 18px 8px; } .spot p { font-size: 14px; } .pair > span { width: min(38cqw, 42cqh); } .pair .gave { width: min(27cqw, 32cqh); } .glow { gap: 7px; }
}
</style>
