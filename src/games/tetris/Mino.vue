<script setup lang="ts">
/** 单个方块的小图：暂存和预览用。按同一比例画，长条和方块看起来大小一致。 */
import { computed } from 'vue'
import { NAMES, SHAPES } from './pieces'
import { COLORS, INK } from './render'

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
      <!-- 画法和 render.ts 的 tile() 一致 -->
      <rect x=".04" y=".04" width=".92" height=".92" rx=".18" :fill="COLORS[type]" />
      <path d="M.04.8H.96V.78a.18.18 0 0 1-.18.18H.22A.18.18 0 0 1 .04.78z" :fill="INK" opacity=".24" />
      <rect x=".04" y=".04" width=".92" height=".92" rx=".18" fill="none" :stroke="INK" stroke-width=".08" />
      <path d="M.25.56V.25H.56" fill="none" stroke="#fffdf7" stroke-width=".09" stroke-linecap="round" stroke-linejoin="round" opacity=".68" />
    </g>
  </svg>
</template>

<style scoped>
.mino { display: block; width: 100%; max-width: 100%; overflow: visible; transition: opacity .15s; }
.dim { opacity: .38; filter: grayscale(.7); }
</style>
