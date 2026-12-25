<script setup lang="ts">
/**
 * 全屏四季粒子：一块画布、最多 24 颗，永远不挡点击。过年那几天照样下雪，三分之二是雪，里头夹几片红纸屑、金屑和梅花瓣。
 * 切到后台、进入对局、弹出软键盘、系统减弱动态效果时停掉渲染循环，不只是跳过绘制。
 * 飘得慢，每秒 30 帧就够；被弹窗盖住时原地停住，过后接着飘。手机上还会省着画：按 1 倍分辨率，页面滚动时也停住。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { covered } from '../../design-system/rest'
import { feast, season } from '../../design-system/season'
import { theme } from '../../design-system/theme'
import { weighted } from '../desk/deskLife'

const props = defineProps<{ paused?: boolean }>()
const COUNT = 24
const canvas = ref<HTMLCanvasElement | null>(null)
const hidden = ref(document.hidden)
const media = matchMedia('(prefers-reduced-motion: reduce)')
const calm = ref(media.matches)
const active = computed(() => !!season.value && !props.paused && !hidden.value && !calm.value)
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 768
const SETTLE_MS = 150
/** 比三十分之一秒略小：60、90、120 赫兹的屏幕都正好隔几帧画一次 */
const FRAME_MS = 30
const scrolling = ref(false)
/** 按着黄铜镇纸时也停住 */
const held = computed(() => weighted.value || covered.value || (phone && scrolling.value))

interface Speck { x: number; y: number; r: number; vx: number; vy: number; phase: number; rot: number; spin: number; alpha: number }
let specks: Speck[] = []
let w = 0, h = 0, frame = 0, last = 0
let g: CanvasRenderingContext2D | null = null

