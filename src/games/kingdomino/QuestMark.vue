<script setup lang="ts">
/** 考题的小图示：一眼看出考的是哪儿。近郊、四角带上那种地形的颜色。 */
import { computed } from 'vue'
import type { Quest } from './rules'
import { PALETTE } from './theme'

const props = defineProps<{ quest: Quest }>()
const color = computed(() => (props.quest.terrain === null ? '#e6ae47' : PALETTE[props.quest.terrain]))
</script>

<template>
  <svg class="quest-mark" viewBox="0 0 24 24" aria-hidden="true" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round">
    <template v-if="quest.id === 'near'"><rect x="1.500" y="1.500" width="21" height="21" rx="4" :fill="color" /><path d="M8 17V8h2.500v2h3V8H16v9Z" fill="#fffdf7" /></template>
    <template v-else-if="quest.id === 'corners'"><rect x="4" y="4" width="16" height="16" fill="none" stroke-dasharray="2 2.500" /><rect v-for="[x, y] in [[1.5, 1.5], [14, 1.5], [1.5, 14], [14, 14]]" :key="`${x}-${y}`" :x="x" :y="y" width="8.500" height="8.500" rx="2" :fill="color" /></template>
    <template v-else-if="quest.id === 'corner'"><rect x="1.500" y="1.500" width="21" height="21" rx="3" fill="#fffdf7" /><path d="M1.500 22.500v-11h3v2h3v-2h3v11Z" :fill="color" /></template>
    <template v-else-if="quest.id === 'middle'"><rect x="1.500" y="1.500" width="21" height="21" rx="3" fill="#fffdf7" /><path d="M7.500 17V7.500h2.800v2.300h3.400V7.500h2.800V17Z" :fill="color" /></template>
    <template v-else-if="quest.id === 'full'"><rect x="1.500" y="1.500" width="21" height="21" rx="3" :fill="color" /><path d="M8.500 1.500v21M15.500 1.500v21M1.500 8.500h21M1.500 15.500h21" stroke-width="1.300" /></template>
    <template v-else><path d="M3 18.500 1.500 7l6 4.500L12 4l4.500 7.500 6-4.500L21 18.500Z" fill="#fffdf7" /><path d="m3 21.500 18-19" stroke="#c4351c" stroke-width="2.600" stroke-linecap="round" /></template>
  </svg>
</template>

<style scoped>
.quest-mark { flex: none; width: 16px; height: 16px; overflow: visible; }
</style>
