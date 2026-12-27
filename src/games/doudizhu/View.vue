<script lang="ts">
/** 每个会话已经演过开局发牌的场次 */
const dealt = new WeakMap<object, number>()
</script>

<script setup lang="ts">
import { AlarmClock, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import ActionMark from '../shared/ActionMark.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { playCalls, preloadCalls, stopCalls } from '../../design-system/voicePack'
import { tableCalls } from './calls'
import { useSeconds } from './clock'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CardFan from '../shared/CardFan.vue'
import { cardName } from '../shared/cards'
import PlayingCard from '../shared/PlayingCard.vue'
import { vAnchor } from '../social/anchor'
import CardCounter from './CardCounter.vue'
import { type Combo, comboName, follows, isBomb, KIND_NAME, read, sortCards } from './combos'
import CompactBoard from './CompactBoard.vue'
import MiniCards from './MiniCards.vue'
import PlayedCards from './PlayedCards.vue'
import RoleIcon from './RoleIcon.vue'
import RoundRecap from './RoundRecap.vue'
import { bombBudget, bombCount, countedBombs, type DdzAction, type DdzState, deciding, nextOf, outside, playProblem, robbing, stakeOf, timesOf, totalsOf, waitingFor } from './rules'
import SeatPanel from './SeatPanel.vue'
import { leads } from './split'
import TableFx, { type Fx } from './TableFx.vue'

const props = defineProps<{ session: GameSession<DdzState, DdzAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
const replaying = computed(() => props.session.mode === 'replay')
/** 观战与复盘时底部固定显示 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const seated = computed(() => props.session.mySeat !== null && !replaying.value)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const anchorId = (seat: Seat) => props.session.players[seat]?.id ?? null

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<DdzState>(props.session.state)
const animating = ref(false)
const news = ref('')
const fx = ref<Fx | null>(null)
/** 正在发牌：手牌一张张落下 */
const dealing = ref(false)
/** 一局刚结束，先看一眼各家剩的牌再弹小结 */
const folded = ref(false)
const counting = ref(false)
const queue: Array<{ events: GameEvent[]; state: DdzState }> = []
let alive = true, serial = 0
const sleeping = new Set<() => void>()
/** 积压时加快，AI 连着走也不让人干等 */
const pace = () => (queue.length > 2 ? 0.35 : queue.length ? 0.65 : 1)
function wait(ms: number) {
  if (document.hidden) return Promise.resolve()
  return new Promise<void>((done) => {
    const finish = () => { clearTimeout(timer); sleeping.delete(finish); done() }
    const timer = setTimeout(finish, ms * pace())
    sleeping.add(finish)
  })
}
const wake = () => {
  if (!document.hidden) return
  counting.value = false
  for (const finish of [...sleeping]) finish()
}
document.addEventListener('visibilitychange', wake)
onBeforeUnmount(() => { alive = false; stopCalls(); document.removeEventListener('visibilitychange', wake); [...sleeping].forEach((finish) => finish()); timers.forEach(clearTimeout) })
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }

const find = (selector: string) => root.value?.querySelector(selector) ?? null
const fly = (from: Element | null, to: Element | null, duration = 320, arc?: number, catcher?: Element | null) => Promise.race([flyTo(from, to, { duration: duration * pace(), arc, catcher }), wait(duration + 200)])
function edit(change: (s: DdzState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as DdzState; change(s); shown.value = s }
function show(kind: Fx['kind'], text: string, note = '', ms = 1000) {
  const key = ++serial
  fx.value = { key, kind, text, note }
  later(() => { if (fx.value?.key === key) fx.value = null }, ms)
}
function quake(strength: number) {
  if (reducedMotion() || document.hidden) return
  find('.layout')?.animate([0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k, i) => ({ transform: `translate(${k * strength}px, ${(i % 2 ? 0.6 : -0.5) * k * strength}px)` })), { duration: 480, easing: 'ease-out' })
}

props.session.onEvents((events, state) => {
  // 局间有人点了「下一局」：只更新等谁，不进演出，免得小结闪一下
  if (!animating.value && events.every((e) => e.type === 'ready')) { shown.value = state; return }
  queue.push({ events, state })
  if (!animating.value) void run()
})
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 页面在后台或积压太多：不演了，直接到最新
    if (!document.hidden && queue.length < 5) {
      try { for (const e of events) { if (!alive) return; await perform(e, state) } } catch (error) { console.warn('[doudizhu] 演出中断，直接显示结果', error) }
    }
    dealing.value = false
    revealing.value = false
    shown.value = state
  }
  animating.value = false
  news.value = ''
  shown.value = props.session.state
}
/** 开局的那次发牌没有事件：第一次打开这一局、还没人叫牌时补演一次；悔棋重建界面时不再演 */
onMounted(() => {
  if (!replaying.value) preloadCalls()
  const st = props.session.state, key = props.conn?.room.info?.round ?? 0
  if (replaying.value || dealt.get(props.session) === key) return
  dealt.set(props.session, key)
  if (st.phase !== 'bid' || st.round !== 1 || st.fails || st.bids.length) return
  queue.push({ events: [{ type: 'deal', round: 1, first: st.first, again: false, fails: 0 }], state: st })
  void run()
})
const stackOf = (seat: Seat) => (seat === me.value ? find('.hand .spread') ?? find('.hand') : find(`[data-seat="${seat}"] [data-stack]`))
const zoneOf = (seat: Seat) => find(`[data-zone="${seat}"]`)

