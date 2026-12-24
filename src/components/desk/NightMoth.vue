<script setup lang="ts">
/**
 * 深夜的小客人：暖灯下的米色飞蛾，夏天换成一亮一灭的萤火虫，一两只。
 * 绕着光标打转（没有光标就绕着灯绳），手挥得太快会吓跑它；四秒没动静，它就落到附近卡片的右上角歇脚，歇稳了不再要帧。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { covered } from '../../design-system/rest'
import { season } from '../../design-system/season'
import { fly, hatch, QUIET_MS, scare, SCARE_NEAR, SCARE_SPEED, type Moth, type MothMode, type Point } from './mothBrain'

const route = useRoute()
const firefly = computed(() => season.value === 'summer')
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches
const lamp = (): Point => { const r = document.querySelector('.cord')?.getBoundingClientRect(); return r?.width ? { x: r.left + r.width / 2 - 46, y: r.bottom + 34 } : { x: innerWidth * 0.8, y: 120 } }
/** 灯绳在哪儿：起飞、换页、滚动、改窗口大小时才重新量，飞着的时候不逐帧量 */
let lampAt: Point | null = null
const moths: Moth[] = Array.from({ length: Math.random() < 0.4 ? 2 : 1 }, (_, i) => hatch({ x: innerWidth + 20 - i * 40, y: 90 + i * 30 }, i * 2.4))
const els = ref<HTMLElement[]>([])
const modes = ref<Array<MothMode | 'landed'>>(moths.map(() => 'orbit'))

let cursor: (Point & { at: number }) | null = null
let moved = -Infinity
let seats: Point[] = []
/** 卡片右上角：挑离它最近、看得见的。两只不落同一张 */
function findSeats() {
  const spots: Point[] = []
  for (const el of document.querySelectorAll<HTMLElement>('#main .card')) {
    const r = el.getBoundingClientRect()
    if (r.width > 90 && r.height > 44 && r.top > 64 && r.right < innerWidth - 6 && r.top < innerHeight - 90) spots.push({ x: r.right - 20, y: r.top + 5 })
  }
  // 卡片不够分就趴在灯下，总得有个地方歇，不然会一直飞下去
  const under = lamp()
  seats = moths.map((m, i) => { spots.sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y)); return spots.shift() ?? { x: under.x - i * 34, y: under.y } })
}

let frame = 0, last = 0, resting = false
let nap: ReturnType<typeof setTimeout> | undefined
function tick(now: number) {
  const dt = Math.min(0.04, (now - last) / 1000), quiet = now - moved > QUIET_MS
  last = now
  if (quiet && !resting) { resting = true; findSeats() }
  const hub = mouse && cursor ? cursor : (lampAt ??= lamp()), bounds = { w: innerWidth, h: innerHeight }
  moths.forEach((m, i) => {
    fly(m, dt, now, hub, quiet ? seats[i] ?? null : null, bounds)
    const el = els.value[i], turn = m.landed ? 18 : (Math.atan2(m.vy, m.vx) * 180) / Math.PI + 90
    if (el) el.style.transform = `translate3d(${(m.x - 14).toFixed(1)}px, ${(m.y - 14).toFixed(1)}px, 0) rotate(${turn.toFixed(0)}deg)`
    const mode = m.landed ? 'landed' : m.mode
    if (modes.value[i] !== mode) modes.value[i] = mode
  })
  if (moths.every((m) => m.landed)) {
    frame = 0
    // 歇一阵子自己又飞起来绕一圈
    nap = setTimeout(() => stir(true), 16_000 + Math.random() * 12_000)
  } else frame = requestAnimationFrame(tick)
}
function start() { if (frame || document.hidden || covered.value) return; last = performance.now(); lampAt = null; frame = requestAnimationFrame(tick) }
function stop() { cancelAnimationFrame(frame); clearTimeout(nap); frame = 0 }
/** 有动静了：起飞 */
function stir(self = false) {
  clearTimeout(nap)
  moved = performance.now()
  resting = false
  if (self) cursor = null
  start()
}
function onMove(e: PointerEvent) {
  const now = performance.now(), from = cursor
  cursor = { x: e.clientX, y: e.clientY, at: now }
  const speed = from ? (Math.hypot(e.clientX - from.x, e.clientY - from.y) / Math.max(8, now - from.at)) * 1000 : 0
  const startled = speed > SCARE_SPEED && startle(now)
  // 手指划过不算「有人动」，惊到它了才起飞
  if (mouse || startled) stir()
}
function onDown(e: PointerEvent) { cursor = { x: e.clientX, y: e.clientY, at: performance.now() }; if (startle(performance.now(), 60)) stir() }
function startle(now: number, near = SCARE_NEAR) {
  let any = false
  for (const m of moths) if (cursor && m.mode !== 'flee' && Math.hypot(m.x - cursor.x, m.y - cursor.y) < near) { scare(m, cursor, now); any = true }
  return any
}
const away = () => { lampAt = null; stir(!mouse) }
const onHide = () => { if (document.hidden) stop(); else away() }
watch(covered, (on) => { if (on) stop(); else start() })
watch(() => route.path, away)
onMounted(() => { moved = performance.now(); start(); addEventListener('pointermove', onMove, { passive: true }); addEventListener('pointerdown', onDown, { passive: true }); addEventListener('scroll', away, { passive: true, capture: true }); addEventListener('resize', away); document.addEventListener('visibilitychange', onHide) })
onBeforeUnmount(() => { stop(); removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onDown); removeEventListener('scroll', away, { capture: true }); removeEventListener('resize', away); document.removeEventListener('visibilitychange', onHide) })
</script>

