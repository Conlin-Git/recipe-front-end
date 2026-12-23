<script setup lang="ts">
/** 金字塔里的骰子：只有 1–3 点，颜色对应骆驼。camel 为 null 是还没掷出的空位。 */
import { COATS } from './paint'

defineProps<{ camel: number; value: number | null }>()
const PIPS: Record<number, Array<[number, number]>> = { 1: [[20, 20]], 2: [[12.5, 27.5], [27.5, 12.5]], 3: [[11, 29], [20, 20], [29, 11]] }
</script>

<template>
  <svg class="pip-die" viewBox="0 0 40 40" role="img" :aria-label="value === null ? '未掷出' : `${value} 点`">
    <template v-if="value !== null">
      <rect x="2" y="4" width="36" height="35" rx="9" :fill="COATS[camel]!.shade" :stroke="COATS[camel]!.line" stroke-width="1.6" />
      <rect x="2" y="1.6" width="36" height="34" rx="9" :fill="COATS[camel]!.body" :stroke="COATS[camel]!.line" stroke-width="1.6" />
      <path d="M8 6.4C14 4.4 26 4.4 32 6.4" fill="none" :stroke="COATS[camel]!.light" stroke-width="2.4" stroke-linecap="round" />
      <circle v-for="[x, y] in PIPS[value]" :key="x" :cx="x" :cy="y - 1.4" r="4" :fill="COATS[camel]!.ink" />
    </template>
    <template v-else>
      <rect x="3" y="3" width="34" height="34" rx="9" :fill="COATS[camel]!.body" fill-opacity=".3" :stroke="COATS[camel]!.body" stroke-width="2" stroke-dasharray="5 4" />
    </template>
  </svg>
</template>

<style scoped>
.pip-die { display: block; }
</style>
