<script setup lang="ts">
/** 一位玩家的板子：左边样式行、右边墙面、下面地板线。大板可操作，缩略板只看。 */
import { computed, ref } from 'vue'
import { COLOR_NAMES, colorAt, colOf, FLOOR, MARKER, rowReason, spill, type Board } from './rules'

export interface Pop { id: number; seat: number; row: number; col: number; text: string; bad?: boolean }
const props = defineProps<{
  board: Board
  band?: number
  reward?: number
  seat: number
  /** 手机上加大行距，保证手指点得准 */
  roomy?: boolean
  /** 正在挑位置的砖 */
  pick?: { color: number; count: number; marker?: boolean } | null
  lit?: number[]
  pops?: Pop[]
  /** 赢了：整面墙泛一道釉光 */
  shine?: boolean
}>()
const emit = defineEmits<{ row: [row: number] }>()

const CELL = 40, STEP = 45
const W = 494
const pitch = computed(() => (props.roomy ? 54 : 45))
const lineX = (k: number) => 10 + (4 - k) * STEP
const wallX = (c: number) => 264 + c * STEP
const y = (r: number) => 8 + (pitch.value - CELL) / 2 + r * pitch.value
const floorTop = computed(() => 14 + 5 * pitch.value)
const floorH = computed(() => (props.roomy ? 54 : 46))
const H = computed(() => floorTop.value + floorH.value + 8)
const floorX = (i: number) => 88 + i * 57

const hover = ref<number | null>(null)
const rows = computed(() => [0, 1, 2, 3, 4].map((r) => {
  const line = props.board.lines[r]!, p = props.pick
  const can = !!p && !rowReason(props.board, r, p.color)
  const drop = can ? spill(props.board, r, p!.count) : 0
  const ghosts = can ? Math.min(p!.count, r + 1 - line.count) : 0
  // 放不了时把原因直接告诉玩家，放得了时预告会怎样
  const line2 = p && (rowReason(props.board, r, p.color) ?? `放进第 ${r + 1} 行${drop ? `，会掉 ${drop} 块到地板` : line.count + ghosts > r ? '，正好填满' : `，还差 ${r + 1 - line.count - ghosts} 块填满`}`)
  return {
    r, can, drop, tip: line2 || undefined,
    hit: can && line.count + ghosts > r && colOf(r, p!.color) === props.band,
    slots: Array.from({ length: r + 1 }, (_, k) => ({ k, color: k < line.count ? line.color : -1, ghost: k >= line.count && k < line.count + ghosts })),
    cells: [0, 1, 2, 3, 4].map((c) => ({ c, color: colorAt(r, c), on: !!props.board.wall[r * 5 + c], aim: can && colOf(r, p!.color) === c })),
  }
}))
/** 悬停某行时，把会掉下来的砖画在地板线上 */
const floorGhosts = computed(() => {
  const h = hover.value
  if (!props.pick || h === null || (h >= 0 && !rows.value[h]!.can)) return 0
  return Math.min(7 - props.board.floor.length, spill(props.board, h, props.pick.count) + Number(!!props.pick.marker))
})
/** 起始标记先落地，掉下来的砖排在后面 */
const ghostAt = (i: number) => (props.pick!.marker && i === props.board.floor.length ? MARKER : props.pick!.color)
function choose(r: number) { if (props.pick && (r < 0 || rows.value[r]!.can)) { hover.value = null; emit('row', r) } }
const enter = (e: PointerEvent, r: number) => { if (e.pointerType === 'mouse') hover.value = r }
const popAt = (p: Pop) => (p.row < 0 ? { x: floorX(3) + 18, y: floorTop.value + 26 } : { x: wallX(p.col) + CELL / 2, y: y(p.row) + CELL / 2 })
</script>

