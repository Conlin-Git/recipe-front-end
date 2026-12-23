<script setup lang="ts">
/** 三种栖息地的底图：一条横幅，画面主体在下半截，上面留给卡片。 */
import AssetImage from '../../components/games/AssetImage.vue'

defineProps<{ row: number }>()
const FILES = ['forest', 'grassland', 'wetland']
</script>

<template>
  <AssetImage class="habitat" :src="`wingspan/habitats/${FILES[row]}`">
    <template #fallback>
      <svg class="habitat" viewBox="0 0 900 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <template v-if="row === 0">
          <rect width="900" height="180" fill="#5f8a63" />
          <path v-for="i in 15" :key="i" :d="`M${i * 62 - 46} 180l${22 + (i % 3) * 5}-${96 + (i % 4) * 20} ${22 + (i % 3) * 5} ${96 + (i % 4) * 20}Z`" :fill="i % 2 ? '#4b7551' : '#6f9b70'" />
          <path d="M0 162q220-26 450-6t450-10v34H0Z" fill="#3e6345" />
        </template>
        <template v-else-if="row === 1">
          <rect width="900" height="180" fill="#d9bd6c" /><circle cx="760" cy="52" r="26" fill="#f6e7b4" />
          <path d="M0 112q200-56 430-14t470-26v108H0Z" fill="#c9a955" /><path d="M0 146q260-34 520-6t380-12v52H0Z" fill="#ad8f40" />
          <path v-for="i in 34" :key="i" :d="`M${i * 27 - 8} 180q${(i % 3) * 4 - 4}-22 ${(i % 5) * 4 - 8}-${32 + (i % 4) * 8}`" stroke="#8b7230" stroke-width="3" fill="none" stroke-linecap="round" />
        </template>
        <template v-else>
          <rect width="900" height="180" fill="#8dbccb" /><path d="M0 84h900v96H0Z" fill="#5f9db1" />
          <path v-for="i in 18" :key="i" :d="`M${(i * 137) % 860} ${98 + (i * 29) % 76}h${40 + (i % 4) * 16}`" stroke="#b9dbe4" stroke-width="3.500" stroke-linecap="round" opacity=".7" />
          <g v-for="i in 12" :key="`r${i}`"><path :d="`M${i * 78 - 40} 180V${74 + (i % 4) * 16}`" stroke="#4f7a58" stroke-width="4" /><path :d="`M${i * 78 - 40} ${92 + (i % 4) * 16}v-26`" stroke="#7a5634" stroke-width="9" stroke-linecap="round" /></g>
        </template>
      </svg>
    </template>
  </AssetImage>
</template>

<style scoped>
.habitat { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
