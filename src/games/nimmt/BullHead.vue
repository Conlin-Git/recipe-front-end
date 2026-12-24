<script setup lang="ts">
/** 牌面上的大牛头：棕色墨线手绘，和 art.ts 的剪影同一套坐标，放在外层的 <svg> 里用。 */
defineProps<{ tone: { bull: string; line: string; light: string } }>()
</script>

<template>
  <g :stroke="tone.line" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round">
    <path d="M-17-4C-24 1-34 0-40-7C-35-14-25-16-17-11ZM17-11C25-16 35-14 40-7C34 0 24 1 17-4Z" :fill="tone.bull" />
    <path d="M-13-15C-31-13-45-24-41-44C-35-33-26-29-13-29ZM13-15C31-13 45-24 41-44C35-33 26-29 13-29Z" :fill="tone.light" />
    <path d="M-30-23.500l3-6M-22-20.500l1-8M30-23.500l-3-6M22-20.500l-1-8" fill="none" stroke-width="1.500" />
    <path d="M-18-27C-8-30 8-30 18-27C24-10 20 8 15 22C13 34 7 40 0 40C-7 40-13 34-15 22C-20 8-24-10-18-27Z" :fill="tone.bull" />
    <path d="M-9-28C-7-20-3-18 0-22C3-18 7-20 9-28" fill="none" />
    <ellipse cy="28" rx="15.500" ry="10.500" :fill="tone.light" />
    <path d="M-14-13l8 3M14-13l-8 3M-4 35q4 2 8 0" fill="none" />
    <g :fill="tone.line" stroke="none"><circle cx="-9" cy="-4" r="3" /><circle cx="9" cy="-4" r="3" /><circle cx="-5.500" cy="27" r="2.300" /><circle cx="5.500" cy="27" r="2.300" /></g>
  </g>
</template>
