<script setup lang="ts">
/**
 * 一张牌：左侧色带写种类和颜色名，叠起来也看得见；右侧是用同色纸折出来的图形。不给 card 是牌背。
 * 尺寸由外层宽度决定。
 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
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
          <rect width="320" height="440" fill="#f3f8fa" /><path d="M96 0h224v150L96 60Z" fill="#fff" /><path d="M96 60 320 150v110L96 210Z" fill="#e6f1f5" />
          <path d="M96 296 160 270l64 26 64-26 32 14v156H96Z" fill="#cfe6ee" /><path d="M96 340l48-20 64 26 64-26 48 20v100H96Z" fill="#b3d7e4" /><path d="M96 386l64-24 64 24 64-24 32 12v66H96Z" fill="#93c4d6" />
          <g class="figure" transform="translate(106 92) scale(1.030)" v-html="FIGURE[kind]" />
        </svg>
      </template>
    </AssetImage>
    <span class="band"><b>{{ KIND_NAME[kind] }}</b><span class="tone"><svg viewBox="0 0 12 12" aria-hidden="true"><path :d="MARK[color]" fill-rule="evenodd" /></svg><i>{{ COLOR_NAME[color] }}</i></span></span>
  </span>
  <span v-else class="sea-card reverse" role="img" aria-label="牌背">
    <svg class="scene" viewBox="0 0 80 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="80" height="110" fill="#11647d" /><path d="M0 0h80L40 55Z" fill="#1b7f9b" /><path d="M0 110h80L40 55Z" fill="#0c4d62" /><path d="M0 0v110l40-55Z" fill="#156f89" />
      <path d="M40 24 62 55 40 86 18 55Z" fill="#f2f7f8" /><path d="M40 24 62 55H40Z" fill="#d5e4e9" /><path d="M40 86 18 55h22Z" fill="#bcd3db" /><path d="M40 86 62 55H40Z" fill="#9dbdc8" />
      <rect x="3.500" y="3.500" width="73" height="103" rx="5" fill="none" stroke="#ffffff66" stroke-width="1.200" />
    </svg>
  </span>
</template>

<style scoped>
.sea-card { --w0: #dff2f8; --w1: #a9d6e6; --w2: #7fbdd3; position: relative; display: block; width: 100%; aspect-ratio: 8 / 11; overflow: hidden; border-radius: 9% / 6.500%; background: #f3f8fa; container-type: inline-size; transition: transform .32s var(--ease-spring), box-shadow .24s, filter .2s; }
.sea-card { box-shadow: inset 0 0 0 1px #0d1b3033, 0 1px 2px #0003, 0 3px 9px #0003, var(--lift-shadow, 0 0 #0000); }
.scene { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.band { position: absolute; inset: 0 auto 0 0; display: flex; flex-direction: column; align-items: center; justify-content: space-between; width: 31cqw; padding: 5cqw 0 6cqw; background: linear-gradient(100deg, #ffffff2e 0 52%, #0000 52%), var(--c); color: var(--ink); clip-path: polygon(0 0, 100% 0, 88% 34%, 100% 68%, 90% 100%, 0 100%); }
.band b, .band i { writing-mode: vertical-rl; text-orientation: upright; font-style: normal; letter-spacing: -.02em; }
.band b { font-size: clamp(11.500px, 18.500cqw, 25px); font-weight: 800; line-height: 1; } .band i { font-size: clamp(11px, 14cqw, 18px); font-weight: 600; line-height: 1; }
.tone { display: grid; justify-items: center; gap: 3cqw; } .tone svg { width: clamp(10px, 15cqw, 20px); height: clamp(10px, 15cqw, 20px); fill: currentColor; }
/* 太窄放不下字：只留图形和颜色图案，全名在说明里 */
@container (max-width: 47px) { .band { justify-content: flex-end; } .band b, .band i { display: none; } }
.glowing { box-shadow: 0 0 0 2.500px #ffb703, 0 0 14px #ffb70399, 0 3px 9px #0003, var(--lift-shadow, 0 0 #0000); }
.picked { box-shadow: 0 0 0 3px var(--accent), 0 8px 20px -6px #0007, var(--lift-shadow, 0 0 #0000); }
.dim { filter: brightness(.62) saturate(.7); }
</style>
