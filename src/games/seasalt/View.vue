<script setup lang="ts">
import { Flag, Layers, Megaphone, SkipForward, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CardFan from '../shared/CardFan.vue'
import { vAnchor } from '../social/anchor'
import { kindOf, nameOf as cardName, noteOf, PAIR_EFFECT, PAIR_NAME, type PairKind, pairKind } from './data'
import Recap from './Recap.vue'
import { canEarly, canTide, tidePile, bagOf, CALL_AT, canCall, cardsOf, DRAIN_AT, isSafe, openPiles, pairsOf, pointsIn, preyOf, scoreOf, type SeaAction, type SeaState, waitingFor } from './rules'
import SeaCard from './SeaCard.vue'
import SeaMini from './SeaMini.vue'
import SeatPanel from './SeatPanel.vue'
import Shelf from './Shelf.vue'

const props = defineProps<{ session: GameSession<SeaState, SeaAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
/** 观战与复盘全明牌时，底部固定显示 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const seated = computed(() => props.session.mySeat !== null)
const replaying = computed(() => props.session.mode === 'replay')
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)

// ---------------- 演出队列：画面上的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<SeaState>(props.session.state)
const animating = ref(false)
/** 台面中央的展示：打出的对子，或只有当事人看得到的那张被偷的牌 */
const stageShow = ref<{ key: number; cards: number[]; text: string } | null>(null)
const banner = ref<{ key: number; tone: 'late' | 'halt' | 'myth'; title: string; text: string } | null>(null)
const news = ref('')
/** 这一局的结算要不要逐项播放：只有亲眼看着它结束时才播 */
const fresh = ref(false)
const folded = ref(false)
const queue: Array<{ events: GameEvent[]; state: SeaState; before: SeaState | null }> = []
let alive = true, serial = 0
onBeforeUnmount(() => { alive = false })
const pace = () => (queue.length > 3 ? 0.3 : queue.length > 1 ? 0.55 : queue.length ? 0.8 : 1)
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms * pace()))
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 动画迟迟不结束时超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, ms = 380) => Promise.race([flyTo(from, to, { duration: ms * pace() }), wait(ms + 220)])
function edit(change: (s: SeaState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as SeaState; change(s); shown.value = s }

props.session.onEvents((events, state, before) => {
  if (events.every((e) => e.type === 'ready')) return
  queue.push({ events, state, before })
  if (!animating.value) void run()
})
watch(() => props.session.state, (state) => { if (!animating.value) { shown.value = state; if (state.phase !== 'rest' && state.phase !== 'over') fresh.value = folded.value = false } })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state, before } = queue.shift()!
    if (before) shown.value = before
    // 页面在后台或积压太多：不补放，直接追上
    for (const e of events) { if (!alive) return; if (!before || document.hidden || queue.length > 5) break; await perform(e, state) }
    stageShow.value = banner.value = null
    if (events.some((e) => e.type === 'settle' || e.type === 'mermaids')) { fresh.value = !document.hidden; folded.value = false }
    shown.value = state
  }
  if (!alive) return
  news.value = ''
  animating.value = false
  shown.value = props.session.state
}

const isMe = (seat: Seat) => seat === props.session.mySeat && !replaying.value
/** 某座位手牌在屏幕上的位置；自己的可以指定到某一张 */
const handAt = (seat: Seat, card?: number | null) => (seat === me.value ? (card == null ? null : find(`.hand [data-card="${card}"]`)) ?? find('.hand') : find(`[data-hand="${seat}"]`))
const pileAt = (pile: number) => find(`[data-pile="${pile}"] .sea-card`) ?? find(`[data-pile="${pile}"] .slot`)
const deckTop = () => find('[data-deck] .sea-card') ?? find('[data-deck]')
/** 得到一张牌：只有自己的牌面会进手牌，别人的只加张数 */
function receive(s: SeaState, seat: Seat, card: number | null) { s.counts[seat]!++; if (card !== null && isMe(seat)) s.hands[seat]!.push(card) }

