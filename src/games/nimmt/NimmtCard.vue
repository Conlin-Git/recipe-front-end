<script setup lang="ts">
/**
 * 牛头王的牌；card 为 null 时是牌背。默认是桌面上的牌面，外框变矮时上下裁掉一截，底部的牛头自动往上挪。
 * held：手牌，数字和牛头都靠左上，叠住时也看得见；mini：座位上的小牌，只留大数字和底色。
 * lift：拿在手里、可以打出的牌才带扫光与按压。
 */
import { computed } from 'vue'
import CardBack from '../shared/CardBack.vue'
import { BULL, TONE } from './art'
import BullHead from './BullHead.vue'
import { headsOf } from './rules'

const props = defineProps<{ card: number | null; mini?: boolean; held?: boolean; lift?: boolean }>()
const heads = computed(() => (props.card === null ? 0 : headsOf(props.card)))
const tone = computed(() => TONE[heads.value] ?? TONE[1]!)
const long = computed(() => (props.card ?? 0) > 99)
</script>

<template>
  <span class="nimmt-card" :class="[`h${heads}`, { small: mini, 'card-lift': lift }]">
    <span v-if="card === null" class="back" role="img" aria-label="牌背"><CardBack seal="牛" tone="#7a5636" /></span>
    <svg v-else viewBox="0 0 100 140" preserveAspectRatio="xMidYMid slice" role="img" :aria-label="`${card}，${heads} 个牛头`">
      <rect width="100" height="140" :fill="tone.paper" />
      <!-- 水彩晕染：上沿颜色浅，下沿积色 -->
      <path d="M0 0h100v44C70 30 30 58 0 40Z" fill="#fffdf7" opacity=".2" /><path d="M0 108c30 14 68 2 100 10v22H0Z" fill="#211b16" opacity=".05" />
      <template v-if="mini"><path :d="BULL" transform="translate(50 74) scale(1.12)" :fill="tone.bull" /><text class="digit" x="50" y="74" :font-size="long ? 62 : 66" :textLength="long ? 92 : undefined" lengthAdjust="spacingAndGlyphs" :fill="tone.ink">{{ card }}</text></template>
      <template v-else-if="held">
        <BullHead :tone="tone" transform="translate(62 101) scale(.8)" />
        <text class="digit corner" x="6" y="22" :font-size="long ? 22 : 31" :fill="tone.ink">{{ card }}</text>
        <path v-for="i in heads" :key="i" :d="BULL" :transform="`translate(${13 + ((i - 1) % 3) * 14} ${47 + Math.floor((i - 1) / 3) * 14}) scale(.15)`" :fill="tone.pip" />
      </template>
      <template v-else>
        <BullHead class="face" :tone="tone" transform="translate(50 62) scale(1.06)" />
        <text class="digit outlined main" x="50" y="70" :font-size="long ? 47 : 62" :fill="tone.ink" :stroke="tone.paper">{{ card }}</text>
        <g class="pips"><path v-for="i in heads" :key="i" :d="BULL" :transform="`translate(${50 + (i - (heads + 1) / 2) * 12.6} 126) scale(.135)`" :fill="tone.pip" /></g>
      </template>
    </svg>
  </span>
</template>

<style scoped>
.nimmt-card { --thick: 2.5px; position: relative; display: block; width: 100%; aspect-ratio: 5 / 7; overflow: hidden; border-radius: var(--round, 6px); box-shadow: 0 var(--thick) 0 var(--ivory-edge), 0 calc(var(--thick) * 2) 8px -3px rgba(38, 28, 16, .34), var(--lift-shadow, 0 0 #0000); container-type: size; }
.small { --thick: 1.5px; }
.nimmt-card > svg { width: 100%; height: 100%; }
.back { position: absolute; inset: 0; }
/* 墨线画在牌面之上；覆膜的暖白高光很淡，不影响认牌 */
.nimmt-card::before { content: ''; position: absolute; z-index: 1; inset: 0; border: 1.5px solid var(--ink); border-radius: inherit; background: linear-gradient(135deg, #fff8e433, transparent 42%); pointer-events: none; }
.small::before { border-width: 1px; }
/* 全副只有一张的 7 头牌多一圈金线 */
.h7:not(.small)::before { outline: 1.5px solid var(--gold); outline-offset: -4.5px; }
[data-theme='dark'] .nimmt-card > svg { filter: brightness(.88) sepia(.14); }
.digit { font-family: 'Arial Black', 'Helvetica Neue', Arial, sans-serif; font-weight: 900; letter-spacing: -.05em; text-anchor: middle; dominant-baseline: central; }
.outlined { paint-order: stroke; stroke-width: 7; stroke-linejoin: round; }
.corner { text-anchor: start; }
/* 矮牌（手机上）：上下各裁掉一截，牛头缩小一点，底部的小牛头挪回看得见的地方 */
@container (min-aspect-ratio: 3 / 4) { .face { transform: translate(50px, 65px) scale(.94); } .pips { transform: translateY(-19px); } }
</style>
