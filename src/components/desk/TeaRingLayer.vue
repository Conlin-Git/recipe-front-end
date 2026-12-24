<script setup lang="ts">
/**
 * 热茶印：在厨房或书房坐满三分钟，桌面上多一圈刚放过热茶的水渍，冒着热气，十分钟慢慢风干成淡淡的木渍。
 * 排在正文下面，自己不接收点击；还湿着的时候听一下指针，来回擦就会被擦淡。都干了就不再计时、不再监听。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type Directive } from 'vue'
import { useRoute } from 'vue-router'
import { comicPop, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { covered } from '../../design-system/rest'
import { play, vibrate } from '../../design-system/sound'
import { theme } from '../../design-system/theme'
import { useUiStore } from '../../stores/ui'
import { SPACES, spaceOf } from '../shell/spaces'
import { lively } from '../../design-system/lively'
import { pours, served } from './deskLife'
import { addRing, centerOf, depth, DRY_MS, loadRings, paintRing, pickSpot, REACH, saveRings, SIZE, STAY_MS, wetness, type Ring } from './teaRing'

const route = useRoute()
const ui = useUiStore()
const onHub = computed(() => SPACES.some((s) => s.to === route.path))
/** 坐在厨房或书房里，子页面也算 */
const seated = computed(() => ['/kitchen', '/study'].includes(spaceOf(route.path)?.to ?? ''))
const rings = ref<Ring[]>(loadRings())
const now = ref(Date.now())
const size = ref({ w: innerWidth, h: innerHeight })
const calm = reducedMotion()
const damp = computed(() => rings.value.some((r) => wetness(r, now.value) > 0))

const vInk: Directive<HTMLCanvasElement, { ring: Ring; dark: boolean }> = { mounted: (el, { value }) => ink(el, value), updated: (el, { value, oldValue }) => { if (value.dark !== oldValue?.dark) ink(el, value) } }
function ink(el: HTMLCanvasElement, { ring, dark }: { ring: Ring; dark: boolean }) {
  el.width = el.height = SIZE * 2
  const g = el.getContext('2d')
  if (!g) return
  g.setTransform(2, 0, 0, 2, SIZE, SIZE)
  paintRing(g, ring, dark)
}
const styleOf = (ring: Ring) => { const at = centerOf(ring, size.value.w, size.value.h); return { left: `${at.x}px`, top: `${at.y}px`, '--deep': depth(ring, now.value).toFixed(3), '--wet': (wetness(ring, now.value) * ring.ink).toFixed(3) } }

// ---- 放一杯茶 ----
/** 桌面露出来多少：四周取几个点，点到卡片、按钮、文字就算被占了 */
function bare(x: number, y: number) {
  const points = [[0, 0], [-34, 0], [34, 0], [0, -34], [0, 34]] as const
  return points.filter(([dx, dy]) => {
    // 弹窗还没收完时，看的是它底下的页面
    const el = document.elementsFromPoint?.(x + dx, y + dy).find((e) => e.closest('.shell') && !e.closest('.scrim, [role="dialog"]'))
    return !!el && !el.closest('.card, button, a, input, textarea, select, form, footer, header, nav, p, h1, h2, .tcg')
  }).length / points.length
}
function pour() {
  const at = Date.now(), seed = Math.floor(Math.random() * 2 ** 32)
  rings.value = addRing(rings.value, { id: at + seed / 2 ** 33, at, seed, ink: 1, r: 32 + Math.random() * 9, ...pickSpot(size.value.w, size.value.h, bare) })
  now.value = at
  saveRings(rings.value)
}
/** 离开座位、切到后台时停表，回来接着数；上一杯没干之前不添新的 */
let stayed = 0, since = 0
let timer: ReturnType<typeof setTimeout> | undefined
function sit() {
  clearTimeout(timer)
  if (since) stayed += Date.now() - since
  since = 0
  // 开着弹窗时先不放，关上再说
  // 安静档不自己添杯，手动泡的照样有
  if (!seated.value || document.hidden || damp.value || lively.value === 'quiet' || (stayed >= STAY_MS && covered.value)) return
  if (stayed >= STAY_MS) { if (onHub.value) { stayed = 0; pour() } return }
  since = Date.now()
  timer = setTimeout(sit, STAY_MS - stayed)
}
watch([seated, onHub, damp, covered, lively], sit)
watch(pours, (cups) => { served.cups = cups; pour(); play('ceramic'); vibrate(6) })

// ---- 风干：看得见时十五秒对一次表，中间由样式过渡；坐在子页面里看不见，等它干透那一刻再对，好接着数下一杯 ----
let clock: ReturnType<typeof setTimeout> | undefined
function dry() {
  clearTimeout(clock)
  now.value = Date.now()
  if (!damp.value || document.hidden) return
  if (onHub.value) clock = setTimeout(dry, 15_000)
  else if (seated.value) clock = setTimeout(dry, Math.max(...rings.value.map((r) => r.at)) + DRY_MS - now.value + 50)
}
watch([damp, onHub, seated], dry)

