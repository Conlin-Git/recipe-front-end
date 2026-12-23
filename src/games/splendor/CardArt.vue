<script setup lang="ts">
/** 发展卡插画：一级矿洞工坊、二级远洋商船、三级皇家宫殿，各按五种宝石配色。可用 public/game-assets/splendor/tiers 里的图替换。 */
import { computed } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'

const props = defineProps<{ level: 1 | 2 | 3; color: number }>()
/** 天空上、天空下、远景、近景、点缀 */
const TONES = [
  ['#fffaf0', '#f1dfbd', '#cdb994', '#8f7a55', '#fffdf6'], ['#9cc7ff', '#4d86e0', '#2c5cb0', '#12336f', '#cfe4ff'], ['#a6ecc8', '#45b382', '#1c7a51', '#0a4229', '#d0ffe6'],
  ['#ffc4ae', '#e4625a', '#a82f37', '#5c121c', '#ffe0d2'], ['#a9afc2', '#686e80', '#3c404d', '#17181e', '#e2e6f0'],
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
        <g v-if="level === 1">
          <path d="M0 96V58l18-20 16 16 20-30 20 26 12-12 14 18v40Z" :fill="t[2]" opacity=".55" /><path d="M54 24l8 11-7 4-5-5-6 6Z" :fill="t[4]" opacity=".8" /><path d="M0 138V92l16-16 18 10 18-14 22 16 26-12v62Z" :fill="t[2]" />
          <path d="M26 138V112a24 22 0 0 1 48 0v26Z" :fill="t[3]" /><path d="M26 138V112a24 22 0 0 1 48 0v26M22 112h56" fill="none" stroke="#a06a35" stroke-width="4" /><circle cx="50" cy="104" r="5" fill="#ffd87a" /><circle cx="50" cy="104" r="11" fill="#ffd87a" opacity=".3" />
          <g :fill="t[1]" :stroke="t[4]" stroke-width="1"><path d="m12 124 5-14 6 14Z" /><path d="m80 126 6-18 7 18Z" /><path d="m40 134 6-11 7 11Z" /><path d="m51 135 4-8 5 8Z" /></g>
        </g>
        <g v-else-if="level === 2">
          <circle cx="76" cy="30" r="11" :fill="t[4]" opacity=".85" /><path d="M0 92V80l14-8 12 6 18-10 14 10 20-6 22 10v10Z" :fill="t[2]" opacity=".45" /><path d="M0 90h100v48H0Z" :fill="t[2]" />
          <path d="M48 26v66M30 40v50" stroke="#7a4d26" stroke-width="2.600" /><path d="M50 30q24 10 26 44H50Z" :fill="t[4]" /><path d="M46 34q-14 12-16 40h16Z" :fill="t[4]" opacity=".82" /><path d="M28 46q-12 10-13 30h13Z" :fill="t[4]" opacity=".62" /><path d="M48 26l12 4-12 4Z" fill="#ffd87a" />
          <path d="M12 86h70l-9 18H24Z" fill="#7a4d26" /><path d="M12 86h70l-2 4H14Z" fill="#a87442" /><g fill="#ffd87a"><circle cx="34" cy="96" r="2" /><circle cx="46" cy="96" r="2" /><circle cx="58" cy="96" r="2" /></g>
          <path d="M0 106q8-6 16 0t16 0 16 0 16 0 16 0 20 0v32H0Z" :fill="t[3]" opacity=".75" /><path d="M0 116q8-5 16 0t16 0 16 0 16 0 16 0 20 0" fill="none" :stroke="t[4]" stroke-width="1.600" opacity=".55" />
        </g>
        <g v-else>
          <circle cx="50" cy="44" r="30" :fill="t[4]" opacity=".35" /><path d="M0 138V100q22-14 50-14t50 14v38Z" :fill="t[2]" opacity=".7" />
          <g :fill="t[3]"><path d="M10 112V66h14v46ZM76 112V66h14v46ZM28 112V76h44v36Z" /><path d="M36 78V56a14 13 0 0 1 28 0v22Z" /></g>
          <g fill="#e9b53c"><path d="M8 67 17 48l9 19ZM74 67l9-19 9 19Z" /><path d="M34 57a16 15 0 0 1 32 0Z" /><path d="M48.500 42V28h3v14ZM17 48V40h1v8ZM82.500 48V40h1v8Z" /><circle cx="50" cy="27" r="2.600" /></g>
          <g fill="#ffe7a8"><path d="M44 112V96a6 6 0 0 1 12 0v16Z" /><rect x="14" y="76" width="5" height="8" rx="2.500" /><rect x="81" y="76" width="5" height="8" rx="2.500" /><rect x="33" y="86" width="5" height="8" rx="2.500" /><rect x="62" y="86" width="5" height="8" rx="2.500" /><circle cx="50" cy="66" r="4" /></g>
          <path d="M0 138v-22h100v22Z" :fill="t[3]" /><path d="M42 116h16l10 22H32Z" :fill="t[1]" opacity=".8" />
        </g>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
