<script setup lang="ts">
/** 赌场招牌画的矢量兜底：水彩底色加墨线小景。全是普通路径，不用滤镜，六块同屏也不卡。 */
import { CASINO_THEMES, SCENES } from './theme'

const props = defineProps<{ face: number }>()
const theme = CASINO_THEMES[props.face - 1]!
const strokes = SCENES[props.face - 1]!
</script>

<template>
  <svg class="sign-art" viewBox="0 0 480 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient :id="`lv-sky-${face}`" x1="0" y1="0" x2="0" y2="1"><stop offset="0" :stop-color="theme.sky[0]" /><stop offset="1" :stop-color="theme.sky[1]" /></linearGradient></defs>
    <rect width="480" height="200" :fill="`url(#lv-sky-${face})`" />
    <g stroke-linecap="round" stroke-linejoin="round"><path v-for="(s, i) in strokes" :key="i" :d="s.d" :fill="s.fill ?? 'none'" :stroke="s.tone ?? '#211b16'" :stroke-width="s.w ?? 3.6" /></g>
    <path d="M-20 90 150-20h60L-20 150Z" fill="#fffdf7" opacity=".16" />
  </svg>
</template>

<style scoped>
.sign-art { display: block; width: 100%; height: 100%; }
</style>
