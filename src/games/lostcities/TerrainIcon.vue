<script setup lang="ts">
/** 五种地貌的小图标，形状各不相同，不靠颜色也能分清：沙丘落日、海浪、树叶、喷发的火山、雪花 */
defineProps<{ color: number }>()
</script>

<template>
  <svg class="terrain-icon" viewBox="0 0 24 24" aria-hidden="true">
    <g v-if="color === 0" fill="currentColor"><circle cx="16.500" cy="7" r="3.800" /><path d="M1 20.500 9 8.500l4.600 6.800 2.400-3 7 8.200Z" /></g>
    <g v-else-if="color === 1" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M2 6.500c3.300-3 5.300-3 8 0s5.300 3 8 0c1.500-1.500 2.600-2 4-2M2 13c3.300-3 5.300-3 8 0s5.300 3 8 0c1.500-1.500 2.600-2 4-2M2 19.500c3.300-3 5.300-3 8 0s5.300 3 8 0c1.500-1.500 2.600-2 4-2" /></g>
    <g v-else-if="color === 2"><path d="M21.500 2.500C9 2 2.500 7.500 3.500 17.500 14 20 21.500 14 21.500 2.500Z" fill="currentColor" /><path d="M2.500 22C5.500 15.500 10 10.500 16 7.500" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" /></g>
    <g v-else-if="color === 3" fill="currentColor"><path d="M1.500 21.500 8.800 10h6.400l7.300 11.500Z" /><circle cx="12" cy="5.800" r="2.300" /><circle cx="6.800" cy="4.600" r="1.700" /><circle cx="17.200" cy="4.200" r="1.700" /></g>
    <g v-else fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"><path d="M12 2v20M3.300 7l17.400 10M3.300 17 20.700 7M9 3.800l3 2.800 3-2.800M9 20.200l3-2.800 3 2.800" /></g>
  </svg>
</template>

<style scoped>
.terrain-icon { display: block; flex: none; width: 1em; height: 1em; }
</style>
