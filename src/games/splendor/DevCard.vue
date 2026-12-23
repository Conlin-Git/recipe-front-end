<script setup lang="ts">
/** 发展卡。short 非空时盖一层「还差哪几颗」。 */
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
.dev { position: relative; display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; padding: 5% 6% 6%; overflow: hidden; border: 1px solid #0003; border-radius: 9px; color: #fff; container-type: inline-size; }
/* 外层牌桌的筹码也用 .c0 / .c4 且带 box-shadow，会落到本组件根节点上：投影与状态描边多写一层选择器，压过它 */
.dev.card-lift { box-shadow: inset 0 1px 0 #fff6, 0 1px 2px #0004, 0 3px 8px #0003, var(--lift-shadow); }
/* 上下压暗一点，保证分数和成本读得清 */
.veil { position: absolute; inset: 0; background: linear-gradient(#0000004d, transparent 34%, transparent 58%, #0000003d); }
.c0 .veil { background: linear-gradient(#ffffffa6, transparent 36%); }
.c0 { background: linear-gradient(165deg, #fffdf7, #d9d1be); color: #2b2820; } .c1 { background: linear-gradient(165deg, #6ba2f3, #1b4a9c); } .c2 { background: linear-gradient(165deg, #53c48f, #0f5f3c); } .c3 { background: linear-gradient(165deg, #f07c74, #8c1f27); } .c4 { background: linear-gradient(165deg, #757a89, #22242c); }
.top { position: relative; display: flex; align-items: flex-start; justify-content: space-between; min-height: 26cqw; }
b { font-size: 31cqw; font-weight: 800; line-height: .9; text-shadow: 0 1px 2px #0006; }
.c0 b { text-shadow: 0 1px 0 #fff; }
/* 换上真实插画后底色不可控：五种颜色统一上下压暗、白字描深边，白钻卡的分数也清楚 */
.dev:has(> img) .veil { background: linear-gradient(#00000059, transparent 38%, transparent 60%, #0000004d); }
.dev:has(> img) { color: #fff; }
.dev:has(> img) b { text-shadow: 0 0 2px #000c, 0 1px 3px #000a; }
.gem { width: 26cqw; height: 26cqw; filter: drop-shadow(0 1px 1px #0006); }
.costs { position: relative; display: flex; flex-wrap: wrap-reverse; gap: 3cqw; }
.costs i { display: inline-flex; align-items: center; gap: 2cqw; min-width: 39cqw; padding: 1.5cqw 5cqw 1.5cqw 3cqw; border-radius: 99px; background: #14151acc; color: #fff; font-size: max(11px, 15.5cqw); font-style: normal; font-weight: 750; line-height: 1.12; }
.costs i span, .lack i span { flex: none; width: 1em; height: 1em; }
.lack { position: absolute; z-index: 1; inset: 24% 4% auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1px 4cqw; padding: 3cqw 2cqw; border-radius: 7px; background: #8f1d22f2; box-shadow: 0 2px 6px #0006; color: #fff; font-size: max(11px, 14cqw); font-weight: 700; line-height: 1.25; animation: rise .22s var(--ease-spring); }
.lack em { font-size: .86em; font-style: normal; font-weight: 500; }
.lack i { display: inline-flex; align-items: center; gap: 1px; font-style: normal; }
@keyframes rise { from { transform: translateY(6px); opacity: 0; } }
.dev.ok { box-shadow: 0 0 0 2px #35c27d, 0 2px 8px #0004, var(--lift-shadow); }
.dev.focus { box-shadow: 0 0 0 3px var(--surface), 0 0 0 5.5px var(--border-strong), 0 10px 22px #0006; }
.dev.focus.ok { box-shadow: 0 0 0 3.5px #1fbf6f, 0 0 18px #1fbf6f99, 0 10px 22px #0006; }
.small { border-radius: 7px; padding: 4% 6%; }
</style>
