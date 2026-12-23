<script setup lang="ts">
/** 拟物筹码：按数量叠出厚度，正面压花宝石，边缘有切面和高光。 */
import { computed } from 'vue'
import GemIcon from './GemIcon.vue'

const props = withDefaults(defineProps<{ color: number; stack?: number }>(), { stack: 1 })
const TONES = [
  { face: '#fbf8f0', rim: '#dcd5c3', side: '#b9b19c', mark: '#a39b86' },
  { face: '#5b95ec', rim: '#2b67c6', side: '#1a4489', mark: '#d9e7ff' },
  { face: '#4cc088', rim: '#1d8b57', side: '#0f5936', mark: '#d6f7e6' },
  { face: '#ee6a67', rim: '#c33233', side: '#821c21', mark: '#ffdedd' },
  { face: '#696d7b', rim: '#393c47', side: '#1a1b21', mark: '#c4c8d4' },
  { face: '#fbd96b', rim: '#d99f1c', side: '#91650a', mark: '#fff3c4' },
] as const
const tone = computed(() => TONES[props.color]!)
const layers = computed(() => Array.from({ length: Math.max(1, Math.min(7, props.stack)) }, (_, i) => i))
</script>

<template>
  <span class="chip">
    <svg viewBox="0 0 100 118" aria-hidden="true">
      <ellipse cx="50" cy="70" rx="46" ry="45" fill="#000" opacity=".22" />
      <g v-for="i in layers" :key="i" :transform="`translate(0 ${-(i * 2.6)})`">
        <circle cx="50" cy="66" r="45" :fill="tone.side" />
        <path d="M5 62v4a45 45 0 0 0 90 0v-4" :fill="tone.side" /><path d="M14 90l5 5M32 104l3 6M50 108v6M68 104l-3 6M86 90l-5 5" :stroke="tone.mark" stroke-width="5" opacity=".55" />
        <circle cx="50" cy="60" r="45" :fill="tone.rim" />
      </g>
      <g :transform="`translate(0 ${-((layers.length - 1) * 2.6)})`">
        <circle cx="50" cy="60" r="38.5" fill="none" :stroke="tone.mark" stroke-width="11" stroke-dasharray="15.12 25.2" opacity=".85" />
        <circle cx="50" cy="60" r="32" :fill="tone.face" /><circle cx="50" cy="60" r="32" fill="none" :stroke="tone.side" stroke-width="1.6" opacity=".5" />
        <path d="M20 47A33 33 0 0 1 62 29.5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6" />
        <svg x="29" y="39" width="42" height="42" viewBox="0 0 24 24"><GemIcon :color="color" /></svg>
      </g>
    </svg>
  </span>
</template>

<style scoped>
.chip { position: relative; display: block; width: 100%; aspect-ratio: 100 / 118; }
.chip > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
</style>
