<script lang="ts">
/** 每个座位的队员颜色：深色山洞和浅色面板上都分得清 */
export const TINT = ['#e2574c', '#3f8be0', '#3da866', '#e3b023', '#9468d0', '#ea853c', '#27a9ae', '#dc6fa6'] as const
</script>

<script setup lang="ts">
/** 探险队员，尺寸由外面的 --meeple 决定 */
defineProps<{ seat: number }>()
</script>

<template>
  <svg class="meeple" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.2a4 4 0 0 1 3.9 4.9c2.8.9 6.1 2.3 6.1 4.4 0 1.4-1.6 1.8-3 1.8h-1.9c.5 2.6 2 5 3.3 6.9.5.8 0 1.5-.9 1.5h-4.6c-.7 0-1-.4-1.3-1L12 17.5l-1.6 3.2c-.3.6-.6 1-1.3 1H4.5c-.9 0-1.4-.7-.9-1.5 1.3-1.9 2.8-4.3 3.3-6.9H5c-1.4 0-3-.4-3-1.8 0-2.1 3.3-3.5 6.1-4.4A4 4 0 0 1 12 2.2Z" :fill="TINT[seat % TINT.length]" stroke="#1d1610" stroke-opacity=".7" stroke-width="1.2" stroke-linejoin="round" />
    <path d="M10 4.6a2.4 2.4 0 0 1 2-1.2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.meeple { flex: none; width: var(--meeple, 20px); height: var(--meeple, 20px); }
</style>
