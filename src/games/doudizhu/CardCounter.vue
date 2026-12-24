<script setup lang="ts">
/** 记牌器：每种点数外面还剩几张。只由已经打出的牌和自己的手牌推出来。 */
import { computed } from 'vue'
import { rankName, tally } from './combos'

const props = defineProps<{ cards: string[] }>()
const cells = computed(() => { const count = tally(props.cards); return Array.from({ length: 15 }, (_, i) => 17 - i).map((rank) => ({ rank, name: rank === 17 ? '大' : rank === 16 ? '小' : rankName(rank), full: rankName(rank), left: count[rank]! })) })
</script>

<template>
  <div class="counter" role="table" aria-label="记牌器，外面还剩的牌">
    <span v-for="c in cells" :key="c.rank" role="cell" :class="{ none: !c.left, four: c.left === 4 }" :aria-label="`${c.full} 还剩 ${c.left} 张`"><small>{{ c.name }}</small><b class="num">{{ c.left }}</b></span>
  </div>
</template>

<style scoped>
.counter { display: grid; grid-template-columns: repeat(15, minmax(0, 1fr)); overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); }
span { display: grid; justify-items: center; padding: 2px 0 3px; color: var(--text-h); line-height: 1.35; } span + span { border-left: 1px solid var(--border); }
small { color: var(--text); font-size: 11px; } b { font-size: 13.5px; font-weight: 750; }
.none b { color: var(--text-faint); font-weight: 500; } .four b { color: var(--accent); }
</style>
