<script setup lang="ts">
/** 列里的一块地：编号、两格地形，中间留给国王。 */
import { computed } from 'vue'
import { dominoOf } from './data'
import HalfArt from './HalfArt.vue'

const props = defineProps<{ id: number }>()
const halves = computed(() => dominoOf(props.id).halves)
</script>

<template>
  <span class="domino-card"><svg viewBox="0 0 200 100" aria-hidden="true"><HalfArt :half="halves[0]" align="left" /><HalfArt :half="halves[1]" align="right" flip transform="translate(100 0)" /><path d="M100 0v100" stroke="#211b16" stroke-width="2.600" /><rect x="4.500" y="4.500" width="191" height="91" rx="9" fill="none" stroke="#e2b574" stroke-width="5" /><rect x="7.500" y="7.500" width="185" height="85" rx="6" fill="none" stroke="#211b16" stroke-opacity=".55" stroke-width="1.400" /></svg><b class="num">{{ id }}</b></span>
</template>

<style scoped>
.domino-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 2; border-radius: 8px; box-shadow: 0 2px 0 var(--wood-dark), 0 3px 0 var(--ink); }
.domino-card svg { width: 100%; height: 100%; }
.domino-card::after { content: ''; position: absolute; inset: 0; border: 1.5px solid var(--ink); border-radius: inherit; pointer-events: none; }
b { position: absolute; left: 3px; top: 3px; min-width: 20px; padding: 0 4px; border-radius: 5px; background: var(--ivory); color: var(--ink); box-shadow: 0 0 0 1.2px var(--ink); font-size: 12px; font-weight: 800; line-height: 16px; text-align: center; }
[data-theme='dark'] .domino-card { filter: brightness(.88); }
</style>
