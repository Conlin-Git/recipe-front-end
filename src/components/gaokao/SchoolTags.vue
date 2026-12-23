<script setup lang="ts">
defineProps<{ tags: string[] }>()
</script>
<template><span class="tags"><i v-for="t in tags" :key="t" :class="{ strong: t === '985' || t === '211' }">{{ t }}</i></span></template>
<style scoped>
.tags { display: inline-flex; flex-wrap: wrap; gap: 6px; }
i { padding: 1px 8px; border-radius: 6px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); font-size: 11px; font-style: normal; font-weight: 550; line-height: 18px; white-space: nowrap; }
.strong { border-color: transparent; background: var(--accent-bg); color: var(--accent); }
</style>
