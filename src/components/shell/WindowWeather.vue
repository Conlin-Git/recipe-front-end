<script setup lang="ts">
/**
 * 窗影里的天气：晴天是两层慢慢晃的叶影，雨天是玻璃上滑落的雨珠，夜里只剩月光；晴天和月夜的光柱里飘着十几粒浮尘。
 *
 * 位置和倾斜跟着窗影走，按窗格裁切，光外面什么都没有。叶影是画好的图，由样式去晃；
 * 雨珠和浮尘画在一块 280×360 的小画布上，一秒三十帧，切后台、开弹窗、按着镇纸或系统减弱动效时停下。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { rngFrom } from '../../games/core/rng'
import { reducedMotion } from '../../design-system/motion'
import { covered } from '../../design-system/rest'
import { theme } from '../../design-system/theme'
import { weighted } from '../desk/deskLife'
import type { Sky } from './windowLight'
import { DROPS, drift, H, litAt, newDrop, newMote, PANE, panes, rain, W, type Drop, type Mote } from './windowScene'

const props = defineProps<{ sky: Sky }>()

const dark = computed(() => theme.value === 'dark')
/** 六块玻璃连成一个多边形，窗棂和窗外都裁掉 */
const pct = (n: number, all: number) => `${((n / all) * 100).toFixed(2)}%`
const clip = `polygon(${panes.map((p) => { const [l, r, t, b] = [pct(p.x, W), pct(p.x + PANE.w, W), pct(p.y, H), pct(p.y + PANE.h, H)]; return `0 0, ${l} ${t}, ${r} ${t}, ${r} ${b}, ${l} ${b}, ${l} ${t}, 0 0` }).join(', ')})`

// ---- 叶影：画两张小图，放大后自然是虚的 ----
const leaves = ref<string[]>([])
function paintLeaves() {
  leaves.value = [11, 47].map((seed, layer) => {
    const canvas = document.createElement('canvas'), g = (canvas.width = 120, canvas.height = 154, canvas.getContext('2d')), random = rngFrom(seed)
    if (!g) return ''
    g.fillStyle = g.strokeStyle = dark.value ? `rgba(0,0,0,${layer ? 0.3 : 0.42})` : `rgba(72,58,34,${layer ? 0.13 : 0.2})`
    // 几根斜枝，叶子沿着枝条两边长
    for (let b = 0; b < 3; b++) {
      const x = random() * 60 - 20, y = 12 + b * 48 + random() * 16, angle = -0.35 + random() * 0.55, long = 90 + random() * 40
      g.lineWidth = 1.3
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(angle) * long, y + Math.sin(angle) * long)
      g.stroke()
      for (let k = 0.12; k < 1; k += 0.1 + random() * 0.05) {
        const side = random() < 0.5 ? -1 : 1, tilt = angle + side * (0.6 + random() * 0.5), size = 7 + random() * 7, cx = x + Math.cos(angle) * long * k + Math.cos(tilt) * size, cy = y + Math.sin(angle) * long * k + Math.sin(tilt) * size
        g.beginPath()
        g.ellipse(cx, cy, size, size * 0.36, tilt, 0, Math.PI * 2)
        g.fill()
      }
    }
    return canvas.toDataURL()
  })
}

