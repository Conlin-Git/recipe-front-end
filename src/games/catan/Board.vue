<script setup lang="ts">
/** 岛屿画面：地形、数字、港口、道路、房子、强盗，以及可建位置的高亮。点击就近吸附到最近的可选目标。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { assetUrl } from '../../utils/gameAssets'
import { ANY_PORT, GRID, LAND_NAME, RES_NAME, pips } from './data'
import { visitingPort, type CatanState } from './engine'
import { centers, H, hexPoints, mids, S, verts, W } from './layout'
import { DESERT, LAND_COLOR, SEAT_COLOR, SEAT_DARK } from './palette'
import ResIcon from './ResIcon.vue'
import Terrain from './Terrain.vue'

export type Pick = 'road' | 'town' | 'city' | 'robber' | null
const props = defineProps<{ state: CatanState; mode: Pick; spots: number[]; armed: number | null; color: string; pulse: Set<number>; /** 正等着别人走，见 useAlive */ idle?: boolean }>()
const emit = defineEmits<{ choose: [at: number, touch: boolean] }>()

const shape = centers.map((c) => hexPoints(c, S, 1.5))
/** 整座岛的沙滩连成一条路径，墨线只描外轮廓，块与块之间不会露线 */
const coast = centers.map((c) => `M${hexPoints(c, S + 9)}Z`).join('')
/** 板块自己的一点厚度：上沿受光，下沿压暗 */
const rims = centers.map((c) => {
  const r = S - 5, w = r * 0.866
  return { lit: `M${c.x - w} ${c.y + r / 2}V${c.y - r / 2}L${c.x} ${c.y - r}`, shade: `M${c.x - w} ${c.y + r / 2}L${c.x} ${c.y + r}L${c.x + w} ${c.y + r / 2}` }
})
/** 路的两端各留出一点，露出顶点 */
const lines = GRID.edges.map((e) => { const a = verts[e.a]!, b = verts[e.b]!; const k = 0.17; return { x1: a.x + (b.x - a.x) * k, y1: a.y + (b.y - a.y) * k, x2: b.x - (b.x - a.x) * k, y2: b.y - (b.y - a.y) * k } })
const ports = computed(() => props.state.ports.map((p) => {
  const e = GRID.edges[p.edge]!, m = mids[p.edge]!, c = centers[e.hexes[0]!]!
  const d = Math.hypot(m.x - c.x, m.y - c.y)
  const o = { x: m.x + ((m.x - c.x) / d) * 33, y: m.y + ((m.y - c.y) / d) * 33 }
  return { ...o, kind: p.kind, a: verts[e.a]!, b: verts[e.b]! }
}))
const places = computed(() => (props.mode === 'robber' ? centers : props.mode === 'road' ? mids : verts))
/** 选中的那个不闪，单独画；其余的合成两层（墨线垫底、本色在上）一起闪，最多 54 个位置也只有两个动画在跑 */
const waiting = computed(() => props.spots.filter((i) => i !== props.armed))
const chosen = computed(() => (props.armed !== null && props.spots.includes(props.armed) ? props.armed : null))
/** 可替换的地形图，按 LAND_NAME 的顺序；-1 是沙漠 */
const TERRAIN = ['brick', 'wood', 'sheep', 'wheat', 'ore'] as const
const terrain = (land: number) => `catan/terrains/${land === -1 ? 'desert' : TERRAIN[land]}`
/** 木作的村庄和城市 */
const HOUSE = 'M-13 12V-3L0-15 13-3V12Z', CITY = 'M-20 14V-6L-10-16 0-6V-4H8V-12L14-20 20-12V14Z'
/** 等别人走的时候低头吃草的羊，最多两只。强盗站着的那格不算，它不敢 */
const flock = computed(() => (props.idle ? props.state.lands.flatMap((land, i) => (land === 2 && i !== props.state.robber ? [i] : [])).slice(0, 2) : []))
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
      <defs><radialGradient id="catan-wash" cx=".32" cy=".24" r=".85"><stop offset="0" stop-color="#fffdf7" stop-opacity=".42" /><stop offset=".55" stop-color="#fffdf7" stop-opacity=".06" /><stop offset="1" stop-color="#6b4e38" stop-opacity=".16" /></radialGradient></defs>
      <!-- 浅滩、岛的厚度、沙滩，由下往上叠 -->
      <g stroke-linejoin="round">
        <path :d="coast" fill="#e8f0e4" stroke="#e8f0e4" stroke-width="44" opacity=".5" /><path :d="coast" fill="none" stroke="#fffdf7" stroke-width="26" opacity=".45" />
        <path :d="coast" transform="translate(0 7)" fill="#211b16" stroke="#211b16" stroke-width="12" /><path :d="coast" transform="translate(0 6)" fill="#c39a5c" stroke="#c39a5c" stroke-width="8" />
        <path :d="coast" fill="#211b16" stroke="#211b16" stroke-width="12" /><path :d="coast" fill="#f0dfb4" stroke="#f0dfb4" stroke-width="8" />
      </g>
      <g v-for="(p, i) in ports" :key="`p${i}`" class="port">
        <path :d="`M${p.a.x} ${p.a.y}L${p.x} ${p.y}L${p.b.x} ${p.b.y}`" fill="none" stroke="#211b16" stroke-width="9.500" stroke-linecap="round" /><path :d="`M${p.a.x} ${p.a.y}L${p.x} ${p.y}L${p.b.x} ${p.b.y}`" fill="none" stroke="#c98f4c" stroke-width="6" stroke-linecap="round" /><path :d="`M${p.a.x} ${p.a.y}L${p.x} ${p.y}L${p.b.x} ${p.b.y}`" fill="none" stroke="#6b4e38" stroke-width="6" stroke-dasharray="1.500 6" />
        <circle :cx="p.x" :cy="p.y + 3" r="24" fill="#8c6239" stroke="#211b16" stroke-width="2" /><circle :cx="p.x" :cy="p.y" r="24" fill="#e2b574" stroke="#211b16" stroke-width="2" /><circle :cx="p.x" :cy="p.y" r="20.500" fill="#fffdf7" stroke="#8c6239" stroke-width="1.200" />
        <g v-if="p.kind !== ANY_PORT" :transform="`translate(${p.x - 12} ${p.y - 19})`"><ResIcon :res="p.kind" width="24" height="24" style="width: 24px; height: 24px" /></g>
        <text :x="p.x" :y="p.kind === ANY_PORT ? p.y + 6 : p.y + 17" :class="{ big: p.kind === ANY_PORT }">{{ i === visitingPort(state) ? '商船' : i === visitingPort(state, 1) ? '下港' : p.kind === ANY_PORT ? '3:1' : '2:1' }}</text>
        <title>{{ i === visitingPort(state) ? '流动商港，每回合一次 2 换 1' : i === visitingPort(state, 1) ? '下轮流动商港，当前 3 换 1' : p.kind === ANY_PORT ? '任意资源 3 换 1' : `${RES_NAME[p.kind]} 2 换 1` }}</title>
      </g>
      <g v-for="(p, i) in shape" :key="`h${i}`" class="hexa" :class="{ pulse: pulse.has(i), dim: state.robber === i }">
        <title>{{ state.lands[i] === -1 ? '沙漠，不产出' : `${LAND_NAME[state.lands[i]!]}，${state.numbers[i]} 点产${RES_NAME[state.lands[i]!]}` }}</title>
        <polygon :points="p" :fill="state.lands[i] === -1 ? DESERT : LAND_COLOR[state.lands[i]!]" stroke="#211b16" stroke-width="2.200" stroke-linejoin="round" />
        <template v-if="assetUrl(terrain(state.lands[i]!))"><clipPath :id="`catan-hex-${i}`"><polygon :points="p" /></clipPath><AssetImage svg :src="terrain(state.lands[i]!)" :x="centers[i]!.x - S" :y="centers[i]!.y - S" :width="S * 2" :height="S * 2" :clip-path="`url(#catan-hex-${i})`" /></template>
        <template v-else>
          <polygon :points="p" fill="url(#catan-wash)" /><path :d="rims[i]!.shade" fill="none" stroke="#211b16" stroke-opacity=".2" stroke-width="5" stroke-linejoin="round" /><path :d="rims[i]!.lit" fill="none" stroke="#fffdf7" stroke-opacity=".5" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round" />
          <Terrain :land="state.lands[i]!" :graze="flock.includes(i)" :style="flock.indexOf(i) === 1 ? '--late: 2.3s' : undefined" :transform="`translate(${centers[i]!.x} ${centers[i]!.y - 5})`" />
        </template>
        <g v-if="state.numbers[i]" class="token">
          <circle :cx="centers[i]!.x" :cy="centers[i]!.y + 18" r="20" fill="#d6cab4" stroke="#211b16" stroke-width="1.800" /><circle :cx="centers[i]!.x" :cy="centers[i]!.y + 15" r="20" fill="#fffdf7" stroke="#211b16" stroke-width="1.800" />
          <text :x="centers[i]!.x" :y="centers[i]!.y + 19" :class="{ hot: pips(state.numbers[i]!) === 5 }">{{ state.numbers[i] }}</text>
          <circle v-for="k in pips(state.numbers[i]!)" :key="k" :cx="centers[i]!.x + (k - (pips(state.numbers[i]!) + 1) / 2) * 5" :cy="centers[i]!.y + 27" r="1.800" :fill="pips(state.numbers[i]!) === 5 ? '#c23a1c' : '#211b16'" />
        </g>
        <polygon v-if="pulse.has(i)" :points="p" class="shine" />
      </g>
      <g v-for="(o, e) in state.roads" :key="`r${e}`"><g v-if="o !== -1" class="road" :style="{ transformOrigin: `${mids[e]!.x}px ${mids[e]!.y}px` }"><line v-bind="lines[e]" transform="translate(0 2.500)" stroke="#211b16" stroke-width="14" /><line v-bind="lines[e]" transform="translate(0 2.500)" :stroke="SEAT_DARK[o]" stroke-width="10" /><line v-bind="lines[e]" stroke="#211b16" stroke-width="14" /><line v-bind="lines[e]" :stroke="SEAT_COLOR[o]" stroke-width="10" /><line v-bind="lines[e]" stroke="#fffdf7" stroke-opacity=".38" stroke-width="2.600" /></g></g>
      <template v-if="mode === 'road'">
        <g class="hint"><line v-for="e in waiting" :key="e" v-bind="lines[e]" class="spot-road rim" /></g><g class="hint"><line v-for="e in waiting" :key="e" v-bind="lines[e]" class="spot-road" /></g>
        <g v-if="chosen !== null" :key="`s${chosen}`" class="armed" :style="{ '--c': color }"><line v-bind="lines[chosen]" class="spot-road rim" /><line v-bind="lines[chosen]" class="spot-road" /></g>
      </template>
      <g v-for="(o, v) in state.owner" :key="`v${v}`">
        <g v-if="o !== -1" :key="state.level[v]" class="house" :style="{ transformOrigin: `${verts[v]!.x}px ${verts[v]!.y}px` }">
          <g :transform="`translate(${verts[v]!.x} ${verts[v]!.y})`" stroke="#211b16" stroke-linejoin="round" stroke-linecap="round">
            <path transform="translate(0 3.500)" :d="state.level[v] === 1 ? HOUSE : CITY" :fill="SEAT_DARK[o]" stroke-width="2.800" /><path :d="state.level[v] === 1 ? HOUSE : CITY" :fill="SEAT_COLOR[o]" stroke-width="2.800" />
            <path :d="state.level[v] === 1 ? 'M-9-3.500 0-11.500' : 'M-16.500-5.500-10-12M11.500-12.500 14-16'" fill="none" stroke="#fffdf7" stroke-opacity=".55" stroke-width="2.200" />
            <path :d="state.level[v] === 1 ? 'M-3.500 12V4H3.500V12Z' : 'M-13 14V5H-7V14ZM4 2H9V7H4ZM12-6H16V-1H12Z'" fill="#f6d365" stroke-width="1.700" />
          </g>
        </g>
      </g>
      <template v-if="mode === 'town' || mode === 'city'">
        <g class="hint"><circle v-for="v in waiting" :key="v" :cx="verts[v]!.x" :cy="verts[v]!.y" :r="mode === 'city' ? 27 : 16" class="spot-v rim" /></g><g class="hint" :style="{ '--c': color }"><circle v-for="v in waiting" :key="v" :cx="verts[v]!.x" :cy="verts[v]!.y" :r="mode === 'city' ? 27 : 16" class="spot-v" /></g>
        <g v-if="chosen !== null" :key="`t${chosen}`" class="armed" :style="{ '--c': color }"><circle :cx="verts[chosen]!.x" :cy="verts[chosen]!.y" :r="mode === 'city' ? 27 : 16" class="spot-v rim" /><circle :cx="verts[chosen]!.x" :cy="verts[chosen]!.y" :r="mode === 'city' ? 27 : 16" class="spot-v" /></g>
      </template>
      <template v-if="mode === 'robber'"><polygon v-for="h in spots" :key="`b${h}`" :points="shape[h]" class="spot-h" :class="{ armed: armed === h }" /></template>
      <g class="robber" :style="{ transform: `translate(${robber.x + 30}px, ${robber.y - 6}px)` }">
        <ellipse cy="20" rx="15" ry="4.500" fill="#211b16" opacity=".35" /><path d="M-12 18C-12 2-9-2-6-5A8.500 8.500 0 1 1 6-5C9-2 12 2 12 18Z" fill="none" stroke="#fffdf7" stroke-width="6" stroke-linejoin="round" /><path d="M-12 18C-12 2-9-2-6-5A8.500 8.500 0 1 1 6-5C9-2 12 2 12 18Z" fill="#4a4037" stroke="#211b16" stroke-width="2.200" stroke-linejoin="round" /><path d="M-7.500 13C-7.500 5-6 1.500-4-1" fill="none" stroke="#fffdf7" stroke-opacity=".4" stroke-width="2" stroke-linecap="round" /><path d="M-6-11H6" stroke="#f6d365" stroke-width="3" stroke-linecap="round" />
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
text { font-size: 19px; font-weight: 800; text-anchor: middle; fill: #211b16; pointer-events: none; font-variant-numeric: tabular-nums; }
.port text { font-size: 12.5px; }
.port .big { font-size: 16px; }
.hot { fill: #c23a1c; }
.dim .token { opacity: .45; }
.pulse .token { animation: token .34s var(--ease-spring) 2 alternate; transform-box: fill-box; transform-origin: center; }
@keyframes token { to { transform: scale(1.3); } }
.shine { fill: #fff3c4; stroke: #f6d365; stroke-width: 6; stroke-linejoin: round; pointer-events: none; animation: shine 1.5s ease-out both; }
@keyframes shine { 0% { fill-opacity: .75; stroke-opacity: 1; } 40% { fill-opacity: .15; } 60% { fill-opacity: .5; } 100% { fill-opacity: 0; stroke-opacity: 0; } }
.road, .house { animation: drop .34s var(--ease-spring) both; }
@keyframes drop { from { transform: translateY(-26px) scale(1.4); opacity: 0; } }
line { stroke-linecap: round; }
.hint { animation: hint 1s ease-in-out infinite alternate; }
.spot-road { stroke: #fffdf7; stroke-width: 11.500; stroke-dasharray: .1 14; }
.spot-road.rim { stroke: #211b16; stroke-width: 15.500; }
.spot-v { fill: #fffdf7; fill-opacity: .72; stroke: var(--c); stroke-width: 5; }
/* 白色座位的圈和沙滩颜色接近，外面垫一道墨线才看得清 */
.spot-v.rim { fill: none; stroke: #211b16; stroke-width: 8.500; }
.spot-h { fill: #fffdf7; fill-opacity: .16; stroke: #fffdf7; stroke-width: 4; stroke-dasharray: 9 7; }
.armed .spot-road { stroke: var(--c); stroke-width: 12; stroke-dasharray: none; }
.armed .spot-road.rim { stroke: #211b16; stroke-width: 17; }
.armed .spot-v { fill: var(--c); fill-opacity: 1; stroke: #fffdf7; }
.armed .spot-v.rim { fill: none; stroke: #211b16; }
.spot-h.armed { fill: #211b16; fill-opacity: .42; stroke-dasharray: none; }
@keyframes hint { from { opacity: .55; } to { opacity: 1; } }
.robber { transition: transform .34s var(--ease-spring); pointer-events: none; }
.sparks { position: absolute; inset: 0; opacity: 0; pointer-events: none; }
.sparks span { position: absolute; width: 44px; height: 44px; }
</style>
