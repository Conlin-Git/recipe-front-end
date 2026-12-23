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
.scene { position: relative; overflow: hidden; width: 100%; height: 100%; --far: color-mix(in srgb, var(--g) 38%, #f6efe2); --mid: color-mix(in srgb, var(--g) 66%, #cdbfae); --near: color-mix(in srgb, var(--g) 58%, #232a3d); --lite: #ffe3a3; }
.scene > svg, .scene > :deep(img) { display: block; width: 100%; height: 100%; object-fit: cover; }
.top { stop-color: color-mix(in srgb, var(--g) 34%, #cfe2f6); } .low { stop-color: #fff3dd; }
.sun { fill: #ffd27a; } .cloud { fill: #ffffffb0; }
.land { fill: var(--near); opacity: .16; }
[data-theme='dark'] .scene { --far: color-mix(in srgb, var(--g) 34%, #1c2740); --mid: color-mix(in srgb, var(--g) 52%, #253250); --near: color-mix(in srgb, var(--g) 30%, #0a101e); --lite: #ffd884; }
[data-theme='dark'] .top { stop-color: #0d1530; } [data-theme='dark'] .low { stop-color: color-mix(in srgb, var(--g) 48%, #2a2f55); }
[data-theme='dark'] .sun { fill: #f4ecd2; } [data-theme='dark'] .cloud { fill: #ffffff1f; }
g :deep(.far) { fill: var(--far); } g :deep(.mid) { fill: var(--mid); } g :deep(.near) { fill: var(--near); } g :deep(.lite) { fill: var(--lite); } g :deep(.snow) { fill: #fffaf0; }
g :deep(.stroke) { fill: none; stroke-linecap: round; stroke-linejoin: round; } g :deep(.stroke.far) { stroke: var(--far); } g :deep(.stroke.mid) { stroke: var(--mid); } g :deep(.stroke.near) { stroke: var(--near); } g :deep(.stroke.lite) { stroke: var(--lite); }
</style>
