<script setup lang="ts">
/** 高度很矮时（手机横屏复盘）的牌桌：三家并排，牌都用小牌条，保证看得清局面。 */
import MiniCards from './MiniCards.vue'
import RoleIcon from './RoleIcon.vue'
import { type DdzState, deciding } from './rules'

defineProps<{ s: DdzState; order: number[]; nameOf: (seat: number) => string; said: (seat: number) => string; tip: string }>()
</script>

<template>
  <div class="compact">
    <section v-for="seat in order" :key="seat" :class="{ on: s.turn === seat && (s.phase === 'play' || s.phase === 'bid') || deciding(s).includes(seat) }">
      <p><RoleIcon v-if="s.landlord !== null" :landlord="seat === s.landlord" /><b>{{ nameOf(seat) }}</b><span class="num">{{ s.counts[seat] }} 张</span></p>
      <p class="laid"><em>{{ s.phase === 'bid' ? '叫牌' : s.phase === 'double' ? '加倍' : '出' }}</em><MiniCards v-if="s.table[seat]?.cards.length" :cards="s.table[seat]!.cards" /><span v-else>{{ said(seat) || '—' }}</span></p>
      <MiniCards v-if="s.hands[seat]!.length" class="own" :cards="s.hands[seat]!" />
    </section>
    <footer>{{ tip }}</footer>
  </div>
</template>

<style scoped>
.compact { display: grid; grid-template: minmax(0, 1fr) auto / repeat(3, minmax(0, 1fr)); gap: 3px 6px; height: 100%; padding: 2px 8px; }
section { display: grid; align-content: start; gap: 3px; min-width: 0; padding: 3px 8px; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); } .on { border-color: var(--accent); }
p { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 12px; line-height: 1.4; } p b { flex: 1; overflow: hidden; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; } p svg { font-size: 16px; }
.laid { min-height: 22px; } em { flex: none; font-size: 11px; font-style: normal; } .own { gap: 1px; opacity: .85; } .own :deep(i) { width: 15px; height: 18px; font-size: 11px; }
footer { grid-column: 1 / -1; overflow: hidden; color: var(--text-h); font-size: 12px; line-height: 1.4; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
</style>
