<script setup lang="ts">
/** 一座城的完整面板：金币、产出、科技、奇迹、发展标记，以及按颜色分栏叠放的建筑。 */
import { computed } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import { vAnchor } from '../social/anchor'
import { CARDS, COLOR_NAME, COLORS, RES, SCI, tokenOf, WONDER_CAP, wonderOf } from './data'
import Glyph from './Glyph.vue'
import { INK, TOKEN_ICON } from './icons'
import MiniCard from './MiniCard.vue'
import { priceOf, statsOf, symbolsOf, type City } from './rules'
import { wonderTip } from './text'
import WonderBanner from './WonderBanner.vue'

const props = defineProps<{ seat: number; city: City; rival: City; name: string; anchor?: string; on: boolean; total: number; deltas: Array<{ id: number; amount: number }>; lit: string; glow: string }>()
const stats = computed(() => statsOf(props.city))
const theirs = computed(() => statsOf(props.rival))
const columns = computed(() => COLORS.map((color) => ({ color, ids: props.city.cards.filter((id) => CARDS[id]!.color === color) })))
const kinds = computed(() => symbolsOf(stats.value))
const resTip = (r: number) => `${RES[r]}|自己产 ${stats.value.makes[r]} 份。缺的每份要付 ${priceOf(stats.value, theirs.value, r)} 金`
</script>

<template>
  <article class="city" :class="{ on }" :data-city="seat" :aria-label="`${name}的城`">
    <header v-anchor.main="anchor"><b>{{ name }}</b><span class="purse num" :data-purse="seat"><Glyph name="coin" /><RollingNumber :value="city.coins" /><FloatingDelta class="float" :items="deltas" /></span></header>

    <ul class="goods" aria-label="资源产出">
      <li v-for="(n, r) in stats.makes" :key="r" :class="{ zero: !n }" :data-tip="resTip(r)" data-tip-tap><Glyph :name="`r${r}`" /><b class="num">{{ n }}</b><i v-if="stats.fixed[r]" class="fixed num">1</i></li>
    </ul>
    <p v-if="stats.raw || stats.fine" class="flex-goods"><span v-if="stats.raw">任选<Glyph name="r0" /><Glyph name="r1" /><Glyph name="r2" />×{{ stats.raw }}</span><span v-if="stats.fine">任选<Glyph name="r3" /><Glyph name="r4" />×{{ stats.fine }}</span></p>

    <div class="lore" :class="{ hot: kinds >= 5 }">
      <span class="lead">科技<b class="num">{{ kinds }}/6</b></span>
      <span v-for="(n, k) in stats.sci" :key="k" class="sym" :class="{ got: n, pair: n > 1, flash: glow === `${seat}-${k}` }" :data-tip="`${SCI[k]}|${n > 1 ? '已凑成一对' : n ? '已有 1 个' : k === 6 ? '来自发展标记「法律」' : '还没有'}。集齐 6 种不同的符号立刻获胜`" data-tip-tap><Glyph :name="`s${k}`" /></span>
    </div>

    <div class="marvels">
      <span v-for="w in city.wonders" :key="w.id" :data-tip="wonderTip(wonderOf(w.id))" data-tip-tap><WonderBanner class="banner" :id="w.id" :built="w.under !== null" :gone="w.under === null && total >= WONDER_CAP" :lit="lit === `${seat}-${w.id}`" :data-wonder="`${seat}-${w.id}`" /></span>
      <p v-if="!city.wonders.length" class="none">还没有选奇迹</p>
    </div>

    <ul v-if="city.tokens.length" class="boons" aria-label="发展标记"><li v-for="t in city.tokens" :key="t" :data-tip="`${tokenOf(t).name}|${tokenOf(t).text}`" data-tip-tap><component :is="TOKEN_ICON[t]" :size="17" />{{ tokenOf(t).name }}</li></ul>

    <div class="stacks" aria-label="已建成的建筑">
      <div v-for="col in columns" :key="col.color" class="stack" :style="{ '--dye': INK[col.color], '--n': col.ids.length }">
        <span class="kind">{{ COLOR_NAME[col.color].slice(0, 2) }}</span>
        <TransitionGroup name="drop"><MiniCard v-for="id in col.ids" :id="id" :key="id" class="mini" :data-mini="id" /></TransitionGroup>
      </div>
    </div>
  </article>
