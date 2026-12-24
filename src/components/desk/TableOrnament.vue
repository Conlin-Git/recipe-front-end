<script setup lang="ts">
/**
 * 桌角小摆件：盘香、折纸风车、小木鱼、黄铜镇纸，一次摆一件，换页面也跟着走，可以沿屏幕边拖到不碍事的地方。
 *
 * 只有摆件本身能点，青烟不挡下面的内容：烟听的是整页的光标，挥过去就散开。
 * 香烧十分钟自己灭，风车没风就停，都停稳后不再要帧；切后台、开弹窗时一起停。进了对局不出现。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { comicPop, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { covered } from '../../design-system/rest'
import { play, vibrate } from '../../design-system/sound'
import { theme } from '../../design-system/theme'
import { ambience } from '../toys/ambience'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import { beats, moveOrnament, ornament, ORNAMENTS, ornamentSpot, putOut, weighted, type OrnamentKind } from './deskLife'
import { blow, drawSmoke, plume, type Hand } from './smoke'

const W = 150, TALL = 128, BURN_MS = 600_000
const calm = reducedMotion()
const kinds = Object.keys(ORNAMENTS) as OrnamentKind[]
const root = ref<HTMLElement | null>(null)
const smoke = ref<HTMLCanvasElement | null>(null)
const wheel = ref<SVGGElement | null>(null)
const hidden = ref(document.hidden)
const idle = computed(() => hidden.value || covered.value)
/** 唱机放着风声：烟摆得大一点，风车自己会转 */
const breeze = computed(() => (ambience.playing ? Math.min(1, ambience.mix.wind + ambience.mix.wave * 0.3) : 0))

// ---- 烟和风车共用一个循环 ----
const lit = ref(true)
let burning = BURN_MS
const nodes = plume()
let hand: Hand | null = null
let angle = 0, spin = 0, frame = 0, last = 0
let g: CanvasRenderingContext2D | null = null
function paintSmoke(now: number) {
  const el = smoke.value
  if (!el) return
  if (!g) { const k = Math.min(2, devicePixelRatio || 1); el.width = W * k; el.height = (TALL + 12) * k; g = el.getContext('2d'); g?.setTransform(k, 0, 0, k, (W / 2) * k, (TALL + 6) * k) }
  if (!g) return
  g.clearRect(-W / 2, -TALL - 6, W, TALL + 12)
  if (lit.value) drawSmoke(g, nodes, now, TALL, breeze.value, theme.value === 'dark', Math.min(1, burning / 20_000))
}
const floor = () => breeze.value * 5
function tick(now: number) {
  const step = Math.min(3, (now - last) / 16.7)
  last = now
  let alive = false
  if (ornament.value === 'incense' && lit.value) {
    burning -= step * 16.7
    if (burning <= 0) { lit.value = false; paintSmoke(now) } else {
      blow(nodes, hand, now, step, TALL, breeze.value)
      if (hand) hand.vx *= 0.7 ** step
      paintSmoke(now)
      alive = true
    }
  } else if (ornament.value === 'pinwheel') {
    // 空气阻力：转得越快慢得越快，最后停住
    spin = Math.max(floor(), spin * 0.985 ** step - 0.012 * step)
    angle = (angle + spin * step) % 360
    wheel.value?.setAttribute('transform', `rotate(${angle.toFixed(1)} 50 42)`)
    alive = spin > 0.02
  }
  frame = alive ? requestAnimationFrame(tick) : 0
}
function run() {
  if (frame || idle.value) return
  if (calm) { paintSmoke(800); return }
  last = performance.now()
  frame = requestAnimationFrame(tick)
}
function halt() { cancelAnimationFrame(frame); frame = 0 }
watch(idle, (on) => { if (on) halt(); else run() })
watch(breeze, run)
// 节拍器响一步：烟从半腰颤一下，左右轮着来；风车被推一把
watch(beats, (n) => {
  if (idle.value || calm) return
  if (ornament.value === 'incense') nodes.forEach((node, i) => { node.vx += (n % 2 ? 1 : -1) * Math.max(0, i - 4) * 0.09 })
  else if (ornament.value === 'pinwheel') { spin = Math.min(9, spin + 1.6); run() }
})
watch(ornament, () => { halt(); g = null; hand = null; lit.value = true; burning = BURN_MS; menu.value = false; run() }, { flush: 'post' })