function speck(anywhere: boolean): Speck {
  const rising = season.value === 'summer'
  return {
    x: Math.random() * w, y: anywhere ? Math.random() * h : rising ? h + 10 : -12, r: 2.2 + Math.random() * 3.2,
    vx: (Math.random() - 0.5) * 0.45, vy: rising ? -(0.35 + Math.random() * 0.45) : 0.45 + Math.random() * 0.75,
    phase: Math.random() * Math.PI * 2, rot: Math.random() * Math.PI * 2, spin: (Math.random() - 0.5) * 0.03, alpha: 0.35 + Math.random() * 0.48,
  }
}
/** 雪粒的柔光用渐变画好一张小图反复贴，比每颗都算阴影省得多 */
let flake: HTMLCanvasElement | null = null
function softFlake(dark: boolean) {
  flake = document.createElement('canvas')
  flake.width = flake.height = 32
  const c = flake.getContext('2d')
  if (!c) return
  const glow = c.createRadialGradient(16, 16, 2, 16, 16, 16)
  glow.addColorStop(0, dark ? '#e8f4ff' : '#ffffff')
  glow.addColorStop(0.42, dark ? 'rgba(232,244,255,.95)' : 'rgba(255,255,255,.98)')
  glow.addColorStop(0.55, dark ? 'rgba(180,220,255,.4)' : 'rgba(120,165,210,.5)')
  glow.addColorStop(1, 'rgba(120,165,210,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, 32, 32)
}
function paint(p: Speck) {
  if (!g) return
  g.save()
  g.translate(p.x, p.y)
  g.rotate(p.rot)
  g.globalAlpha = p.alpha
  const scrap = feast.value ? specks.indexOf(p) % 12 : -1
  if (scrap === 1 || scrap === 5 || scrap === 9) {
    // 鞭炮炸开的红纸屑，翻着面往下落；隔几片有一片金的
    g.fillStyle = scrap === 9 ? '#e6b94f' : '#d43c22'
    g.scale(1, 0.25 + 0.75 * Math.abs(Math.cos(p.phase * 1.7)))
    g.fillRect(-p.r * 0.9, -p.r * 0.55, p.r * 1.8, p.r * 1.1)
  } else if (scrap === 3) { g.fillStyle = '#f0808c'; g.beginPath(); g.ellipse(0, 0, p.r, p.r * 0.78, 0, 0, Math.PI * 2); g.fill() }
  else if (season.value === 'winter') { const d = p.r * 3.2; if (flake) g.drawImage(flake, -d / 2, -d / 2, d, d) }
  else if (season.value === 'spring') { g.fillStyle = '#ffb3c9'; g.beginPath(); g.ellipse(0, 0, p.r * 1.45, p.r * 0.8 * (0.35 + 0.65 * Math.abs(Math.cos(p.phase))), 0, 0, Math.PI * 2); g.fill() }
  else if (season.value === 'summer') {
    // 白天是苏打气泡，夜里是萤火虫
    g.globalAlpha = p.alpha * (0.45 + 0.55 * Math.sin(p.phase * 2.2) ** 2)
    if (theme.value === 'dark') { g.fillStyle = '#ffe680'; g.beginPath(); g.arc(0, 0, p.r * 0.9, 0, Math.PI * 2); g.fill() }
    else { g.strokeStyle = '#7ec8f2'; g.fillStyle = 'rgba(126,200,242,.28)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, p.r, 0, Math.PI * 2); g.fill(); g.stroke() }
  } else {
    g.fillStyle = p.r > 3.8 ? '#d9532b' : '#e6a825'
    g.beginPath()
    g.moveTo(0, -p.r * 1.3)
    g.quadraticCurveTo(p.r * 1.4, 0, 0, p.r * 1.3)
    g.quadraticCurveTo(-p.r * 1.4, 0, 0, -p.r * 1.3)
    g.fill()
  }
  g.restore()
}
function tick(now: number) {
  // 停住时也画完这一帧，画面留着不清
  frame = held.value ? 0 : requestAnimationFrame(tick)
  // 停住前的最后一帧一定要画：改过尺寸的画布是空的
  if (!g || (!held.value && now - last < FRAME_MS)) return
  // 按时间推进，刷得快慢飘得都一样
  const step = Math.min(3, (now - last) / 16.7)
  last = now
  g.clearRect(0, 0, w, h)
  for (const p of specks) {
    p.phase += 0.02 * step
    p.rot += p.spin * step
    p.x += (p.vx + Math.sin(p.phase) * 0.35) * step
    p.y += p.vy * step
    if (season.value === 'summer' ? p.y < -14 : p.y > h + 14) Object.assign(p, speck(false))
    if (p.x < -14) p.x = w + 10; else if (p.x > w + 14) p.x = -10
    paint(p)
  }
}
function resize() {
  const el = canvas.value
  if (!el) return
  w = el.clientWidth
  h = el.clientHeight
  const dpr = phone ? 1 : Math.min(2, devicePixelRatio || 1)
  el.width = w * dpr
  el.height = h * dpr
  g = el.getContext('2d')
  g?.setTransform(dpr, 0, 0, dpr, 0, 0)
}
function run() {
  cancelAnimationFrame(frame)
  if (!active.value) { g?.clearRect(0, 0, w, h); return }
  resize()
  softFlake(theme.value === 'dark')
  specks = Array.from({ length: COUNT }, () => speck(true))
  resume()
}
function resume() {
  cancelAnimationFrame(frame)
  last = performance.now()
  frame = requestAnimationFrame(tick)
}
/** 改尺寸会清空画布；停住期间没有下一帧来补，单独画一次 */
const onResize = () => { resize(); if (active.value && held.value) resume() }
watch(held, (still) => { if (!still && active.value) resume() })
let settle: ReturnType<typeof setTimeout> | undefined
let main: HTMLElement | null = null
const onScroll = () => { scrolling.value = true; clearTimeout(settle); settle = setTimeout(() => { scrolling.value = false }, SETTLE_MS) }
const onHide = () => { hidden.value = document.hidden }
const onCalm = () => { calm.value = media.matches }
onMounted(() => { run(); if (phone) { main = document.getElementById('main'); main?.addEventListener('scroll', onScroll, { passive: true }) } addEventListener('resize', onResize); document.addEventListener('visibilitychange', onHide); media.addEventListener('change', onCalm) })
watch([active, season, theme, feast], run)
onBeforeUnmount(() => { cancelAnimationFrame(frame); clearTimeout(settle); main?.removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onHide); media.removeEventListener('change', onCalm) })
</script>

<!-- 关掉季节时只清空、不隐藏：隐藏的画布量不到尺寸，再打开就没有粒子 -->
<template><canvas ref="canvas" class="season-canvas" aria-hidden="true" /></template>

<style scoped>
.season-canvas { position: fixed; z-index: 38; inset: 0; width: 100%; height: 100%; max-width: none; pointer-events: none; }
</style>
