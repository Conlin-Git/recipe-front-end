<script setup lang="ts">
/** 一块板块的图形，画在以 (0,0) 为中心、半径 30 的尖顶六边形里。需放在 <svg> 内使用。 */
import { computed, useId } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { assetUrl } from '../../utils/gameAssets'
import { BUILDINGS, CLOISTERS, END_ANIMALS, END_BUILDING, TILES, type Kind } from './data'
import { COLORS } from './palette'

const props = defineProps<{ id: number }>()
const HEX = '26,-15 26,15 0,30 -26,15 -26,-15 0,-30'
const tile = computed(() => TILES[props.id]!)
const kind = computed<Kind>(() => tile.value.kind)
const label = computed(() => (kind.value === 'building' ? BUILDINGS[tile.value.sub]!.name : kind.value === 'cloister' ? CLOISTERS[tile.value.sub]!.name : ''))
/** 建筑小图：24 × 20 的线描 */
const ICONS = [
  'M-11 8V-3L0-9 11-3V8ZM-6 8V1H6V8M-6 4.500H6',
  'M-10 7 4-7M1-10 8-3 5 0-2-7ZM-2 8H10M-10-2-5 3',
  'M-6 9V-2L0-7 6-2V9ZM0-7V-12M-2.500-9.500H2.500M-2 9V4H2V9',
  'M-11-3H11L8-9H-8ZM-9-3V8M9-3V8M-9 3H9M-4-3V0M0-3V0M4-3V0',
  'M-10 8V-1L0-9 10-1V8ZM-3 8V2H3V8M5-5V-10H8V-3',
  'M-11-3 0-10 11-3ZM-8-3V6M-3-3V6M3-3V6M8-3V6M-11 8H11',
  'M-10 8V-2H10V8ZM-3-2V-10H3V-2M-3-10 0-13 3-10M-6 2V5M0 2V8M6 2V5',
  'M-5 9-4-4H4L5 9ZM-7-4H7L5-10H-5ZM0-10V-14M0-14 5-12.500 0-11M-1.500 2H1.500',
] as const
const icon = computed(() => ICONS[tile.value.sub]!)
/** 修道院徽章：每种能力一个图形，不用只靠名字分辨。空串表示「某某账簿」，借用对应建筑的图形 */
const BADGES: Record<number, string> = {
  0: 'M-12 7V-1L-6-7 0-1V7ZM0 7V-1L6-7 12-1V7ZM-7.500 7V2H-4.500V7M4.500 7V2H7.500V7',
  1: 'M-9 8 5-6M-3-9Q6-11 10-3M10 7A4 4 0 1 0 2 7ZM6 1A2 2 0 1 0 6-3 2 2 0 1 0 6 1',
  2: 'M0-10V8M-6 8H6M-10-6H10M-10-6-14 2H-6ZM10-6 6 2H14Z',
  3: 'M0-6A2.500 2.500 0 1 0 0-11 2.500 2.500 0 1 0 0-6M-4 9V0Q0-5 4 0V9M-12-6H-5V1H-12ZM-5-2-3-1',
  4: 'M-13 4H13L9 9H-9ZM-5 4V-9M5 4V-9M-5-8Q0-5-1 1H-5M5-8Q11-5 10 1H5',
  5: 'M-11-7H11V-2A2.500 2.500 0 0 0 11 3V8H-11V3A2.500 2.500 0 0 0-11-2ZM-3-4V5M2-3H6M2 1H6',
  6: 'M-9 9V-6A4 4 0 0 1-1-6V-4M3 1A3 3 0 0 1 6-4 4 4 0 0 1 12 0 3 3 0 0 1 9 5H5A3 3 0 0 1 3 1M5 5V9M9 5V9',
  7: 'M-13 0H-5M-9-4V4M4-3Q4-7 8-7T12-3Q12 0 4 6H12',
  8: 'M-13 9H13M-11 9V5M-6 9V6M-1 9V5M4 9V6M9 9V5M-7 1V-5L-1-10 5-5V1Z',
  9: 'M-13-3Q-9-7-5-3T3-3 11-3M-13 3Q-9-1-5 3T3 3 11 3M-13 9Q-9 5-5 9T3 9 11 9M6-10H12M9-13V-7',
  10: 'M-11 7-12-5-5 0 0-9 5 0 12-5 11 7ZM-11 3H11',
  11: 'M-11-2H11L8 8H-8ZM-6-2 0-11 6-2M-4 1V5M0 1V5M4 1V5',
  12: 'M-3 8A8 8 0 1 0-3-8 8 8 0 1 0-3 8M-6-3-3 1 0-3M-3 1V5M-6 1H0M9-8V0M5-4H13',
  13: 'M-11 8-2-1M-6-7 1-11 6-6 2 1ZM5 8V2L1 6H8',
  14: 'M-12 7Q-6-8 0 1T12-7M-12 7V7.100M0 1V1.100M12-7V-7.100M8-9 12-7 10-3',
  23: 'M-6 7Q-6 0 0 0T6 7Q3 9 0 7T-6 7M-9-1A1.800 2.500 0 1 0-9-6 1.800 2.500 0 1 0-9-1M-3.500-5A1.800 2.500 0 1 0-3.500-10 1.800 2.500 0 1 0-3.500-5M3.500-5A1.800 2.500 0 1 0 3.500-10 1.800 2.500 0 1 0 3.500-5M9-1A1.800 2.500 0 1 0 9-6 1.800 2.500 0 1 0 9-1',
  24: 'M-8-10H4L8-6V9H-8ZM4-10V-6H8M-4-3H4M-4 1H4M-4 5H1',
  25: 'M-6-11-2-3M6-11 2-3M0 9A6.500 6.500 0 1 0 0-4 6.500 6.500 0 1 0 0 9M0-1 1.200 1.600 4 1.900 2 4 2.500 6.500 0 5.200-2.500 6.500-2 4-4 1.900-1.200 1.600Z',
}
const book = computed(() => kind.value === 'cloister' && tile.value.sub >= END_BUILDING && tile.value.sub < END_ANIMALS)
const badge = computed(() => (book.value ? ICONS[tile.value.sub - END_BUILDING]! : BADGES[tile.value.sub]!))
/** 可替换素材：六色底纹与 26 枚修道院徽章 */
const TEXTURE: Record<Kind, string> = { castle: 'castle', ship: 'ship', pasture: 'animal', mine: 'mine', building: 'building', cloister: 'cloister' }
const texture = computed(() => `burgundy/hex-bg/${TEXTURE[kind.value]}`)
const clip = `hexclip-${useId()}`
</script>

