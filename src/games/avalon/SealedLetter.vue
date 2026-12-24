<script setup lang="ts">
/**
 * 任务牌：盖着时是一封火漆封缄的羊皮信，翻开后信纸顶边还留着撕破的火漆。只画图，翻牌动画由外面的 .flip / .body 负责。
 * 封面不带任何和内容有关的差别，免得从背面看出成败。铺满父元素。
 */
withDefaults(defineProps<{ torn?: boolean }>(), { torn: false })
</script>

<template>
  <svg v-if="torn" class="letter torn" viewBox="0 0 50 70" preserveAspectRatio="none" aria-hidden="true">
    <path d="M14.500 0h21c.5 4-1.500 7.500-4.500 9.500l-2.500-3-2 5-3-4-2.500 4-2-3.500c-3-2-4.500-5-4.500-8Z" fill="#b53a1d" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" />
    <path d="M18 1.500c.2 2 1 3.600 2.200 4.800" fill="none" stroke="#ef9a7c" stroke-width="1.200" stroke-linecap="round" />
  </svg>
  <svg v-else class="letter" viewBox="0 0 50 70" preserveAspectRatio="none" aria-hidden="true">
    <rect width="50" height="70" fill="#f8ebcb" /><path d="M0 0l25 37L50 0" fill="#fdf5e0" stroke="#8c6239" stroke-width="1.200" stroke-linejoin="round" /><path d="M0 70l19-28M50 70 31 42" fill="none" stroke="#8c6239" stroke-width="1" stroke-opacity=".6" />
    <g class="wax wax-l"><path d="M25 26.500c-3-1.500-5.500-.5-7 1.500-2.500.5-4 3-3.500 5.500-1.500 2-1.500 4.500.5 6.500 0 3 2 5 4.500 5 1.500 1.500 3.500 2 5.500 1.500l-1.500-5 2-4-1.500-4.500Z" fill="#c23f22" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" /></g>
    <g class="wax wax-r"><path d="M25 26.500c3-1.500 5.500-.5 7 1.500 2.500.5 4 3 3.500 5.500 1.500 2 1.500 4.500-.5 6.500 0 3-2 5-4.500 5-1.500 1.500-3.500 2-5.500 1.500l-1.500-5 2-4-1.500-4.500Z" fill="#b53a1d" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round" /></g>
    <g class="wax crest" fill="none" stroke="#f9d9a8" stroke-width="1.300" stroke-linecap="round" stroke-linejoin="round"><path d="M25 30.500v11M21.500 33.500h7" /><path d="M20 30.500l1.500-1.500" stroke="#ef9a7c" /></g>
  </svg>
</template>

<style scoped>
.letter { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; pointer-events: none; }
/* 撕开的火漆分成两半，跟外面翻牌同一段时间走开 */
.wax { transition: transform .42s var(--ease-out), opacity .2s; }
</style>
