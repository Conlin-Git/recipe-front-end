<script setup lang="ts">
import { Bomb, Eye, Hand, OctagonX, Repeat, ShieldCheck, Shuffle, Skull, Swords, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { celebrate, flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CardFan from '../shared/CardFan.vue'
import { useWin } from '../shared/moments'
import { vAnchor } from '../social/anchor'
import BuryDialog from './BuryDialog.vue'
import CountBar from './CountBar.vue'
import { INFO, isCat, type Kind, KINDS, kindOf } from './data'
import { MOVE_NAMES } from './explain'
import KittyCard from './KittyCard.vue'
import NopeBar from './NopeBar.vue'
import PlayLog from './PlayLog.vue'
import Playroom from './Playroom.vue'
import { attackTurns, bombOdds, GIVE_MS, type KittensAction, type KittensState, type Move, moveOf, needsTarget, nextAlive, pileKinds, standing, targetsOf } from './rules'
import SeatPanel from './SeatPanel.vue'
import Stretch from './Stretch.vue'
import WantSheet from './WantSheet.vue'

const props = defineProps<{ session: GameSession<KittensState, KittensAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
const s = computed(() => props.session.state)
const replaying = computed(() => props.session.mode === 'replay')
/** 观战与复盘时底部固定显示 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const seated = computed(() => props.session.mySeat !== null && !replaying.value)
const over = computed(() => s.value.phase === 'over' || !!props.session.result)
const nameOf = (seat: Seat) => (seated.value && seat === me.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const now = () => tableNow(props.session, props.conn)

// ---------------- 尺寸 ----------------
const size = ref({ w: 1000, h: 700 })
let observer: ResizeObserver | null = null
onMounted(() => { observer = new ResizeObserver(() => { if (root.value) size.value = { w: root.value.clientWidth, h: root.value.clientHeight } }); observer.observe(root.value!) })
onBeforeUnmount(() => observer?.disconnect())
const flat = computed(() => size.value.h < 480 && size.value.w >= 540)
const cardSize = computed(() => (flat.value ? (size.value.h < 200 ? 48 : 56) : size.value.h < 430 ? 60 : size.value.w < 700 || size.value.h < 480 ? 76 : 98))

// ---------------- 轮到谁、能做什么 ----------------
const alive = computed(() => s.value.alive[me.value]!)
const can = computed(() => seated.value && props.session.isMyTurn && !props.session.busy && !over.value)
const acting = computed(() => can.value && s.value.phase === 'play')
const giving = computed(() => can.value && s.value.phase === 'give')
const reacting = computed(() => can.value && s.value.phase === 'nope')
/** 轮得到我表态、该我塞炸弹：等确认的一瞬间也算，界面不闪 */
const mayReact = computed(() => seated.value && props.session.isMyTurn && s.value.phase === 'nope')
const burying = computed(() => seated.value && !over.value && s.value.phase === 'bury' && s.value.turn === me.value)
const rivals = computed(() => Array.from({ length: s.value.alive.length - 1 }, (_, i) => (me.value + 1 + i) % s.value.alive.length))
const heir = computed(() => nextAlive(s.value, s.value.turn))
const send = (action: KittensAction) => props.session.dispatch(action)

// ---------------- 手牌与出牌 ----------------
const hand = computed(() => [...s.value.hands[me.value]!].sort((a, b) => KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b)) || a - b))
const cards = computed(() => hand.value.map(String))
const hiddenCount = computed(() => (hand.value.length ? 0 : s.value.counts[me.value]!))
const picked = ref<string[]>([])
const chosen = computed(() => picked.value.map(Number).filter((c) => hand.value.includes(c)))
const labelOf = (card: string) => { const { name, text } = INFO[kindOf(Number(card))]; return `${name}：${text}` }
/** 正在选目标的行动 */
const aiming = ref<{ cards: number[]; what: Move } | null>(null)
/** 正在选要哪种牌：三张点名，或五张从弃牌堆拿 */
const wanting = ref<{ cards: number[]; five: boolean } | null>(null)
const logOpen = ref(false)
/** 点了不能用的按钮：把原因写在提示行里 */
const problem = ref('')
const reset = () => { aiming.value = null; wanting.value = null; problem.value = '' }
watch(() => [s.value.phase, s.value.turn, s.value.turns, s.value.log.length].join(), () => { reset(); picked.value = [] })
watch(picked, () => { aiming.value = null; wanting.value = null; problem.value = '' })

const foes = computed(() => targetsOf(s.value, me.value))
type Plan = { cards: number[]; what: Move } | { why: string }
/** 选一张就够：手里有同名的会自动补齐 */
function gather(n: 2 | 3): Plan {
  const list = chosen.value, word = n === 2 ? '两张' : '三张'
  if (!list.length) return { why: '先选一张牌' }
  const kind = kindOf(list[0]!)
  if (!list.every((c) => kindOf(c) === kind)) return { why: `${word}要是同名牌` }
  if (list.length > n) return { why: `你选了 ${list.length} 张，${n === 2 ? '成对只要两张' : '最多三张'}` }
  const same = hand.value.filter((c) => kindOf(c) === kind)
  if (same.length < n) return { why: `${INFO[kind].name}你只有 ${same.length} 张，凑不够${word}` }
  if (!foes.value.length) return { why: '对手手里都没有牌' }
  return { cards: [...list, ...same.filter((c) => !list.includes(c))].slice(0, n), what: n === 2 ? 'pair' : 'triple' }
}
/** 五张各不相同：要自己挑齐，不自动补 */
function mixed(): Plan {
  const list = chosen.value
  if (new Set(list.map(kindOf)).size < list.length) return { why: '五张要各不相同，这里有同名的牌' }
  if (list.length !== 5) return { why: list.length < 5 ? `还差 ${5 - list.length} 张不同名的牌` : `你选了 ${list.length} 张，只要五张` }
  return s.value.pile.length ? { cards: list, what: 'five' } : { why: '弃牌堆还是空的，没有牌可以拿' }
}
const solo = computed<Plan>(() => {
  if (!chosen.value.length) return { why: '先选一张牌' }
  if (chosen.value.length > 1) return { why: '单打一次只能一张，几张同名牌用「成对」或「三张」' }
  const move = moveOf(chosen.value)
  if ('why' in move) return move
  return needsTarget(move.what) && !foes.value.length ? { why: '对手手里都没有牌' } : { cards: chosen.value, what: move.what }
})
// 选到四张以上只可能是五张组合，别的按钮收起来，手机上不会挤成两行
const buttons = computed(() => chosen.value.length > 3 ? [{ key: 'five', label: '五张换一张', plan: mixed() }] : [
  { key: 'solo', label: chosen.value.length === 1 && !isCat(kindOf(chosen.value[0]!)) ? `打出${INFO[kindOf(chosen.value[0]!)].name}` : '打出', plan: solo.value },
  { key: 'pair', label: '成对', plan: gather(2) },
  { key: 'triple', label: '三张', plan: gather(3) },
])
function launch(plan: Plan) {
  if ('why' in plan) { problem.value = plan.why; play('error'); return }
  problem.value = ''
  if (plan.what === 'triple' || plan.what === 'five') { wanting.value = { cards: plan.cards, five: plan.what === 'five' }; play('slide'); return }
  if (!needsTarget(plan.what)) { send({ type: 'play', cards: plan.cards }); return }
  // 只有一个人可选就不用再点一次
  if (foes.value.length === 1) { send({ type: 'play', cards: plan.cards, target: foes.value[0]! }); return }
  aiming.value = plan
  play('slide')
}
function aimAt(seat: Seat) { if (aiming.value) send({ type: 'play', cards: aiming.value.cards, target: seat }); aiming.value = null }
function demand(target: Seat | null, want: Kind) { if (wanting.value) send({ type: 'play', cards: wanting.value.cards, target, want }); wanting.value = null }
function draw() { if (acting.value) send({ type: 'draw' }) }
const nopes = computed(() => hand.value.filter((c) => kindOf(c) === 'nope'))
function nope() { if (reacting.value && nopes.value.length) { send({ type: 'nope', card: nopes.value[0]!, on: s.value.pending!.nopes.length }); vibrate(10) } }
function pass() { if (reacting.value) send({ type: 'pass', on: s.value.pending!.nopes.length }) }
function giveCard(card?: string) { const id = Number(card ?? picked.value[0]); if (giving.value && hand.value.includes(id)) send({ type: 'give', card: id }) }

const hint = computed(() => {
  const st = s.value, turn = nameOf(st.turn)
  if (over.value) return '对局结束'
  if (problem.value) return problem.value
  if (st.phase === 'give') return giving.value ? `${nameOf(st.ask!.seat)}向你索取一张牌，挑一张交出去` : `等${nameOf(st.ask!.target)}挑一张牌交给${nameOf(st.ask!.seat)}`
  if (st.phase === 'bury') return seated.value && st.turn === me.value ? '拆弹成功，把炸弹猫塞回牌堆' : `${turn}正在偷偷把炸弹猫塞回牌堆`
  if (seated.value && !alive.value) return `你出局了，看${turn}继续`
  if (!acting.value && seated.value && st.turn === me.value) return '正在确认…'
  if (!acting.value) return `等${turn}行动${st.turns > 1 ? `，他还要进行 ${st.turns} 个回合` : ''}`
  if (aiming.value) return aiming.value.what === 'favor' ? '点一位对手，让他挑一张牌给你' : '点一位对手，从他手里随机偷一张'
  if (chosen.value.length === 1) return INFO[kindOf(chosen.value[0]!)].text
  const n = chosen.value.length
  if (n > 1) return `选了 ${n} 张${n <= 5 && new Set(chosen.value.map(kindOf)).size === n ? '，五张各不相同能从弃牌堆拿一张' : ''}`
  return st.attacked ? `你被攻击了，还要进行 ${st.turns} 个回合` : '轮到你：出牌，或者摸一张结束回合'
})

// ---------------- 牌堆 ----------------
const viewer = computed(() => props.session.mySeat)
/** 出局的人没有私下知道的牌，和观战一样只看公开的 */
const eyes = computed(() => (viewer.value !== null && s.value.alive[viewer.value] ? viewer.value : null))
const odds = computed(() => (over.value ? 0 : bombOdds(s.value, eyes.value)))
const sure = computed(() => s.value.publicTop != null || eyes.value !== null && (s.value.known[eyes.value]?.[0] ?? null) !== null)
const oddsText = computed(() => (over.value ? '警报解除' : s.value.phase === 'bury' ? '有一张炸弹等着塞回' : sure.value ? (odds.value ? '下一张就是炸弹' : '你知道下一张安全') : '下一张是炸弹'))
/** 知道位置的牌：透视过的、自己塞回去的；复盘全明牌时直接列出最上面几张 */
const memo = computed(() => {
  // 手机竖屏复盘高度紧张，否决面板出现时先收起
  if (replaying.value && s.value.pending && size.value.h < 480) return []
  if (eyes.value === null && s.value.publicTop != null && !replaying.value) return [{ at: 1, kind: kindOf(s.value.publicTop) }]
  const top = replaying.value && s.value.deck.length ? s.value.deck.slice(-3).reverse() : s.value.known[me.value]!
  const list = top.flatMap((card, i) => (card === null ? [] : [{ at: i + 1, kind: kindOf(card) }]))
  if (replaying.value) return list.slice(0, 3)
  // 公开预报能看四张，再加一张自己塞深处的炸弹
  const keep = s.value.publicTop === undefined ? 3 : 4
  return list.length > keep + 1 ? [...list.slice(0, keep), ...list.slice(keep).filter((x) => x.kind === 'bomb').slice(0, 1)] : list
})

// ---------------- 弃牌堆：角度由牌编号推出，重绘时不会跳动 ----------------
const spin = (id: number, salt = 0) => (((id * 7919 + salt * 104729) % 1000) / 1000 - 0.5) * 2
const heap = computed(() => {
  const p = s.value.pending
  const list = p ? p.cards : s.value.pile.slice(-3), [turn, gap] = list.length > 3 ? [6, 8] : [9, 15]
  return list.map((id, i) => ({ id, style: p && list.length > 1 ? { '--turn': `${(i - (list.length - 1) / 2) * turn}deg`, '--dx': `${(i - (list.length - 1) / 2) * gap}%`, '--dy': '0%' } : { '--turn': `${spin(id) * 13}deg`, '--dx': `${spin(id, 1) * 6}%`, '--dy': `${spin(id, 2) * 4}%` } }))
})
const voided = computed(() => !!s.value.pending && !standing(s.value.pending))

// ---------------- 演出：叠在真实局面上面，不改局面；积压时直接跳到最新 ----------------
interface Fx { kind: 'bomb' | 'saved' | 'boom' | 'word' | 'stamp' | 'card'; title: string; note: string; ms: number; icon?: Component; card?: Kind; mine?: boolean; onStart?: () => void }
const fx = ref<(Fx & { key: number }) | null>(null)
const line: Fx[] = []
const peek = ref<Kind[] | null>(null)
const shaking = ref(false)
const mixing = ref(false)
const flying = ref<{ kind: Kind | null; key: number; left: string; top: string } | null>(null)
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t); return t }
onBeforeUnmount(() => timers.forEach(clearTimeout))
let serial = 0
function show(item: Fx) {
  if (document.hidden) return
  line.push(item)
  if (line.length > 3) line.splice(0, line.length - 3)
  if (!fx.value) advance()
}
function advance() {
  const next = line.shift()
  if (!next) { fx.value = null; return }
  const key = ++serial
  fx.value = { ...next, key }
  next.onStart?.()
  later(() => { if (fx.value?.key === key) advance() }, next.ms * (line.length > 1 ? 0.6 : 1))
}
// 切到后台再回来：不补演
const flush = () => { if (document.hidden) { line.length = 0; fx.value = null; shaking.value = mixing.value = false } }
onMounted(() => document.addEventListener('visibilitychange', flush))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', flush))
/** 炸弹演出没放完时，先不弹出「塞回牌堆」 */
const alarmed = computed(() => fx.value?.kind === 'bomb' || fx.value?.kind === 'saved')
const find = (selector: string) => root.value?.querySelector(selector) ?? null
const seatEl = (seat: Seat) => (seat === me.value ? find('.mine') : find(`[data-seat="${seat}"]`))
/** 从某个座位飞出一张牌：先在座位上放一个看不见的替身当起点 */
function toss(seat: Seat, kind: Kind | null, to: () => Element | null, duration = 400) {
  if (document.hidden) return
  const key = ++serial, box = root.value?.getBoundingClientRect(), from = seatEl(seat)?.getBoundingClientRect()
  if (!box || !from) return
  flying.value = { kind, key, left: `${from.left - box.left + from.width / 2 - 30}px`, top: `${from.top - box.top + 4}px` }
  void nextTick(() => { void flyTo(find('.proxy > *'), to(), { duration }); if (flying.value?.key === key) flying.value = null })
}
function shake() { shaking.value = true; later(() => { shaking.value = false }, 620) }