async function perform(e: GameEvent, final: SeaState) {
  const who = e.seat === undefined ? '' : nameOf(e.seat), mine = e.seat !== undefined && isMe(e.seat)
  switch (e.type) {
    case 'deal': {
      const [a, b] = final.piles as [number[], number[]]
      folded.value = fresh.value = false
      shown.value = { ...final, piles: [[], []], left: final.left + 2 }
      news.value = `第 ${final.round} 局，${nameOf(e.starter)}先手`
      await nextTick()
      play('slide')
      for (const [i, pile] of [a, b].entries()) { await fly(deckTop(), pileAt(i), 340); play('card'); edit((s) => { s.piles[i] = pile; s.left-- }) }
      await wait(200)
      break
    }
    case 'draw':
      play('card')
      news.value = mine ? '摸到两张，留下 1 张' : `${who}摸了 2 张，正在挑`
      edit((s) => { s.phase = 'choose'; s.drawn = e.cards ?? []; s.left -= 2 })
      await wait(320)
      break
    case 'keep': {
      news.value = `${who}留下 1 张，弃掉${cardName(e.drop)}`
      play('card')
      // 只飞牌面：外面的按钮带着说明文字，离开容器后宽度也会丢
      const tray = [...(root.value?.querySelectorAll('.tray .sea-card') ?? [])], kept = find(`.tray [data-drawn="${e.card}"] .sea-card`) ?? tray[0] ?? null, dropped = find(`.tray [data-drawn="${e.drop}"] .sea-card`) ?? tray[1] ?? null
      await Promise.all([fly(kept, handAt(e.seat), 360), fly(dropped, pileAt(e.pile), 340)])
      edit((s) => { s.phase = 'act'; s.drawn = []; s.piles[e.pile]!.push(e.drop); receive(s, e.seat, e.card) })
      await wait(180)
      break
    }
    case 'take':
    case 'dig':
      news.value = e.type === 'dig' ? `${who}从弃牌堆挑走${cardName(e.card)}` : `${who}拿走${cardName(e.card)}`
      if (e.type === 'dig' && !mine) { stageShow.value = { key: ++serial, cards: [e.card], text: news.value }; await wait(700); stageShow.value = null }
      play('card')
      await fly(pileAt(e.pile), handAt(e.seat), 400)
      edit((s) => { const pile = s.piles[e.pile]!; pile.splice(pile.indexOf(e.card), 1); s.phase = 'act'; receive(s, e.seat, e.card) })
      await wait(180)
      break
    case 'gain':
      news.value = e.via === 'fish' ? `${who}靠鱼对摸 1 张` : `${who}摸走牌堆最后 1 张`
      play('card')
      await fly(deckTop(), handAt(e.seat), 400)
      edit((s) => { s.left--; s.phase = 'act'; receive(s, e.seat, e.card) })
      await wait(160)
      break
    case 'pair': {
      const kind = e.kind as PairKind
      news.value = `${who}打出${PAIR_NAME[kind]}${e.target === null ? '' : `，目标是${nameOf(e.target)}`}`
      stageShow.value = { key: ++serial, cards: e.cards, text: `${news.value}：${PAIR_EFFECT[kind]}` }
      play('combo', 3)
      if (mine) vibrate(10)
      edit((s) => { const hand = s.hands[e.seat]!; for (const c of e.cards) { const at = hand.indexOf(c); if (at >= 0) hand.splice(at, 1) } s.counts[e.seat]! -= 2; s.table[e.seat]!.push(e.cards) })
      await wait(1000)
      stageShow.value = null
      break
    }
    case 'fizzle': news.value = '没有牌可拿，效果没用上'; play('pop'); await wait(500); break
    case 'again': news.value = `${who}再进行一个回合`; play('slide'); await wait(420); break
    case 'steal': {
      const involved = mine || isMe(e.target)
      news.value = `${who}从${nameOf(e.target)}手里偷走 1 张`
      play('slide')
      await fly(handAt(e.target, e.card), handAt(e.seat), 480)
      edit((s) => {
        s.counts[e.target]!--
        const hand = s.hands[e.target]!, at = hand.indexOf(e.card)
        if (at >= 0) hand.splice(at, 1)
        receive(s, e.seat, e.card)
      })
      if (involved && e.card !== null) {
        stageShow.value = { key: ++serial, cards: [e.card], text: mine ? `你偷到${cardName(e.card)}` : `${who}偷走了你的${cardName(e.card)}` }
        if (!mine) vibrate([20, 40, 20])
        await wait(1400)
        stageShow.value = null
      } else await wait(240)
      break
    }
    case 'call':
      news.value = `${who}喊了${e.call === 'last' ? '最后机会' : '立刻停'}`
      if (e.call === 'last') {
        edit((s) => { s.call = 'last'; s.caller = e.seat; s.queue = final.queue; if (e.cards) { s.hands[e.seat] = e.cards } })
        banner.value = { key: ++serial, tone: 'late', title: e.early ? '抢先喊停，平手算输' : '最后机会！', text: `${who}亮出手牌，其他人各再走一个回合，走完也亮牌` }
      } else banner.value = { key: ++serial, tone: 'halt', title: '立刻停！', text: `${who}喊停，所有人马上比牌面分` }
      play('alarm')
      vibrate([30, 40, 30])
      await wait(e.call === 'last' ? 1900 : 1300)
      banner.value = null
      break
    // 只有最后机会里走完的人才亮牌
    case 'end':
      if (!e.cards) break
      news.value = `${who}走完最后一个回合，亮出手牌`
      edit((s) => { s.hands[e.seat] = e.cards; s.queue = s.queue.filter((seat) => seat !== e.seat) })
      play('card')
      await wait(700)
      break
    case 'mermaids':
      banner.value = { key: ++serial, tone: 'myth', title: '四张美人鱼！', text: `${who}直接赢得整场` }
      play('success')
      await wait(1900)
      banner.value = null
      break
    case 'settle': await wait(320); break
  }
}

// ---------------- 局面 ----------------
const rivals = computed(() => { const n = shown.value.totals.length; return Array.from({ length: n - 1 }, (_, i) => (me.value + 1 + i) % n) })
const resting = computed(() => shown.value.phase === 'rest' || shown.value.phase === 'over')
const hand = computed(() => [...shown.value.hands[me.value]!].sort((a, b) => a - b))
const hidden = computed(() => !hand.value.length && shown.value.counts[me.value]! > 0)
/** CardFan 用字符串编号；看不到手牌时给一排牌背 */
const fan = computed(() => (hidden.value ? Array.from({ length: shown.value.counts[me.value]! }, (_, i) => `x${i}`) : hand.value.map(String)))
const score = computed(() => scoreOf(cardsOf(shown.value, me.value)))
const laid = computed(() => {
  const map = new Map<PairKind, number[][]>()
  for (const p of shown.value.table[me.value]!) { const kind = pairKind(p[0]!, p[1]!)!; map.set(kind, [...(map.get(kind) ?? []), p]) }
  return [...map].map(([kind, list]) => ({ kind, list }))
})
const seatProps = (seat: Seat) => {
  const s = shown.value
  return {
    seat, name: nameOf(seat), total: s.totals[seat]!, goal: s.goal, count: s.counts[seat]!, hand: s.hands[seat]!, pairs: s.table[seat]!, known: seated.value ? s.known[me.value]![seat]! : [],
    active: !resting.value && s.turn === seat, caller: s.call === 'last' && s.caller === seat, due: s.call === 'last' && s.queue.includes(seat) && s.turn !== seat, can: aiming.value && prey.value.includes(seat), why: aiming.value ? blockOf(seat) : '',
  }
}

// ---------------- 操作 ----------------
const ready = computed(() => seated.value && !replaying.value && props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result)
const phase = computed(() => (ready.value ? shown.value.phase : null))
/** 摸 2 选 1 时想留下的那张 */
const chosen = ref<number | null>(null)
/** 已经选好泳者和鲨鱼，等着点一名对手 */
const aim = ref<number[] | null>(null)
const picked = ref<string[]>([])
const peeking = ref(false)
const oops = ref('')
function reset() { chosen.value = null; aim.value = null; picked.value = []; oops.value = '' }
watch(() => props.session.state, () => { reset(); peeking.value = false })
function send(action: SeaAction) { play('pop'); vibrate(10); reset(); props.session.dispatch(action) }
function refuse(reason: string) { oops.value = reason; play('error') }

