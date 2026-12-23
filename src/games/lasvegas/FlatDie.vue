<script setup lang="ts">
/** 平面小骰子：赌场里的筹码和钱包上的颜色标记。尺寸跟随字号（1em），颜色由外层的 --fill / --edge / --pip 决定。 */
import { PIPS } from './pips'

defineProps<{ value: number }>()
</script>

<template>
  <svg class="flat-die" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="1" y="1.8" width="22" height="21.6" rx="5.4" class="edge" /><rect x="1" y=".6" width="22" height="21" rx="5.4" class="top" /><path d="M5 2.6h14" class="shine" />
    <circle v-for="i in PIPS[value]" :key="i" :cx="6 + (i % 3) * 6" :cy="5.1 + Math.floor(i / 3) * 6" r="2.1" class="pip" />
  </svg>
</template>

<style scoped>
.flat-die { flex: none; display: block; width: 1em; height: 1em; }
.edge { fill: var(--edge); }
.top { fill: var(--fill); stroke: var(--edge); stroke-width: .9; }
.shine { fill: none; stroke: #fff; stroke-width: 1.4; stroke-linecap: round; opacity: .4; }
.pip { fill: var(--pip); }
</style>
