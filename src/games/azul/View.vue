<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import BoardSvg, { type Pop } from './BoardSvg.vue'
import { bandCol, cleanFloor, cleanReady } from './rules'
import { CENTER, COLOR_NAMES, floorPenalty, MARKER, rowReason, spill, type AzulAction, type AzulState } from './rules'
import Scenery from './Scenery.vue'
import TileDefs from './TileDefs.vue'

const props = defineProps<{ session: GameSession<AzulState, AzulAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，动画放完才追上真实局面 ----------------
const shown = shallowRef<AzulState>(props.session.state)
const animating = ref(false)
const scoring = ref(false)
const lit = ref<{ seat: Seat; cells: number[] } | null>(null)
const pops = ref<Pop[]>([])
/** 正在飞走的砖，原位置先隐藏 */
const leaving = ref('')
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: AzulState }> = []
let alive = true
let popId = 0
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, options: { duration: number; arc?: number }) => Promise.race([flyTo(from, to, options), wait(options.duration + 200)])
const find = (selector: string) => root.value?.querySelector(selector) ?? null

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  picked.value = null
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 切到后台或积压太多时不演，直接追上
    if (!document.hidden && queue.length < 3) for (const e of events) { if (!alive) return; await perform(e, events) }
    lit.value = null
    shown.value = state
  }
  scoring.value = false
  animating.value = false
  shown.value = props.session.state
}
/** 复制一份再改，保证每次都触发更新 */
function edit(change: (s: AzulState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as AzulState; change(s); shown.value = s }
function pop(p: Omit<Pop, 'id'>) { const id = ++popId; pops.value = [...pops.value, { ...p, id }]; setTimeout(() => { pops.value = pops.value.filter((x) => x.id !== id) }, 1100) }

async function perform(e: GameEvent, all: GameEvent[]) {
  if (e.type === 'take') return take(e)
  const last = all.some((x) => x.type === 'bonus') || !all.some((x) => x.type === 'round')
  const mine = e.seat === props.session.mySeat
  if (e.type === 'tile') {
    const tiles = all.filter((x) => x.type === 'tile')
    const i = tiles.indexOf(e)
    if (!scoring.value) { scoring.value = true; await wait(last ? 60 : 220) }
    const cells = [e.row * 5 + e.col]
    if (e.across > 1) for (let c = 0; c < 5; c++) if (linked(e.seat, e.row, e.col, e.row, c)) cells.push(e.row * 5 + c)
    if (e.down > 1) for (let r = 0; r < 5; r++) if (linked(e.seat, e.row, e.col, r, e.col)) cells.push(r * 5 + e.col)
    edit((s) => { const b = s.boards[e.seat]!; b.wall[e.row * 5 + e.col] = 1; b.lines[e.row] = { color: -1, count: 0 }; b.score = e.score })
    lit.value = { seat: e.seat, cells }
    pop({ seat: e.seat, row: e.row, col: e.col, text: `+${e.points}` })
    play('ceramic', i % 8)
    if (mine) vibrate(8)
    await wait(Math.min(last ? 180 : 340, Math.max(110, 2600 / tiles.length)))
  }
  if (e.type === 'clean') {
    edit(s => { s.boards[e.seat]!.score = e.score })
    pop({ seat: e.seat, row: -1, col: 0, text: '留白 +2' })
    await wait(220)
  }
  if (e.type === 'floor') {
    edit((s) => { const b = s.boards[e.seat]!; b.floor = []; b.score = e.score })
    pop({ seat: e.seat, row: -1, col: 0, text: `${e.delta ?? e.points}`, bad: true })
    play('slide')
    await wait(last ? 110 : 220)
  }
  if (e.type === 'bonus') {
    const five = [0, 1, 2, 3, 4]
    lit.value = { seat: e.seat, cells: five.map((i) => (e.kind === 'row' ? e.index * 5 + i : e.kind === 'col' ? i * 5 + e.index : i * 5 + ((e.index + i) % 5))) }
    pop({ seat: e.seat, row: e.kind === 'row' ? e.index : 2, col: e.kind === 'col' ? e.index : 2, text: `+${e.points}` })
    edit((s) => { s.boards[e.seat]!.score = e.score })
    play('combo', all.filter((x) => x.type === 'bonus').indexOf(e) + 2)
    await wait(420)
  }
  if (e.type === 'round') { lit.value = null; play('slide'); await wait(160) }
}
/** 同一行或同一列里，(r, c) 到新砖之间是否全部铺着 */
function linked(seat: Seat, row: number, col: number, r: number, c: number): boolean {
  const wall = shown.value.boards[seat]!.wall
  const [dr, dc] = [Math.sign(row - r), Math.sign(col - c)]
  for (let i = r, j = c; i !== row || j !== col; i += dr, j += dc) if (!wall[i * 5 + j]) return false
  return true
}

async function take(e: GameEvent) {
  const board = `[data-board="${e.seat}"]`
  const old = shown.value.boards[e.seat]!
  const sources = [...(root.value?.querySelectorAll(`[data-src="${e.from}"][data-color="${e.color}"] .tile`) ?? [])]
  const flights: Promise<unknown>[] = []
  let floor = old.floor.length
  if (e.marker) flights.push(fly(find('[data-marker]'), find(`${board} [data-cell="f${Math.min(6, floor++)}"]`), { duration: 480 }))
  const start = e.row >= 0 ? old.lines[e.row]!.count : 0
  for (let i = 0; i < e.count; i++) {
    const target = i < e.placed ? `l${e.row}-${start + i}` : `f${Math.min(6, floor + i - e.placed)}`
    flights.push(wait(i * 45).then(() => fly(sources[i % sources.length] ?? null, find(`${board} [data-cell="${target}"]`), { duration: 430 })).then(() => { play('ceramic', i) }))
  }
  for (const c of new Set<number>(e.rest)) root.value?.querySelectorAll(`[data-src="${e.from}"][data-color="${c}"] .tile`).forEach((el) => flights.push(fly(el, find(`[data-src="${CENTER}"][data-color="${c}"]`), { duration: 380, arc: 0 })))
  await wait(20)
  leaving.value = e.from === CENTER ? `${CENTER}-${e.color}` : `${e.from}`
  await Promise.all(flights)
  leaving.value = ''
  if (e.seat === props.session.mySeat) vibrate(8)
  if (e.dropped) play('slide')
  edit((s) => {
    const b = s.boards[e.seat]!
    if (e.marker) { s.marker = false; if (b.floor.length < 7) b.floor.push(MARKER) }
    if (e.from === CENTER) s.center = s.center.filter((c) => c !== e.color)
    else { s.factories[e.from] = []; s.center.push(...e.rest) }
    if (e.row >= 0) b.lines[e.row] = { color: e.color, count: start + e.placed }
    for (let i = 0; i < e.dropped && b.floor.length < 7; i++) b.floor.push(e.color)
  })
}

// ---------------- 选砖与放砖 ----------------
const picked = ref<{ from: number; color: number } | null>(null)
const hovered = ref('')
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
const amount = (from: number, color: number) => (from === CENTER ? shown.value.center : shown.value.factories[from] ?? []).filter((c) => c === color).length
const pick = computed(() => (picked.value && ready.value ? { color: picked.value.color, count: amount(picked.value.from, picked.value.color), marker: picked.value.from === CENTER && shown.value.marker } : null))
function choose(from: number, color: number) {
  if (!ready.value) return
  const same = picked.value?.from === from && picked.value.color === color
  picked.value = same ? null : { from, color }
  if (main.value !== me.value) main.value = me.value
  play('tick')
}
function drop(row: number) {
  if (!picked.value || !ready.value) return
  props.session.dispatch({ type: 'take', ...picked.value, row })
  picked.value = null
}
const isPicked = (from: number, color: number) => picked.value?.from === from && picked.value.color === color && ready.value

// ---------------- 看谁的板子 ----------------
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const main = ref<Seat>(me.value)
// 同屏对战时等动画放完再换到下一位的板子
watch([me, animating, () => props.session.isMyTurn], () => { if (!animating.value && (props.session.isMyTurn || main.value === undefined)) main.value = me.value })
const others = computed(() => shown.value.boards.map((_, i) => (me.value + i) % shown.value.boards.length).filter((i) => i !== main.value))
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !shared.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const popsOf = (seat: Seat) => pops.value.filter((p) => p.seat === seat)
const litOf = (seat: Seat) => (lit.value?.seat === seat ? lit.value.cells : [])

/** 赢下那一刻：铺墙计分放完，赢家的墙泛一道釉光。砖太多还没算完时也不再等，赶在结算弹窗之前扫完 */
const won = useWin(() => props.session), late = ref(false)
let due: ReturnType<typeof setTimeout> | undefined
watch(won, (now) => { clearTimeout(due); late.value = false; if (now) due = setTimeout(() => { late.value = true }, 2300) })
const shines = (seat: Seat) => won.value && (late.value || !animating.value) && !!props.session.result?.winners.includes(seat)

const tip = computed(() => {
  if (props.session.result && !animating.value) return '对局结束'
  if (scoring.value) return '铺墙计分'
  if (props.session.mode === 'replay') return `第 ${shown.value.round} 轮，${nameOf(shown.value.turn)}拿砖`
  if (!props.session.isMyTurn) return `等${nameOf(props.session.active[0] ?? shown.value.turn)}拿砖`
  const who = shared.value ? `轮到${nameOf(me.value)}` : '轮到你'
  if (!pick.value) return shown.value.marker || shown.value.center.length ? `${who}：从一个工厂或中央选一种颜色` : `${who}：从一个工厂选一种颜色`
  const { color, count, marker } = pick.value
  const board = shown.value.boards[me.value]!
  const rows = [0, 1, 2, 3, 4].filter((r) => !rowReason(board, r, color))
  if (!rows.length) return `${COLOR_NAMES[color]}没有行可放，只能放进地板线`
  const spills = rows.some((r) => spill(board, r, count))
  return `${COLOR_NAMES[color]} ${count} 块放哪一行？${marker ? '同时拿到起始标记' : spills ? '红字是掉落块数' : ''}`
})
const floorNow = computed(() => { const n = shown.value.boards[main.value]!.floor.length; return n ? `地板 ${floorPenalty(n)}` : '' })

// ---------------- 工厂排布：按可用区域算出最大的圆盘 ----------------
const pool = ref<HTMLElement | null>(null)
const area = ref({ w: 360, h: 300 })
const roomy = computed(() => area.value.w < 520 && !flat.value)
const flat = ref(false)
const layout = computed(() => {
  const n = shown.value.factories.length, { w, h } = area.value
  const center = Math.min(92, Math.max(52, h * 0.2)), gap = w < 520 ? 6 : 14
  let best = { size: 40, cols: n }
  for (let cols = 1; cols <= n; cols++) {
    const lines = Math.ceil(n / cols)
    const size = Math.min((w - gap * (cols - 1)) / cols, (h - center - 32 - gap * lines) / lines, 150)
    if (size > best.size) best = { size: Math.floor(size), cols }
  }
  // 高度有富余时拉开行距，点击区也跟着变高
  const lines = Math.ceil(n / best.cols)
  const rowGap = Math.max(gap, Math.min(18, (h - center - 32 - best.size * lines) / lines))
  return { ...best, gap, rowGap, center, width: best.cols * best.size + (best.cols - 1) * gap }
})
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(() => {
    const p = pool.value, r = root.value
    if (p) area.value = { w: p.clientWidth, h: p.clientHeight }
    if (r) flat.value = r.clientHeight < 460
  })
  observer.observe(pool.value!)
  observer.observe(root.value!)
})
onBeforeUnmount(() => { alive = false; clearTimeout(due); observer?.disconnect() })
</script>

