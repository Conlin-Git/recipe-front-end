<script setup lang="ts">
/**
 * 探险牌：牌头一条色带写数字和地貌图标，叠放时只露牌头也能读；下面是插画。card 为 null 时是牌背。
 * 尺寸由外层给，字号跟随外层 font-size，--head 是牌头高度。lift：拿在手里的牌才带扫光与按压。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { paint } from './art'
import { cardName, colorOf, isWager, TERRAINS, valueOf } from './rules'
import TerrainArt from './TerrainArt.vue'
import TerrainIcon from './TerrainIcon.vue'

const props = defineProps<{ card: number | null; lift?: boolean; shift?: number }>()
const color = computed(() => (props.card === null ? 0 : colorOf(props.card)))
const value = computed(() => (props.card === null ? 0 : valueOf(props.card)))
const wager = computed(() => props.card !== null && isWager(props.card))
/** 换成真插画时，同一张图随数字推近 */
const zoom = computed(() => ({ transform: `scale(${1 + (value.value ? (value.value - 2) * 0.06 : 0)})` }))
</script>

<template>
  <span class="lost-card" :class="{ 'card-lift': lift, reverse: card === null }" :style="card === null ? undefined : paint(color)" role="img" :aria-label="card === null ? '牌背' : cardName(card) + (shift ? ' 调整为 ' + (value + shift) : '')">
    <template v-if="card !== null">
      <span class="scene"><AssetImage :src="`lostcities/${TERRAINS[color]!.key}`" class="pic" :style="zoom"><template #fallback><TerrainArt class="pic" :color="color" :value="value" /></template></AssetImage></span>
      <svg v-if="wager" class="seal" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="25.500" r="20.500" fill="#8f5c0d" stroke="#211b16" stroke-width="2.600" /><circle cx="24" cy="22.500" r="20.500" fill="#e9b13c" stroke="#211b16" stroke-width="2.600" /><circle cx="24" cy="22.500" r="15.500" fill="none" stroke="#a63218" stroke-width="1.600" stroke-dasharray="2.500 3" /><path d="m24 8 4.500 10L38.500 22.500 28.500 27 24 37l-4.500-10-10-4.500 10-4.500Z" fill="#fffaf0" stroke="#211b16" stroke-width="1.600" stroke-linejoin="round" /><path d="M24 8v29l-4.500-10-10-4.500h29l-10-4.500Z" fill="#d94a2b" /><circle cx="24" cy="22.500" r="2.800" fill="#fffaf0" stroke="#211b16" stroke-width="1.200" /></svg>
      <span class="head"><b>{{ wager ? '押' : shift ? value + '→' + (value + shift) : value }}</b><TerrainIcon v-if="!shift" class="mark" :color="color" /></span>
    </template>
    <CardBack v-else class="pic" seal="探" tone="#7a5638" />
  </span>
</template>

<style scoped>
/* 象牙卡纸：牌头是这条线的材质色，插画四周留一圈象牙边，外框压墨线 */
.lost-card { position: relative; isolation: isolate; display: block; width: 100%; height: 100%; overflow: hidden; border-radius: 7px; background: var(--ivory); color: var(--tone-ink, var(--ivory)); box-shadow: 0 2px 0 var(--ivory-edge), 0 3px 5px -1px #21181059, var(--lift-shadow, 0 0 #0000); line-height: 1; }
.scene { position: absolute; inset: calc(var(--head, 1.2em) - .05em) min(.2em, 4px) min(.24em, 4.500px); overflow: hidden; border: 1px solid var(--deep); border-top: 0; border-radius: 0 0 4px 4px; }
.pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 70%; }
.lost-card::before { content: ''; position: absolute; z-index: 2; inset: 0; border: 1.5px solid var(--ink); border-radius: inherit; pointer-events: none; }
/* 牌窄到放不下图标时，图标换到第二行被裁掉，不压住数字 */
.head { position: absolute; z-index: 1; inset: 0 0 auto; display: flex; flex-wrap: wrap; align-items: center; align-content: flex-start; column-gap: .22em; overflow: hidden; height: var(--head, 1.2em); padding: 0 .3em; border-bottom: 1px solid #211b1680; background: linear-gradient(#fffaf026, transparent 60%), var(--tone); }
.head b { min-width: .58em; font-size: 1em; line-height: var(--head, 1.2em); font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.head .mark { font-size: .72em; }
.seal { position: absolute; left: 50%; top: calc(50% + .55em); width: min(68%, 3.200em); aspect-ratio: 1; translate: -50% -50%; }
[data-theme='dark'] .lost-card { filter: brightness(.88); } [data-theme='dark'] .reverse .pic { filter: none; }
</style>
