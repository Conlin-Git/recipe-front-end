<script setup lang="ts">
/** 数字跳动：数值变化时逐帧滚到新值 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'

const props = defineProps<{ value: number }>()
const shown = ref(props.value)
const bump = ref(false)
let frame = 0
watch(() => props.value, (to, from) => {
  cancelAnimationFrame(frame)
  if (reducedMotion()) { shown.value = to; return }
  const start = performance.now(), span = Math.min(900, 260 + Math.abs(to - from) * 40)
  bump.value = true
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / span)
    shown.value = Math.round(from + (to - from) * (1 - (1 - t) ** 3))
    if (t < 1) frame = requestAnimationFrame(tick)
    else bump.value = false
  }
  frame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template><b class="num roll" :class="{ bump }">{{ shown }}</b></template>

<style scoped>
.roll { display: inline-block; transition: transform .3s var(--ease-spring), color .3s; }
.bump { color: var(--accent); transform: scale(1.22); }
</style>
