<script setup lang="ts">
/**
 * 探险牌：牌头一条色带写数字和地貌图标，叠放时只露牌头也能读；下面是插画。card 为 null 时是牌背。
 * 尺寸由外层给，字号跟随外层 font-size，--head 是牌头高度。lift：拿在手里的牌才带扫光与按压。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { paint } from './art'
import { cardName, colorOf, isWager, TERRAINS, valueOf } from './rules'
import TerrainArt from './TerrainArt.vue'
import TerrainIcon from './TerrainIcon.vue'

const props = defineProps<{ card: number | null; lift?: boolean }>()
const color = computed(() => (props.card === null ? 0 : colorOf(props.card)))
const value = computed(() => (props.card === null ? 0 : valueOf(props.card)))
const wager = computed(() => props.card !== null && isWager(props.card))
/** 换成真插画时，同一张图随数字推近 */
const zoom = computed(() => ({ transform: `scale(${1 + (value.value ? (value.value - 2) * 0.06 : 0)})` }))
</script>

<template>
  <span class="lost-card" :class="{ 'card-lift': lift, reverse: card === null }" :style="card === null ? undefined : paint(color)" role="img" :aria-label="card === null ? '牌背' : cardName(card)">
    <template v-if="card !== null">
      <span class="scene"><AssetImage :src="`lostcities/${TERRAINS[color]!.key}`" class="pic" :style="zoom"><template #fallback><TerrainArt class="pic" :color="color" :value="value" /></template></AssetImage></span>
      <svg v-if="wager" class="seal" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#e8b73a" stroke="#8a5c0e" stroke-width="3" /><circle cx="24" cy="24" r="15.500" fill="none" stroke="#fff3c4" stroke-width="1.600" stroke-dasharray="2.500 3" /><path d="m24 9 4.500 10.500L39 24l-10.500 4.500L24 39l-4.500-10.500L9 24l10.500-4.500Z" fill="#fff8df" /><path d="M24 9v30l-4.500-10.500L9 24h30l-10.500-4.500Z" fill="#a8640f" /><circle cx="24" cy="24" r="2.800" fill="#fff8df" /></svg>
      <span class="head"><b>{{ wager ? '押' : value }}</b><TerrainIcon class="mark" :color="color" /></span>
    </template>
    <svg v-else class="pic" viewBox="0 0 90 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h90v120H0Z" fill="#3f4a5e" /><path d="M8 8h74v104H8Z" fill="none" stroke="#d8b466" stroke-width="2.500" /><path d="M8 30 30 8M60 8l22 22M82 90l-22 22M30 112 8 90" stroke="#d8b466" stroke-width="1.600" /><circle cx="45" cy="60" r="22" fill="#2f394b" stroke="#d8b466" stroke-width="2.500" /><path d="m45 40 5.500 14.500L65 60l-14.500 5.500L45 80l-5.500-14.500L25 60l14.500-5.500Z" fill="#f1dca6" /><path d="M45 40v40l-5.500-14.500L25 60h40l-14.500-5.500Z" fill="#b98d3c" /></svg>
  </span>
</template>

<style scoped>
.lost-card { position: relative; isolation: isolate; display: block; width: 100%; height: 100%; overflow: hidden; border-radius: 7px; background: var(--tone, #3f4a5e); color: var(--ink, #fff); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .28), 0 1px 3px rgba(0, 0, 0, .38), var(--lift-shadow, 0 0 #0000); line-height: 1; }
.scene { position: absolute; inset: calc(var(--head, 1.2em) - .05em) 0 0; overflow: hidden; }
.pic { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform-origin: 50% 70%; }
/* 牌边一圈细线，压在插画上面 */
.lost-card::before { content: ''; position: absolute; z-index: 2; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .3), inset 0 1.500px 0 rgba(255, 255, 255, .38); pointer-events: none; }
/* 牌窄到放不下图标时，图标换到第二行被裁掉，不压住数字 */
.head { position: absolute; z-index: 1; inset: 0 0 auto; display: flex; flex-wrap: wrap; align-items: center; align-content: flex-start; column-gap: .22em; overflow: hidden; height: var(--head, 1.2em); padding: 0 .2em; background: var(--tone); }
.head b { min-width: .58em; font-size: 1em; line-height: var(--head, 1.2em); font-weight: 800; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.head .mark { font-size: .72em; }
.seal { position: absolute; left: 50%; top: calc(50% + .55em); width: min(68%, 3.200em); aspect-ratio: 1; translate: -50% -50%; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .45)); }
</style>
