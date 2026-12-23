<script setup lang="ts">
/** 赌场横幅的矢量兜底：夜空、城市剪影加一块霓虹线稿。每条灯管叠四层描边，不用滤镜，六块同屏也不卡。 */
import { CASINO_THEMES, NEON } from './theme'

const props = defineProps<{ face: number }>()
const theme = CASINO_THEMES[props.face - 1]!
const lines = NEON[props.face - 1]!
const LAYERS = [{ k: 'wide', w: 20, o: 0.1 }, { k: 'soft', w: 11, o: 0.2 }, { k: 'tube', w: 4.5, o: 1 }] as const
/** 剪影楼群：高度由编号错开，窗户零星亮着 */
const towers = Array.from({ length: 13 }, (_, i) => ({ x: i * 38 - 6, h: 26 + ((i * 37 + props.face * 23) % 48), lit: (i + props.face) % 3 }))
</script>

<template>
  <svg class="neon-art" viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient :id="`lv-sky-${face}`" x1="0" y1="0" x2="0" y2="1"><stop offset="0" :stop-color="theme.sky[0]" /><stop offset="1" :stop-color="theme.sky[1]" /></linearGradient>
      <radialGradient :id="`lv-halo-${face}`" cx=".5" cy=".55" r=".6"><stop offset="0" :stop-color="theme.glow" stop-opacity=".5" /><stop offset="1" :stop-color="theme.glow" stop-opacity="0" /></radialGradient>
    </defs>
    <rect width="480" height="200" :fill="`url(#lv-sky-${face})`" />
    <g fill="#ffffff"><circle v-for="i in 16" :key="i" :cx="(i * 97 + face * 41) % 480" :cy="(i * 43 + face * 17) % 96" :r="i % 3 ? 1 : 1.7" :opacity="i % 2 ? 0.55 : 0.3" /></g>
    <g :fill="theme.sky[1]" opacity=".92"><rect v-for="(t, i) in towers" :key="i" :x="t.x" :y="200 - t.h" width="34" :height="t.h" /></g>
    <g :fill="theme.neon" opacity=".35"><template v-for="(t, i) in towers" :key="i"><rect v-if="t.lit" :x="t.x + 7" :y="208 - t.h" width="5" height="4" /><rect v-if="t.lit === 2" :x="t.x + 20" :y="218 - t.h" width="5" height="4" /></template></g>
    <rect width="480" height="200" :fill="`url(#lv-halo-${face})`" />
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g v-for="layer in LAYERS" :key="layer.k" :opacity="layer.o"><path v-for="(line, i) in lines" :key="i" :d="line.d" :stroke="line.tone ?? theme.neon" :stroke-width="layer.k === 'tube' ? line.w ?? layer.w : layer.w * ((line.w ?? 4.5) / 4.5)" /></g>
      <g stroke="#ffffff" opacity=".78"><path v-for="(line, i) in lines" :key="i" :d="line.d" :stroke-width="(line.w ?? 4.5) * 0.32" /></g>
    </g>
  </svg>
</template>

<style scoped>
.neon-art { display: block; width: 100%; height: 100%; }
</style>