/** 光标带起来的风 */
let from: { x: number; y: number; at: number } | null = null
function wind(e: PointerEvent) {
  if (drag.value || (ornament.value !== 'incense' && ornament.value !== 'pinwheel')) return
  const was = from
  from = { x: e.clientX, y: e.clientY, at: e.timeStamp }
  const r = root.value?.getBoundingClientRect()
  if (!was || !r || e.timeStamp - was.at > 120) return
  const pace = 16.7 / Math.max(6, e.timeStamp - was.at), vx = (e.clientX - was.x) * pace
  if (ornament.value === 'incense') { hand = { x: e.clientX - r.left - r.width / 2, y: e.clientY - (r.bottom - 32), vx: Math.max(-26, Math.min(26, vx)) }; return }
  if (Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - 34) < 80) { spin = Math.min(26, spin + Math.hypot(vx, (e.clientY - was.y) * pace) * 0.12); run() }
}

// ---- 拿在手里 ----
const menu = ref(false)
const drag = ref<{ x: number; y: number } | null>(null)
let grip: { x: number; y: number } | null = null, moved = false
function down(e: PointerEvent) {
  if (e.button > 0) return
  grip = { x: e.clientX, y: e.clientY }
  moved = false
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  if (ornament.value === 'weight') { weighted.value = true; play('seal', 0.4); vibrate(14) }
}
function move(e: PointerEvent) {
  if (!grip) return
  if (!moved && Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 8) return
  moved = true
  menu.value = false
  drag.value = { x: e.clientX, y: e.clientY }
}
/** 被来电、系统手势打断时浏览器不会再补点击 */
function lost() { up(); moved = false }
function up() {
  if (moved && drag.value) moveOrnament({ right: drag.value.x > innerWidth / 2, y: Math.min(0.9, Math.max(0.2, drag.value.y / innerHeight)) })
  grip = drag.value = null
  weighted.value = false
}
const MERITS = ['心静 +1', '手气 +1', '灵感 +1', '不慌 +1', '胃口 +1']
const floats = ref<Array<{ id: number; text: string; hot: boolean }>>([])
let hits = 0, combo = 0, struck = -Infinity
const bump = ref(0)
function use() {
  if (moved) { moved = false; return }
  if (ornament.value === 'incense') {
    lit.value = !lit.value
    burning = BURN_MS
    play(lit.value ? 'needle' : 'slide')
    if (lit.value) run(); else paintSmoke(0)
    comicPop(centre(), lit.value ? '点上了' : '掐灭了', TINTS.brass)
  } else if (ornament.value === 'pinwheel') { spin = Math.min(26, spin + 13); play('whoosh'); vibrate(5); run() }
  else if (ornament.value === 'woodfish') knock()
}
function knock() {
  const now = performance.now()
  // 跟得上节奏才算连击：太久没敲从头数
  combo = now - struck < 900 ? combo + 1 : 1
  struck = now
  bump.value++
  play('woodfish')
  vibrate(8)
  const id = ++hits
  floats.value = [...floats.value.slice(-5), { id, text: combo >= 5 ? `${MERITS[id % MERITS.length]!.slice(0, 2)} ×${combo}` : MERITS[id % MERITS.length]!, hot: combo >= 5 }]
  setTimeout(() => { floats.value = floats.value.filter((f) => f.id !== id) }, 950)
  if (hits === 9) trackAct('fidget')
}
const centre = () => { const r = root.value?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height - 40 } : { x: 60, y: innerHeight - 120 } }
function swap(kind: OrnamentKind) { menu.value = false; putOut(kind); play('wood'); vibrate(6) }
function away(e: PointerEvent) { if (menu.value && !root.value?.contains(e.target as Node)) menu.value = false }

const name = computed(() => (ornament.value ? ORNAMENTS[ornament.value].name : ''))
const verb = computed(() => ({ incense: lit.value ? '掐灭' : '点上', pinwheel: '吹口气', woodfish: '敲一下', weight: '按住压稳' })[ornament.value ?? 'weight'])
/** 在上半屏时菜单往下展开，下半屏往上：手机横过来只有三百多像素高，写死距离会有一头在屏幕外 */
const high = computed(() => ornamentSpot.value.y < 0.5)
/** 镇纸用键盘也能按住 */
function press(e: KeyboardEvent, on: boolean) {
  if (ornament.value !== 'weight' || (e.key !== 'Enter' && e.key !== ' ')) return
  e.preventDefault()
  if (on && !weighted.value) play('seal', 0.4)
  weighted.value = on
}
const style = computed(() => (drag.value ? { left: `${drag.value.x - 42}px`, top: `${drag.value.y - 46}px` } : { [ornamentSpot.value.right ? 'right' : 'left']: 'max(6px, env(safe-area-inset-left))', '--at': `${ornamentSpot.value.y * 100}dvh` }))
const onHide = () => { hidden.value = document.hidden; weighted.value = false }
onMounted(() => { run(); addEventListener('pointermove', wind, { passive: true }); addEventListener('pointerdown', away, { passive: true }); document.addEventListener('visibilitychange', onHide) })
onBeforeUnmount(() => { halt(); weighted.value = false; removeEventListener('pointermove', wind); removeEventListener('pointerdown', away); document.removeEventListener('visibilitychange', onHide) })
</script>

