<script setup lang="ts">
/** 发展卡插画：一级矿洞工坊、二级远洋商船、三级皇家宫殿，各按五种宝石配色，水彩平涂加墨线。可用 public/game-assets/splendor/tiers 里的图替换。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'

const props = defineProps<{ level: 1 | 2 | 3; color: number }>()
/** 天空上、天空下、远景、近景、点缀 */
const TONES = [
  ['#fffaf0', '#f3e4c6', '#dcc79d', '#a88f68', '#fffdf7'], ['#e3eef2', '#94bbd8', '#4c86b8', '#26547f', '#fffaf0'], ['#eaf1da', '#9ec79f', '#4d9670', '#235c42', '#fbf7e4'],
  ['#fde8d8', '#f0a081', '#d4502f', '#872a16', '#fff3e2'], ['#ece3d6', '#ab9d8d', '#6a5e53', '#332b25', '#f8f0e2'],
] as const
const t = computed(() => TONES[props.color]!)
const sky = computed(() => `sp-sky-${props.level}-${props.color}`)
</script>

<template>
  <AssetImage :src="`splendor/tiers/l${level}-c${color}`" class="art">
    <template #fallback>
      <svg class="art" viewBox="0 0 100 138" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient :id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" :stop-color="t[0]" /><stop offset="1" :stop-color="t[1]" /></linearGradient></defs>
        <rect width="100" height="138" :fill="`url(#${sky})`" />
        <g v-if="level === 1" stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
          <path d="M-3 96V58l21-20 16 16 20-30 20 26 12-12 17 18v40Z" :fill="t[2]" stroke="none" opacity=".5" /><path d="M54 24l8 11-7 4-5-5-6 6Z" :fill="t[4]" stroke="none" opacity=".9" /><path d="M-3 141V92l19-16 18 10 18-14 22 16 29-12v65Z" :fill="t[2]" />
          <path d="M26 138V112a24 22 0 0 1 48 0v26Z" :fill="t[3]" /><path d="M26 138V112a24 22 0 0 1 48 0v26M22 112h56" fill="none" stroke-width="7" /><path d="M26 138V112a24 22 0 0 1 48 0v26M22 112h56" fill="none" stroke="#c98f4c" stroke-width="3.600" /><circle cx="50" cy="104" r="11" fill="#f6d365" stroke="none" opacity=".35" /><circle cx="50" cy="104" r="4.600" fill="#f6d365" stroke-width="1.500" />
          <g :fill="t[1]" stroke-width="1.500"><path d="m12 124 5-14 6 14Z" /><path d="m80 126 6-18 7 18Z" /><path d="m40 134 6-11 7 11Z" /><path d="m51 135 4-8 5 8Z" /></g>
        </g>
        <g v-else-if="level === 2" stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
          <circle cx="76" cy="30" r="10" fill="#f6d365" stroke="none" opacity=".9" /><path d="M0 92V80l14-8 12 6 18-10 14 10 20-6 22 10v10Z" :fill="t[2]" stroke="none" opacity=".45" /><path d="M-3 90h106v52H-3Z" :fill="t[2]" stroke="none" />
          <path d="M48 26v66M30 40v50" stroke-width="3" /><path d="M50 30q24 10 26 44H50Z" :fill="t[4]" /><path d="M46 34q-14 12-16 40h16Z" :fill="t[4]" /><path d="M28 46q-12 10-13 30h13Z" :fill="t[1]" /><path d="M48 24l13 4.500-13 4.500Z" fill="#d94a2b" stroke-width="1.500" />
          <path d="M12 86h70l-9 18H24Z" fill="#c98f4c" /><path d="M12 86h70l-2.400 5H14.500Z" fill="#8c6239" /><g fill="#f6d365" stroke-width="1.200"><circle cx="34" cy="97" r="2.400" /><circle cx="47" cy="97" r="2.400" /><circle cx="60" cy="97" r="2.400" /></g>
          <path d="M-3 106q9.500-6 19 0t16 0 16 0 16 0 16 0 23 0v35H-3Z" :fill="t[3]" /><path d="M4 117q6-5 14 0t16 0M56 121q8-5 16 0t16 0M20 129q8-5 16 0t16 0" fill="none" :stroke="t[4]" stroke-width="1.600" opacity=".65" />
        </g>
        <g v-else stroke="#211b16" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
          <circle cx="50" cy="44" r="30" :fill="t[4]" stroke="none" opacity=".5" /><path d="M0 138V100q22-14 50-14t50 14v38Z" :fill="t[2]" stroke="none" opacity=".75" />
          <g :fill="t[4]"><path d="M10 114V66h14v48ZM76 114V66h14v48Z" /><path d="M36 80V56a14 13 0 0 1 28 0v24Z" /><path d="M26 114V76h48v38Z" /></g>
          <g :fill="t[2]"><path d="M7 67 17 46l10 21ZM73 67l10-21 10 21Z" /><path d="M33 57.500a17 16 0 0 1 34 0Z" /></g>
          <g fill="#f6d365" stroke-width="1.400"><path d="M50 41V29" stroke-width="2.200" /><circle cx="50" cy="26.500" r="3" /><circle cx="17" cy="43.500" r="2.200" /><circle cx="83" cy="43.500" r="2.200" /></g>
          <g :fill="t[3]" stroke-width="1.400"><path d="M43 114V97a7 7 0 0 1 14 0v17Z" /><rect x="14.500" y="75" width="5" height="9" rx="2.500" /><rect x="80.500" y="75" width="5" height="9" rx="2.500" /><rect x="32" y="85" width="6" height="10" rx="3" /><rect x="62" y="85" width="6" height="10" rx="3" /><circle cx="50" cy="67" r="4" /></g>
          <path d="M-3 141v-25h106v25Z" :fill="t[3]" /><path d="M42 116h16l10 25H32Z" :fill="t[1]" />
        </g>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
