<script setup lang="ts">
/** 单个方块的小图：暂存和预览用。按同一比例画，长条和方块看起来大小一致。 */
import { computed } from 'vue'
import { NAMES, SHAPES } from './pieces'
import { COLORS } from './render'

const props = defineProps<{ type: number; dim?: boolean }>()
const cells = computed(() => {
  const list = SHAPES[props.type]?.[0] ?? []
  if (!list.length) return []
  const xs = list.map(([x]) => x), ys = list.map(([, y]) => y)
  const left = (4 - (Math.max(...xs) - Math.min(...xs) + 1)) / 2 - Math.min(...xs), top = (2 - (Math.max(...ys) - Math.min(...ys) + 1)) / 2 + Math.max(...ys)
  return list.map(([x, y]) => [x + left, top - y] as const)
})
</script>

<template>
  <svg class="mino" :class="{ dim }" viewBox="-.1 -.1 4.2 2.2" role="img" :aria-label="NAMES[type] ? `${NAMES[type]} 块` : '空'">
    <g v-for="([x, y], i) in cells" :key="i" :transform="`translate(${x} ${y})`">
      <rect x=".02" y=".02" width=".96" height=".96" rx=".12" :fill="COLORS[type]" />
      <path d="M.06.06H.94L.8.2H.2z" fill="#fff" opacity=".5" /><path d="M.06.06.2.2V.8L.06.94z" fill="#fff" opacity=".2" />
      <path d="M.94.06V.94L.8.8V.2z" opacity=".18" /><path d="M.06.94.2.8H.8L.94.94z" opacity=".36" />
    </g>
  </svg>
</template>

<style scoped>
.mino { display: block; width: 100%; max-width: 100%; overflow: visible; transition: opacity .15s; }
.dim { opacity: .38; filter: grayscale(.7); }
</style>
