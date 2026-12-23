<script setup lang="ts">
/** 一小摞筹码：数额越大摞得越高、颜色越贵。只表示量级，准确数字写在旁边。 */
import { computed } from 'vue'

const props = defineProps<{ amount: number }>()
const TONES: Array<[number, string, string]> = [[1000, '#7c3aed', '#ddd6fe'], [500, '#1f2937', '#e5e7eb'], [100, '#0f766e', '#ccfbf1'], [25, '#2563eb', '#dbeafe'], [1, '#dc2626', '#fee2e2']]
const pile = computed(() => {
  const out: Array<[string, string]> = []
  let left = props.amount
  for (const [value, tone, edge] of TONES) while (left >= value && out.length < 5) { out.push([tone, edge]); left -= value; if (value === 1) break }
  return out.length ? out : [[TONES[4]![1], TONES[4]![2]] as [string, string]]
})
</script>

<template>
  <svg class="chip-pile" viewBox="0 0 24 26" aria-hidden="true">
    <g v-for="([tone, edge], i) in pile" :key="i" :transform="`translate(0 ${-i * 3.4})`">
      <path d="M2 18.500v3c0 2.500 4.500 4.500 10 4.500s10-2 10-4.500v-3Z" :fill="tone" /><path d="M5 21.900v3M9 23v3M15 23v3M19 21.900v3" :stroke="edge" stroke-width="2.200" />
      <ellipse cx="12" cy="18.500" rx="10" ry="4.500" :fill="tone" stroke="#0003" stroke-width=".5" /><ellipse cx="12" cy="18.500" rx="6.200" ry="2.600" fill="none" :stroke="edge" stroke-width="1.100" stroke-dasharray="3 1.600" />
    </g>
  </svg>
</template>

<style scoped>
.chip-pile { display: block; width: 1.500em; height: 1.620em; overflow: visible; filter: drop-shadow(0 1px 1px #0005); }
</style>
