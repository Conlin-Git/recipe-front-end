<script setup lang="ts">
/** 巢型图标 */
import type { Nest } from './data'

defineProps<{ nest: Nest }>()
</script>

<template>
  <svg class="nest" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <template v-if="nest === 'bowl'"><path d="M3 10h18c0 6-4 10-9 10s-9-4-9-10Z" fill="#b98a52" stroke="#7c5527" stroke-width="1.600" /><path d="M6 14c4 2 8 2 12 0M8 17c3 1 5 1 8 0" stroke="#7c5527" stroke-width="1.300" /></template>
    <template v-else-if="nest === 'hole'"><path d="M6 2h12v20H6Z" fill="#a77b4d" stroke="#6b4a26" stroke-width="1.600" /><circle cx="12" cy="11" r="4" fill="#33220f" /><path d="M8.500 4v3M15.500 16v4" stroke="#6b4a26" stroke-width="1.300" /></template>
    <template v-else-if="nest === 'ground'"><path d="M2 19h20" stroke="#6d7a35" stroke-width="2" /><path d="M5 18c1-4 4-6 7-6s6 2 7 6Z" fill="#c4a968" stroke="#7e6830" stroke-width="1.500" /><path d="M4 18 2.500 10M7 13 6 6M17 13l1.500-7M20 18l1.500-8" stroke="#7f9440" stroke-width="1.700" /></template>
    <template v-else-if="nest === 'deck'"><path d="M2 12h20M4 15.500h16M7 19h10" stroke="#7c5527" stroke-width="2.600" /><path d="m3 9 7 3M21 8.500 13 12M9 7l3 5" stroke="#a77b4d" stroke-width="1.900" /></template>
    <template v-else><path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100L7.300 14 2.500 9.400l6.600-.9Z" fill="#e7b93f" stroke="#99731a" stroke-width="1.500" /></template>
  </svg>
</template>

<style scoped>
.nest { display: block; flex: none; width: var(--nest, 18px); height: var(--nest, 18px); }
</style>
