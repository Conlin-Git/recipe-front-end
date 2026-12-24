<script setup lang="ts">
/** 已经盖好的一枚朱砂印，照着存下的种子重画，和盖下去那一刻一模一样。 */
import { onMounted, ref, watch } from 'vue'
import { carveSeal, tiltOf, type Seal } from '../../utils/cinnabar'

const props = withDefaults(defineProps<{ seal: Seal; size?: number }>(), { size: 64 })
const canvas = ref<HTMLCanvasElement | null>(null)
function paint() { const g = canvas.value?.getContext('2d'), face = carveSeal(props.seal); if (!g || !face) return; g.clearRect(0, 0, 160, 160); g.drawImage(face, 0, 0) }
onMounted(paint)
watch(() => [props.seal.seed, props.seal.text, props.seal.ink, props.seal.white], paint)
</script>

<template><canvas ref="canvas" class="seal-mark" width="160" height="160" role="img" :aria-label="`朱砂印：${seal.text}`" :style="{ width: `${size}px`, height: `${size}px`, transform: `rotate(${tiltOf(seal.seed).toFixed(1)}deg)`, opacity: 0.72 + seal.ink * 0.26 }" /></template>

<style scoped>
.seal-mark { flex: none; pointer-events: none; } [data-theme='dark'] .seal-mark { filter: brightness(1.18); }
</style>
