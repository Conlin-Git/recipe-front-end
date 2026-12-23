<script setup lang="ts">
import type { Component } from 'vue'
defineProps<{ icon?: Component; title: string; description?: string }>()
</script>

<template>
  <div class="empty">
    <span v-if="icon" class="mark"><component :is="icon" :size="26" :stroke-width="1.6" /></span>
    <strong>{{ title }}</strong>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </div>
</template>

<style scoped>
.empty { display: grid; justify-items: center; padding: 52px 24px; text-align: center; }
.mark { display: grid; place-items: center; width: 56px; height: 56px; margin-bottom: 14px; border-radius: 18px; background: var(--surface-3); color: var(--text); }
strong { color: var(--text-h); font-size: 17px; }
p { max-width: 44ch; margin-top: 8px; font-size: 14px; }
.actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-top: 24px; }
</style>
