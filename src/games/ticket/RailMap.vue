<script setup lang="ts">
/** 铁路图。底图、铁轨槽位、车厢、城市和高亮都在一张 SVG 里，字号按缩放反算，多小都看得清。 */
import { computed, ref } from 'vue'
import { CITIES, COLOR_NAME, MAP_H, MAP_W, POINTS, TRACKS } from './data'
import { DOT, labelAt, labelSize, labelText, nearest, SHAPES } from './geometry'
import { GREY, GREY_SHADE, MARK_INK, MARKS, PAINT, SEAT_COLOR, SEAT_DARK, SEAT_MARK, SHADE } from './palette'

const props = withDefaults(defineProps<{
  owner: Array<number | null>
  scale: number
  names: string[]
  /** 现在就能占的线路 */
  can?: Set<number>
  picked?: number | null
  /** 建议走法：还没占的线路 */
  advice?: number[]
  /** 要亮出来的两端 */
  ends?: number[]
  /** 刚占下的线路，车厢逐节弹入 */
  fresh?: number | null
  /** 整条路线流光，color 为流光颜色 */
  flow?: { tracks: number[]; color: string } | null
  /** 双轨里在这个人数下已经用不了的那条 */
  shut?: Set<number>
  live?: boolean
}>(), { can: () => new Set(), picked: null, advice: () => [], ends: () => [], fresh: null, flow: null, shut: () => new Set(), live: false })
const emit = defineEmits<{ pick: [track: number | null] }>()
const svg = ref<SVGSVGElement | null>(null)

const size = computed(() => labelSize(props.scale))
const labels = computed(() => CITIES.map((_, i) => ({ text: labelText(i, size.value.mode), ...labelAt(i, size.value.font, size.value.mode) })))
const adviceSet = computed(() => new Set(props.advice))
const endSet = computed(() => new Set(props.ends))
const describe = (id: number) => {
  const t = TRACKS[id]!, holder = props.owner[id]
  return `${CITIES[t.a]!.name}到${CITIES[t.b]!.name}，${t.color === null ? '灰色' : `${COLOR_NAME[t.color]}色`} ${t.len} 节，${POINTS[t.len]} 分，${holder === null || holder === undefined ? (props.can.has(id) ? '现在可以占' : '空着') : `${props.names[holder]}占了`}`
}
/** 点哪儿算哪儿：取离手指最近的线路，手机上不用对准细细的一条 */
function tap(e: MouseEvent) {
  const r = svg.value!.getBoundingClientRect(), k = r.width / MAP_W
  emit('pick', nearest((e.clientX - r.left) / k, (e.clientY - r.top) / k, Math.max(20, 24 / k)))
}
/** 等高线：几圈同心的柔和曲线，给空地一点质感 */
const HILLS = [{ x: 330, y: 470, r: 1.15 }, { x: 590, y: 270, r: .8 }, { x: 150, y: 620, r: 1.2 }, { x: 420, y: 60, r: .9 }, { x: 800, y: 170, r: .55 }, { x: 590, y: 690, r: .5 }]
const ring = (n: number) => `M${-34 - n * 24} ${6 + n * 3}C${-40 - n * 22} ${-30 - n * 17} ${8 + n * 9} ${-38 - n * 20} ${38 + n * 23} ${-14 - n * 9}S${30 + n * 24} ${34 + n * 18} ${-2 - n * 6} ${32 + n * 17}S${-30 - n * 23} ${26 + n * 12} ${-34 - n * 24} ${6 + n * 3}Z`
const PEAKS = [[176, 520], [208, 540], [140, 548], [330, 420], [360, 440], [300, 130], [334, 118], [52, 470], [240, 640], [462, 480]]
const WAVES = [[900, 440], [928, 640], [876, 772], [786, 780], [930, 330], [600, 786]]
</script>

