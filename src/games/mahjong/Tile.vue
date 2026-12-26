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
.tile {
  display: block; width: 100%; height: 100%; position: relative;
  border: 1.25px solid #35291f; border-radius: 11% 12% 10% 12%;
  background: linear-gradient(140deg, var(--ivory) 20%, #fffaed 78%, #f4e6c8);
  /* 微信桥只画第一层外投影，竹青底托优先。 */
  box-shadow: 0 4px 0 #428d71, 0 5px 0 var(--ink), inset 0 -2px 0 #edddbc;
}
svg { display: block; width: 100%; height: 100%; }
.wild { background: #ffefc0; border-color: var(--gold); }
.badge { position: absolute; top: -3px; left: -2px; padding: 2px; background: #bb3221; color: var(--ivory); border-radius: 4px 3px; transform: rotate(-5deg); font-size: 11px; line-height: 1; }
[data-theme='dark'] .tile { filter: brightness(.88); }
</style>
