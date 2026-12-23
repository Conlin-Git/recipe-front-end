<script setup lang="ts">
/** 列里的一块地：编号、两格地形，中间留给国王。 */
import { computed } from 'vue'
import { dominoOf } from './data'
import HalfArt from './HalfArt.vue'

const props = defineProps<{ id: number }>()
const halves = computed(() => dominoOf(props.id).halves)
</script>

<template>
  <span class="domino-card"><svg viewBox="0 0 200 100" aria-hidden="true"><HalfArt :half="halves[0]" align="left" /><HalfArt :half="halves[1]" align="right" flip transform="translate(100 0)" /><path d="M100 0v100" stroke="#000" stroke-opacity=".3" stroke-width="2.500" /></svg><b class="num">{{ id }}</b></span>
</template>

<style scoped>
.domino-card { position: relative; display: block; overflow: hidden; width: 100%; aspect-ratio: 2; border-radius: 8px; box-shadow: inset 0 0 0 1.5px #0006, 0 2px 5px #0004; }
.domino-card svg { width: 100%; height: 100%; }
.domino-card::after { content: ''; position: absolute; inset: 0; border: 1.5px solid #0005; border-radius: inherit; box-shadow: inset 0 1.5px 0 #ffffff59; pointer-events: none; }
b { position: absolute; left: 3px; top: 3px; min-width: 20px; padding: 0 4px; border-radius: 5px; background: #fbf3dd; color: #3b2a10; box-shadow: 0 0 0 1px #6b4a1a99; font-size: 12px; font-weight: 800; line-height: 16px; text-align: center; }
</style>
