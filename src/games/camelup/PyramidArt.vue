<script setup lang="ts">
/** 骰子金字塔：shaking 时左右晃，popped 是刚弹出来的骰子。 */
import PipDie from './PipDie.vue'

defineProps<{ shaking: boolean; popped: { camel: number; value: number } | null }>()
</script>

<template>
  <span class="pyramid" :class="{ shaking }">
    <svg class="stone" viewBox="0 0 120 96" aria-hidden="true">
      <ellipse cx="60" cy="90" rx="56" ry="5.6" fill="#211b16" fill-opacity=".18" />
      <path d="M60 5 114 88H6Z" fill="#e2b574" /><path d="M60 5 114 88H72Z" fill="#c08848" /><path d="M60 5 6 88H72Z" fill="#f3d39b" />
      <g stroke="#8c6239" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round" fill="none"><path d="M49.6 21H62L71 22.4M39.2 37H64.4L80.8 38.4M28.8 53H67L91.4 54.4M18.4 69H69.4L102 70.4" /><path d="M56 21V37M47 37V53M59 37V53M38 53V69M52 53V69M27 69V88M44 69V88M62 69V88M72 38V54M80 54V70M91 71V88" /></g>
      <path d="M60 5 114 88H6Z" fill="none" stroke="#211b16" stroke-width="2.6" stroke-linejoin="round" />
      <!-- 塔门：骰子从这里弹出来 -->
      <path d="M33 88V73C33 66 38 62 43.4 62S54 66 54 73V88Z" fill="#8c6239" stroke="#211b16" stroke-width="2" /><path d="M37 88V74C37 69.4 40 66 43.4 66S50 69.4 50 74V88Z" fill="#3a281b" />
      <path d="M60 5 53.6 15H65.8Z" fill="#f6d365" stroke="#211b16" stroke-width="2" stroke-linejoin="round" />
    </svg>
    <span v-if="popped" class="popped" data-popped><PipDie :camel="popped.camel" :value="popped.value" /></span>
  </span>
</template>

<style scoped>
.pyramid { position: relative; display: block; aspect-ratio: 120 / 96; transform-origin: 50% 92%; }
.stone { width: 100%; height: 100%; max-width: none; filter: drop-shadow(0 3px 0 #211b1626); }
[data-theme='dark'] .stone { filter: brightness(.88) drop-shadow(0 3px 0 #0b080666); }
.shaking { animation: rattle .42s ease-in-out; }
@keyframes rattle { 15% { transform: rotate(-5deg) translateX(-3px); } 32% { transform: rotate(5deg) translateX(3px); } 50% { transform: rotate(-4deg) translateX(-2px); } 68% { transform: rotate(4deg) translateX(2px); } 85% { transform: rotate(-2deg); } }
.popped { position: absolute; left: 50%; top: 34%; width: 42%; margin-left: -21%; filter: drop-shadow(0 4px 4px #211b1659); animation: burst .4s var(--ease-spring) backwards; }
.popped > * { width: 100%; height: auto; }
@keyframes burst { from { opacity: 0; transform: translate(-30%, 90%) scale(.2) rotate(-140deg); } }
</style>
