<script setup lang="ts">
/** 贵族肖像：优先用 public/game-assets/splendor/nobles 里的图，没有时画几何肖像。十位的发型、头饰、衣领和宝石各不相同。 */
import AssetImage from '../../components/games/AssetImage.vue'
import { nobleOf } from './cards'

const props = defineProps<{ id: string; /** 只要人，不要底色 */ bare?: boolean }>()
const SKIN = ['#f3cfae', '#e6b48c', '#f7dcc2', '#c98f66', '#f0c6a0'] as const
const HAIR = ['#5c3a24', '#cf9443', '#3a2f28', '#9a4326', '#ded3c0'] as const
const ROBE = ['#f6efdf', '#3473ab', '#35895f', '#d94a2b', '#5a4d43'] as const
const GEM = ['#fffdf7', '#8fbfe0', '#8fcfa6', '#f08a6c', '#8f8273'] as const
/** 底色跟着第一件衣袍走的浅水彩 */
const BACK = ['#ecd7ab', '#c5dbe6', '#c7dcc0', '#f3c5b1', '#d8ccbc'] as const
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
      <svg viewBox="0 0 80 80" preserveAspectRatio="xMidYMid slice" stroke="#211b16" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
        <g v-if="!bare" stroke="none"><rect width="80" height="80" :fill="BACK[main]" /><circle cx="40" cy="34" r="29" fill="#fffaf0" opacity=".72" /><path d="M0 80V52q40-22 80 0v28z" fill="#c98f4c" opacity=".28" /></g>
        <path v-if="style === 0" d="M20 58V32a20 20 0 0 1 40 0v26q-6 4-10 0H30q-4 4-10 0Z" :fill="hair" /><path v-else-if="style === 4" d="M16 62V34a24 24 0 0 1 48 0v28Z" :fill="ROBE[second]" />
        <g v-else-if="style === 3" :fill="hair"><circle cx="24" cy="30" r="9" /><circle cx="56" cy="30" r="9" /><circle cx="22" cy="42" r="8" /><circle cx="58" cy="42" r="8" /><circle cx="40" cy="20" r="14" /></g>
        <path d="M8 82q2-24 24-26h16q22 2 24 26Z" :fill="ROBE[main]" /><path d="M24 82q4-16 16-22 12 6 16 22Z" :fill="ROBE[second]" /><path d="M34 50h12v10l-6 6-6-6Z" :fill="skin" /><path d="M35 54.500q5 4 10 0v3q-5 4-10 0Z" fill="#211b16" stroke="none" opacity=".16" />
        <path d="M27 34a13 14 0 0 1 26 0v6a13 14.500 0 0 1-26 0Z" :fill="skin" />
        <path v-if="style === 1" d="M27 41q4 5 13 3 9 2 13-3 0 14-13 15-13-1-13-15Zm9 4q4 2.500 8 0-1 3-4 3t-4-3Z" fill-rule="evenodd" :fill="hair" stroke-width="1.300" /><path v-if="style !== 4" d="M26 35q-1-16 14-17 15 1 14 17-3-9-14-9t-14 9Z" :fill="hair" /><circle v-if="style === 2" cx="40" cy="13" r="7" :fill="hair" />
        <path d="M32.500 35.500q2.500-1.800 5 0M42.500 35.500q2.500-1.800 5 0" fill="none" stroke-width="1.400" /><g fill="#211b16" stroke="none"><circle cx="35" cy="39" r="1.600" /><circle cx="45" cy="39" r="1.600" /></g><g fill="#e66487" stroke="none" opacity=".35"><circle cx="31.500" cy="43" r="2.600" /><circle cx="48.500" cy="43" r="2.600" /></g><path d="M37.500 47q2.500 1.600 5 0" fill="none" stroke="#a63218" stroke-width="1.500" />
        <g v-if="hat === 0"><path d="M27 24V13l6.500 5L40 9l6.500 9 6.500-5v11q-13-4-26 0Z" fill="#f6d365" /><circle cx="40" cy="19" r="2.400" :fill="GEM[main]" stroke-width="1" /></g>
        <g v-else-if="hat === 1"><path d="M20 25q20-12 40 0-2-15-20-16-18 1-20 16Z" :fill="ROBE[main]" /><path d="M20 25q20-11 40 0v3.500q-20-10-40 0Z" fill="#f6d365" stroke-width="1.300" /><path d="M52 18q12-14 14 2-6-4-12 3Z" fill="#fffdf7" stroke-width="1.300" /></g>
        <g v-else><path d="M27 27q13-7 26 0" fill="none" stroke-width="4.400" /><path d="M27 27q13-7 26 0" fill="none" stroke="#f6d365" stroke-width="2.200" /><path d="m40 21 3 4-3 4.500-3-4.500Z" :fill="GEM[main]" stroke-width="1" /></g>
        <path d="M31 61q9 11 18 0" fill="none" stroke-width="4" /><path d="M31 61q9 11 18 0" fill="none" stroke="#f6d365" stroke-width="2" /><path d="m40 63 4.500 5-4.500 6.500-4.500-6.500Z" :fill="GEM[main]" stroke-width="1.200" /><path d="m40 63.800 1.600 4.200-1.600 5.500-1.600-5.500Z" fill="#fffdf7" stroke="none" opacity=".5" />
      </svg>
    </template>
  </AssetImage>
</template>