<template>
  <svg class="board" :class="{ picking: !!pick }" :viewBox="`0 0 ${W} ${H}`" :data-board="seat" @pointerleave="hover = null">
    <rect class="rim" x="1" y="1" :width="W - 2" :height="H - 2" rx="16" /><rect class="plate" x="5.5" y="5.5" :width="W - 11" :height="H - 11" rx="12" />
    <g
      v-for="row in rows" :key="row.r" class="row" :class="{ can: row.can, no: pick && !row.can, hot: hover === row.r }" :data-tip="row.tip" :data-tip-tap="pick && !row.can ? '' : undefined"
      :role="row.can ? 'button' : undefined" :tabindex="row.can ? 0 : undefined" :aria-label="row.can ? `放进第 ${row.r + 1} 行${row.drop ? `，掉 ${row.drop} 块` : ''}` : undefined"
      @click="choose(row.r)" @keydown.enter="choose(row.r)" @pointerenter="enter($event, row.r)"
    >
      <rect class="hit" x="5" :y="8 + row.r * pitch" :width="W - 10" :height="pitch" rx="9" />
      <g v-for="s in row.slots" :key="s.k">
        <rect class="slot" :data-cell="`l${row.r}-${s.k}`" :x="lineX(s.k)" :y="y(row.r)" :width="CELL" :height="CELL" rx="6" />
        <use v-if="s.color >= 0" :href="`#az-${s.color}`" :x="lineX(s.k)" :y="y(row.r)" :width="CELL" :height="CELL" />
        <use v-else-if="s.ghost" class="maybe" :href="`#az-${pick!.color}`" :x="lineX(s.k)" :y="y(row.r)" :width="CELL" :height="CELL" />
      </g>
      <g v-if="row.can" class="tag" :class="{ bad: row.drop }"><rect x="233" :y="y(row.r) + 7" width="28" height="26" rx="8" /><text x="247" :y="y(row.r) + 26">{{ row.drop ? `-${row.drop}` : row.hit ? '+' + reward : '✓' }}</text></g>
      <path v-else class="arrow" :d="`M241 ${y(row.r) + 12}l9 8-9 8`" />
      <g v-for="c in row.cells" :key="c.c">
        <rect class="slot" :class="{ aim: c.aim }" :data-cell="`w${row.r}-${c.c}`" :x="wallX(c.c)" :y="y(row.r)" :width="CELL" :height="CELL" rx="6" />
        <use :key="c.on ? 'on' : 'off'" :class="c.on ? 'laid' : 'print'" :href="`#az-${c.color}`" :x="wallX(c.c)" :y="y(row.r)" :width="CELL" :height="CELL" :style="{ transformOrigin: `${wallX(c.c) + 20}px ${y(row.r) + 20}px` }" />
        <path v-if="c.on" class="sheen" :d="`M${wallX(c.c) + 4} ${y(row.r) + 30}l26-26h7l-33 33Z`" />
        <rect v-if="band === c.c" :x="wallX(c.c)" :y="y(row.r)" :width="CELL" :height="CELL" rx="6" fill="none" stroke="var(--accent)" :stroke-width="row.hit ? 5 : 2" />
        <rect v-if="lit?.includes(row.r * 5 + c.c)" class="lit" :x="wallX(c.c) - 1" :y="y(row.r) - 1" :width="CELL + 2" :height="CELL + 2" rx="7" />
      </g>
    </g>

    <g class="row floor" :class="{ can: !!pick, hot: hover === -1 }" :role="pick ? 'button' : undefined" :tabindex="pick ? 0 : undefined" :aria-label="pick ? `${COLOR_NAMES[pick.color]}全部放进地板线` : undefined" @click="choose(-1)" @keydown.enter="choose(-1)" @pointerenter="enter($event, -1)">
      <rect class="hit" x="5" :y="floorTop" :width="W - 10" :height="floorH" rx="9" />
      <text class="name" x="18" :y="floorTop + floorH / 2 + 6">地板线</text>
      <g v-for="(cost, i) in FLOOR" :key="i">
        <rect class="slot" :data-cell="`f${i}`" :x="floorX(i)" :y="floorTop + (floorH - 36) / 2" width="36" height="36" rx="6" />
        <use v-if="board.floor[i] !== undefined" :href="`#az-${board.floor[i]}`" :x="floorX(i)" :y="floorTop + (floorH - 36) / 2" width="36" height="36" />
        <use v-else-if="pick && i < board.floor.length + floorGhosts" class="maybe" :href="`#az-${ghostAt(i)}`" :x="floorX(i)" :y="floorTop + (floorH - 36) / 2" width="36" height="36" />
        <text v-else class="cost" :x="floorX(i) + 18" :y="floorTop + floorH / 2 + 6">{{ cost }}</text>
      </g>
    </g>

    <!-- 釉光只扫墙面那五乘五，用 svg 自己的边界裁切，不占用页面里的 id -->
    <svg v-if="shine" class="glaze" :x="wallX(0) - 3" :y="8" :width="4 * STEP + CELL + 6" :height="5 * pitch" aria-hidden="true"><g class="gleam"><path d="M-150 300 40-20h70L-80 300Z" /><path d="M-58 300 132-20h16L-42 300Z" opacity=".7" /></g></svg>

    <text v-for="p in pops" :key="p.id" class="pop" :class="{ bad: p.bad }" :x="popAt(p).x" :y="popAt(p).y">{{ p.text }}</text>
  </svg>