<template>
  <svg ref="svg" class="rail-map" :class="{ live }" :viewBox="`0 0 ${MAP_W} ${MAP_H}`" :width="MAP_W" :height="MAP_H" role="group" aria-label="铁路图" @click="tap">
    <defs>
      <radialGradient id="tk-land" cx=".42" cy=".4" r=".85"><stop offset="0" class="g0" /><stop offset=".62" class="g1" /><stop offset="1" class="g2" /></radialGradient>
      <pattern id="tk-grain" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><path d="M3 9h5M27 21h7M12 35h6M38 41h4M36 6h3" class="grain" /></pattern>
    </defs>
    <rect class="land" x="0" y="0" :width="MAP_W" :height="MAP_H" rx="26" fill="url(#tk-land)" />
    <rect x="0" y="0" :width="MAP_W" :height="MAP_H" rx="26" fill="url(#tk-grain)" />
    <g class="contour" aria-hidden="true"><g v-for="(h, i) in HILLS" :key="i" :transform="`translate(${h.x} ${h.y}) scale(${h.r})`"><path v-for="n in 4" :key="n" :d="ring(n - 1)" /></g></g>
    <g class="peaks" aria-hidden="true"><path v-for="([x, y], i) in PEAKS" :key="i" :d="`M${x! - 16} ${y! + 10}L${x} ${y! - 14}L${x! + 16} ${y! + 10}M${x! - 5} ${y! - 6}L${x} ${y! - 1}L${x! + 5} ${y! - 6}`" /></g>
    <g class="waves" aria-hidden="true"><path v-for="([x, y], i) in WAVES" :key="i" :d="`M${x! - 26} ${y}q6.500-7 13 0t13 0t13 0t13 0M${x! - 14} ${y! + 11}q6.500-7 13 0t13 0`" /></g>

    <!-- 选中和建议走法的光带垫在铁轨下面 -->
    <path v-for="id in advice" :key="`a${id}`" :d="SHAPES[id]!.d" class="advice" />
    <path v-if="picked !== null" :d="SHAPES[picked]!.d" class="aim" />

    <g v-for="t in TRACKS" :key="t.id" class="track" :class="{ can: can.has(t.id), taken: owner[t.id] !== null, shut: shut.has(t.id), wanted: adviceSet.has(t.id) }" :data-track="t.id" data-tap :tabindex="live ? 0 : -1" role="button" :aria-label="describe(t.id)" @keydown.enter.prevent="emit('pick', t.id)" @keydown.space.prevent="emit('pick', t.id)">
      <path :d="SHAPES[t.id]!.d" class="bed" />
      <template v-if="owner[t.id] === null">
        <g v-for="(p, i) in SHAPES[t.id]!.slots" :key="i" :transform="`translate(${p.x} ${p.y}) rotate(${p.angle})`">
          <rect class="slot" :x="-p.w / 2" y="-7" :width="p.w" height="14" rx="4" :fill="t.color === null ? GREY : PAINT[t.color]" :stroke="t.color === null ? GREY_SHADE : SHADE[t.color]" />
          <path v-if="t.color !== null" :d="MARKS[t.color]" :fill="MARK_INK[t.color]" transform="scale(.86)" />
          <path v-else d="M-6-2.500L-1 0L-6 2.500M1-2.500L6 0L1 2.500" class="any" />
        </g>
      </template>
      <template v-else>
        <path :d="SHAPES[t.id]!.d" class="belt" :stroke="SEAT_DARK[owner[t.id]!]" />
        <g v-for="(p, i) in SHAPES[t.id]!.slots" :key="i" :transform="`translate(${p.x} ${p.y}) rotate(${p.angle})`">
          <g class="wagon" :class="{ drop: fresh === t.id }" :style="{ '--i': i }">
            <rect :x="-p.w / 2 - 1" :y="t.lane ? -8 : -10" :width="p.w + 2" :height="t.lane ? 16 : 20" rx="5" :fill="SEAT_COLOR[owner[t.id]!]" stroke="#fff" stroke-width="2.200" />
            <rect :x="-p.w / 2 + 2.500" :y="t.lane ? -6 : -7.500" :width="p.w - 5" :height="t.lane ? 4 : 5" rx="2" fill="#fff" opacity=".38" />
            <path :d="SEAT_MARK[owner[t.id]!]" fill="#fff" :transform="`scale(${t.lane ? .78 : .92})`" />
          </g>
        </g>
      </template>
    </g>

    <g v-if="flow" class="flow" aria-hidden="true"><template v-for="id in flow.tracks" :key="id"><path :d="SHAPES[id]!.d" class="halo" :stroke="flow.color" /><path :d="SHAPES[id]!.d" class="run" /></template></g>

    <g v-for="(c, i) in CITIES" :key="c.name" class="city" :class="{ end: endSet.has(i) }" :data-city="i">
      <circle v-if="endSet.has(i)" :cx="c.x" :cy="c.y" r="20" class="ping" />
      <template v-if="size.mode === 'full'"><circle :cx="c.x" :cy="c.y" :r="endSet.has(i) ? DOT + 3 : DOT" class="dot" /><circle :cx="c.x" :cy="c.y" r="4.500" class="core" /></template>
    </g>
    <g class="names" :class="{ brief: size.mode !== 'full' }" aria-hidden="true"><text v-for="(l, i) in labels" :key="i" :x="l.x" :y="l.y" :font-size="size.font" :class="{ end: endSet.has(i) }" text-anchor="middle" dominant-baseline="central">{{ l.text }}</text></g>
  </svg>
