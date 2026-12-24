<script setup lang="ts">
/** 缩略牌：一小块色块写着数字和地貌图标，用在名牌和小结里 */
import { paint } from './art'
import { cardName, colorOf, isWager, valueOf } from './rules'
import TerrainIcon from './TerrainIcon.vue'

defineProps<{ card: number }>()
</script>

<template><span class="mini-card" :style="paint(colorOf(card))" role="img" :aria-label="cardName(card)"><b>{{ isWager(card) ? '押' : valueOf(card) }}</b><TerrainIcon :color="colorOf(card)" /></span></template>

<style scoped>
.mini-card { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 2px; min-width: 30px; height: 21px; padding: 0 4px; border-radius: 5px; background: var(--tone); box-shadow: inset 0 0 0 1.200px var(--ink); color: var(--tone-ink); font-size: 12px; line-height: 1; }
b { font-weight: 800; } .mini-card svg { font-size: 11px; }
</style>
