<script setup lang="ts">
/** 朱砂方印：微微歪着盖下去的一枚「方」字印。 */
withDefaults(defineProps<{ size?: number }>(), { size: 29 })
</script>

<template><span class="mark" :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.52}px`, '--lift': `${Math.max(2, size * 0.085)}px` }" aria-hidden="true">方</span></template>

<style scoped>
.mark { flex: none; display: grid; place-items: center; border-radius: 28%; background: var(--accent-solid); color: #fffdf7; font-family: var(--serif); font-weight: 700; line-height: 1; box-shadow: 0 var(--lift) 0 var(--accent-dark), inset 0 1px 0 rgba(255, 255, 255, .3); transform: rotate(-4deg); transition: transform .3s var(--ease-spring); user-select: none; }
</style>