// ---- 雨珠和浮尘 ----
const canvas = ref<HTMLCanvasElement | null>(null)
const hidden = ref(document.hidden)
const calm = reducedMotion()
const phone = matchMedia('(pointer: coarse)').matches
const moving = computed(() => !calm && !hidden.value && !covered.value && !weighted.value)
const drops: Drop[] = Array.from({ length: DROPS }, () => newDrop(Math.random, true))
const motes: Mote[] = Array.from({ length: phone ? 12 : 16 }, () => newMote(Math.random))
let g: CanvasRenderingContext2D | null = null
let frame = 0, last = 0
function draw() {
  if (!g) return
  g.clearRect(0, 0, W, H)
  if (props.sky === 'rain') {
    for (const d of drops) {
      if (d.state !== 'gather' && d.y - d.from > 4) { g.strokeStyle = dark.value ? 'rgba(176,204,232,.10)' : 'rgba(58,78,98,.10)'; g.lineWidth = d.r * 0.9; g.beginPath(); g.moveTo(d.x, Math.max(d.from, d.y - 46)); g.lineTo(d.x, d.y); g.stroke() }
      g.fillStyle = dark.value ? 'rgba(176,204,232,.30)' : 'rgba(52,72,92,.30)'
      g.beginPath()
      g.ellipse(d.x, d.y, d.r * 0.82, d.r * (d.state === 'slide' ? 1.5 : 1.08), 0, 0, Math.PI * 2)
      g.fill()
      // 透过水珠的一点折光
      g.fillStyle = dark.value ? 'rgba(236,246,255,.42)' : 'rgba(255,255,255,.85)'
      g.beginPath()
      g.arc(d.x + d.r * 0.24, d.y + d.r * 0.34, d.r * 0.3, 0, Math.PI * 2)
      g.fill()
    }
    return
  }
  for (const m of motes) {
    const lit = litAt(m.x, m.y) * (0.55 + 0.45 * Math.sin(m.phase))
    if (lit < 0.04) continue
    g.fillStyle = dark.value ? `rgba(255,238,204,${(lit * 0.5).toFixed(3)})` : `rgba(196,142,58,${(lit * 0.42).toFixed(3)})`
    g.beginPath()
    g.arc(m.x, m.y, m.r, 0, Math.PI * 2)
    g.fill()
  }
}
function tick(now: number) {
  frame = requestAnimationFrame(tick)
  if (now - last < 32) return
  const dt = Math.min(0.08, (now - last) / 1000)
  last = now
  if (props.sky === 'rain') rain(drops, dt, Math.random); else drift(motes, dt, Math.random)
  draw()
}
function run() {
  cancelAnimationFrame(frame)
  frame = 0
  if (!g) return
  // 停住时留一张静止的画面；减弱动效时没有浮尘
  if (calm && props.sky !== 'rain') { g.clearRect(0, 0, W, H); return }
  draw()
  if (moving.value) { last = performance.now(); frame = requestAnimationFrame(tick) }
}
const onHide = () => { hidden.value = document.hidden }
onMounted(() => { g = canvas.value?.getContext('2d') ?? null; paintLeaves(); run(); document.addEventListener('visibilitychange', onHide) })
watch([moving, () => props.sky], run)
watch(dark, () => { paintLeaves(); draw() })
onBeforeUnmount(() => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', onHide) })
</script>

<template>
  <div class="scene" :class="{ still: !moving }" :style="{ clipPath: clip }">
    <template v-if="sky === 'sun'"><i v-for="(src, i) in leaves" :key="i" class="leaves" :style="{ backgroundImage: src ? `url(${src})` : undefined }" /></template>
    <canvas ref="canvas" :width="W" :height="H" />
  </div>
</template>

<style scoped>
.scene { opacity: var(--shade, 1); animation: scene-in .8s ease backwards; transition: opacity .6s ease; } @keyframes scene-in { from { opacity: 0; } }
.scene canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.leaves { position: absolute; inset: -9%; background-size: 100% 100%; transform-origin: 10% 20%; animation: leaf-sway 14s ease-in-out infinite; } .leaves:nth-child(2) { inset: -14%; transform-origin: 90% 0; animation-duration: 11s; animation-direction: reverse; }
@keyframes leaf-sway { 0%, 100% { transform: translate3d(-1.5%, 0, 0) rotate(-1.8deg); } 50% { transform: translate3d(1.8%, 1%, 0) rotate(1.8deg); } }
.scene.still .leaves { animation-play-state: paused; }
</style>
