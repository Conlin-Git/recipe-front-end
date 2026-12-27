<script lang="ts">
import type { FeatKind } from './data'
import type { Man, Placed } from './rules'

/** 正在发光的一处：闭合的城或路，或终局清点到的草地 */
export interface Glow { key: string; kind: FeatKind; nodes: ReadonlyArray<readonly [tile: number, feat: number]>; color: string; /** 分数贴在哪个米宝头上，或哪一块上 */ text: string; at: readonly [tile: number, feat: number] }
export interface Ghost { x: number; y: number; /** 累加的转数，不取余，转起来才不会倒着走 */ turn: number; pinned: boolean; good: boolean }
export interface Dot { feat: number; kind: FeatKind; open: boolean; note: string; tip: string }
</script>

<script setup lang="ts">
/** 棋盘内容：一张 SVG 画所有地形块，米宝和选位圆点用 HTML 叠在上面。坐标 1 格 = 100 */
import { computed, ref } from 'vue'
import { ART, SEAT_COLORS, spotOf, turnPoint } from './art'
import { CELL, type World } from './camera'
import { KIND_NAMES, TYPES } from './data'
import Villager from './Villager.vue'

const props = defineProps<{
  recalls?: Man[]
  tiles: Placed[]; men: Man[]; world: World; scale: number
  cells: Array<{ x: number; y: number }>; hand: number | null; ghost: Ghost | null; ghostNote: { text: string; color: string } | null
  /** 刚落下的块；-1 没有 */
  fresh: number; newest: number; freshMan: string
  glows: Glow[]; meadows: Glow[]; dots: Dot[]
  /** 赢家的旗：升在哪几座城上、什么颜色 */
  flags?: { color: string; at: ReadonlyArray<readonly [tile: number, feat: number]> } | null
}>()
const emit = defineEmits<{ press: [x: number, y: number]; hover: [cell: { x: number; y: number } | null]; claim: [feat: number]; recall:[m:Man] }>()
const root = ref<HTMLElement | null>(null)
defineExpose({ root })

const upright = (t: number, r: number) => {
  const a = ART[t]!
  return { abbey: a.abbey ? turnPoint([50, 45], r) : null, shield: a.shield ? turnPoint(a.shield, r) : null }
}
const drawn = computed(() => props.tiles.map((p, i) => ({ ...p, i, ...upright(p.t, p.r) })))
const ghostArt = computed(() => (props.ghost && props.hand !== null ? upright(props.hand, props.ghost.turn % 4) : null))
/** 每块地上的草地染色 */
const tints = computed(() => {
  const out = new Map<number, Array<{ d: string; color: string; now: boolean }>>()
  const add = (g: Glow, now: boolean) => { if (g.kind === 'field') for (const [i, f] of g.nodes) { if (!out.has(i)) out.set(i, []); out.get(i)!.push({ d: ART[props.tiles[i]!.t]!.shapes[f]!, color: g.color, now }) } }
  props.meadows.forEach((g) => add(g, false))
  props.glows.forEach((g) => add(g, true))
  return out
})
const place = (tile: number, feat: number) => {
  const p = props.tiles[tile]!, [x, y] = spotOf(p.t, feat, p.r)
  return { left: `${(p.x - props.world.x0) * CELL + x}px`, top: `${(p.y - props.world.y0) * CELL + y}px` }
}
const isField = (m: Man) => TYPES[props.tiles[m.tile]!.t]!.feats[m.feat]!.kind === 'field'
const people = computed(() => props.men.map((m) => ({ ...m, key: `${m.tile}-${m.feat}`, flat: isField(m), style: place(m.tile, m.feat) })))
const signs = computed(() => [...props.meadows, ...props.glows].filter((g) => g.text).map((g) => ({ key: g.key, text: g.text, color: g.color, style: place(...(g.at as [number, number])) })))
const last = computed(() => props.tiles[props.newest])
const poles = computed(() => (props.flags?.at ?? []).map(([tile, feat], i, all) => ({ key: `${tile}-${feat}`, style: { ...place(tile, feat), '--c': props.flags!.color, animationDelay: `${i * Math.min(70, 480 / all.length)}ms` } })))