<template>
  <div class="night-moth" aria-hidden="true">
    <span v-for="(_, i) in moths" :key="i" ref="els" class="moth" :class="[modes[i], { firefly }]">
      <i class="halo" />
      <svg v-if="firefly" viewBox="0 0 32 32"><g class="wings" fill="#dfe9c8" opacity=".6"><ellipse cx="11.500" cy="14" rx="5.500" ry="3" transform="rotate(24 11.500 14)" /><ellipse cx="20.500" cy="14" rx="5.500" ry="3" transform="rotate(-24 20.500 14)" /></g><ellipse cx="16" cy="13" rx="2" ry="4" fill="#4a4037" /><ellipse class="tail" cx="16" cy="19" rx="2.600" ry="3.800" fill="#e4ff8a" /></svg>
      <svg v-else viewBox="0 0 32 32"><g class="wings" stroke="#8c6239" stroke-width=".8"><path d="M16 15C11 6 3 7 3 12c0 5 7 7 13 5Z" fill="#f7ebd2" /><path d="M16 16c-5 1-9 5-7 8 3 2 6-3 7-6Z" fill="#ead6ae" /><path d="M16 15c5-9 13-8 13-3 0 5-7 7-13 5Z" fill="#f7ebd2" /><path d="M16 16c5 1 9 5 7 8-3 2-6-3-7-6Z" fill="#ead6ae" /><circle cx="9" cy="12" r="1.400" fill="#c98f4c" stroke="none" /><circle cx="23" cy="12" r="1.400" fill="#c98f4c" stroke="none" /></g><ellipse cx="16" cy="17" rx="1.700" ry="5.500" fill="#8c6239" /><path d="M15.300 11.500 12.500 8M16.700 11.500 19.500 8" stroke="#8c6239" stroke-width=".9" stroke-linecap="round" /></svg>
    </span>
  </div>
</template>

<style scoped>
.night-moth { position: fixed; z-index: 45; inset: 0; overflow: hidden; pointer-events: none; animation: moth-come .9s ease both; } @keyframes moth-come { from { opacity: 0; } }
.moth { position: absolute; left: 0; top: 0; width: 28px; height: 28px; will-change: transform; } .moth svg { position: relative; width: 100%; height: 100%; }
.halo { position: absolute; inset: -14px; border-radius: 50%; background: radial-gradient(closest-side, rgba(255, 226, 150, .34), rgba(255, 210, 110, .1) 52%, transparent); }
.firefly .halo { inset: -18px; background: radial-gradient(closest-side, rgba(214, 255, 130, .6), rgba(176, 240, 110, .16) 50%, transparent); animation: glow 2.6s ease-in-out infinite; } .tail { animation: glow 2.6s ease-in-out infinite; }
.wings { transform-origin: 16px 16px; animation: flap .17s ease-in-out infinite alternate; } .flee .wings { animation-duration: .08s; }
/* 歇脚时隔一阵才颤一下翅膀 */
.landed .wings { animation: twitch 5.2s ease-in-out infinite; }
@keyframes flap { from { transform: scaleX(1); } to { transform: scaleX(.4); } } @keyframes glow { 0%, 100% { opacity: .25; transform: scale(.86); } 50% { opacity: 1; transform: scale(1.1); } } .tail { transform-origin: 16px 19px; } @keyframes twitch { 0%, 86%, 100% { transform: scaleX(.86); } 90%, 95% { transform: scaleX(.5); } 92.500% { transform: scaleX(.9); } }
</style>
