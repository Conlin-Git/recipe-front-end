<script setup lang="ts">
/** 一张建筑卡：激活点数、插画、名称、价格；可显示数量、库存、差几块。颜色即结算类型。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { CARD_ART } from './art'
import { CARD, rangeText, type CardId } from './cards'
import Coin from './Coin.vue'

defineProps<{ card: CardId; price?: number; refund?: number; count?: number; left?: number; note?: string; dim?: boolean; picked?: boolean; pulse?: boolean; mini?: boolean }>()
</script>

<template>
  <span class="bc card-lift" :class="[CARD[card].color, { dim, picked, pulse, mini }]">
    <span class="top num">{{ rangeText(CARD[card]) }}</span>
    <AssetImage class="pic photo" :src="`machikoro/buildings/${card}`"><template #fallback>
      <!-- 插画是代码里的常量 -->
      <svg class="pic" viewBox="0 0 48 36" aria-hidden="true" v-html="CARD_ART[card]" />
    </template></AssetImage>
    <b>{{ CARD[card].name }}</b>
    <span v-if="!mini" class="foot"><em v-if="note" class="note">{{ note }}</em><em v-else class="cost num"><Coin />{{ price && price < CARD[card].cost ? CARD[card].cost + '→' + price : CARD[card].cost }}</em><small v-if="left !== undefined" class="num">{{ refund ? '返 1' : '余 ' + left }}</small></span>
    <span v-if="count && count > 1" class="count num">×{{ count }}</span>
  </span>
</template>

<style scoped>
.bc { --tone: #2d6699; --coin: 14px; position: relative; display: flex; flex-direction: column; align-items: center; width: 100%; height: 100%; min-width: 0; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 10px; background: linear-gradient(var(--ivory), #faf3e4); color: var(--mk-ink); line-height: 1.2; box-shadow: inset 0 0 0 2px var(--tone), 0 2.5px 0 var(--ivory-edge), var(--lift-shadow); transition: transform .34s var(--ease-spring), filter .2s, box-shadow .2s; }
.red { --tone: #d0452a; }
.green { --tone: #2d7353; }
.purple { --tone: #8a5a7c; }
.top { align-self: stretch; border-bottom: 1.5px solid var(--ink); background: var(--tone); color: var(--ivory); font-size: 13px; font-weight: 800; line-height: 19px; text-align: center; }
.pic { flex: 1 1 0; width: 86%; min-height: 0; margin: 2px 0 0; }
img.photo { width: 100%; margin: 0; object-fit: cover; }
/* 深色下象牙卡纸保持本色，只是灯光暗一点 */
[data-theme='dark'] .bc { filter: brightness(.86); }
b { max-width: 100%; padding: 0 2px; font-size: 12px; font-weight: 650; white-space: nowrap; }
.foot { display: flex; align-items: center; justify-content: space-between; gap: 3px; align-self: stretch; padding: 1px 6px 4px; font-size: 11.5px; }
.cost { display: inline-flex; align-items: center; gap: 2px; font-size: 13px; font-style: normal; font-weight: 750; }
.note { padding: 0 4px; border-radius: 5px; background: #a63218; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 600; line-height: 16px; white-space: nowrap; }
small { color: var(--mk-ink-2); font-size: 11px; white-space: nowrap; }
.count { position: absolute; right: 3px; top: 21px; padding: 0 5px; border-radius: 8px; background: var(--ink); color: var(--ivory); font-size: 12px; font-weight: 700; line-height: 17px; }
.dim { filter: saturate(.55) sepia(.16) brightness(.93); }
[data-theme='dark'] .dim { filter: saturate(.55) sepia(.16) brightness(.66); }
.picked { transform: translateY(-3px); box-shadow: inset 0 0 0 2px var(--tone), 0 0 0 3px var(--accent), 0 8px 16px rgba(196, 130, 26, .5); }
.pulse { animation: pulse .5s var(--ease-out); z-index: 2; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 var(--tone); } 35% { transform: scale(1.16); box-shadow: 0 0 0 5px color-mix(in srgb, var(--tone) 60%, transparent), 0 0 22px var(--tone); } 100% { box-shadow: 0 0 0 9px transparent; } }
/* 小卡排在贴边的横滑列表里，抬高一点就会被裁掉 */
.mini { --lift: -3px; border-radius: 8px; }
.mini.pulse { animation-name: pulse-mini; }
@keyframes pulse-mini { 35% { transform: translateY(-3px) scale(1.07); box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 65%, transparent); filter: brightness(1.12); } }
.mini .top { font-size: 12px; line-height: 16px; }
.mini b { padding-bottom: 2px; font-size: 11px; }
/* 横屏时一张只有四五十像素宽：字再小一档，标价和余量各让一点 */
.bc { container-type: inline-size; }
@container (max-width: 56px) {
  .top { font-size: 12px; line-height: 16px; } b { padding: 0; font-size: 10px; letter-spacing: -.4px; }
  .foot { gap: 0; padding: 1px 2px 3px; font-size: 10px; } .cost { gap: 1px; font-size: 11.5px; --coin: 11px; } .foot small { font-size: 10px; word-spacing: -.25em; } .note { margin: 0 auto; padding: 0 3px; font-size: 10px; line-height: 14px; } .note ~ small { display: none; }
}
.mini .count { right: 1px; top: 17px; padding: 0 4px; font-size: 11px; line-height: 15px; }
</style>
