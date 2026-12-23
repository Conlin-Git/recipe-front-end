<script setup lang="ts">
/** 国王棋：颜色是座位，身上的数字是行动顺序。 */
import { computed } from 'vue'
import { ROYALS } from './theme'

const props = defineProps<{ seat: number; order?: number }>()
const royal = computed(() => ROYALS[props.seat]!)
</script>

<template>
  <svg class="pawn" viewBox="0 0 40 54" aria-hidden="true">
    <ellipse cx="20" cy="51.500" rx="16" ry="2.500" fill="#000" opacity=".28" />
    <path d="M5 51V39.500C5 31 11 27.500 20 27.500S35 31 35 39.500V51Z" :fill="royal.main" :stroke="royal.line" stroke-width="2.200" stroke-linejoin="round" />
    <path d="M9 48.500V40c0-5.500 3-8 7.500-8.800" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round" />
    <circle cx="20" cy="20.500" r="8.500" :fill="royal.main" :stroke="royal.line" stroke-width="2.200" />
    <path d="M10.500 15 8.500 4l6.700 4.500L20 1.500l4.800 7L31.500 4l-2 11Z" fill="url(#kd-gold)" stroke="#6b3f05" stroke-width="1.500" stroke-linejoin="round" />
    <text v-if="order" x="20" y="47" text-anchor="middle" font-size="18" font-weight="800" :fill="royal.line">{{ order }}</text>
  </svg>
</template>

<style scoped>
.pawn { display: block; overflow: visible; }
</style>
