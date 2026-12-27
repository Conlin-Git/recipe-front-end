<script setup lang="ts">
import { ArrowDown01, Check, Flag, Layers, Palette, Plus, RotateCcw, Trophy, Undo } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameSession, Seat } from '../core/types'
import { vAnchor } from '../social/anchor'
import { indexInRack, indexInSet, layRack, layTable, LIP, tall } from './layout'
import Recap from './Recap.vue'
import { arrange, changedSets, colorOf, isJoker, numOf, OPEN_POINTS, openingPoints, playedTiles, readSet, type RummiAction, type RummiState, splitOverlap, playProblem, canRearrange, lockedBy, threshold, takeFrom, totalsOf, waitingFor } from './rules'
import { readySets } from './solver'
import Tile from './Tile.vue'

const props = defineProps<{ session: GameSession<RummiState, RummiAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
const s = computed(() => props.session.state)
const replaying = computed(() => props.session.mode === 'replay')
/** 观战与复盘时下方默认显示 1 号座位，全明牌复盘可以点座位切换 */
const watched = ref<Seat>(0)
const me = computed<Seat>(() => props.session.mySeat ?? watched.value)
const seated = computed(() => props.session.mySeat !== null && !replaying.value)
const canAct = computed(() => seated.value && props.session.isMyTurn && !props.session.busy && !props.session.result && s.value.phase === 'play')
const nameOf = (seat: Seat) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`
const totals = computed(() => totalsOf(s.value))
const foes = computed(() => s.value.counts.map((_, i) => (me.value + i) % s.value.counts.length).filter((seat) => seat !== me.value))

// ---------------- 草稿：点「完成」之前只在本机，别人看不到 ----------------
const draft = shallowRef<number[][] | null>(null)
const table = computed(() => draft.value ?? s.value.table)
const hand = computed(() => s.value.hands[me.value] ?? [])
const opened = computed(() => !!s.value.opened[me.value])
const placed = computed(() => new Set(draft.value ? playedTiles(s.value.table, draft.value) : []))
const dirty = computed(() => !!draft.value && (placed.value.size > 0 || draft.value.length !== s.value.table.length || changedSets(s.value.table, draft.value).length > 0))
const reads = computed(() => table.value.map((set) => readSet(set)))
const changed = computed(() => new Set(draft.value ? changedSets(s.value.table, draft.value) : []))
const points = computed(() => openingPoints(s.value.table, table.value))
const minimum = computed(() => threshold(s.value, me.value))
const choices = computed(() => s.value.reserves?.[me.value] ? table.value.flatMap((set, i) => reads.value[i]?.ok && set.every(t => hand.value.includes(t)) ? [i] : []) : [])
const reserve = ref<number | undefined>()
watch(table, () => { reserve.value = undefined }, { flush: 'sync' })
function cycleReserve() {
  reserve.value = reserve.value === undefined ? choices.value[0] : choices.value[choices.value.indexOf(reserve.value) + 1]
}
const problem = computed(() => playProblem(s.value, me.value, table.value, reserve.value))
const lockOwner = (i: number) => lockedBy(s.value, table.value[i]![0]!)
const picked = ref<Set<number>>(new Set())
/** 换了回合就回到真实桌面；同步执行，避免先闪一帧旧草稿 */
watch(() => `${s.value.round}/${s.value.turns}/${s.value.phase}`, () => {
  draft.value = null
  picked.value = new Set([...picked.value].filter((t) => hand.value.includes(t)))
  notice.value = null
  if (drag.value && !drag.value.ids.every((t) => hand.value.includes(t))) dropPress()
}, { flush: 'sync' })

// ---------------- 手牌架：顺序只在本机 ----------------
const order = ref<number[]>([])
const sorting = ref<'color' | 'number' | null>('color')
const key = (t: number) => (isJoker(t) ? 999 : sorting.value === 'number' ? numOf(t) * 4 + colorOf(t) : colorOf(t) * 13 + numOf(t))
function tidy() {
  const held = new Set(hand.value), kept = order.value.filter((t) => held.has(t)), known = new Set(kept), next = [...kept, ...hand.value.filter((t) => !known.has(t))]
  order.value = sorting.value ? next.sort((a, b) => key(a) - key(b) || a - b) : next
}
watch(hand, tidy, { immediate: true, flush: 'sync' })
function sortBy(mode: 'color' | 'number') { sorting.value = mode; tidy(); play('slide') }
/** 还在手里的牌；拖到手牌架上方时，rack 会先把落点空出来 */
const kept = computed(() => order.value.filter((t) => !placed.value.has(t)))
const rack = computed(() => {
  const list = kept.value, d = drag.value
  if (d?.over?.kind !== 'hand') return list
  const rest = list.filter((t) => !d.ids.includes(t))
  return [...rest.slice(0, d.over.at), ...d.ids, ...rest.slice(d.over.at)]
})
/** 看不到牌面时只画对应张数的牌背 */
const covered = computed(() => (hand.value.length ? 0 : s.value.counts[me.value] ?? 0))
/** 手里现成能摆出来的组，同一组用同一种底线 */
const ready = computed(() => new Map(canAct.value ? readySets(kept.value).flatMap((set, i) => set.map((t) => [t, i % 4] as const)) : []))

// ---------------- 排布 ----------------
const size = ref({ w: 375, h: 560 })
const felt = ref<HTMLElement | null>(null)
const shelf = ref<HTMLElement | null>(null)
const area = ref({ w: 340, h: 220 })
const shelfW = ref(340)
let observer: ResizeObserver | null = null
function measure() {
  if (root.value) size.value = { w: root.value.clientWidth, h: root.value.clientHeight }
  if (felt.value) area.value = { w: felt.value.clientWidth, h: felt.value.clientHeight }
  if (shelf.value) shelfW.value = shelf.value.clientWidth
}
onMounted(() => { measure(); observer = new ResizeObserver(measure); for (const el of [root.value, felt.value, shelf.value]) if (el) observer.observe(el) })
onBeforeUnmount(() => observer?.disconnect())
/** 与样式里的容器查询一致：short 是手机横屏，tiny 是横屏复盘只剩一条的高度，mini 是竖屏复盘 */
const shape = computed(() => { const { w, h } = size.value; if (w < 520 && h < 430 && !seated.value) return 'mini'; return w >= 520 && h < 210 ? 'tiny' : w >= 520 && h < 460 ? 'short' : w >= 680 ? 'desk' : 'phone' })
/** 桌面四周的留白，与样式里的 --pad 一致 */
const pad = computed(() => (shape.value === 'desk' ? 12 : 6))
/** 牌面大小的上下限与组间距；tiny、mini 只用来看，不用点，可以更小 */
const SCALE = { desk: { max: 50, min: 34, gap: 9, row: 14 }, phone: { max: 40, min: 32, gap: 6, row: 11 }, short: { max: 36, min: 30, gap: 6, row: 11 }, mini: { max: 34, min: 22, gap: 5, row: 6 }, tiny: { max: 32, min: 19, gap: 5, row: 5 } }
const board = computed(() => layTable(table.value, area.value.w - pad.value * 2, area.value.h - pad.value * 2, canAct.value
  ? { ...SCALE[shape.value], min: 50, max: 50 }
  : SCALE[shape.value], canAct.value))
const rail = computed(() => {
  const { h } = size.value, count = rack.value.length || covered.value
  if (shape.value === 'desk') return layRack(count, shelfW.value, h * 0.27, { max: 54, min: 42 })
  if (shape.value === 'phone') return layRack(count, shelfW.value, h * 0.25, { max: 40, min: 34 })
  if (shape.value === 'mini') return layRack(count, shelfW.value, h * 0.24, { max: 34, min: 22 })
  return shape.value === 'short' ? layRack(count, shelfW.value, h * 0.4, { max: 38, min: 30 }) : layRack(count, shelfW.value, h - 50, { max: 34, min: 22 })
})
/** 桌面要滚动时「新的一组」可能不在视野里，选了牌或正在拖就在底边常驻一个落点 */
const dock = ref<HTMLElement | null>(null)
const docked = computed(() => overflowing.value && canAct.value && (picked.value.size > 0 || !!drag.value))
const overflowing = computed(() => board.value.height > area.value.h - pad.value * 2 + 1)
const RAIL_PAD = 8
const railHeight = computed(() => Math.min(rail.value.height, Math.round(size.value.h * (shape.value === 'tiny' ? 0.8 : shape.value === 'short' ? 0.42 : 0.31))))
const shift = (p: { x: number; y: number }) => ({ transform: `translate(${p.x}px, ${p.y}px)` })
const laid = computed(() => [...board.value.tiles].map(([id, spot]) => {
  const read = reads.value[spot.set]!
  return { id, spot, as: isJoker(id) && read.ok ? read.cells[spot.at]! : null }
}))
/** 自上次轮到我以来，别人新打出来的牌 */
const news = computed(() => {
  const n = s.value.counts.length, gap = (seat: Seat) => (seat - me.value + n) % n, now = s.value.phase === 'play' ? gap(s.value.turn) || n : n
  return new Set(s.value.marks.flatMap((tiles, seat) => (gap(seat) > 0 && gap(seat) < now ? tiles : [])))
})

// ---------------- 移动牌：点选和拖动都走这里 ----------------
type Goal = { kind: 'set'; at: number; index: number } | { kind: 'slot' } | { kind: 'hand'; at: number }
const notice = ref<{ text: string; key: number } | null>(null)
let serial = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))
function refuse(text: string) {
  const id = ++serial
  notice.value = { text, key: id }
  play('error')
  later(() => { if (notice.value?.key === id) notice.value = null }, 2600)
}
const frozenReason = computed(() => !opened.value ? '破冰前不能动桌面上已有的牌' : s.value.restricted?.[me.value] ? '试摆后本回合仍只能用手牌新建组' : '这是别人的留组，本回合不能动')
const frozen = (at: number) => lockOwner(at) !== undefined || (!canRearrange(s.value, me.value) && table.value[at]!.some((t) => !placed.value.has(t)))
const movable = (t: number) => lockedBy(s.value, t) === undefined && (canRearrange(s.value, me.value) || placed.value.has(t) || hand.value.includes(t))

function merge(base: number[], ids: number[], index: number): number[][] {
  const exact = [...base.slice(0, index), ...ids, ...base.slice(index)]
  return readSet(exact).ok ? [exact] : splitOverlap(exact) ?? [arrange(exact)]
}
/** 选中的牌正好能分成几组时，一次全摆好 */
function freshSets(ids: number[]): number[][] {
  const one = arrange(ids)
  if (readSet(one).ok) return [one]
  const many = readySets(ids)
  return many.flat().length === ids.length ? many : [one]
}
/** 拿走 ids 放到 goal；做不到时说明原因并返回 false */
function move(ids: number[], goal: Goal): boolean {
  if (!canAct.value) { refuse(props.session.isMyTurn ? '稍等一下' : '还没轮到你，先理理手牌'); return false }
  if (!ids.every(movable) || (goal.kind === 'set' && frozen(goal.at))) { refuse(frozenReason.value); return false }
  if (goal.kind === 'hand' && ids.some((t) => setAt(t) >= 0 && !placed.value.has(t))) { refuse('桌面上原有的牌不能收回手里'); return false }
  const gone = new Set(ids), next: number[][] = []
  table.value.forEach((set, i) => {
    if (goal.kind === 'set' && goal.at === i) {
      const before = set.slice(0, goal.index).filter((t) => gone.has(t)).length
      next.push(...merge(set.filter((t) => !gone.has(t)), ids, goal.index - before))
    } else next.push(...(set.some((t) => gone.has(t)) ? takeFrom(set, gone) : [set]))
  })
  if (goal.kind === 'slot') next.push(...freshSets(ids))
  if (goal.kind === 'hand' && drag.value) reorder(ids, goal.at)
  draft.value = next
  picked.value = new Set()
  notice.value = null
  const home = goal.kind === 'hand' ? null : next.find((set) => set.includes(ids[0]!))
  if (home && readSet(home).ok) play('gem', Math.min(4, home.length - 3)); else play(home ? 'ceramic' : 'card')
  vibrate(10)
  return true
}
/** 移动前后各量一次位置：换了容器的牌用副本飞过去，同在桌面上的靠 transform 过渡 */
function animated(ids: number[], from: Map<number, DOMRect>, act: () => boolean, always = false) {
  const before = new Map(ids.map((t) => [t, zoneOf(t)]))
  if (!act()) return
  void nextTick(() => {
    reveal(ids[0]!)
    for (const t of ids) if (always || before.get(t) !== zoneOf(t)) glide(from.get(t), t, 230, 14)
  })
}
/** 桌面要滚动才放得下时，把刚动过的牌带进视野 */
function reveal(t: number) {
  const spot = board.value.tiles.get(t), el = felt.value
  if (!spot || !el || !scrolls(el)) return
  const top = spot.y - 12, bottom = spot.y + tall(board.value.w) + LIP + pad.value * 2 + 12
  if (top < el.scrollTop) el.scrollTop = top; else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight
}
const tileEl = (t: number) => root.value?.querySelector<HTMLElement>(`[data-tile="${t}"]`) ?? null
const zoneOf = (t: number) => tileEl(t)?.dataset.zone
const rects = (ids: number[]) => new Map(ids.flatMap((t) => { const el = tileEl(t); return el ? [[t, el.getBoundingClientRect()] as const] : [] }))
/** 复盘没有事件，跳到哪一步就把那一步出的牌带进视野 */
watch(() => props.session.state, (st) => {
  const n = st.counts.length, tiles = replaying.value ? st.marks[st.phase === 'play' ? (st.turn + n - 1) % n : st.turn] : null
  if (tiles?.length) void nextTick(() => reveal(tiles[0]!))
})

/** 正在飞的牌：真身先藏起来，副本落地再显示 */
const flying = ref<Set<number>>(new Set())
const landed = ref<Set<number>>(new Set())
function show(t: number) {
  if (!flying.value.has(t)) return
  flying.value = new Set([...flying.value].filter((x) => x !== t))
  landed.value = new Set([...landed.value, t])
  later(() => { landed.value = new Set([...landed.value].filter((x) => x !== t)) }, 320)
}
function glide(rect: DOMRect | undefined, t: number, duration: number, arc: number) {
  const el = tileEl(t)
  if (!rect?.width || !el || document.hidden) return show(t)
  flying.value = new Set([...flying.value, t])
  const stand = el.cloneNode(true) as HTMLElement
  Object.assign(stand.style, { position: 'fixed', left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, transform: 'none', transition: 'none', opacity: '0', pointerEvents: 'none' })
  stand.removeAttribute('data-tile')
  document.body.append(stand)
  void flyTo(stand, el, { duration, arc, catcher: stand }).then(() => show(t))
  stand.remove()
  // 切到后台时动画会停住，到点直接显示真身
  later(() => show(t), duration + 260)
}

// ---------------- 点选 ----------------
function pick(t: number) { picked.value = new Set([...picked.value, t]); play('tick') }
function unpick(t: number) { picked.value = new Set([...picked.value].filter((x) => x !== t)); play('tick') }
const setAt = (t: number) => table.value.findIndex((set) => set.includes(t))
/** 选中的牌按手牌架上的顺序放，桌面的在前 */
const chosen = () => [...table.value.flat().filter((t) => picked.value.has(t)), ...order.value.filter((t) => picked.value.has(t) && !placed.value.has(t))]
function tap(t: number, zone: 'hand' | 'table') {
  if (!seated.value || s.value.phase !== 'play') return
  if (picked.value.has(t)) return unpick(t)
  if (zone === 'hand') return pick(t)
  if (!canAct.value) return
  const at = setAt(t)
  // 选的都在同一组里：继续多选，方便一次拆走几张
  if ([...picked.value].every((x) => setAt(x) === at)) return movable(t) ? pick(t) : refuse(frozenReason.value)
  putInto(at)
}
function tapFrame(at: number) { if (!skipClick) putInto(at) }
function putInto(at: number) {
  if (!canAct.value || !picked.value.size) return
  const ids = chosen()
  animated(ids, rects(ids), () => move(ids, { kind: 'set', at, index: table.value[at]!.length }))
}
function tapBlank() {
  if (skipClick || !picked.value.size) return
  const ids = chosen()
  animated(ids, rects(ids), () => move(ids, { kind: 'slot' }))
}
const recallable = computed(() => picked.value.size > 0 && [...picked.value].every((t) => placed.value.has(t)))
function recall() {
  const ids = chosen()
  animated(ids, rects(ids), () => move(ids, { kind: 'hand', at: 0 }))
}

// ---------------- 拖动 ----------------
interface Drag { ids: number[]; zone: 'hand' | 'table'; x: number; y: number; w: number; over: Goal | null }
const drag = shallowRef<Drag | null>(null)
/** 按下还没决定：可能是点一下、拖动，或者在触屏上滚动桌面 */
let press: { id: number; tile: number; zone: 'hand' | 'table'; touch: boolean; x: number; y: number; mode: 'wait' | 'drag' | 'scroll'; last: number; hold?: ReturnType<typeof setTimeout>; scroller: HTMLElement | null } | null = null
let skipClick = false
const LIFT = 46

function down(e: PointerEvent, tile: number, zone: 'hand' | 'table') {
  if (e.button !== 0 || press || !seated.value || s.value.phase !== 'play' || (zone === 'table' && !canAct.value)) return
  const scroller = zone === 'table' ? felt.value : shelf.value
  press = { id: e.pointerId, tile, zone, touch: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY, mode: 'wait', last: e.clientY, scroller }
  if (press.touch && scrolls(scroller)) press.hold = setTimeout(() => { if (press?.mode === 'wait') { lift(press.x, press.y); vibrate(8) } }, 170)
  addEventListener('pointermove', onMove)
  addEventListener('pointerup', onUp)
  addEventListener('pointercancel', dropPress)
}
const scrolls = (el: HTMLElement | null) => !!el && el.scrollHeight > el.clientHeight + 2
function onMove(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  if (press.mode === 'wait') {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return
    // 触屏上牌多到要滚动时，直接滑是滚动，按住再动才是拖牌
    if (press.touch && scrolls(press.scroller) && Math.abs(e.clientY - press.y) > Math.abs(e.clientX - press.x)) { press.mode = 'scroll'; clearTimeout(press.hold) } else lift(e.clientX, e.clientY)
  }
  if (press?.mode === 'scroll') { press.scroller!.scrollTop -= e.clientY - press.last; press.last = e.clientY; return }
  if (drag.value) follow(e.clientX, e.clientY)
}
function lift(x: number, y: number) {
  if (!press) return
  clearTimeout(press.hold)
  const { tile, zone } = press
  if (!movable(tile)) { refuse(frozenReason.value); dropPress(); return }
  press.mode = 'drag'
  const group = picked.value.has(tile) ? chosen() : [tile]
  drag.value = { ids: group, zone, x, y, w: zone === 'hand' ? rail.value.w : board.value.w, over: null }
  play('tick')
  follow(x, y)
}
/** 手指会挡住牌，触屏上把牌抬高一点，落点按牌的位置算 */
function follow(x: number, y: number) {
  const lifted = y - (press?.touch ? LIFT : 0)
  drag.value = { ...drag.value!, x, y: lifted, over: locate(x, lifted) ?? (press?.touch ? locate(x, y) : null) }
  const box = felt.value?.getBoundingClientRect()
  if (box && scrolls(felt.value) && x > box.left && x < box.right) felt.value!.scrollTop += lifted < box.top + 26 && lifted > box.top - 40 ? -7 : lifted > box.bottom - 26 && lifted < box.bottom + 10 ? 7 : 0
}
function locate(x: number, y: number): Goal | null {
  const inside = (r: DOMRect | undefined, pad = 0) => !!r && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad
  const f = felt.value?.getBoundingClientRect(), r = shelf.value?.getBoundingClientRect(), d = drag.value!
  if (inside(dock.value?.getBoundingClientRect())) return { kind: 'slot' }
  if (inside(f)) {
    const px = x - f!.left - pad.value, py = y - f!.top - pad.value + felt.value!.scrollTop, { frames, w } = board.value
    const at = frames.findIndex((b) => px >= b.x - 4 && px <= b.x + b.w + 4 && py >= b.y - 6 && py <= b.y + b.h + 6)
    return at < 0 ? { kind: 'slot' } : { kind: 'set', at, index: indexInSet(frames[at]!, table.value[at]!.length, w, px, py) }
  }
  if (!inside(r, 14)) return null
  const others = rack.value.filter((t) => !d.ids.includes(t)).length
  return { kind: 'hand', at: indexInRack(rail.value, others, x - r!.left, y - r!.top - RAIL_PAD + shelf.value!.scrollTop) }
}
function reorder(ids: number[], at: number) {
  const rest = order.value.filter((t) => !placed.value.has(t) && !ids.includes(t)), away = order.value.filter((t) => placed.value.has(t) && !ids.includes(t))
  order.value = [...rest.slice(0, at), ...ids, ...rest.slice(at), ...away]
  sorting.value = null
}
function onUp(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return
  const { mode, tile, zone } = press, d = drag.value
  swallow()
  if (mode === 'wait') { dropPress(); tap(tile, zone); return }
  if (mode === 'drag' && d) {
    const from = new Map(d.ids.flatMap((t) => { const el = root.value?.querySelector(`[data-carry="${t}"]`); return el ? [[t, el.getBoundingClientRect()] as const] : [] }))
    const goal = d.over, backHome = !goal || (goal.kind === 'hand' && d.zone === 'hand' && d.ids.every((t) => !placed.value.has(t)))
    animated(d.ids, from, () => {
      if (!backHome) move(d.ids, goal!)
      else if (goal?.kind === 'hand') { reorder(d.ids, goal.at); play('card') }
      dropPress()
      // 不能放的地方也算动过：牌从松手的位置飞回原位
      return true
    }, true)
    return
  }
  dropPress()
}
/** 松手后浏览器还会补一次点击，别当成点空处 */
function swallow() { skipClick = true; later(() => { skipClick = false }, 0) }
function dropPress() {
  if (press) clearTimeout(press.hold)
  press = null
  drag.value = null
  removeEventListener('pointermove', onMove)
  removeEventListener('pointerup', onUp)
  removeEventListener('pointercancel', dropPress)
}
onBeforeUnmount(dropPress)
const targetSet = computed(() => (drag.value?.over?.kind === 'set' ? drag.value.over.at : null))

// ---------------- 三个固定按钮 ----------------
function restore() {
  if (!dirty.value) return
  const ids = [...placed.value], from = rects(ids)
  animated(ids, from, () => { draft.value = null; picked.value = new Set(); notice.value = null; play('slide'); return true })
}
function finish() {
  if (!canAct.value) return
  if (problem.value) { refuse(problem.value); return }
  props.session.dispatch({ type: 'play', ...(reserve.value !== undefined ? { reserve: reserve.value } : {}), table: table.value.map((set) => [...set]) })
}
function skip() {
  if (!canAct.value) return
  draft.value = null
  picked.value = new Set()
  props.session.dispatch(s.value.left ? { type: 'draw' } : { type: 'pass' })
}
const skipLabel = computed(() => { const base = s.value.left ? '摸一张' : '过'; return placed.value.size ? (s.value.left ? '收回并摸牌' : '收回并过') : base })
/** 「完成」点不了的原因；能点时没有，不弹说明 */
const blocked = computed(() => (!canAct.value ? '还没轮到你' : problem.value ?? undefined))

// ---------------- 限时 ----------------
const clock = () => tableNow(props.session, props.conn)
const now = ref(clock())
watch(() => !replaying.value && !props.session.result && (s.value.dueAt != null || !!s.value.restUntil),
  (running, _before, cleanup) => {
    if (!running) return
    now.value = clock()
    const beat = setInterval(() => { now.value = clock() }, 250)
    cleanup(() => clearInterval(beat))
  }, { immediate: true })
const seconds = computed(() => (s.value.dueAt === null || replaying.value || props.session.result ? null : Math.min(s.value.options.limit, Math.max(0, Math.ceil((s.value.dueAt - now.value) / 1000)))))
watch(seconds, (n, old) => { if (canAct.value && n !== null && old !== null && n < old && n <= 10 && n > 0) play('tick') })

// ---------------- 提示 ----------------
const broken = computed(() => reads.value.flatMap((r, i) => (r.ok ? [] : [{ i, why: r.why }])))
const tip = computed(() => {
  const st = s.value
  if (props.session.result || st.phase === 'over') return '对局结束'
  if (st.phase === 'rest') return replaying.value || !seated.value ? `第 ${st.round} 局结束` : waiting.value ? '看清结果后，开始下一局' : `等${waitingFor(st).map(nameOf).join('、')}看完结果`
  if (!canAct.value) return seated.value && props.session.isMyTurn ? '正在提交' : `${replaying.value ? '轮到' : '等'}${nameOf(st.turn)}${replaying.value ? '' : seated.value ? '出牌，你可以先理手牌' : '出牌'}`
  if (recallable.value) return `选了 ${picked.value.size} 张刚放的牌，可以挪走或收回手里`
  if (picked.value.size) return opened.value || placed.value.size ? `选了 ${picked.value.size} 张，点一组牌放进去，点空处摆成新组` : `选了 ${picked.value.size} 张，点桌面空处摆成新组`
  if (dirty.value) return problem.value ?? (!opened.value && points.value < OPEN_POINTS ? '试摆破冰，下回合仍限新建组' : '每一组都成立了，点「完成」')
  if (st.restricted?.[me.value]) return '试摆后的回合，只能用手牌新建组'
  if (!opened.value) return ready.value.size ? `摆满 ${minimum.value} 分破冰，发亮的能成组` : `手里没有现成的组，先${st.left ? '摸一张' : '过'}`
  return ready.value.size ? '发亮的能直接成组，也可以拆桌面重拼' : `接牌或拆开桌面重拼，出不了就${st.left ? '摸一张' : '过'}`
})
const mood = computed(() => (notice.value ? 'warn' : canAct.value ? (dirty.value && !problem.value ? 'good' : 'turn') : ''))

// ---------------- 局间 ----------------
const waiting = computed(() => seated.value && s.value.phase === 'rest' && waitingFor(s.value).includes(me.value))
/** 最后一手先让人看清桌面，再弹出这一局的结果 */
const recap = ref(s.value.phase === 'rest' && !replaying.value)
watch(() => s.value.phase, (phase) => { if (phase !== 'rest') recap.value = false })

// ---------------- 别人的动作：动效与音效 ----------------
const bubbles = ref<Array<{ seat: Seat; text: string; key: number }>>([])
function say(seat: Seat, text: string) {
  const id = ++serial
  bubbles.value = [...bubbles.value.filter((b) => b.seat !== seat), { seat, text, key: id }]
  later(() => { bubbles.value = bubbles.value.filter((b) => b.key !== id) }, 1700)
}
const bubbleOf = (seat: Seat) => bubbles.value.find((b) => b.seat === seat)
/** 从一个小图标起飞时，用正常牌面大小、以图标为中心 */
function launch(el: Element | null | undefined, w: number): DOMRect | undefined {
  const r = el?.getBoundingClientRect()
  return r?.width ? new DOMRect(r.left + r.width / 2 - w / 2, r.top + r.height / 2 - tall(w) / 2, w, tall(w)) : undefined
}
const find = (selector: string) => root.value?.querySelector(selector) ?? null
props.session.onEvents((events) => {
  for (const e of events) {
    const mine = seated.value && e.seat === me.value
    if (e.type === 'play') {
      if (e.opening) say(e.seat, `破冰 ${e.points} 分`)
      if (mine) { play('stamp'); vibrate(12); continue }
      const tiles = e.tiles as number[]
      if (!document.hidden) flying.value = new Set([...flying.value, ...tiles])
      const gap = Math.min(70, 420 / tiles.length)
      void nextTick(() => reveal(tiles[0]!))
      void nextTick(() => tiles.forEach((t, i) => later(() => { glide(launch(find(`[data-seat="${e.seat}"] [data-from]`), board.value.w), t, 420, 36); play('ceramic', Math.min(i, 5)) }, i * gap)))
      // 兜底：无论动画有没有跑完，真身都要出现
      later(() => tiles.forEach(show), tiles.length * gap + 900)
    }
    if (e.type === 'draw') {
      if (e.late && mine) refuse('时间到，桌面已复原，自动摸了一张')
      else play('card')
      if (mine) void nextTick(() => glide(launch(find('[data-pool]'), rail.value.w), e.tile, 440, 60))
      else if (!document.hidden) void flyTo(find('[data-pool] .top'), find(`[data-seat="${e.seat}"] [data-from]`), { duration: 420 })
    }
    if (e.type === 'pass') { say(e.seat, '过'); play('slide'); if (e.late && mine) refuse('时间到，这一回合自动过了') }
    if (e.type === 'round') {
      if (e.winners.includes(props.session.mySeat)) play('success'); else play('combo', 2)
      if (!e.over) later(() => { if (s.value.phase === 'rest') { recap.value = true; play('pop') } }, 1500)
    }
    if (e.type === 'deal') play('slide')
  }
})
</script>

<template>
  <div ref="root" class="rk">
    <div class="layout" :class="{ watching: !seated }">
      <section class="tops" aria-label="其他玩家与牌池">
        <component
          :is="replaying && session.mySeat === null ? 'button' : 'div'" v-for="seat in foes" :key="seat" v-anchor.main="session.players[seat]?.id" class="foe" :class="{ on: session.active.includes(seat) || (replaying && s.turn === seat && s.phase === 'play'), few: s.counts[seat]! <= 3 }"
          :type="replaying && session.mySeat === null ? 'button' : undefined" :data-seat="seat" :aria-label="`${nameOf(seat)}，剩 ${s.counts[seat]} 张，${s.opened[seat] ? '已破冰' : '未破冰'}`" @click="session.mySeat === null && (watched = seat)"
        >
          <span class="stack" data-from aria-hidden="true"><Tile :id="null" :w="17" /></span>
            <b class="name">{{ nameOf(seat) }}</b>
          <small class="ice-tag" :class="{ ok: s.opened[seat] }">{{ s.opened[seat] ? '已破冰' : '未破冰' }}</small>
          <span v-if="s.options.rounds > 1" class="sum num"><RollingNumber :key="seat" :value="totals[seat]!" /> 分</span>
          <span class="count num"><RollingNumber :key="seat" :value="s.counts[seat]!" /><small>张</small></span>
          <em v-if="bubbleOf(seat)" :key="bubbleOf(seat)!.key" class="bubble">{{ bubbleOf(seat)!.text }}</em>
        </component>
        <div class="pool" data-pool :data-tip="s.left ? `牌池还有 ${s.left} 张|出不了牌时从这里摸 1 张` : '牌池空了|出不了牌就过；所有人接连各过一次，这一局结束'" data-tip-tap>
          <span class="heap" aria-hidden="true"><span v-for="i in Math.min(3, Math.ceil(s.left / 24))" :key="i" class="layer" :class="{ top: i === Math.min(3, Math.ceil(s.left / 24)) }" :style="{ '--i': i - 1 }"><Tile :id="null" :w="22" /></span></span>
          <span class="count num"><RollingNumber :value="s.left" /><small>牌池</small></span>
        </div>
      </section>

      <section ref="felt" class="felt" data-tour="step-2" aria-label="桌面" @click="tapBlank">
        <div class="plane" :style="{ height: `${board.height}px` }">
          <div
            v-for="(box, i) in board.frames" :key="i" class="frame" :data-set="i" :class="{ good: reads[i]!.ok, bad: !reads[i]!.ok, touched: changed.has(i), aim: targetSet === i, call: canAct && picked.size > 0 && !frozen(i) }"
            :style="{ ...shift(box), width: `${box.w}px`, height: `${box.h}px` }" @click.stop="tapFrame(i)"
          ><em v-if="lockOwner(i) !== undefined || reserve === i" class="why lock">{{ reserve === i ? '本次留组' : nameOf(lockOwner(i)!) + '留组' }}</em><em v-if="!reads[i]!.ok" class="why" :class="{ flip: box.x > area.w * 0.55 }">{{ broken.find((b) => b.i === i)?.why }}</em></div>
          <button v-if="board.slot" type="button" class="slot" :class="{ aim: drag?.over?.kind === 'slot', call: picked.size > 0 }" :style="{ ...shift(board.slot), width: `${board.slot.w}px`, height: `${board.slot.h}px` }" aria-label="把选中的牌摆成新的一组" @click.stop="tapBlank"><Plus :size="18" /><span>新的一组</span></button>
          <button
            v-for="t in laid" :key="t.id" type="button" class="piece" data-zone="table" :data-tile="t.id" :style="shift(t.spot)"
            :class="{ picked: picked.has(t.id), placed: placed.has(t.id), news: news.has(t.id) && !placed.has(t.id), held: drag?.ids.includes(t.id), away: flying.has(t.id), landed: landed.has(t.id), free: canAct }"
            @pointerdown="down($event, t.id, 'table')" @click.stop="$event.detail === 0 && tap(t.id, 'table')" @contextmenu.prevent
          ><Tile :id="t.id" :w="board.w" :as="t.as" :lift="canAct" /></button>
        </div>
        <p v-if="!table.length && !canAct" class="bare"><Layers :size="20" />桌面还没有牌，等第一个人破冰</p>
        <span v-if="overflowing" class="more" aria-hidden="true" />
      </section>

      <button v-if="docked" ref="dock" type="button" class="dock" :class="{ aim: drag?.over?.kind === 'slot' }" @click="tapBlank"><Plus :size="17" />摆成新的一组</button>

      <section class="bar" :class="mood">
        <span v-if="seconds !== null && s.phase === 'play'" class="timer num" :class="{ hurry: seconds <= 10 }" :style="{ '--p': seconds / s.options.limit }" role="timer" :aria-label="`剩 ${seconds} 秒`"><i>{{ seconds }}</i></span>
        <div class="say">
          <p :key="notice?.key ?? 0" :class="{ shake: notice }" aria-live="polite">{{ notice?.text ?? tip }}</p>
          <div class="extra">
            <div v-if="seated && s.phase === 'play' && !opened && !session.result" class="ice" data-tip-tap data-table-keep tabindex="0" :data-tip="s.options.xSoftOpen ? '试摆破冰|不足 30 分时用试摆门槛破冰，下一回合仍只能用手牌新建组。' : '破冰|用手牌新建牌组，凑满 30 分。'" :class="{ full: points >= minimum }"><span class="gauge" aria-hidden="true"><i :style="{ width: `${Math.min(100, (points / minimum) * 100)}%` }" /></span><small class="num">已凑 <RollingNumber :value="points" /> / {{ minimum }} 分</small></div>
            <small v-if="s.options.rounds > 1" class="tally num">{{ s.round }}/{{ s.options.rounds }} 局 · {{ seated ? '' : nameOf(me) }}累计 <span class="mine"><RollingNumber :key="me" :value="totals[me]!" /><FloatingDelta :key="me" class="gain" :value="totals[me]!" /></span> 分</small>
          </div>
        </div>
        <div class="tools">
          <UiButton v-if="recallable" class="back-hand" variant="primary" size="sm" @click="recall"><Undo :size="16" />收回手里</UiButton>
          <UiButton v-else-if="canAct && choices.length" class="back-hand" size="sm" :aria-pressed="reserve !== undefined" data-tip="留组|点击轮换新建组，再点取消。每局一次，完成提交后锁到自己下回合。" @click="cycleReserve">{{ reserve === undefined ? '留组' : '留第' + (reserve + 1) + '组' }}</UiButton>
          <template v-else-if="hand.length">
            <button type="button" class="sort" :class="{ on: sorting === 'color' }" :aria-pressed="sorting === 'color'" aria-label="按颜色理牌" @click="sortBy('color')"><Palette :size="17" /><span>按颜色</span></button>
            <button type="button" class="sort" :class="{ on: sorting === 'number' }" :aria-pressed="sorting === 'number'" aria-label="按数字理牌" @click="sortBy('number')"><ArrowDown01 :size="17" /><span>按数字</span></button>
          </template>
        </div>
      </section>

      <section v-anchor.main="session.players[me]?.id" class="rack" data-tour="step-1" :data-seat="me" :aria-label="`${seated ? '我' : nameOf(me)}的手牌，${s.counts[me]} 张`">
        <span v-if="!seated" class="whose">{{ nameOf(me) }}的手牌<i class="num">{{ s.counts[me] }} 张 · {{ s.opened[me] ? '已破冰' : '未破冰' }}</i></span>
        <div ref="shelf" class="shelf" :style="{ height: `${railHeight + RAIL_PAD + 6}px` }">
          <div class="rail" data-from :style="{ height: `${rail.height}px`, '--step': `${tall(rail.w) + LIP + 4}px`, '--lay': `${tall(rail.w) + LIP}px` }">
            <button
              v-for="(t, i) in rack" :key="`${s.round}-${t}`" type="button" class="piece own" data-zone="hand" :data-tile="t" :style="{ ...shift(rail.spots[i]!), '--i': i }"
              :class="{ picked: picked.has(t), fresh: s.fresh[me] === t, held: drag?.ids.includes(t), away: flying.has(t), landed: landed.has(t), free: seated && s.phase === 'play', [`hint h${ready.get(t)}`]: ready.has(t) && !drag }"
              :aria-pressed="picked.has(t)" @pointerdown="down($event, t, 'hand')" @click.stop="$event.detail === 0 && tap(t, 'hand')" @contextmenu.prevent
            ><Tile :id="t" :w="rail.w" :lift="seated" /></button>
            <span v-for="i in covered" :key="`c${i}`" class="piece" :style="shift(rail.spots[i - 1]!)"><Tile :id="null" :w="rail.w" /></span>
            <p v-if="!rack.length && !covered" class="none">{{ placed.size ? '手牌都放上桌了，点「完成」就赢下这一局' : '手牌出完了' }}</p>
          </div>
        </div>
        <em v-if="bubbleOf(me)" :key="bubbleOf(me)!.key" class="bubble own-bubble">{{ bubbleOf(me)!.text }}</em>
      </section>

      <section v-if="seated" class="acts" data-tour="step-3">
        <template v-if="s.phase === 'rest'">
          <UiButton v-if="!recap" @click="recap = true"><Trophy :size="16" />看结果</UiButton>
          <UiButton v-if="waiting" variant="primary" data-act="ready" @click="session.dispatch({ type: 'ready' })"><Flag :size="16" />下一局</UiButton>
        </template>
        <template v-else>
          <UiButton data-act="restore" :disabled="!canAct || !dirty" @click="restore"><RotateCcw :size="16" />还原桌面</UiButton>
          <UiButton data-act="draw" :disabled="!canAct" @click="skip"><Layers :size="16" />{{ skipLabel }}</UiButton>
          <UiButton class="finish" :class="{ off: blocked }" variant="primary" data-act="finish" :aria-disabled="!!blocked" :data-tip="blocked" :data-tip-tap="blocked ? '' : undefined" @click="finish"><Check :size="17" />完成</UiButton>
        </template>
      </section>
    </div>

    <!-- 跟着指针走的牌 -->
    <div v-if="drag" class="carry" aria-hidden="true" :style="{ transform: `translate(${drag.x - (root?.getBoundingClientRect().left ?? 0)}px, ${drag.y - (root?.getBoundingClientRect().top ?? 0)}px)` }"><span v-for="(t, i) in drag.ids" :key="t" :data-carry="t" :style="{ left: `${(i - (drag.ids.length - 1) / 2) * drag.w * 0.8 - drag.w / 2}px`, top: `${-tall(drag.w) / 2}px` }"><Tile :id="t" :w="drag.w" /></span></div>

    <Recap v-if="recap && s.phase === 'rest'" :s="s" :name-of="nameOf" :can-go="waiting" :clock="clock" @go="session.dispatch({ type: 'ready' })" @fold="recap = false" />
  </div>
</template>

<style scoped>
.rk { position: relative; height: 100%; overflow: hidden; container-type: size; }
.layout { display: grid; grid-template: 'tops' auto 'felt' minmax(0, 1fr) 'bar' auto 'rack' auto 'acts' auto / minmax(0, 1fr); gap: 7px; height: 100%; padding: 4px 8px max(8px, env(safe-area-inset-bottom)); }
i, em { font-style: normal; }
button { font: inherit; }

/* ---------- 其他玩家与牌池 ---------- */
.tops { grid-area: tops; display: flex; gap: 6px; min-width: 0; }
.foe { position: relative; flex: 1 1 0; display: grid; grid-template: 'name sum' auto 'tag count' auto / minmax(0, 1fr) auto; align-content: center; align-items: center; gap: 0 5px; min-width: 0; max-width: 260px; min-height: 46px; padding: 3px 9px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: var(--shadow-1); color: var(--text); text-align: left; transition: border-color .2s, box-shadow .2s; }
.foe.on { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-bg); }
.stack { position: absolute; left: 50%; top: 12px; visibility: hidden; }
.name { overflow: hidden; color: var(--text-h); font-size: 12.5px; font-weight: 600; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; } .foe .name:not(:has(~ .sum)) { grid-column: span 2; }
.ice-tag { grid-area: tag; font-size: 11px; line-height: 1.35; white-space: nowrap; } .ok { color: var(--emerald); } .sum { grid-area: sum; color: var(--text-h); font-size: 11px; line-height: 1.4; white-space: nowrap; }
.count { display: flex; align-items: baseline; justify-content: flex-end; gap: 1px; color: var(--text-h); font-size: 16px; font-weight: 750; line-height: 1.2; } .foe .count { grid-area: count; } .count small { color: var(--text); font-size: 11px; font-weight: 500; }
.few .count { color: var(--rose); }
.pool { flex: none; display: flex; align-items: center; gap: 7px; min-height: 46px; padding: 3px 8px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); }
.pool .count { flex-direction: column; align-items: center; gap: 0; } .heap { position: relative; width: 24px; height: 34px; } .layer { position: absolute; left: 0; bottom: 5px; translate: calc(var(--i) * 2px) calc(var(--i) * -2.5px); }
.bubble { position: absolute; z-index: 8; left: 50%; top: 50%; padding: 5px 14px; border-radius: 14px; background: var(--accent-solid); color: var(--on-accent); font-size: 14px; font-weight: 700; line-height: 1.5; white-space: nowrap; box-shadow: var(--shadow-2); translate: -50% -50%; pointer-events: none; animation: speak 1.7s var(--ease-out) both; }
.own-bubble { top: -6px; }
@keyframes speak { 0% { opacity: 0; transform: scale(.6); } 12%, 78% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-8px); } }

/* ---------- 桌面 ---------- */
.felt { grid-area: felt; position: relative; min-height: 0; padding: var(--pad, 6px); overflow: hidden auto; overscroll-behavior: contain; border: 1.5px solid var(--border-strong); border-radius: 18px; background: radial-gradient(120% 90% at 50% 0, #faf5ea, transparent 70%), #e6ddc8; box-shadow: inset 0 2px 10px #26180c1f; scrollbar-width: thin; }
[data-theme='dark'] .felt { background: radial-gradient(120% 90% at 50% 0, #332c24, transparent 70%), #211c17; box-shadow: inset 0 2px 14px #0008; }
.plane { position: relative; min-height: 100%; }
.frame, .slot, .piece { position: absolute; left: 0; top: 0; }
.frame { border: 1.5px solid var(--border); border-radius: 11px; background: #fffdf780; transition: transform .36s var(--ease-out), width .3s var(--ease-out), height .3s var(--ease-out), border-color .2s, background-color .2s, box-shadow .2s; }
[data-theme='dark'] .frame { background: #fff2de0d; }
.frame.good { border-color: color-mix(in srgb, var(--success) 55%, transparent); }
.frame.good.touched { border-color: var(--success); border-width: 2px; background: var(--emerald-bg); }
.frame.bad { border: 2px solid var(--danger); background: var(--rose-bg); }
.frame.call { cursor: pointer; }
/* 能放的地方用黄铜：朱砂留给「不成立」，两种状态不能都是红的 */
.frame.aim, .slot.aim { border-color: var(--brass); border-style: solid; background: var(--brass-soft); box-shadow: 0 0 0 4px var(--brass-soft); }
.why { position: absolute; z-index: 4; left: 4px; top: 100%; padding: 0 7px; border-radius: 7px; background: #b92f2a; color: var(--on-accent); font-size: 11px; font-weight: 600; line-height: 16px; white-space: nowrap; translate: 0 -7px; pointer-events: none; } .flip { left: auto; right: 4px; }
.slot { display: grid; place-content: center; justify-items: center; gap: 1px; padding: 0; border: 1.5px dashed var(--border-strong); border-radius: 11px; background: transparent; color: var(--text); font-size: 12px; line-height: 1.3; transition: transform .36s var(--ease-out), border-color .2s, background-color .2s; }
.slot.call { border-color: var(--brass); color: var(--amber); }
.piece { z-index: 1; padding: 0; border: 0; border-radius: 8px; background: none; cursor: default; touch-action: pan-y; -webkit-touch-callout: none; transition: transform .38s var(--ease-out), opacity .12s; }
.free { cursor: grab; touch-action: none; }
.piece > :deep(.tile) { transition: transform .22s var(--ease-spring), box-shadow .2s, filter .2s; }
.piece.picked { z-index: 3; } .piece.picked > :deep(.tile) { transform: translateY(-7px); outline: 3px solid var(--accent); outline-offset: 1px; }
.piece.held { opacity: .28; } .piece.away { opacity: 0; transition: transform 0s; }
/* 从手里新放上去的：右上角一枚晴空蓝圆点 */
.placed::after { content: ''; position: absolute; z-index: 2; right: -3px; top: -3px; width: 11px; height: 11px; border: 2px solid var(--surface); border-radius: 50%; background: #2d6699; pointer-events: none; }
.piece.news > :deep(.tile) { outline: 2.5px solid #d99a35; outline-offset: 0; filter: drop-shadow(0 0 5px #f6d365b0); }
.bare { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--text); font-size: 13.5px; pointer-events: none; }
.dock { grid-area: felt; z-index: 6; align-self: end; justify-self: center; display: flex; align-items: center; gap: 5px; min-height: 40px; margin-bottom: 7px; padding: 0 18px; border: 1.5px dashed var(--accent); border-radius: 20px; background: var(--glass); color: var(--accent); font-size: 13px; font-weight: 600; box-shadow: var(--shadow-2); backdrop-filter: blur(10px); } .dock.aim { border-style: solid; background: var(--accent-solid); color: var(--on-accent); }
.more { position: sticky; z-index: 5; bottom: calc(var(--pad, 6px) * -1); display: block; height: 14px; margin: -8px calc(var(--pad, 6px) * -1) calc(var(--pad, 6px) * -1); background: linear-gradient(transparent, #26180c30); pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .landed > :deep(.tile) { animation: bump .3s var(--ease-spring); }
  .piece.own { animation: rise .32s calc(min(var(--i), 20) * 18ms) var(--ease-spring) backwards; }
}
@keyframes bump { 35% { transform: translateY(-5px) scale(1.07); } }
@keyframes rise { from { opacity: 0; translate: 0 26px; } }

/* ---------- 提示行 ---------- */
.bar { grid-area: bar; display: flex; align-items: center; gap: 9px; min-height: 48px; min-width: 0; padding: 4px 5px 4px 12px; border-radius: 14px; background: var(--surface-2); box-shadow: inset 0 0 0 1.5px var(--border); transition: background-color .2s; }
.say { flex: 1; min-width: 0; } .say p { color: var(--text); font-size: 13px; line-height: 1.4; } .turn .say p { color: var(--accent); font-weight: 600; } .good .say p { color: var(--success); font-weight: 650; } .warn .say p { color: var(--danger); font-weight: 650; }
.bar.turn { background: var(--accent-bg); } .bar.good { background: var(--emerald-bg); } .bar.warn { background: var(--rose-bg); }
.extra { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; } .extra:has(.tally) .gauge { display: none; } .ice { flex: 0 1 auto; display: flex; align-items: center; gap: 7px; min-width: 0; } .gauge { flex: 0 1 70px; width: 70px; min-width: 0; height: 6px; overflow: hidden; border-radius: 3px; background: color-mix(in srgb, var(--text) 26%, transparent); } .gauge i { display: block; height: 100%; border-radius: 3px; background: var(--accent); transition: width .3s var(--ease-out); } .ice small { color: var(--text-h); font-size: 12px; line-height: 1.4; white-space: nowrap; }
.full .gauge i { background: var(--success); }
.tally { flex: none; color: var(--text); font-size: 11.5px; line-height: 1.5; white-space: nowrap; } .mine { position: relative; color: var(--text-h); font-weight: 650; }
.timer { --c: var(--accent); flex: none; display: grid; place-items: center; width: 38px; height: 38px; margin-left: -5px; border-radius: 50%; background: conic-gradient(var(--c) calc(var(--p) * 360deg), var(--surface-3) 0); } .timer i { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 700; } .hurry { --c: var(--danger); } .hurry i { color: var(--danger); }
.shake { animation: shake .32s; } @keyframes shake { 25% { translate: -5px 0; } 75% { translate: 5px 0; } }
.tools { flex: none; display: flex; gap: 5px; }
.sort { display: grid; justify-items: center; align-content: center; gap: 1px; width: 48px; height: 42px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 11px; line-height: 1.25; transition: transform .24s var(--ease-spring), box-shadow .14s, border-color .2s; } .sort:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .sort.on { border-color: var(--accent); color: var(--accent); }

/* ---------- 手牌架 ---------- */
.rack { grid-area: rack; position: relative; min-width: 0; padding: 0 8px; border-radius: 14px; background: repeating-linear-gradient(91deg, #0000 0 17px, #6b4e381f 18px 19px, #0000 20px 43px), linear-gradient(#cf9857, #a9713a); box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 3.5px 0 #f0cd97aa, inset 0 -6px 0 #8c6239, 0 6px 12px -6px #26180c80; }
[data-theme='dark'] .rack { background: repeating-linear-gradient(91deg, #0000 0 17px, #2b1a0b33 18px 19px, #0000 20px 43px), linear-gradient(#8c6239, #6b4727); box-shadow: inset 0 0 0 1.5px #0d0b09, inset 0 3.5px 0 #c98f4c66, inset 0 -6px 0 #4a2e19, 0 6px 12px -6px #000a; }
.shelf { padding: 8px 0 6px; overflow: hidden auto; scrollbar-width: none; }
.rail { position: relative; }
/* 每排牌脚下的木槽 */
.rail::before { content: ''; position: absolute; inset: 0 -6px; background: repeating-linear-gradient(transparent 0 calc(var(--lay) - 7px), #3d271040 calc(var(--lay) - 7px) var(--lay), transparent var(--lay) var(--step)); }
.fresh > :deep(.tile) { outline: 2.5px solid #2d6699; outline-offset: 0; }
/* 手里现成的组：牌脚一条亮线，同组同色 */
.hint::before { content: ''; position: absolute; z-index: 2; left: 12%; right: 12%; bottom: -3px; height: 5px; border-radius: 3px; background: var(--hint); box-shadow: 0 0 0 1px #211b16; pointer-events: none; }
.hint > :deep(.tile) { transform: translateY(-3px); }
.h0 { --hint: #8fc3ea; } .h1 { --hint: #a9d98f; } .h2 { --hint: #f5a3ba; } .h3 { --hint: #f6d365; }
.none { position: absolute; inset: 0; display: grid; place-content: center; color: var(--ivory); font-size: 13px; font-weight: 650; text-align: center; text-shadow: 0 1px 0 #3d2710; }
.whose { display: flex; justify-content: space-between; gap: 8px; padding: 5px 2px 0; color: var(--ivory); text-shadow: 0 1px 0 #3d2710; font-size: 12px; font-weight: 600; line-height: 1.4; } .whose i { font-weight: 500; }

/* ---------- 按钮 ---------- */
.acts { grid-area: acts; display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 7px; } .acts :deep(.ui-button) { padding-inline: 8px; }
.acts .finish.off { border-image-source: none; background: var(--surface-3); color: var(--text); box-shadow: none; }

.carry { position: absolute; z-index: 30; left: 0; top: 0; width: 0; height: 0; pointer-events: none; } .carry span[data-carry] { position: absolute; rotate: -3deg; filter: drop-shadow(0 12px 12px #26180c80); }

/* 竖屏复盘：下面的解说已经说清楚了，提示行收起来让给桌面 */
@container (max-width: 519.98px) and (max-height: 429.98px) { .watching .bar { display: none; } }

/* ---------- 桌面与平板 ---------- */
@container (min-width: 680px) and (min-height: 460px) {
  .layout { grid-template: 'tops tops' auto 'felt felt' minmax(0, 1fr) 'bar bar' auto 'rack acts' auto / minmax(0, 1fr) 168px; gap: 11px 14px; padding: 8px 18px 18px; }
  .tops { gap: 10px; } .foe { grid-template: 'back name sum count' auto 'back tag sum count' auto / auto minmax(0, 1fr) auto auto; gap: 0 12px; min-height: 56px; padding: 6px 14px 6px 11px; } .foe .name:not(:has(~ .sum)) { grid-column: name; } .stack { position: static; grid-area: back; padding-bottom: 4px; visibility: visible; } .name { font-size: 14px; } .ice-tag { font-size: 12px; } .sum { font-size: 14px; } .count { font-size: 22px; } .count small { font-size: 12px; }
  .pool { margin-left: auto; padding-inline: 14px; gap: 11px; } .pool .count { flex-direction: row; align-items: baseline; gap: 3px; }
  .felt { --pad: 12px; border-radius: 22px; }
  .bar { min-height: 52px; padding: 5px 7px 5px 18px; } .say { display: flex; align-items: center; flex-wrap: wrap; gap: 2px 20px; } .say p { font-size: 15px; } .extra { gap: 0 20px; } .gauge, .extra:has(.tally) .gauge { flex: none; display: block; width: 130px; } .ice small, .tally { font-size: 13px; }
  .sort { display: flex; align-items: center; justify-content: center; gap: 6px; width: auto; height: 42px; padding: 0 14px; font-size: 13px; }
  .rack { display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; padding: 0 16px; border-radius: 18px; }
  .acts { grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: minmax(0, 1fr); align-content: end; gap: 8px; } .watching .rack { grid-column: 1 / -1; }
}
/* ---------- 手机横屏：右侧一栏放人、提示与按钮 ---------- */
@container (min-width: 520px) and (min-height: 210px) and (max-height: 459.98px) {
  .layout { grid-template: 'felt tops' auto 'felt bar' minmax(0, 1fr) 'rack bar' auto 'rack acts' 85px / minmax(0, 1fr) 204px; gap: 5px 8px; padding: 2px 8px max(6px, env(safe-area-inset-bottom)); }
  .tops { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; } .foe, .pool { max-width: none; min-height: 35px; padding: 0 7px; } .name { font-size: 12px; line-height: 1.35; } .count { font-size: 14.5px; line-height: 1.1; } .pool { justify-content: center; } .pool .count { flex-direction: row; align-items: baseline; gap: 2px; } .heap { height: 30px; scale: .8; }
  /* 提示行拆开：文字留在右栏，理牌按钮挂到手牌架右端 */
  .bar { display: contents; } .say { grid-area: bar; display: flex; flex-direction: column; justify-content: center; min-height: 0; padding: 2px 9px; overflow: hidden auto; border-radius: 10px; background: var(--surface-2); scrollbar-width: none; } .say p { font-size: 12px; line-height: 1.35; } .gauge { display: none; } .ice small, .tally { font-size: 11px; line-height: 1.3; }
  .bar.turn .say { background: var(--accent-bg); } .bar.good .say { background: var(--emerald-bg); } .bar.warn .say { background: var(--rose-bg); }
  .timer { grid-area: bar; z-index: 1; align-self: center; width: 34px; height: 34px; margin-left: 6px; } .timer i { width: 27px; height: 27px; font-size: 12px; } .timer + .say { padding-left: 46px; }
  .tools { z-index: 2; grid-area: rack; align-self: center; justify-self: end; flex-direction: column; margin-right: 7px; } .sort { width: 46px; height: 41px; } .tools :deep(.back-hand) { flex-direction: column; gap: 2px; width: 46px; height: 87px; padding: 0 9px; font-size: 12.5px; line-height: 1.35; white-space: normal; }
  .rack { padding-right: 60px; }
  .acts { grid-auto-flow: row; grid-auto-columns: auto; grid-template-columns: 1fr 1fr; align-content: end; gap: 5px; } .acts :deep(.ui-button) { min-height: 40px; padding-inline: 4px; gap: 4px; font-size: 13px; } .acts .finish { grid-column: span 2; } .watching .say { grid-row: 2 / -1; }
}
/* ---------- 横屏复盘只剩一条：桌面、手牌、各家并排 ---------- */
@container (min-width: 520px) and (max-height: 209.98px) {
  .layout { grid-template: 'felt rack tops' minmax(0, 1fr) / minmax(0, 2fr) minmax(0, 1fr) 146px; gap: 7px; padding-block: 2px 4px; }
  .bar, .acts, .pool .heap { display: none; } .whose { padding-top: 3px; font-size: 11px; white-space: nowrap; } .whose i { display: none; }
  .tops { display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(0, 1fr); gap: 4px; } .foe, .foe .name:not(:has(~ .sum)) { grid-column: auto; } .foe { grid-template: 'name' auto 'count' auto / minmax(0, 1fr); gap: 0; } .foe, .pool { min-height: 0; padding: 0 7px; } .pool { justify-content: center; } .ice-tag, .sum { display: none; } .name { font-size: 12px; } .count { justify-content: flex-start; font-size: 15px; }
}
.frame .why.lock { background: var(--accent-bg); color: var(--accent); }
</style>
