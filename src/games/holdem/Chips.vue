<script setup lang="ts">
/** 一小摞筹码：数额越大摞得越高、颜色越贵。只表示量级，准确数字写在旁边。 */
import { computed } from 'vue'

const props = defineProps<{ amount: number }>()
/** 朱砂最小、黄铜最贵；第三个值是齿边和内圈虚线的颜色 */
const TONES: Array<[number, string, string]> = [[1000, '#c4821a', '#fff0c4'], [500, '#3f352d', '#fffdf7'], [100, '#3b8a5c', '#fffdf7'], [25, '#2d6699', '#fffdf7'], [1, '#d94a2b', '#fffdf7']]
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
      <path d="M2 18.500v3c0 2.500 4.500 4.500 10 4.500s10-2 10-4.500v-3Z" :fill="tone" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" /><path d="M5 21.900v2.700M9 23v2.600M15 23v2.600M19 21.900v2.700" :stroke="edge" stroke-width="2.200" />
      <ellipse cx="12" cy="18.500" rx="10" ry="4.500" :fill="tone" stroke="#211b16" stroke-width="1.300" /><ellipse cx="12" cy="18.500" rx="6.200" ry="2.600" fill="none" :stroke="edge" stroke-width="1.200" stroke-dasharray="3 1.600" />
    </g>
  </svg>
</template>

<style scoped>
.chip-pile { display: block; width: 1.500em; height: 1.620em; overflow: visible; }
</style>
