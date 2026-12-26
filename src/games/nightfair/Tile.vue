<script setup lang="ts">
defineProps<{ value: number }>()
</script>
<template>
  <svg
    width="30"
    height="30"
    viewBox="0 0 40 40"
    stroke="#3b3021"
    stroke-width="2.3"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <g v-if="value === 0">
      <path d="M6 13H32V24Q19 41 6 24ZM32 15Q42 16 32 23" fill="#63a77c" />
      <path d="M13 4V9M24 2V8" />
    </g>
    <g v-if="value === 1">
      <path d="M3 16H37Q33 36 20 35Q7 35 3 16Z" fill="#d96a4b" />
      <path d="M3 22H37M12 16L25 2M19 16L34 3" />
    </g>
    <g v-if="value === 2">
      <path d="M18 29 13 38" />
      <circle cx="21" cy="17" r="14" fill="#ff8698" />
      <path d="M19 31Q5 14 20 10Q32 10 25 21Q21 25 20 17" fill="none" />
    </g>
    <g v-if="value === 3">
      <path d="M21 19V38" />
      <path d="M20 8Q30 -3 31 10Q46 18 30 23Q27 36 20 25Q10 35 9 23Q-4 18 9 10Q10 0 20 8" fill="#d992b7" />
      <circle cx="20" cy="17" r="5" fill="#ffd35a" />
    </g>
    <g v-if="value === 4">
      <path d="M20 0V40" />
      <rect x="7" y="6" width="26" height="26" rx="11" fill="#d94a2b" />
      <path d="M20 11 25 19 20 27 15 19Z" fill="#f9cd65" />
    </g>
  </svg>
</template>