// ---- 擦 ----
let last: { x: number; y: number; at: number } | null = null
const rubbed = new Map<number, number>()
let saving: ReturnType<typeof setTimeout> | undefined, rustled = 0
function rub(e: PointerEvent) {
  // 手底下是卡片、按钮，就不是在擦桌面
  if ((e.target as Element | null)?.closest?.('.card, button, a, input, textarea, .tcg')) { last = null; return }
  const from = last
  last = { x: e.clientX, y: e.clientY, at: e.timeStamp }
  if (!from || e.timeStamp - from.at > 160) return
  const step = Math.hypot(e.clientX - from.x, e.clientY - from.y)
  for (const ring of rings.value) {
    if (wetness(ring, now.value) <= 0) continue
    const c = centerOf(ring, size.value.w, size.value.h)
    if (Math.hypot(e.clientX - c.x, e.clientY - c.y) > REACH) { if (rubbed.has(ring.id) && Math.hypot(e.clientX - c.x, e.clientY - c.y) > 160) rubbed.delete(ring.id); continue }
    const far = (rubbed.get(ring.id) ?? 0) + step
    rubbed.set(ring.id, far)
    // 只是路过不算，来回擦够一段才开始掉色
    if (far < 120) continue
    wipe(ring.id, from.x - c.x, from.y - c.y, e.clientX - c.x, e.clientY - c.y)
    if (e.timeStamp - rustled > 80) { rustled = e.timeStamp; play('scratch', Math.min(0.5, step / 60)) }
    ring.ink = Math.max(0, ring.ink - step / 560)
    if (ring.ink < 0.1) {
      rings.value = rings.value.filter((r) => r.id !== ring.id)
      ui.say = '哎呀，刚泡的茶印被你擦干了'
      comicPop({ x: c.x, y: c.y }, '擦干净啦', TINTS.pine)
      vibrate(8)
    }
    clearTimeout(saving)
    saving = setTimeout(() => saveRings(rings.value), 400)
    return
  }
}
const canvases = new Map<number, HTMLCanvasElement>()
const hold = (id: number, el: unknown) => { if (el instanceof HTMLCanvasElement) canvases.set(id, el); else canvases.delete(id) }
/** 顺着手的轨迹擦掉一条 */
function wipe(id: number, ax: number, ay: number, bx: number, by: number) {
  const g = canvases.get(id)?.getContext('2d')
  if (!g) return
  g.save()
  g.globalCompositeOperation = 'destination-out'
  g.strokeStyle = 'rgba(0,0,0,.4)'
  g.lineWidth = 20
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(ax, ay)
  g.lineTo(bx, by)
  g.stroke()
  g.restore()
}
let listening = false
function listen(on: boolean) {
  if (on === listening) return
  listening = on
  last = null
  if (on) addEventListener('pointermove', rub, { passive: true }); else removeEventListener('pointermove', rub)
}
/** 弹窗盖着桌面时也不听，不然隔着弹窗就把茶印擦没了 */
const reachable = () => damp.value && onHub.value && !covered.value
watch(reachable, listen)

const onHide = () => { sit(); dry() }
const onResize = () => { size.value = { w: innerWidth, h: innerWidth === size.value.w ? Math.max(innerHeight, size.value.h) : innerHeight } }
/** 这一层还没下载完就点了「泡一杯热茶」，下载好了补上 */
onMounted(() => { if (pours.value > served.cups) pour(); served.cups = pours.value })
onMounted(() => { sit(); dry(); listen(reachable()); document.addEventListener('visibilitychange', onHide); addEventListener('resize', onResize) })
onBeforeUnmount(() => { clearTimeout(timer); clearTimeout(clock); clearTimeout(saving); listen(false); document.removeEventListener('visibilitychange', onHide); removeEventListener('resize', onResize) })
</script>

<template>
  <div v-show="onHub" class="tea" aria-hidden="true">
    <TransitionGroup name="tea-ring">
      <span v-for="r in rings" :key="r.id" class="tea-mark" :style="styleOf(r)">
        <canvas :ref="(el) => hold(r.id, el)" v-ink="{ ring: r, dark: theme === 'dark' }" />
        <svg class="wet" viewBox="-56 -56 112 112"><path d="M-25-20A32 32 0 0 1 4-32" fill="none" stroke="#fffdf7" stroke-width="2.4" stroke-linecap="round" /><circle cx="-29" cy="-12" r="1.500" fill="#fffdf7" /></svg>
        <svg v-if="!calm && lively !== 'quiet' && wetness(r, now) > 0.5" class="vapour" viewBox="0 0 60 70"><path v-for="x in [16, 30, 44]" :key="x" class="steam" :style="{ animationDelay: `${x * -40}ms` }" :d="`M${x} 66q-9-14 0-27t0-27`" /></svg>
      </span>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* 和旧桌面、窗影一样不写层级：排在正文前面，自然被正文盖住 */
.tea { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.tea-mark { position: absolute; width: 112px; height: 112px; margin: -56px 0 0 -56px; }
.tea-mark canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: var(--deep); transition: opacity 2s linear; }
.wet { position: absolute; inset: 0; opacity: calc(var(--wet) * .55); transition: opacity 2s linear; } [data-theme='dark'] .wet { opacity: calc(var(--wet) * .16); }
.vapour { position: absolute; left: 26px; top: -26px; width: 60px; height: 70px; opacity: calc((var(--wet) - .45) * 1.1); transition: opacity 2s linear; }
.steam { fill: none; stroke: #a5988a; stroke-width: 2.2; stroke-linecap: round; animation: vapour 3.4s ease-in-out infinite; } [data-theme='dark'] .steam { stroke: #d8cdbd; }
@keyframes vapour { 0% { opacity: 0; transform: translateY(9px); } 45% { opacity: .8; } 100% { opacity: 0; transform: translateY(-9px); } }
.tea-ring-enter-active { transition: opacity .5s ease, transform .5s var(--ease-spring); } .tea-ring-leave-active { transition: opacity .9s ease; } .tea-ring-enter-from { opacity: 0; transform: scale(.86); } .tea-ring-leave-to { opacity: 0; }
</style>
