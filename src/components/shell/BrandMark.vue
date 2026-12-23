<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 28 })
</script>

<template><span class="mark" :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.46}px` }" aria-hidden="true">福</span></template>

<style scoped>
.mark { flex: none; display: grid; place-items: center; border-radius: 28%; background: var(--brand-grad); color: #fff; font-weight: 700; line-height: 1; box-shadow: 0 4px 10px -3px rgba(79, 70, 229, .55), inset 0 1px 0 #ffffff40; user-select: none; }
</style>