const pairs = computed(() => (phase.value === 'act' ? pairsOf(hand.value) : []))
/** 能凑成对子的牌全部发亮，包括还没轮到自己的时候 */
const matched = computed(() => new Set(hand.value.filter((a) => hand.value.some((b) => pairKind(a, b)))))
const prey = computed(() => preyOf(shown.value, me.value))
const aiming = computed(() => phase.value === 'act' && aim.value !== null)
const legal = computed(() => openPiles(shown.value))
const early = computed(() => phase.value === 'act' && canEarly(shown.value, me.value))
const callable = computed(() => phase.value === 'act' && canCall(shown.value, me.value))
function blockOf(seat: Seat) { return prey.value.includes(seat) ? '' : seat === shown.value.caller ? '喊了最后机会，手牌不能再被偷' : isSafe(shown.value, seat) ? '走完了最后一个回合，手牌不能再被偷' : '手里没有牌' }

function draw() {
  if (phase.value === 'draw') { if (shown.value.left) send({ type: 'draw' }); else refuse('牌堆已经空了，拿弃牌堆顶的牌'); return }
  if (phase.value) refuse(phase.value === 'choose' ? '先从摸到的两张里留 1 张' : '这个回合已经拿过牌了')
}
function tapPile(i: number) {
  if (phase.value === 'choose') {
    if (chosen.value === null) return refuse('先点一张想留下的牌')
    if (!legal.value.includes(i)) return refuse('有空的弃牌堆时，必须先放到空堆')
    return send({ type: 'keep', card: chosen.value, pile: i })
  }
  if (phase.value === 'draw') return shown.value.piles[i]!.length ? send({ type: 'take', pile: i }) : refuse('这个弃牌堆是空的')
  if (phase.value) return refuse('这个回合已经拿过牌了')
  if (!animating.value) peeking.value = true
}
function choose(card: number | null) { if (phase.value !== 'choose' || card === null) return; chosen.value = chosen.value === card ? null : card; oops.value = ''; play('tick') }
function playPair(cards: number[]) {
  if (phase.value !== 'act') return
  if (pairKind(cards[0]!, cards[1]!) !== 'hunt') return send({ type: 'pair', cards })
  if (prey.value.length < 2) return send({ type: 'pair', cards, target: prey.value[0] ?? null })
  aim.value = cards
  oops.value = ''
  play('tick')
}
/** 再点一次选中的手牌：和配得上的那张一起打出 */
function confirmCard(id: string) {
  const card = Number(id), mate = hand.value.find((c) => pairKind(card, c))
  if (mate === undefined) return refuse(`${cardName(card)}现在凑不成对子`)
  if (phase.value !== 'act') return refuse(ready.value ? '先拿一张牌，再打对子' : '轮到你时才能打出')
  playPair(kindOf(card) === 'shark' ? [mate, card] : [card, mate])
}
/** 选中的牌和它的搭档都抬亮 */
const partner = computed(() => { const c = picked.value[0]; return c === undefined || c.startsWith('x') ? null : hand.value.find((x) => pairKind(Number(c), x)) ?? null })
const gainOf = (card: number) => { const mine = cardsOf(shown.value, me.value); return pointsIn(bagOf([...mine, card])) - pointsIn(bagOf(mine)) }
const SHORT: Record<PairKind, string> = { crab: '翻弃牌堆挑 1 张', boat: '再走一个回合', fish: '摸牌堆顶 1 张', hunt: '随机偷 1 张' }
/** 打出去也没有效果时，按钮上直接写明 */
const idle = (kind: PairKind) => { const s = shown.value, any = s.piles.some((p) => p.length); return kind === 'crab' ? (any ? '' : '弃牌堆是空的') : kind === 'fish' ? (s.left ? '' : '牌堆空了') : kind === 'hunt' ? (prey.value.length ? '' : '没有能偷的人') : '' }

const tip = computed(() => {
  const s = shown.value
  if (oops.value) return oops.value
  if (animating.value) return news.value || '正在进行'
  if (s.phase === 'over') return '对局结束'
  if (s.phase === 'rest') return `第 ${s.round} 局结束`
  if (replaying.value) return `第 ${s.round} 局，轮到${nameOf(s.turn)}${s.call === 'last' ? '，最后机会进行中' : ''}`
  if (props.session.busy) return '正在提交'
  const note = picked.value[0] && !picked.value[0].startsWith('x') ? Number(picked.value[0]) : null
  if (note !== null) return `${cardName(note)}：${noteOf(kindOf(note))}${phase.value === 'act' && partner.value !== null ? '。再点一次打出' : ''}`
  if (!ready.value) return `等${nameOf(s.turn)}${s.phase === 'draw' ? '拿牌' : s.phase === 'choose' ? '挑牌' : s.phase === 'dig' ? '翻弃牌堆' : '决定下一步'}${s.call === 'last' && seated.value && s.queue.includes(me.value) ? '，你还有最后一个回合' : ''}`
  switch (s.phase) {
    case 'draw': return !s.left ? '牌堆空了，拿走一个弃牌堆顶的牌' : s.left === 1 ? `点牌堆摸走最后 1 张${s.piles.some((p) => p.length) ? '，或者点弃牌堆拿走顶上那张' : ''}` : s.piles.some((p) => p.length) ? '点牌堆摸 2 张留 1 张，或者点弃牌堆拿走顶上那张' : '点牌堆摸 2 张，留 1 张'
    case 'choose': return chosen.value === null ? '点一张想留下的牌' : legal.value.length === 1 ? '另一张必须先放到空的弃牌堆，点一下它' : '点一个弃牌堆，放下另一张'
    case 'dig': return '从弃牌堆里挑 1 张拿走'
    default:
      if (aiming.value) return '点一名对手，随机偷他 1 张'
      if (early.value) return '6 分可抢先喊最后机会，平手算输'
      if (callable.value) return `牌面 ${score.value.points} 分，可以喊停，也可以${pairs.value.length ? '打对子或' : ''}继续`
      return pairs.value.length ? '可以打出对子，或者结束回合' : s.call ? '最后一个回合，没有别的事就结束' : `没有对子可打，牌面不到 ${CALL_AT} 分，结束回合`
  }
})
/** 操作区没有按钮时写什么 */
const idleText = computed(() => {
  const s = shown.value
  if (!seated.value || replaying.value || resting.value) return ''
  if (s.call === 'last' && s.caller === me.value) return '你已经亮出手牌，等其他人走完最后一个回合'
  if (s.call === 'last' && !s.queue.includes(me.value)) return '你走完了，手牌已经亮出，不会再被偷，等着比分'
  return matched.value.size ? '发亮的牌能凑成对子，拿牌之后就能在这里打出' : '拿牌之后，在这里打对子、喊停或结束回合'
})
const status = computed(() => {
  const s = shown.value
  if (s.call === 'last' && !resting.value) return { tone: 'late', text: `最后机会，还有 ${s.queue.length} 人要走` }
  if (!s.left && !resting.value) return { tone: 'late', text: s.voids + 1 >= DRAIN_AT ? '牌堆空了，没人喊停就按牌面分结算' : '牌堆空了，没人喊停就作废' }
  return s.voids ? { tone: '', text: `连续作废 ${s.voids} 局` } : null
})
const showRecap = computed(() => resting.value && !!shown.value.recap && !animating.value && !folded.value)
const canGo = computed(() => ready.value && shown.value.phase === 'rest')
const waiting = computed(() => { const list = waitingFor(shown.value); return replaying.value ? '下一步开始新的一局' : `等${list.map(nameOf).join('、')}确认` })
const clock = () => tableNow(props.session, props.conn)
</script>

