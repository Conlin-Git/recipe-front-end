<script setup lang="ts">
/** 食物图标：0 虫、1 种子、2 果、3 鱼、4 鼠、5 虫或种子、-1 任意 */
defineProps<{ food: number }>()
</script>

<template>
  <svg class="food" viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="food === 0"><path d="m19 8.500 1-3M21 9l1.500-2" stroke="#211b16" stroke-width="1.200" stroke-linecap="round" /><path d="M4 15.500c0-4 3-6.500 5-6.500s2.500 2 4.500 2S17 8 19.500 8.500 22 13 20 14.500s-4 .5-6 .5-2.500 3-5.500 3S4 18 4 15.500Z" fill="#94bd62" stroke="#211b16" stroke-width="1.400" stroke-linejoin="round" /><path d="M8 10.500v6M12.500 11.500v4M16.500 9.500v5" stroke="#5c8436" stroke-width="1.300" stroke-linecap="round" /><circle cx="19.500" cy="11" r="1.100" fill="#211b16" /></template>
    <template v-else-if="food === 1"><path d="M12 22.500V8" stroke="#211b16" stroke-width="1.700" stroke-linecap="round" /><g fill="#efbd52" stroke="#211b16" stroke-width="1.200" stroke-linejoin="round"><path d="M12 8c-2-2.500-1.500-5 0-6.500C13.500 3 14 5.500 12 8Z" /><path d="M12 12.500C9 12 7 10 7 7c3 .3 5 2.500 5 5.500ZM12 12.500c3-.5 5-2.500 5-5.500-3 .3-5 2.500-5 5.500ZM12 17.500c-3-.5-5-2.500-5-5.500 3 .3 5 2.500 5 5.500ZM12 17.500c3-.5 5-2.500 5-5.500-3 .3-5 2.500-5 5.500Z" /></g></template>
    <template v-else-if="food === 2"><path d="M12 9c0-3 1.500-5 4.500-6M12 9C11 6 9 4.500 6.500 4.500" stroke="#3f7d54" stroke-width="1.700" fill="none" stroke-linecap="round" /><g stroke="#211b16" stroke-width="1.300"><circle cx="8" cy="13" r="4.200" fill="#d9476a" /><circle cx="15.800" cy="12.500" r="4.200" fill="#e66487" /><circle cx="12" cy="18" r="4.200" fill="#c23a5c" /></g><g fill="#fffdf7" opacity=".7"><circle cx="6.700" cy="11.500" r="1" /><circle cx="14.500" cy="11" r="1" /><circle cx="10.700" cy="16.500" r="1" /></g></template>
    <template v-else-if="food === 3"><path d="M2.500 12C5 7.500 9 6 12.500 6c3 0 5 2 6 4l4-3.500c-1 3.500-1 7.500 0 11l-4-3.500c-1 2-3 4-6 4-3.500 0-7.500-1.500-10-6Z" fill="#6fa3cb" stroke="#211b16" stroke-width="1.400" stroke-linejoin="round" /><path d="M10 7.500c2 2.500 2 6.500 0 9" stroke="#2d6699" stroke-width="1.300" fill="none" stroke-linecap="round" /><circle cx="6.500" cy="11" r="1.200" fill="#211b16" /></template>
    <template v-else-if="food === 4"><path d="M20 16.500c2.500 0 2.500-4 .5-5" stroke="#211b16" stroke-width="1.700" fill="none" stroke-linecap="round" /><g stroke="#211b16" stroke-width="1.400" stroke-linejoin="round"><path d="M3 15.500C3 11.500 6 8.500 11 8.500S20 12 20 17H6c-2 0-3-.5-3-1.500Z" fill="#b8a48f" /><circle cx="9" cy="8.500" r="2.800" fill="#d6c4ae" /></g><circle cx="9" cy="8.500" r="1.200" fill="#e8a9a0" /><circle cx="5.800" cy="13.200" r="1" fill="#211b16" /><circle cx="2.900" cy="15.300" r=".9" fill="#d9705f" /></template>
    <template v-else-if="food === 5"><path d="M20 3 4 21" stroke="#211b16" stroke-opacity=".3" stroke-width="1.200" /><g transform="translate(-1.500 -1.500) scale(.62)"><path d="M4 15.500c0-4 3-6.500 5-6.500s2.500 2 4.500 2S17 8 19.500 8.500 22 13 20 14.500s-4 .5-6 .5-2.500 3-5.500 3S4 18 4 15.500Z" fill="#94bd62" stroke="#211b16" stroke-width="2" /></g><g transform="translate(9.500 8.800) scale(.62)"><path d="M12 22V8" stroke="#211b16" stroke-width="2.400" /><path d="M12 8c-2-2.500-1.500-5 0-6.500C13.500 3 14 5.500 12 8ZM12 13C9 12.500 7 10 7 7c3 .3 5 2.500 5 6Zm0 0c3-.5 5-3 5-6-3 .3-5 2.500-5 6ZM12 18c-3-.5-5-3-5-6 3 .3 5 2.500 5 6Zm0 0c3-.5 5-3 5-6-3 .3-5 2.500-5 6Z" fill="#efbd52" stroke="#211b16" stroke-width="1.700" /></g></template>
    <template v-else><circle cx="12" cy="12" r="8.500" fill="#fdf5e0" stroke="#8c6239" stroke-width="1.600" stroke-dasharray="3.200 2.200" /><path d="M12 7.500v9M8.100 9.800l7.800 4.500M15.900 9.800l-7.800 4.500" stroke="#8c6239" stroke-width="1.800" stroke-linecap="round" /></template>
  </svg>
</template>

<style scoped>
.food { display: block; flex: none; width: var(--food, 20px); height: var(--food, 20px); }
</style>
