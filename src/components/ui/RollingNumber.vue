<script setup lang="ts">
/**
 * 数字滚动：数值变化时在 300ms 内缓出滚到新值，中途再变就从当前显示的数接着滚。
 * 拖动滑块这种一帧一变的情况直接跟手：每次都重新起步的话，数字会一直停在原地。
 * 换了统计对象（切换座位、视角）时由外层加 key：直接显示新值，不会从别人的数字滚过来。
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'

const props = withDefaults(defineProps<{ value: number; duration?: number; format?: (n: number) => string }>(), { duration: 300, format: (n: number) => String(n) })
const shown = ref(props.value)
const rolling = ref(false)
let frame = 0
let changedAt = -Infinity
const BURST = 80

watch(() => props.value, (to) => {
  cancelAnimationFrame(frame)
  const from = shown.value, start = performance.now(), burst = start - changedAt < BURST
  changedAt = start
  // 页面在后台时逐帧回调会停住，直接到位
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === to || burst || document.hidden || reducedMotion()) { shown.value = to; rolling.value = false; return }
  rolling.value = true
  const tick = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / props.duration))
    shown.value = Math.round(from + (to - from) * (1 - (1 - t) ** 3))
    if (t < 1) frame = requestAnimationFrame(tick)
    else rolling.value = false
  }
  frame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template><data class="rolling-number" :class="{ rolling }" :value="value">{{ format(shown) }}</data></template>

<style scoped>
.rolling-number { font-variant-numeric: tabular-nums; }
</style>
