<script setup lang="ts">
/** 9×9 的被子：衬布、滚边、缝好的布、预放中的布，以及 7×7 闪光。interactive 时把光标位置换算成格子报给外面。 */
import { computed, ref } from 'vue'
import { sizeOf, orient, type Cell } from '../shared/polyomino'
import { artOf, poseTransform } from './art'
import ClothShape from './ClothShape.vue'
import { SIZE, SQUARE } from './data'
import { outline, U } from './outline'
import { cellsOf, type Sewn } from './rules'

const props = defineProps<{
  sewn: Sewn[]
  label: string
  /** 正在预放的布；ok 决定绿框还是红框，clash 是重叠的格子 */
  ghost?: (Sewn & { ok: boolean; clash: Cell[] }) | null
  /** 要提示可以点的空格（放皮补丁时） */
  open?: Cell[]
  /** 刚填满的 7×7 左上角 */
  flash?: Cell | null
  /** 有布正要飞过来：在落点放一个看不见的框 */
  landing?: Sewn | null
  /** 最后缝上的几块要弹一下 */
  fresh?: number
  interactive?: boolean
}>()
const emit = defineEmits<{ aim: [cell: Cell, kind: 'hover' | 'press' | 'drag', touch: boolean]; leave: [] }>()
const svg = ref<SVGSVGElement | null>(null)
const EDGE = 7, FULL = SIZE * U
const grid = Array.from({ length: SIZE - 1 }, (_, i) => `M${(i + 1) * U} 0V${FULL}M0 ${(i + 1) * U}H${FULL}`).join('')
const frame = (p: Sewn) => { const { h, w } = sizeOf(orient(cellsOf(p.id), p)); return { x: p.col * U, y: p.row * U, width: w * U, height: h * U } }
const ring = computed(() => (props.flash ? outline(Array.from({ length: SQUARE * SQUARE }, (_, i): Cell => [props.flash![0] + Math.floor(i / SQUARE), props.flash![1] + (i % SQUARE)]), 0, 4) : ''))
let dragging = false
function locate(e: PointerEvent): Cell | null {
  const box = svg.value!.getBoundingClientRect(), scale = (FULL + EDGE * 2) / box.width
  const col = Math.floor(((e.clientX - box.left) * scale - EDGE) / U), row = Math.floor(((e.clientY - box.top) * scale - EDGE) / U)
  // 手指滑到边上时贴着边走，离得太远才不算
  if (row < -1 || col < -1 || row > SIZE || col > SIZE) return null
  const clamp = (v: number) => Math.min(SIZE - 1, Math.max(0, v))
  return [clamp(row), clamp(col)]
}
function down(e: PointerEvent) {
  if (!props.interactive || e.button) return
  const cell = locate(e)
  if (!cell) return
  dragging = true
  svg.value!.setPointerCapture?.(e.pointerId)
  emit('aim', cell, 'press', e.pointerType !== 'mouse')
}
function move(e: PointerEvent) {
  if (!props.interactive || (!dragging && e.pointerType !== 'mouse')) return
  const cell = locate(e)
  if (cell) emit('aim', cell, dragging ? 'drag' : 'hover', e.pointerType !== 'mouse')
}
</script>

<template>
  <svg ref="svg" class="quilt" :class="{ interactive }" :viewBox="`${-EDGE} ${-EDGE} ${FULL + EDGE * 2} ${FULL + EDGE * 2}`" role="img" :aria-label="label" @pointerdown="down" @pointermove="move" @pointerup="dragging = false" @pointercancel="dragging = false" @pointerleave="emit('leave')">
    <rect :x="-EDGE" :y="-EDGE" :width="FULL + EDGE * 2" :height="FULL + EDGE * 2" rx="7" fill="#c46a4c" /><rect :x=".6 - EDGE" :y=".6 - EDGE" :width="FULL + EDGE * 2 - 1.2" :height="FULL + EDGE * 2 - 1.2" rx="6.4" fill="none" stroke="#211b16" stroke-width="1.2" />
    <rect :x="3 - EDGE" :y="3 - EDGE" :width="FULL + EDGE * 2 - 6" :height="FULL + EDGE * 2 - 6" rx="5" fill="none" stroke="#fffdf7" stroke-width="1.1" stroke-dasharray="3.2 2.4" />
    <rect :width="FULL" :height="FULL" rx="1.5" fill="#f3e7cd" stroke="#211b16" stroke-opacity=".7" stroke-width="1" />
    <path :d="grid" stroke="#cbb488" stroke-width=".9" stroke-dasharray="2 2" />
    <g v-for="(p, i) in sewn" :key="i" :transform="poseTransform(p.id, p, p.row, p.col)"><g :class="{ fresh: i >= sewn.length - (fresh ?? 0) }"><ClothShape :id="p.id" /></g></g>
    <g v-if="open?.length" class="open"><rect v-for="[r, c] in open" :key="r * SIZE + c" :x="c * U + 4" :y="r * U + 4" width="12" height="12" rx="3" /></g>
    <g v-if="ghost" class="ghost" :class="ghost.ok ? 'fits' : 'clashes'">
      <g :transform="poseTransform(ghost.id, ghost, ghost.row, ghost.col)"><g class="lifted"><ClothShape :id="ghost.id" /></g><path :d="artOf(ghost.id).body" class="veil" /></g>
      <rect v-for="[r, c] in ghost.clash" :key="r * SIZE + c" :x="c * U + 2" :y="r * U + 2" width="16" height="16" rx="3" class="clash" />
    </g>
    <path v-if="flash" :d="ring" class="flash" />
    <rect v-if="landing" v-bind="frame(landing)" fill="none" data-landing />
  </svg>
</template>

<style scoped>
[data-theme='dark'] .quilt { filter: brightness(.88); }
.quilt { display: block; width: 100%; height: 100%; user-select: none; -webkit-user-select: none; }
.interactive { cursor: pointer; touch-action: none; }
.open rect { fill: #2d73533d; stroke: #2d7353; stroke-width: 1.2; }
.veil { stroke-width: 2.6; }
.fits .veil { fill: #52b38626; stroke: #2d7353; }
.clashes .veil { fill: #d94a2b4d; stroke: #b92f2a; }
.lifted { opacity: .92; }
.clash { fill: #b92f2a99; }
.flash { fill: #fbe9ae; fill-opacity: .55; stroke: #e6ae47; stroke-width: 3; }
.fresh, .flash { transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: no-preference) {
  .fresh { animation: settle .42s var(--ease-spring) backwards; }
  .flash { animation: shine 1.3s ease-in-out both; }
  .open rect { animation: beckon 1s ease-in-out infinite alternate; }
}
@keyframes settle { from { transform: scale(1.14); } 55% { transform: scale(.97); } }
@keyframes shine { 0% { opacity: 0; } 18%, 52% { opacity: 1; } 35%, 70% { opacity: .35; } 100% { opacity: 0; } }
@keyframes beckon { to { fill-opacity: .1; } }
</style>
