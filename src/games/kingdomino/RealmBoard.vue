<script lang="ts">
import type { Cell } from '../shared/polyomino'
/** 手上地块的虚影 */
export interface Ghost { id: number; cells: Cell[]; ok: boolean; gain: number }
/** 清点时点亮的一片领地和它的算式 */
export interface Lit { cells: Cell[]; text: string }
/** 城堡上空的两朵烟花，一共十六粒：从哪儿炸开、朝哪边飞、什么颜色 */
const SPARKS = ([[14, -56, 112, '#d94a2b', '#f6d365'], [104, -128, 138, '#e66487', '#fffdf7']] as const).flatMap(([x, y, far, a, b], n) => Array.from({ length: 8 }, (_, i) => ({ at: `translate(${x} ${y}) rotate(${i * 45 + n * 22})`, fill: i % 2 ? a : b, style: { '--far': `${i % 2 ? far : far * 0.72}px`, animationDelay: `${n * 200}ms` } })))
</script>

<script setup lang="ts">
/** 一座王国。坐标以城堡为原点，画面按当前边界自动居中、缩放；小图固定显示上限大小的一块。 */
import { computed } from 'vue'
import { dominoOf, TERRAINS } from './data'
import { signed } from './explain'
import HalfArt from './HalfArt.vue'
import { distinctNeighbors, gates, cellsOf, gridOf, realmsOf, type Kingdom } from './rules'
import { ROYALS } from './theme'

const props = defineProps<{
  trade?: number
  kingdom: Kingdom; size: number; seat: number; mini?: boolean
  /** 能放的格子：all 是任意方向，now 是当前方向；null 表示现在不能放 */
  hot?: { all: Set<string>; now: Set<string> } | null
  ghost?: Ghost | null
  /** 地块飞来的落点 */
  landing?: Cell[] | null
  /** 刚落下、要弹一下的地块 */
  fresh?: number
  lit?: Lit | null
  /** 赢了：城堡上空放烟花 */
  cheer?: boolean
}>()
const emit = defineEmits<{ hover: [cell: Cell]; leave: []; press: [cell: Cell, touch: boolean] }>()