<template>
  <div ref="root" class="az">
    <TileDefs />
    <Scenery />
    <div class="layout" :class="[`n${shown.boards.length}`, { choosing: ready && !pick && main === me, placing: !!pick || (ready && main !== me) }]">
      <section class="foes" aria-label="其他玩家的板子">
        <button v-for="seat in others" :key="seat" type="button" class="foe" :class="{ on: shown.turn === seat && !session.result }" @click="main = seat">
          <span class="who"><b>{{ nameOf(seat) }}</b><i v-if="shown.first === seat && !shown.marker" title="下轮先手">先</i><em class="num"><RollingNumber :value="shown.boards[seat]!.score" /></em></span>
          <BoardSvg :band="bandCol(shown)" :board="shown.boards[seat]!" :seat="seat" :lit="litOf(seat)" :pops="popsOf(seat)" :shine="shines(seat)" />
        </button>
      </section>

      <section ref="pool" class="pool" data-tour="step-1" :class="{ ready }" aria-label="工厂与中央">
        <p class="meta">第 {{ shown.round }} 轮 · 袋里 {{ shown.bagLeft }} 块</p>
        <div class="plates" :style="{ width: `${layout.width + 2}px`, gap: `${layout.rowGap}px ${layout.gap}px`, '--gy': `${layout.rowGap / 2}px`, '--gx': `${layout.gap / 2}px` }">
          <div v-for="(tiles, f) in shown.factories" :key="`${shown.round}-${f}`" class="plate" :data-open-zone="`plate-${f}`" :class="{ empty: !tiles.length }" :style="{ width: `${layout.size}px`, height: `${layout.size}px`, '--tile': `${layout.size * 0.335}px`, animationDelay: `${f * 45}ms` }">
            <button
              v-for="(c, i) in tiles" :key="i" type="button" class="spot" :class="[`q${i}`, { chosen: isPicked(f, c), near: hovered === `${f}-${c}` && ready, gone: leaving === `${f}` }]"
              :data-src="f" :data-color="c" :disabled="!ready" :aria-label="`工厂 ${f + 1}：${COLOR_NAMES[c]} ${amount(f, c)} 块`" :aria-pressed="isPicked(f, c)"
              @click="choose(f, c)" @pointerenter="hovered = $event.pointerType === 'mouse' ? `${f}-${c}` : ''" @pointerleave="hovered = ''"
            ><svg class="tile" viewBox="0 0 40 40"><use :href="`#az-${c}`" /></svg></button>
          </div>
        </div>
        <div class="center" data-open-zone="center" :style="{ height: `${layout.center}px`, '--tile': `${Math.min(52, layout.center - 18)}px` }">
          <span class="slot marker" :class="{ empty: !shown.marker }"><svg v-if="shown.marker" data-marker class="tile" viewBox="0 0 40 40"><use href="#az-5" /></svg></span>
          <button
            v-for="(name, c) in COLOR_NAMES" :key="c" type="button" class="slot" :class="{ empty: !amount(CENTER, c), chosen: isPicked(CENTER, c), gone: leaving === `${CENTER}-${c}` }"
            :data-src="CENTER" :data-color="c" :disabled="!ready || !amount(CENTER, c)" :aria-label="`中央：${name} ${amount(CENTER, c)} 块`" :aria-pressed="isPicked(CENTER, c)" @click="choose(CENTER, c)"
          ><svg v-if="amount(CENTER, c)" class="tile" viewBox="0 0 40 40"><use :href="`#az-${c}`" /></svg><b v-if="amount(CENTER, c)" class="num">{{ amount(CENTER, c) }}</b></button>
        </div>
      </section>

      <section class="mine" :class="{ on: shown.turn === main && !session.result }">
        <header><b>{{ nameOf(main) }}</b><i v-if="shown.first === main && !shown.marker">下轮先手</i><small>{{ floorNow }}</small>
          <i v-if="shown.band" tabindex="0" data-tip-tap data-tip="流彩窗|本轮新铺到框选列的砖逐块加分，每轮右移一列。">{{ bandCol(shown)+1 }}列+{{ shown.band }}</i>
          <i v-if="shown.clean" tabindex="0" data-tip-tap data-tip="留白工坊|本轮至少铺两砖且地板无彩砖，额外加两分。先手标记仍扣分。">净{{ cleanFloor(shown.boards[main]!) ? cleanReady(shown.boards[main]!) + '/2' : '×' }}</i><button v-if="main !== me && !animating" type="button" class="back" @click="main = me">回到{{ session.mySeat === null ? '第一位' : '我的板子' }}</button><em class="num" data-tour="step-3"><RollingNumber :key="main" :value="shown.boards[main]!.score" /><span>分</span></em></header>
        <BoardSvg :band="bandCol(shown)" :reward="shown.band" class="big" data-tour="step-2" :board="shown.boards[main]!" :seat="main" :roomy="roomy" :pick="main === me ? pick : null" :lit="litOf(main)" :pops="popsOf(main)" :shine="shines(main)" @row="drop" />
      </section>

      <footer class="tip" aria-live="polite"><p>{{ tip }}</p><UiButton v-if="pick" size="sm" @click="picked = null"><X :size="15" />重选</UiButton></footer>
    </div>
  </div>
