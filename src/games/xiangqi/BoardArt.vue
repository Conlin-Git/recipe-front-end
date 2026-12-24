<script setup lang="ts">
/** 棋盘底图：木板、经纬线、九宫斜线、炮兵位标记、楚河汉界和两端的路数。1 格 = 100 单位。 */
import type { Geometry } from './geometry'
import { fileOf } from './rules'

/** 只按版面重画，父组件会在版面变化时换 key */
const props = defineProps<{ flipped: boolean; geo: Geometry; numbered: boolean }>()
const { ox, oy, width, height } = props.geo
const X = (x: number) => ox + x * 100, Y = (y: number) => oy + y * 100
/** 竖线除两边外在河界断开 */
const grid = [
  ...Array.from({ length: 10 }, (_, y) => `M${X(0)} ${Y(y)}H${X(8)}`),
  ...Array.from({ length: 7 }, (_, i) => `M${X(i + 1)} ${Y(0)}V${Y(4)}M${X(i + 1)} ${Y(5)}V${Y(9)}`),
  ...[0, 7].map((y) => `M${X(3)} ${Y(y)}L${X(5)} ${Y(y + 2)}M${X(5)} ${Y(y)}L${X(3)} ${Y(y + 2)}`),
].join('')
const spots = [[1, 2], [7, 2], [1, 7], [7, 7], ...[0, 2, 4, 6, 8].flatMap((x) => [[x, 3], [x, 6]])] as Array<[number, number]>
/** 每个标记是四个小直角，靠边的只画里侧两个 */
const marks = spots.flatMap(([x, y]) => [-1, 1].filter((sx) => x + sx >= 0 && x + sx <= 8).flatMap((sx) => [-1, 1].map((sy) => `M${X(x) + sx * 9} ${Y(y) + sy * 25}V${Y(y) + sy * 9}H${X(x) + sx * 25}`))).join('')
const CHINESE = '一二三四五六七八九'
/** 路数写在各自的底线外侧，翻转后跟着走 */
const label = (red: boolean, x: number) => { const col = props.flipped ? 8 - x : x, n = fileOf(red ? 1 : -1, col); return red ? CHINESE[n - 1] : String(n) }
</script>

<template>
  <svg class="art" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
    <defs>
      <linearGradient id="xq-plank" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--xq-a)" /><stop offset=".5" stop-color="var(--xq-b)" /><stop offset="1" stop-color="var(--xq-c)" /></linearGradient>
      <linearGradient id="xq-frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--xq-rim-a)" /><stop offset="1" stop-color="var(--xq-rim-b)" /></linearGradient>
      <filter id="xq-grain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".14 .006" numOctaves="3" seed="11" /><feColorMatrix values="0 0 0 0 .4  0 0 0 0 .25  0 0 0 0 .1  0 0 0 .3 0" /></filter>
      <clipPath id="xq-clip"><rect x="10" y="10" :width="width - 20" :height="height - 20" rx="16" /></clipPath>
    </defs>
    <rect x="2.5" y="2.5" :width="width - 5" :height="height - 5" rx="24" fill="url(#xq-frame)" stroke="#211b16" stroke-width="5" />
    <rect x="10" y="10" :width="width - 20" :height="height - 20" rx="16" fill="url(#xq-plank)" />
    <g clip-path="url(#xq-clip)"><rect :width="width" :height="height" filter="url(#xq-grain)" /></g>
    <rect x="11" y="11" :width="width - 22" :height="height - 22" rx="15" fill="none" stroke="#fff4d8" stroke-opacity=".3" stroke-width="2.5" />
    <g fill="none" stroke="var(--xq-line)">
      <rect :x="X(0) - 11" :y="Y(0) - 11" width="822" height="922" stroke-width="6" />
      <rect :x="X(0)" :y="Y(0)" width="800" height="900" stroke-width="3" />
      <path :d="grid" stroke-width="2.6" />
      <path :d="marks" stroke-width="3" />
    </g>
    <g class="river" fill="var(--xq-line)" font-size="60">
      <text v-for="([word, x], i) in [['楚', 1.35], ['河', 2.5], ['汉', 5.5], ['界', 6.65]] as const" :key="i" :x="X(x)" :y="Y(4.5) + 21" text-anchor="middle">{{ word }}</text>
    </g>
    <g v-if="numbered" class="files" fill="var(--xq-ink)">
      <template v-for="x in 9" :key="x"><text :x="X(x - 1)" y="39" text-anchor="middle">{{ label(flipped, x - 1) }}</text><text :x="X(x - 1)" :y="height - 15" text-anchor="middle">{{ label(!flipped, x - 1) }}</text></template>
    </g>
  </svg>
</template>

<style scoped>
.art { position: absolute; inset: 0; width: 100%; height: 100%; }
.river { font-family: 'Kaiti SC', STKaiti, KaiTi, 楷体, 'TW-Kai', 'BiauKai', 'AR PL UKai CN', 'LXGW WenKai', 'Songti SC', 'Noto Serif CJK SC', SimSun, serif; font-weight: 700; opacity: .8; }
/* 棋盘越小字号占比越大，保证路数看得清 */
.files { font-size: var(--xq-file, 26px); font-weight: 650; }
</style>
