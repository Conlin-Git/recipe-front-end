<script setup lang="ts">
/** 岛屿画面：地形、数字、港口、道路、房子、强盗，以及可建位置的高亮。点击就近吸附到最近的可选目标。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { assetUrl } from '../../utils/gameAssets'
import { ANY_PORT, GRID, LAND_NAME, RES_NAME, pips } from './data'
import type { CatanState } from './engine'
import { centers, H, hexPoints, mids, S, verts, W } from './layout'
import { DESERT, LAND_COLOR, SEAT_COLOR } from './palette'
import ResIcon from './ResIcon.vue'

export type Pick = 'road' | 'town' | 'city' | 'robber' | null
const props = defineProps<{ state: CatanState; mode: Pick; spots: number[]; armed: number | null; color: string; pulse: Set<number> }>()
const emit = defineEmits<{ choose: [at: number, touch: boolean] }>()

const shape = centers.map((c) => hexPoints(c, S, 1.5))
const coast = centers.map((c) => hexPoints(c, S + 9))
/** 路的两端各留出一点，露出顶点 */
const lines = GRID.edges.map((e) => { const a = verts[e.a]!, b = verts[e.b]!; const k = 0.17; return { x1: a.x + (b.x - a.x) * k, y1: a.y + (b.y - a.y) * k, x2: b.x - (b.x - a.x) * k, y2: b.y - (b.y - a.y) * k } })
const ports = computed(() => props.state.ports.map((p) => {
  const e = GRID.edges[p.edge]!, m = mids[p.edge]!, c = centers[e.hexes[0]!]!
  const d = Math.hypot(m.x - c.x, m.y - c.y)
  const o = { x: m.x + ((m.x - c.x) / d) * 33, y: m.y + ((m.y - c.y) / d) * 33 }
  return { ...o, kind: p.kind, a: verts[e.a]!, b: verts[e.b]! }
}))
const places = computed(() => (props.mode === 'robber' ? centers : props.mode === 'road' ? mids : verts))
/** 每种地形的装饰，画在格子上半部 */
const DECOR = [
  'M-34-14Q-22-36-8-16Q4-38 20-18Q30-28 36-12L34-6H-34Z',
  'M-28-6-19-28-10-6ZM-9-10 1-36 11-10ZM11-6 20-28 29-6Z',
  'M-32-10Q-28-20-24-10M-10-20Q-6-31-2-20M12-10Q16-21 20-10M26-20Q30-28 33-20M-24-26Q-20-34-16-26',
  'M-30-6V-24M-20-6V-30M-10-8V-34M0-10V-36M10-8V-34M20-6V-30M30-6V-24',
  'M-36-6-20-32-10-18 2-40 16-18 24-28 37-6Z',
] as const
/** 可替换的地形图，按 LAND_NAME 的顺序；-1 是沙漠 */
const TERRAIN = ['brick', 'wood', 'sheep', 'wheat', 'ore'] as const
const terrain = (land: number) => `catan/terrains/${land === -1 ? 'desert' : TERRAIN[land]}`
const robber = computed(() => centers[props.state.robber]!)

/** click 在 WebKit 上是 MouseEvent，没有 pointerType，用按下时记录的类型 */
let pointer = ''
function click(e: MouseEvent) {
  if (!props.mode || !props.spots.length) return
  const r = (e.currentTarget as SVGElement).getBoundingClientRect()
  const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H
  let near = -1, min = props.mode === 'robber' ? S : 46
  for (const i of props.spots) { const p = places.value[i]!, d = Math.hypot(p.x - x, p.y - y); if (d < min) { min = d; near = i } }
  if (near !== -1) emit('choose', near, pointer === 'touch')
}
</script>

