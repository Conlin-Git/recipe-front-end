<script setup lang="ts">
/** UNO 牌面；id 为 null 时是牌背。左上角除了牌面还有颜色形状，手牌叠住时也能分辨颜色。lift：拿在手里、可以打出的牌才带扫光与按压。 */
import { computed } from 'vue'
import CardBack from '../shared/CardBack.vue'
import { cardName, faceOf } from './model'

const props = defineProps<{ id: string | null; lift?: boolean }>()
/** 朱砂、黄铜、抹茶、晴空四种水彩；黄铜和抹茶比全站主色亮一档，和朱砂、晴空拉开明度，手牌压暗时也不混 */
const TONES: Record<string, string> = { r: '#d94a2b', y: '#dd9f2c', g: '#3b8a5c', b: '#2d6699', w: '#362d26' }
const tone = computed(() => TONES[props.id?.[0] ?? 'w']!)
const face = computed(() => (props.id ? faceOf(props.id) : ''))
const text = computed(() => ({ D: '+2', F: '+4' })[face.value] ?? (face.value >= '0' && face.value <= '9' ? face.value : ''))
/** 万能牌的四色拼扇：扇钉在 0 0，半径 48，每瓣 36° */
const BLADES = [['r', 'M0 0-45.6-14.8A48 48 0 0 1-28.2-38.8Z'], ['y', 'M0 0-28.2-38.8A48 48 0 0 1 0-48Z'], ['g', 'M0 0V-48A48 48 0 0 1 28.2-38.8Z'], ['b', 'M0 0 28.2-38.8A48 48 0 0 1 45.6-14.8Z']] as const
</script>

