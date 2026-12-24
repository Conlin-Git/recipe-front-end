<script setup lang="ts">
/** 国王棋：颜色是座位，身上的数字是行动顺序。 */
import { computed } from 'vue'
import { ROYALS } from './theme'

const props = defineProps<{ seat: number; order?: number }>()
const royal = computed(() => ROYALS[props.seat]!)
</script>

<template>
  <svg class="pawn" viewBox="0 0 40 54" aria-hidden="true">
    <ellipse cx="20" cy="51.500" rx="17" ry="2.500" fill="#211b16" opacity=".32" />
    <!-- 外圈一道象牙色，深色棋子站在森林和矿山上也看得出轮廓 -->
    <g fill="none" stroke="#fffdf7" stroke-width="5.600" stroke-linejoin="round"><path d="M5 51V39.500C5 31 11 27.500 20 27.500S35 31 35 39.500V51Z" /><circle cx="20" cy="20.500" r="8.500" /><path d="M10.500 15 8.500 4l6.700 4.500L20 1.500l4.800 7L31.500 4l-2 11Z" /></g>
    <g stroke="#211b16" stroke-width="2" stroke-linejoin="round"><path d="M5 51V39.500C5 31 11 27.500 20 27.500S35 31 35 39.500V51Z" :fill="royal.main" /><path d="M6 46.500H34V50H6Z" :fill="royal.dark" stroke="none" /><circle cx="20" cy="20.500" r="8.500" :fill="royal.main" /></g>
    <path d="M9 45V40c0-5.500 3-8 7.500-8.800" fill="none" stroke="#fffdf7" stroke-opacity=".5" stroke-width="2" stroke-linecap="round" />
    <path d="M10.500 15 8.500 4l6.700 4.500L20 1.500l4.800 7L31.500 4l-2 11Z" fill="url(#kd-gold)" stroke="#211b16" stroke-width="1.700" stroke-linejoin="round" />
    <text v-if="order" x="20" y="47" text-anchor="middle" font-size="18" font-weight="800" :fill="royal.line">{{ order }}</text>
  </svg>
</template>

<style scoped>
.pawn { display: block; overflow: visible; }
</style>