<template>
  <div class="island" :style="{ width: `${W}px`, height: `${H}px` }">
    <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="岛屿" :class="{ live: !!mode }" :data-tap="mode ? '' : undefined" @pointerdown="pointer = $event.pointerType" @click="click">
      <polygon v-for="(p, i) in coast" :key="`c${i}`" :points="p" fill="#ecd9a8" stroke="#ecd9a8" stroke-width="8" stroke-linejoin="round" />
      <g v-for="(p, i) in ports" :key="`p${i}`" class="port">
        <path :d="`M${p.a.x} ${p.a.y}L${p.x} ${p.y}L${p.b.x} ${p.b.y}`" fill="none" stroke="#6d4a28" stroke-width="6" stroke-linecap="round" stroke-dasharray="7 4" />
        <circle :cx="p.x" :cy="p.y" r="23" fill="#fdf8ea" stroke="#6d4a28" stroke-width="3" />
        <g v-if="p.kind !== ANY_PORT" :transform="`translate(${p.x - 12} ${p.y - 19})`"><ResIcon :res="p.kind" width="24" height="24" style="width: 24px; height: 24px" /></g>
        <text :x="p.x" :y="p.kind === ANY_PORT ? p.y + 6 : p.y + 17" :class="{ big: p.kind === ANY_PORT }">{{ p.kind === ANY_PORT ? '3:1' : '2:1' }}</text>
        <title>{{ p.kind === ANY_PORT ? '任意资源 3 换 1' : `${RES_NAME[p.kind]} 2 换 1` }}</title>
      </g>
      <g v-for="(p, i) in shape" :key="`h${i}`" class="hexa" :class="{ pulse: pulse.has(i), dim: state.robber === i }">
        <title>{{ state.lands[i] === -1 ? '沙漠，不产出' : `${LAND_NAME[state.lands[i]!]}，${state.numbers[i]} 点产${RES_NAME[state.lands[i]!]}` }}</title>
        <polygon :points="p" :fill="state.lands[i] === -1 ? DESERT : LAND_COLOR[state.lands[i]!]" stroke="#0002" stroke-width="1.5" />
        <template v-if="assetUrl(terrain(state.lands[i]!))"><clipPath :id="`catan-hex-${i}`"><polygon :points="p" /></clipPath><AssetImage svg :src="terrain(state.lands[i]!)" :x="centers[i]!.x - S" :y="centers[i]!.y - S" :width="S * 2" :height="S * 2" :clip-path="`url(#catan-hex-${i})`" /></template>
        <g v-else :transform="`translate(${centers[i]!.x} ${centers[i]!.y - 6})`" class="decor">
          <path v-if="state.lands[i] === -1" d="M-34-8Q-20-26-4-12T34-12M-26 12Q-8-2 8 10T32 8" fill="none" stroke="#b99a5e" stroke-width="3" stroke-linecap="round" />
          <path v-else :d="DECOR[state.lands[i]!]" :class="`l${state.lands[i]}`" />
        </g>
        <g v-if="state.numbers[i]" class="token">
          <circle :cx="centers[i]!.x" :cy="centers[i]!.y + 15" r="20" fill="#fffaf0" stroke="#0003" />
          <text :x="centers[i]!.x" :y="centers[i]!.y + 19" :class="{ hot: pips(state.numbers[i]!) === 5 }">{{ state.numbers[i] }}</text>
          <circle v-for="k in pips(state.numbers[i]!)" :key="k" :cx="centers[i]!.x + (k - (pips(state.numbers[i]!) + 1) / 2) * 5" :cy="centers[i]!.y + 27" r="1.800" :fill="pips(state.numbers[i]!) === 5 ? '#c62828' : '#3b352c'" />
        </g>
        <polygon v-if="pulse.has(i)" :points="p" class="shine" />
      </g>
      <g v-for="(o, e) in state.roads" :key="`r${e}`"><g v-if="o !== -1" class="road" :style="{ transformOrigin: `${mids[e]!.x}px ${mids[e]!.y}px` }"><line v-bind="lines[e]" stroke="#2a2018" stroke-width="14" /><line v-bind="lines[e]" :stroke="SEAT_COLOR[o]" stroke-width="9.500" /></g></g>
      <template v-if="mode === 'road'"><line v-for="e in spots" :key="`s${e}`" v-bind="lines[e]" class="spot-road" :class="{ armed: armed === e }" :style="{ '--c': color }" /></template>
      <g v-for="(o, v) in state.owner" :key="`v${v}`">
        <g v-if="o !== -1" :key="state.level[v]" class="house" :style="{ transformOrigin: `${verts[v]!.x}px ${verts[v]!.y}px` }">
          <path :transform="`translate(${verts[v]!.x} ${verts[v]!.y})`" :d="state.level[v] === 1 ? 'M-13 12V-3L0-15 13-3V12Z' : 'M-20 14V-6L-10-16 0-6V-4H8V-12L14-20 20-12V14Z'" :fill="SEAT_COLOR[o]" stroke="#2a2018" stroke-width="3" stroke-linejoin="round" />
          <path :transform="`translate(${verts[v]!.x} ${verts[v]!.y})`" :d="state.level[v] === 1 ? 'M-3.500 12V4H3.500V12' : 'M-13 14V5H-7V14M4 4H9M4 9H9M14-8V-4'" fill="none" stroke="#2a2018" stroke-width="2.200" />
        </g>
      </g>
      <template v-if="mode === 'town' || mode === 'city'"><circle v-for="v in spots" :key="`t${v}`" :cx="verts[v]!.x" :cy="verts[v]!.y" :r="mode === 'city' ? 27 : 17" class="spot-v" :class="{ armed: armed === v }" :style="{ '--c': color }" /></template>
      <template v-if="mode === 'robber'"><polygon v-for="h in spots" :key="`b${h}`" :points="shape[h]" class="spot-h" :class="{ armed: armed === h }" /></template>
      <g class="robber" :style="{ transform: `translate(${robber.x + 30}px, ${robber.y - 6}px)` }">
        <ellipse cy="19" rx="14" ry="4" fill="#0005" /><path d="M-12 18C-12 2-9-2-6-5A8.500 8.500 0 1 1 6-5C9-2 12 2 12 18Z" fill="#26272c" stroke="#f4efe2" stroke-width="2" /><path d="M-6-11H6" stroke="#ffcf4a" stroke-width="3" stroke-linecap="round" />
      </g>
    </svg>
    <!-- 只用来给资源飞行动画提供起点 -->
    <div class="sparks" aria-hidden="true"><span v-for="(c, i) in centers" :key="i" :data-hex="i" :style="{ left: `${c.x - 22}px`, top: `${c.y - 22}px` }"><ResIcon v-if="state.lands[i] !== -1" :res="state.lands[i]!" /></span></div>
  </div>
