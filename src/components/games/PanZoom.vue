<script setup lang="ts">
/**
 * 大棋盘画布：手机上双指缩放、单指平移，双击空白处复位；桌面 Ctrl + 滚轮缩放。
 * 内容按 width × height 的设计尺寸绘制，默认缩放到完整可见。
 */
import { Maximize } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ width: number; height: number; maxScale?: number; padding?: number; region?: { x: number; y: number; width: number; height: number; pin?: boolean } | null }>(), { maxScale: 3, padding: 8 })
const box = ref<HTMLElement | null>(null)
const size = ref({ w: 0, h: 0 })
const view = ref({ x: 0, y: 0, k: 1 })
const fit = computed(() => Math.max(0.05, Math.min((size.value.w - props.padding * 2) / props.width, (size.value.h - props.padding * 2) / props.height)))
const scale = computed(() => fit.value * view.value.k)
const style = computed(() => {
  const left = (size.value.w - props.width * scale.value) / 2 + view.value.x
  const top = (size.value.h - props.height * scale.value) / 2 + view.value.y
  return { width: `${props.width}px`, height: `${props.height}px`, transform: `translate(${left}px, ${top}px) scale(${scale.value})` }
})
const zoomed = computed(() => view.value.k > 1.01 || Math.abs(view.value.x) > 2 || Math.abs(view.value.y) > 2)

function clamp() {
  const mx = Math.max(0, (props.width * scale.value - size.value.w) / 2 + 40)
  const my = Math.max(0, (props.height * scale.value - size.value.h) / 2 + 40)
  view.value.x = Math.min(mx, Math.max(-mx, view.value.x))
  view.value.y = Math.min(my, Math.max(-my, view.value.y))
}
function zoomAt(px: number, py: number, factor: number) {
  const k = Math.min(props.maxScale, Math.max(1, view.value.k * factor))
  const real = k / view.value.k
  const cx = px - size.value.w / 2 - view.value.x, cy = py - size.value.h / 2 - view.value.y
  view.value = { k, x: view.value.x + cx * (1 - real), y: view.value.y + cy * (1 - real) }
  clamp()
}
const easing = ref(false)
let easeTimer: ReturnType<typeof setTimeout> | undefined
function reset() {
  easing.value = true
  clearTimeout(easeTimer)
  easeTimer = setTimeout(() => { easing.value = false }, 320)
  view.value = { x: 0, y: 0, k: 1 }
}

const pointers = new Map<number, { x: number; y: number }>()
let moved = false
let start = { x: 0, y: 0 }
function local(e: PointerEvent | WheelEvent) { const r = box.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
function onDown(e: PointerEvent) {
  if (e.button > 0) return
  easing.value = false
  pointers.set(e.pointerId, local(e))
  if (pointers.size === 1) { moved = false; start = local(e) }
}
function onMove(e: PointerEvent) {
  const old = pointers.get(e.pointerId)
  if (!old) return
  const now = local(e)
  if (pointers.size === 1) {
    // 超过 8px 才算拖动，避免手指轻微抖动吞掉点击
    if (!moved && Math.hypot(now.x - start.x, now.y - start.y) < 8) return
    if (view.value.k > 1.01) {
      if (!moved) box.value?.setPointerCapture(e.pointerId)
      view.value.x += now.x - old.x
      view.value.y += now.y - old.y
      clamp()
    }
    moved = true
  } else if (pointers.size === 2) {
    const other = [...pointers].find(([id]) => id !== e.pointerId)![1]
    const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y)
    zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, after / Math.max(1, before))
    moved = true
  }
  pointers.set(e.pointerId, now)
}
function onUp(e: PointerEvent) { pointers.delete(e.pointerId) }
/** 可点的格子不参与双击复位：连点两下是在确认落子，视野不能突然跳走 */
const TAPPABLE = 'button, a, input, [role="button"], [data-tap]'
let last = { time: 0, x: 0, y: 0, blank: false }
function onClick(e: MouseEvent) {
  // 拖动或缩放结束时浏览器仍会派发 click，拦掉以免误触棋盘
  if (moved && view.value.k > 1.01) { moved = false; last.time = 0; e.stopPropagation(); e.preventDefault(); return }
  moved = false
  // 触屏浏览器不一定派发 dblclick，按两次点击的间隔和距离自己判断
  const twice = e.timeStamp - last.time < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24
  const blank = !(e.target as Element).closest(TAPPABLE)
  if (twice && blank && last.blank && zoomed.value) reset()
  last = { time: twice ? 0 : e.timeStamp, x: e.clientX, y: e.clientY, blank }
}
function onWheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  const p = local(e)
  zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.01))
}
// 决策目标改变时只定位一次。用户随后仍可拖动、双指缩放或复位。
watch([() => props.region, size], ([region]) => {
  if (region === undefined) return
  if (region === null) { reset(); return }
  if (!size.value.w || !size.value.h) return
  const desired = Math.min(size.value.w / region.width, size.value.h / region.height)
  const k = Math.max(1, Math.min(props.maxScale, desired / fit.value))
  // 需要原地二次确认时，把放大中心锁在刚点中的坐标，第二次点按仍落到同一格。
  const offset = (region.pin ? k - 1 : k) * fit.value
  view.value = { k, x: (props.width / 2 - region.x) * offset, y: (props.height / 2 - region.y) * offset }
  clamp()
})
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { size.value = { w: entry!.contentRect.width, h: entry!.contentRect.height }; clamp() })
  observer.observe(box.value!)
  box.value!.addEventListener('wheel', onWheel, { passive: false })
})
onBeforeUnmount(() => { observer?.disconnect(); clearTimeout(easeTimer) })
defineExpose({ reset, zoomAt })
</script>

<template>
  <div ref="box" class="pz" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @pointerleave="onUp" @click.capture="onClick">
    <div class="stage" :class="{ easing }" :style="style"><slot :scale="scale" /></div>
    <button v-if="zoomed" class="reset press" type="button" aria-label="复位缩放" @click="reset"><Maximize :size="17" /></button>
  </div>
</template>

<style scoped>
.pz { position: relative; width: 100%; height: 100%; overflow: hidden; touch-action: none; user-select: none; -webkit-user-select: none; }
.stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.easing { transition: transform .3s var(--ease-out); }
.reset { position: absolute; right: 10px; bottom: 10px; display: grid; place-items: center; width: 42px; height: 42px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); color: var(--text-h); box-shadow: var(--shadow-2); }
.pz .reset { min-width: var(--tap-min, 44px); min-height: var(--tap-min, 44px); }
</style>
