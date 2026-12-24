<script setup lang="ts">
/**
 * 一张牌：左侧色带写种类和颜色名，叠起来也看得见；右侧是用同色纸折出来的图形。不给 card 是牌背。
 * 尺寸由外层宽度决定。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
import { FIGURE, MARK, paperVars } from './art'
import { COLOR_NAME, colorOf, KIND_NAME, kindOf, nameOf, noteOf } from './data'

const props = defineProps<{ card?: number | null; lift?: boolean; glow?: boolean; dim?: boolean; picked?: boolean; plain?: boolean }>()
const known = computed(() => props.card !== null && props.card !== undefined)
const kind = computed(() => kindOf(props.card ?? 0))
const color = computed(() => colorOf(props.card ?? 0))
</script>

<template>
  <span v-if="known" class="sea-card" :class="{ 'card-lift': lift, glowing: glow, dim, picked }" :style="paperVars(color)" role="img" :aria-label="nameOf(card!)" :data-tip="plain ? undefined : `${nameOf(card!)}|${noteOf(kind)}`">
    <AssetImage class="scene" :src="`seasalt/cards/${kind}`">
      <template #fallback>
        <svg class="scene" viewBox="0 0 320 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="320" height="440" fill="#faf3e4" /><path d="M96 0h224v150L96 60Z" fill="#fffdf7" /><path d="M96 60 320 150v110L96 210Z" fill="#f1e7d3" />
          <path d="M96 60 320 150M96 210l224 50M208 0 96 210M320 40 176 300" fill="none" stroke="#cdbb9b" stroke-width="2.400" opacity=".7" />
          <g stroke="#211b16" stroke-width="3" stroke-linejoin="round"><path d="M84 300 160 270l64 26 64-26 44 18v170H84Z" fill="#d2e2de" /><path d="M84 345l60-25 64 26 64-26 60 25v115H84Z" fill="#aecbcf" /><path d="M84 390l76-28 64 24 64-24 44 16v80H84Z" fill="#87aebb" /></g>
          <path d="M160 270v66M288 270v56M144 320l-16 60M272 320l16 46M224 386v54" fill="none" stroke="#211b16" stroke-width="1.600" opacity=".22" />
          <g class="figure" transform="translate(106 92) scale(1.030)" v-html="FIGURE[kind]" />
        </svg>
      </template>
    </AssetImage>
    <span class="band"><b>{{ KIND_NAME[kind] }}</b><span class="tone"><svg viewBox="0 0 12 12" aria-hidden="true"><path :d="MARK[color]" fill-rule="evenodd" /></svg><i>{{ COLOR_NAME[color] }}</i></span></span>
  </span>
  <span v-else class="sea-card reverse" role="img" aria-label="牌背">
    <CardBack class="scene" seal="海" tone="#4a9a94" />
  </span>
</template>

<style scoped>
.sea-card { --w0: #e6eee7; --w1: #b4d0d4; --w2: #8db3bf; position: relative; isolation: isolate; display: block; width: 100%; aspect-ratio: 8 / 11; overflow: hidden; border-radius: 9% / 6.500%; background: #faf3e4; container-type: inline-size; transition: transform .32s var(--ease-spring), box-shadow .24s, filter .2s; }
.sea-card { --thick: 0 2.500px 0 var(--ivory-edge), 0 4px 8px -2px #21181059; box-shadow: var(--thick), var(--lift-shadow, 0 0 #0000); }
/* 卡边一圈墨线，压在插画和色带上面 */
.sea-card::before { content: ''; position: absolute; z-index: 2; inset: 0; border: clamp(1px, 2.400cqw, 1.800px) solid #211b16; border-radius: inherit; pointer-events: none; }
[data-theme='dark'] .sea-card { filter: brightness(.88); } [data-theme='dark'] .reverse .scene { filter: none; }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.band { position: absolute; inset: 0 auto 0 0; display: flex; flex-direction: column; align-items: center; justify-content: space-between; width: 31cqw; padding: 5cqw 0 6cqw; background: #211b16; color: var(--c-ink); clip-path: polygon(0 0, 100% 0, 88% 34%, 100% 68%, 90% 100%, 0 100%); }
/* 色带是一条折过的彩纸：墨色底露出一线边，斜着的亮面是折痕 */
.band::before { content: ''; position: absolute; inset: 0 clamp(1px, 2.400cqw, 1.800px) 0 0; background: linear-gradient(100deg, #fffaf033 0 52%, #0000 52%), linear-gradient(168deg, #0000 33.600%, #211b1626 34%, #0000 40%), var(--c); clip-path: inherit; }
.band > * { position: relative; }
.band b, .band i { writing-mode: vertical-rl; text-orientation: upright; font-style: normal; letter-spacing: -.02em; }
.band b { font-size: clamp(11.500px, 18.500cqw, 25px); font-weight: 800; line-height: 1; } .band i { font-size: clamp(11px, 14cqw, 18px); font-weight: 600; line-height: 1; }
.tone { display: grid; justify-items: center; gap: 3cqw; } .tone svg { width: clamp(10px, 15cqw, 20px); height: clamp(10px, 15cqw, 20px); fill: currentColor; }
/* 太窄放不下字：只留图形和颜色图案，全名在说明里 */
@container (max-width: 47px) { .band { justify-content: flex-end; } .band b, .band i { display: none; } }
.glowing { box-shadow: 0 0 0 2.500px #f0b429, 0 0 14px #f6d365, var(--lift-shadow, 0 0 #0000); }
.picked { box-shadow: 0 0 0 3px var(--accent), 0 0 16px 2px #f6d365, var(--lift-shadow, 0 0 #0000); }
.dim, [data-theme='dark'] .dim { filter: brightness(.66) saturate(.7); }
</style>