async function perform(e: GameEvent, final: DdzState) {
  const mine = e.seat === props.session.mySeat && !replaying.value
  if (!replaying.value && !document.hidden) {
    if (e.type === 'deal') stopCalls()
    else if (queue.length < 2) playCalls(tableCalls(e, final, me.value))
  }
  switch (e.type) {
    case 'deal': {
      folded.value = false
      selected.value = []
      news.value = e.again ? '重新发牌' : final.options.lazy && e.round > 1 ? `第 ${e.round} 局，不洗牌，切一下就发` : `第 ${e.round} 局，发牌`
      const held = final.hands[me.value]!.filter((card) => final.landlord !== me.value || !final.bottom.includes(card))
      shown.value = { ...final, phase: 'bid', turn: e.first, hands: [[], [], []], counts: [0, 0, 0], bottom: [], bids: [], bid: 0, landlord: null, last: null, table: [null, null, null], moves: [], turnUntil: 0, restUntil: 0, ...(final.options.double ? { stakes: null } : {}) }
      dealing.value = true
      await nextTick()
      for (let i = 0; i < 17; i++) {
        // 每人每轮一张；飞行的牌只画一半，手机上不卡
        for (let k = 0; k < 3; k++) if ((i + k) % 2 === 0 || k === me.value) void fly(find('.pack .playing-card'), stackOf(k), 300, 26)
        if (i % 2 === 0) play('card')
        await wait(52)
        edit((s) => { s.counts = s.counts.map(() => i + 1); s.hands[me.value] = held.slice(0, i + 1); if (replaying.value) s.hands = final.hands })
      }
      await wait(260)
      dealing.value = false
      break
    }
    case 'bid': {
      const text = said(e as unknown as { value: number; rob: boolean })
      news.value = `${nameOf(e.seat)}：${text}`
      edit((s) => { s.bids.push({ seat: e.seat, value: e.value, rob: e.rob }); if (e.value && !e.rob) s.bid = e.value; if (e.value && e.rob) s.robs++; s.turnUntil = 0 })
      play(e.value ? 'pop' : 'tick')
      if (mine) vibrate(10)
      await wait(620)
      break
    }
    case 'void':
      show('void', '都不叫，重新发牌', e.fails >= 3 ? '这次由最先叫牌的人直接当地主' : `连续第 ${e.fails} 次流局`, 1300)
      play('slide')
      await wait(1250)
      break
    case 'landlord': {
      revealing.value = true
      news.value = e.forced ? `连续流局，${nameOf(e.seat)}直接当地主` : `${nameOf(e.seat)}当地主，拿走底牌`
      show('crown', `${nameOf(e.seat)}当地主`, '', 1300)
      play('stamp')
      edit((s) => { s.landlord = e.seat; s.turn = e.seat; s.phase = final.options.double ? 'double' : 'play'; s.bottom = e.bottom; s.bid = e.bid; s.turnUntil = 0; if (final.stakes) s.stakes = { ...final.stakes, done: [false, false, false], value: [null, null, null] } })
      await wait(850)
      for (let i = 0; i < 3; i++) void fly(find(`.bottom .slot:nth-of-type(${i + 1})`), stackOf(e.seat), 420)
      await wait(400)
      play('card')
      edit((s) => { s.counts[e.seat] = 20; if (s.hands[e.seat]!.length) s.hands[e.seat] = sortCards([...s.hands[e.seat]!, ...e.bottom]) })
      if (mine) { fresh.value = e.bottom; later(() => { fresh.value = [] }, 2200) }
      await wait(350)
      revealing.value = false
      break
    }
    case 'stake':
      news.value = `${nameOf(e.seat)}选好了`
      edit((s) => { if (s.stakes) { s.stakes.done[e.seat] = true; if (mine || replaying.value) s.stakes.value[e.seat] = final.stakes?.value[e.seat] ?? null } })
      play(mine ? 'pop' : 'tick')
      if (mine) vibrate(10)
      await wait(300)
      break
    case 'stakes': {
      const who = (e.doubled as boolean[]).flatMap((on, i) => (on ? [i] : []))
      news.value = who.length ? `${who.map(nameOf).join('、')}加倍` : '三家都不加倍'
      edit((s) => { if (s.stakes) s.stakes.value = e.doubled; s.turnUntil = 0 })
      show('chain', who.length === 3 ? '全都加倍' : who.length ? '加倍' : '都不加倍', who.length && who.length < 3 ? who.map(nameOf).join('、') : '', 1300)
      play(who.length ? 'stamp' : 'slide')
      if (who.length) vibrate([12, 30, 12])
      await wait(1250)
      break
    }
    case 'play': await lay(e, mine); break
    case 'pass':
      news.value = `${nameOf(e.seat)}不出`
      edit((s) => { s.table[e.seat] = { cards: [], combo: null }; s.turn = nextOf(e.seat); s.turnUntil = 0 })
      play('tick')
      if (mine) { vibrate(10); selected.value = [] }
      await wait(330)
      break
    case 'lead':
      news.value = `没人压，${nameOf(e.seat)}接着出`
      await wait(420)
      edit((s) => { s.table = [null, null, null]; s.last = null; s.turn = e.seat })
      break
    case 'timeout': news.value = e.seat === null ? '时间到，没选的算不加倍' : `${nameOf(e.seat)}超时`; play('alarm'); break
    case 'spring':
      show('spring', e.kind === 'anti' ? '反春天' : '春天', '倍数再翻一倍', 1950)
      play('sparkle', 3)
      await wait(1800)
      break
    case 'round':
      // 各家剩下的牌摊在桌上，看一眼再弹小结
      fx.value = null
      news.value = e.won ? '地主先出完' : `${nameOf(e.out)}先出完，农民赢了`
      edit((s) => { s.hands = final.hands; s.phase = final.phase; s.landlord = final.landlord; s.records = final.records })
      play(props.session.mySeat === null || e.gains[me.value] > 0 ? 'success' : 'lose')
      await wait(1700)
      break
  }
}
async function lay(e: GameEvent, mine: boolean) {
  const { seat, cards } = e as unknown as { seat: Seat; cards: string[] }, combo = e.combo as Combo, zone = zoneOf(seat)
  news.value = `${nameOf(seat)}出 ${comboName(combo)}`
  play('card')
  if (mine) vibrate(10)
  // 自己的牌从手里飞出去；别人的从牌背那儿飞出几张
  const from = seat === me.value ? cards.map((card) => find(`.hand [data-card="${card}"] .playing-card`)) : Array.from({ length: Math.min(4, cards.length) }, () => find(`[data-seat="${seat}"] .playing-card`))
  from.forEach((el, i) => { void fly(el, zone, 260 + i * 12, 24) })
  edit((s) => { s.hands[seat] = s.hands[seat]!.filter((card) => !cards.includes(card)); s.table[seat] = null; s.turnUntil = 0 })
  if (seat === me.value) selected.value = selected.value.filter((card) => !cards.includes(card))
  await wait(230)
  edit((s) => {
    if (!s.last) s.table = [null, null, null]
    s.table[seat] = { cards, combo }
    s.counts[seat] = e.left
    s.last = { seat, cards, combo }
    s.moves.push({ seat, cards })
    if (isBomb(combo.kind)) s.bombs[seat]!++
    if (e.left) s.turn = nextOf(seat)
  })
  const { kind } = combo
  if (kind === 'rocket' || kind === 'bomb') {
    show(kind, kind === 'rocket' ? '王炸' : '炸弹', `现在 ${e.times} 倍`, kind === 'rocket' ? 1400 : 1050)
    play('blast', kind === 'rocket' ? 3 : 0)
    vibrate(kind === 'rocket' ? [40, 50, 90] : [30, 40, 50])
    later(() => quake(kind === 'rocket' ? 13 : 9), kind === 'rocket' ? 260 : 90)
    await wait(kind === 'rocket' ? 1250 : 950)
  } else if (kind.startsWith('plane')) { show('plane', KIND_NAME[kind], '', 1100); play('whoosh'); await wait(850) }
  else if (kind === 'straight' || kind === 'pairs') { show('chain', KIND_NAME[kind], '', 1000); play('combo', Math.min(7, combo.len)); await wait(560) }
  else { play('stamp'); await wait(300) }
  if (e.left > 0 && e.left <= 2) { play('alarm'); news.value = `${nameOf(seat)}只剩 ${e.left} 张`; await wait(260) }
}

