<script setup lang="ts">
/** 所有布料纹样、纽扣与皮革的图形定义，整页只渲染一次，其余地方按编号引用。一格布是 20 × 20。 */
import { FABRICS } from './fabrics'
import { LEATHER } from './data'

const cloth = FABRICS.slice(0, LEATHER)
</script>

<template>
  <svg class="fabric-defs" width="0" height="0" aria-hidden="true">
    <defs>
      <pattern v-for="(b, i) in cloth" :id="`pw-f${i}`" :key="i" :width="b.weave === 'stripe' || b.weave === 'gingham' || b.weave === 'scale' || b.weave === 'cross' ? 10 : 20" :height="b.weave === 'stripe' || b.weave === 'gingham' || b.weave === 'cross' || b.weave === 'zigzag' ? 10 : 20" patternUnits="userSpaceOnUse">
        <rect width="20" height="20" :fill="b.base" />
        <template v-if="b.weave === 'gingham'"><path d="M0 0h5v10H0ZM0 0h10v5H0Z" :fill="b.ink" fill-opacity=".42" /><path d="M0 0h5v5H0Z" :fill="b.ink" fill-opacity=".5" /></template>
        <template v-else-if="b.weave === 'stripe'"><path d="M1.5 0h3v10h-3Z" :fill="b.ink" /><path d="M7 0h1.2v10H7Z" :fill="b.spark" /></template>
        <g v-else-if="b.weave === 'dot'" :fill="b.ink"><circle cx="5" cy="5" r="2.3" /><circle cx="15" cy="15" r="2.3" /><g :fill="b.spark"><circle cx="15" cy="5" r="1" /><circle cx="5" cy="15" r="1" /></g></g>
        <template v-else-if="b.weave === 'floral'">
          <g :fill="b.ink"><g v-for="(p, k) in [[5.5, 6], [15, 15.5]]" :key="k" :transform="`translate(${p[0]} ${p[1]})`"><circle v-for="a in 5" :key="a" r="1.7" :transform="`rotate(${a * 72 + k * 30}) translate(0 -2.2)`" /></g></g>
          <g :fill="b.spark"><circle cx="5.5" cy="6" r="1.3" /><circle cx="15" cy="15.5" r="1.3" /><circle cx="15" cy="5" r=".9" /><circle cx="5" cy="16" r=".9" /></g>
        </template>
        <g v-else-if="b.weave === 'herring'" fill="none" :stroke="b.ink" stroke-width="1.3"><path v-for="y in [-10, -5, 0, 5, 10, 15, 20]" :key="y" :d="`M0 ${y}l5 5M5 ${y + 5}l5 -5M10 ${y}l5 5M15 ${y + 5}l5 -5`" /></g>
        <template v-else-if="b.weave === 'plaid'"><path d="M3 0h6v20H3ZM0 3h20v6H0Z" :fill="b.ink" fill-opacity=".5" /><path d="M14.5 0v20M0 14.5h20" :stroke="b.spark" stroke-width="1.2" /><path d="M6 0v20M0 6h20" :stroke="b.spark" stroke-width=".6" stroke-opacity=".7" /></template>
        <g v-else-if="b.weave === 'zigzag'" fill="none" stroke-width="2"><path d="M-1 4.5 5 1l5 3.5L15 1l6 3.5" :stroke="b.ink" /><path d="M-1 9.5 5 6l5 3.5L15 6l6 3.5" :stroke="b.spark" stroke-width="1" /></g>
        <template v-else-if="b.weave === 'star'"><g :fill="b.ink"><path d="M5.5 2l1 2.7 2.8.1-2.2 1.8.8 2.7-2.4-1.5-2.3 1.5.7-2.7L1.7 4.8l2.8-.1Z" /><path d="M15.5 12l.8 2.2 2.3.1-1.8 1.4.6 2.2-1.9-1.2-1.9 1.2.6-2.2-1.8-1.4 2.3-.1Z" /></g><g :fill="b.spark"><circle cx="15" cy="5" r=".9" /><circle cx="5" cy="15" r=".9" /></g></template>
        <g v-else-if="b.weave === 'leaf'" :fill="b.ink"><path d="M2 9C2 4 5 1.5 9 1.5 9 6.5 6.5 9 2 9ZM11 18.5c0-5 3-7.5 7-7.5 0 5-2.5 7.5-7 7.5Z" /><path d="M2 9l5-5.2M11 18.5l5-5.2" fill="none" :stroke="b.base" stroke-width=".7" /><circle cx="14.5" cy="5" r="1" /><circle cx="4.5" cy="15" r="1" /></g>
        <path v-else-if="b.weave === 'cross'" d="M3 3l4 4M7 3 3 7" fill="none" :stroke="b.ink" stroke-width="1.3" stroke-linecap="round" />
        <g v-else-if="b.weave === 'scale'" fill="none" :stroke="b.ink" stroke-width="1.2"><path d="M0 0a5 5 0 0 0 10 0M-5 5a5 5 0 0 0 10 0M5 5a5 5 0 0 0 10 0M0 10a5 5 0 0 0 10 0M-5 15a5 5 0 0 0 10 0M5 15a5 5 0 0 0 10 0" /><circle cx="5" cy="1.8" r=".7" :fill="b.spark" stroke="none" /><circle cx="5" cy="11.8" r=".7" :fill="b.spark" stroke="none" /></g>
        <template v-else><path d="M10 1 17 10 10 19 3 10Z" :fill="b.ink" /><path d="M0 0 20 20M20 0 0 20" :stroke="b.spark" stroke-width=".8" stroke-dasharray="2 1.33" /></template>
      </pattern>
      <pattern :id="`pw-f${LEATHER}`" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#b87545" /><path d="M1 1.5l1.5.6M4.5 1l1 1M2 5l1.2-.5M5 4.5l1 .8" stroke="#8a5530" stroke-width=".6" stroke-linecap="round" /></pattern>
      <!-- 布面从左上到右下的明暗，让每块布微微鼓起 -->
      <linearGradient id="pw-puff" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffaf0" stop-opacity=".26" /><stop offset=".5" stop-color="#fffaf0" stop-opacity="0" /><stop offset="1" stop-color="#2a1608" stop-opacity=".16" /></linearGradient>
      <!-- 两种木纽扣：缝在布上的是漂白的浅木，当钱用的是打过蜡的金黄木 -->
      <pattern id="pw-pearl" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#fffaf0" /><path d="M0 4q10 3 20-1M0 10.500q9 2 20 0M0 16q11-2 20 1" fill="none" stroke="#e3d3b2" stroke-width="1" /></pattern>
      <pattern id="pw-amber" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#eebb58" /><path d="M0 4q10 3 20-1M0 10.500q9 2 20 0M0 16q11-2 20 1" fill="none" stroke="#d0912f" stroke-width="1.200" /></pattern>
      <symbol v-for="[id, fill, rim, hole] in [['pw-sewn', 'url(#pw-pearl)', '#a8936c', '#4a3a28'], ['pw-coin', 'url(#pw-amber)', '#8f5c0d', '#4a2c0d']]" :id="id" :key="id" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="9.2" :fill="fill" stroke="#211b16" stroke-width="1.5" /><circle cx="10" cy="10" r="6.200" fill="none" :stroke="rim" stroke-width="1.100" />
        <g :fill="hole"><circle cx="7.8" cy="7.8" r="1.25" /><circle cx="12.2" cy="7.8" r="1.25" /><circle cx="7.8" cy="12.2" r="1.25" /><circle cx="12.2" cy="12.2" r="1.25" /></g>
      </symbol>
    </defs>
  </svg>
</template>

<style scoped>
.fabric-defs { position: absolute; width: 0; height: 0; }
</style>
