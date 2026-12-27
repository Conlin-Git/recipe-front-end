<script setup lang="ts">
import { ArrowRightToLine, Check, Hourglass, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import { usePlacing } from '../shared/placing'
import { sizeOf, type Cell } from '../shared/polyomino'
import TilePreview from '../shared/TilePreview.vue'
import { vAnchor } from '../social/anchor'
import ClothShape from './ClothShape.vue'
import { CELLS, END, LEATHER, PATCHES, SIZE } from './data'
import { outcome } from './explain'
import FabricDefs from './FabricDefs.vue'
import { FABRICS, TOKENS } from './fabrics'
import { U } from './outline'
import PatchArt from './PatchArt.vue'
import QuiltBoard from './QuiltBoard.vue'
import { canRush, advanceBy, buyReason, cellsOf, emptyOf, gridOf, incomeOf, offers, placeReason, scoreOf, turnOf, type PwAction, type PwState, type Sewn } from './rules'
import Scenery from './Scenery.vue'
import TimeTrack from './TimeTrack.vue'
import Tucked from './Tucked.vue'

const props = defineProps<{ session: GameSession<PwState, PwAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<PwState>(props.session.state)
const animating = ref(false)
const root = ref<HTMLElement | null>(null)
/** 刚缝上的布弹一下 */
const fresh = ref<Seat | null>(null)
const landing = shallowRef<{ seat: Seat; piece: Sewn } | null>(null)
const flash = shallowRef<{ seat: Seat; at: Cell } | null>(null)
/** 正在飞走的布，原位置先隐藏 */
const leaving = ref<number | null>(null)
const queue: Array<{ events: GameEvent[]; state: PwState }> = []
let alive = true
/** 我刚确认的动作：布已经摆在被子上了，不用再飞一次 */
let sent: PwAction | null = null
/** 正在演的这一步是什么，放在提示行里 */
const news = ref('')
let settle: ReturnType<typeof setTimeout> | undefined
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, options: { duration: number; arc?: number; catcher?: Element | null }) => Promise.race([flyTo(from, to, options), wait(options.duration + 200)])
const find = (selector: string) => [...(root.value?.querySelectorAll(selector) ?? [])].find((el) => el.getBoundingClientRect().width > 0) ?? null

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 切到后台或积压太多时不演，直接追上
    if (!document.hidden && queue.length < 3) for (const e of events) { if (!alive) return; await perform(e, events) }
    sent = null
    landing.value = null; flash.value = null; leaving.value = null
    shown.value = state
  }
  animating.value = false
  news.value = ''
  shown.value = props.session.state
}
/** 复制一份再改，保证每次都触发更新 */
function edit(change: (s: PwState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as PwState; change(s); shown.value = s }
function sewn(seat: Seat) {
  fresh.value = seat
  clearTimeout(settle)
  settle = setTimeout(() => { fresh.value = null }, 600)
  play('pop')
  if (seat === me.value && props.session.mySeat !== null) vibrate(10)
}
/** 纽扣雨：几枚纽扣依次飞进钱包，第一枚落袋时数字就开始涨 */
async function rain(from: string, seat: Seat, amount: number) {
  const source = find(from), purse = find(`[data-wallet="${seat}"]`), coin = purse?.querySelector('.coin') ?? null
  const flights = Array.from({ length: Math.min(9, amount) }, (_, i) => wait(i * 60).then(() => fly(source, coin, { duration: 520, arc: 34 + (i % 3) * 26, catcher: purse })).then(() => { if (alive && i % 2 === 0) play('coin') }))
  await flights[0]
  edit((s) => { s.players[seat]!.buttons += amount })
  await Promise.all(flights)
}
async function perform(e: GameEvent, all: GameEvent[]) {
  const who = nameOf(e.seat)
  if (e.type === 'buy') {
    news.value = `${who}买下「${FABRICS[e.id]!.name}」`
    if (!(sent && e.seat === me.value)) {
      landing.value = { seat: e.seat, piece: e.piece }
      await nextTick()
      const flight = fly(find(`.shop [data-offer="${e.id}"] .cloth`), find(`[data-quilt="${e.seat}"] [data-landing]`), { duration: 560 })
      leaving.value = e.id
      play('slide')
      await flight
      landing.value = null
    }
    edit((s) => {
      const i = s.ring.indexOf(e.id), p = s.players[e.seat]!
      s.ring = [...s.ring.slice(i + 1), ...s.ring.slice(0, i)]
      p.buttons -= e.price - (e.refund ?? 0)
      if (e.quick) p.rushed = true
      p.sewn.push(e.piece)
    })
    leaving.value = null
    sewn(e.seat)
    await wait(260)
  }
  if (e.type === 'patch') {
    news.value = `${who}缝上皮补丁`
    edit((s) => { s.holding = null; s.players[e.seat]!.sewn.push({ id: LEATHER, turn: 0, flipped: false, row: e.row, col: e.col }) })
    sewn(e.seat)
    await wait(260)
  }
  if (e.type === 'square') {
    news.value = `${who}第一个填满 7×7，加 ${e.bonus} 分`
    flash.value = { seat: e.seat, at: [e.row, e.col] }
    edit((s) => { s.square = e.seat })
    play('success')
    await wait(1300)
    flash.value = null
  }
  if (e.type === 'move') {
    const gained = all.find((x) => x.type === 'advance')
    if (gained) news.value = `${who}前进 ${gained.steps} 格，得 ${gained.steps} 枚`
    const hop = Math.min(110, 620 / (e.to - e.from))
    for (let at = e.from + 1; at <= e.to && alive; at++) { edit((s) => { s.players[e.seat]!.at = at; s.top = e.seat }); play('step', at); await wait(hop) }
    if (gained) await rain(`[data-token="${e.seat}"] .idle`, e.seat, gained.steps)
  }
  if (e.type === 'income' && e.amount) { news.value = `${who}过收入点，领 ${e.amount} 枚`; await rain(`[data-income="${e.at}"]`, e.seat, e.amount) }
  if (e.type === 'leather') {
    news.value = e.wasted ? `${who}的被子已经满了，皮补丁作废` : `${who}拿到皮补丁`
    const flight = e.wasted ? wait(200) : fly(find(`[data-leather="${e.at}"]`), find(`[data-quilt="${e.seat}"]`), { duration: 620 })
    edit((s) => { s.leathers = s.leathers.filter((x) => x !== e.at) })
    play(e.wasted ? 'slide' : 'card')
    await flight
    if (!e.wasted) edit((s) => { s.holding = e.seat })
  }
  if (e.type === 'finish') { edit((s) => { s.first ??= e.seat }); play('stamp'); await wait(200) }
}

/** 赢下那一刻：最后几步走完，赢家的被子抖开盖住方糖。步子太多还没走完时也不再等，赶在结算弹窗之前盖好 */
const won = useWin(() => props.session), late = ref(false)
let due: ReturnType<typeof setTimeout> | undefined
watch(won, (now) => { clearTimeout(due); late.value = false; if (now) due = setTimeout(() => { late.value = true }, 1350) })
const tucks = (seat: Seat) => won.value && (late.value || !animating.value) && !!props.session.result?.winners.includes(seat)

// ---------------- 谁坐在下面 ----------------
const me = ref<Seat>(props.session.mySeat ?? 0)
// 同屏对战时等动画放完再换到下一位的被子
watch([() => props.session.mySeat, animating], () => { if (!animating.value) me.value = props.session.mySeat ?? 0 })
const foe = computed<Seat>(() => 1 - me.value)
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const together = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !together.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const turn = computed(() => (props.session.result && !animating.value ? null : turnOf(shown.value)))
const mine = computed(() => shown.value.players[me.value]!)
const zoom = ref(false)

// ---------------- 选布、预放、确认 ----------------
/** 轮到我、画面也放完了。等服务器回应时仍算，预放的布不会闪没 */
const active = computed(() => props.session.isMyTurn && !animating.value && !props.session.result && props.session.mode !== 'replay' && me.value === props.session.mySeat)
const ready = computed(() => active.value && !props.session.busy)
const grid = computed(() => gridOf(mine.value))
/** 布架按谁的钱包和被子来判断：自己在玩就看自己，观战和复盘看正要行动的人 */
const buyer = computed<Seat>(() => (props.session.mySeat === null || props.session.mode === 'replay' ? turn.value ?? me.value : me.value))
const shelf = computed(() => offers(shown.value).map((id, pick) => ({ ...PATCHES[id]!, reason: buyReason(shown.value, buyer.value, pick) })))
const waiting = computed(() => shown.value.ring.slice(3))
const chosen = ref<number | null>(null)
const holding = computed(() => active.value && shown.value.holding === me.value)
/** 手上正在摆的布 */
const hand = computed(() => (holding.value ? LEATHER : active.value ? chosen.value : null))
const placing = usePlacing({ shape: () => (hand.value === null ? null : cellsOf(hand.value)), h: SIZE, w: SIZE, legal: (cells) => !placeReason(grid.value, cells) })
/** 点过格子后布就停在那里，鼠标移开也不跟着走 */
const pinned = ref(false)
const quick = ref(false)
const rushable = computed(() => hand.value !== null && canRush(shown.value, me.value, hand.value))
watch(hand, () => { pinned.value = false; quick.value = false })
watch(rushable, on => { if (!on) quick.value = false })
watch(active, (on) => { if (!on) chosen.value = null })
// 断线重连后局面可能已经变了，选中的布不在前三块里就放下
watch(() => shown.value.ring, () => { if (chosen.value !== null && !offers(shown.value).includes(chosen.value)) chosen.value = null })
const ghost = computed(() => {
  if (hand.value === null || !placing.origin.value) return null
  const [row, col] = placing.origin.value
  return { id: hand.value, turn: placing.turn.value, flipped: placing.flipped.value, row, col, ok: placing.legal.value, clash: placing.placed.value.filter(([r, c]) => grid.value[r * SIZE + c]) }
})
const gaps = computed<Cell[]>(() => (holding.value && !ghost.value ? Array.from({ length: CELLS }, (_, i): Cell => [Math.floor(i / SIZE), i % SIZE]).filter(([r, c]) => !grid.value[r * SIZE + c]) : []))
const action = computed<PwAction | null>(() => {
  const g = ghost.value
  if (!g?.ok) return null
  return g.id === LEATHER ? { type: 'leather', row: g.row, col: g.col } : { type: 'buy', ...(quick.value && rushable.value ? { quick: true } : {}), pick: shown.value.ring.indexOf(g.id), turn: g.turn, flipped: g.flipped, row: g.row, col: g.col }
})
const board = ref<HTMLElement | null>(null)
/** 点了不能点的东西：提示行抖一下并说明原因 */
const nudge = ref('')
let calm: ReturnType<typeof setTimeout> | undefined
function refuse(text: string) { play('error'); nudge.value = ''; clearTimeout(calm); void nextTick(() => { nudge.value = text }); calm = setTimeout(() => { nudge.value = '' }, 2600) }
function choose(id: number, reason: string | null) {
  if (!ready.value || holding.value) { if (holding.value) refuse('先把皮补丁放到被子上'); return }
  if (reason) { refuse(`${FABRICS[id]!.name}：${reason}`); return }
  nudge.value = ''
  chosen.value = chosen.value === id ? null : id
  play('card')
  // 焦点交给被子，方向键和回车马上就能用
  if (chosen.value !== null) board.value?.focus({ preventScroll: true })
}
function send(a: PwAction) { nudge.value = ''; sent = a; props.session.dispatch(a) }
function confirm() {
  if (!ready.value) return
  if (action.value) send(action.value)
  else refuse(trouble.value || '先点被子上的格子')
}
function advance() { if (ready.value && !holding.value) { eyeing.value = false; send({ type: 'advance' }) } }
function turnIt(kind: 'rotate' | 'mirror') { if (kind === 'rotate') placing.rotate(); else placing.mirror() }
function aim([r, c]: Cell, kind: 'hover' | 'press' | 'drag', touch: boolean) {
  if (hand.value === null) { if (kind === 'press' && ready.value) refuse('先在布圈里选一块布'); return }
  if (kind === 'hover') { if (!pinned.value) placing.aim(r, c); return }
  // 鼠标再点一次已经停好的布，等于确认
  if (kind === 'press' && !touch && pinned.value && placing.placed.value.some(([a, b]) => a === r && b === c)) { confirm(); return }
  if (kind === 'press') play('tick')
  pinned.value = true
  placing.aim(r, c)
}
const unaim = () => { if (!pinned.value) placing.anchor.value = null }
function adjust(step: readonly number[]) {
  if (hand.value === null) return
  const { h, w } = sizeOf(placing.cells.value), from = placing.origin.value, clamp = (v: number) => Math.min(SIZE - 1, Math.max(0, v))
  pinned.value = true
  if (from) placing.aim(clamp(from[0] + Math.floor((h - 1) / 2) + step[0]!), clamp(from[1] + Math.floor((w - 1) / 2) + step[1]!))
  else placing.aim(4, 4)
}
function onKey(e: KeyboardEvent) {
  if (hand.value === null || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, select') || document.querySelector('[aria-modal="true"]')) return
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
  const key = e.key.toLowerCase()
  if (step) {
    adjust(step)
  } else if (key === 'r' || key === 'f') { play('tick'); turnIt(key === 'r' ? 'rotate' : 'mirror') }
  else if (key === 'escape' && chosen.value !== null) chosen.value = null
  // 用 Tab 停在按钮上时，回车归那个按钮
  else if (key === 'enter' && !(e.target as HTMLElement).closest?.('button:focus-visible')) confirm()
  else return
  e.preventDefault()
}

// ---------------- 预告与提示 ----------------
const eyeing = ref(false)
/** 前进能走几格；还没轮到时是 0 */
const steps = computed(() => (turn.value === buyer.value && shown.value.holding === null ? advanceBy(shown.value, buyer.value) : 0))
const plan = computed(() => {
  if (!active.value || holding.value) return null
  const at = mine.value.at
  return chosen.value !== null ? { seat: me.value, to: Math.min(END, at + PATCHES[chosen.value]!.time - Number(quick.value)), alt: rushable.value ? Math.min(END, at + PATCHES[chosen.value]!.time - Number(!quick.value)) : undefined } : eyeing.value ? { seat: me.value, to: at + steps.value } : null
})
const trouble = computed(() => (ghost.value && !ghost.value.ok ? placeReason(grid.value, placing.placed.value) ?? '' : ''))
const tip = computed(() => {
  const s = shown.value, seat = turn.value
  if (news.value) return news.value
  if (seat === null) return '两个人都到终点了，对局结束'
  const who = nameOf(seat), behind = s.players[1 - seat]!.at - s.players[seat]!.at
  const place = behind ? `落后 ${behind} 格` : s.players[seat]!.at ? '后到这一格' : '先走'
  if (!active.value) {
    if (s.holding === seat) return `${who}正在放皮补丁`
    return props.session.mode === 'replay' ? `轮到${who}行动（${place}）` : `等${who}行动（${place}）`
  }
  if (trouble.value) return trouble.value
  if (action.value) return [holding.value ? '可以缝在这里' : `放得下：走到第 ${plan.value?.to} 格`, ...outcome(s, seat, action.value)].join('，')
  if (holding.value) return `${together.value ? who : '你'}拿到一块皮补丁：点一个空格缝上去`
  if (chosen.value !== null) { const p = PATCHES[chosen.value]!; return `付 ${p.price + (quick.value ? 2 : 0)} 枚、走 ${p.time - Number(quick.value)} 格。点被子上的格子预放` }
  const lead = `${together.value ? who : '你'}${place}`
  return shelf.value.every((o) => o.reason) ? `${lead}。${shelf.value.length ? '眼前的布都买不了' : '布已经卖完'}，只能前进` : `${lead}，选一块布，或前进换纽扣`
})

// ---------------- 布圈：桌面上绕着时间轨排一圈 ----------------
const loop = ref<HTMLElement | null>(null)
const area = ref({ w: 0, h: 0 })
const roomy = ref(false)
const trackWidth = computed(() => (roomy.value ? Math.max(120, Math.min(area.value.w - 124, (area.value.h - 124) * 1.5)) : 0))
/** 圆角矩形上等距排开：从左下出发向右、向上、再绕回来。第 0 位是指示物，后面依次是各块布 */
const beads = computed(() => {
  const n = shown.value.ring.length + 1, pad = 28, w = Math.max(0, area.value.w - pad * 2), h = Math.max(0, area.value.h - pad * 2)
  const r = Math.min(46, w / 2, h / 2), arc = (Math.PI * r) / 2, sides = [w - 2 * r, h - 2 * r, w - 2 * r, h - 2 * r], all = 2 * (w + h - 4 * r) + 4 * arc
  // 每条边的起点、方向，以及走完后转角的圆心
  const legs = [{ x: r, y: h, dx: 1, dy: 0, cx: w - r, cy: h - r }, { x: w, y: h - r, dx: 0, dy: -1, cx: w - r, cy: r }, { x: w - r, y: 0, dx: -1, dy: 0, cx: r, cy: r }, { x: 0, y: r, dx: 0, dy: 1, cx: r, cy: h - r }]
  const at = (distance: number) => {
    let d = distance
    for (const [i, leg] of legs.entries()) {
      if (d <= sides[i]!) return [leg.x + leg.dx * d, leg.y + leg.dy * d]
      d -= sides[i]!
      if (d <= arc) { const a = d / (r || 1); return [leg.cx - leg.dy * r * Math.cos(a) + leg.dx * r * Math.sin(a), leg.cy + leg.dx * r * Math.cos(a) + leg.dy * r * Math.sin(a)] }
      d -= arc
    }
    return [legs[0]!.x, legs[0]!.y]
  }
  // 布剩得不多时不再摊满一圈，免得最前面三块散到角落去
  const gap = Math.min(all / n, 84)
  return Array.from({ length: n }, (_, i) => { const [x, y] = at(gap * i); return { transform: `translate(${pad + x!}px, ${pad + y!}px) translate(-50%, -50%)` } })
})
const describe = (id: number) => { const p = PATCHES[id]!; return `${FABRICS[id]!.name}|价格 ${p.price} 枚，走 ${p.time} 格，每次收入 ${p.income} 枚，盖 ${p.cells.length} 格` }

let observer: ResizeObserver | null = null
onMounted(() => {
  const measure = () => {
    const r = root.value, l = loop.value
    if (r) roomy.value = r.clientWidth >= 860 && r.clientHeight >= 540
    if (l) area.value = { w: l.clientWidth, h: l.clientHeight }
  }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(root.value!)
  observer.observe(loop.value!)
  addEventListener('keydown', onKey)
})
onBeforeUnmount(() => { alive = false; observer?.disconnect(); clearTimeout(settle); clearTimeout(calm); clearTimeout(due); removeEventListener('keydown', onKey) })
</script>

<template>
  <div ref="root" class="pw" :class="{ placing: hand !== null, watching: session.mode === 'replay' }">
    <FabricDefs />
    <Scenery />
    <div class="layout">
      <div class="col">
        <section v-for="seat in [foe]" :key="`foe${seat}`" v-anchor.main="session.players[seat]?.id" class="who foe" :class="{ on: turn === seat }" :aria-label="`${nameOf(seat)}的情况`">
          <button type="button" class="peek" :data-quilt="seat" :aria-label="`放大看${nameOf(seat)}的被子`" @click="zoom = true"><Tucked :on="tucks(seat)"><QuiltBoard :sewn="shown.players[seat]!.sewn" :label="`${nameOf(seat)}的被子`" :landing="landing?.seat === seat ? landing.piece : null" :fresh="fresh === seat ? 1 : 0" :flash="flash?.seat === seat ? flash.at : null" /></Tucked></button>
          <div class="facts">
            <p class="name"><i class="chip-token" :class="`t${seat}`" :style="{ '--fill': TOKENS[seat]!.fill, '--deep': TOKENS[seat]!.deep }" /><b>{{ nameOf(seat) }}</b><em v-if="shown.square === seat">7×7</em></p>
            <p class="money"><span class="wallet" :data-wallet="seat" data-tip="纽扣|用来买布，结束时每枚 1 分"><svg class="coin" viewBox="0 0 20 20"><use href="#pw-coin" /></svg><RollingNumber :value="shown.players[seat]!.buttons" /><FloatingDelta class="delta" :value="shown.players[seat]!.buttons" /></span><span class="earn" data-tip="收入|每过一个收入点领这么多纽扣"><svg viewBox="0 0 20 20"><use href="#pw-sewn" /></svg>+{{ incomeOf(shown.players[seat]!) }}</span></p>
            <p class="now" data-tip="如果现在结束|剩余纽扣 − 空格数 × 2 + 7×7 奖励">现在结算 <strong class="num"><RollingNumber :value="scoreOf(shown, seat)" /></strong></p>
          </div>
        </section>

        <section ref="loop" class="loop" data-tour="step-3" aria-label="时间轨与布圈">
          <template v-if="roomy">
            <span class="peg" :style="beads[0]" data-tip="指示物|只能买它前面的三块布；买走哪块，它就移到哪块的位置"><svg viewBox="0 0 24 30"><path d="M12 2a6 6 0 0 1 3.6 10.8C18 15 20 20 20.5 26c0 2-17 2-17 0C4 20 6 15 8.4 12.8A6 6 0 0 1 12 2Z" fill="#d9a05c" stroke="#211b16" stroke-width="1.7" stroke-linejoin="round" /><path d="M8.5 17q1-2.500 2.500-3.500M9.600 6.500A3.200 3.200 0 0 1 12 5" fill="none" stroke="#fff0d2" stroke-width="1.4" stroke-linecap="round" /></svg></span>
            <span v-for="(id, i) in shown.ring" :key="id" class="bead" :class="{ near: i < 3, gone: leaving === id, held: chosen === id }" :style="beads[i + 1]" :data-tip="describe(id)"><PatchArt :id="id" :unit="8" /></span>
          </template>
          <div class="reel" :style="{ width: roomy ? `${trackWidth}px` : '100%' }"><TimeTrack :at="shown.players.map((p) => p.at)" :top="shown.top" :leathers="shown.leathers" :names="[nameOf(0), nameOf(1)]" :roomy="roomy" :numbered="trackWidth >= 320" :plan="plan" /></div>
        </section>

        <section class="shop" :class="{ ready: ready && !holding }" data-tour="step-1" aria-label="可以选的布">
          <button
            v-for="o in shelf" :key="o.id" type="button" class="offer card-lift" :class="{ chosen: chosen === o.id, blocked: !!o.reason, gone: leaving === o.id }" :data-offer="o.id" :aria-pressed="chosen === o.id" :aria-disabled="!ready || !!o.reason || undefined"
            :aria-label="`${FABRICS[o.id]!.name}，${o.cells.length} 格，价格 ${o.price}，时间 ${o.time}，收入 ${o.income}${o.reason ? `，${o.reason}` : ''}`" @click="choose(o.id, o.reason)"
          >
            <span class="pic"><PatchArt :id="o.id" class="cloth" /></span>
            <span class="tags"><span><svg viewBox="0 0 20 20"><use href="#pw-coin" /></svg>{{ o.price }}</span><span><Hourglass :size="14" :stroke-width="2.4" />{{ o.time }}</span><span v-if="o.income"><svg viewBox="0 0 20 20"><use href="#pw-sewn" /></svg>+{{ o.income }}</span></span>
            <small v-if="o.reason" class="why">{{ o.reason.startsWith('纽扣') ? o.reason.slice(5) : '放不下' }}</small>
          </button>
          <ol v-if="!roomy" class="queue" aria-label="后面排队的布"><li class="lead">{{ waiting.length ? '后面' : '后面没有布了' }}</li><li v-for="id in waiting" :key="id" :data-tip="describe(id)" data-tip-tap><PatchArt :id="id" :unit="6" /></li></ol>
          <button type="button" class="advance" :disabled="!ready || holding" @click="advance" @pointerenter="eyeing = true" @pointerleave="eyeing = false" @focus="eyeing = true" @blur="eyeing = false">
            <ArrowRightToLine :size="22" /><b>{{ steps ? `前进 ${steps} 格` : '前进' }}</b><small v-if="steps"><svg viewBox="0 0 20 20"><use href="#pw-coin" /></svg>+{{ steps }}</small>
          </button>
        </section>
      </div>

      <div class="col">
        <section v-for="seat in [me]" :key="`me${seat}`" v-anchor.main="session.players[seat]?.id" class="who self" :class="{ on: turn === seat }" :aria-label="`${nameOf(seat)}的情况`">
          <div class="facts">
            <p class="name"><i class="chip-token" :class="`t${seat}`" :style="{ '--fill': TOKENS[seat]!.fill, '--deep': TOKENS[seat]!.deep }" /><b>{{ nameOf(seat) }}</b><em v-if="shown.square === seat">7×7</em></p>
            <p class="money"><span class="wallet" :data-wallet="seat" data-tip="纽扣|用来买布，结束时每枚 1 分"><svg class="coin" viewBox="0 0 20 20"><use href="#pw-coin" /></svg><RollingNumber :value="mine.buttons" /><FloatingDelta class="delta" :value="mine.buttons" /></span><span class="earn" data-tip="收入|每过一个收入点领这么多纽扣"><svg viewBox="0 0 20 20"><use href="#pw-sewn" /></svg>+{{ incomeOf(mine) }}</span></p>
            <p class="now"><span data-tip="如果现在结束|剩余纽扣 − 空格数 × 2 + 7×7 奖励">结算 <strong class="num"><RollingNumber :value="scoreOf(shown, seat)" /></strong></span><span v-if="shown.rebate" data-tip-tap tabindex="0" data-tip="连片缝|贴到两块不同旧布就返纽扣，最多返布价，不算皮补丁。">缝返{{ shown.rebate }}</span><span v-if="shown.quick && !rushable" data-tip-tap tabindex="0" data-tip="赶工针|时间至少两格的布可多付两枚纽扣少走一格，每人一次。">针{{ mine.rushed ? 0 : 1 }}</span><span v-if="!shown.rebate && !shown.quick" class="spare">还空 {{ emptyOf(mine) }} 格</span></p>

          </div>
        </section>

        <div ref="board" class="mat" data-tour="step-2" tabindex="-1">
          <div class="mine-quilt" :data-quilt="me">
            <Tucked :on="tucks(me)"><QuiltBoard
              :key="me" :sewn="mine.sewn" :label="`${nameOf(me)}的被子，还空 ${emptyOf(mine)} 格`" :ghost="ghost" :open="gaps" :flash="flash?.seat === me ? flash.at : null" :landing="landing?.seat === me ? landing.piece : null" :fresh="fresh === me ? 1 : 0" :interactive="active"
              @aim="aim" @leave="unaim"
            /></Tucked>
          </div>
        </div>

        <div v-if="hand !== null && pinned" class="tip adjust">
          <button v-for="(step, i) in [[0,-1],[-1,0],[1,0],[0,1]]" :key="i" type="button" :aria-label="['左移一格','上移一格','下移一格','右移一格'][i]" @click="adjust(step)">{{ ['←','↑','↓','→'][i] }}</button>
          <small>{{ nudge || trouble || '微调一格' }}</small>
        </div>
        <p v-else class="tip" :class="{ bad: !!nudge || !!trouble, shake: !!nudge }" aria-live="polite">{{ nudge || tip }}</p>
        <section class="tools" aria-label="摆放">
          <template v-if="hand !== null">
            <TilePreview :shape="cellsOf(hand)" :turn="placing.turn.value" :flipped="placing.flipped.value" :unit="hand === LEATHER ? 30 : 12" :controls="hand !== LEATHER" class="preview" @rotate="turnIt('rotate')" @mirror="turnIt('mirror')">
              <template #cell="{ index }"><svg class="bit" :viewBox="`${cellsOf(hand)[index]![1] * U} ${cellsOf(hand)[index]![0] * U} ${U} ${U}`" :style="{ transform: `rotate(${placing.turn.value * 90}deg) scaleX(${placing.flipped.value ? -1 : 1})` }"><ClothShape :id="hand" /></svg></template>
            </TilePreview>
            <span class="keys" :class="{ compact:rushable }">
              <UiButton v-if="hand !== LEATHER" size="sm" aria-label="重选" @click="chosen = null"><X :size="16" /><template v-if="!rushable">重选</template></UiButton>
              <UiButton v-if="rushable" size="sm" :aria-pressed="quick" :variant="quick ? 'primary' : 'secondary'" @click="quick = !quick">{{ quick ? '取消' : '赶工+2' }}</UiButton><UiButton size="sm" variant="primary" :disabled="!action || !ready" :loading="session.busy" @click="confirm"><Check v-if="!rushable" :size="17" />缝上</UiButton></span>
          </template>
          <p v-else-if="active && roomy" class="idle-keys">选中布后：R 旋转，F 翻面，方向键微调，回车确认</p>
        </section>
      </div>
    </div>

    <BaseDialog :open="zoom" :title="`${nameOf(foe)}的被子`" @close="zoom = false">
      <div class="big"><QuiltBoard :sewn="shown.players[foe]!.sewn" :label="`${nameOf(foe)}的被子`" /></div>
      <p class="big-note">还空 {{ emptyOf(shown.players[foe]!) }} 格，每次收入 {{ incomeOf(shown.players[foe]!) }} 枚，手上 {{ shown.players[foe]!.buttons }} 枚纽扣</p>
    </BaseDialog>
  </div>
</template>

<style scoped>
.pw { position: relative; isolation: isolate; height: 100%; container-type: size; overflow: hidden; }
/* 手机竖屏：情况、时间轨、布、被子从上到下。选中布后布架让位给摆放工具，被子跟着变大 */
.layout { display: grid; grid-template: "foe self" auto "loop loop" auto "shop shop" auto "tip tip" auto "mat mat" minmax(0, 1fr) / minmax(0, 1.18fr) minmax(0, 1fr); gap: 6px; height: 100%; padding: 2px 8px max(8px, env(safe-area-inset-bottom)); }
.col { display: contents; }
.foe { grid-area: foe; } .self { grid-area: self; } .loop { grid-area: loop; } .shop, .tools { grid-area: shop; } .tip { grid-area: tip; } .mat { grid-area: mat; }
.tools { display: none; }
.placing .tools { display: flex; }
.placing .shop { display: none; }

.who { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 3px 8px 3px 3px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s; }
.self { padding-left: 10px; }
.who.on { border-color: var(--accent); }
.peek { position: relative; flex: none; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 8px; background: none; cursor: zoom-in; }
/* 横屏手机上小被子不到 40px，点击范围往外扩一圈 */
.peek::after { content: ''; position: absolute; inset: -3px; }
.facts { flex: 1; min-width: 0; color: var(--text-h); font-size: 12.5px; line-height: 18px; }
.name { display: flex; align-items: center; gap: 6px; min-width: 0; }
.name b { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.name em { flex: none; padding: 0 5px; border-radius: 6px; background: var(--brass-dark); color: var(--on-accent); font-size: 11px; font-style: normal; line-height: 16px; }
.chip-token { flex: none; width: 11px; height: 11px; border: 1.5px solid var(--ivory); background: var(--fill); box-shadow: 0 0 0 1.2px var(--ink); }
.t0 { border-radius: 50%; } .t1 { width: 9px; height: 9px; margin: 0 1px; border-radius: 25%; rotate: 45deg; }
.money { display: flex; align-items: center; gap: 10px; }
.wallet { position: relative; display: inline-flex; align-items: center; gap: 4px; font-size: 15px; font-weight: 700; }
.wallet .coin { flex: none; width: 15px; height: 15px; }
.wallet .delta { top: 12px; left: 100%; }
.earn { display: inline-flex; align-items: center; gap: 3px; font-variant-numeric: tabular-nums; }
.earn svg { flex: none; width: 13px; height: 13px; }
.now { overflow: hidden; color: var(--text); font-size: 11.5px; white-space: nowrap; }
.now strong { color: var(--text-h); font-size: 13px; }
.spare { display: none; margin-left: 10px; }

.loop { position: relative; min-width: 0; min-height: 0; }
.reel { margin: 0 auto; }
/* 布架：三块布一行，排队的布和「前进」在下面一行 */
.shop { display: grid; grid-template: 64px 40px / repeat(3, minmax(0, 1fr)); gap: 5px 6px; min-width: 0; }
.offer { grid-row: 1; display: flex; align-items: center; min-width: 0; padding: 4px 5px 4px 4px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d), var(--lift-shadow); }
.ready .offer:not(.blocked) { border-color: var(--accent-border); }
.offer[aria-disabled] { cursor: default; }
.offer.chosen { border-color: var(--accent); background: linear-gradient(var(--accent-bg), var(--accent-bg)), var(--surface); }
.pic { flex: 1; display: grid; place-items: center; min-width: 0; min-height: 0; height: 100%; container-type: size; }
.pic .cloth { --unit: min(100cqw / 5.3, 100cqh / 4.2); width: calc(var(--w) * var(--unit)); height: calc(var(--h) * var(--unit)); }
.gone .cloth, .bead.gone { opacity: 0; }
.tags { flex: none; display: flex; flex-direction: column; width: 36px; font-size: 13px; font-variant-numeric: tabular-nums; font-weight: 700; line-height: 18px; }
.tags > span { display: flex; align-items: center; gap: 4px; }
.tags svg { flex: none; width: 14px; height: 14px; }
.blocked .pic { opacity: .6; }
.why { position: absolute; bottom: 4px; left: 5px; padding: 0 7px; border-radius: 99px; background: var(--text-h); color: var(--surface); font-size: 11px; font-weight: 600; line-height: 18px; white-space: nowrap; }
.advance { grid-area: 2 / 3; display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; padding: 0 6px; border: 1.5px dashed var(--border-strong); border-radius: 13px; background: var(--surface-2); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .28s var(--ease-spring), border-color .2s, box-shadow .14s; }
.advance > svg { display: none; }
.advance b { font-size: 12.5px; font-weight: 650; white-space: nowrap; }
.advance small { display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; font-weight: 700; }
.advance small svg { flex: none; width: 13px; height: 13px; }
.advance:enabled { border-color: var(--accent-border); }
.advance:enabled:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.advance:disabled { opacity: .55; }
.queue { grid-area: 2 / 1 / auto / span 2; display: flex; align-items: center; gap: 12px; margin: 0; padding: 0 4px; overflow-x: auto; list-style: none; scrollbar-width: none; }
.queue li { flex: none; display: grid; place-items: center; height: 40px; }
.lead { font-size: 11.5px; color: var(--text); }

.tip { min-height: 20px; color: var(--text-h); font-size: 13px; line-height: 20px; text-align: center; text-wrap: balance; }
.tip.bad { color: var(--danger); }
.tools { align-items: center; justify-content: space-between; gap: 10px; min-height: 64px; padding: 6px 10px; border: 1.5px solid var(--accent-border); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.keys { display: flex; gap: 8px; margin-left: auto; }
.keys .ui-button { min-height: 42px; }
.keys.compact { gap:clamp(2px, 1vmin, 6px); }
.keys.compact .ui-button { min-width: 34px; padding-inline: clamp(4px, 1.5vmin, 10px); }
.bit { position: absolute; inset: 0; width: 100%; height: 100%; transition: transform .24s var(--ease-spring); }
.mat { display: grid; place-items: center; min-width: 0; min-height: 0; container-type: size; outline: none; }
.mine-quilt { width: min(100cqw, 100cqh); aspect-ratio: 1; filter: drop-shadow(0 3px 0 #8a452f) drop-shadow(0 8px 12px rgba(38, 28, 16, .22)); }
.big { max-width: 420px; margin: 0 auto; aspect-ratio: 1; }
.big-note { margin-top: 14px; font-size: 14px; text-align: center; }

/* 矮屏：顶上的玩家条已经写了「现在结算」的分数，这里省掉一行 */
@container (max-height: 560px) {
  .now { display: none; }
  .peek { width: 40px; height: 40px; }
}
/* 矮的竖屏：摆布时连情况栏也收起，高度全给被子 */
@container (max-height: 560px) and (max-aspect-ratio: 11 / 10) { .placing .who { display: none; } }
/* 手机横屏与矮窗口：被子在左占满高度，其余叠在右边 */
@container (min-aspect-ratio: 11 / 10) {
  .layout { grid-template: "mat foe self" auto "mat loop loop" auto "mat shop shop" auto "mat tip tip" auto / min(100cqh - 8px, 52cqw) minmax(0, 1.1fr) minmax(0, 1fr); align-content: center; gap: 5px 8px; padding: 2px 8px 6px; }
  .mat { height: calc(100cqh - 8px); }
  .who { padding-block: 1px; }
  .facts { line-height: 17px; }
  .shop { grid-template-rows: minmax(54px, 1fr) 40px; }
  .tip { font-size: 12.5px; line-height: 18px; min-height: 18px; }
}
/* 横屏手机去掉顶栏后只剩两百多像素高，逐项压紧，四行刚好放下 */
@container (max-height: 262px) {
  .layout { gap: 4px 8px; padding-bottom: 4px; }
  .mat { height: calc(100cqh - 6px); }
  .peek { width: 34px; height: 34px; }
  .facts { line-height: 16px; }
  .shop { grid-template-rows: 52px 40px; row-gap: 4px; }
  .offer { padding-block: 0; }
  .tags { line-height: 16px; } .tags svg { height: 13px; }
  .why { bottom: 2px; }
  .tip { min-height: 17px; line-height: 17px; }
}
@container (min-width: 860px) and (max-height: 540px) {
  .layout { gap: 10px 14px; }
  .peek { width: 72px; height: 72px; }
  .facts { font-size: 14px; line-height: 24px; }
  .shop { grid-template-rows: 92px 44px; }
  .tags { width: 44px; font-size: 15px; line-height: 22px; }
}
/* 复盘时底部有播放条，摆放工具和排队的布收起，把高度让给被子 */
.watching .tools { display: none; }
@container (max-aspect-ratio: 11 / 10) { .watching .shop { grid-template-rows: 64px; } .watching .queue, .watching .advance { display: none; } }
/* 横屏复盘只剩一条：两床被子并排，右边是时间轨和纽扣数 */
@container (max-height: 215px) {
  .layout { grid-template: "mat foe self" auto "mat foe loop" auto / calc(100cqh - 8px) calc(100cqh - 8px) minmax(0, 1fr); }
  .shop, .tip, .placing .tools, .foe .facts { display: none; }
  .foe { padding: 0; border: 0; background: none; }
  .foe .peek { width: 100%; height: auto; aspect-ratio: 1; }
  .self .facts { display: flex; gap: 14px; }
}
/* 桌面：左边布圈绕着时间轨，右边是大被子 */
@container (min-width: 860px) and (min-height: 540px) {
  .layout { grid-template: minmax(0, 1fr) / minmax(0, 1fr) min(48cqw, 100cqh - 184px); gap: 20px; padding: 4px 20px 16px; }
  .col { display: flex; flex-direction: column; gap: 10px; min-width: 0; min-height: 0; }
  .foe .peek { width: 88px; height: 88px; }
  .who { flex: none; padding: 8px 14px 8px 8px; border-radius: 16px; }
  .self { padding-left: 16px; }
  .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; font-size: 14px; line-height: 24px; }
  .self .name { flex: 1 0 auto; max-width: 100%; }
  .foe .name { flex: 1 0 100%; }
  .wallet { font-size: 20px; } .wallet .coin { width: 20px; height: 20px; }
  .earn { font-size: 15px; } .earn svg { width: 16px; height: 16px; }
  .now { display: block; font-size: 13px; } .now strong { font-size: 18px; }
  .spare { display: inline; }
  .loop { flex: 1; display: grid; place-items: center; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface-2); }
  .bead, .peg { position: absolute; left: 0; top: 0; display: grid; place-items: center; transition: transform .6s var(--ease-out), opacity .15s; }
  .bead { z-index: 1; width: 44px; height: 40px; isolation: isolate; }
  .bead.near::before { content: ''; position: absolute; z-index: -1; inset: -3px -1px; border-radius: 12px; background: var(--accent-bg); box-shadow: inset 0 0 0 1.5px var(--accent-border); }
  .bead.held::before { box-shadow: inset 0 0 0 2px var(--accent); }
  .peg { z-index: 2; width: 30px; } .peg svg { width: 26px; filter: drop-shadow(0 2px 2px rgba(38, 28, 16, .45)); }
  .shop, .placing .shop { flex: none; display: grid; grid-template: 128px / repeat(3, minmax(0, 1fr)) minmax(0, .9fr); gap: 10px; }
  .offer { flex-direction: column; padding: 10px 4px 8px; border-radius: 16px; }
  .pic { width: 100%; }
  .tags { flex-direction: row; justify-content: center; gap: clamp(5px, 1.1cqw - 5px, 13px); width: auto; font-size: clamp(14px, 1.3cqw, 17px); line-height: 24px; }
  .tags > span { gap: 3px; } .tags svg { width: clamp(13px, 1.4cqw - 1px, 16px); height: auto; }
  .why { bottom: 36px; left: 50%; padding: 0 9px; font-size: 12.5px; line-height: 22px; translate: -50% 0; }
  .advance { grid-area: 1 / 4; flex-direction: column; gap: 3px; border-radius: 16px; }
  .advance > svg { display: block; }
  .advance b { font-size: 15px; } .advance small { gap: 4px; font-size: 16px; } .advance small svg { width: 17px; height: 17px; }
  .advance:enabled:hover { border-color: var(--accent); }
  .mat { flex: 1; }
  .tip { flex: none; min-height: 24px; font-size: 15px; line-height: 24px; }
  .tools, .placing .tools { flex: none; display: flex; height: 74px; }
  .pw:not(.placing) .tools { border-style: dashed; border-color: var(--border); background: none; box-shadow: none; }
  .idle-keys { width: 100%; color: var(--text); font-size: 13px; text-align: center; }
}
.tip.adjust { display: flex; align-items: center; gap: 4px; justify-content: center; min-height: var(--tap-min, 44px); }
.adjust button { flex: none; width: var(--tap-min, 44px); height: var(--tap-min, 44px); border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface); color: var(--text-h); font-size: 18px; }
.adjust small { min-width: 0; }
</style>
