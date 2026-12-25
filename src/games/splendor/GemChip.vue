<script setup lang="ts">
/** 陶瓷筹码：按数量叠出厚度，釉面压花宝石，每片都描墨线。 */
import { computed } from 'vue'
import GemIcon from './GemIcon.vue'

const props = withDefaults(defineProps<{ color: number; stack?: number }>(), { stack: 1 })
const TONES = [
  { face: '#fffdf7', rim: '#ece0c8', side: '#cdbd9d', mark: '#b39f7a' },
  { face: '#a9cbe2', rim: '#2f6ca2', side: '#1f486e', mark: '#e6eff2' },
  { face: '#b4d8bb', rim: '#2f8058', side: '#1c4f38', mark: '#eaf3de' },
  { face: '#f4b7a0', rim: '#d94a2b', side: '#96301a', mark: '#ffeadb' },
  { face: '#a89c8f', rim: '#463c34', side: '#2a231e', mark: '#d9cdbd' },
  { face: '#fbe6a4', rim: '#e0a636', side: '#96680f', mark: '#fff6d8' },
] as const
const tone = computed(() => TONES[props.color]!)
const layers = computed(() => Array.from({ length: Math.max(1, Math.min(7, props.stack)) }, (_, i) => i))
</script>

<template>
  <span class="chip">
    <svg viewBox="0 0 100 118" aria-hidden="true">
      <ellipse cx="50" cy="72" rx="46" ry="45" fill="#261c10" opacity=".28" />
      <g v-for="i in layers" :key="i" :transform="`translate(0 ${-(i * 2.6)})`">
        <circle cx="50" cy="66" r="45" :fill="tone.side" stroke="#211b16" stroke-width="3" />
        <path d="M5 60v6M95 60v6" stroke="#211b16" stroke-width="3" /><path d="M14 90l5 5M32 104l3 6M50 108v6M68 104l-3 6M86 90l-5 5" :stroke="tone.mark" stroke-width="5" opacity=".55" />
        <circle cx="50" cy="60" r="45" :fill="tone.rim" stroke="#211b16" stroke-width="2.6" />
      </g>
      <g :transform="`translate(0 ${-((layers.length - 1) * 2.6)})`">
        <circle cx="50" cy="60" r="38.5" fill="none" :stroke="tone.mark" stroke-width="11" stroke-dasharray="15.12 25.2" opacity=".85" />
        <circle cx="50" cy="60" r="32" :fill="tone.face" /><circle cx="50" cy="60" r="32" fill="none" :stroke="tone.side" stroke-width="2" opacity=".7" />
        <path d="M20 47A33 33 0 0 1 62 29.5" fill="none" stroke="#fffdf7" stroke-width="4" stroke-linecap="round" opacity=".55" />
        <svg x="28" y="38" width="44" height="44" viewBox="0 0 24 24"><GemIcon :color="color" /></svg>
      </g>
    </svg>
  </span>
</template>

<style scoped>
/* 和全局的小签 .chip 重名，不要它的笔触 */
.chip { border-image-source: none; position: relative; display: block; width: 100%; aspect-ratio: 100 / 118; }
.chip > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
</style>
