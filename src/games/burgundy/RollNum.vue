<script setup lang="ts">
/** 数字跳动：滚动期间放大变色，滚动本身由通用组件负责 */
import RollingNumber from '../../components/ui/RollingNumber.vue'

defineProps<{ value: number }>()
</script>

<template><RollingNumber class="roll" :value="value" /></template>

<style scoped>
.roll { display: inline-block; font-weight: 700; transition: transform .3s var(--ease-spring), color .3s; }
.roll.rolling { color: var(--accent); transform: scale(1.22); }
</style>
