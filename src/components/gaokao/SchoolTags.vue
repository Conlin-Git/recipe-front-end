<script setup lang="ts">
defineProps<{ tags: string[] }>()
</script>
<template><span class="tags"><i v-for="t in tags" :key="t" :class="{ strong: t === '985' || t === '211' }">{{ t }}</i></span></template>
<style scoped>
.tags { display: inline-flex; flex-wrap: wrap; gap: 4px; }
i { padding: 0 6px; border-radius: 6px; background: var(--surface-3); color: var(--text); font-size: 11px; font-style: normal; font-weight: 550; line-height: 19px; white-space: nowrap; }
.strong { background: color-mix(in srgb, var(--hue-gaokao) 14%, transparent); color: var(--hue-gaokao); }
</style>