<template>
  <g class="tile" stroke-linejoin="round" stroke-linecap="round">
    <polygon :points="HEX" :fill="COLORS[kind]" stroke="#211b16" stroke-width="2.200" />
    <template v-if="assetUrl(texture)"><clipPath :id="clip"><polygon :points="HEX" /></clipPath><AssetImage svg :src="texture" x="-30" y="-30" width="60" height="60" :clip-path="`url(#${clip})`" /></template>
    <path d="M-23.500 13.500V-13.500L0-27" fill="none" stroke="#fffdf7" stroke-opacity=".55" stroke-width="1.500" /><path d="M-23 14 0 27 23 14V-12" fill="none" stroke="#211b16" stroke-opacity=".2" stroke-width="2.600" />
    <!-- 名字写在一条象牙纸签上，缩到最小也看得清 -->
    <path v-if="label" d="M-26 5.500H26V15L22.500 17H-22.500L-26 15Z" fill="#fffdf7" stroke="#211b16" stroke-width="1.300" />
    <path v-if="kind === 'building'" :d="icon" transform="translate(0,-6)" fill="#fffdf7" stroke="#211b16" stroke-width="1.700" />
    <g v-else-if="kind === 'cloister'" transform="translate(0,-8.500)">
      <AssetImage svg :src="`burgundy/cloisters/c${tile.sub}`" x="-15" y="-15" width="30" height="30"><template #fallback>
        <circle r="14" :fill="book ? '#f6d365' : '#fffdf7'" stroke="#211b16" stroke-width="1.500" /><path :d="badge" :transform="book ? 'translate(0,1) scale(.8)' : 'scale(.8)'" fill="none" stroke="#211b16" stroke-width="1.900" />
      </template></AssetImage>
    </g>
    <g v-else-if="kind === 'castle'" stroke="#211b16" stroke-width="1.800">
      <path d="M0-14V-23" fill="none" /><path d="M0-23 9-19.500 0-16Z" fill="#f6d365" stroke-width="1.500" /><path d="M-14 14V-6H-10V-10H-6V-6H-3V-14H3V-6H6V-10H10V-6H14V14Z" fill="#fffdf7" /><path d="M-4 14V7A4 4 0 0 1 4 7V14Z" fill="#6b4e38" stroke-width="1.500" /><path d="M-10 0V3M10 0V3M0-8V-5" fill="none" stroke-width="1.700" />
    </g>
    <g v-else-if="kind === 'mine'" stroke="#211b16" stroke-width="1.700">
      <path d="M-18 13-6-11 0 0 5-6 18 13Z" fill="#d9cfc2" /><path d="M-6-11-10.500-2-6.500 0-3.500-4Z" fill="#fffdf7" stroke-width="1.300" /><path d="M-5 13V7A5 5 0 0 1 5 7V13Z" fill="#4a4037" stroke-width="1.500" /><path d="M10 5 13.500 9 10 13 6.500 9Z" fill="#f6d365" stroke-width="1.300" />
    </g>
    <g v-else-if="kind === 'ship'" stroke="#211b16" stroke-width="1.600">
      <path d="M0-19V6" fill="none" stroke-width="2" /><path d="M1.500-17C12-13 14-3 13 3H1.500Z" fill="#fffdf7" /><path d="M-1.500-12C-9-8-11-1-11 3H-1.500Z" fill="#f3ecde" /><path d="M-16 6H16L11 14H-11Z" fill="#a87442" /><path d="M-18 19Q-13 15-8 19T2 19T12 19" fill="none" stroke="#fffdf7" stroke-opacity=".85" stroke-width="1.700" />
    </g>
    <g v-else>
      <g transform="translate(0,-6)" stroke="#211b16" stroke-width="1.400">
        <g v-if="tile.sub === 0"><path d="M-9-6C-15-7-15-12-12-13-11-10-8-9-6-9M9-6C15-7 15-12 12-13 11-10 8-9 6-9" fill="#f3e3c3" /><path d="M-8-9H8L9 0 5 9H-5L-9 0Z" fill="#96613a" /><ellipse cy="6" rx="6" ry="4" fill="#f0c9a8" /><circle cx="-4" cy="-2" r="1.600" fill="#fffdf7" stroke="none" /><circle cx="4" cy="-2" r="1.600" fill="#fffdf7" stroke="none" /></g>
        <g v-else-if="tile.sub === 1"><path d="M-10 0A5 5 0 0 1-8-8 6 6 0 0 1 0-12 6 6 0 0 1 8-8 5 5 0 0 1 10 0 5 5 0 0 1 5 6H-5A5 5 0 0 1-10 0Z" fill="#fffdf7" /><path d="M-5-3H5L4 5 0 9-4 5Z" fill="#4a4037" /><circle cx="-2" cy="0" r="1.100" fill="#fffdf7" stroke="none" /><circle cx="2" cy="0" r="1.100" fill="#fffdf7" stroke="none" /></g>
        <g v-else-if="tile.sub === 2"><path d="M-9-10-3-8-9-2ZM9-10 3-8 9-2Z" fill="#d97b8c" /><circle r="9.500" fill="#f0a6b2" /><ellipse cy="3" rx="5" ry="3.600" fill="#d97b8c" stroke-width="1.200" /><g fill="#211b16" stroke="none"><circle cx="-1.700" cy="3" r="1" /><circle cx="1.700" cy="3" r="1" /><circle cx="-3.500" cy="-3" r="1.300" /><circle cx="3.500" cy="-3" r="1.300" /></g></g>
        <g v-else><path d="M-4-8C-4-13-1-12 0-10 1-13 4-12 4-8Z" fill="#d94a2b" /><path d="M-5-7A6 6 0 0 1 6-5C12-6 13 0 11 4 8 10-6 10-8 3-9-1-6-3-5-7Z" fill="#fffdf7" /><path d="M-5-5-11-3-5-1Z" fill="#e6ae47" /><circle cx="-1" cy="-4.500" r="1.300" fill="#211b16" stroke="none" /></g>
      </g>
      <text y="19.500" class="count">×{{ tile.n }}</text>
    </g>
    <text v-if="label" y="14.900" class="name" :textLength="label.length > 4 ? 40 : undefined" lengthAdjust="spacingAndGlyphs">{{ label }}</text>
  </g>
</template>

<style scoped>
text { font-weight: 800; text-anchor: middle; pointer-events: none; }
.name { fill: #211b16; font-size: 10.5px; }
.count { fill: #fffdf7; font-size: 13.5px; paint-order: stroke; stroke: #211b16; stroke-width: 3.200px; stroke-linejoin: round; }
</style>