<template>
  <div v-if="ornament" ref="root" class="ornament" :class="[ornament, { right: ornamentSpot.right, free: drag }]" :style="style">
    <canvas v-if="ornament === 'incense'" ref="smoke" class="smoke" aria-hidden="true" />
    <button type="button" class="thing" data-silent :class="{ held: weighted }" :aria-label="`${name}：${verb}。可以拖动`" :title="ORNAMENTS[ornament].hint" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="lost" @keydown="press($event, true)" @keyup="press($event, false)" @blur="weighted = false" @click="use" @contextmenu.prevent>
      <svg v-if="ornament === 'incense'" viewBox="0 0 84 62" aria-hidden="true" stroke="#211b16" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="42" cy="55" rx="32" ry="5" fill="#0002" stroke="none" /><path d="M12 36q2 18 30 18t30-18Z" fill="#8fb3a4" /><ellipse cx="42" cy="36" rx="30" ry="9" fill="#e6eee6" /><path d="M22 36c0-8 40-8 40 0 0 6-30 6-30 0 0-4 19-4 19 0 0 2-9 2-9 0" fill="none" stroke="#6b5a3e" stroke-width="3.400" /><path d="M42 36v-6" stroke="#6b5a3e" stroke-width="3" /><circle v-if="lit" class="ember" cx="42" cy="29.500" r="2.600" fill="#ff7a45" stroke="none" /><path d="M20 45q8 5 18 6" stroke="#fffdf7" stroke-width="2.400" fill="none" opacity=".6" /></svg>
      <svg v-else-if="ornament === 'pinwheel'" viewBox="0 0 100 116" aria-hidden="true" stroke="#211b16" stroke-width="2" stroke-linejoin="round"><path d="M50 42v66" stroke="#8c6239" stroke-width="5" stroke-linecap="round" /><ellipse cx="50" cy="110" rx="20" ry="4.500" fill="#c98f4c" /><g ref="wheel" transform="rotate(0 50 42)"><path d="M50 42V6l21 15Z" fill="#d94a2b" /><path d="M50 42h36L71 63Z" fill="#e2b574" /><path d="M50 42v36L29 63Z" fill="#2d7353" /><path d="M50 42H14l15-21Z" fill="#2d6699" /><g fill="#fffdf7" opacity=".55" stroke="none"><path d="M50 42 71 21l-7 17ZM50 42l21 21-17-7ZM50 42 29 63l7-17ZM50 42 29 21l17 7Z" /></g></g><circle cx="50" cy="42" r="5" fill="#fffdf7" /></svg>
      <svg v-else-if="ornament === 'woodfish'" :key="bump" :class="{ struck: bump }" viewBox="0 0 110 86" aria-hidden="true"><ellipse cx="55" cy="76" rx="34" ry="6" fill="#0002" /><path d="M18 52c0-30 22-40 44-38 24 2 34 20 32 38-2 14-18 20-40 20S18 64 18 52Z" fill="#c98f4c" stroke="#211b16" stroke-width="2.600" /><path d="m62 46 31 2" stroke="#211b16" stroke-width="5" stroke-linecap="round" /><circle cx="60" cy="46" r="5.500" fill="#211b16" /><path d="M30 60q14 8 34 6" stroke="#8c6239" stroke-width="2.200" fill="none" stroke-linecap="round" /><ellipse cx="42" cy="28" rx="13" ry="5" fill="#fff" opacity=".28" transform="rotate(-14 42 28)" /></svg>
      <svg v-else viewBox="0 0 104 60" aria-hidden="true" stroke="#211b16" stroke-width="2.200" stroke-linejoin="round"><path d="M8 26h88v20q0 6-6 6H14q-6 0-6-6Z" fill="#a5751f" /><path d="M14 14h76l6 12H8Z" fill="#f0cd74" /><path d="M8 26h88v12H8Z" fill="#d6a13a" /><path d="M42 14c0-9 20-9 20 0" fill="none" stroke-width="4.600" /><path d="M42 14c0-9 20-9 20 0" fill="none" stroke="#f0cd74" stroke-width="2" /><path d="M20 19h34" stroke="#fffdf7" stroke-width="2.600" stroke-linecap="round" opacity=".7" /><text x="52" y="37" text-anchor="middle" font-size="10" font-weight="800" fill="#5b3a05" stroke="none" font-family="Songti SC, serif">方桌</text></svg>
      <TransitionGroup name="merit"><span v-for="f in floats" :key="f.id" class="merit" :class="{ hot: f.hot }" aria-hidden="true">{{ f.text }}</span></TransitionGroup>
    </button>
    <button type="button" class="more" :aria-expanded="menu" aria-label="换一件摆件" @click="menu = !menu">⋯</button>
    <div v-if="menu" class="menu" :class="{ down: high }" role="group" aria-label="桌角摆件">
      <button v-for="k in kinds" :key="k" type="button" data-silent :aria-pressed="ornament === k" @click="swap(k)"><HandIcon :name="ORNAMENTS[k].icon" />{{ ORNAMENTS[k].name }}</button>
      <button type="button" class="put" @click="putOut(null)">收回抽屉</button>
    </div>
  </div>
