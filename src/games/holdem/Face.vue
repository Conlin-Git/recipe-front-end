<script setup lang="ts">
/** 牌桌上的牌：共用扑克牌底子，牌面换成大字版，缩到座位旁边那么小也认得出点数和花色。 */
import { computed } from 'vue'
import { faceOf } from '../shared/cards'
import PlayingCard from '../shared/PlayingCard.vue'

const props = defineProps<{ card?: string | null; /** 组成当前最佳牌型 */ best?: boolean; /** 已弃牌，或没用上 */ faded?: boolean; lift?: boolean }>()
const SHAPE: Record<string, string> = {
  S: 'M12 2C9 7 3 10 3 15a4.500 4.500 0 0 0 7.500 3.300L9 22h6l-1.500-3.700A4.500 4.500 0 0 0 21 15c0-5-6-8-9-13Z',
  H: 'M12 21C5 15 2 11.500 2 8a5 5 0 0 1 10-1.500A5 5 0 0 1 22 8c0 3.500-3 7-10 13Z',
  D: 'M12 1.500 20 12l-8 10.500L4 12Z',
  C: 'M12 2a4.500 4.500 0 0 1 4 6.600A4.500 4.500 0 1 1 13.500 16l1.500 6H9l1.500-6A4.500 4.500 0 1 1 8 8.600 4.500 4.500 0 0 1 12 2Z',
}
const shape = computed(() => (props.card ? SHAPE[props.card[0]!] : ''))
</script>

<template>
  <PlayingCard class="poker-face" :class="{ best, faded }" :card="card" :lift="lift">
    <template v-if="card" #default><b class="pip" :class="{ ten: faceOf(card) === '10' }">{{ faceOf(card) }}</b><svg class="mini" viewBox="0 0 24 24" aria-hidden="true"><path :d="shape" /></svg><svg class="huge" viewBox="0 0 24 24" aria-hidden="true"><path :d="shape" /></svg></template>
  </PlayingCard>
</template>

<style scoped>
.poker-face { transition: filter .25s, box-shadow .25s; }
.pip { position: absolute; left: 8cqw; top: 5cqw; font-size: 50cqw; font-weight: 800; line-height: 1; letter-spacing: -.05em; }
.ten { left: 5cqw; letter-spacing: -.12em; }
svg { position: absolute; fill: var(--ink); }
.mini { left: 9cqw; top: 58cqw; width: 26cqw; height: 26cqw; }
.huge { right: 5cqw; bottom: 6cqw; width: 58cqw; height: 58cqw; }
.poker-face.best { z-index: 1; border-color: var(--brass-dark); box-shadow: 0 0 0 2.5px var(--gold), 0 4px 0 1px var(--paint-gold), 0 0 14px #f6d36580, var(--lift-shadow, 0 0 #0000); }
.poker-face.faded { filter: brightness(.7) saturate(.7); }
</style>
