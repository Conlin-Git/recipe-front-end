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
  <span class="bc card-lift" :style="{ '--ink': INK[card.color] }">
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
.bc { position: absolute; inset: 0; display: grid; grid-template-rows: var(--head, 37%) minmax(0, auto) minmax(0, 1fr); border-radius: calc(var(--w) * .1); background: linear-gradient(#fbf5e8, #efe4cd); color: #33291a; box-shadow: inset 0 0 0 1px rgba(60, 40, 10, .28), 0 2px 5px rgba(0, 0, 0, .35), var(--lift-shadow); }
.top { display: grid; place-items: center; background: linear-gradient(160deg, color-mix(in srgb, var(--ink) 82%, #fff), var(--ink) 55%, color-mix(in srgb, var(--ink) 84%, #000)); font-size: var(--fx, min(calc(var(--h) * .26), calc(var(--w) * .27))); }
.title { padding-top: calc(var(--h) * .035); overflow: hidden; font-size: clamp(11px, calc(var(--w) * .165), 15px); font-weight: 700; line-height: 1.2; text-align: center; white-space: nowrap; }
.price { align-self: start; margin-top: calc(var(--h) * .02); display: flex; flex-wrap: nowrap; align-items: center; justify-content: center; gap: 1px; font-size: clamp(11px, min(calc(var(--w) * .165), calc(var(--h) * .19)), 19px); }
.price > * { flex: 0 1 auto; min-width: 0; }
.gold { display: grid; place-items: center; min-width: 1.25em; height: 1.25em; border-radius: 50%; background: #f3c64b; color: #573904; font-size: max(11px, .84em); font-style: normal; font-weight: 800; box-shadow: inset 0 0 0 1px #b97e12; }
.price em { color: #7b6a4b; font-size: max(11px, .74em); font-style: normal; font-weight: 600; }
.via, .gives { display: grid; place-items: center; width: 1.3em; height: 1.3em; border-radius: .3em; background: var(--ink); color: #fff; font-size: .82em; }
.gives { position: absolute; top: 3px; right: 3px; background: rgba(0, 0, 0, .34); font-size: clamp(9px, calc(var(--w) * .12), 13px); }
/* 牌阵极矮（横屏复盘）时只剩效果条和名字 */
@container yard (max-height: 135px) { .price, .gives { display: none; } .title { padding-top: 0; font-size: 11px; line-height: 14px; } }
</style>