</template>

<style scoped>
/* 不压住顶栏，也不盖住手机底栏 */
.ornament { --tall: 66px; top: clamp(calc(var(--nav-h) + var(--safe-t) + 12px), calc(var(--at, 72dvh) - 46px), calc(100dvh - var(--tabbar-h) - var(--safe-b) - var(--tall) - 12px)); position: fixed; z-index: 43; width: 84px; pointer-events: none; transition: left .3s var(--ease-spring), right .3s var(--ease-spring); } .ornament.free { transition: none; } .incense { --tall: 62px; } .pinwheel { --tall: 98px; } .weight { --tall: 49px; }
.thing { position: relative; display: block; width: 84px; padding: 0; border: 0; background: none; pointer-events: auto; touch-action: none; cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; filter: drop-shadow(0 3px 4px rgba(38, 28, 16, .28)); transition: transform .16s var(--ease-spring); } .thing:active { cursor: grabbing; } .thing svg { width: 100%; }
[data-theme='dark'] .thing svg { filter: brightness(.88); }
.ornament.woodfish .thing:active { transform: scale(.94, .9); } .ornament.weight .thing.held { transform: translateY(4px) scale(1.02, .95); }
.smoke { position: absolute; left: 50%; bottom: 25px; width: 150px; height: 140px; max-width: none; margin-left: -75px; }
.ember { animation: ember 2.4s ease-in-out infinite; } @keyframes ember { 50% { opacity: .45; } }
.struck { animation: struck .22s var(--ease-spring); transform-origin: 50% 90%; } @keyframes struck { 40% { transform: scale(1.06, .88); } }
.merit { position: absolute; left: 50%; top: -8px; color: var(--accent); font-size: 13px; font-weight: 900; line-height: 1; white-space: nowrap; text-shadow: 0 1.5px 0 #fffdf7, 0 -1.5px 0 #fffdf7, 1.5px 0 0 #fffdf7, -1.5px 0 0 #fffdf7; transform: translate(-50%, -34px); opacity: 0; animation: merit .92s ease-out; } .merit.hot { color: #a5751f; font-size: 15px; }
@keyframes merit { 0% { opacity: 1; transform: translate(-50%, 4px) scale(.85); } 60% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -34px) scale(1.08); } }
.more { position: absolute; right: -4px; bottom: -6px; display: grid; place-items: center; width: 24px; height: 20px; padding: 0; border: 1px solid var(--border-strong); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 13px; line-height: 1; box-shadow: 0 1.5px 0 var(--edge-3d); pointer-events: auto; opacity: .8; } .more::after { content: ''; position: absolute; inset: -8px; } .ornament.right .more { right: auto; left: -4px; } @media (hover: hover) { .more { opacity: 0; transition: opacity .2s; } .ornament:hover .more, .more:focus-visible, .more[aria-expanded='true'] { opacity: 1; } }
.menu { position: absolute; left: 92px; bottom: 0; display: grid; gap: 3px; width: 132px; padding: 7px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-float); pointer-events: auto; animation: menu-in .24s var(--ease-spring); } .menu.down { top: 0; bottom: auto; } .ornament.right .menu { left: auto; right: 92px; } @keyframes menu-in { from { opacity: 0; transform: scale(.9); } }
.ornament .menu button { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px; border: 0; border-radius: 9px; background: none; color: var(--text-h); font-size: 13px; font-weight: 650; text-align: left; } .ornament .menu [aria-pressed='true'] { background: var(--accent-soft); color: var(--accent); } .ornament .menu .put { justify-content: center; border-top: 1px dashed var(--border-strong); border-radius: 0 0 9px 9px; color: var(--text); font-size: 12px; font-weight: 500; } @media (hover: hover) { .ornament .menu button:hover { background: var(--surface-2); } }
</style>
