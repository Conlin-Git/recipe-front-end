<script setup lang="ts">
/** 一块板块的图形，画在以 (0,0) 为中心、半径 30 的尖顶六边形里。需放在 <svg> 内使用。 */
import { computed } from 'vue'
import { BUILDINGS, CLOISTERS, TILES, type Kind } from './data'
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
</script>

<template>
  <g class="tile">
    <polygon :points="HEX" :fill="COLORS[kind]" stroke="#0003" stroke-width="1.5" stroke-linejoin="round" />
    <polygon points="22,-12.700 22,12.700 0,25.400 -22,12.700 -22,-12.700 0,-25.400" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.4" stroke-linejoin="round" />
    <g v-if="kind === 'building'" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-5)"><path :d="icon" /></g>
    <g v-else-if="kind === 'cloister'" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-7)">
      <path d="M-8 8V-3A8 8 0 0 1 8-3V8ZM0-11V8M-8 0H8" /><circle r="2.600" fill="#ffe08a" stroke="none" />
    </g>
    <g v-else-if="kind === 'castle'" fill="#fff">
      <path d="M-14 14V-6H-10V-10H-6V-6H-3V-14H3V-6H6V-10H10V-6H14V14H4V7A4 4 0 0 0-4 7V14Z" /><path d="M0-14V-21L8-18 0-15" fill="#ffd34d" />
    </g>
    <g v-else-if="kind === 'mine'">
      <path d="M-18 13-6-9 0 0 5-6 18 13Z" fill="#e8ecf1" /><path d="M-6-9-10-1-6 1-3-3Z" fill="#fff" /><path d="M-5 13V7A5 5 0 0 1 5 7V13Z" fill="#39424d" /><path d="M9 6 12 9 9 12 6 9Z" fill="#ffd34d" />
    </g>
    <g v-else-if="kind === 'ship'">
      <path d="M-16 6H16L11 14H-11Z" fill="#6b3f22" /><path d="M0-17V6" stroke="#6b3f22" stroke-width="2" /><path d="M1-16C12-12 14-3 13 3H1Z" fill="#fff" /><path d="M-1-11C-9-7-11-1-11 3H-1Z" fill="#e6eef5" /><path d="M-18 18Q-13 14-8 18T2 18T12 18T18 17" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" />
    </g>
    <g v-else>
      <g transform="translate(0,-6)" stroke-linejoin="round">
        <g v-if="tile.sub === 0"><path d="M-9-6C-15-7-15-12-12-13-11-10-8-9-6-9M9-6C15-7 15-12 12-13 11-10 8-9 6-9" fill="#f3e3c3" /><path d="M-8-9H8L9 0 5 9H-5L-9 0Z" fill="#7a4a2c" /><ellipse cy="6" rx="6" ry="4" fill="#efc7a8" /><circle cx="-4" cy="-2" r="1.500" fill="#fff" /><circle cx="4" cy="-2" r="1.500" fill="#fff" /></g>
        <g v-else-if="tile.sub === 1"><path d="M-10 0A5 5 0 0 1-8-8 6 6 0 0 1 0-12 6 6 0 0 1 8-8 5 5 0 0 1 10 0 5 5 0 0 1 5 6H-5A5 5 0 0 1-10 0Z" fill="#fff" /><path d="M-5-3H5L4 5 0 9-4 5Z" fill="#3d3a3a" /><circle cx="-2" cy="0" r="1" fill="#fff" /><circle cx="2" cy="0" r="1" fill="#fff" /></g>
        <g v-else-if="tile.sub === 2"><path d="M-9-10-3-8-9-2ZM9-10 3-8 9-2Z" fill="#d97f92" /><circle r="9.500" fill="#f2a5b3" /><ellipse cy="3" rx="5" ry="3.600" fill="#d97f92" /><circle cx="-1.700" cy="3" r="1" fill="#7c3b49" /><circle cx="1.700" cy="3" r="1" fill="#7c3b49" /><circle cx="-3.500" cy="-3" r="1.200" fill="#4a2730" /><circle cx="3.500" cy="-3" r="1.200" fill="#4a2730" /></g>
        <g v-else><path d="M-4-8C-4-13-1-12 0-10 1-13 4-12 4-8Z" fill="#d63b34" /><path d="M-5-7A6 6 0 0 1 6-5C12-6 13 0 11 4 8 10-6 10-8 3-9-1-6-3-5-7Z" fill="#fdf6e6" /><path d="M-5-5-11-3-5-1Z" fill="#f0a52c" /><circle cx="-1" cy="-4.500" r="1.200" fill="#3a2a1a" /></g>
      </g>
      <text y="20" class="count">×{{ tile.n }}</text>
    </g>
    <text v-if="label" y="16" class="name" :textLength="label.length > 4 ? 40 : undefined" lengthAdjust="spacingAndGlyphs">{{ label }}</text>
  </g>
</template>

<style scoped>
text { fill: #fff; font-weight: 700; text-anchor: middle; pointer-events: none; paint-order: stroke; stroke: #0005; stroke-width: 1.6px; stroke-linejoin: round; }
.name { font-size: 10.5px; }
.count { font-size: 13px; }
</style>
