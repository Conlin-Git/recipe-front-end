<script setup lang="ts">
/** 皇家筹码：黄铜烤漆的圆片，一圈朱砂嵌齿，底边露出厚度。尺寸跟随 size。 */
withDefaults(defineProps<{ size?: number }>(), { size: 14 })
</script>

<template>
  <svg class="royal-chip" viewBox="0 0 24 24" :width="size" :height="size" aria-hidden="true">
    <ellipse cx="12" cy="13.4" rx="10.6" ry="9.8" fill="#8f5c0d" stroke="#211b16" stroke-width="1.6" /><ellipse cx="12" cy="11" rx="10.6" ry="9.8" fill="#e9b13c" stroke="#211b16" stroke-width="1.6" />
    <ellipse cx="12" cy="11" rx="8.4" ry="7.7" fill="none" stroke="#a63218" stroke-width="2.4" stroke-dasharray="3.300 3.100" /><ellipse cx="12" cy="11" rx="5.600" ry="5.100" fill="#f6d365" stroke="#8f5c0d" stroke-width="1" />
    <path d="m12 7.600 1.100 2.300 2.500.300-1.800 1.700.500 2.500-2.300-1.200-2.300 1.200.500-2.500-1.800-1.700 2.500-.300Z" fill="#a63218" />
  </svg>
</template>

<style scoped>
.royal-chip { flex: none; display: block; }
</style>