props.session.onEvents((events: GameEvent[]) => {
  for (const e of events) {
    const mine = seated.value && e.seat === me.value
    switch (e.type) {
      case 'play': case 'nope': {
        const list: number[] = e.type === 'play' ? e.cards : [e.card]
        // 自己的牌还在手牌区，直接从原位飞出去
        const own = list.map((c) => find(`.mine [data-card="${c}"]`)).filter((x) => x !== null)
        if (own.length) for (const el of own) void flyTo(el, find('[data-pile]'), { duration: 400 })
        else toss(e.seat, kindOf(list[0]!), () => find('[data-pile]'))
        play('card')
        if (mine) vibrate(10)
        if (e.type === 'nope') later(() => { play('stamp'); if (!mine && s.value.pending?.seat === me.value) vibrate([12, 30, 12]) }, 330)
        break
      }
      case 'late': show({ kind: 'word', title: '慢了一步', note: '有人抢先否决了，你的否决还在手里', ms: 1500, icon: Hand }); break
      case 'settle':
        if (!e.ok) show({ kind: 'stamp', title: '已否决', note: `${nameOf(e.seat)}的${MOVE_NAMES[e.what as Move]}没有生效`, ms: 850, onStart: () => play('stamp') })
        else if (e.what === 'skip') { show({ kind: 'word', title: '跳过', note: `${nameOf(e.seat)}这回合不摸牌`, ms: 800, icon: Repeat }); play('slide') }
        break
      case 'attack': show({ kind: 'word', title: `连续 ${e.turns} 回合`, note: `${nameOf(e.seat)}攻击了${nameOf(e.target)}`, ms: 1100, icon: Swords, onStart: () => { play('slap'); if (seated.value && e.target === me.value) { vibrate([20, 40, 20]); shake() } } }); break
      case 'shuffle': mixing.value = true; later(() => { mixing.value = false }, 760); play('slide'); show({ kind: 'word', title: '洗牌', note: '之前看到的位置全部作废', ms: 850, icon: Shuffle }); break
      case 'peek':
        play('gem', 3)
        if (e.cards && !replaying.value) peek.value = (e.cards as number[]).map(kindOf)
        else show({ kind: 'word', title: '透视未来', note: e.publicTop != null ? `预报顶牌 · ${INFO[kindOf(e.publicTop)].name}` : `${nameOf(e.seat)}看了最上面 3 张`, ms: 900, icon: Eye })
        break
      case 'draw':
        void flyTo(find('[data-deck] .layer:last-of-type'), seatEl(e.seat), { duration: 380 })
        play('card')
        break
      case 'move': {
        const kind = e.card === null ? null : kindOf(e.card)
        toss(e.from, kind, () => seatEl(e.to), 480)
        play('slide')
        const gain = seated.value && e.to === me.value, loss = seated.value && e.from === me.value
        if (kind && (gain || loss)) show({ kind: 'card', card: kind, title: gain ? `得到${INFO[kind].name}` : `失去${INFO[kind].name}`, note: gain ? `来自${nameOf(e.from)}` : `被${nameOf(e.to)}拿走了`, ms: 1300, onStart: () => { play(gain ? 'coin' : 'pop'); if (loss) vibrate(20) } })
        else if (e.how === 'name' && kind) show({ kind: 'card', card: kind, title: `要到了${INFO[kind].name}`, note: `${nameOf(e.from)}交给了${nameOf(e.to)}`, ms: 1300 })
        break
      }
      case 'take': {
        const kind = kindOf(e.card)
        void flyTo(find('[data-pile] .tossed:last-of-type'), seatEl(e.seat), { duration: 480 })
        play('slide')
        show({ kind: 'card', card: kind, title: `${nameOf(e.seat)}拿到${INFO[kind].name}`, note: '来自弃牌堆', ms: 1300, onStart: () => { if (mine) play('coin') } })
        break
      }
      case 'miss': show({ kind: 'word', title: '落空', note: `${nameOf(e.target)}没有${INFO[e.want as Kind].name}`, ms: 1100, icon: X, onStart: () => play('error') }); break
      case 'empty': show({ kind: 'word', title: '落空', note: `${nameOf(e.target)}手里已经没有牌了`, ms: 1100, icon: X, onStart: () => play('error') }); break
      case 'bomb':
        peek.value = null
        // 炸弹比什么都要紧，前面没演完的不演了
        line.length = 0
        fx.value = null
        show({ kind: 'bomb', card: 'bomb', title: '炸弹猫！', note: `${nameOf(e.seat)}摸到了炸弹猫`, ms: e.safe ? 1250 : 1450, mine, onStart: () => { play('alarm'); shake(); if (mine) vibrate([60, 50, 60, 50, 120]) } })
        break
      case 'defuse': show({ kind: 'saved', card: 'defuse', title: '拆弹成功', note: `${nameOf(e.seat)}用掉一张拆弹`, ms: 950, onStart: () => { play('success'); void celebrate('burst') } }); break
      case 'out': show({ kind: 'boom', title: '出局', note: `${nameOf(e.seat)}没有拆弹，被炸飞了`, ms: 1300, icon: Skull, onStart: () => { play('blast'); shake() } }); break
      case 'bury': if (!mine) toss(e.seat, null, () => find('[data-deck] .layer:last-of-type'), 460); play('slide'); break
      case 'win': later(() => play('combo', 6), 1800); break
    }
  }
})
// 透视的三张：点一下或过几秒收起，之后位置仍标在牌堆旁
watch(peek, (list) => { if (list) { const current = list; later(() => { if (peek.value === current) peek.value = null }, 6000) } })
/** 只剩我没炸 */
const won = useWin(() => props.session)
const danger = computed(() => ({ '--p': odds.value.toFixed(3), '--beat': `${(1.75 - odds.value * 1.15).toFixed(2)}s` }))
</script>

