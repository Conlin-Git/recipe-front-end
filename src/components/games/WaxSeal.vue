<script setup lang="ts">
/** 火漆印的矢量版，和邀请海报上盖的是同一枚。 */
import { WAX } from '../../utils/waxSeal'
</script>

<template>
  <svg viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><path v-for="(l, i) in WAX" :key="i" :d="l.d" :fill="l.fill ?? 'none'" :stroke="l.stroke" :stroke-width="l.width" :opacity="l.opacity" :transform="l.dy ? `translate(0 ${l.dy})` : undefined" /></svg>
</template>

<style scoped>
svg { display: block; overflow: visible; }
</style>
