<script setup lang="ts">
/** 一张建筑卡：激活点数、插画、名称、价格；可显示数量、库存、差几块。颜色即结算类型。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { CARD_ART } from './art'
import { CARD, rangeText, type CardId } from './cards'
import Coin from './Coin.vue'

defineProps<{ card: CardId; count?: number; left?: number; note?: string; dim?: boolean; picked?: boolean; pulse?: boolean; mini?: boolean }>()
</script>

<template>
  <span class="bc card-lift" :class="[CARD[card].color, { dim, picked, pulse, mini }]">
    <span class="top num">{{ rangeText(CARD[card]) }}</span>
    <AssetImage class="pic photo" :src="`machikoro/buildings/${card}`"><template #fallback>
      <!-- 插画是代码里的常量 -->
      <svg class="pic" viewBox="0 0 48 36" aria-hidden="true" v-html="CARD_ART[card]" />
    </template></AssetImage>
    <b>{{ CARD[card].name }}</b>
    <span v-if="!mini" class="foot"><em v-if="note" class="note">{{ note }}</em><em v-else class="cost num"><Coin />{{ CARD[card].cost }}</em><small v-if="left !== undefined" class="num">余 {{ left }}</small></span>
    <span v-if="count && count > 1" class="count num">×{{ count }}</span>
  </span>
</template>

<style scoped>
.bc { --tone: #3a78bd; --coin: 14px; position: relative; display: flex; flex-direction: column; align-items: center; width: 100%; height: 100%; min-width: 0; overflow: hidden; border: 1.5px solid var(--tone); border-radius: 10px; background: var(--mk-card); color: var(--mk-ink); line-height: 1.2; box-shadow: 0 1px 3px #0002, var(--lift-shadow); transition: transform .34s var(--ease-spring), filter .2s, box-shadow .2s; }
.red { --tone: #c0432f; }
.green { --tone: #43874a; }
.purple { --tone: #7a50a8; }
.top { align-self: stretch; background: var(--tone); color: #fff; font-size: 13px; font-weight: 750; line-height: 19px; text-align: center; }
.pic { flex: 1 1 0; width: 86%; min-height: 0; margin: 2px 0 0; }
img.photo { width: 100%; margin: 0; object-fit: cover; }
[data-theme='dark'] .bc:not(.picked) { border-color: color-mix(in srgb, var(--tone) 70%, transparent); box-shadow: 0 1px 3px #0006, inset 0 26px 26px -18px color-mix(in srgb, var(--tone) 55%, transparent), var(--lift-shadow); }
b { max-width: 100%; padding: 0 2px; font-size: 12px; font-weight: 650; white-space: nowrap; }
.foot { display: flex; align-items: center; justify-content: space-between; gap: 3px; align-self: stretch; padding: 1px 5px 3px; font-size: 11.5px; }
.cost { display: inline-flex; align-items: center; gap: 2px; font-size: 13px; font-style: normal; font-weight: 750; }
.note { padding: 0 4px; border-radius: 5px; background: #a3281c; color: #fff; font-size: 11px; font-style: normal; font-weight: 600; line-height: 16px; white-space: nowrap; }
small { color: var(--mk-ink-2); font-size: 11px; white-space: nowrap; }
.count { position: absolute; right: 3px; top: 21px; padding: 0 5px; border-radius: 8px; background: #2c251c; color: #fff; font-size: 12px; font-weight: 700; line-height: 17px; }
.dim { filter: saturate(.45) brightness(.9); }
.picked { transform: translateY(-3px); box-shadow: 0 0 0 3px var(--accent), 0 6px 14px #0004; }
.pulse { animation: pulse .5s var(--ease-out); z-index: 2; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 var(--tone); } 35% { transform: scale(1.16); box-shadow: 0 0 0 5px color-mix(in srgb, var(--tone) 60%, transparent), 0 0 22px var(--tone); } 100% { box-shadow: 0 0 0 9px transparent; } }
/* 小卡排在贴边的横滑列表里，抬高一点就会被裁掉 */
.mini { --lift: -3px; border-radius: 8px; }
.mini.pulse { animation-name: pulse-mini; }
@keyframes pulse-mini { 35% { transform: translateY(-3px) scale(1.07); box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 65%, transparent); filter: brightness(1.12); } }
.mini .top { font-size: 12px; line-height: 16px; }
.mini b { padding-bottom: 2px; font-size: 11px; }
.mini .count { right: 1px; top: 17px; padding: 0 4px; font-size: 11px; line-height: 15px; }
</style>
