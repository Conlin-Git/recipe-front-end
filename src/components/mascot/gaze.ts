/**
 * 方糖的眼神。不给朝向就什么也不做；给了元素就看向它，给 'pointer' 就跟着光标。
 *
 * 光标全站只听一份，限到一秒十来次，光标不动就不更新；只有在屏幕上看得见的那只会跟。
 */
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'

export type Look = 'pointer' | Element | null | undefined
export interface Gaze { x: number; y: number }
/** 眼珠最多挪这么远，单位是桌灵画布的格子 */
const REACH = { x: 2.4, y: 1.9 }
/** 隔这么远就已经看到底了 */
const FAR = 150
const EVERY = 80

export function gazeAt(eye: { x: number; y: number }, to: { x: number; y: number }): Gaze {
  const dx = to.x - eye.x, dy = to.y - eye.y, d = Math.hypot(dx, dy)
  if (d < 1) return { x: 0, y: 0 }
  const pull = Math.min(1, d / FAR) / d, snap = (n: number) => Math.round(n * 5) / 5 || 0
  return { x: snap(dx * pull * REACH.x), y: snap(dy * pull * REACH.y) }
}
const middle = (el: Element) => { const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null }

// ---------------- 共用的光标 ----------------
const followers = new Set<(to: { x: number; y: number }) => void>()
let cursor: { x: number; y: number } | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let last = -Infinity
function onMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  cursor = { x: e.clientX, y: e.clientY }
  timer ??= setTimeout(() => { timer = undefined; last = performance.now(); if (cursor) for (const fn of followers) fn(cursor) }, Math.max(0, EVERY - (performance.now() - last)))
}
function follow(fn: (to: { x: number; y: number }) => void) {
  if (!followers.size) window.addEventListener('pointermove', onMove, { passive: true })
  followers.add(fn)
  return () => {
    followers.delete(fn)
    if (followers.size) return
    window.removeEventListener('pointermove', onMove)
    clearTimeout(timer)
    timer = undefined
  }
}

export function useGaze(look: () => Look, eye: Ref<Element | null>): Ref<Gaze | null> {
  const gaze = ref<Gaze | null>(null)
  let off: (() => void) | null = null
  function aim(to: { x: number; y: number }) {
    const from = eye.value && middle(eye.value)
    if (!from) return
    const next = gazeAt(from, to)
    if (next.x !== gaze.value?.x || next.y !== gaze.value.y) gaze.value = next
  }
  function set(target: Look) {
    off?.()
    off = null
    if (!target) { if (gaze.value) gaze.value = { x: 0, y: 0 }; return }
    if (target !== 'pointer') { const to = middle(target); if (to) aim(to); return }
    if (reducedMotion() || !matchMedia('(hover: hover) and (pointer: fine)').matches || typeof IntersectionObserver === 'undefined') return
    let stop: (() => void) | null = null
    const seen = new IntersectionObserver((entries) => {
      const on = entries.at(-1)!.isIntersecting
      if (on && !stop) stop = follow(aim)
      else if (!on && stop) { stop(); stop = null }
    })
    seen.observe(eye.value!)
    off = () => { seen.disconnect(); stop?.() }
  }
  onMounted(() => watch(look, set, { immediate: true, flush: 'post' }))
  onBeforeUnmount(() => off?.())
  return gaze
}
