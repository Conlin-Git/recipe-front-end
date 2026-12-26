<script setup lang="ts">
import { nameOf } from './rules'
import { faces } from './faces'

defineProps<{ tile: number; ghost?: boolean }>()
</script>

<template>
  <span class="tile" :class="{ wild: ghost }" :title="nameOf(tile)">
    <svg viewBox="0 0 100 136" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">
      <path v-for="(p, i) in faces[tile]" :key="i" :d="p.d" :fill="p.fill" :stroke="p.stroke" :stroke-width="p.width" />
    </svg>
    <b v-if="ghost" class="badge">赖</b>
  </span>
</template>

<style scoped>
.tile { display: block; width: 100%; height: 100%; position: relative; border: 1px solid #594b36; border-radius: 10%; background: linear-gradient(140deg, var(--ivory) 24%, #fff9eb 64%, #f1e8d6); box-shadow: 0 2px 0 var(--ivory-edge), 0 4px 0 #235c45, 0 5px 0 var(--ink); }
svg { display: block; width: 100%; height: 100%; }
.wild { background: #fff0c9; border-color: var(--gold); }
.badge { position: absolute; top: -3px; left: -2px; padding: 2px; background: #b92f26; color: var(--ivory); border-radius: 4px; font-size: 11px; line-height: 1; }
[data-theme='dark'] .tile { filter: brightness(.88); }
</style>