</template>

<style scoped>
.city { display: flex; flex-direction: column; gap: 9px; min-height: 0; padding: 12px; overflow: hidden auto; border: 1.5px solid var(--border); border-radius: 18px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); scrollbar-width: thin; transition: border-color .25s; }
.on { border-color: var(--accent); }
header { display: flex; align-items: center; gap: 8px; min-height: 28px; }
header > b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 15px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.purse { position: relative; display: flex; align-items: center; gap: 5px; color: var(--text-h); font-size: 19px; font-weight: 750; } .float { top: 12px; }
ul { display: flex; margin: 0; padding: 0; list-style: none; }
.goods { gap: 4px; }
.goods li { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; gap: 2px; min-width: 0; height: 32px; border-radius: 9px; background: var(--surface-2); font-size: 17px; }
.goods b { color: var(--text-h); font-size: 14px; } .zero { opacity: .55; }
.fixed { position: absolute; top: -5px; right: -3px; display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; box-shadow: 0 0 0 1px var(--ink); background: #ecb94f; color: #3a2606; font-size: 11px; font-style: normal; font-weight: 800; }
.flex-goods { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: -2px 0 0; font-size: 12px; line-height: 1.5; } .flex-goods span { display: inline-flex; align-items: center; gap: 1px; } .flex-goods svg { font-size: 14px; }
.lore { display: flex; align-items: center; gap: 3px; padding: 5px 6px; border-radius: 10px; background: var(--surface-2); }
.lead { flex: none; margin-right: auto; color: var(--text); font-size: 11.5px; } .lead b { margin-left: 4px; color: var(--text-h); font-size: 13px; }
.sym { position: relative; flex: none; display: grid; place-items: center; width: 21px; height: 21px; border-radius: 50%; background: var(--surface-3); color: var(--text-faint); font-size: 14px; transition: background-color .3s, color .3s; }
/* 科技符号是黄铜小章；成对的外面套一圈朱砂 */
.got { background: radial-gradient(circle, #f3cf7d 60%, #d39a34 62%); box-shadow: inset 0 0 0 1px var(--ink); color: var(--ink); }
.pair { box-shadow: inset 0 0 0 1px var(--ink), 0 0 0 2px var(--accent); }
.hot { background: var(--amber-bg); box-shadow: 0 0 0 1.5px var(--amber); } .hot .lead b { color: var(--amber); }
.marvels { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.banner { height: 52px; }
.none { grid-column: 1 / -1; margin: 0; padding: 10px 0; font-size: 12.5px; text-align: center; }
.boons { flex-wrap: wrap; gap: 5px; } .boons li { display: flex; align-items: center; gap: 4px; padding: 3px 8px 3px 6px; border-radius: 9px; background: #3a7a75; color: var(--ivory); font-size: 12px; font-weight: 600; }
.stacks { flex: 1; display: flex; gap: 4px; min-height: 60px; }
.stack { flex: 1; display: flex; flex-direction: column; min-width: 0; gap: 3px; }
.kind { padding-bottom: 2px; border-bottom: 2.5px solid var(--dye); color: var(--text); font-size: 11px; line-height: 1.4; text-align: center; white-space: nowrap; }
.mini { flex: none; }
.drop-enter-active { transition: transform .35s var(--ease-spring), opacity .2s; } .drop-enter-from { opacity: 0; transform: translateY(-10px) scale(.8); }
.drop-leave-active { transition: opacity .25s, transform .25s; } .drop-leave-to { opacity: 0; transform: scale(.5) rotate(14deg); }
@media (prefers-reduced-motion: no-preference) { .flash { animation: flash 1.2s ease-in-out; } .hot { animation: hot 1s ease-in-out infinite alternate; } }
@keyframes flash { 30%, 70% { transform: scale(1.35); box-shadow: 0 0 0 2px var(--accent), 0 0 14px 4px #f0c56bcc; } }
@keyframes hot { to { box-shadow: 0 0 0 1.5px var(--amber), 0 0 14px var(--amber-bg); } }
</style>
