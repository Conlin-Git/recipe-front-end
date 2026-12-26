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
      <path d="M13 14L7 9V2M7 7L2 5M27 14L33 9V2M33 7L38 5" fill="none" />
      <path d="M6 13Q20 8 34 13L27 34H13Z" fill="#d18b51" />
      <path d="M14 20V22M26 20V22M18 29H22" />
    </g>
    <g v-if="value === 4">
      <path d="M6 30Q3 6 22 6Q31 6 33 18L38 22H31Q28 37 6 30Z" fill="#ffc764" />
      <circle cx="24" cy="14" r="2" />
      <path d="M5 15L22 23 3 29Z" fill="#5b789a" />
    </g>
    <g v-if="value === 5">
      <path d="M10 19Q1 -3 12 3L19 15H21L28 3Q40 -3 30 19Q42 36 20 36Q-2 36 10 19Z" fill="#fff6df" />
      <path d="M13 24V26M27 24V26M18 29H22" />
    </g>
  </svg>
</template>
