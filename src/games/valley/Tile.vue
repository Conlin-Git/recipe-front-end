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
      <path d="M3 14Q11 5 20 14T37 14M3 23Q11 14 20 23T37 23M3 32Q11 23 20 32T37 32" fill="none" stroke="#24567d" />
    </g>
    <g v-if="value === 1">
      <path d="M20 7V37" />
      <path d="M20 2L5 24H12L3 32H37L28 24H35Z" fill="#4f9665" />
    </g>
    <g v-if="value === 2"><path d="M20 35Q4 34 3 13Q16 13 20 26Q22 7 36 7Q36 32 20 35Z" fill="#a4c559" /></g>
    <g v-if="value === 3">
      <path d="M6 12Q19 4 34 12V31Q20 38 6 31Z" fill="#d99d57" />
      <ellipse cx="20" cy="12" rx="14" ry="6" fill="#ffe4af" />
      <path d="M15 11Q24 8 25 13M14 21V30M26 25V32" fill="none" />
    </g>
    <g v-if="value === 4">
      <path d="M2 34L16 4L24 19L30 12L39 34Z" fill="#93aabc" />
      <path d="M10 17L16 4L23 17L16 14Z" fill="#fffaed" />
    </g>
    <g v-if="value === 5">
      <path d="M7 16V34H33V16Z" fill="#fff5d7" />
      <path d="M2 18L20 3L38 18ZM16 34V24H24V34" fill="#dd5737" />
    </g>
  </svg>
</template>
