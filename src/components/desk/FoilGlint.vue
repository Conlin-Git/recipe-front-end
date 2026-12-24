<script setup lang="ts">
/**
 * 烫金箔光：盖在卡片最上面的一层反光，跟着光标流转，卡片微微倾一点；手机上跟着歪的角度走，没有方向数据就跟着手指。
 * 自己不接收点击，听的是外面那张卡；滚出屏幕就不听了。坐标写成样式变量，不触发组件更新。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import { covered } from '../../design-system/rest'
import { canSense } from '../../design-system/tiltSense'

/** paper：垫在下面的是浅色纸，反光换一种叠法才看得见；flat：卡片自己会倾斜，这里不再加 */
const props = defineProps<{ paper?: boolean; flat?: boolean; /** 要倾的不是最近的那层，而是外面哪一层 */ tilt?: string }>()
const el = ref<HTMLElement | null>(null)
let card: HTMLElement | null = null, body: HTMLElement | null = null
let seen: IntersectionObserver | undefined
let frame = 0, next: { x: number; y: number } | null = null
const clamp = (n: number) => Math.min(1, Math.max(0, n))
function put() {
  frame = 0
  if (!next || !el.value) return
  const { x, y } = next, s = el.value.style
  s.setProperty('--foil-x', `${(x * 100).toFixed(1)}%`)
  s.setProperty('--foil-y', `${(y * 100).toFixed(1)}%`)
  s.setProperty('--foil-angle', `${(100 + x * 62 - y * 16).toFixed(1)}deg`)
  s.setProperty('--foil-shift', `${((x - 0.5) * 56).toFixed(1)}%`)
  if (body) body.style.transform = `perspective(620px) rotateX(${((0.5 - y) * 12).toFixed(2)}deg) rotateY(${((x - 0.5) * 12).toFixed(2)}deg)`
}
function aim(x: number, y: number) { next = { x: clamp(x), y: clamp(y) }; frame ||= requestAnimationFrame(put) }
function move(e: PointerEvent) { const r = card!.getBoundingClientRect(); if (r.width) { el.value?.classList.add('lit'); aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) } }
function leave() { cancelAnimationFrame(frame); frame = 0; next = null; el.value?.classList.remove('lit'); if (body) body.style.transform = '' }
interface Pose { beta: number; gamma: number }
let level: Pose | null = null, held: Pose | null = null
function lean(e: DeviceOrientationEvent) {
  if (e.beta === null || e.gamma === null) return
  level ??= { beta: e.beta, gamma: e.gamma }
  // 拿在手里总有一点抖，一度以内不算
  if (held && Math.hypot(e.beta - held.beta, e.gamma - held.gamma) < 1) return
  held = { beta: e.beta, gamma: e.gamma }
  el.value?.classList.add('lit')
  aim(0.5 + (e.gamma - level.gamma) / 44, 0.5 + (e.beta - level.beta) / 44)
}
let on = false
function listen(want: boolean) {
  if (want === on || !card) return
  on = want
  const change = want ? 'addEventListener' : 'removeEventListener'
  card[change]('pointermove', move as EventListener, { passive: true })
  card[change]('pointerleave', leave)
  card[change]('pointercancel', leave)
  if (canSense() || !want) window[change]('deviceorientation', lean as EventListener)
  if (!want) leave()
}
let visible = !('IntersectionObserver' in window), update = () => {}
watch(covered, () => update())
onMounted(() => {
  card = el.value?.parentElement ?? null
  body = props.flat ? null : props.tilt ? card?.closest<HTMLElement>(props.tilt) ?? null : card
  if (!card || reducedMotion()) return
  // 弹窗盖住时停下；自己就在弹窗、抽屉里的不算被盖住
  const inside = !!card.closest('[role="dialog"]')
  update = () => listen(visible && (inside || !covered.value))
  if (visible) return update()
  seen = new IntersectionObserver((entries) => { visible = entries.at(-1)!.isIntersecting; update() })
  seen.observe(card)
})
onBeforeUnmount(() => { seen?.disconnect(); listen(false) })
</script>

<template><span ref="el" class="foil" :class="{ 'on-paper': paper }" aria-hidden="true" /></template>

<style scoped>
.foil { --foil-x: 50%; --foil-y: 50%; --foil-angle: 118deg; --foil-shift: -14%; position: absolute; z-index: 2; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; }
/* 斜着的一道金箔加一点虹彩；平时淡淡地停在一角，光标来了才亮 */
.foil::before { content: ''; position: absolute; inset: 0 -40%; background: linear-gradient(var(--foil-angle), transparent 26%, rgba(255, 232, 163, .42) 42%, rgba(255, 255, 255, .72) 50%, rgba(150, 226, 240, .3) 55%, rgba(246, 176, 160, .34) 61%, transparent 74%); mix-blend-mode: color-dodge; opacity: .42; transform: translateX(var(--foil-shift)); transition: opacity .3s; }
.foil::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle 96px at var(--foil-x) var(--foil-y), rgba(255, 240, 196, .42), transparent 72%); mix-blend-mode: screen; opacity: 0; transition: opacity .3s; }
.lit.foil::before { opacity: .92; } .lit.foil::after { opacity: 1; }
/* 浅色纸上再提亮就是一片白：改成把金色压上去 */
.on-paper::before { background: linear-gradient(var(--foil-angle), transparent 28%, rgba(222, 168, 60, .3) 42%, rgba(255, 246, 214, .9) 50%, rgba(120, 190, 200, .22) 55%, rgba(226, 130, 110, .24) 61%, transparent 74%); mix-blend-mode: multiply; opacity: .6; } .on-paper::after { mix-blend-mode: soft-light; }
</style>
