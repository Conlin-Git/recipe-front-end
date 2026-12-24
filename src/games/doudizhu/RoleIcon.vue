<script setup lang="ts">
/** 身份小图标：地主戴小王冠，农民戴竹斗笠。 */
defineProps<{ landlord: boolean }>()
</script>

<template>
  <svg class="role-icon" viewBox="0 0 24 24" stroke="#211b16" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <template v-if="landlord">
      <path d="M4.900 19.600 2.900 8.300l5.300 3.900L12 4.900l3.800 7.300 5.300-3.900-2 11.300c-4.600 1.300-9.600 1.300-14.200 0Z" fill="#f6d365" />
      <path d="M4.200 15.600c5 1.500 10.600 1.500 15.600 0l-.700 4c-4.600 1.300-9.600 1.300-14.200 0Z" fill="#d99b2f" />
      <g fill="#d94a2b" stroke-width="1.200"><circle cx="2.900" cy="7.700" r="1.500" /><circle cx="12" cy="4.200" r="1.700" /><circle cx="21.100" cy="7.700" r="1.500" /><path d="M12 15.900l1.500 1.700-1.500 1.700-1.500-1.700Z" fill="#2d7353" stroke-width=".900" /></g>
    </template>
    <template v-else>
      <path d="M7.300 18.200c.700 2.700 2.400 4.100 4.700 4.100s4-1.400 4.700-4.100" fill="none" stroke="#2d7353" stroke-width="1.700" />
      <path d="M1.300 16.700C5.800 13.600 9.400 8.700 11.200 4.300c.400-.800 1.200-.800 1.600 0 1.800 4.400 5.400 9.300 9.900 12.400-3.600 3.300-17.800 3.300-21.400 0Z" fill="#ecc27f" />
      <path d="M12 4.800C10.800 10 9.300 14.700 7.600 18.500M12 4.800c1.200 5.200 2.700 9.900 4.400 13.700M8.200 10.300c2.500 1.100 5.100 1.100 7.600 0M4.900 14.200c4.600 1.900 9.600 1.900 14.200 0" fill="none" stroke="#8c6239" stroke-width=".900" />
      <path d="M1.300 16.700C5.800 13.600 9.400 8.700 11.200 4.300c.400-.800 1.200-.800 1.600 0 1.800 4.400 5.400 9.300 9.900 12.400-3.600 3.300-17.800 3.300-21.400 0Z" fill="none" />
    </template>
  </svg>
</template>

<style scoped>
.role-icon { flex: none; width: 1em; height: 1em; }
</style>