<template>
  <span class="uno-card" :class="{ 'card-lift': lift }">
    <span v-if="!id" class="back" role="img" aria-label="牌背"><CardBack /></span>
    <svg v-else viewBox="0 0 100 150" role="img" :aria-label="cardName(id)">
      <rect x="1.200" y="1.200" width="97.600" height="147.600" rx="12" fill="#fffdf7" stroke="#211b16" stroke-width="2.400" />
      <rect x="7" y="7" width="86" height="136" rx="8" :fill="tone" />
      <!-- 水彩晕染：上沿水多颜色浅，下沿积色 -->
      <path d="M7 62V15a8 8 0 0 1 8-8h70a8 8 0 0 1 8 8v22C70 30 34 40 7 62Z" fill="#fffdf7" opacity=".13" /><path d="M7 116c26 14 58 8 86-10v29a8 8 0 0 1-8 8H15a8 8 0 0 1-8-8Z" fill="#211b16" opacity=".1" />
      <ellipse rx="36" ry="60" transform="translate(50 75) rotate(27)" fill="#fffdf7" stroke="#211b16" stroke-width="2" />
      <g v-if="id[0] === 'w'" transform="translate(50 101)" stroke="#211b16" stroke-width="2.200" stroke-linejoin="round"><path v-for="[c, d] in BLADES" :key="c" :d="d" :fill="TONES[c]" /><path d="M-15.200-4.900A16 16 0 0 1 15.200-4.900L0 0Z" fill="#f3ecde" /><circle r="3.400" fill="#f6d365" /></g>
      <text v-if="text" class="big" x="50" y="75" :font-size="text.length > 1 ? 47 : 72" :fill="id[0] === 'w' ? '#fffdf7' : tone">{{ text }}</text>
      <g v-else-if="face === 'S'" fill="none" stroke-linecap="round"><g stroke="#211b16" stroke-width="13.500"><circle cx="50" cy="75" r="24" /><path d="M33 92 67 58" /></g><g :stroke="tone" stroke-width="9"><circle cx="50" cy="75" r="24" /><path d="M33 92 67 58" /></g></g>
      <g v-else-if="face === 'R'" :fill="tone" stroke="#211b16" stroke-width="2.400" stroke-linejoin="round" transform="rotate(27 50 75)"><path d="M39 100V66H29L45 44 61 66H51v24a8 8 0 0 1-12 10z" transform="translate(-6 -3)" /><path d="M61 50v34h10L55 106 39 84h10V60a8 8 0 0 1 12-10z" transform="translate(6 3)" /></g>
      <g v-for="turn in [0, 180]" :key="turn" :transform="`rotate(${turn} 50 75)`">
        <text v-if="text" class="mini" x="11" y="31" :font-size="text.length > 1 ? 20 : 25">{{ text }}</text>
        <g v-else-if="face === 'S'" fill="none" stroke-linecap="round"><g stroke="#211b16" stroke-width="6.400"><circle cx="21" cy="22" r="8.500" /><path d="M15 28 27 16" /></g><g stroke="#fffdf7" stroke-width="3.600"><circle cx="21" cy="22" r="8.500" /><path d="M15 28 27 16" /></g></g>
        <g v-else-if="face === 'R'" fill="none" stroke-linecap="round" stroke-linejoin="round"><path v-for="[c, w] in [['#211b16', 6.4], ['#fffdf7', 3.6]]" :key="c" :stroke="c" :stroke-width="w" d="M15 25 25 15M25 15h-7M25 15v7M28 20 18 30M18 30h7M18 30v-7" /></g>
        <g v-else stroke="#fffdf7" stroke-width="1.300" stroke-linejoin="round"><path d="M21 22V13a9 9 0 0 0-9 9z" :fill="TONES.r" /><path d="M21 22V13a9 9 0 0 1 9 9z" :fill="TONES.b" /><path d="M21 22v9a9 9 0 0 1-9-9z" :fill="TONES.y" /><path d="M21 22v9a9 9 0 0 0 9-9z" :fill="TONES.g" /></g>
        <!-- 颜色形状：红圆、黄三角、绿方、蓝菱 -->
        <g fill="#fffdf7" stroke="#211b16" stroke-width="1.300" stroke-linejoin="round"><circle v-if="id[0] === 'r'" cx="19" cy="42" r="4.6" /><path v-else-if="id[0] === 'y'" d="M19 36.5l5.6 9.8H13.4z" /><rect v-else-if="id[0] === 'g'" x="14.6" y="37.4" width="8.8" height="8.8" rx="1" /><path v-else-if="id[0] === 'b'" d="M19 35.8l5.4 6.2-5.4 6.2-5.4-6.2z" /></g>
      </g>
    </svg>
  </span>
</template>

<style scoped>
/* --thick 由外层按牌的大小给：座位上的小牌背用不了正常的卡厚 */
.uno-card { position: relative; display: block; width: 100%; aspect-ratio: 2 / 3; border-radius: 13% / 8.7%; box-shadow: 0 var(--thick, 2.5px) 0 var(--ivory-edge), 0 calc(var(--thick, 2.5px) * 2) 8px -3px rgba(38, 28, 16, .34), var(--lift-shadow, 0 0 #0000); }
.uno-card > svg { width: 100%; height: 100%; }
.back { position: absolute; inset: 0; overflow: hidden; border: var(--line, 1.5px) solid var(--ink); border-radius: inherit; }
/* 覆膜卡纸的斜向暖白高光，很淡，不影响认牌 */
.uno-card::before { content: ''; position: absolute; z-index: 1; inset: 0; border-radius: inherit; background: linear-gradient(135deg, #fff8e42e, transparent 44%); pointer-events: none; }
[data-theme='dark'] .uno-card > svg { filter: brightness(.88) sepia(.14); }
.big { font-family: 'Arial Black', 'Helvetica Neue', Arial, sans-serif; font-weight: 900; font-style: italic; text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke: #211b16; stroke-width: 6; stroke-linejoin: round; }
.mini { font-family: 'Arial Black', 'Helvetica Neue', Arial, sans-serif; font-weight: 900; font-style: italic; fill: #fffdf7; paint-order: stroke; stroke: #211b16; stroke-width: 3; stroke-linejoin: round; }
</style>
