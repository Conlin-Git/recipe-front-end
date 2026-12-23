<script setup lang="ts">
/** 贵族肖像：优先用 public/game-assets/splendor/nobles 里的图，没有时画几何肖像。十位的发型、头饰、衣领和宝石各不相同。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { nobleOf } from './cards'

const props = defineProps<{ id: string }>()
const SKIN = ['#f3cfae', '#e6b48c', '#f7dcc2', '#c98f66', '#f0c6a0'] as const
const HAIR = ['#4a2c1b', '#c98a3a', '#2a2230', '#8c3b22', '#d9d3c6'] as const
const ROBE = ['#ece7da', '#2f6bc9', '#1f9d62', '#c93a3c', '#3b3f4c'] as const
const GEM = ['#fdfaf0', '#6fa8ff', '#5fe0a5', '#ff7f79', '#8d93a6'] as const
const index = Number(props.id.slice(1))
const [main, second] = nobleOf(props.id).cost.flatMap((n, c) => (n ? [c] : [])) as [number, number]
const skin = SKIN[index % 5]!, hair = HAIR[(index * 3 + 1) % 5]!
/** 0 长发 1 短发加胡子 2 盘发 3 卷发 4 兜帽 */
const style = index % 5
/** 0 王冠 1 羽帽 2 额饰 */
const hat = (index + Math.floor(index / 5)) % 3
</script>

<template>
  <AssetImage :src="`splendor/nobles/noble-${index}`">
    <template #fallback>
      <svg viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="80" height="80" fill="#4b3170" /><circle cx="40" cy="34" r="30" fill="#7c5aa8" opacity=".55" /><path d="M0 80V52q40-22 80 0v28z" fill="#2c1a45" opacity=".6" />
        <path v-if="style === 0" d="M20 58V32a20 20 0 0 1 40 0v26q-6 4-10 0H30q-4 4-10 0Z" :fill="hair" /><path v-else-if="style === 4" d="M16 62V34a24 24 0 0 1 48 0v28Z" :fill="ROBE[second]" />
        <g v-else-if="style === 3" :fill="hair"><circle cx="24" cy="30" r="9" /><circle cx="56" cy="30" r="9" /><circle cx="22" cy="42" r="8" /><circle cx="58" cy="42" r="8" /><circle cx="40" cy="20" r="14" /></g>
        <path d="M8 80q2-22 24-24h16q22 2 24 24Z" :fill="ROBE[main]" /><path d="M24 80q4-14 16-20 12 6 16 20Z" :fill="ROBE[second]" /><path d="M34 50h12v10l-6 6-6-6Z" :fill="skin" /><path d="M34 54q6 5 12 0v4q-6 5-12 0Z" fill="#000" opacity=".14" />
        <path d="M27 34a13 14 0 0 1 26 0v6a13 14.500 0 0 1-26 0Z" :fill="skin" />
        <path v-if="style === 1" d="M27 41q4 5 13 3 9 2 13-3 0 14-13 15-13-1-13-15Zm9 4q4 2.500 8 0-1 3-4 3t-4-3Z" fill-rule="evenodd" :fill="hair" /><path v-if="style !== 4" d="M26 35q-1-16 14-17 15 1 14 17-3-9-14-9t-14 9Z" :fill="hair" /><circle v-if="style === 2" cx="40" cy="13" r="7" :fill="hair" />
        <path d="M32.500 35.500q2.500-1.800 5 0M42.500 35.500q2.500-1.800 5 0" fill="none" :stroke="hair" stroke-width="1.400" stroke-linecap="round" /><circle cx="35" cy="39" r="1.500" fill="#2a1d1a" /><circle cx="45" cy="39" r="1.500" fill="#2a1d1a" /><path d="M37.500 47q2.500 1.600 5 0" fill="none" stroke="#9c4a3c" stroke-width="1.400" stroke-linecap="round" />
        <g v-if="hat === 0"><path d="M27 24V13l6.500 5L40 9l6.500 9 6.500-5v11q-13-4-26 0Z" fill="#f0bd3a" stroke="#8a5d06" stroke-width="1" stroke-linejoin="round" /><circle cx="40" cy="19" r="2.400" :fill="GEM[main]" /></g>
        <g v-else-if="hat === 1"><path d="M20 25q20-12 40 0-2-15-20-16-18 1-20 16Z" :fill="ROBE[main]" /><path d="M20 25q20-11 40 0v3q-20-10-40 0Z" fill="#f0bd3a" /><path d="M52 18q12-14 14 2-6-4-12 3Z" fill="#fbf4e2" /></g>
        <g v-else><path d="M27 27q13-7 26 0" fill="none" stroke="#f0bd3a" stroke-width="2.200" /><path d="m40 21 3 4-3 4.500-3-4.500Z" :fill="GEM[main]" stroke="#8a5d06" stroke-width=".8" /></g>
        <path d="M31 61q9 11 18 0" fill="none" stroke="#f0bd3a" stroke-width="2" /><path d="m40 63 4.500 5-4.500 6.500-4.500-6.500Z" :fill="GEM[main]" stroke="#fff" stroke-opacity=".7" stroke-width=".8" /><path d="m40 63 1.600 5-1.600 6.500-1.600-6.500Z" fill="#fff" opacity=".4" />
      </svg>
    </template>
  </AssetImage>
</template>
