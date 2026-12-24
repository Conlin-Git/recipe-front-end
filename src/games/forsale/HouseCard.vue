<script setup lang="ts">
/** 房产牌：宽度跟随父级，3:4。窄的时候只留插画和编号，宽了再显示名字。house 为 null 时是牌背。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { HOUSE_ART } from './art'
import { nameOfHouse, tierOf } from './data'

const props = defineProps<{ house: number | null; /** 刚翻开，播放翻牌 */ turning?: boolean; still?: boolean }>()
const art = computed(() => (props.house === null ? null : HOUSE_ART[props.house - 1] ?? null))
</script>

<template>
  <span class="house-card" :class="[house === null ? 'reverse' : `grade-${tierOf(house)}`, { 'card-lift': !still, turning }]" :aria-label="house === null ? '盖着的房产' : `${house} 号 ${nameOfHouse(house)}`" role="img">
    <CardBack v-if="!art || house === null" class="scene" seal="宅" />
    <template v-else>
      <AssetImage class="scene" :src="`forsale/houses/h${house}`"><template #fallback><svg class="scene" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" :style="{ background: `linear-gradient(${art.sky[0]}, ${art.sky[1]} 80%)` }" aria-hidden="true" v-html="art.art" /></template></AssetImage>
      <b class="no">{{ house }}</b>
      <span class="title">{{ nameOfHouse(house) }}</span>
    </template>
  </span>
</template>

<style scoped>
.house-card { position: relative; display: block; width: 100%; aspect-ratio: 3 / 4; overflow: hidden; border-radius: max(5px, 7%); background: var(--ivory); container-type: inline-size; box-shadow: 0 2.5px 0 var(--ivory-edge), 0 4px 8px -3px #21181066, var(--lift-shadow, 0 0 #0000); }
/* 象牙卡纸：外圈墨线、一圈白边，里面再压一道档位色的细框 */
.house-card::before { content: ''; position: absolute; z-index: 1; inset: 0; border: max(2.5px, 4.4cqw) solid var(--ivory); border-radius: inherit; outline: clamp(1px, 1.8cqw, 2px) solid var(--ink); outline-offset: calc(-1 * clamp(1px, 1.8cqw, 2px)); box-shadow: inset 0 0 0 max(1px, 1.6cqw) var(--rim); pointer-events: none; }
.reverse::before { border-color: transparent; box-shadow: none; }
.grade-0 { --rim: #85796a; }
.grade-1 { --rim: #3f8258; }
.grade-2 { --rim: #2d6699; }
.grade-3 { --rim: #8a5a7c; }
.grade-4 { --rim: #b8760f; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.no { position: absolute; z-index: 2; left: 0; top: 0; min-width: 2em; padding: .12em .34em .16em; border: solid var(--ink); border-width: clamp(1px, 1.8cqw, 2px); border-radius: 0 0 .5em; background: var(--rim); color: var(--ivory); font-size: clamp(12px, 21cqw, 30px); font-weight: 800; line-height: 1.1; text-align: center; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
.title { position: absolute; z-index: 2; inset: auto 0 0; display: none; padding: .3em .2em .42em; border: solid var(--ink); border-width: clamp(1px, 1.8cqw, 2px); border-radius: 0 0 max(5px, 7cqw) max(5px, 7cqw); background: linear-gradient(#fffdf7, #f3ecde); color: var(--ink); font-size: clamp(11px, 11.5cqw, 17px); font-weight: 700; line-height: 1.3; text-align: center; white-space: nowrap; }
@container (min-width: 78px) { .title { display: block; } }
[data-theme='dark'] .house-card { filter: brightness(.88); } [data-theme='dark'] .reverse .scene { filter: none; }
@media (prefers-reduced-motion: no-preference) { .turning { animation: turn .42s cubic-bezier(.3, .7, .4, 1.3) backwards; } }
@keyframes turn { from { transform: perspective(600px) rotateY(92deg) scale(1.06); } }
</style>
