<script setup lang="ts">
/** 弹幕层：分道滚动，动画跑在合成线程；内容一律作为纯文本写入。 */
import { onBeforeUnmount, ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'

const layer = ref<HTMLElement | null>(null)
const freeAt: number[] = []

function fire(text: string, options: { mine?: boolean; hot?: boolean } = {}) {
  const box = layer.value
  if (!box || document.hidden || !text) return
  const { clientWidth: width, clientHeight: height } = box
  const el = document.createElement('span')
  el.textContent = text.slice(0, 60)
  el.className = `bullet${options.mine ? ' mine' : ''}${options.hot ? ' hot' : ''}`
  box.append(el)
  const lane = Math.max(1, Math.floor((height * 0.72) / 34))
  const now = performance.now()
  // 选最早空出来的一道，保证前后两条不重叠
  let row = 0
  for (let i = 0; i < lane; i++) { if ((freeAt[i] ?? 0) <= now) { row = i; break } if ((freeAt[i] ?? 0) < (freeAt[row] ?? 0)) row = i }
  const w = el.offsetWidth
  const duration = 6500 + Math.min(2500, width * 2)
  freeAt[row] = now + (duration * (w + 40)) / (width + w)
  el.style.top = `${row * 34 + 6}px`
  if (reducedMotion()) { el.style.left = '12px'; setTimeout(() => el.remove(), 3000); return }
  el.animate([{ transform: `translateX(${width}px)` }, { transform: `translateX(${-w}px)` }], { duration, easing: 'linear', fill: 'both' }).finished.then(() => el.remove(), () => el.remove())
}
defineExpose({ fire })
onBeforeUnmount(() => layer.value?.replaceChildren())
</script>

<template><div ref="layer" class="danmaku" aria-hidden="true" /></template>

<style scoped>
.danmaku { position: absolute; z-index: 3; inset: 0; overflow: hidden; pointer-events: none; }
.danmaku :deep(.bullet) { position: absolute; left: 0; padding: 2px 10px; border-radius: 99px; background: #211b16b0; color: #fff; font-size: 15px; line-height: 1.6; white-space: nowrap; will-change: transform; }
.danmaku :deep(.mine) { outline: 1.5px solid #ffffff90; }
.danmaku :deep(.hot) { background: #2d7353; font-weight: 650; }
</style>
