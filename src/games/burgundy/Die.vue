<script setup lang="ts">
/** 骰子：换点数时翻滚一次，由父组件用 rolling 控制 */
defineProps<{ value: number; rolling?: boolean; pale?: boolean }>()
const PIPS: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
</script>

<template>
  <svg class="die" :class="{ rolling }" viewBox="0 0 40 40" role="img" :aria-label="`骰子 ${value} 点`">
    <rect x="1.500" y="1.500" width="37" height="37" rx="9" :fill="pale ? '#fffdf7' : '#c2452f'" stroke="#211b16" stroke-width="2" />
    <path d="M9 33.500H31Q34 33 34.500 30" fill="none" :stroke="pale ? '#d6cab4' : '#8f2c1a'" stroke-width="2.400" stroke-linecap="round" /><path d="M6 13Q6 6.500 12 6H24" fill="none" stroke="#fffdf7" :stroke-opacity="pale ? 0 : 0.4" stroke-width="2" stroke-linecap="round" />
    <circle v-for="i in PIPS[value]" :key="i" :cx="10 + (i % 3) * 10" :cy="10 + Math.floor(i / 3) * 10" r="3.700" :fill="pale ? '#211b16' : '#fffdf7'" />
  </svg>
</template>

<style scoped>
.die { width: 100%; height: 100%; filter: drop-shadow(0 1.5px 0 #211b16); }
.rolling { animation: tumble .7s var(--ease-out); }
@keyframes tumble { 0% { transform: translateY(-26px) rotate(-420deg) scale(.7); } 60% { transform: translateY(4px) rotate(12deg) scale(1.08); } 100% { transform: none; } }
</style>
