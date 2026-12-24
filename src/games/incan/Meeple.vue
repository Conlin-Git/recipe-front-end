<script lang="ts">
/** 每个座位的木作颜色，色相次序沿用旧版；紫、橙、青、粉特意拉开明度，火光下的深褐石洞和浅色面板上都分得清 */
export const TINT = ['#d94a2b', '#2d6699', '#3f8f63', '#f0c04e', '#8a5a7c', '#e8935a', '#6fbdb4', '#f0a3b8'] as const
</script>

<script setup lang="ts">
/** 探险队员，尺寸由外面的 --meeple 决定 */
defineProps<{ seat: number }>()
const BODY = 'M12 2.2a4 4 0 0 1 3.9 4.9c2.8.9 6.1 2.3 6.1 4.4 0 1.4-1.6 1.8-3 1.8h-1.9c.5 2.6 2 5 3.3 6.9.5.8 0 1.5-.9 1.5h-4.6c-.7 0-1-.4-1.3-1L12 17.5l-1.6 3.2c-.3.6-.6 1-1.3 1H4.5c-.9 0-1.4-.7-.9-1.5 1.3-1.9 2.8-4.3 3.3-6.9H5c-1.4 0-3-.4-3-1.8 0-2.1 3.3-3.5 6.1-4.4A4 4 0 0 1 12 2.2Z'
</script>

<template>
  <svg class="meeple" viewBox="0 0 24 24" aria-hidden="true">
    <!-- 最外一圈象牙色留边：深色的木偶站在暗洞里也不会糊掉 -->
    <path :d="BODY" fill="none" stroke="#fffdf7" stroke-opacity=".8" stroke-width="3.8" stroke-linejoin="round" />
    <path :d="BODY" :fill="TINT[seat % TINT.length]" stroke="#211b16" stroke-width="1.7" stroke-linejoin="round" />
    <path d="M10 4.6a2.4 2.4 0 0 1 2-1.2" fill="none" stroke="#fffdf7" stroke-opacity=".75" stroke-width="1.3" stroke-linecap="round" />
  </svg>
</template>

<style scoped>
.meeple { flex: none; width: var(--meeple, 20px); height: var(--meeple, 20px); }
</style>