</template>

<style scoped>
.rail-map {
  --land-0: #fbf6e8; --land-1: #efe7d0; --land-2: #cfe0e2; --line: #b9a87f; --name: #2d2616; --rim: #fbf6e8; --bed: #8f8264; --dot: #fffdf6; --dot-rim: #3a3222;
  display: block; max-width: none; overflow: visible; border-radius: 26px; -webkit-tap-highlight-color: transparent;
}
[data-theme='dark'] .rail-map { --land-0: #2b3a4c; --land-1: #1f2c3b; --land-2: #13202e; --line: #6f89a3; --name: #f5f1e4; --rim: #17212d; --bed: #0d151e; --dot: #f5f1e4; --dot-rim: #0c131b; }
.g0 { stop-color: var(--land-0); } .g1 { stop-color: var(--land-1); } .g2 { stop-color: var(--land-2); }
.land { stroke: color-mix(in srgb, var(--line) 55%, transparent); stroke-width: 2; }
.grain { fill: none; stroke: var(--line); stroke-width: 1.200; opacity: .2; }
.contour path { fill: none; stroke: var(--line); stroke-width: 1.500; opacity: .26; }
.peaks path { fill: none; stroke: var(--line); stroke-width: 2.200; stroke-linecap: round; stroke-linejoin: round; opacity: .5; }
.waves path { fill: none; stroke: #5d9fb0; stroke-width: 2.400; stroke-linecap: round; opacity: .5; }

.track { outline: none; }
.bed { fill: none; stroke: var(--bed); stroke-width: 5; stroke-dasharray: 2.500 5; opacity: .75; }
.slot { stroke-width: 1.600; }
[data-theme='dark'] .slot { stroke: #ffffff8c; stroke-width: 1.400; }
.any { fill: none; stroke: #fff; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; opacity: .85; }
.belt { fill: none; stroke-width: 7; }
.shut { opacity: .3; }
.live { cursor: pointer; }
/* 能占的线路：槽位外面一圈亮边，轻轻呼吸 */
.can .slot { stroke: #fff; stroke-width: 3; filter: drop-shadow(0 0 3px var(--accent)) drop-shadow(0 0 1px #0008); }
.track:focus-visible .slot { stroke: var(--accent); stroke-width: 4; }
.advice { fill: none; stroke: #ffb52e; stroke-width: 27; stroke-linecap: round; opacity: .55; }
.aim { fill: none; stroke: var(--accent); stroke-width: 32; stroke-linecap: round; opacity: .5; }
.halo { fill: none; stroke-width: 26; stroke-linecap: round; opacity: .42; }
.run { fill: none; stroke: #fff; stroke-width: 8; stroke-linecap: round; stroke-dasharray: 18 30; opacity: .95; }

.dot { fill: var(--dot); stroke: var(--dot-rim); stroke-width: 3.500; } .core { fill: var(--dot-rim); }
.city.end .dot { fill: #ffb52e; stroke: #7a3d00; } .ping { fill: #ffb52e; opacity: .35; }
text { fill: var(--name); stroke: var(--rim); stroke-width: 6; stroke-linejoin: round; paint-order: stroke; font-weight: 700; letter-spacing: 0; pointer-events: none; }
/* 简称直接压在站点上，描边加粗当底 */
.brief text { stroke-width: 12; }
text.end { fill: #7a3d00; stroke: #ffe2a8; stroke-width: 8; }

@media (prefers-reduced-motion: no-preference) {
  .drop { animation: drop .36s var(--ease-spring) backwards; animation-delay: calc(var(--i) * 105ms); }
  @keyframes drop { from { opacity: 0; transform: translateY(-34px) scale(1.7); } }
  .run { animation: run .7s linear infinite; }
  @keyframes run { to { stroke-dashoffset: -48; } }
  .advice { animation: hint 1.500s ease-in-out infinite alternate; }
  @keyframes hint { from { opacity: .32; } to { opacity: .62; } }
  .ping { transform-box: fill-box; transform-origin: center; animation: ping 1.600s ease-out infinite; }
  @keyframes ping { from { opacity: .55; transform: scale(.7); } to { opacity: 0; transform: scale(1.9); } }
}
</style>
