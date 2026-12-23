<script setup lang="ts">
/** 一张车厢牌：插画 + 颜色记号 + 颜色名。kind 为 null 时是牌背。 */
import AssetImage from '../../components/games/AssetImage.vue'
import CarArt from './CarArt.vue'
import { COLOR_KEY, COLOR_NAME, LOCO } from './data'
import { MARK_INK, MARKS, PAINT } from './palette'

withDefaults(defineProps<{ kind: number | null; dim?: boolean }>(), { dim: false })
</script>

<template>
  <span class="car-card card-lift" :class="{ back: kind === null, dim, rainbow: kind === LOCO }" :style="kind === null ? undefined : { '--paint': PAINT[kind] }">
    <template v-if="kind !== null">
      <span class="pic"><AssetImage :src="`ticket/${COLOR_KEY[kind]}`" :alt="COLOR_NAME[kind]"><template #fallback><CarArt :kind="kind" /></template></AssetImage></span>
      <span class="foot"><svg viewBox="-6 -6 12 12" aria-hidden="true"><path :d="MARKS[kind]" :fill="MARK_INK[kind]" /></svg><b :style="{ color: MARK_INK[kind] }">{{ kind === LOCO ? '机车' : COLOR_NAME[kind] }}</b></span>
    </template>
    <svg v-else viewBox="0 0 60 60" preserveAspectRatio="xMidYMid slice" class="weave" aria-hidden="true">
      <path d="M-4 18H64M-4 42H64" stroke="#7f95b8" stroke-width="2" /><path v-for="i in 9" :key="i" :d="`M${i * 8 - 10} 14v8M${i * 8 - 10} 38v8`" stroke="#7f95b8" stroke-width="2.500" />
      <circle cx="30" cy="30" r="11" fill="#22385c" stroke="#e9c46a" stroke-width="2" /><path d="M24 33.500V27.500Q24 24.500 27 24.500H33Q36 24.500 36 27.500V33.500ZM26 36L24.500 38M34 36L35.500 38M26.500 28H33.500" fill="none" stroke="#e9c46a" stroke-width="1.800" stroke-linecap="round" />
    </svg>
  </span>
</template>

<style scoped>
.car-card { display: grid; grid-template-rows: minmax(0, 1fr) auto; width: 100%; height: 100%; border: 2px solid #fffdf6; border-radius: 9px; background: var(--paint, #2c4670); box-shadow: 0 1px 3px #0005, var(--lift-shadow); }
.back { border-color: #f2ead6; }
.pic { min-height: 0; overflow: hidden; border-radius: 6px 6px 0 0; } .pic > * { width: 100%; height: 100%; object-fit: cover; }
.foot { display: flex; align-items: center; justify-content: center; gap: 4px; padding: 1px 2px; }
.foot svg { flex: none; width: 11px; height: 11px; } .foot b { font-size: 11.5px; font-weight: 700; line-height: 16px; white-space: nowrap; }
.rainbow .foot { background: linear-gradient(90deg, #d8413f, #d97a12 24%, #2b9b57 50%, #2f74d8 74%, #8b5cf6); border-radius: 0 0 6px 6px; }
.weave { grid-row: 1 / -1; width: 100%; height: 100%; }
.dim { filter: saturate(.35) brightness(.86); }
</style>
