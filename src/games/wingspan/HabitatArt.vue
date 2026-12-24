<script setup lang="ts">
/** 三种栖息地的底图：上下三条拼成一幅水彩——森林、草原、湿地。画面主体在下半截，上面留给卡片。 */
import AssetImage from '../../components/games/AssetImage.vue'

defineProps<{ row: number }>()
const FILES = ['forest', 'grassland', 'wetland']
</script>

<template>
  <AssetImage class="habitat" :src="`wingspan/habitats/${FILES[row]}`">
    <template #fallback>
      <svg class="habitat" viewBox="0 0 900 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <template v-if="row === 0">
          <rect width="900" height="180" fill="#dfe9c9" /><path d="M0 70q120-40 260-10t300-18 340 4v134H0Z" fill="#c3d8ae" />
          <path v-for="i in 15" :key="i" :d="`M${i * 62 - 46} 184l${22 + (i % 3) * 5}-${96 + (i % 4) * 20} ${22 + (i % 3) * 5} ${96 + (i % 4) * 20}Z`" :fill="i % 2 ? '#7fae7f' : '#a3c795'" stroke="#211b16" stroke-width="2" stroke-linejoin="round" />
          <path v-for="i in 15" :key="`s${i}`" :d="`M${i * 62 - 24 + (i % 3) * 5} ${106 - (i % 4) * 20}l-5 18M${i * 62 - 24 + (i % 3) * 5} ${128 - (i % 4) * 20}l-9 26`" stroke="#fffdf7" stroke-opacity=".5" stroke-width="2.500" stroke-linecap="round" />
          <path d="M0 162q220-26 450-6t450-10v40H0Z" fill="#6f9f6c" stroke="#211b16" stroke-width="2" />
        </template>
        <template v-else-if="row === 1">
          <rect width="900" height="180" fill="#fbeec4" /><circle cx="760" cy="52" r="26" fill="#f6d365" stroke="#211b16" stroke-width="2" />
          <path d="M0 112q200-56 430-14t470-26v114H0Z" fill="#f0d791" stroke="#211b16" stroke-width="2" /><path d="M0 146q260-34 520-6t380-12v58H0Z" fill="#dfbb66" stroke="#211b16" stroke-width="2" />
          <path v-for="i in 34" :key="i" :d="`M${i * 27 - 8} 180q${(i % 3) * 4 - 4}-22 ${(i % 5) * 4 - 8}-${32 + (i % 4) * 8}`" stroke="#a07f2e" stroke-width="3" fill="none" stroke-linecap="round" />
        </template>
        <template v-else>
          <rect width="900" height="180" fill="#e2edec" /><path d="M0 84q220-8 450 0t450 0v100H0Z" fill="#a9cdd6" stroke="#211b16" stroke-width="2" />
          <path v-for="i in 18" :key="i" :d="`M${(i * 137) % 860} ${98 + (i * 29) % 76}h${40 + (i % 4) * 16}`" stroke="#f3f9f6" stroke-width="3.500" stroke-linecap="round" opacity=".8" />
          <g v-for="i in 12" :key="`r${i}`" stroke-linecap="round"><path :d="`M${i * 78 - 40} 180V${74 + (i % 4) * 16}`" stroke="#6f9f6c" stroke-width="4" /><path :d="`M${i * 78 - 40} ${92 + (i % 4) * 16}v-26`" stroke="#211b16" stroke-width="13" /><path :d="`M${i * 78 - 40} ${92 + (i % 4) * 16}v-26`" stroke="#b07a48" stroke-width="9" /></g>
        </template>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.habitat { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
[data-theme='dark'] .habitat { filter: brightness(.66) sepia(.22); }
</style>
