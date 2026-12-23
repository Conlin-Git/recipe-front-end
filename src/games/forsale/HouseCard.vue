<script setup lang="ts">
/** 房产牌：宽度跟随父级，3:4。窄的时候只留插画和编号，宽了再显示名字。house 为 null 时是牌背。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { BACK_ART, HOUSE_ART } from './art'
import { nameOfHouse, tierOf } from './data'

const props = defineProps<{ house: number | null; /** 刚翻开，播放翻牌 */ turning?: boolean; still?: boolean }>()
const art = computed(() => (props.house === null ? null : HOUSE_ART[props.house - 1] ?? null))
</script>

<template>
  <span class="house-card" :class="[house === null ? 'reverse' : `grade-${tierOf(house)}`, { 'card-lift': !still, turning }]" :aria-label="house === null ? '盖着的房产' : `${house} 号 ${nameOfHouse(house)}`" role="img">
    <svg v-if="!art || house === null" class="scene" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" v-html="BACK_ART" />
    <template v-else>
      <AssetImage class="scene" :src="`forsale/houses/h${house}`"><template #fallback><svg class="scene" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" :style="{ background: `linear-gradient(${art.sky[0]}, ${art.sky[1]} 80%)` }" aria-hidden="true" v-html="art.art" /></template></AssetImage>
      <b class="no">{{ house }}</b>
      <span class="title">{{ nameOfHouse(house) }}</span>
    </template>
  </span>
</template>

<style scoped>
.house-card { position: relative; display: block; width: 100%; aspect-ratio: 3 / 4; overflow: hidden; border-radius: max(5px, 7%); background: #cfd6dc; container-type: inline-size; box-shadow: 0 0 0 1px #0000002e, 0 2px 6px -1px #0000004d, var(--lift-shadow, 0 0 #0000); }
.house-card::before { content: ''; position: absolute; z-index: 1; inset: 0; border: max(2px, 3.2cqw) solid var(--rim); border-radius: inherit; pointer-events: none; }
.reverse { --rim: #2d2a6b; }
.grade-0 { --rim: #7c736a; }
.grade-1 { --rim: #3f7d58; }
.grade-2 { --rim: #2c6ca3; }
.grade-3 { --rim: #7a4bb0; }
.grade-4 { --rim: #c08a1a; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.no { position: absolute; z-index: 2; left: 0; top: 0; min-width: 2em; padding: .12em .34em .16em; border-radius: 0 0 .5em; background: var(--rim); color: #fff; font-size: clamp(12px, 21cqw, 30px); font-weight: 800; line-height: 1.1; text-align: center; font-variant-numeric: tabular-nums; letter-spacing: -.02em; }
.title { position: absolute; z-index: 2; inset: auto 0 0; display: none; padding: .32em .2em .42em; background: linear-gradient(transparent, #10141ccc 34%); color: #fff; font-size: clamp(11px, 11.5cqw, 17px); font-weight: 650; line-height: 1.3; text-align: center; white-space: nowrap; text-shadow: 0 1px 2px #000a; }
@container (min-width: 78px) { .title { display: block; } }
@media (prefers-reduced-motion: no-preference) { .turning { animation: turn .42s cubic-bezier(.3, .7, .4, 1.3) backwards; } }
@keyframes turn { from { transform: perspective(600px) rotateY(92deg) scale(1.06); } }
</style>
