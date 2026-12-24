<script setup lang="ts">
/** 一张车厢牌：插画 + 颜色记号 + 颜色名。kind 为 null 时是牌背。 */
import AssetImage from '../../components/games/AssetImage.vue'
import CardBack from '../shared/CardBack.vue'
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
    <CardBack v-else class="reverse" seal="车" tone="#2d6699" />
  </span>
</template>

<style scoped>
.car-card { position: relative; display: grid; grid-template-rows: minmax(0, 1fr) auto; width: 100%; height: 100%; padding: 1px; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge), 0 3.5px 0 var(--ink), var(--lift-shadow); }
.pic { min-height: 0; overflow: hidden; border-radius: 6px 6px 0 0; } .pic > * { width: 100%; height: 100%; object-fit: cover; }
.foot { display: flex; align-items: center; justify-content: center; gap: 4px; padding: 0 2px; border-top: 1.5px solid var(--ink); border-radius: 0 0 6px 6px; background: var(--paint); }
.foot svg { flex: none; width: 11px; height: 11px; } .foot b { font-size: 11.5px; font-weight: 800; line-height: 16px; white-space: nowrap; }
/* 万能车的彩带偏深，牌名才压得住 */
.rainbow .foot { background: linear-gradient(90deg, #c23f22, #b8651b 24%, #35805a 50%, #2f6ea8 74%, #8a5a7c); }
.reverse { position: absolute; inset: 0; }
.dim { filter: saturate(.4) brightness(.88); }
[data-theme='dark'] .car-card:not(.back) { filter: brightness(.9); }
[data-theme='dark'] .car-card.dim { filter: saturate(.4) brightness(.72); }
</style>