</template>

<style scoped>
.az { --az-rim: #c97f5a; --az-plate: #f3dcc7; --az-edge: #a7613f; --az-slot: #e3c0a2; --az-line: #b07d5c; --az-ink: #5c3520; --az-floor: #e8c8ab; --az-print: .24; position: relative; isolation: isolate; height: 100%; container-type: size; overflow: hidden; }
[data-theme='dark'] .az { --az-rim: #8f573b; --az-plate: #4a3226; --az-edge: #2b1b13; --az-slot: #33211a; --az-line: #75503c; --az-ink: #f0d8c2; --az-floor: #3d291f; --az-print: .32; }
[data-theme='dark'] .tile { filter: brightness(.9) drop-shadow(0 2px 0 #0000008c); }
.layout { display: grid; grid-template: "foes" auto "pool" minmax(0, 1fr) "mine" auto "tip" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 4px 8px max(6px, env(safe-area-inset-bottom)); }

.foes { grid-area: foes; display: flex; gap: 6px; min-width: 0; }
.foe { flex: 1 1 0; display: grid; gap: 3px; min-width: 0; padding: 4px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); text-align: left; transition: transform .18s var(--ease-spring), box-shadow .14s, border-color .2s; }
.foe:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.foe.on { border-color: var(--accent); }
.foe .board { height: auto; }
.foe :deep(.pop) { font-size: 74px; stroke-width: 11px; }
.n2 .foe { grid-template-columns: minmax(0, 1fr) 150px; align-items: center; padding-left: 12px; }
.who { display: flex; align-items: center; gap: 5px; min-width: 0; font-size: 12.5px; line-height: 1.3; color: var(--text-h); }
.who b { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.who em { margin-left: auto; font-size: 14px; font-style: normal; font-weight: 750; }
.who i, .mine header i { flex: none; padding: 0 5px; border-radius: 6px; background: var(--brass-dark); color: var(--on-accent); font-size: 11px; font-style: normal; line-height: 17px; }

.pool { grid-area: pool; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 0; min-height: 0; }
.meta { height: 20px; font-size: 12.5px; line-height: 20px; color: var(--text); }
.plates { display: flex; flex-wrap: wrap; justify-content: center; max-width: 100%; margin: 3px 0 9px; }
.plate { position: relative; flex: none; border-radius: 50%; background: radial-gradient(circle at 42% 34%, #fbeddd 0, #f1d7c0 56%, #e2b595 61%, #cf8b66 64%, #c97f5a 100%); box-shadow: inset 0 0 0 1.5px var(--ink), 0 3px 0 #8f573b, 0 6px 10px -4px rgba(38, 28, 16, .35); animation: serve .34s var(--ease-spring) both; transition: opacity .3s; }
[data-theme='dark'] .plate { background: radial-gradient(circle at 42% 34%, #6a4a39 0, #543829 56%, #6f4833 61%, #8a5439 64%, #8f573b 100%); box-shadow: inset 0 0 0 1.5px #150f0b, 0 3px 0 #4a2c1d, 0 6px 12px -4px #000a; }
.plate.empty { opacity: .3; }
@keyframes serve { from { transform: scale(.7); opacity: 0; } }
/* 每块砖的点击区占满四分之一个圆盘再加半个间距，小屏也有 40px 左右 */
.spot { position: absolute; display: grid; width: calc(50% + var(--gx)); height: calc(50% + var(--gy)); padding: 0; border: 0; background: none; }
.q0 { left: calc(-1 * var(--gx)); top: calc(-1 * var(--gy)); place-items: end; padding: 0 5px 5px 0; }
.q1 { right: calc(-1 * var(--gx)); top: calc(-1 * var(--gy)); place-items: end start; padding: 0 0 5px 5px; }
.q2 { left: calc(-1 * var(--gx)); bottom: calc(-1 * var(--gy)); place-items: start end; padding: 5px 5px 0 0; }
.q3 { right: calc(-1 * var(--gx)); bottom: calc(-1 * var(--gy)); place-items: start; padding: 5px 0 0 5px; }
.tile { width: var(--tile); height: var(--tile); border-radius: 15%; filter: drop-shadow(0 2px 0 rgba(74, 44, 28, .55)); transition: transform .34s var(--ease-spring), opacity .15s; }
.ready .spot:not(:disabled), .ready .slot:not(:disabled) { cursor: pointer; }
.near .tile, .ready .slot:not(:disabled, .chosen):hover .tile { transform: scale(1.08); }
.chosen .tile { transform: translateY(-3px) scale(1.18); outline: 3px solid var(--accent); outline-offset: 1px; filter: drop-shadow(0 4px 5px rgba(196, 130, 26, .6)); }
.gone .tile { opacity: 0; }
.center { display: flex; align-items: center; justify-content: center; gap: clamp(2px, 1cqw, 10px); max-width: 100%; padding: 0 10px; border: 1.5px solid var(--az-edge); border-radius: 18px; background: var(--az-plate); box-shadow: inset 0 2px 0 rgba(74, 44, 28, .16); }
.slot { position: relative; display: grid; place-items: center; width: max(44px, calc(var(--tile) + 8px)); height: 100%; padding: 0; border: 0; background: none; }
.slot.empty::before { content: ''; width: calc(var(--tile) * .8); height: calc(var(--tile) * .8); border: 1.5px dashed var(--az-line); border-radius: 8px; opacity: .8; }
.slot b { position: absolute; right: 0; bottom: 3px; min-width: 20px; padding: 0 5px; border-radius: 10px; background: var(--text-h); color: var(--surface); font-size: 13px; line-height: 20px; text-align: center; }
.gone b { opacity: 0; }

.mine { grid-area: mine; justify-self: center; display: grid; gap: 4px; width: min(100%, 46cqh * 1.55, 620px); }
.mine header { display: flex; align-items: center; gap: 8px; min-height: 24px; padding: 0 6px; font-size: 14px; color: var(--text-h); }
.mine header small { font-size: 12.5px; color: var(--danger); }
.mine header em { margin-left: auto; font-size: 20px; font-style: normal; font-weight: 750; line-height: 1.1; }
.mine header em span { margin-left: 2px; font-size: 12px; font-weight: 500; color: var(--text); }
.mine .big { height: auto; }
.back { padding: 2px 10px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); font-size: 12.5px; color: var(--text-h); }
.back:active { transform: translateY(2px); box-shadow: none; }
.tip { grid-area: tip; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 36px; }
.tip p { font-size: 14px; line-height: 1.4; color: var(--text-h); }

/* 桌面：右侧并排所有对手 */
@container (min-width: 860px) and (min-height: 500px) {
  .layout { grid-template: "pool foes" minmax(0, 1fr) "mine foes" auto "tip foes" auto / minmax(0, 1fr) 270px; gap: 8px 18px; padding: 4px 18px 14px; }
  .foes { flex-direction: column; justify-content: center; gap: 12px; }
  /* 四人局这行字顶到窗沿的花砖上，垫一小片底 */
  .meta { padding: 0 10px; border-radius: 99px; background: color-mix(in srgb, var(--surface-2) 80%, transparent); }
  .foe, .n2 .foe { flex: none; grid-template-columns: minmax(0, 1fr); padding: 8px; border-radius: 16px; }
  .foe:hover { border-color: var(--border-strong); }
  .who { font-size: 14px; }
  .who em { font-size: 17px; }
  .mine { width: min(100%, 48cqh * 1.55, 660px); }
  .tip p { font-size: 15px; }
}
/* 手机横屏：工厂在左、板子在右 */
@container (max-height: 460px) {
  .layout { grid-template: "pool mine foes" minmax(0, 1fr) "tip mine foes" auto / minmax(0, 1fr) auto 100px; gap: 4px 10px; padding: 2px 8px; }
  .foes { flex-direction: column; justify-content: center; gap: 4px; }
  .foe, .n2 .foe { flex: none; grid-template-columns: minmax(0, 1fr); padding: 3px; }
  .mine { align-self: center; width: min(44cqw, (100cqh - 40px) * 1.62); }
  .tip { min-height: 38px; }
  .tip p { font-size: 13px; }
}
/* 窄桌按当前决策分步展示。选中后始终保留重选和对手板入口。 */
@container (max-width: 859px) {
  .layout.choosing { grid-template: "foes" 48px "pool" minmax(0,1fr) "tip" 48px / minmax(0,1fr); }
  .layout.placing { grid-template: "foes" 48px "mine" minmax(0,1fr) "tip" 48px / minmax(0,1fr); }
  .choosing .mine, .placing .pool, .choosing .foe .board, .placing .foe .board { display: none; }
  .choosing .foes, .placing .foes { flex-direction: row; }
  .choosing .foe, .placing .foe { flex: 1; grid-template-columns: minmax(0,1fr); align-items: center; }
  .placing .mine { width: min(100%, 46cqh * 1.55); align-self: center; }
}
@container (max-height: 460px) {
  .layout.choosing { grid-template: "pool foes" minmax(0,1fr) "tip foes" 44px / minmax(0,1fr) 112px; }
  .layout.placing { grid-template: "mine foes" minmax(0,1fr) "tip foes" 44px / minmax(0,1fr) 112px; }
  .choosing .foes, .placing .foes { flex-direction: column; }
  .choosing .mine, .placing .pool, .choosing .foe .board, .placing .foe .board { display: none; }
  .placing .mine { width: min(100%, (100cqh - 88px) * 1.55); }
}
.choosing .plates, .choosing .center { max-width: none; flex: none; }
/* 选砖要对着自己的板子挑颜色：有地方就把它缩小摆在旁边，这时只看不点。四人局的矮屏让给工厂，不然砖小得按不准 */
.choosing .mine { pointer-events: none; }
@container (max-width: 859px) and (min-height: 660px) {
  .layout.choosing { grid-template: "foes" 48px "pool" minmax(0, 1fr) "mine" auto "tip" 40px / minmax(0, 1fr); }
  .choosing .mine { display: grid; width: min(100%, 27cqh); }
}
@container (max-width: 859px) and (min-height: 460.02px) and (max-height: 659.98px) {
  .layout.choosing:not(.n4) { grid-template: "foes" 48px "pool" minmax(0, 1fr) "mine" auto "tip" 36px / minmax(0, 1fr); }
  .choosing:not(.n4) .mine { display: grid; width: min(100%, 26cqh); }
}
@container (min-width: 540px) and (max-height: 460px) {
  .layout.choosing { grid-template: "pool foes" auto "pool mine" minmax(0, 1fr) "tip mine" 40px / minmax(0, 1fr) 168px; }
  .choosing .mine { display: grid; align-self: center; width: 100%; }
  .choosing .foe { padding: 5px 9px; }
}
</style>