const grid = computed(() => gridOf(props.kingdom, props.size))
const keyOf = ([r, c]: Cell) => `${r},${c}`
/** 画面范围：地块最多能伸出去两格，再远也放不到，不用画 */
const view = computed(() => {
  const g = grid.value, h = g.bottom - g.top + 1, w = g.right - g.left + 1
  if (props.mini) return { top: g.top, left: g.left, rows: h, cols: w, span: props.size }
  const pad = (used: number) => Math.min(2, props.size - used), y = pad(h), x = pad(w)
  return { top: g.top - y, left: g.left - x, rows: h + y * 2, cols: w + x * 2, span: Math.max(h + y * 2, w + x * 2) }
})
const camera = computed(() => {
  const { top, left, rows, cols, span } = view.value, k = 1000 / (span * 100 + 12)
  return { transform: `translate(${500 - k * (left + cols / 2) * 100}px, ${500 - k * (top + rows / 2) * 100}px) scale(${k})` }
})
const plots = computed(() => {
  if (props.mini) return []
  const { top, left, rows, cols } = view.value, out: Cell[] = []
  for (let r = top; r < top + rows; r++) for (let c = left; c < left + cols; c++) if (grid.value.kind[(r + props.size) * grid.value.n + c + props.size] === -1) out.push([r, c])
  return out
})
/** 每格属于哪片领地，悬停时说明这片值多少分 */
const notes = computed(() => new Map(props.mini ? [] : realmsOf(grid.value).flatMap((realm) => realm.cells.map((cell) => [keyOf(cell), `${TERRAINS[realm.kind]}领地|${realm.cells.length} 格 × ${realm.crowns} 冠 = ${realm.points} 分${props.trade ? "，接触 " + distinctNeighbors(grid.value, realm) + " 种其他地形，商路名额余 " + (2 - gates(grid.value).length) : ""}`] as const))))
const tiles = computed(() => props.kingdom.tiles.map((t) => ({ id: t.id, cells: cellsOf(t), halves: dominoOf(t.id).halves })))
const boxOf = (cells: readonly Cell[]) => {
  const rows = cells.map((c) => c[0]), cols = cells.map((c) => c[1]), top = Math.min(...rows), left = Math.min(...cols)
  return { x: left * 100, y: top * 100, width: (Math.max(...cols) - left + 1) * 100, height: (Math.max(...rows) - top + 1) * 100 }
}
/** 地块四周那一圈木边 */
const insetOf = (cells: readonly Cell[]) => { const b = boxOf(cells); return { x: b.x + 4, y: b.y + 4, width: b.width - 8, height: b.height - 8 } }
const ghostArt = computed(() => props.ghost && { ...props.ghost, box: boxOf(props.ghost.cells), halves: dominoOf(props.ghost.id).halves })
/** 领地外圈：相邻不在同一片的边 */
const outline = computed(() => {
  if (!props.lit) return ''
  const inside = new Set(props.lit.cells.map(keyOf))
  return props.lit.cells.map(([r, c]) => {
    const x = c * 100, y = r * 100
    return [inside.has(`${r - 1},${c}`) ? '' : `M${x} ${y}h100`, inside.has(`${r + 1},${c}`) ? '' : `M${x} ${y + 100}h100`, inside.has(`${r},${c - 1}`) ? '' : `M${x} ${y}v100`, inside.has(`${r},${c + 1}`) ? '' : `M${x + 100} ${y}v100`].join('')
  }).join('')
})
/** 算式写在最靠近领地重心的那一格上，再收进画面里 */
const label = computed(() => {
  const cells = props.lit?.cells
  if (!cells?.length) return null
  const y = cells.reduce((s, c) => s + c[0], 0) / cells.length, x = cells.reduce((s, c) => s + c[1], 0) / cells.length
  const [r, c] = cells.reduce((a, b) => (Math.hypot(b[0] - y, b[1] - x) < Math.hypot(a[0] - y, a[1] - x) ? b : a))
  const { left, cols, span } = view.value, middle = left + cols / 2, room = span / 2 - (props.mini ? 1.9 : 1.25)
  return { x: Math.min(middle + room, Math.max(middle - room, c + 0.5)) * 100, y: r * 100 + 50 }
})

let touch = false as boolean
const cellAt = (e: Event): Cell | null => {
  const key = (e.target as Element).closest('[data-plot]')?.getAttribute('data-plot')
  return key ? key.split(',').map(Number) as unknown as Cell : null
}
function onMove(e: PointerEvent) { if (e.pointerType !== 'mouse' || !props.hot) return; const cell = cellAt(e); if (cell) emit('hover', cell); else emit('leave') }
function onClick(e: MouseEvent) { const cell = props.hot && cellAt(e); if (cell) emit('press', cell, touch); touch = false }
function onKey(e: KeyboardEvent) { const cell = props.hot && (e.key === 'Enter' || e.key === ' ') && cellAt(e); if (cell) { e.preventDefault(); emit('press', cell, false) } }
function onFocus(e: FocusEvent) { const cell = props.hot && (e.target as Element).matches(':focus-visible') && cellAt(e); if (cell) emit('hover', cell) }
</script>

