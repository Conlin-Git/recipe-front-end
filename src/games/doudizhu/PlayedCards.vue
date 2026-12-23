<script setup lang="ts">
/** 桌上的一手牌：叠放，太长就分行；主体和带的牌之间留一道缝。 */
import { computed } from 'vue'
import PlayingCard from '../shared/PlayingCard.vue'
import { type Combo, rankOf, wingOf } from './combos'

const props = withDefaults(defineProps<{ cards: string[]; combo?: Combo | null; per?: number }>(), { per: 10 })
/** 主体有几张；带的牌从这里开始 */
const body = computed(() => { const c = props.combo; return c && wingOf(c.kind) ? props.cards.filter((card) => rankOf(card) <= c.rank && rankOf(card) > c.rank - c.len).length : 0 })
const rows = computed(() => {
  const n = props.cards.length, count = Math.ceil(n / props.per), each = Math.ceil(n / Math.max(1, count))
  return Array.from({ length: count }, (_, r) => props.cards.slice(r * each, (r + 1) * each).map((card, i) => ({ card, i: r * each + i })))
})
</script>

<template>
  <span class="played">
    <span v-for="(row, r) in rows" :key="r" class="line"><span v-for="{ card, i } in row" :key="card" class="one" :class="{ gap: body > 0 && i === body }" :style="{ '--i': i }"><PlayingCard :card="card" /></span></span>
  </span>
</template>

<style scoped>
.played { --w: var(--laid, 42px); display: grid; justify-items: center; }
.line { display: flex; } .line + .line { margin-top: calc(var(--w) * var(--tuck, -.72)); }
.one { flex: none; width: var(--w); } .one + .one { margin-left: calc(var(--w) * var(--lap, -.57)); } .one + .gap { margin-left: calc(var(--w) * -.3); }
@media (prefers-reduced-motion: no-preference) { .one { animation: land .26s var(--ease-spring) backwards; animation-delay: calc(var(--i) * 14ms); } }
@keyframes land { from { opacity: 0; transform: translate(var(--from-x, 0), var(--from-y, 0)) scale(1.18); } }
</style>