<template>
  <div ref="root" class="kit" :class="{ shaking, hot: odds >= 0.3, rerun: replaying }" :style="danger">
    <Playroom />
    <div class="board" :class="{ expanded: s.bottom || s.publicTop !== undefined }">
      <section class="rivals" aria-label="对手">
        <SeatPanel
          v-for="seat in rivals" :key="seat" v-anchor.main="session.players[seat]?.id" :seat="seat" :name="nameOf(seat)" :count="s.counts[seat]!" :alive="s.alive[seat]!" :on="!over && s.turn === seat" :turns="!over && s.turn === seat ? s.turns : 0" :attacked="s.attacked"
          :next="!over && heir === seat && s.turn !== seat" :aim="aiming ? (foes.includes(seat) ? 'can' : 'no') : null" :why="s.alive[seat] ? '他手里没有牌了' : '他已经出局了'" :open="replaying ? s.hands[seat]! : []" @pick="aimAt(seat)"
        />
      </section>

      <section class="center"><div class="middle" :class="{ bare: !memo.length }">
        <div class="stock">
          <button type="button" class="deck" :class="{ ready: acting && !aiming, mixing }" :disabled="!acting || !!aiming" data-deck data-tour="step-2" :data-tip="s.missing ? `牌堆剩 ${s.left} 张|快速局，开局移走了 ${s.missing} 张，谁都不知道是哪些；炸弹猫都还在` : undefined" :aria-label="`牌堆剩 ${s.left} 张，下一张是炸弹的概率 ${Math.round(odds * 100)}%${acting ? '，点一下摸牌' : ''}`" @click="draw">
            <i class="heart" aria-hidden="true" />
            <span v-for="i in Math.min(4, Math.max(1, Math.ceil(s.left / 8)))" :key="i" class="layer" :style="{ '--i': i - 1 }"><KittyCard :kind="null" /></span>
            <b class="left num">{{ s.left }} 张</b>
          </button>
          <p class="odds" :class="{ sure }"><Bomb :size="15" aria-hidden="true" /><span>{{ oddsText }}</span><b v-if="!sure && !over && s.phase !== 'bury'"><RollingNumber :value="Math.round(odds * 100)" :format="(n) => `${n}%`" /></b></p>
        </div>
        <div class="stock">
          <button type="button" class="pile" data-pile :aria-label="`弃牌堆 ${s.pile.length} 张，点开看最近打出的牌`" @click="logOpen = true">
            <span v-if="!heap.length" class="blank">弃牌堆</span>
            <span class="heap" :class="{ voided }"><span v-for="c in heap" :key="c.id" class="tossed" :style="c.style"><KittyCard :kind="kindOf(c.id)" /></span></span>
            <strong v-if="voided" :key="s.pending!.nopes.length" class="seal"><OctagonX :size="17" />已否决</strong>
          </button>
          <p class="odds plain">弃牌 {{ s.pile.length }} 张<span v-if="s.publicTop !== undefined || s.bottom" data-tip-tap data-table-keep tabindex="0" :data-tip="`牌堆扩展|${s.bottom ? '底摸须余两张，保留顶牌。' : ''}${s.publicTop !== undefined ? '透视可公开顶牌，换看四张。' : ''}`">房规</span><span v-else class="tail">点开看记录</span></p>
        </div>
        <ul v-if="memo.length" class="memo" :aria-label="replaying ? '牌堆最上面的牌' : '你知道的牌堆位置'"><li class="cap"><Eye :size="14" />{{ replaying ? '牌堆' : '你知道' }}</li><li v-for="m in memo" :key="m.at" :class="{ bad: m.kind === 'bomb' }">{{ m.at === 1 && s.publicTop != null ? '公开' : `第 ${m.at} 张` }}<b>{{ INFO[m.kind].name }}</b></li></ul>
      </div></section>

      <section class="bar" data-tour="step-3">
        <NopeBar v-if="s.pending" :pending="s.pending" :who="nameOf" :now="now" :me="session.mySeat" :alive="alive" :hit="{ seat: nextAlive(s, s.pending.seat), turns: attackTurns(s) }" :can="mayReact" :busy="session.busy" :cards="nopes.length" :replay="replaying" @nope="nope" @pass="pass" />
        <div v-else class="turn" :class="{ go: acting || giving, warn: problem }">
          <p :key="problem" class="hint" aria-live="polite">{{ hint }}</p>
          <CountBar v-if="s.ask?.until && !replaying" class="limit" :until="s.ask.until" :total="GIVE_MS" :now="now" label="挑牌剩余时间" />
          <div v-if="acting" class="acts">
            <template v-if="aiming"><UiButton @click="aiming = null"><X :size="17" />取消</UiButton></template>
            <template v-else-if="chosen.length">
              <button v-if="s.publicTop !== undefined && chosen.length === 1 && kindOf(chosen[0]!) === 'future'" type="button" class="act ok" :disabled="s.left < 4" data-tip="公开预报|未被否决才公开堆顶，自己再看后三张，至少剩四张" @click="send({ type: 'play', cards: chosen, broadcast: true })">预报</button>
              <button v-for="b in buttons" :key="b.key" type="button" class="act" :class="{ ok: !('why' in b.plan) }" :aria-disabled="'why' in b.plan" :data-tip="'why' in b.plan ? `${b.label}|${b.plan.why}` : undefined" @click="launch(b.plan)">{{ b.label }}</button>
              <button type="button" class="act close" aria-label="取消选择" @click="picked = []"><X :size="18" /></button>
            </template>
            <template v-else>
              <UiButton v-if="s.bottom" data-bottom :disabled="!s.bottom[me] || s.left < 2" @click="send({ type: 'draw', bottom: true })">底 ×{{ s.bottom[me] }}</UiButton>
              <UiButton variant="primary" @click="draw"><Hand :size="17" />摸一张牌</UiButton>
            </template>
          </div>
          <div v-else-if="giving" class="acts"><UiButton variant="primary" :disabled="!picked.length" @click="giveCard()">{{ picked.length ? `交出${INFO[kindOf(Number(picked[0]))].name}` : '先选一张' }}</UiButton></div>
        </div>
      </section>

      <section v-anchor.main="session.players[me]?.id" class="mine" data-tour="step-1" :class="{ out: !alive }" :aria-label="`${seated ? '我' : nameOf(me)}的手牌，${s.counts[me]} 张`">
        <div class="tags"><span v-if="!seated">{{ nameOf(me) }}</span><span v-if="alive && s.turn === me && !over && (s.turns > 1 || s.attacked)" class="more">还要 {{ s.turns }} 回合</span><span v-if="alive && heir === me && s.turn !== me && !over" class="next">下家是{{ nameOf(me) }}</span></div>
        <CardFan v-if="cards.length" v-model="picked" :cards="cards" :multiple="!giving" :disabled="!acting && !giving" :label-of="labelOf" :size="cardSize" :min-gap="flat ? 20 : 27" @confirm="giveCard">
          <template #card="{ card }"><KittyCard :kind="kindOf(Number(card))" lift /></template>
        </CardFan>
        <p v-else-if="alive && hiddenCount" class="backs"><span v-for="i in Math.min(10, hiddenCount)" :key="i"><KittyCard :kind="null" /></span></p>
        <p v-else class="none"><Skull v-if="!alive" :size="20" />{{ alive ? '手里没有牌' : `${nameOf(me)}已经出局` }}</p>
      </section>
    </div>

    <span v-if="flying" class="proxy" :style="{ left: flying.left, top: flying.top }"><KittyCard :kind="flying.kind" /></span>

    <div v-if="fx" :key="fx.key" class="fx" :class="[`fx-${fx.kind}`, { own: fx.mine }]" role="status">
      <div class="scene">
        <span v-if="fx.card" class="big-card"><KittyCard :kind="fx.card" /></span>
        <component :is="fx.icon ?? ShieldCheck" v-else-if="fx.kind !== 'stamp'" :size="68" aria-hidden="true" />
        <b>{{ fx.title }}</b><small>{{ fx.note }}</small>
      </div>
    </div>

    <Stretch v-if="won" />
    <div v-if="burying && !alarmed" class="veil"><BuryDialog :left="s.left" :mine="s.turns - 1" :heir="nameOf(heir)" :busy="session.busy" @bury="(at) => send({ type: 'bury', at })" /></div>
    <div v-else-if="peek && !fx" class="veil" @click="peek = null">
      <div class="peek" :class="{ broadcast: peek.length === 4 }" role="dialog" aria-label="牌堆最上面的牌"><h3>牌堆最上面 {{ peek.length }} 张</h3><div><span v-for="(k, i) in peek" :key="i" :style="{ '--i': i }"><KittyCard :kind="k" /><em>{{ peek.length === 4 && !i ? '全桌公开' : `第 ${i + 1} 张` }}</em></span></div><p>{{ peek.length === 4 ? '顶牌公开，后三张仅自己可见。' : '只有你看得到。' }}点一下收起。</p></div>
    </div>
    <div v-else-if="wanting" class="veil" @click.self="wanting = null"><WantSheet :pile="wanting.five ? pileKinds(s) : undefined" :foes="foes.map((seat) => ({ seat, name: nameOf(seat), count: s.counts[seat]! }))" @ask="demand" @close="wanting = null" /></div>
    <div v-else-if="logOpen" class="veil" @click.self="logOpen = false"><PlayLog :log="s.log" :who="nameOf" :total="s.pile.length" :missing="s.missing" :away="replaying ? s.away : undefined" @close="logOpen = false" /></div>
  </div>