</template>

<style scoped>
.island { position: relative; }
.island > svg { width: 100%; height: 100%; overflow: visible; }
.live { cursor: pointer; }
text { font-size: 19px; font-weight: 800; text-anchor: middle; fill: #3b352c; pointer-events: none; font-variant-numeric: tabular-nums; }
.port text { font-size: 12.5px; }
.port .big { font-size: 16px; }
.hot { fill: #c62828; }
.decor path { stroke-linejoin: round; stroke-linecap: round; }
.l0 { fill: #a34e29; stroke: #7e3719; stroke-width: 2; }
.l1 { fill: #245a37; stroke: #17402a; stroke-width: 2; }
.l2 { fill: none; stroke: #5f8a2b; stroke-width: 3.500; }
.l3 { fill: none; stroke: #a8770f; stroke-width: 5; stroke-dasharray: 5 3; }
.l4 { fill: #636f80; stroke: #475160; stroke-width: 2; }
.dim .token { opacity: .45; }
.pulse .token { animation: token .34s var(--ease-spring) 2 alternate; transform-box: fill-box; transform-origin: center; }
@keyframes token { to { transform: scale(1.3); } }
.shine { fill: #fff6c2; stroke: #ffc933; stroke-width: 6; stroke-linejoin: round; pointer-events: none; animation: shine 1.5s ease-out both; }
@keyframes shine { 0% { fill-opacity: .75; stroke-opacity: 1; } 40% { fill-opacity: .15; } 60% { fill-opacity: .5; } 100% { fill-opacity: 0; stroke-opacity: 0; } }
.road, .house { animation: drop .34s var(--ease-spring) both; }
@keyframes drop { from { transform: translateY(-26px) scale(1.4); opacity: 0; } }
line { stroke-linecap: round; }
.spot-road { stroke: #fff; stroke-width: 11; stroke-opacity: .82; stroke-dasharray: 1 13; animation: hint 1s ease-in-out infinite alternate; }
.spot-v { fill: #fff; fill-opacity: .72; stroke: var(--c); stroke-width: 5; animation: hint 1s ease-in-out infinite alternate; }
.spot-h { fill: #fff; fill-opacity: .14; stroke: #fff; stroke-width: 4; stroke-dasharray: 9 7; }
.spot-road.armed { stroke: var(--c); stroke-width: 14; stroke-dasharray: none; stroke-opacity: 1; animation: none; }
.spot-v.armed { fill: var(--c); fill-opacity: 1; stroke: #fff; animation: none; }
.spot-h.armed { fill: #26272c; fill-opacity: .4; stroke-dasharray: none; }
@keyframes hint { from { opacity: .55; } to { opacity: 1; } }
.robber { transition: transform .34s var(--ease-spring); pointer-events: none; }
.sparks { position: absolute; inset: 0; opacity: 0; pointer-events: none; }
.sparks span { position: absolute; width: 44px; height: 44px; }
</style>