<template>
  <div ref="root" class="sea">
    <div class="layout" :class="{ calling: callable, quiet: !seated || replaying }">
      <section class="rivals" aria-label="对手">
        <div v-for="seat in rivals" :key="seat" v-anchor.main="session.players[seat]?.id" class="chair"><SeatPanel v-bind="seatProps(seat)" @pick="aim && send({ type: 'pair', cards: aim, target: seat })" /></div>
      </section>

      <section class="bay" aria-label="牌堆与弃牌堆">
        <svg class="waves" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 0h400v200H0Z" class="z0" /><path d="M0 0h170L70 90 0 60Z" class="z1" /><path d="M400 0H250l80 80 70-20Z" class="z1" /><path d="M0 112 60 92l70 24 70-26 74 26 66-22 60 20v86H0Z" class="z2" /><path d="m60 92 70 24-60 24Zm140-2 74 26-70 22Zm140 4 60 20v26Z" class="z3" />
          <path d="M0 152l50-18 80 26 76-24 70 24 74-26 50 18v48H0Z" class="z3" /><path d="m50 134 80 26-90 40H0v-48Zm156 2 70 24-60 40h-90Zm144-2 50 18v48h-70Z" class="z4" />
        </svg>
        <div class="info"><span class="chip-round">第 {{ shown.round }} 局<small>{{ shown.goal }} 分获胜</small></span><span v-if="shown.options.xTide && !status" class="chip-round" data-table-keep data-tip-tap tabindex="0" data-tip="双堆赶潮|两堆有牌时，从潮标堆开始各拿一张，直接结束回合，每局全桌一次。">{{ shown.tideUsed ? '潮已过' : tidePile(shown) ? '右潮' : '左潮' }}</span><span v-if="status" class="status" :class="status.tone" role="status">{{ status.text }}</span>
          <button type="button" class="peek" aria-label="翻看弃牌堆" @click="peeking = true"><Layers :size="16" /><span>看弃牌</span></button></div>
        <div class="stock" :class="{ choosing: shown.phase === 'choose' }" data-tour="step-1">
          <button type="button" class="heap deck" data-deck :class="{ hot: phase === 'draw' && shown.left, empty: !shown.left }" :aria-label="`牌堆，剩 ${shown.left} 张${phase === 'draw' && shown.left ? shown.left === 1 ? '，点一下摸走' : '，点一下摸 2 张' : ''}`" @click="draw">
            <span class="slot"><SeaCard v-if="shown.left" lift /><em v-else>空</em></span><small>牌堆 {{ shown.left }}</small>
          </button>
          <div v-if="shown.phase === 'choose'" class="tray" role="group" aria-label="摸到的两张">
            <template v-if="shown.drawn.length"><button v-for="c in shown.drawn" :key="c" type="button" class="heap" :class="{ hot: phase === 'choose' && chosen === null }" :data-drawn="c" :aria-pressed="chosen === c" @click="choose(c)"><span class="slot"><SeaCard :card="c" lift :picked="chosen === c" :dim="chosen !== null && chosen !== c" /></span><small>{{ chosen === null ? gainOf(c) ? `留下 +${gainOf(c)}` : '留下' : chosen === c ? '留下' : '弃掉' }}</small></button></template>
            <template v-else><span v-for="n in 2" :key="n" class="heap" data-drawn><span class="slot"><SeaCard /></span><small>{{ nameOf(shown.turn) }}挑牌</small></span></template>
          </div>
          <button v-for="(pile, i) in shown.piles" :key="i" type="button" class="heap" :data-pile="i" :class="{ hot: (phase === 'draw' && pile.length) || (phase === 'choose' && chosen !== null && legal.includes(i)), empty: !pile.length }" :aria-label="`${i ? '右边' : '左边'}的弃牌堆，${pile.length ? `${pile.length} 张，顶上是${cardName(pile.at(-1)!)}` : '空的'}`" @click="tapPile(i)">
            <span class="slot"><SeaCard v-if="pile.length" :key="pile.at(-1)" :card="pile.at(-1)" lift /><em v-else>空</em></span><small>{{ phase === 'choose' && chosen !== null && legal.includes(i) ? '放这里' : `${tidePile(shown) === i ? '潮' : '弃牌'} ${pile.length}` }}</small>
          </button>
        </div>
        <Transition name="fade"><div v-if="stageShow" :key="stageShow.key" class="show" :class="{ duo: stageShow.cards.length > 1 }" role="status"><div class="faces"><SeaCard v-for="c in stageShow.cards" :key="c" :card="c" plain /><i v-if="stageShow.cards.length > 1" class="gleam" /></div><p>{{ stageShow.text }}</p></div></Transition>
      </section>

      <p class="tip" :class="{ mine: ready, bad: oops }" aria-live="polite">{{ tip }}</p>

      <section class="sum" aria-label="我的得分">
        <div class="now"><small>{{ hidden ? '桌面对子' : '当前牌面分' }}</small><b class="num"><RollingNumber :key="me" :value="score.points" /></b><FloatingDelta :key="`d${me}`" class="rise" :value="score.points" /></div>
        <div class="lines">
          <span v-for="l in score.lines" :key="l.label" class="line" :class="l.group" :data-tip="`${l.label} ${l.points} 分|${l.detail}`">{{ l.label }}<small>{{ l.detail }}</small><b>{{ l.points }}</b></span>
          <span v-if="score.bonus && !hidden" class="line extra" data-tip="花色奖励|最多的那种颜色有几张就是几分，美人鱼算白色，只在喊了最后机会时才计">花色奖励<small>{{ score.bonusColor }} {{ score.bonus }} 张</small><b>({{ score.bonus }})</b></span>
          <span v-if="!score.lines.length" class="line">{{ hidden ? '手牌看不到' : '还没有得分的牌' }}</span>
        </div>
        <div class="mine-row">
          <span class="laid" :data-table="me"><span v-for="g in laid" :key="g.kind" class="stack" :data-tip="`${PAIR_NAME[g.kind]} ${g.list.length} 对|已经打出，${g.list.map((p) => p.map(cardName).join('、')).join('；')}`"><SeaMini :card="g.list[0]![0]!" /><SeaMini class="second" :card="g.list[0]![1]!" /><i v-if="g.list.length > 1">×{{ g.list.length }}</i></span><em v-if="!laid.length">还没打出对子</em></span>
          <span class="goal"><span>累计 <b><RollingNumber :key="me" :value="shown.totals[me]!" /></b>/{{ shown.goal }}</span><i class="track" aria-hidden="true"><i :style="{ width: `${Math.min(100, (shown.totals[me]! / shown.goal) * 100)}%` }" /></i></span>
        </div>
      </section>

      <section class="deeds" data-tour="step-3" aria-label="操作">
        <template v-if="aiming"><p class="idle">选一名发亮的对手</p><button type="button" class="act end" @click="reset(); play('slide')"><X :size="17" /><b>取消</b></button></template>
        <template v-else-if="phase === 'act'">
          <div v-if="early" class="calls"><button type="button" class="call late" data-call="last" @click="send({ type: 'last' })"><b>6 分抢先喊停</b><span>最后机会，平手算输</span></button></div>
          <div v-else-if="callable" class="calls">
            <button type="button" class="call halt" data-call="stop" @click="send({ type: 'stop' })"><b><Flag :size="15" />立刻停</b><span class="full">马上结束，所有人得牌面分，你得 {{ score.points }} 分</span><span class="brief">都得牌面分，你得 {{ score.points }}</span></button>
            <button type="button" class="call late" data-call="last" @click="send({ type: 'last' })"><b><Megaphone :size="15" />最后机会</b><span class="full">别人各再走一回合。没人超过你得 {{ score.points + score.bonus }} 分，否则只得 {{ score.bonus }} 分</span><span class="brief">再走一圈，没输得 {{ score.points + score.bonus }}，输了得 {{ score.bonus }}</span></button>
          </div>
          <div class="acts">
            <button v-for="p in pairs" :key="p.kind" type="button" class="act pair" :data-pair="p.kind" :data-tip="`${PAIR_NAME[p.kind]}|${PAIR_EFFECT[p.kind]}。打出后分数不变，也不会再被偷`" @click="playPair(p.cards)"><b>{{ PAIR_NAME[p.kind] }}</b><span>{{ idle(p.kind) || SHORT[p.kind] }}</span></button>
            <button type="button" class="act end" data-end @click="send({ type: 'end' })"><SkipForward :size="17" /><b>结束回合</b></button>
          </div>
        </template>
        <button v-else-if="phase === 'draw' && canTide(shown)" type="button" class="act pair" data-tide @click="send({ type: 'take', pile: tidePile(shown), tide: true })"><b>赶潮并结束</b><span>{{ shown.piles.map(p => cardName(p.at(-1)!)).join(' + ') }}</span></button>
        <p v-else class="idle">{{ idleText }}</p>
      </section>

      <section v-anchor.main="session.players[me]?.id" class="hand" data-tour="step-2" aria-label="手牌">
        <CardFan v-if="fan.length" v-model="picked" :cards="fan" :disabled="hidden || !seated || replaying" :size="108" :min-gap="26" :label-of="(c) => (hidden ? '看不到的手牌' : `${cardName(Number(c))}${matched.has(Number(c)) ? '，能凑成对子' : ''}`)" @confirm="confirmCard">
          <template #card="{ card, selected }"><SeaCard :card="card.startsWith('x') ? null : Number(card)" lift plain :glow="matched.has(Number(card)) && !resting" :picked="selected || partner === Number(card)" /></template>
        </CardFan>
        <p v-else class="bare">{{ shown.counts[me] ? '' : '手里还没有牌' }}</p>
      </section>
    </div>

    <Shelf v-if="phase === 'dig' || peeking" :piles="shown.piles" :dig="phase === 'dig'" :gain-of="gainOf" @take="(card) => send({ type: 'dig', card })" @close="peeking = false" />
    <Transition name="wave"><div v-if="banner" :key="banner.key" class="banner" :class="banner.tone" role="alert"><p><b>{{ banner.title }}</b><span>{{ banner.text }}</span></p></div></Transition>
    <Recap v-if="showRecap" :key="shown.round" :s="shown" :name-of="nameOf" :animate="fresh" :can-go="canGo" :clock="clock" :waiting="waiting" @go="send({ type: 'ready' })" @fold="folded = true" />
    <button v-if="resting && folded" type="button" class="unfold" @click="folded = false">查看本局结算</button>
  </div>
