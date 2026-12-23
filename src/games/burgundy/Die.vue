<script setup lang="ts">
/** 骰子：换点数时翻滚一次，由父组件用 rolling 控制 */
defineProps<{ value: number; rolling?: boolean; pale?: boolean }>()
const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
</script>

<template>
  <svg class="die" :class="{ rolling }" viewBox="0 0 40 40" role="img" :aria-label="`骰子 ${value} 点`">
    <rect x="1.500" y="1.500" width="37" height="37" rx="9" :fill="pale ? '#fbfaf5' : '#a52f48'" stroke="#0004" />
    <rect x="4" y="3.500" width="32" height="15" rx="7" fill="#fff" :opacity="pale ? 0.6 : 0.14" />
    <circle v-for="i in PIPS[value]" :key="i" :cx="10 + (i % 3) * 10" :cy="10 + Math.floor(i / 3) * 10" r="3.700" :fill="pale ? '#2a2a2e' : '#fff'" />
  </svg>
</template>

<style scoped>
.die { width: 100%; height: 100%; filter: drop-shadow(0 2px 3px #0004); }
.rolling { animation: tumble .7s var(--ease-out); }
@keyframes tumble { 0% { transform: translateY(-26px) rotate(-420deg) scale(.7); } 60% { transform: translateY(4px) rotate(12deg) scale(1.08); } 100% { transform: none; } }
</style>
