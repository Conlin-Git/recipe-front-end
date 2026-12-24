<script setup lang="ts">
/** 一张建筑：上半截是颜色和效果，被压住时也看得见；下半截写造价和连锁。尺寸由外面的 --w / --h 决定。 */
import { computed } from 'vue'
import { cardOf } from './data'
import Effects from './Effects.vue'
import Glyph from './Glyph.vue'
import { INK } from './icons'
import LinkMark from './LinkMark.vue'

const props = defineProps<{ id: number }>()
const card = computed(() => cardOf(props.id))
const cost = computed(() => card.value.cost.flatMap((n, r) => Array.from({ length: n }, () => `r${r}`)))
</script>

<template>
  <span class="bc card-lift" :style="{ '--dye': INK[card.color] }">
    <span class="top"><Effects :card="card" /></span>
    <span class="title">{{ card.name }}</span>
    <span class="price">
      <i v-if="card.from" class="via"><LinkMark :id="card.from" /></i>
      <i v-if="card.coins" class="gold num">{{ card.coins }}</i>
      <Glyph v-for="(g, i) in cost" :key="i" :name="g" />
      <em v-if="!card.coins && !cost.length">免费</em>
    </span>
    <i v-if="card.link" class="gives"><LinkMark :id="card.link" /></i>
  </span>
</template>

<style scoped>
.bc { position: absolute; inset: 0; display: grid; grid-template-rows: var(--head, 37%) minmax(0, auto) minmax(0, 1fr); border-radius: calc(var(--w) * .1); background: linear-gradient(var(--ivory), #f8edd4); color: var(--ink); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 5px 7px -4px #211b1680, var(--lift-shadow); }
/* 墨线外框压在最上层：用 border 会挤掉效果栏正好露出的那一截 */
.bc::before { content: ''; position: absolute; z-index: 1; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1.5px var(--ink); pointer-events: none; }
[data-theme='dark'] .bc { filter: brightness(.9); }
.top { display: grid; place-items: center; border-bottom: 1.5px solid var(--ink); background: linear-gradient(160deg, color-mix(in srgb, var(--dye) 80%, #fff3da), var(--dye) 60%, color-mix(in srgb, var(--dye) 90%, #211b16)); font-size: var(--fx, min(calc(var(--h) * .26), calc(var(--w) * .27))); }
.title { padding-top: calc(var(--h) * .035); overflow: hidden; font-size: clamp(11px, calc(var(--w) * .165), 15px); font-weight: 700; line-height: 1.2; text-align: center; white-space: nowrap; }
.price { align-self: start; margin-top: calc(var(--h) * .02); display: flex; flex-wrap: nowrap; align-items: center; justify-content: center; gap: 1px; font-size: clamp(11px, min(calc(var(--w) * .165), calc(var(--h) * .19)), 19px); }
.price > * { flex: 0 1 auto; min-width: 0; }
.gold { display: grid; place-items: center; min-width: 1.25em; height: 1.25em; border-radius: 50%; background: #ecb94f; color: #3a2606; font-size: max(11px, .84em); font-style: normal; font-weight: 800; box-shadow: inset 0 0 0 1.2px var(--ink); }
.price em { color: #7a6448; font-size: max(11px, .74em); font-style: normal; font-weight: 600; }
.via, .gives { display: grid; place-items: center; width: 1.3em; height: 1.3em; border-radius: .3em; background: var(--dye); color: var(--ivory); font-size: .82em; }
.gives { position: absolute; top: 3px; right: 3px; background: #211b1673; font-size: clamp(9px, calc(var(--w) * .12), 13px); }
/* 牌阵极矮（横屏复盘）时只剩效果条和名字 */
@container yard (max-height: 135px) { .price, .gives { display: none; } .title { padding-top: 0; font-size: 11px; line-height: 14px; } }
</style>
