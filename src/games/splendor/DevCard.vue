<script setup lang="ts">
/** 发展卡。short 非空时盖一层「还差哪几颗」。 */
import { computed } from 'vue'
import { cardOf, GEM_NAMES } from './cards'
import GemIcon from './GemIcon.vue'

const props = defineProps<{ id: string; ok?: boolean; short?: number[] | null; focus?: boolean; small?: boolean }>()
const card = computed(() => cardOf(props.id))
const costs = computed(() => card.value.cost.flatMap((n, c) => (n ? [{ n, c }] : [])))
const lacking = computed(() => (props.short ?? []).flatMap((n, c) => (n ? [{ n, c }] : [])))
const label = computed(() => `${card.value.level} 级${GEM_NAMES[card.value.color]}卡，${card.value.points} 分，成本 ${costs.value.map((x) => `${x.n} ${GEM_NAMES[x.c]}`).join('、')}`)
</script>

<template>
  <span class="dev" :class="[`c${card.color}`, { ok, focus, small }]" role="img" :aria-label="label">
    <svg class="art" viewBox="0 0 100 70" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <!-- 一级矿山、二级商船、三级宫殿 -->
      <g v-if="card.level === 1"><path d="M0 70V48l18-20 14 14 20-30 22 32 10-10 16 18v18z" opacity=".34" /><path d="M0 70V60l26-16 20 14 22-20 32 24v8z" opacity=".5" /><path d="M52 12l9 13-7 3-5-4-6 3z" fill="#fff" opacity=".5" /></g>
      <g v-else-if="card.level === 2"><path d="M22 48h58l-10 14H32z" opacity=".55" /><path d="M50 8v40M50 10c16 6 20 20 18 32H50zM47 14c-12 8-16 18-16 28h16z" opacity=".42" /><path d="M0 64q8-5 16 0t16 0 16 0 16 0 16 0 20 0v6H0z" opacity=".5" /></g>
      <g v-else><path d="M10 70V44h14V30l7-9 7 9v14h6V26c0-10 12-10 12-20 0 10 12 10 12 20v18h6V30l7-9 7 9v14h4v26z" opacity=".46" /><path d="M46 70V54a4 4 0 0 1 8 0v16z" fill="#fff" opacity=".18" /></g>
    </svg>
    <span class="top"><b class="num">{{ card.points || '' }}</b><i class="gem"><GemIcon :color="card.color" /></i></span>
    <span v-if="lacking.length" class="lack"><em>还差</em><i v-for="x in lacking" :key="x.c"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i></span>
    <span class="costs"><i v-for="x in costs" :key="x.c" :class="`p${x.c}`"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i></span>
  </span>
</template>

<style scoped>
.dev { position: relative; display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; padding: 5% 6% 6%; overflow: hidden; border: 1px solid #0003; border-radius: 9px; color: #fff; container-type: inline-size; box-shadow: inset 0 1px 0 #fff6, 0 1px 2px #0004, 0 3px 8px #0003; transition: box-shadow .18s; }
.art { position: absolute; inset: 22% 0 0; width: 100%; height: 78%; fill: #000; }
.c0 { background: linear-gradient(165deg, #fffdf7, #d9d1be); color: #2b2820; } .c1 { background: linear-gradient(165deg, #6ba2f3, #1b4a9c); } .c2 { background: linear-gradient(165deg, #53c48f, #0f5f3c); } .c3 { background: linear-gradient(165deg, #f07c74, #8c1f27); } .c4 { background: linear-gradient(165deg, #757a89, #22242c); }
.c0 .art { opacity: .5; }
.top { position: relative; display: flex; align-items: flex-start; justify-content: space-between; min-height: 26cqw; }
b { font-size: 31cqw; font-weight: 800; line-height: .9; text-shadow: 0 1px 2px #0006; }
.c0 b { text-shadow: 0 1px 0 #fff; }
.gem { width: 26cqw; height: 26cqw; filter: drop-shadow(0 1px 1px #0006); }
.costs { position: relative; display: flex; flex-wrap: wrap-reverse; gap: 3cqw; }
.costs i { display: inline-flex; align-items: center; gap: 2cqw; min-width: 39cqw; padding: 1.5cqw 5cqw 1.5cqw 3cqw; border-radius: 99px; background: #14151acc; color: #fff; font-size: max(11px, 15.5cqw); font-style: normal; font-weight: 750; line-height: 1.12; }
.costs i span, .lack i span { flex: none; width: 1em; height: 1em; }
.lack { position: absolute; z-index: 1; inset: 24% 4% auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 1px 4cqw; padding: 3cqw 2cqw; border-radius: 7px; background: #8f1d22f2; box-shadow: 0 2px 6px #0006; color: #fff; font-size: max(11px, 14cqw); font-weight: 700; line-height: 1.25; animation: rise .22s var(--ease-spring); }
.lack em { font-size: .86em; font-style: normal; font-weight: 500; }
.lack i { display: inline-flex; align-items: center; gap: 1px; font-style: normal; }
@keyframes rise { from { transform: translateY(6px); opacity: 0; } }
.ok { box-shadow: 0 0 0 2px #35c27d, 0 2px 8px #0004; }
.focus { box-shadow: 0 0 0 3px var(--surface), 0 0 0 5.5px var(--border-strong), 0 10px 22px #0006; }
.focus.ok { box-shadow: 0 0 0 3.5px #1fbf6f, 0 0 18px #1fbf6f99, 0 10px 22px #0006; }
.small { border-radius: 7px; padding: 4% 6%; }
</style>
