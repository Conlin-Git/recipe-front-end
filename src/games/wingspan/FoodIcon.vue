<script setup lang="ts">
/** 食物图标：0 虫、1 种子、2 果、3 鱼、4 鼠、5 虫或种子、-1 任意 */
defineProps<{ food: number }>()
</script>

<template>
  <svg class="food" viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="food === 0"><path d="M4 15.500c0-4 3-6.500 5-6.500s2.500 2 4.500 2S17 8 19.500 8.500 22 13 20 14.500s-4 .5-6 .5-2.500 3-5.500 3S4 18 4 15.500Z" fill="#7fae3f" /><path d="M8 10.500v6M12.500 11.500v4M16.500 9.500v5" stroke="#557a24" stroke-width="1.300" /><circle cx="19.500" cy="11" r="1" fill="#22310c" /><path d="m19 8.500 1-3M21 9l1.500-2" stroke="#557a24" stroke-width="1.200" stroke-linecap="round" /></template>
    <template v-else-if="food === 1"><path d="M12 22V8" stroke="#a7772a" stroke-width="1.600" /><g fill="#e0ac3f" stroke="#a7772a" stroke-width=".8"><path d="M12 8c-2-2.500-1.500-5 0-6.500C13.500 3 14 5.500 12 8Z" /><path d="M12 12.500C9 12 7 10 7 7c3 .3 5 2.500 5 5.500ZM12 12.500c3-.5 5-2.500 5-5.500-3 .3-5 2.500-5 5.500ZM12 17.500c-3-.5-5-2.500-5-5.500 3 .3 5 2.500 5 5.500ZM12 17.500c3-.5 5-2.500 5-5.500-3 .3-5 2.500-5 5.500Z" /></g></template>
    <template v-else-if="food === 2"><path d="M12 9c0-3 1.500-5 4.500-6M12 9C11 6 9 4.500 6.500 4.500" stroke="#4f7a3a" stroke-width="1.500" fill="none" stroke-linecap="round" /><circle cx="8" cy="13" r="4.300" fill="#c8375b" /><circle cx="15.500" cy="12.500" r="4.300" fill="#d94c6e" /><circle cx="12" cy="18" r="4.300" fill="#b32a4d" /><g fill="#fff" opacity=".65"><circle cx="6.700" cy="11.500" r="1" /><circle cx="14.200" cy="11" r="1" /><circle cx="10.700" cy="16.500" r="1" /></g></template>
    <template v-else-if="food === 3"><path d="M2.500 12C5 7.500 9 6 12.500 6c3 0 5 2 6 4l4-3.500c-1 3.500-1 7.500 0 11l-4-3.500c-1 2-3 4-6 4-3.500 0-7.500-1.500-10-6Z" fill="#3f8fc4" /><path d="M10 7.500c2 2.500 2 6.500 0 9" stroke="#24628e" stroke-width="1.300" fill="none" /><circle cx="6.500" cy="11" r="1.200" fill="#0c2435" /></template>
    <template v-else-if="food === 4"><path d="M3 15.500C3 11.500 6 8.500 11 8.500S20 12 20 17H6c-2 0-3-.5-3-1.500Z" fill="#9b8b82" /><circle cx="9" cy="8.500" r="2.800" fill="#b8a69c" /><circle cx="9" cy="8.500" r="1.400" fill="#d9a9a2" /><circle cx="5.800" cy="13.200" r="1" fill="#231c19" /><path d="M20 16.500c2.500 0 2.500-4 .5-5" stroke="#c49a91" stroke-width="1.500" fill="none" stroke-linecap="round" /><circle cx="2.900" cy="15.300" r=".9" fill="#c97b74" /></template>
    <template v-else-if="food === 5"><path d="M20 3 4 21" stroke="#0000002e" stroke-width="1.200" /><g transform="translate(-1.500 -1.500) scale(.62)"><path d="M4 15.500c0-4 3-6.500 5-6.500s2.500 2 4.500 2S17 8 19.500 8.500 22 13 20 14.500s-4 .5-6 .5-2.500 3-5.500 3S4 18 4 15.500Z" fill="#7fae3f" stroke="#557a24" /></g><g transform="translate(9.500 8.800) scale(.62)"><path d="M12 22V8" stroke="#a7772a" stroke-width="2" /><path d="M12 8c-2-2.500-1.500-5 0-6.500C13.500 3 14 5.500 12 8ZM12 13C9 12.500 7 10 7 7c3 .3 5 2.500 5 6Zm0 0c3-.5 5-3 5-6-3 .3-5 2.500-5 6ZM12 18c-3-.5-5-3-5-6 3 .3 5 2.500 5 6Zm0 0c3-.5 5-3 5-6-3 .3-5 2.500-5 6Z" fill="#e0ac3f" stroke="#a7772a" /></g></template>
    <template v-else><circle cx="12" cy="12" r="8.500" fill="#f3ecdc" stroke="#8d7d62" stroke-width="1.600" stroke-dasharray="3.200 2.200" /><path d="M12 7.500v9M8.100 9.800l7.800 4.500M15.900 9.800l-7.800 4.500" stroke="#8d7d62" stroke-width="1.800" stroke-linecap="round" /></template>
  </svg>
</template>

<style scoped>
.food { display: block; flex: none; width: var(--food, 20px); height: var(--food, 20px); }
</style>
