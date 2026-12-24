<script setup lang="ts">
/** 发展卡：象牙卡纸、烫金边框里嵌一幅水彩。short 非空时盖一层「还差哪几颗」。 */
import { computed } from 'vue'
import CardArt from './CardArt.vue'
import { cardOf, GEM_NAMES } from './cards'
import GemIcon from './GemIcon.vue'

const props = defineProps<{ id: string; ok?: boolean; short?: number[] | null; focus?: boolean; small?: boolean }>()
const card = computed(() => cardOf(props.id))
const costs = computed(() => card.value.cost.flatMap((n, c) => (n ? [{ n, c }] : [])))
const lacking = computed(() => (props.short ?? []).flatMap((n, c) => (n ? [{ n, c }] : [])))
const label = computed(() => `${card.value.level} 级${GEM_NAMES[card.value.color]}卡，${card.value.points} 分，成本 ${costs.value.map((x) => `${x.n} ${GEM_NAMES[x.c]}`).join('、')}`)
</script>

<template>
  <span class="dev card-lift" :class="[`c${card.color}`, { ok, focus, small }]" role="img" :aria-label="label">
    <CardArt :level="card.level" :color="card.color" /><span class="veil" />
    <span class="top"><b class="num">{{ card.points || '' }}</b><i class="gem"><GemIcon :color="card.color" /></i></span>
    <span v-if="lacking.length" class="lack"><em>还差</em><i v-for="x in lacking" :key="x.c"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i></span>
    <span class="costs"><i v-for="x in costs" :key="x.c" :class="`p${x.c}`"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i></span>
  </span>
</template>

<style scoped>
.dev { position: relative; display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; padding: 7% 8% 8%; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 9px; container-type: inline-size; }
/* 外层牌桌的筹码也用 .c0 到 .c5 上色，会落到本组件根节点上：底色、字色、投影与状态描边多写一层选择器，压过它 */
.dev.card-lift { background: var(--ivory); color: var(--ink); box-shadow: 0 2.5px 0 var(--ivory-edge), var(--lift-shadow); }
[data-theme='dark'] .dev { filter: brightness(.86); }
/* 烫金边框压在插画上面；上下各垫一层象牙色，保证分数和成本读得清 */
.veil { position: absolute; inset: 0; border: max(2.5px, 3.6cqw) solid #e8c271; border-radius: 7.5px; background: linear-gradient(#fffdf7e6, #fffdf74d 27%, transparent 40%); }
.veil::after { content: ''; position: absolute; inset: 0; border-radius: 4px; box-shadow: inset 0 0 0 1px #8f5c0dcc; }
.top { position: relative; display: flex; align-items: flex-start; justify-content: space-between; min-height: 26cqw; }
b { font-family: Georgia, var(--serif); font-size: 31cqw; font-weight: 800; line-height: .9; text-shadow: 0 0 2px var(--ivory), 0 0 3px var(--ivory), 0 1px 0 var(--ivory); }
.gem { width: 27cqw; height: 27cqw; }
.costs { position: relative; display: flex; flex-wrap: wrap-reverse; gap: 3cqw; }
.costs i { display: inline-flex; align-items: center; gap: 2cqw; min-width: 38cqw; padding: 1.2cqw 4cqw 1.2cqw 3cqw; border: 1px solid var(--ink); border-radius: 99px; background: var(--ivory); font-size: max(11px, 15.5cqw); font-style: normal; font-weight: 800; line-height: 1.12; }
.costs i span, .lack i span { flex: none; width: 1.05em; height: 1.05em; }
.lack { position: absolute; z-index: 1; inset: 24% 4% auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1px 4cqw; padding: 3cqw 2cqw; border: 1.5px solid var(--ink); border-radius: 7px; background: #a63218f5; color: var(--ivory); font-size: max(11px, 14cqw); font-weight: 700; line-height: 1.25; animation: rise .22s var(--ease-spring); }
.lack em { font-size: .86em; font-style: normal; font-weight: 500; }
.lack i { display: inline-flex; align-items: center; gap: 2px; font-style: normal; }
@keyframes rise { from { transform: translateY(6px); opacity: 0; } }
.dev.ok { box-shadow: 0 0 0 2.5px #3f9a63, 0 4.5px 0 #1c4f38, var(--lift-shadow); }
.dev.focus { box-shadow: 0 0 0 3px var(--surface), 0 0 0 5.5px var(--brass), 0 10px 22px rgba(38, 28, 16, .45); }
.dev.focus.ok { box-shadow: 0 0 0 3.5px #3f9a63, 0 0 18px rgba(246, 211, 101, .75), 0 10px 22px rgba(38, 28, 16, .45); }
.small { border-radius: 7px; padding: 6% 8%; }
.small .veil { border-radius: 5.5px; }
</style>
