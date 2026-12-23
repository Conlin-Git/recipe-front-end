<script setup lang="ts">
/** 五种资源的小图标，24 × 24。5 表示任意资源（港口用）。 */
defineProps<{ res: number }>()
</script>

<template>
  <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <g v-if="res === 0" fill="#cf6238" stroke="#7e3115" stroke-width="1.200"><path d="M3 14H11V19H3ZM12 14H21V19H12ZM7 8.500H16V13.500H7Z" /></g>
    <g v-else-if="res === 1" stroke="#4d2f16" stroke-width="1.200"><path d="M5 9.500 17 5A4 4 0 0 1 20 12L8 17Z" fill="#9a6837" /><ellipse cx="6.500" cy="13.200" rx="3.600" ry="4.200" fill="#e2bd86" /><ellipse cx="6.500" cy="13.200" rx="1.500" ry="1.900" fill="none" /></g>
    <g v-else-if="res === 2" stroke="#8b8574" stroke-width="1.100"><path d="M6.500 17A3.800 3.800 0 0 1 4 10.500 4 4 0 0 1 9 6.500 4.500 4.500 0 0 1 16 7 4 4 0 0 1 20 11.500 3.700 3.700 0 0 1 17 17.500 4 4 0 0 1 11.500 18 3.500 3.500 0 0 1 6.500 17Z" fill="#fffaf0" /><path d="M9 12A2.300 2.300 0 0 1 13 11.500M13 14.500A2 2 0 0 1 16.500 13.500" fill="none" /></g>
    <g v-else-if="res === 3" stroke="#8d5f08" stroke-width="1"><path d="M12 21V8" fill="none" stroke-width="1.500" /><path d="M12 7C10 5 10.500 3 12 2 13.500 3 14 5 12 7ZM12 11C9 11 7.500 9 7.500 7 10 7 12 8.500 12 11ZM12 11C15 11 16.500 9 16.500 7 14 7 12 8.500 12 11ZM12 15.500C9 15.500 7 13.500 7 11.500 9.500 11.500 12 13 12 15.500ZM12 15.500C15 15.500 17 13.500 17 11.500 14.500 11.500 12 13 12 15.500Z" fill="#f2c13e" /></g>
    <g v-else-if="res === 4" stroke="#3f4a59" stroke-width="1.100"><path d="M4 17 7 8 13 4 19 9 20 17 13 20Z" fill="#9aa7b8" /><path d="M7 8 12 11 19 9M12 11 13 20" fill="none" /><path d="M12 11 7 8 13 4Z" fill="#ccd5e0" /></g>
    <g v-else><circle cx="12" cy="12" r="8" fill="#fff" stroke="#46525f" stroke-width="1.500" /><path d="M9.500 10A2.500 2.500 0 1 1 12 12.500V14M12 16.500V16.600" fill="none" stroke="#46525f" stroke-width="1.800" /></g>
  </svg>
</template>

<style scoped>.glyph { width: 100%; height: 100%; }</style>
