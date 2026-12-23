<script setup lang="ts">
/** 牛头图标：实心剪影，颜色跟随文字。放在 SVG 里用 BULL 路径，单独当图标用这个组件。 */
import { BULL } from './art'
</script>

<template><svg class="bull" viewBox="-46 -46 92 92" aria-hidden="true"><path :d="BULL" /></svg></template>

<style scoped>
.bull { flex: none; width: 1em; height: 1em; fill: currentColor; }
</style>