</template>

<style scoped>
.kit { --p: 0; --beat: 1.7s; position: relative; isolation: isolate; height: 100%; overflow: hidden; container: kit / size; }
/* 桌面四周的红光：越危险越明显 */
.kit::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 42%, transparent 48%, #d94a2b); opacity: calc(var(--p) * .55); pointer-events: none; transition: opacity .5s; }
.board { position: relative; display: grid; grid-template: 'rivals' auto 'center' minmax(0, 1fr) 'bar' auto 'mine' auto / minmax(0, 1fr); height: 100%; }
em, i { font-style: normal; }
.rivals { grid-area: rivals; display: flex; justify-content: center; gap: 6px; padding: 6px 8px 0; }

.center { grid-area: center; position: relative; min-height: 0; container-type: size; }
/* 牌的大小由这一区剩下的高度决定，--keep 是牌以外要留的高度 */
.middle { --keep: 60px; --size: clamp(40px, calc((100cqh - var(--keep)) / 1.4), 76px); display: grid; grid-template-columns: auto auto; align-items: center; align-content: center; justify-content: center; gap: 12px 18px; height: 100%; padding: 0 8px; }
.bare { --keep: 18px; } .rerun .middle { gap: 8px 18px; } .rerun .middle:not(.bare) { --keep: 46px; } .rerun .memo { flex-wrap: nowrap; }
/* 手机竖屏：说明写在牌的右边，省下高度给牌 */
.stock { display: flex; align-items: center; gap: 13px; }
.stock .odds { flex-direction: column; align-items: flex-start; width: 78px; white-space: normal; } .tail { display: block; font-size: 11.5px; }
.deck, .pile { position: relative; width: var(--size); aspect-ratio: 1 / 1.4; padding: 0; border: 0; border-radius: 9% / 6.4%; background: none; color: inherit; font: inherit; }
.pile { cursor: pointer; }
.layer { position: absolute; inset: 0; transform: translate(calc(var(--i) * -1.5px), calc(var(--i) * -2.2px)); }
/* 压在下面的几张只露一条纸边，不然几圈墨线会糊成一条黑边 */
.layer:not(:last-of-type) :deep(.kitty-card)::before { outline-color: #d6c4a2; }
.left { position: absolute; left: 50%; bottom: 8%; translate: -50% 0; padding: 0 9px; border-radius: 10px; background: #211b16d9; color: var(--ivory); font-size: 13px; line-height: 21px; white-space: nowrap; }
.ready { cursor: pointer; transition: transform .2s var(--ease-spring); }
.ready::after { content: ''; position: absolute; inset: -6px; border: 2.5px solid var(--accent); border-radius: 15px; pointer-events: none; }
/* 牌堆边缘的心跳：亮度、扩散和快慢都跟着概率走 */
.heart { position: absolute; inset: -3px; border-radius: 13px; box-shadow: 0 0 calc(6px + var(--p) * 30px) calc(var(--p) * 13px) #e2512f; opacity: calc(.12 + var(--p) * .85); pointer-events: none; }
.odds { display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 24px; color: var(--text-h); font-size: 12.5px; line-height: 1.35; white-space: nowrap; }
.odds svg { flex: none; color: var(--accent); } .odds b { font-size: 15px; font-weight: 800; } .hot .odds b { color: var(--danger); } .odds.sure { font-weight: 650; } .odds.plain { gap: 0; color: var(--text); font-weight: 400; }
.blank { position: absolute; inset: 0; display: grid; place-items: center; border: 2px dashed var(--border-strong); border-radius: inherit; color: var(--text); font-size: 13px; }
.heap { position: absolute; inset: 0; display: block; transition: transform .42s var(--ease-spring), filter .3s; } .heap.voided { transform: rotate(180deg); filter: grayscale(.75) brightness(.86); }
.tossed { position: absolute; inset: 0; transform: translate(var(--dx), var(--dy)) rotate(var(--turn)); }
.seal { position: absolute; z-index: 4; top: 50%; left: 50%; display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border: 3px solid #c2321c; border-radius: 9px; background: var(--ivory); color: #c2321c; font-size: 16px; font-weight: 850; white-space: nowrap; box-shadow: 0 0 0 1.5px var(--ink), 0 4px 10px #3a241480; transform: translate(-50%, -50%) rotate(-13deg); }
.memo { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; max-width: 100%; margin: 0; padding: 0; list-style: none; }
.memo li { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--surface); color: var(--text); font-size: 12px; line-height: 1.4; white-space: nowrap; } .memo b { color: var(--text-h); font-weight: 650; } .memo .cap { border-color: transparent; background: none; padding-inline: 2px; }
.memo .bad { border-color: #8f2413; background: #b92f1c; color: var(--ivory); } .memo .bad b { color: var(--ivory); }

.bar { grid-area: bar; position: relative; z-index: 3; display: grid; place-items: center; min-height: 126px; padding: 4px 8px; }
.rerun .bar { min-height: 46px; }
.turn { display: grid; justify-items: center; gap: 10px; width: 100%; }
.hint { padding: 6px 16px; border-radius: 99px; color: var(--text); font-size: 14.5px; line-height: 1.45; text-align: center; }
.go .hint { background: var(--accent-bg); color: var(--text-h); font-weight: 600; } .warn .hint { background: var(--amber-bg); color: var(--amber); }
.limit { max-width: 300px; }
.acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.act { min-width: 68px; min-height: 46px; padding: 0 16px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text); font: inherit; font-size: 14.5px; font-weight: 600; white-space: nowrap; cursor: pointer; opacity: .72; }
.act.ok { border-color: transparent; background: var(--accent-solid); color: var(--on-accent); opacity: 1; box-shadow: 0 2.5px 0 var(--accent-dark); } .act:active { transform: translateY(2.5px); box-shadow: none; }
.act.close { display: grid; place-items: center; min-width: 46px; padding: 0; background: var(--surface); color: var(--text-h); opacity: 1; }

.mine { grid-area: mine; position: relative; z-index: 2; min-width: 0; min-height: 112px; padding: 0 10px max(8px, env(safe-area-inset-bottom)); }
.tags { position: absolute; z-index: 3; top: -4px; left: 14px; display: flex; gap: 6px; color: var(--text); font-size: 12.5px; line-height: 1.5; pointer-events: none; } .tags span { padding: 1px 9px; border-radius: 99px; background: var(--surface-3); color: var(--text-h); } .tags .more { background: #b84c18; color: var(--ivory); font-weight: 650; }
.mine .none { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 108px; color: var(--text); font-size: 14px; }
.mine .backs { display: flex; justify-content: center; padding: 20px 0 6px; } .backs > span { width: min(64px, 15cqw); } .backs > span + span { margin-left: max(-34px, -8cqw); }

.proxy { position: absolute; width: 58px; opacity: 0; pointer-events: none; }

.fx { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; background: radial-gradient(circle, #1c140dd1, #1c140d70 58%, transparent 82%); pointer-events: none; }
.scene { display: grid; justify-items: center; gap: 6px; padding: 0 20px; color: var(--ivory); text-align: center; filter: drop-shadow(0 4px 12px #1c140d99); }
.scene b { font-size: 34px; font-weight: 850; line-height: 1.2; } .scene small { padding: 2px 14px; border-radius: 99px; background: #211b16cc; font-size: 15.5px; line-height: 1.6; } .big-card { width: min(150px, 27cqh); margin-bottom: 6px; }
.fx-bomb { background: radial-gradient(circle, #7c1f10e6, #c9321f99 60%, #c9321f66); } .fx-bomb b { font-size: 46px; } .fx-boom { background: radial-gradient(circle, #f3b43ce6, #d9552fd1 40%, #3a1a10d9 78%); } .fx-boom b { font-size: 52px; }
.fx-saved { background: radial-gradient(circle, #1c4f38e6, #2d735399 60%, transparent 86%); }
.fx-stamp b { padding: 6px 22px; border: 6px solid #d94a2b; border-radius: 14px; background: var(--ivory); color: #c2321c; font-size: 42px; transform: rotate(-10deg); } .fx-stamp small { margin-top: 12px; }

.veil { position: absolute; inset: 0; z-index: 20; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: min(12px, 2.5cqh); background: color-mix(in srgb, var(--canvas) 62%, transparent); }
.peek { display: grid; justify-items: center; gap: 12px; padding: 18px 20px; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); cursor: pointer; } .peek h3 { margin: 0; color: var(--text-h); font-size: 17px; font-weight: 700; } .peek p { color: var(--text); font-size: 13px; text-align: center; }
.peek > div { display: flex; gap: 12px; } .peek span:not(.kitty-card) { display: grid; justify-items: center; gap: 6px; width: min(118px, 25cqw, 34cqh); } .peek em { color: var(--text); font-size: 13px; }

@media (prefers-reduced-motion: no-preference) {
  .kit::before, .heart { animation: heartbeat var(--beat) ease-in-out infinite; }
  .shaking .board { animation: quake .6s linear; } .mixing .layer { animation: riffle .36s ease-in-out 2 alternate; animation-delay: calc(var(--i) * 40ms); }
  .seal { animation: slam .34s var(--ease-out) backwards; } .tossed { animation: land .5s var(--ease-out) backwards; }
  .fx { animation: veil .22s ease-out; } .scene { animation: burst .36s var(--ease-spring); } .fx-bomb .big-card { animation: jitter .12s linear infinite alternate; }
  .veil { animation: veil .18s; } .peek span:not(.kitty-card) { animation: flip .42s var(--ease-spring) backwards; animation-delay: calc(var(--i) * 110ms); }
}
@keyframes heartbeat { 0%, 46%, 100% { filter: brightness(.72); scale: 1; } 12% { filter: brightness(1.35); scale: 1.025; } 22% { filter: brightness(.85); scale: 1.004; } 32% { filter: brightness(1.2); scale: 1.016; } }
@keyframes quake { 0%, 100% { transform: none; } 12% { transform: translate(-9px, 5px) rotate(-.5deg); } 28% { transform: translate(8px, -6px) rotate(.5deg); } 44% { transform: translate(-7px, -4px); } 60% { transform: translate(6px, 4px); } 78% { transform: translate(-3px, 2px); } }
@keyframes riffle { to { transform: translate(calc((var(--i) - 1.5) * 26px), calc(var(--i) * -5px)) rotate(calc((var(--i) - 1.5) * 9deg)); } }
@keyframes slam { from { transform: translate(-50%, -50%) rotate(8deg) scale(2.6); opacity: 0; } }
@keyframes land { 0%, 68% { opacity: 0; } }
@keyframes veil { from { opacity: 0; } }
@keyframes burst { from { transform: scale(1.7); opacity: 0; } }
@keyframes jitter { from { transform: translate(-3px, 1px) rotate(-2.5deg); } to { transform: translate(3px, -1px) rotate(2.5deg); } }
@keyframes flip { from { transform: rotateY(90deg) translateY(16px); opacity: 0; } }
@media (hover: hover) { .ready:hover { transform: translateY(-4px); } }

@container kit (min-width: 700px) and (min-height: 480px) {
  .rivals { gap: 12px; padding: 10px 16px 0; } .bar { min-height: 106px; } .odds { font-size: 13.5px; } .odds b { font-size: 17px; }
  .hint { font-size: 15.5px; } .mine { min-height: 172px; padding-bottom: 12px; } .mine .none { min-height: 150px; } .tags { top: -4px; left: 50%; font-size: 13px; translate: -50% 0; } .seal { font-size: 20px; } .memo li { font-size: 13px; }
  .scene b { font-size: 46px; } .fx-bomb b, .fx-boom b { font-size: 66px; } .fx-stamp b { font-size: 60px; } .proxy { width: 84px; } .backs > span { width: 84px; }
}
/* 宽屏：说明在牌下面，知道的位置竖着放在弃牌堆右边 */
@container kit (min-width: 700px) and (min-height: 480px) {
  .middle, .rerun .middle:not(.bare) { --keep: 48px; } .middle { --size: clamp(40px, calc((100cqh - var(--keep)) / 1.4), 132px); gap: 48px; } .stock { flex-direction: column; gap: 9px; min-width: 132px; }
  .stock .odds { flex-direction: row; align-items: center; width: auto; white-space: nowrap; } .tail { display: inline; font-size: inherit; } .tail::before { content: '，'; }
  .memo { position: absolute; left: calc(50% + 230px); flex-direction: column; align-items: flex-start; }
}
/* 手机横屏：左边牌堆，右边对手、行动区与手牌 */
@container kit (min-width: 540px) and (max-height: 479.98px) {
  .board { grid-template: 'center rivals' auto 'center bar' minmax(0, 1fr) 'center mine' auto / 37% minmax(0, 1fr); }
  .rivals { gap: 4px; padding: 3px 8px 0 0; }
  .middle, .rerun .middle:not(.bare) { --keep: 104px; } .middle { --size: clamp(40px, calc((100cqh - var(--keep)) / 1.4), 88px); gap: 7px 10px; } .stock { flex-direction: column; gap: 6px; width: 106px; }
  .stock .odds { flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 3px; width: 100%; min-height: 32px; align-content: start; font-size: 11.5px; text-align: center; } .odds svg, .tail { display: none; } .odds b { font-size: 13px; } .memo { gap: 3px; } .memo li { padding: 1px 7px; font-size: 11px; } .memo .cap { display: none; }
  .bar { min-height: 0; padding: 2px 8px 0 0; } .turn { gap: 4px; } .hint { padding: 3px 12px; font-size: 13px; } .act { min-height: 41px; padding: 0 13px; }
  .mine { min-height: 100px; padding: 0 8px 3px 0; } .mine .none { min-height: 90px; } .tags { left: 4px; font-size: 11.5px; } .seal { padding: 3px 7px; font-size: 13px; }
  .big-card { width: 27cqh; } .scene { gap: 2px; } .scene b, .fx-bomb b, .fx-boom b { font-size: 32px; } .fx-stamp b { font-size: 34px; } .peek { gap: 6px; padding: 10px 16px; }
}
/* 横屏复盘：只剩一条窄缝，保住局面本身 */
@container kit (max-height: 199.98px) { .bar, .memo, .stock .odds { display: none; } .middle, .rerun .middle:not(.bare) { --keep: 12px; } .board { grid-template: 'center rivals' auto 'center mine' minmax(0, 1fr) / 38% minmax(0, 1fr); } .mine { min-height: 0; overflow: hidden; } .mine .none { min-height: 0; } .mine :deep(.card-fan) { padding-top: 7px; } .tags { z-index: 6; top: auto; bottom: 5px; left: auto; right: 10px; max-width: 110px; } .tags span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
.peek.broadcast span:not(.kitty-card) { width: min(110px, 18cqw, 28cqh); }
.peek.broadcast > div { gap: clamp(3px, 1vmin, 10px); }
.expanded .act { min-width: 0; padding-inline: clamp(4px, 1.8vmin, 14px); }
.expanded .acts { gap: clamp(3px, 1vmin, 8px); }
@container kit (max-height: 199.98px) {
  .board.expanded { grid-template: 'center rivals' auto 'center bar' minmax(35px, 1fr) 'center mine' minmax(50px, 1.35fr) / 36% minmax(0, 1fr); }
  .expanded .bar { display: grid; min-height: 0; padding: 1px; overflow-y: auto; }
  .expanded .hint { display: none; }
  .expanded .act, .expanded .acts :deep(.ui-button) { min-height: 32px; padding-inline: 4px; font-size: clamp(11px, 6vmin, 13px); }
  .peek.broadcast { gap: 3px; padding: 4px; }
  .peek.broadcast p { display: none; }
}
</style>
