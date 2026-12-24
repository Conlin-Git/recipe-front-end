<script setup lang="ts">
/**
 * 刮刮乐金箔：盖在一段真实文字上，用手指或鼠标像拿硬币一样刮开，刮过 45% 剩下的自己掉光。
 * mark 是这一处的名字，刮开过就记在本机，下次直接看得见。键盘按回车直接揭开；系统减弱动效时不盖金箔。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { burstSparks } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { BRUSH, Coverage, markScratched, REVEAL, wasScratched } from '../../utils/scratched'

const props = withDefaults(defineProps<{ mark: string; label?: string; /** 金箔上写的字 */ words?: string }>(), { label: '刮开金箔看看', words: '用指尖刮开' })
const emit = defineEmits<{ revealed: [] }>()
const calm = reducedMotion()
const state = ref<'foil' | 'fading' | 'open'>(calm || wasScratched(props.mark) ? 'open' : 'foil')
const root = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let g: CanvasRenderingContext2D | null = null
let cover = new Coverage(1, 1)
let timer: ReturnType<typeof setTimeout> | undefined
function lay() {
  const el = canvas.value, w = el?.clientWidth ?? 0, h = el?.clientHeight ?? 0
  if (!el || !w || !h) return
  const k = Math.min(2, devicePixelRatio || 1)
  el.width = Math.round(w * k)
  el.height = Math.round(h * k)
  cover = new Coverage(w, h)
  g = el.getContext('2d')
  if (!g) return
  g.setTransform(k, 0, 0, k, 0, 0)
  g.globalCompositeOperation = 'source-over'
  const gold = g.createLinearGradient(0, 0, w, h)
  for (const [at, color] of [[0, '#cfa653'], [0.3, '#f0d998'], [0.52, '#dcb866'], [0.78, '#f3e0a8'], [1, '#bd9143']] as const) gold.addColorStop(at, color)
  g.fillStyle = gold
  g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(255,253,247,.26)'
  g.lineWidth = 1
  for (let x = -h; x < w; x += 7) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke() }
  g.fillStyle = '#6b4a10'
  g.font = `800 ${Math.min(13.5, h * 0.42)}px -apple-system, "PingFang SC", sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(`✦ ${props.words} ✦`, w / 2, h / 2)
}

let hand: { x: number; y: number; at: number } | null = null
let checked = 0, rustled = 0, dusted = 0
function dab(x: number, y: number) {
  if (!g) return
  // 硬币边缘是毛的：大圆外面再啃掉几小口
  g.globalCompositeOperation = 'destination-out'
  g.beginPath()
  g.arc(x, y, BRUSH * 0.86, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; g.beginPath(); g.arc(x + Math.cos(a) * BRUSH * 0.84, y + Math.sin(a) * BRUSH * 0.84, 1.5 + Math.random() * 3.2, 0, Math.PI * 2); g.fill() }
  cover.rub(x, y)
}
function rub(e: PointerEvent) {
  if (!hand || state.value !== 'foil') return
  const r = canvas.value!.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, far = Math.hypot(x - hand.x, y - hand.y), steps = Math.max(1, Math.ceil(far / 7))
  for (let i = 1; i <= steps; i++) dab(hand.x + ((x - hand.x) * i) / steps, hand.y + ((y - hand.y) * i) / steps)
  const speed = far / Math.max(8, e.timeStamp - hand.at)
  hand = { x, y, at: e.timeStamp }
  if (e.timeStamp - rustled > 45 && far > 1) { rustled = e.timeStamp; play('scratch', Math.min(1, speed / 1.6)) }
  if (e.timeStamp - dusted > 90 && far > 3) { dusted = e.timeStamp; burstSparks({ x: e.clientX, y: e.clientY }, '#dcb866', 3) }
  if (e.timeStamp - checked > 120) { checked = e.timeStamp; if (cover.ratio >= REVEAL) reveal() }
}
function down(e: PointerEvent) {
  if (e.button > 0) return
  const r = canvas.value!.getBoundingClientRect()
  canvas.value!.setPointerCapture(e.pointerId)
  hand = { x: e.clientX - r.left, y: e.clientY - r.top, at: e.timeStamp }
  dab(hand.x, hand.y)
  vibrate(4)
}
/** 读屏、语音控制只会点一下，没有刮的动作：直接揭开 */
const assist = (e: MouseEvent) => { if (!e.detail) reveal() }
function up() { hand = null; if (state.value === 'foil' && cover.ratio >= REVEAL) reveal() }
function reveal() {
  if (state.value !== 'foil') return
  hand = null
  state.value = 'fading'
  markScratched(props.mark)
  play('pop')
  vibrate(10)
  trackAct('scratch')
  emit('revealed')
  timer = setTimeout(() => {
    // 画布一拿掉焦点就掉到页面上，外面的弹窗收不到 Esc：先交给外层
    if (document.activeElement === canvas.value) root.value?.focus({ preventScroll: true })
    state.value = 'open'
  }, 420)
}
let sizer: ResizeObserver | undefined
onMounted(() => {
  lay()
  // 弹窗弹入、字体换行会改尺寸；已经刮过几下的就不重铺了
  if ('ResizeObserver' in window && canvas.value) { sizer = new ResizeObserver(() => { if (cover.ratio === 0) lay() }); sizer.observe(canvas.value) }
})
// 换了一条：重新盖上。画布还是原来那块的话，刮过的要铺回去
watch(() => props.mark, (mark) => { clearTimeout(timer); hand = null; state.value = calm || wasScratched(mark) ? 'open' : 'foil'; void nextTick(lay) })
watch(canvas, (el) => { sizer?.disconnect(); if (el) { lay(); sizer?.observe(el) } })
onBeforeUnmount(() => { clearTimeout(timer); sizer?.disconnect() })
</script>

<template>
  <div ref="root" class="scratch" :class="state" tabindex="-1">
    <div class="secret" :aria-hidden="state === 'foil' || undefined"><slot /></div>
    <canvas v-if="state !== 'open'" ref="canvas" role="button" tabindex="0" data-silent :aria-label="label" @pointerdown="down" @pointermove="rub" @pointerup="up" @pointercancel="up" @click="assist" @keydown.enter.prevent="reveal" @keydown.space.prevent="reveal" @contextmenu.prevent />
  </div>
</template>

<style scoped>
.scratch { position: relative; min-width: 0; border-radius: 9px; outline: none; }
/* 只在金箔上拦手势，不然微信和 Safari 会跟着上下滚；刮开后照常能选能滚 */
.scratch canvas { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: opacity .4s ease; box-shadow: 0 1px 3px rgba(107, 74, 16, .3); } .scratch canvas:active { cursor: grabbing; }
.scratch.foil .secret { user-select: none; -webkit-user-select: none; } .scratch.fading canvas { opacity: 0; pointer-events: none; }
</style>
