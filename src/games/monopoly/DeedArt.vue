<script setup lang="ts">
/** 地契横幅：优先用 public/game-assets/monopoly 里的图，没有时画该城市的地标剪影。 */
import { computed, useId } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { lotAt } from './data'
import { DEED_ART, DEED_ASSET } from './deedArt'
import { GROUP_COLORS } from './ui'

const props = defineProps<{ at: number }>()
const sky = `sky-${useId()}`
const color = computed(() => GROUP_COLORS[lotAt(props.at).group])
</script>

<template>
  <div class="scene" :style="{ '--g': color }">
    <AssetImage :src="DEED_ASSET[at]!" :alt="lotAt(at).name">
      <template #fallback>
        <svg viewBox="0 0 240 110" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs><linearGradient :id="sky" x1="0" y1="0" x2="0" y2="1"><stop class="top" offset="0" /><stop class="low" offset="1" /></linearGradient></defs>
          <rect width="240" height="110" :fill="`url(#${sky})`" /><circle class="sun" cx="196" cy="26" r="11" /><path class="cloud" d="M26 26h26a6 6 0 0 0-3-11 9 9 0 0 0-17-2 6.500 6.500 0 0 0-6 13ZM120 18h16a4 4 0 0 0-2-7 6 6 0 0 0-11-1 4 4 0 0 0-3 8Z" />
          <!-- 图形是代码里的常量 -->
          <g v-html="DEED_ART[at]" /><rect class="land" y="94" width="240" height="16" />
        </svg>
      </template>
    </AssetImage>
  </div>
</template>

<style scoped>
/* 地契横幅按手绘明信片上色：远景淡、近景深，近处的形体描墨线 */
.scene { position: relative; overflow: hidden; width: 100%; height: 100%; --far: color-mix(in srgb, var(--g) 30%, #f3e6cd); --mid: color-mix(in srgb, var(--g) 58%, #ead9ba); --near: color-mix(in srgb, var(--g) 72%, #5c4632); --lite: #ffe9ae; }
.scene > svg, .scene > :deep(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.top { stop-color: color-mix(in srgb, var(--g) 26%, #dfe9e6); } .low { stop-color: #fff3dd; }
.sun { fill: #f6d365; stroke: #211b16; stroke-width: 1.2; } .cloud { fill: #fffdf7d9; }
.land { fill: #6b4e38; opacity: .16; }
g :deep(.far) { fill: var(--far); } g :deep(.mid) { fill: var(--mid); } g :deep(.near) { fill: var(--near); } g :deep(.lite) { fill: var(--lite); } g :deep(.snow) { fill: #fffaf0; }
g :deep(:is(.mid, .near, .snow)) { stroke: #211b16; stroke-width: .9; stroke-linejoin: round; }
g :deep(.stroke) { fill: none; stroke-linecap: round; stroke-linejoin: round; } g :deep(.stroke.far) { stroke: var(--far); } g :deep(.stroke.mid) { stroke: var(--mid); } g :deep(.stroke.near) { stroke: color-mix(in srgb, var(--g) 45%, #211b16); } g :deep(.stroke.lite) { stroke: var(--lite); }
</style>