</template>

<style scoped>
.sea { --z0: #e2eae2; --z1: #f1f2e6; --z2: #c0d6d4; --z3: #a8c7ca; --z4: #90b5be; --panel: color-mix(in srgb, var(--surface) 90%, transparent); position: relative; height: 100%; overflow: hidden; container: sea / size; }
:global([data-theme='dark'] .sea) { --z0: #253231; --z1: #2d3c39; --z2: #2f494b; --z3: #365659; --z4: #3f666a; }
.layout { display: grid; grid-template: 'rivals' auto 'bay' minmax(84px, 1fr) 'tip' auto 'sum' auto 'deeds' auto 'hand' auto / minmax(0, 1fr); gap: 7px; height: 100%; padding: 4px 12px max(8px, env(safe-area-inset-bottom)); overflow: hidden auto; }
.num { font-variant-numeric: tabular-nums; }

.rivals { grid-area: rivals; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; } .chair { min-width: 0; }

/* ---- 海湾：牌堆与弃牌堆 ---- */
.bay { grid-area: bay; position: relative; min-height: 0; overflow: hidden; border: 1.500px solid var(--ink); border-radius: 18px; container-type: size; }
/* 海面是几张折过的水彩纸，每道折缝都有淡墨细线 */
.waves { position: absolute; inset: 0; width: 100%; height: 100%; } .waves path { stroke: #211b16; stroke-opacity: .2; stroke-width: 1; stroke-linejoin: round; vector-effect: non-scaling-stroke; } .z0 { fill: var(--z0); } .z1 { fill: var(--z1); } .z2 { fill: var(--z2); } .z3 { fill: var(--z3); } .z4 { fill: var(--z4); }
.info { position: absolute; z-index: 2; inset: 6px 8px auto; display: flex; align-items: flex-start; gap: 8px; pointer-events: none; }
.chip-round, .status, .peek { display: inline-flex; align-items: center; gap: 6px; min-height: 26px; padding: 0 10px; border-radius: 9px; background: var(--panel); box-shadow: 0 1.500px 0 #211b1633; color: var(--text-h); font-size: 12.500px; font-weight: 600; white-space: nowrap; } .chip-round small { color: var(--text); font-size: 11.500px; font-weight: 500; }
.status { overflow: hidden; text-overflow: ellipsis; } .late.status { background: #b84c18; color: var(--ivory); }
.peek { min-height: 40px; margin-left: auto; border: 1.500px solid var(--border-strong); pointer-events: auto; }
.stock { position: relative; display: flex; align-items: center; justify-content: center; gap: clamp(10px, 3.500cqw, 34px); height: 100%; padding-top: 34px; --cw: min(21cqw, (100cqh - 72px) * 8 / 11, 122px); }
.heap { flex: none; display: grid; justify-items: center; gap: 4px; padding: 0; border: 0; background: none; color: var(--text-h); font: inherit; cursor: default; } button.heap { cursor: pointer; }
.slot { position: relative; display: block; width: var(--cw); aspect-ratio: 8 / 11; border-radius: 8px; }
.empty .slot { display: grid; place-items: center; border: 2px dashed color-mix(in srgb, var(--text-h) 38%, transparent); background: color-mix(in srgb, var(--surface) 40%, transparent); } .slot em { font-size: 13px; font-style: normal; font-weight: 600; }
.heap small { padding: 0 8px; border-radius: 7px; background: var(--panel); color: var(--text-h); font-size: 11.500px; font-weight: 600; line-height: 19px; white-space: nowrap; }
.deck .slot::before, .deck .slot::after { content: ''; position: absolute; inset: 0; border-radius: 8px; border: 1px solid #211b1699; background: #d6cab4; } .deck .slot::before { transform: translate(4px, 4px); } .deck .slot::after { transform: translate(2px, 2px); background: #efe5d0; } .deck .sea-card { z-index: 1; } .deck.empty .slot::before, .deck.empty .slot::after { display: none; }
.hot .slot { box-shadow: 0 0 0 3px #f0b429; } .hot small { background: #f3c04a; color: #3a2600; }
@media (prefers-reduced-motion: no-preference) { .hot .slot { animation: lure 1.2s ease-in-out infinite alternate; } }
@keyframes lure { from { box-shadow: 0 0 0 2px #f0b429; } to { box-shadow: 0 0 0 3px #f0b429, 0 0 20px 3px #f6d365; } }
.tray { display: flex; gap: 10px; padding: 6px 8px; border-radius: 14px; background: color-mix(in srgb, var(--surface) 55%, transparent); }

/* ---- 打出对子：两张合拢，划过一道微光 ---- */
.show { position: absolute; z-index: 6; inset: 0; display: grid; align-content: center; justify-items: center; gap: 8px; padding: 8px; background: color-mix(in srgb, var(--z2) 72%, transparent); }
.faces { position: relative; display: flex; width: calc(min(24cqw, (100cqh - 62px) * 8 / 11, 122px) * var(--n, 1)); --n: 1; } .duo .faces { --n: 1.940; } .duo .sea-card { width: 51.500%; } .duo .sea-card + .sea-card { margin-left: -3%; }
.show p { max-width: 100%; padding: 3px 12px; border-radius: 9px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 600; line-height: 1.5; text-align: center; }
.gleam { position: absolute; inset: 0; overflow: hidden; border-radius: 8px; opacity: 0; background: linear-gradient(105deg, transparent 38%, #fff9e0dd 50%, transparent 62%) no-repeat -120% 0 / 220% 100%; }
@media (prefers-reduced-motion: no-preference) {
  .duo .sea-card:first-child { animation: from-left .42s var(--ease-spring) backwards; } .duo .sea-card:nth-child(2) { animation: from-right .42s var(--ease-spring) backwards; } .gleam { animation: gleam .6s .36s ease-out; } .show:not(.duo) .sea-card { animation: pop-in .36s var(--ease-spring) backwards; }
}
@keyframes from-left { from { opacity: 0; transform: translateX(-70%) rotate(-12deg); } } @keyframes from-right { from { opacity: 0; transform: translateX(70%) rotate(12deg); } } @keyframes pop-in { from { opacity: 0; transform: scale(.7); } }
@keyframes gleam { 0% { opacity: 1; background-position: 130% 0; } 100% { opacity: 1; background-position: -60% 0; } }
.fade-enter-active, .fade-leave-active { transition: opacity .16s; } .fade-enter-from, .fade-leave-to { opacity: 0; }

.tip { grid-area: tip; display: grid; place-items: center; min-height: 26px; padding: 2px 10px; border-radius: 9px; color: var(--text); font-size: 13px; line-height: 1.45; text-align: center; } .tip.mine { background: var(--brass-soft); color: var(--text-h); font-weight: 600; } .tip.bad { background: var(--rose-bg); color: var(--rose); font-weight: 600; }

/* ---- 我的分数 ---- */
.sum { grid-area: sum; display: grid; grid-template: 'now lines' auto 'now row' auto / auto minmax(0, 1fr); gap: 5px 12px; align-items: center; min-width: 0; padding: 7px 12px; border: 1.500px solid var(--border-strong); border-radius: 14px; background: var(--panel); box-shadow: 0 2px 0 var(--edge-3d); }
.now { grid-area: now; position: relative; display: grid; justify-items: center; min-width: 62px; } .now small { font-size: 11.500px; line-height: 1.4; white-space: nowrap; } .now b { color: var(--text-h); font-size: 27px; font-weight: 800; line-height: 1.1; } .now .rise { top: 22px; }
.lines { grid-area: lines; display: flex; gap: 5px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.line { --tone: var(--text); flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 0 8px; border-radius: 7px; background: color-mix(in srgb, var(--tone) 13%, transparent); color: var(--text-h); font-size: 12px; line-height: 24px; white-space: nowrap; } .line small { color: var(--text); font-size: 11px; } .line b { font-weight: 750; }
.line.pair { --tone: #2d82a0; } .line.set { --tone: #d9a52e; } .line.mult { --tone: #dd7038; } .line.mermaid { --tone: #4a9a94; } .line.extra { border: 1px dashed var(--border-strong); background: none; line-height: 22px; }
.mine-row { grid-area: row; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; min-height: 30px; }
.laid { --mini: 21px; display: flex; gap: 9px; min-width: 0; } .laid em { font-size: 12px; font-style: normal; } .stack { position: relative; display: flex; } .second { margin-left: calc(var(--mini) * -.42); } .stack i { position: absolute; right: -6px; top: -4px; padding: 0 3px; border-radius: 6px; background: var(--text-h); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 700; line-height: 15px; }
.goal { flex: none; display: grid; gap: 3px; width: 92px; font-size: 12px; line-height: 1.3; text-align: right; } .goal b { color: var(--text-h); font-size: 14px; } .track { display: block; height: 5px; overflow: hidden; border-radius: 3px; background: var(--surface-3); } .track i { display: block; height: 100%; background: linear-gradient(90deg, #7fb8b2, #4a9a94); transition: width .6s var(--ease-out); }

/* ---- 操作 ---- */
.deeds { grid-area: deeds; display: grid; align-content: center; gap: 7px; min-width: 0; min-height: 46px; } .idle { font-size: 12.500px; line-height: 1.5; text-align: center; }
.calls { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
.call { display: grid; align-content: center; gap: 2px; min-height: 58px; padding: 6px 11px; border: 1.500px solid var(--ink); border-radius: 13px; color: var(--ivory); font: inherit; text-align: left; transition: transform .24s var(--ease-spring), filter .2s; } .call b { display: flex; align-items: center; gap: 5px; font-size: 14.500px; line-height: 1.35; } .call span { font-size: 11.500px; line-height: 1.4; } .call .brief { display: none; }
.halt { --base: #1d4a4f; background: linear-gradient(110deg, #35757c 60%, #2d676e 60%); } .late.call { --base: #7a3010; background: linear-gradient(110deg, #b9511f 60%, #a4451a 60%); } .call { box-shadow: 0 3px 0 var(--base); }
.acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(98px, 1fr)); gap: 7px; }
.act { display: grid; place-content: center; justify-items: center; min-width: 0; min-height: 44px; padding: 3px 8px; border: 1.500px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: 0 2.500px 0 var(--edge-3d); color: var(--text-h); font: inherit; transition: transform .24s var(--ease-spring), background-color .2s; } .act b { font-size: 13.500px; font-weight: 650; line-height: 1.35; white-space: nowrap; } .act span { font-size: 11px; line-height: 1.35; white-space: nowrap; }
.act.pair { border: 2px solid #dda12c; background: color-mix(in srgb, #f0b429 16%, var(--surface)); } .act.end { grid-auto-flow: column; gap: 6px; }
.call:active, .act:active { transform: translateY(2.500px); box-shadow: none; }
@media (hover: hover) { .call:hover { filter: brightness(1.07); } .act:hover { background: var(--surface-2); } }

.hand { grid-area: hand; min-width: 0; min-height: 96px; } .bare { display: grid; place-items: center; height: 100%; min-height: 96px; border: 1.500px dashed var(--border-strong); border-radius: 14px; font-size: 13px; }

/* ---- 全场横幅 ---- */
.banner { --b1: #c25a26; --b2: #a5481a; position: absolute; z-index: 30; left: 0; right: 0; top: 50%; padding: 22px 16px; background: linear-gradient(100deg, var(--b1) 0 34%, var(--b2) 34% 62%, var(--b1) 62%); color: var(--ivory); clip-path: polygon(0 9%, 20% 0, 46% 8%, 74% 0, 100% 10%, 100% 92%, 78% 100%, 52% 91%, 26% 100%, 0 90%); text-align: center; translate: 0 -50%; pointer-events: none; }
.banner b { display: block; font-size: clamp(24px, 6cqw, 40px); font-weight: 850; line-height: 1.3; letter-spacing: .040em; } .banner span { font-size: clamp(13px, 2.600cqw, 17px); line-height: 1.5; } .banner.halt { --b1: #35757c; --b2: #2a5f65; } .banner.myth { --b1: #45918b; --b2: #35776f; }
.wave-enter-active { transition: transform .42s var(--ease-spring), opacity .2s; } .wave-leave-active { transition: transform .26s ease-in, opacity .26s; } .wave-enter-from { opacity: 0; transform: translateX(-60%); } .wave-leave-to { opacity: 0; transform: translateX(60%); }
.unfold { position: absolute; z-index: 23; left: 50%; bottom: 62px; min-height: 42px; padding: 0 18px; border: 0; border-radius: 12px; background: var(--accent-solid); color: var(--on-accent); font-size: 14px; font-weight: 600; translate: -50% 0; box-shadow: 0 3px 0 var(--accent-dark), var(--shadow-2); }

/* 手机竖屏：得分标签只留名字和分数，更多的往左滑；详情长按看 */
@container sea (max-width: 560px) { .line small { display: none; } .lines { mask-image: linear-gradient(90deg, #000 calc(100% - 22px), transparent); padding-right: 18px; } }
/* 矮屏：间距收紧，能喊停时牌桌让出高度给两个按钮 */
@container sea (max-width: 560px) and (max-height: 580px) { .layout { gap: 5px; grid-template-rows: auto minmax(76px, 1fr); } .deeds, .calls, .acts { gap: 5px; } .call { min-height: 54px; padding-block: 4px; } .calling .stock { padding-top: 0; --cw: min(15cqw, (100cqh - 32px) * 8 / 11); } .calling .chip-round small { display: none; } }
/* 手机竖屏摸 2 选 1 时先收起牌堆，给两张新牌让位 */
@container sea (max-width: 560px) { .choosing .deck { display: none; } .tray { gap: 8px; padding: 5px 6px; } .info { gap: 6px; } .peek span { display: none; } .peek { justify-content: center; width: 40px; padding: 0; } }

/* 桌面：下半部分三栏，左分数、中手牌、右操作 */
@container sea (min-width: 760px) and (min-height: 480px) {
  .layout { grid-template: 'rivals rivals rivals' auto 'bay bay bay' minmax(150px, 1fr) 'tip tip tip' auto 'sum hand deeds' minmax(176px, auto) / minmax(214px, 1fr) minmax(0, 2.300fr) minmax(214px, 1fr); gap: 10px 14px; padding: 8px 18px 16px; }
  .chair { max-width: 460px; width: 100%; margin: 0 auto; } .tip { min-height: 32px; font-size: 14.500px; }
  .sum { grid-template: 'now' auto 'lines' minmax(0, 1fr) 'row' auto / minmax(0, 1fr); align-items: start; gap: 8px; padding: 12px 14px; } .now { grid-auto-flow: column; align-items: baseline; justify-content: start; gap: 10px; } .now small { font-size: 13px; } .now b { font-size: 32px; } .now .rise { left: 104px; }
  .lines { flex-wrap: wrap; align-content: start; max-height: 116px; overflow: hidden auto; } .laid { --mini: 25px; } .mine-row { flex-wrap: wrap; }
  .hand { align-self: end; } .deeds { align-content: center; } .calls { grid-template-columns: 1fr; } .acts { grid-template-columns: 1fr 1fr; } .call { min-height: 62px; } .call span { font-size: 12px; }
  .heap small { font-size: 12.500px; line-height: 21px; }
}
@container sea (min-width: 1040px) and (min-height: 480px) { .layout { grid-template-columns: minmax(250px, 1fr) minmax(0, 2.200fr) minmax(260px, 1fr); } }

/* 手机横屏：左边牌桌，右边手牌与操作 */
@container sea (min-width: 520px) and (max-height: 479px) {
  .layout { grid-template: 'rivals sum' auto 'bay deeds' minmax(0, 1fr) 'bay hand' auto 'tip hand' auto / minmax(0, 1fr) minmax(0, 1.120fr); gap: 5px 10px; padding: 2px 10px 5px; }
  .sum { gap: 1px 10px; padding: 3px 10px; } .now b { font-size: 22px; } .now { min-width: 58px; } .mine-row { min-height: 28px; } .laid { --mini: 19px; }
  .deeds { gap: 5px; min-height: 40px; } .calling .deeds { display: flex; align-items: center; overflow-x: auto; scrollbar-width: none; } .calls { flex: 1 0 232px; gap: 5px; } .calling .acts { flex: none; display: flex; gap: 5px; } .calling .act { width: 58px; min-height: 50px; padding: 3px 4px; } .call .full { display: none; } .call .brief { display: block; } .calling .act b { font-size: 12.500px; white-space: normal; text-align: center; } .calling .act.end { width: 68px; } .calling .act.end b { white-space: nowrap; } .calling .act span, .calling .act svg { display: none; }
  .call { gap: 0; min-height: 50px; padding: 2px 8px; } .call b { font-size: 13px; } .call span { font-size: 11px; line-height: 1.25; }
  .hand { min-height: 0; align-self: end; padding: 0 14px; } .hand :deep(.card-fan) { padding-top: 15px; } .bare { min-height: 72px; } .tip { min-height: 22px; padding: 1px 8px; font-size: 12px; line-height: 1.35; }
  .stock { padding-top: 22px; --cw: min(19cqw, (100cqh - 52px) * 8 / 11, 100px); } .info { inset: 3px 6px auto; } .chip-round, .status { min-height: 20px; padding: 0 7px; font-size: 11.500px; } .chip-round small, .peek span, .line small, .choosing .deck { display: none; } .peek { justify-content: center; width: 40px; padding: 0; }
  .tray { gap: 6px; padding: 3px 6px; } .stock.choosing { gap: 8px; } .bay:has(.choosing) .peek { display: none; }
}
/* 只看不操作（复盘、观战）又很矮：收起操作区和提示行，高度让给牌桌和手牌。复盘的解说在外壳的控制条上 */
@container sea (max-width: 560px) and (max-height: 470px) { .quiet { grid-template-rows: auto minmax(90px, 1fr); } .quiet :is(.tip, .deeds, .mine-row, .info) { display: none; } .quiet .stock { padding-top: 0; --cw: min(20cqw, (100cqh - 34px) * 8 / 11); } }
@container sea (min-width: 520px) and (max-height: 210px) {
  .quiet { grid-template: 'rivals bay hand' minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.200fr); } .quiet .rivals { grid-auto-flow: row; align-content: center; gap: 4px; } .quiet :is(.tip, .deeds, .info, .sum) { display: none; }
  .quiet .stock { padding-top: 0; --cw: min(22cqw, (100cqh - 32px) * 8 / 11); } .quiet .hand { align-self: center; overflow: hidden; }
}
.info .peek { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
@container sea (max-width: 560px) {
  .info .peek { display: grid; place-items: center; gap: 0; padding: 2px; }
  .info .peek span { display: block; font-size: 11px; }
}
</style>