/** 离手指最近的可放格子：棋盘缩得很小时也点得中 */
function aim(e: MouseEvent) {
  const box = root.value!.getBoundingClientRect(), px = box.width / props.world.cols
  const fx = (e.clientX - box.left) / px + props.world.x0 - 0.5, fy = (e.clientY - box.top) / px + props.world.y0 - 0.5
  let best: { x: number; y: number } | null = null, near = Math.max(0.72, 24 / px)
  for (const c of props.cells) { const d = Math.hypot(c.x - fx, c.y - fy); if (d < near) { near = d; best = c } }
  return best
}
function onClick(e: MouseEvent) {
  if ((e.target as Element).closest('.dot')) return
  const c = aim(e)
  if (c) emit('press', c.x, c.y)
}
function onMove(e: PointerEvent) { if (e.pointerType === 'mouse' && props.cells.length) emit('hover', aim(e)) }
</script>

<template>
  <div ref="root" class="land" :style="{ width: `${world.cols * CELL}px`, height: `${world.rows * CELL}px`, '--inv': 1 / scale }" @click="onClick" @pointermove="onMove" @pointerleave="emit('hover', null)">
    <svg class="ground" :viewBox="`${world.x0 * CELL} ${world.y0 * CELL} ${world.cols * CELL} ${world.rows * CELL}`" aria-hidden="true">
      <g v-for="p in drawn" :key="p.i" :transform="`translate(${p.x * CELL} ${p.y * CELL})`" :data-tile="p.i">
        <g :class="{ landing: p.i === fresh }">
          <g :transform="`rotate(${p.r * 90} 50 50)`">
            <use :href="`#cc-g${p.t}`" width="100" height="100" />
            <path v-for="(d, k) in tints.get(p.i)" :key="k" class="tint" :class="{ now: d.now }" :d="d.d" :style="{ fill: d.color }" />
            <use :href="`#cc-t${p.t}`" width="100" height="100" />
          </g>
          <use v-if="p.abbey" href="#cc-abbey" :x="p.abbey[0] - 24" :y="p.abbey[1] - 29" width="48" height="52" />
          <use v-if="p.shield" href="#cc-shield" :x="p.shield[0] - 12" :y="p.shield[1] - 13.5" width="24" height="27" />
          <path d="M2.200 97.800V2.200H97.800" fill="none" stroke="#fffdf7" stroke-opacity=".5" stroke-width="1.200" /><rect x=".6" y=".6" width="98.800" height="98.800" fill="none" stroke="#211b16" stroke-opacity=".82" stroke-width="1.400" />
        </g>
      </g>
      <rect v-if="last" class="newest" :x="last.x * CELL + 1.500" :y="last.y * CELL + 1.500" width="97" height="97" rx="4" :style="{ stroke: last.seat === null ? 'transparent' : SEAT_COLORS[last.seat % SEAT_COLORS.length] }" />

      <template v-for="g in glows" :key="g.key">
        <g v-if="g.kind !== 'field'" class="glow" :class="g.kind">
          <g v-for="[i, f] in g.nodes" :key="`${i}-${f}`" :transform="`translate(${tiles[i]!.x * CELL} ${tiles[i]!.y * CELL}) rotate(${tiles[i]!.r * 90} 50 50)`">
            <template v-if="g.kind === 'road'"><path :d="ART[tiles[i]!.t]!.shapes[f]" class="lane" :style="{ stroke: g.color }" /><path :d="ART[tiles[i]!.t]!.shapes[f]" class="core" /></template>
            <template v-else-if="g.kind === 'city'"><path :d="ART[tiles[i]!.t]!.shapes[f]" class="town" /><path v-for="(d, k) in ART[tiles[i]!.t]!.walls" :key="k" :d="d" class="lane wall" :style="{ stroke: g.color }" /></template>
            <rect v-else x="-97" y="-97" width="294" height="294" rx="10" class="yard" :style="{ stroke: g.color }" />
          </g>
        </g>
      </template>

      <g v-for="c in cells" :key="`${c.x},${c.y}`" class="cell" :class="{ taken: ghost?.x === c.x && ghost.y === c.y }" :data-cell="`${c.x},${c.y}`" data-tap :transform="`translate(${c.x * CELL} ${c.y * CELL})`"><rect x="5" y="5" width="90" height="90" rx="9" /><path d="M50 38V62M38 50H62" /></g>

      <g v-if="ghost && hand !== null && ghostArt" class="shade" :class="{ pinned: ghost.pinned, good: ghost.good }" data-tap :transform="`translate(${ghost.x * CELL} ${ghost.y * CELL})`">
        <g class="face" :style="{ transform: `rotate(${ghost.turn * 90}deg)` }"><use :href="`#cc-g${hand}`" width="100" height="100" /><use :href="`#cc-t${hand}`" width="100" height="100" /></g>
        <use v-if="ghostArt.abbey" href="#cc-abbey" :x="ghostArt.abbey[0] - 24" :y="ghostArt.abbey[1] - 29" width="48" height="52" />
        <use v-if="ghostArt.shield" href="#cc-shield" :x="ghostArt.shield[0] - 12" :y="ghostArt.shield[1] - 13.5" width="24" height="27" />
        <rect class="frame" x="0" y="0" width="100" height="100" rx="5" />
      </g>
    </svg>

    <span v-for="m in people" :key="m.key" class="man" :class="{ hop: m.key === freshMan }" :style="m.style" :data-man="m.key"><Villager :seat="m.seat" :flat="m.flat" /></span>
    <span v-for="p in poles" :key="`flag-${p.key}`" class="pole" :style="p.style" aria-hidden="true"><svg viewBox="0 0 40 60"><path d="M9 58V4" stroke="#211b16" stroke-width="5" stroke-linecap="round" /><path d="M9 58V4" stroke="#e2b574" stroke-width="2" stroke-linecap="round" /><g class="cloth"><path d="M10.500 7q8-5 15 0t13 0v19q-6 5-13 0t-15 0Z" stroke="#211b16" stroke-width="2.400" stroke-linejoin="round" /><path d="M14 11q6-3 10 0" fill="none" stroke="#fffdf7" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" /></g><circle cx="9" cy="4" r="3" fill="#f6d365" stroke="#211b16" stroke-width="1.600" /></svg></span>
    <b v-for="s in signs" :key="s.key" class="sign num" :style="{ ...s.style, '--c': s.color }">{{ s.text }}</b>
    <b v-if="ghost && ghostNote" class="sign num" :style="{ left: `${(ghost.x - world.x0 + .5) * CELL}px`, top: `${(ghost.y - world.y0) * CELL + 12}px`, '--c': ghostNote.color }">{{ ghostNote.text }}</b>
    <button v-for="m in recalls" :key="'r-'+m.tile+'-'+m.feat" class="dot" type="button" :style="place(m.tile,m.feat)" @click.stop="emit('recall',m)">返乡</button>
    <button v-for="d in dots" :key="d.feat" type="button" class="dot" :class="[d.kind, { off: !d.open }]" :style="place(newest, d.feat)" :data-feat="d.feat" :data-tip="`${KIND_NAMES[d.kind]}|${d.tip}`" :data-tip-tap="d.open ? undefined : ''" :aria-disabled="!d.open" @click.stop="d.open && emit('claim', d.feat)"><b>{{ KIND_NAMES[d.kind] }}</b><small>{{ d.note }}</small></button>
  </div>