</template>

<style scoped>
.board { width: 100%; height: 100%; overflow: visible; user-select: none; -webkit-user-select: none; }
/* 陶土板：外圈是烧出来的厚边，里面一层浅一号的陶面 */
.rim { fill: var(--az-rim); stroke: var(--ink); stroke-width: 2; }
.plate { fill: var(--az-plate); stroke: var(--az-edge); stroke-width: 1.5; }
.hit { fill: transparent; stroke: transparent; stroke-width: 2; transition: fill .15s, stroke .15s; }
.slot { fill: var(--az-slot); stroke: var(--az-line); stroke-width: 1; }
.aim { stroke: var(--accent); stroke-width: 3; }
.print { opacity: var(--az-print); }
.laid { animation: lay .34s var(--ease-spring) both; }
@keyframes lay { from { transform: scale(1.5); opacity: 0; } }
/* 釉光跟着落砖的同一段时间走，落定时正好褪掉 */
.sheen { fill: var(--ivory); opacity: 0; pointer-events: none; animation: sheen .34s ease-in-out; }
@keyframes sheen { 55% { opacity: .55; } }
.glaze { overflow: hidden; pointer-events: none; }
.gleam { fill: var(--ivory); fill-opacity: .72; animation: gleam .85s cubic-bezier(.4, .1, .5, 1) both; }
@keyframes gleam { from { transform: translateX(-20px); } to { transform: translateX(400px); } }
.arrow { fill: none; stroke: var(--az-ink); stroke-opacity: .45; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.can { cursor: pointer; outline: none; }
.can .hit { fill: color-mix(in srgb, var(--accent) 13%, transparent); stroke: color-mix(in srgb, var(--accent) 60%, transparent); }
.can.hot .hit, .can:focus-visible .hit { fill: color-mix(in srgb, var(--accent) 26%, transparent); stroke: var(--accent); }
.no { opacity: .38; }
.maybe { opacity: .5; animation: breathe 1.1s ease-in-out infinite alternate; }
.hot .maybe { opacity: .85; animation: none; }
@keyframes breathe { to { opacity: .72; } }
.tag rect { fill: #2d7353; stroke: var(--ink); stroke-width: 1.5; }
.tag.bad rect { fill: #b92f2a; }
.tag text { fill: var(--ivory); font-size: 17px; font-weight: 750; text-anchor: middle; }
.floor .hit { fill: var(--az-floor); }
.name { fill: var(--az-ink); font-size: 18px; font-weight: 600; }
.cost { fill: var(--az-ink); font-size: 18px; font-weight: 600; opacity: .75; text-anchor: middle; }
.lit { fill: none; stroke: #f0b53c; stroke-width: 4; animation: flash .5s var(--ease-out) both; }
@keyframes flash { from { stroke-width: 12; opacity: 0; } }
.pop { fill: #2d7353; stroke: var(--ivory); stroke-width: 6; paint-order: stroke; font-size: 38px; font-weight: 800; text-anchor: middle; dominant-baseline: middle; pointer-events: none; animation: rise 1.05s var(--ease-out) both; }
.pop.bad { fill: #b92f2a; }
@keyframes rise { 0% { transform: translateY(12px); opacity: 0; } 25% { transform: translateY(-8px); opacity: 1; } 75% { opacity: 1; } 100% { transform: translateY(-38px); opacity: 0; } }
</style>