<template>
  <svg class="realm" :class="{ mini, live: hot }" viewBox="0 0 1000 1000" :data-board="seat" role="group" aria-label="王国" @pointerdown="touch = $event.pointerType !== 'mouse'" @pointermove="onMove" @pointerleave="$event.pointerType === 'mouse' && emit('leave')" @click="onClick" @keydown="onKey" @focusin="onFocus">
    <g class="camera" :style="camera">
      <rect v-if="mini" class="ground" :x="(view.left + view.cols / 2 - size / 2) * 100 - 6" :y="(view.top + view.rows / 2 - size / 2) * 100 - 6" :width="size * 100 + 12" :height="size * 100 + 12" rx="26" />
      <rect
        v-for="[r, c] in plots" :key="`${r},${c}`" class="plot" :class="{ hot: hot?.all.has(`${r},${c}`), now: hot?.now.has(`${r},${c}`) }" :x="c * 100 + 4" :y="r * 100 + 4" width="92" height="92" rx="14"
        :data-plot="`${r},${c}`" :data-cell="`${r},${c}`" :tabindex="hot?.all.has(`${r},${c}`) ? 0 : undefined" :role="hot?.all.has(`${r},${c}`) ? 'button' : undefined" :aria-label="hot?.all.has(`${r},${c}`) ? `城堡${r ? `${r < 0 ? '上' : '下'} ${Math.abs(r)} ` : ''}${c ? `${c < 0 ? '左' : '右'} ${Math.abs(c)} ` : ''}格，可以放` : undefined"
      />
      <!-- 木牌的厚度垫在所有地块下面，只在外沿露出来 -->
      <g v-if="!mini" pointer-events="none" fill="#a9763f" stroke="#211b16" stroke-width="4"><rect x="1" y="8" width="98" height="100" rx="7" /><rect v-for="t in tiles" :key="t.id" v-bind="boxOf(t.cells)" rx="7" transform="translate(0 8)" /></g>
      <g data-cell="0,0" :data-tip="mini ? undefined : '城堡|可以当成任何地形来接'">
        <rect width="100" height="100" fill="#ecdcb4" /><path d="M0 72q26-10 50 0t50-2v30H0Z" fill="#cdb37c" />
        <g stroke="#211b16" stroke-width="3" stroke-linejoin="round"><path d="M27 84V45h8v7h7v-7h16v7h7v-7h8v39Z" fill="#fffdf7" /><path d="M12 86V38h20v48ZM68 86V38h20v48Z" fill="#f0e6d0" /><path d="M8 40 22 12l14 28ZM64 40l14-28 14 28Z" :fill="ROYALS[seat]!.main" /><path d="M42 84V71q8-11 16 0v13Z" fill="#6b4e38" /></g>
        <path d="M50 45V20" stroke="#211b16" stroke-width="3" /><path d="M51 20h17l-5 6 5 6H51Z" :fill="ROYALS[seat]!.main" stroke="#211b16" stroke-width="2" stroke-linejoin="round" /><path d="M19 52v9M81 52v9" stroke="#211b16" stroke-width="4" stroke-linecap="round" />
        <rect x="1.500" y="1.500" width="97" height="97" rx="6" fill="none" stroke="#211b16" stroke-width="4" />
      </g>
      <g v-for="t in tiles" :key="t.id" class="laid" :class="{ fresh: fresh === t.id }">
        <g v-for="([r, c], i) in t.cells" :key="i" :transform="`translate(${c * 100} ${r * 100})`" :data-cell="`${r},${c}`" :data-tip-tap="trade ? '' : undefined" :data-tip="notes.get(`${r},${c}`)"><HalfArt :half="t.halves[i]!" :flip="(r + c) % 2 !== 0" :mini="mini" /></g>
        <rect v-if="!mini" v-bind="insetOf(t.cells)" rx="5" fill="none" stroke="#e2b574" stroke-width="4.500" /><rect v-bind="boxOf(t.cells)" rx="7" fill="none" stroke="#211b16" :stroke-width="mini ? 7 : 4.500" />
      </g>
      <rect v-if="landing" v-bind="boxOf(landing)" data-landing fill="transparent" pointer-events="none" />
      <g v-if="ghostArt" class="ghost-tile" :class="{ bad: !ghostArt.ok }" pointer-events="none">
        <g v-for="([r, c], i) in ghostArt.cells" :key="i" :transform="`translate(${c * 100} ${r * 100})`" opacity=".82"><HalfArt :half="ghostArt.halves[i]!" /></g>
        <rect class="rim" v-bind="ghostArt.box" rx="9" />
        <g :transform="`translate(${ghostArt.box.x + ghostArt.box.width / 2} ${ghostArt.box.y + ghostArt.box.height / 2 - 14})`"><template v-if="ghostArt.ok"><rect class="bubble" :class="{ minus: ghostArt.gain < 0 }" :x="Math.abs(ghostArt.gain) > 9 ? -48 : -40" y="-27" :width="Math.abs(ghostArt.gain) > 9 ? 96 : 80" height="54" rx="27" /><text y="14" text-anchor="middle" font-size="40">{{ signed(ghostArt.gain) }}</text></template><path v-else class="cross" d="m-18-18 36 36m0-36-36 36" /></g>
      </g>
      <g v-if="lit" pointer-events="none" class="lit">
        <rect v-for="[r, c] in lit.cells" :key="`${r},${c}`" :x="c * 100" :y="r * 100" width="100" height="100" fill="#fffdf7" fill-opacity=".24" />
        <path :d="outline" fill="none" stroke="#211b16" stroke-width="16" stroke-linecap="round" /><path :d="outline" fill="none" stroke="#f6d365" stroke-width="9" stroke-linecap="round" />
      </g>
    </g>
    <g v-if="cheer" class="camera" :style="camera" pointer-events="none"><g v-for="(s, i) in SPARKS" :key="i" :transform="s.at"><rect class="fire" x="0" y="-9" width="46" height="18" rx="9" :fill="s.fill" stroke="#211b16" stroke-width="4" :style="s.style" /></g></g>
    <!-- 算式不跟着缩放，小图里也看得清 -->
    <g v-if="lit && label" class="camera" :style="camera" pointer-events="none"><text :key="lit.text" class="sum" :x="label.x" :y="label.y + (mini ? 32 : 17)" text-anchor="middle" :font-size="mini ? 88 : 48">{{ lit.text }}</text></g>
  </svg>
