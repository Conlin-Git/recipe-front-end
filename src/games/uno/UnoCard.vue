<script setup lang="ts">
/** UNO 牌面；id 为 null 时是牌背。左上角除了牌面还有颜色形状，手牌叠住时也能分辨颜色。lift：拿在手里、可以打出的牌才带扫光与按压。 */
import { computed } from 'vue'
import { cardName, faceOf } from './model'

const props = defineProps<{ id: string | null; lift?: boolean }>()
const TONES: Record<string, string> = { r: '#d8342c', y: '#f0b000', g: '#2d9848', b: '#1c6dcf', w: '#1b1c21' }
const tone = computed(() => (props.id ? TONES[props.id[0]!]! : '#1b1c21'))
const face = computed(() => (props.id ? faceOf(props.id) : ''))
const text = computed(() => ({ D: '+2', F: '+4' })[face.value] ?? (face.value >= '0' && face.value <= '9' ? face.value : ''))
/** 四色象限，椭圆半轴 36 × 60 */
const QUARTERS = [['r', 'M0 0V-60A36 60 0 0 0-36 0Z'], ['b', 'M0 0V-60A36 60 0 0 1 36 0Z'], ['y', 'M0 0V60A36 60 0 0 1-36 0Z'], ['g', 'M0 0V60A36 60 0 0 0 36 0Z']] as const
</script>

<template>
  <span class="uno-card" :class="{ 'card-lift': lift }"><svg viewBox="0 0 100 150" role="img" :aria-label="id ? cardName(id) : '牌背'">
    <rect x=".5" y=".5" width="99" height="149" rx="13" fill="#fff" stroke="#0003" />
    <rect x="6" y="6" width="88" height="138" rx="9" :fill="tone" />
    <template v-if="id">
      <g transform="translate(50 75) rotate(27)">
        <template v-if="id[0] === 'w'"><path v-for="[c, d] in QUARTERS" :key="c" :d="d" :fill="TONES[c]" /><ellipse rx="36" ry="60" fill="none" stroke="#fff" stroke-width="3" /></template>
        <ellipse v-else rx="36" ry="60" fill="#fff" />
      </g>
      <text v-if="text" class="big" x="50" y="75" :font-size="text.length > 1 ? 47 : 72" :fill="id[0] === 'w' ? '#fff' : tone" :stroke="id[0] === 'w' ? '#1b1c21' : '#0000'">{{ text }}</text>
      <g v-else-if="face === 'S'" fill="none" :stroke="tone" stroke-width="9"><circle cx="50" cy="75" r="24" /><path d="M33 92 67 58" /></g>
      <g v-else-if="face === 'R'" :fill="tone" transform="rotate(27 50 75)"><path d="M39 100V66H29L45 44 61 66H51v24a8 8 0 0 1-12 10z" transform="translate(-6 -3)" /><path d="M61 50v34h10L55 106 39 84h10V60a8 8 0 0 1 12-10z" transform="translate(6 3)" /></g>
      <g v-for="turn in [0, 180]" :key="turn" :transform="`rotate(${turn} 50 75)`">
        <text v-if="text" class="mini" x="11" y="31" :font-size="text.length > 1 ? 20 : 25">{{ text }}</text>
        <g v-else-if="face === 'S'" fill="none" stroke="#fff" stroke-width="3.6"><circle cx="21" cy="22" r="8.5" /><path d="M15 28 27 16" /></g>
        <g v-else-if="face === 'R'" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 25 25 15M25 15h-7M25 15v7M28 20 18 30M18 30h7M18 30v-7" /></g>
        <g v-else><path d="M21 22V13a9 9 0 0 0-9 9z" :fill="TONES.r" /><path d="M21 22V13a9 9 0 0 1 9 9z" :fill="TONES.b" /><path d="M21 22v9a9 9 0 0 1-9-9z" :fill="TONES.y" /><path d="M21 22v9a9 9 0 0 0 9-9z" :fill="TONES.g" /></g>
        <!-- 颜色形状：红圆、黄三角、绿方、蓝菱 -->
        <g fill="#fff" opacity=".92"><circle v-if="id[0] === 'r'" cx="19" cy="42" r="4.6" /><path v-else-if="id[0] === 'y'" d="M19 36.5l5.6 9.8H13.4z" /><rect v-else-if="id[0] === 'g'" x="14.6" y="37.4" width="8.8" height="8.8" rx="1" /><path v-else-if="id[0] === 'b'" d="M19 35.8l5.4 6.2-5.4 6.2-5.4-6.2z" /></g>
      </g>
    </template>
    <template v-else>
      <ellipse cx="50" cy="75" rx="36" ry="60" fill="#d8342c" transform="rotate(27 50 75)" />
      <text class="big logo" x="50" y="76" font-size="35" transform="rotate(-20 50 75)">UNO</text>
    </template>
  </svg></span>
</template>

<style scoped>
.uno-card { position: relative; display: block; width: 100%; aspect-ratio: 2 / 3; border-radius: 13% / 8.7%; filter: drop-shadow(0 2px 3px #0005); }
.uno-card > svg { width: 100%; height: 100%; }
/* 覆膜扑克的斜向高光，很淡，不影响认牌 */
.uno-card::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(135deg, #ffffff33, transparent 44%), radial-gradient(circle at 80% 85%, #0000001f, transparent 55%); pointer-events: none; }
.big { font-family: 'Arial Black', 'Helvetica Neue', Arial, sans-serif; font-weight: 900; font-style: italic; text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke-width: 7; stroke-linejoin: round; }
.logo { fill: #ffd84a; stroke: #1b1c21; letter-spacing: -2px; }
.mini { font-family: 'Arial Black', 'Helvetica Neue', Arial, sans-serif; font-weight: 900; font-style: italic; fill: #fff; }
</style>