// ---------------- 桌面 ----------------
const s = computed(() => shown.value)
const bidding = computed(() => s.value.phase === 'bid')
const doubling = computed(() => s.value.phase === 'double')
/** 三家的加倍刚翻开，地主还没出第一手：选了什么先摆在各人面前 */
const unveiled = computed(() => s.value.phase === 'play' && !!s.value.stakes && !s.value.moves.length)
const settled = computed(() => s.value.phase === 'rest' || s.value.phase === 'over')
/** 现在该他动 */
const due = (seat: Seat) => !settled.value && (doubling.value ? deciding(s.value).includes(seat) : s.value.turn === seat)
/** 翻开以后才标出来；复盘全明牌时照实显示 */
const twice = (seat: Seat) => !!s.value.stakes?.value[seat] && (!doubling.value || replaying.value)
/** 下家坐右边，上家坐左边 */
const right = computed(() => nextOf(me.value)), left = computed(() => nextOf(right.value))
const totals = computed(() => totalsOf(s.value))
const roleOf = (seat: Seat) => (s.value.landlord === null ? null : seat === s.value.landlord)
const times = computed(() => (settled.value ? s.value.records.at(-1)!.times : timesOf(s.value)))
const capLabel = computed(() => !s.value.options.xBombCap ? '' : bombBudget(s.value) === 0 ? '炸已满' : '炸' + countedBombs(s.value) + '/' + s.value.options.xBombCap)
/** 有人加倍时，两个农民和地主之间各算多少倍 */
const paired = computed(() => {
  const st = s.value, lord = st.landlord, on = st.stakes?.value
  if (lord === null || !on || doubling.value || !on.some(Boolean)) return ''
  return `加倍后，${[0, 1, 2].filter((i) => i !== lord).map((i) => `${nameOf(i)}和地主之间 ${times.value * stakeOf(lord, i, on)} 倍`).join('，')}。`
})
const timesTip = computed(() => {
  const st = s.value, blown = bombCount(st)
  if (st.options.xBombCap) return `炸弹限倍 · 现在 ${times.value} 倍|全桌前 ${st.options.xBombCap} 炸翻倍，含王炸。已打 ${blown} 炸，生效 ${countedBombs(st)} 次。抢地主和春天另算。${paired.value}`
  return `现在 ${times.value} 倍|${st.options.rob ? '叫地主 1' : `叫分 ${Math.max(1, st.bid)}`}${st.robs ? `，抢 ${st.robs} 次` : ''}${blown ? `，炸弹 ${blown} 个` : ''}。每个炸弹、王炸、抢地主和春天都翻一倍；地主输赢是两份。${paired.value}`
})
function said({ value, rob }: { value: number; rob: boolean }) { return s.value.options.rob ? (rob ? (value ? '抢地主' : '不抢') : value ? '叫地主' : '不叫') : value ? `${value} 分` : '不叫' }
/** 某个座位面前的文字：叫了几分、不出 */
function speech(seat: Seat) {
  if (settled.value) return s.value.hands[seat]!.length ? '' : '出完了'
  if (doubling.value || unveiled.value) { const { done, value } = s.value.stakes ?? { done: [], value: [] }; return value[seat] === null || value[seat] === undefined ? (done[seat] ? '选好了' : '') : value[seat] ? '加倍' : '不加倍' }
  if (bidding.value) { const b = s.value.bids.filter((x) => x.seat === seat).at(-1); return b ? said(b) : '' }
  return s.value.table[seat] && !s.value.table[seat]!.cards.length ? '不出' : ''
}
const zones = computed(() => [left.value, me.value, right.value].map((seat, i) => {
  const st = s.value, rest = settled.value && st.hands[seat]!.length ? st.hands[seat]! : null
  // 轮到谁，谁面前上一圈的牌就先收起来
  const laid = rest || (st.turn === seat && st.phase === 'play' && !animating.value && !replaying.value) ? null : st.table[seat]
  return { seat, side: (['left', 'mid', 'right'] as const)[i]!, cards: rest ?? laid?.cards ?? [], combo: rest ? null : laid?.combo ?? null, rest: !!rest, text: laid || settled.value || bidding.value || doubling.value || unveiled.value ? speech(seat) : '', top: !settled.value && st.last?.seat === seat }
}))

// ---------------- 手牌 ----------------
const hand = computed(() => s.value.hands[me.value]!)
const selected = ref<string[]>([])
/** 刚拿到的底牌，亮一会儿 */
const fresh = ref<string[]>([])
watch(hand, (cards) => { if (selected.value.some((c) => !cards.includes(c))) selected.value = selected.value.filter((c) => cards.includes(c)) })
const live = computed(() => seated.value && !props.session.result)
const canAct = computed(() => live.value && props.session.isMyTurn && !props.session.busy && !animating.value)
const canPlay = computed(() => canAct.value && s.value.phase === 'play')
const canBid = computed(() => canAct.value && bidding.value)
const canDouble = computed(() => canAct.value && doubling.value)
const box = ref({ w: 375, h: 600 })
// 只有回看时才可用只读小牌条。实战任何高度都保留出牌和下一局。
const compact = computed(() => replaying.value && box.value.h < 215)
const low = computed(() => box.value.w >= 410 && box.value.h < 480)
const tiny = computed(() => low.value && box.value.h < 245)
// 极矮横屏留一整行给出牌，底部左右分配手牌和操作。复盘保持原来的明牌区。
const illustrated = computed(() => box.value.w >= 340 && (!low.value || (box.value.w >= 600 && box.value.h >= 250)))
const sideActions = computed(() => tiny.value && seated.value && box.value.w >= 560 && box.value.h >= 200)
const wide = computed(() => box.value.w >= 760 && box.value.h >= 480)
// 常规横桌给 20 张牌留出 19 个大于半牌宽的间距，点牌面中心仍选中本张。
// 只按满手计算上限，出牌后手牌不会突然长高。极矮屏另有并排操作区。
const fullRow = computed(() => low.value && !tiny.value && box.value.w >= 500)
const fanSize = computed(() => {
  const { w, h } = box.value
  if (fullRow.value) {
    // 牌桌刚够上下排布时先留出座签、操作栏、选牌上移和双排出牌区。
    const maxHeight = h - 184
    return Math.min(68, Math.round(h * .21), Math.floor((w - 14) / 11), Math.floor(maxHeight / 1.4))
  }
  if (low.value) return Math.round(Math.max(36, Math.min(68, h * .19, (w - 24) / 8.8)))
  return wide.value ? (h >= 700 ? 100 : 86) : h < 480 ? 48 : h < 600 ? 58 : 70
})
const perRow = computed(() => low.value ? { left: 10, mid: 10, right: 10 } :
  box.value.w < 540 ? { left: 7, mid: 14, right: 7 } : { left: 9, mid: 12, right: 9 })
const room = computed(() => box.value.w - (fullRow.value ? 10 : low.value ? 20 : wide.value ? 48 : 16))
// 矮横屏已按 20 张限制牌宽，间距由 CardFan 自适应。强设最小间距会把宽而矮的牌桌误分两排。
const fanGap = computed(() => low.value ? 0 : box.value.w >= 540 ? 27 : 26)
/** 始终按满手留高度，轮到自己或手牌变少时操作按钮不跳动。 */
const handHeight = computed(() => {
  const card = Math.round(Math.min(fanSize.value, Math.max(48, room.value * .19)))
  const extraRow = (room.value - card - 4) / 19 < fanGap.value
  return Math.round(card * 1.4) + (extraRow ? Math.round(card * .62) : 0) + (low.value ? 19 : 24)
})
let observer: ResizeObserver | null = null, measuring = 0
onMounted(() => {
  const measure = () => { if (root.value) box.value = { w: root.value.clientWidth, h: root.value.clientHeight } }
  measure()
  // 等下一帧再改：在观察回调里直接改布局，浏览器会报「ResizeObserver loop」
  observer = new ResizeObserver(() => { cancelAnimationFrame(measuring); measuring = requestAnimationFrame(measure) })
  observer.observe(root.value!)
})
onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(measuring) })

