<script setup lang="ts">
/** 平面小骰子：赌场里的筹码和钱包上的颜色标记，墨线描边、底边露出一条厚度。尺寸跟随字号（1em），颜色由外层的 --fill / --edge / --pip 决定。 */
import { PIPS } from './pips'

defineProps<{ value: number; /** 大骰子：大一圈，镶一道金边 */ big?: boolean }>()
</script>

<template>
  <svg class="flat-die" :class="{ big }" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="1" y="2.4" width="22" height="20.6" rx="5.4" class="edge" /><rect x="1" y="1" width="22" height="19.6" rx="5.4" class="top" /><rect v-if="big" x="2.900" y="2.900" width="18.200" height="15.800" rx="3.700" class="gild" /><path d="M5.4 3.8q3-1 8-1" class="shine" />
    <circle v-for="i in PIPS[value]" :key="i" :cx="6 + (i % 3) * 6" :cy="4.8 + Math.floor(i / 3) * 6" r="2.1" class="pip" />
  </svg>
</template>

<style scoped>
.flat-die { flex: none; display: block; width: 1em; height: 1em; }
.big { width: 1.32em; height: 1.32em; }
.gild { fill: none; stroke: #f6c945; stroke-width: 2; }
.edge { fill: var(--edge); stroke: #211b16; stroke-width: 1.7; }
.top { fill: var(--fill); stroke: #211b16; stroke-width: 1.7; }
.shine { fill: none; stroke: #fffaf0; stroke-width: 1.5; stroke-linecap: round; opacity: .5; }
.pip { fill: var(--pip); }
</style>