</template>

<style scoped>
.realm { display: block; width: 100%; height: 100%; overflow: visible; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.camera { transition: transform .42s var(--ease-out); }
.ground { fill: var(--surface-3); stroke: var(--border-strong); stroke-width: 5; }
.plot { fill: var(--surface-2); stroke: var(--border-strong); stroke-width: 2.5; transition: fill .2s, stroke .2s; }
/* 底下铺着田野，空格子要不透明，庄稼才不会透上来 */
.hot { fill: color-mix(in srgb, var(--brass) 14%, var(--surface-2)); stroke: color-mix(in srgb, var(--brass) 55%, transparent); stroke-width: 4; stroke-dasharray: 13 9; }
.now { fill: color-mix(in srgb, var(--brass) 18%, var(--surface)); stroke: var(--brass); stroke-dasharray: none; }
.live .plot { cursor: pointer; }
.plot:focus-visible { outline: none; stroke: var(--text-h); stroke-width: 7; }
[data-theme='dark'] .realm { filter: brightness(.9); }
.laid { transform-box: fill-box; transform-origin: center; }
.rim { fill: none; stroke: var(--pine); stroke-width: 9; }
.bad .rim { stroke: var(--danger); } .bad > g:first-of-type, .bad > g:nth-of-type(2) { opacity: .45; }
.bubble { fill: #2d7353; stroke: #fffdf7; stroke-width: 4; } .minus { fill: #a63218; }
.ghost-tile text { fill: #fffdf7; font-weight: 800; }
.cross { fill: none; stroke: var(--danger); stroke-width: 15; stroke-linecap: round; paint-order: stroke; }
.sum { fill: #fdeeb4; font-weight: 850; stroke: #211b16; stroke-width: 15px; paint-order: stroke; stroke-linejoin: round; }
.mini .sum { stroke-width: 26px; }
.fire { animation: burst .72s cubic-bezier(.12, .7, .4, 1) both; }
@keyframes burst { from { opacity: 0; transform: scale(.2, .5); } 10% { opacity: 1; } 60% { opacity: 1; transform: translateX(var(--far)) scale(1); } to { opacity: 0; transform: translateX(calc(var(--far) * 1.12)) scale(.2, .5); } }
@media (prefers-reduced-motion: no-preference) {
  .fresh { animation: settle .42s var(--ease-spring) backwards; }
  .now { animation: glow 1.4s ease-in-out infinite alternate; }
  .lit { animation: shine .3s var(--ease-out) backwards; }
  .sum { transform-box: fill-box; transform-origin: center; animation: sum .38s var(--ease-spring) backwards; }
}
@keyframes settle { from { transform: scale(1.22); } 55% { transform: scale(.95); } }
@keyframes glow { to { fill: color-mix(in srgb, var(--accent) 30%, var(--surface)); } }
@keyframes shine { from { opacity: 0; } }
@keyframes sum { from { transform: scale(.4); opacity: 0; } }
</style>