/** 双击空白处取消选择；触屏的双击事件不可靠，自己数两下 */
let tapped = 0
function blank(e: MouseEvent) {
  if ((e.target as Element).closest('button, .held, .recap')) { tapped = 0; return }
  counting.value = false
  const now = performance.now()
  if (now - tapped < 380 && selected.value.length) { selected.value = []; play('slide'); tapped = 0 } else tapped = now
}

const picked = computed(() => (selected.value.length ? read(selected.value, s.value.last?.combo ?? null) : null))
/** 提示行里的牌型名不从中间断行 */
const nameIn = (combo: Combo) => comboName(combo).replace(/ /g, '\u00a0')
const target = computed(() => (s.value.last ? nameIn(s.value.last.combo) : ''))
/** 能压过上家的全部方案；自己先出时按拆好的牌给 */
const ideas = computed(() => (live.value && s.value.phase === 'play' && hand.value.length ? (s.value.last ? (s.value.last.seat === me.value ? [] : follows(hand.value, s.value.last.combo)) : leads(hand.value)) : []))
const idea = ref(-1)
watch(() => [s.value.moves.length, s.value.round, s.value.turn], () => { idea.value = -1 })
const waitText = computed(() => { const who = props.session.active.filter((x) => x !== (doubling.value ? props.session.mySeat : me.value)); return !who.length ? '稍等' : doubling.value ? `等 ${who.map(nameOf).join('、')} 选加不加倍` : `等 ${nameOf(s.value.turn)} ${bidding.value ? '叫牌' : '出牌'}` })
const whyPlay = computed(() => (!canPlay.value ? `还没轮到你，${waitText.value}` : playProblem(s.value, me.value, selected.value)))
const whyPass = computed(() => (!canPlay.value ? `还没轮到你，${waitText.value}` : s.value.last ? null : '轮到你先出，不能不出'))
const whyHint = computed(() => (!canPlay.value ? `还没轮到你，${waitText.value}` : ideas.value.length ? null : `没有能压过 ${target.value} 的牌`))

/** 点了不能用的按钮：在提示行里说原因 */
const nudge = ref('')
let nudged: ReturnType<typeof setTimeout> | undefined
function refuse(reason: string) { play('error'); nudge.value = reason; clearTimeout(nudged); nudged = setTimeout(() => { nudge.value = '' }, 2200) }
onBeforeUnmount(() => clearTimeout(nudged))
watch(selected, () => { nudge.value = '' })
function send(action: DdzAction) { nudge.value = ''; props.session.dispatch(action) }
function submit() { if (whyPlay.value) refuse(whyPlay.value); else send({ type: 'play', cards: [...selected.value] }) }
function skip() { if (whyPass.value) refuse(whyPass.value); else { selected.value = []; send({ type: 'pass' }) } }
function suggest() {
  if (whyHint.value) { refuse(whyHint.value); return }
  idea.value = (idea.value + 1) % ideas.value.length
  selected.value = ideas.value[idea.value]!
  play('tick')
}
const choices = computed(() => {
  const st = s.value
  if (st.options.rob) return robbing(st) ? [{ value: 0, label: '不抢', why: '' }, { value: 1, label: '抢地主 ×2', why: '' }] : [{ value: 0, label: '不叫', why: '' }, { value: 1, label: '叫地主', why: '' }]
  return [0, 1, 2, 3].map((value) => ({ value, label: value ? `${value} 分` : '不叫', why: value && value <= st.bid ? `前面已经叫了 ${st.bid} 分，要叫得更高` : '' }))
})
function call(value: number, why: string) { if (!canBid.value) refuse(`还没轮到你，${waitText.value}`); else if (why) refuse(why); else send({ type: 'bid', value }) }
function raise(on: boolean) { if (canDouble.value) send({ type: 'double', on }); else refuse(waitText.value) }

const tip = computed(() => {
  const st = s.value
  if (props.session.result && !animating.value) return '对局结束'
  if (nudge.value) return nudge.value
  if (animating.value && news.value) return news.value
  if (settled.value) return replaying.value ? '这一局打完了，各家剩牌摊在桌上' : '准备下一局'
  if (canBid.value) return st.options.rob ? (robbing(st) ? `抢一次翻一倍，现在 ${times.value} 倍` : '要不要叫地主？') : st.bid ? `现在最高 ${st.bid} 分，要叫就得更高` : '轮到你叫分，分越高输赢越大'
  if (canDouble.value) return st.landlord === me.value ? '要加倍吗？输赢都翻一倍' : '要加倍吗？只翻你和地主的'
  if (doubling.value) { const mine = live.value ? st.stakes?.value[me.value] ?? null : null; return replaying.value ? '三家暗选加不加倍' : `${mine === null ? '' : `你选了${mine ? '加倍' : '不加倍'}，`}${waitText.value}` }
  if (!live.value || !props.session.isMyTurn) {
    const ready = picked.value && live.value ? `先选好了 ${nameIn(picked.value)}，` : ''
    return st.last && !bidding.value ? `${ready}等 ${nameOf(st.turn)} 压 ${target.value}` : `${ready}等 ${nameOf(st.turn)} ${bidding.value ? '叫牌' : '先出'}`
  }
  if (selected.value.length) {
    if (!whyPlay.value && picked.value && isBomb(picked.value.kind) && st.options.xBombCap) {
      return nameIn(picked.value) + (bombBudget(st) ? ' · 翻至 ' + times.value * 2 + ' 倍' : ' · 不再翻倍')
    }
    const order = idea.value >= 0 && ideas.value[idea.value]?.join() === selected.value.join() && ideas.value.length > 1 ? `提示 ${idea.value + 1}/${ideas.value.length}：` : ''
    return whyPlay.value && canPlay.value ? whyPlay.value : `${order}${picked.value ? nameIn(picked.value) : ''}`
  }
  if (!st.last) return '轮到你先出，选一手牌'
  return ideas.value.length ? `压过${nameOf(st.last.seat)}的 ${target.value}，或者不出` : `没有能压过 ${target.value} 的牌，点「不出」`
})
const mood = computed(() => (nudge.value ? 'bad' : canPlay.value && selected.value.length ? (whyPlay.value ? 'bad' : 'good') : canAct.value ? 'call' : ''))

