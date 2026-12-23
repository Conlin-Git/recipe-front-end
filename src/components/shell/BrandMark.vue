<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 28 })
</script>

<template>
  <!-- 一只围着围裙的小圆脸：阿福 -->
  <svg class="brand" :width="size" :height="size" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="10" fill="var(--accent)" />
    <circle class="eye" cx="11.5" cy="14" r="2.1" fill="var(--on-accent)" />
    <circle class="eye" cx="20.5" cy="14" r="2.1" fill="var(--on-accent)" />
    <path d="M10.5 20.2c3 3.4 8 3.4 11 0" fill="none" stroke="var(--on-accent)" stroke-width="2.4" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.brand { flex: none; }
.eye { transform-origin: center 14px; animation: blink 5s infinite; }
@keyframes blink { 0%, 96%, 100% { transform: scaleY(1); } 98% { transform: scaleY(.1); } }
</style>
