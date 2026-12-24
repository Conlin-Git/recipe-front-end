<script setup lang="ts">
/** 一张地形块，单独用在手牌区；棋盘上用同样的符号直接拼在一张大 SVG 里 */
import { computed } from 'vue'
import { ART, turnPoint } from './art'

const props = defineProps<{ t: number; r: number }>()
const art = computed(() => ART[props.t]!)
const shield = computed(() => art.value.shield && turnPoint(art.value.shield, props.r % 4))
const abbey = computed(() => art.value.abbey && turnPoint([50, 45], props.r % 4))
</script>

<template>
  <svg class="cc-tile" viewBox="0 0 100 100" aria-hidden="true">
    <g class="face" :style="{ transform: `rotate(${r * 90}deg)` }"><use :href="`#cc-g${t}`" width="100" height="100" /><use :href="`#cc-t${t}`" width="100" height="100" /></g>
    <use v-if="abbey" href="#cc-abbey" :x="abbey[0] - 24" :y="abbey[1] - 29" width="48" height="52" />
    <use v-if="shield" href="#cc-shield" :x="shield[0] - 12" :y="shield[1] - 13.5" width="24" height="27" />
  </svg>
</template>

<style scoped>
.cc-tile { display: block; width: 100%; height: 100%; border-radius: 5%; }
[data-theme='dark'] .cc-tile { filter: brightness(.86); }
.face { transform-origin: 50px 50px; transition: transform .28s var(--ease-spring); }
</style>