</template>

<style scoped>
.land { position: relative; transform-origin: 0 0; }
.ground { display: block; width: 100%; height: 100%; overflow: visible; }
.tint { opacity: .5; }
/* 深色下地形整体压暗，保留水彩本色 */
[data-theme='dark'] .ground { filter: brightness(.84); }
/* 描边按屏幕像素算，凑近看时不会变成一圈粗框 */
.newest { fill: none; stroke-width: calc(3px * clamp(.55, var(--inv), 1.6)); opacity: .9; pointer-events: none; }

.cell { cursor: pointer; }
.cell rect { fill: var(--accent); fill-opacity: .16; stroke: var(--accent); stroke-width: 3; stroke-dasharray: 9 7; }
.cell path { stroke: var(--accent); stroke-width: 5; stroke-linecap: round; }
.cell:hover rect { fill-opacity: .34; }
.taken { opacity: 0; }

.shade { cursor: pointer; opacity: .62; }
.shade.pinned { opacity: 1; filter: drop-shadow(0 3px 0 #211b16) drop-shadow(0 6px 6px rgba(38, 28, 16, .4)); }
.face { transform-origin: 50px 50px; transition: transform .28s var(--ease-spring); }
.frame { fill: none; stroke: var(--accent); stroke-width: calc(4px * clamp(.6, var(--inv), 1.6)); }
.good .frame { stroke: #e6ae47; }

.lane { fill: none; stroke-width: 15; stroke-linejoin: round; opacity: .85; }
.core { fill: none; stroke: #fffdf7; stroke-width: 7; }
.wall { stroke-width: 7; opacity: 1; }
.town { fill: #f9e6a0; opacity: .55; }
.yard { fill: #f9e6a0; fill-opacity: .22; stroke-width: 7; }
.glow { pointer-events: none; }

.man { position: absolute; --man: 31px; translate: -50% -58%; filter: drop-shadow(0 0 1.200px #fffdf7) drop-shadow(0 0 1.200px #fffdf7) drop-shadow(0 2px 1.500px rgba(33, 27, 22, .5)); pointer-events: none; }
/* 旗杆脚插在城里，按屏幕像素保底大小，整张棋盘缩得很小时也看得见 */
.pole { position: absolute; z-index: 2; width: 26px; translate: -22% -92%; scale: clamp(1, var(--inv) * .95, 3.6); transform-origin: 22% 92%; pointer-events: none; }
.pole svg { display: block; width: 100%; overflow: visible; }
.cloth { fill: var(--c); }
.sign { position: absolute; z-index: 3; padding: 0 9px; border: 2px solid var(--ivory); border-radius: 99px; background: var(--ink); color: var(--ivory); font-size: 17px; line-height: 25px; white-space: nowrap; pointer-events: none; box-shadow: 0 0 0 2.500px var(--c), 0 4px 10px rgba(33, 27, 22, .45); transform: translate(-50%, -128%) scale(clamp(1, var(--inv) * .8, 2.6)); }

.dot { position: absolute; z-index: 4; display: grid; align-content: center; justify-items: center; min-width: 48px; height: 42px; padding: 0 6px; border: 2px solid var(--ivory); border-radius: 21px; background: #2d6699; color: var(--ivory); line-height: 1.2; box-shadow: 0 0 0 2px var(--ink), 0 4px 0 2px var(--ink); transform: translate(-50%, -50%) scale(var(--inv)); cursor: pointer; }
.dot b { font-size: 13px; font-weight: 700; color: inherit; }
.dot small { font-size: 11px; white-space: nowrap; }
.dot.city { background: #b3401f; } .dot.road { background: #80572f; } .dot.field { background: #2d7353; }
.dot.off { border-color: #d6cab4; background: #63584c; color: #f3ecde; cursor: help; box-shadow: none; }

@media (prefers-reduced-motion: no-preference) {
  .cell rect, .cell path { animation: breathe 1.7s ease-in-out infinite alternate; }
  .landing { transform-origin: 50px 50px; animation: land .42s var(--ease-out) backwards; }
  .glow { animation: flash .95s ease-in-out both; }
  .tint.now { animation: soak .7s var(--ease-out) backwards; }
  .pole { animation: plant .24s var(--ease-spring) both; }
  .cloth { transform-origin: 10px 30px; animation: hoist .5s cubic-bezier(.3, 1.2, .5, 1) both; animation-delay: inherit; }
  .hop { animation: hop .42s var(--ease-spring) backwards; }
  .sign { animation: sign .36s var(--ease-spring) backwards; }
  .dot { animation: sign .3s var(--ease-spring) backwards; }
  .dot:not(.off)::after { content: ''; position: absolute; inset: -4px; border: 2px solid var(--gold); border-radius: 25px; animation: ring 1.3s ease-out infinite; }
}
@keyframes breathe { from { opacity: .45; } to { opacity: 1; } }
@keyframes land { from { opacity: 0; transform: translateY(-34px) scale(1.24); } 70% { opacity: 1; transform: translateY(0) scale(.985); } }
@keyframes flash { 0% { opacity: 0; } 22%, 70% { opacity: 1; } 46% { opacity: .55; } 100% { opacity: .8; } }
@keyframes soak { from { opacity: 0; } 50% { opacity: .85; } }
@keyframes hop { from { opacity: 0; transform: translateY(-26px) scale(1.5); } }
@keyframes plant { from { opacity: 0; transform: scaleY(0); } }
@keyframes hoist { from { opacity: 0; transform: translateY(26px) scaleX(.2); } 45% { opacity: 1; transform: translateY(4px) scaleX(.35); } }
@keyframes sign { from { opacity: 0; scale: .4; } }
@keyframes ring { from { opacity: .95; } to { opacity: 0; transform: scale(1.18, 1.26); } }
</style>
