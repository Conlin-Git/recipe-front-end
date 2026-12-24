<script setup lang="ts">
/** 拼块预览：按当前朝向画出来，带旋转与镜像按钮。每格的样子由 cell 插槽决定，不给就画纯色方块。 */
import { FlipHorizontal2, RotateCw } from 'lucide-vue-next'
import { computed } from 'vue'
import { play } from '../../design-system/sound'
import { orient, sizeOf, type Shape } from './polyomino'

const props = withDefaults(defineProps<{ shape: Shape; turn?: number; flipped?: boolean; color?: string; unit?: number; controls?: boolean; mirror?: boolean; disabled?: boolean }>(), { turn: 0, flipped: false, color: 'var(--accent-solid)', unit: 20, controls: false, mirror: true })
const emit = defineEmits<{ rotate: []; mirror: [] }>()
const cells = computed(() => orient(props.shape, { turn: props.turn, flipped: props.flipped }))
const size = computed(() => sizeOf(cells.value))
function act(kind: 'rotate' | 'mirror') { play('tick'); if (kind === 'rotate') emit('rotate'); else emit('mirror') }
</script>

<template>
  <div class="tile-preview">
    <div class="shape" :style="{ width: `${size.w * unit}px`, height: `${size.h * unit}px`, '--unit': `${unit}px` }" aria-hidden="true">
      <span v-for="([r, c], i) in cells" :key="i" class="unit" :style="{ transform: `translate(${c * unit}px, ${r * unit}px)` }"><slot name="cell" :index="i" :row="r" :col="c"><i :style="{ background: color }" /></slot></span>
    </div>
    <div v-if="controls" class="controls">
      <button type="button" class="icon-button" :disabled="disabled" aria-label="顺时针旋转" title="旋转（R）" @click="act('rotate')"><RotateCw :size="19" /></button>
      <button v-if="mirror" type="button" class="icon-button" :disabled="disabled" aria-label="左右翻面" title="翻面（F）" @click="act('mirror')"><FlipHorizontal2 :size="19" /></button>
    </div>
  </div>
</template>

<style scoped>
.tile-preview { display: inline-flex; align-items: center; gap: 12px; }
.shape { position: relative; flex: none; transition: width .24s var(--ease-spring), height .24s var(--ease-spring); }
.unit { position: absolute; left: 0; top: 0; width: var(--unit); height: var(--unit); transition: transform .24s var(--ease-spring); }
.unit > i { position: absolute; inset: 1px; border-radius: 22%; border: 1.2px solid var(--ink); box-shadow: inset 0 1.5px 0 #fff8e459, inset 0 -2px 0 #211b1626; }
.controls { display: flex; gap: 6px; }
.controls .icon-button { border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); }
.controls .icon-button:disabled { opacity: .4; }
</style>