// ---------------- 记牌器与限时 ----------------
// 记牌签只在当前这手展开。发牌和亮底牌时自动展示三张牌，保留原有飞行动画的落点。
const revealing = ref(false)
const flashBottom = computed(() => dealing.value || revealing.value)
function toggleCounter() { counting.value = !counting.value; play('tick') }
watch([() => s.value.phase, () => s.value.turn, () => s.value.round, me, selected], () => { counting.value = false })
const base = computed(() => {
  const st = s.value, bombs = st.bombs.reduce((a, b) => a + b, 0)
  return [st.options.rob ? '底分 1' : st.bid ? '叫分 ' + st.bid : '待叫分', st.robs ? '抢 ' + st.robs + ' 次' : '', bombs ? '炸弹 ' + bombs + ' 个' : ''].filter(Boolean).join(' · ')
})
function shortcut(e: KeyboardEvent) {
  if (!live.value || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || document.hidden) return
  const focus = document.activeElement
  if (focus?.closest('input, textarea, select, [contenteditable], [role="textbox"]') || document.querySelector('[aria-modal="true"], .tour')) return
  if (e.key === 'Escape') {
    if (counting.value) counting.value = false
    else if (selected.value.length) selected.value = []
    else return
  } else if (e.key.toLowerCase() === 'h' && canPlay.value) suggest()
  else if (e.key === 'Enter' && canPlay.value && !focus?.closest('button, a, [role="button"]') && !whyPlay.value) submit()
  else return
  e.preventDefault()
}
onMounted(() => window.addEventListener('keydown', shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut))
const unseen = computed(() => outside(s.value, seated.value || (replaying.value && props.session.mySeat !== null) ? me.value : null))
/** 复盘全明牌时直接摊开对手的牌，不用记牌器 */
const open = computed(() => replaying.value && !settled.value && !!(s.value.hands[left.value]!.length || s.value.hands[right.value]!.length))
const clock = () => tableNow(props.session, props.conn)
const deadline = () => !replaying.value && !settled.value ? s.value.turnUntil : 0
const leftSeconds = useSeconds(deadline, clock)
const seconds = computed(() => deadline() ? (s.value.options.xTimeBank && s.value.phase === 'play' ? leftSeconds.value : Math.min(s.value.options.limit, leftSeconds.value)) : null)
const bankInfo = '留时牌|每小局一次。自己出牌时，点加时按钮延长本次截止时间。不能用于叫牌或加倍。'
const hasBank = computed(() => seated.value && s.value.phase === 'play' && s.value.bank?.[me.value])
function extend() {
  if (hasBank.value && canPlay.value && clock() < s.value.turnUntil) send({ type: 'extend', until: s.value.turnUntil })
}
watch(seconds, (n) => { if (n !== null && n > 0 && n <= 5 && canAct.value) play('tick') })

const waitingNames = computed(() => { const list = waitingFor(s.value).filter((x) => x !== props.session.mySeat); return list.length ? `等 ${list.map(nameOf).join('、')}` : '' })
const canGo = computed(() => live.value && s.value.phase === 'rest' && props.session.active.includes(me.value) && !props.session.busy)
const signed = (n: number) => `${n > 0 ? '+' : ''}${n} 分`
</script>

<template>
  <div ref="root" class="ddz" @click="blank">
    <CompactBoard v-if="compact" :s="s" :order="[left, me, right]" :name-of="nameOf" :said="speech" :tip="tip" />
    <div v-else class="layout" :class="{ replaying, low, sideActions, fullRow, reading: counting && !flashBottom }">
      <SeatPanel v-for="p in [{ seat: left, right: false }, { seat: right, right: true }]" :key="p.seat" v-anchor.main="anchorId(p.seat)" :class="p.right ? 'at-right' : 'at-left'" :seat="p.seat" :name="nameOf(p.seat)" :landlord="roleOf(p.seat)" :count="s.counts[p.seat]!" :total="totals[p.seat]!" :active="due(p.seat)" :twice="twice(p.seat)" :right="p.right" :left="due(p.seat) ? seconds : null" :quiet="replaying" />

      <button class="mid toggle" type="button" data-tour="step-1" data-table-keep aria-label="底牌、倍数和记牌器"
        :aria-expanded="counting" :data-tip="timesTip" :disabled="flashBottom" @click.stop="toggleCounter">
        <ActionMark kind="count" /><span>记牌</span><small v-if="!capLabel" class="num">{{ s.round }}/{{ s.options.rounds }}</small>
        <span v-else class="cap-label num" :data-tip="timesTip" data-tip-tap @click.stop>{{ capLabel }}</span>
      </button>
      <section v-if="flashBottom || counting" class="ticket" data-table-keep :class="{ flash: flashBottom }" @click.stop>
        <div class="summary">
          <span class="bottom" :class="{ pack: dealing }" aria-label="底牌">
            <span v-for="i in 3" :key="i" class="slot" :class="{ up: !bidding && s.bottom.length }">
              <PlayingCard :key="bidding ? i : s.bottom[i - 1]" :card="bidding ? null : s.bottom[i - 1] ?? null" />
            </span>
          </span>
          <div v-if="!flashBottom" class="factors">
            <b class="num" :class="{ hot: times > 3 }"><span v-if="!low">第 {{ s.round }} 局 ·</span><RollingNumber :value="times" /> 倍</b>
            <small v-if="capLabel" data-tip-tap :data-tip="timesTip">{{ bombCount(s) }} 炸计 {{ countedBombs(s) }} 次</small>
            <small v-else-if="!low">{{ base }}</small>
            <small v-else-if="!canAct && seconds !== null" class="num" :class="{ late: seconds <= 5 }">{{ seconds }} 秒</small>
          </div>
        </div>
        <CardCounter v-if="!flashBottom && !open && !settled" :cards="unseen" />
        <button v-if="!flashBottom" class="fold" type="button" aria-label="收起记牌签" @click="toggleCounter"><X :size="18" /></button>
      </section>
      <div v-if="open" class="opened"><MiniCards :cards="s.hands[left]!" /><MiniCards class="flip" :cards="s.hands[right]!" /></div>

      <section class="felt" aria-label="牌桌">
        <div v-for="z in zones" :key="z.seat" class="zone" :class="[`z-${z.side}`, { top: z.top, brief: z.cards.length <= 6 }]" :data-zone="z.seat">
          <template v-if="z.cards.length"><MiniCards v-if="tiny && !sideActions" :cards="z.cards" /><PlayedCards v-else :key="z.cards.join()" :cards="z.cards" :combo="z.combo" :per="perRow[z.side]" /><small v-if="z.rest">剩 {{ z.cards.length }} 张</small><small v-else-if="z.combo && z.cards.length > 3">{{ comboName(z.combo) }}</small></template>
          <em v-else-if="z.text" :key="z.text" class="say">{{ z.text }}</em>
        </div>
      </section>

      <div class="controls" data-table-keep>
        <div class="status">
          <span class="self" v-anchor.main="anchorId(me)" :class="{ on: due(me), few: s.counts[me]! > 0 && s.counts[me]! <= 2 }"><RoleIcon v-if="roleOf(me) !== null" :landlord="roleOf(me)!" /><b>{{ replaying || !seated ? nameOf(me) : roleOf(me) === null ? '你' : roleOf(me) ? '地主' : '农民' }}</b><i v-if="twice(me)" class="twice" aria-label="加倍了">×2</i><small class="num">{{ s.counts[me] }} 张</small><span class="total"><RollingNumber :key="me" :value="totals[me]!" :format="signed" /></span><FloatingDelta :key="`d${me}`" class="rise" :value="replaying ? undefined : totals[me]!" /></span>
          <p class="tip" :class="mood" aria-live="polite">{{ tip }}</p>
        </div>

        <div v-if="seated" class="acts" data-tour="step-3">
          <span v-if="canAct && seconds !== null" class="clock num" :class="{ late: seconds <= 5 }" data-tip-tap :data-tip="hasBank ? bankInfo : undefined"><AlarmClock v-if="!hasBank" :size="16" />{{ seconds }}</span>
          <UiButton v-if="hasBank && canPlay" class="act extend" data-act="extend" size="sm" :disabled="!seconds" @click="extend">+{{ s.options.xTimeBank }}秒</UiButton>
          <span v-else-if="hasBank" class="cap-label" data-tip-tap :data-tip="bankInfo" tabindex="0">留{{ s.options.xTimeBank }}秒</span>
          <template v-if="bidding"><UiButton v-for="c in choices" :key="c.label" :data-act="`bid-${c.value}`" :variant="c.value ? 'primary' : 'secondary'" class="act" :class="{ off: !canBid || c.why }" :aria-disabled="!canBid || !!c.why" @click="call(c.value, c.why)"><ActionMark v-if="illustrated && c.value === 3" kind="bid" />{{ c.label }}</UiButton></template>
          <template v-else-if="doubling">
            <UiButton class="act" data-act="double-0" :class="{ off: !canDouble }" :aria-disabled="!canDouble" @click="raise(false)">不加倍</UiButton>
            <UiButton class="act" data-act="double-1" variant="primary" :class="{ off: !canDouble }" :aria-disabled="!canDouble" @click="raise(true)">加倍 ×2</UiButton>
          </template>
          <template v-else-if="!settled">
            <UiButton class="act" data-act="pass" :class="{ off: whyPass }" :aria-disabled="!!whyPass" @click="skip">不出</UiButton>
            <UiButton class="act" data-act="hint" aria-keyshortcuts="H" title="提示（H）" :class="{ off: whyHint }" :aria-disabled="!!whyHint" @click="suggest"><ActionMark v-if="illustrated" kind="hint" />提示</UiButton>
            <UiButton class="act" data-act="play" aria-keyshortcuts="Enter" title="出牌（Enter）" variant="primary" :class="{ off: whyPlay }" :aria-disabled="!!whyPlay" @click="submit"><ActionMark v-if="illustrated" kind="play" />出牌</UiButton>
          </template>
          <UiButton v-else-if="folded && !session.result" class="act" @click="folded = false">看小结</UiButton>
        </div>

      </div>
      <section class="hand" data-table-keep data-tour="step-2" :class="{ idle: live && !animating && !session.isMyTurn }" :style="{ height: `${handHeight}px` }">
        <CardFan v-if="hand.length && !settled" v-model="selected" :cards="hand" multiple box-select :disabled="!live" :size="fanSize" :min-gap="fanGap" :label-of="cardName"><template #card="{ card, covered }"><PlayingCard :card="card" :class="{ fresh: fresh.includes(card), covered }" :lift="live && wide" /></template></CardFan>
        <span v-else-if="!hand.length && s.counts[me] && !settled" class="blind"><span v-for="i in s.counts[me]" :key="i"><PlayingCard /></span></span>
      </section>
    </div>

    <TableFx :fx="fx" />
    <RoundRecap v-if="settled && !animating && !folded && !replaying && !compact" :s="s" :name-of="nameOf" :me="seated ? me : null" :can-go="canGo" :clock="clock" :waiting="waitingNames" @go="send({ type: 'ready' })" @fold="folded = true" />
  </div>
</template>

<style scoped>
.ddz { position: relative; height: 100%; overflow: hidden; container: ddz / size; }
.layout { --laid: 48px; display: grid; grid-template: 'left mid right' auto 'more more more' auto 'felt felt felt' minmax(0, 1fr) 'controls controls controls' auto 'hand hand hand' auto / minmax(0, 1fr) auto minmax(0, 1fr); gap: 0 9px; height: 100%; padding: 8px 8px max(4px, var(--board-safe-bottom, env(safe-area-inset-bottom))); }
/* 座位下沿的「只剩几张」会垂到木桌上，要压在桌面之上 */
.at-left, .at-right { z-index: 2; align-self: start; } .at-left { grid-area: left; } .at-right { grid-area: right; }

/* 记牌签展开时借用座签一行，出牌区随之调整，手牌和操作栏保持原位。 */
.mid { grid-area: mid; justify-self: center; align-self: center; }
.mid.toggle { border-image: var(--nib-sm); background: var(--surface); color: var(--text-h); font-weight: 750; }
.mid small { font-size: 12px; color: var(--text); }
.cap-label { color: var(--accent); font-size: clamp(11px, 3vmin, 13px); white-space: nowrap; }
.acts .act.extend { flex: none; padding-inline: 4px; font-size: clamp(12px, 3.5vmin, 14px); }
.ticket {
  position: absolute; z-index: 8; top: 6px; left: 50%; transform: translateX(-50%);
  display: grid; gap: 7px; width: min(460px, calc(100% - 16px)); padding: 9px 12px;
  border: 1.5px solid var(--border-strong); border-image: var(--nib-ctl); border-radius: 15px;
  background: var(--surface-2); color: var(--text-h); box-shadow: 0 3px 0 var(--edge-3d), var(--shadow-2);
}
.summary { display: flex; align-items: center; justify-content: center; gap: 10px; }
.factors { flex: 1; min-width: 0; text-align: center; }
.factors b, .factors small { display: block; line-height: 1.35; }
.factors b { display: flex; align-items: center; justify-content: center; gap: 3px; white-space: nowrap; font-size: 15px; }
.ticket :deep(.counter small) { white-space: nowrap; }
.factors .hot { color: var(--accent); }
.factors small { font-size: 12px; color: var(--text); }
.reading .at-left, .reading .at-right, .reading .toggle { visibility: hidden; }
.reading .ticket {
  position: relative; grid-area: 1 / 1 / 2 / 4; justify-self: center; top: auto; left: auto; transform: none;
  grid-template: 'summary fold' auto 'counter counter' auto / minmax(0, 1fr) auto;
}
.reading .summary { grid-area: summary; }
.ticket :deep(.counter) { grid-area: counter; }
.fold { grid-area: fold; align-self: center; display: grid; place-items: center; width: var(--tap-min, 40px); height: var(--tap-min, 40px); border: 1.5px solid var(--border-strong); border-image: var(--nib-sm); border-radius: 12px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); }
.fold:active { transform: translateY(2px); box-shadow: none; }
.ticket.flash { width: 114px; padding: 4px; pointer-events: none; }
.bottom { position: relative; display: flex; gap: 4px; }
.slot { width: 30px; }
.pack .slot { margin-inline: -11px; }
@media (prefers-reduced-motion: no-preference) {
  .up { animation: turn .45s var(--ease-out) backwards; }
  .up:nth-child(2) { animation-delay: .09s; }
  .up:nth-child(3) { animation-delay: .18s; }
  .reading .ticket { animation: unfold .2s var(--ease-out) backwards; }
  .clock.late { animation: tick .52s ease-in-out infinite alternate; }
}
@keyframes turn { from { transform: rotateY(90deg) scale(1.15); } }
@keyframes unfold { from { transform: translateY(-6px) rotate(-1deg); opacity: .35; } }
@keyframes tick { to { transform: scale(1.08); } }
@container ddz (max-height: 249px) {
  .ticket { top: 2px; padding: 3px 8px; gap: 3px; }
  .slot { width: 24px; }
}
@container ddz (max-width: 375px) {
  .mid small { display: none; }
  .mid.toggle { gap: 2px; padding-inline: 5px; }
  .summary { gap: 4px; }
  .slot { width: 25px; }
}
.opened { grid-area: more; margin-top: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.flip { justify-content: flex-end; }

/* ---- 出牌区 ---- */
.felt { grid-area: felt; display: grid; grid-template: 'l r' minmax(0, 1fr) 'm m' minmax(0, 1fr) / 1fr 1fr; gap: 4px; min-height: 0; padding-top: 14px; }
/* 暖木桌面：几块拼板加一圈深色桌沿。画在伪元素上，出牌区的尺寸和间距不受影响 */
.felt { --wood-1: #ecc891; --wood-2: #dcae6c; --rim: #c98f4c; --rim-line: #8c6239; --seam: #8c62395c; --grain: #8c62391a; --on-wood: #4f3722; position: relative; isolation: isolate; }
[data-theme='dark'] .felt { --wood-1: #6a4b30; --wood-2: #54391f; --rim: #46301b; --rim-line: #23170d; --seam: #2a1b0f8c; --grain: #1f130a24; --on-wood: #e9d6b8; }
.felt::before { content: ''; position: absolute; z-index: -1; inset: 9px 0 3px; border: 5px solid var(--rim); border-radius: 20px; box-shadow: 0 0 0 1.5px var(--rim-line), 0 4px 0 1px var(--rim-line), inset 0 0 0 1.5px var(--rim-line), inset 0 6px 14px -6px #211b1659; background: radial-gradient(75% 70% at 50% 40%, #fff3d630, transparent), repeating-linear-gradient(180deg, transparent 0 56px, var(--seam) 56px 57.5px), repeating-linear-gradient(178.6deg, var(--grain) 0 1.5px, transparent 1.5px 7px, var(--grain) 7px 8px, transparent 8px 15px), linear-gradient(170deg, var(--wood-1), var(--wood-2)); }
.zone { display: grid; align-content: center; justify-items: center; gap: 5px; min-width: 0; min-height: 0; border-radius: 16px; }
.z-left { grid-area: l; justify-self: start; --from-x: -50px; --from-y: -40px; } .z-right { grid-area: r; justify-self: end; --from-x: 50px; --from-y: -40px; } .z-mid { grid-area: m; justify-self: center; --from-y: 70px; }
.zone small { color: var(--on-wood); font-size: 12px; font-weight: 600; line-height: 1.3; white-space: nowrap; }
.top :deep(.played) { filter: drop-shadow(0 0 6px #fff0c4); }
.say { padding: 5px 17px; border: 1.5px solid var(--ink); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 15px; font-style: normal; font-weight: 650; box-shadow: 0 2.5px 0 var(--rim-line); white-space: nowrap; animation: pop .3s var(--ease-spring) backwards; }
@keyframes pop { from { opacity: 0; transform: scale(.6); } }

/* ---- 状态与操作 ---- */
.controls { grid-area: controls; display: flex; flex-direction: column; min-width: 0; }
.status { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 10px; min-height: 42px; }
.self { position: relative; display: flex; align-items: center; gap: 5px; height: 34px; padding: 0 11px 0 8px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); white-space: nowrap; } .self b { max-width: 84px; overflow: hidden; font-size: 13px; text-overflow: ellipsis; } .self small { font-size: 12px; } .self > svg { font-size: 19px; }
.self.on { border-color: var(--accent); } .self.few { border-color: var(--danger); }
.twice { position: absolute; top: -9px; left: 7px; padding: 0 6px; border-radius: 8px; background: var(--danger); color: var(--surface); font-size: 11px; font-style: normal; font-weight: 750; line-height: 16px; }
@container ddz (min-width: 540px) { .twice { position: static; } }
.total { color: var(--text); font-size: 12px; font-weight: 650; } .rise { top: 2px; } .rise :deep(i) { font-size: 20px; }
/* 手机竖屏放不下，总分看上面的玩家条 */
@container ddz (max-width: 539.98px) { .total { display: none; } }
.tip { color: var(--text); font-size: 14px; line-height: 1.35; text-align: center; text-wrap: balance; word-break: keep-all; overflow-wrap: anywhere; } .call { color: var(--text-h); font-weight: 600; } .good { color: var(--emerald); font-weight: 650; } .bad { color: var(--danger); font-weight: 600; }
.toggle { display: flex; align-items: center; gap: 4px; height: 40px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text); font-size: 12.5px; box-shadow: 0 2px 0 var(--edge-3d); } .toggle:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .lit { border-color: var(--accent-border); background: var(--accent-bg); color: var(--accent); }
.acts { grid-area: acts; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 52px; }
.act { flex: 0 1 112px; padding-inline: 8px; } .off { opacity: .48; box-shadow: none; }
.acts .act { min-height: max(46px, var(--tap-min, 40px)); min-width: var(--tap-min, 40px); }
.mid.toggle { min-height: var(--tap-min, 40px); }
.clock { flex: none; display: flex; align-items: center; gap: 4px; min-width: 46px; color: var(--text-h); font-size: 16px; font-weight: 750; } .late { color: var(--danger); }

/* ---- 手牌 ---- */
/* 第一张牌还没有牌列，以手牌区上沿为轴接牌，回弹不伸进按钮行。 */
.hand { grid-area: hand; min-width: 0; transform-origin: 50% 0%; } .hand :deep(.card-fan) { display: flex; flex-direction: column; justify-content: flex-end; height: 100%; } .hand :deep(.spread) { flex: none; } .idle :deep(.playing-card) { filter: brightness(.93) saturate(.85); }
.hand :deep(.held) { transition-property: transform, left, top, filter; }
.hand .fresh { border-color: var(--paint-gold); box-shadow: inset 0 0 0 2.5px var(--paint-gold), inset 0 0 12px #f6d365a6, 0 2.5px 0 var(--ivory-edge); }
.blind { display: flex; justify-content: center; padding: 20px 0 6px; } .blind > span { flex: 0 1 17px; min-width: 0; } .blind > span:last-child { flex: none; width: 56px; } .blind .playing-card { width: 56px; }

/* 矮一些的手机竖屏：出牌区收紧，两行牌也压不到别处 */
@container ddz (max-width: 539.98px) and (max-height: 599.98px) { .layout { --laid: 42px; --tuck: -.86; } .felt { padding-top: 10px; } .zone small { display: none; } }
@container ddz (max-width: 409px) {
  .status { height: 46px; gap: 6px; }
  .tip { max-height: 40px; font-size: 13px; overflow: hidden; }
  .acts { gap: 6px; }
  .reading .ticket { width: 100%; padding: 4px 8px; gap: 4px; }
}
/* 桌面 */
@container ddz (min-width: 760px) and (min-height: 480px) {
  .layout { --laid: 66px; gap: 0 22px; padding: 16px 24px 14px; }
  .at-left { justify-self: start; } .at-right { justify-self: end; }
  .ticket { top: 12px; width: min(520px, calc(100% - 30px)); }
  .slot { width: 42px; }
  .ticket.flash { width: 154px; }
  .pack .slot { margin-inline: -18px; }
  .factors b { font-size: 18px; }
  .felt { grid-template: 'l m r' minmax(0, 1fr) / 1fr 1.1fr 1fr; gap: 16px; padding: 10px 0; } .z-mid { align-content: end; } .z-left, .z-right { align-content: start; padding-top: 26px; } .z-left { margin-left: 7cqw; } .z-right { margin-right: 7cqw; }
  .zone small { font-size: 13.5px; } .say { padding: 8px 26px; font-size: 19px; }
  .status { min-height: 50px; } .self { height: 42px; padding: 0 16px 0 12px; border-radius: 14px; gap: 8px; } .self b { font-size: 15px; max-width: 130px; } .self small, .total { font-size: 13.5px; } .self > svg { font-size: 24px; } .tip { font-size: 16.5px; }
  .toggle { padding: 0 15px; font-size: 14px; } .acts { gap: 16px; min-height: 58px; } .act { flex-basis: 136px; }
  .blind > span { flex-basis: 30px; } .blind > span:last-child, .blind .playing-card { width: 86px; } .blind > span:last-child { width: 86px; }
}
@container ddz (min-width: 1200px) and (min-height: 700px) { .layout { --laid: 78px; } }
@container ddz (min-width: 970px) and (min-height: 480px) {
  .reading .ticket { grid-area: mid; width: min(520px, calc(100cqw - 524px)); }
  .reading .at-left, .reading .at-right { visibility: visible; }
}
/* 横屏按 20 张手牌算一排，状态让出叫分和限时的宽度。 */
.layout.low {
  grid-template: 'left mid right' auto 'more more more' auto 'felt felt felt' minmax(0, 1fr) 'controls controls controls' auto 'hand hand hand' auto / minmax(0, 1fr) auto minmax(0, 1fr);
  padding: 4px 10px 2px; gap: 0 8px; --laid: clamp(26px, min(6cqw, 11cqh), 46px); --tuck: -.86; --lap: -.62;
}
.low .opened { margin-top: 4px; }
.low .felt { grid-template: 'l m r' minmax(0, 1fr) / 1fr 1.1fr 1fr; padding-top: 3px; }
.low .felt::before { inset: 3px 0 2px; border-width: 3px; border-radius: 14px; }
.low .zone { gap: 2px; }
.low .zone small { display: none; }
.low .controls { flex-direction: row; align-items: center; gap: 6px; }
.low .status { flex: 1; min-width: 0; min-height: 40px; gap: 5px; }
.low .acts { flex: none; min-height: 44px; justify-content: flex-end; gap: 5px; }
.low .act { min-width: max(43px, var(--tap-min, 40px)); min-height: var(--tap-min, 40px); flex: auto; padding-inline: 10px; }
.low .total { display: none; }
.low .clock { min-width: 40px; font-size: 14px; }
.low.reading .ticket {
  grid-template: 'summary counter fold' auto / auto minmax(0, 1fr) auto;
  width: min(660px, 100%); padding: 1px 4px; gap: 5px; align-items: center;
}
.low .summary { gap: 5px; }
.low .factors { flex: none; }
.low .factors b { font-size: 13px; }
.low .slot { width: 24px; }
.low .ticket :deep(.counter > span) { padding: 0; line-height: 1.15; }
.low .tip { font-size: 13px; max-height: 36px; overflow: hidden; }
.low .hand :deep(.card-fan) { padding: 17px 0 2px; }
.low .blind { padding-top: 12px; }
.low .blind .playing-card, .low .blind > span:last-child { width: 46px; }
.low .say { padding: 3px 10px; font-size: 13px; }
@container ddz (max-width: 555px) {
  .low .act { padding-inline: 5px; }
  .low .self { padding-inline: 5px; }
  .low .self > svg, .low .self small { display: none; }
  .low .tip { font-size: 12px; }
}
@container ddz (max-height: 244px) {
  .low .mini-cards { gap: 1px; }
  .low .mini-cards :deep(i) { width: 14px; height: 17px; font-size: 11px; }
}
/* 底栏共用一条网格行，左右各自占宽。开合记牌签只改变上方空间。 */
.layout.sideActions {
  --buttons: max(235px, calc(4 * var(--tap-min, 40px) + 55px));
  --laid: clamp(30px, 15cqh, 36px); --tuck: -.93; --lap: -.57;
  grid-template: 'left mid right' auto 'more more more' auto 'felt felt felt' minmax(0, 1fr) 'base base base' auto / minmax(0, 1fr) auto minmax(0, 1fr);
}
.sideActions .hand { grid-area: base; justify-self: start; align-self: end; width: calc(100% - var(--buttons) - 8px); }
.sideActions .controls { grid-area: base; justify-self: end; width: var(--buttons); flex-direction: column; align-items: stretch; gap: 2px; }
.sideActions .status { min-height: 31px; }
.sideActions .self { height: 26px; padding-inline: 5px; gap: 3px; }
.sideActions .self > svg { display: none; }
.sideActions .tip { font-size: 12px; line-height: 1.25; max-height: 30px; }
.sideActions .acts { gap: 4px; }
.sideActions .clock { min-width: 36px; gap: 2px; }
.sideActions .act { padding-inline: 4px; font-size: 13px; }
.sideActions .felt { padding-inline: 8px; }

.low .act { gap: 4px; }
.low .act .action-mark { width: 18px; height: 18px; }
.mid.toggle .action-mark { width: 17px; height: 17px; }
/* 手机横桌：用可用宽度分摊手牌，牌角仍沿用原手写点数和花色。 */
.layout.fullRow {
  padding-inline: 5px;
  --finger: calc(1.1 * var(--tap-min, 40px));
  --laid: clamp(29px, min(5.5cqw, 12.5cqh), 46px);
}
.fullRow .mid.toggle, .fullRow .fold, .fullRow .acts .act { min-height: var(--finger); min-width: var(--finger); }
.fullRow .at-left, .fullRow .at-right { align-self: center; gap: 12px; }
.fullRow .act { padding-inline: 8px; }
.fullRow .controls { padding-inline: 3px; }
.fullRow .hand :deep(.covered .corner .face) { width: 135%; height: 135%; }
.fullRow .felt { padding-inline: 8px; }
.fullRow .zone.brief { --lap: -.37; }
.fullRow .zone.brief :deep(.played .one + .gap) { margin-left: calc(var(--laid) * -.12); }
@container ddz (min-height: 270px) {
  .fullRow .zone.brief small { display: block; }
}
</style>
