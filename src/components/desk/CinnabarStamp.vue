<script setup lang="ts">
/**
 * 蓄力盖章：按住纸面，印章抬起来微微发抖，按得越久印泥越饱；松手落下去，「咚」的一声，纸面压出一道凹痕。
 * 每一枚的飞白和歪斜都不一样。键盘按住回车或空格也行；系统减弱动效时点一下直接盖好。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { trackAct } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { freshSeed } from '../../games/core/rng'
import { carveSeal, CHARGE_MS, ganzhi, inkOf, keepStamp, pressSeal, sealText, tiltOf, type Scene, type Stamped } from '../../utils/cinnabar'
import { tally } from '../../utils/deskTally'

/** on 写盖在什么上面；refId 给了的话，同一样东西只留最新一枚。done 是之前已经盖好的 */
const props = withDefaults(defineProps<{ text: string; scene: Scene; on?: string; refId?: string; white?: boolean; height?: number; size?: number; hint?: string; done?: Stamped | null }>(), { on: '', refId: '', white: false, height: 150, size: 92, hint: '按住纸面蓄力，松手落印' })
const emit = defineEmits<{ stamped: [stamp: Stamped] }>()
const calm = reducedMotion()
const pad = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
const stamp = ref<Stamped | null>(props.done ?? null)
const spot = ref({ x: 0, y: 0 })
const phase = ref<'idle' | 'charge' | 'fall'>('idle')
const load = ref(0)
const dent = ref(0)
const label = computed(() => (stamp.value ? `已经盖上「${stamp.value.text}」印` : `盖一枚「${sealText(props.text)}」印：按住蓄力，松手落印`))

function fit() {
  const el = canvas.value, r = pad.value
  if (!el || !r) return null
  const w = r.clientWidth, h = r.clientHeight, k = Math.min(2, devicePixelRatio || 1)
  if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k) }
  const g = el.getContext('2d')
  g?.setTransform(k, 0, 0, k, 0, 0)
  return g ? { g, w, h } : null
}
/** 印要整个落在纸上 */
function inside(x: number, y: number) { const w = pad.value?.clientWidth || 280, h = pad.value?.clientHeight || props.height, half = props.size / 2 + 3; return { x: Math.min(w - half, Math.max(half, x)), y: Math.min(Math.max(half, h - half), Math.max(Math.min(half, h / 2), y)) } }
function paint() {
  const p = fit()
  if (!p) return
  p.g.clearRect(0, 0, p.w, p.h)
  if (!stamp.value) return
  pressSeal(p.g, stamp.value, spot.value.x, spot.value.y, props.size)
  // 干支落款，写在印旁边空着的一侧
  const left = spot.value.x > p.w / 2, x = spot.value.x + (left ? -1 : 1) * (props.size / 2 + 13)
  p.g.fillStyle = '#c8341c'
  p.g.globalAlpha = 0.86
  p.g.font = '600 11px "Songti SC", "STSong", serif'
  p.g.textAlign = left ? 'right' : 'left'
  p.g.fillText(stamp.value.day, x, spot.value.y + props.size / 2 - 8)
  p.g.globalAlpha = 1
}

let began = 0, frame = 0
let timer: ReturnType<typeof setTimeout> | undefined
function begin(x: number, y: number) {
  if (stamp.value || phase.value !== 'idle') return
  spot.value = inside(x, y)
  phase.value = 'charge'
  began = performance.now()
  if (calm) { began -= CHARGE_MS; return } // 不演蓄力，松手就是饱满的一枚
  const grow = () => { load.value = Math.min(1, (performance.now() - began) / CHARGE_MS); frame = load.value < 1 ? requestAnimationFrame(grow) : 0 }
  grow()
  vibrate(5)
}
function release() {
  if (phase.value !== 'charge') return
  cancelAnimationFrame(frame)
  const ink = inkOf(performance.now() - began)
  phase.value = 'fall'
  if (calm) return land(ink)
  timer = setTimeout(() => land(ink), 90)
}
function cancel() { if (phase.value !== 'charge') return; cancelAnimationFrame(frame); phase.value = 'idle'; load.value = 0 }
function land(ink: number) {
  const at = Date.now(), seed = freshSeed()
  stamp.value = { id: `${at.toString(36)}${seed.toString(36)}`, text: sealText(props.text), seed, ink, white: props.white, scene: props.scene, ref: props.refId, day: ganzhi(new Date(at)), at, on: props.on }
  paint()
  play('seal', ink)
  vibrate(18)
  dent.value++
  if (!keepStamp(stamp.value)) toast.error('这台设备不让存东西，这枚印离开这一页就没了')
  tally('stamps')
  trackAct('stamp')
  emit('stamped', stamp.value)
  timer = setTimeout(() => { phase.value = 'idle'; load.value = 0 }, 170)
}
/** 换一张新纸 */
function clear() { stamp.value = null; paint(); play('fold') }

function down(e: PointerEvent) {
  if (e.button > 0 || stamp.value) return
  const r = pad.value!.getBoundingClientRect()
  pad.value!.setPointerCapture(e.pointerId)
  from = { x: e.clientX, y: e.clientY }
  begin(e.clientX - r.left, e.clientY - r.top)
}
/** 按着挪开一段就是反悔了，不盖 */
let from = { x: 0, y: 0 }
function move(e: PointerEvent) { if (phase.value === 'charge' && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 40) cancel() }
/** 语音控制、部分读屏只会发一个没有坐标的点击：直接盖好 */
function assist(e: MouseEvent) { if (e.detail || stamp.value || phase.value !== 'idle') return; spot.value = inside((pad.value?.clientWidth ?? 280) / 2, props.height / 2); land(0.9) }
function key(e: KeyboardEvent, press: boolean) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  if (stamp.value) return
  e.preventDefault()
  if (!press) return release()
  if (!e.repeat) begin((pad.value?.clientWidth ?? 280) * 0.5, props.height / 2)
}
let sizer: ResizeObserver | undefined
onMounted(() => {
  if (stamp.value) spot.value = inside((pad.value?.clientWidth ?? 280) * 0.72, props.height / 2)
  paint()
  if ('ResizeObserver' in window) { sizer = new ResizeObserver(() => { spot.value = inside(spot.value.x, spot.value.y); paint() }); sizer.observe(pad.value!) }
})
watch(() => props.done, (next) => { if (next?.id === stamp.value?.id) return; stamp.value = next ?? null; spot.value = inside((pad.value?.clientWidth ?? 280) * 0.72, props.height / 2); paint() })
onBeforeUnmount(() => { cancelAnimationFrame(frame); clearTimeout(timer); sizer?.disconnect() })
/** 印面上的字，抬着的时候看得见 */
const face = ref<HTMLCanvasElement | null>(null)
watch(face, (el) => { const g = el?.getContext('2d'), art = carveSeal({ text: props.text, seed: 7, ink: 1, white: props.white }, 80); if (g && art) g.drawImage(art, 0, 0) })
defineExpose({ clear, focus: () => pad.value?.focus({ preventScroll: true }) })
</script>

<template>
  <div ref="pad" class="pad" :class="[phase, { done: stamp }]" :style="{ height: `${height}px` }" role="button" :tabindex="stamp ? -1 : 0" :aria-label="label" data-silent @pointerdown="down" @pointermove="move" @pointerup="release" @pointercancel="cancel" @keydown="key($event, true)" @keyup="key($event, false)" @blur="cancel" @click="assist" @contextmenu.prevent>
    <div class="paper" aria-hidden="true"><slot /></div>
    <span v-if="dent" :key="dent" class="dent" :style="{ left: `${spot.x}px`, top: `${spot.y}px`, width: `${size}px`, height: `${size}px`, '--tilt': `${stamp ? tiltOf(stamp.seed) : 0}deg` }" aria-hidden="true" />
    <canvas ref="canvas" class="ink" aria-hidden="true" />
    <p v-if="!stamp && phase === 'idle'" class="hint">{{ hint }}</p>
    <div v-if="phase !== 'idle'" class="hand" :style="{ left: `${spot.x}px`, top: `${spot.y}px`, '--load': load }" aria-hidden="true">
      <svg class="gauge" viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" pathLength="100" /><circle class="full" cx="60" cy="60" r="54" pathLength="100" :stroke-dasharray="`${load * 100} 100`" /></svg>
      <span class="timber"><canvas ref="face" width="80" height="80" /><i /></span>
    </div>
  </div>
</template>

<style scoped>
/* 竖着滑还是滚动弹窗：浏览器接手时会发 pointercancel，蓄到一半的就不算 */
.pad { position: relative; overflow: hidden; border: 1.5px dashed var(--border-strong); border-radius: 14px; background: radial-gradient(circle at 50% 42%, var(--surface), var(--surface-2)); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; transition: border-color .2s; }
.pad.done { border-style: solid; cursor: default; touch-action: auto; } .pad.charge { border-color: var(--accent); }
.paper { position: absolute; inset: 0; pointer-events: none; } .ink { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.hint { position: absolute; inset: auto 12px 12px; color: var(--text); font-size: 12.5px; font-weight: 600; text-align: center; pointer-events: none; }
/* 砸下去那一下纸面的凹痕，一闪而过 */
.dent { position: absolute; translate: -50% -50%; border-radius: 12px; pointer-events: none; animation: dent .7s ease-out both; }
@keyframes dent { 0% { opacity: 1; box-shadow: inset 0 3px 9px rgba(38, 28, 16, .5), 0 0 0 7px rgba(38, 28, 16, .08); transform: rotate(var(--tilt)) scale(1.06); } 100% { opacity: 0; box-shadow: inset 0 1px 2px rgba(38, 28, 16, .1), 0 0 0 0 transparent; transform: rotate(var(--tilt)); } }
.hand { position: absolute; width: 0; height: 0; pointer-events: none; }
.gauge { position: absolute; left: -62px; top: -62px; width: 124px; height: 124px; max-width: none; transform: rotate(-90deg) scale(calc(1.12 - var(--load) * .14)); } .gauge circle { fill: none; stroke: var(--accent-soft); stroke-width: 5; } .gauge .full { stroke: var(--accent); stroke-linecap: round; opacity: calc(.45 + var(--load) * .55); }
.timber { position: absolute; left: -30px; top: -34px; width: 60px; height: 66px; transform: translateY(calc(-14px - var(--load) * 20px)); filter: drop-shadow(0 calc(10px + var(--load) * 16px) 8px rgba(38, 28, 16, .3)); }
/* 从侧面看的木印：上半截是钮，底下红红的印面 */
.timber canvas { position: absolute; left: 0; bottom: 0; width: 60px; height: 60px; transform: perspective(160px) rotateX(58deg); transform-origin: 50% 100%; opacity: .9; }
.timber i { position: absolute; left: 7px; bottom: 15px; width: 46px; height: 46px; border: 2px solid #211b16; border-radius: 9px 9px 5px 5px; background: linear-gradient(90deg, #8c6239, #d9a566 38%, #c98f4c 62%, #7d532a); box-shadow: inset 0 -7px 0 #a63218; }
.pad.charge .timber { animation: shiver .09s linear infinite alternate; } @keyframes shiver { from { margin-left: calc(var(--load) * -1.2px); } to { margin-left: calc(var(--load) * 1.2px); } }
.pad.fall .timber { transform: none; transition: transform .09s cubic-bezier(.6, 0, 1, .7); filter: none; } .pad.fall .gauge { opacity: 0; } .pad.fall.done .timber { opacity: 0; transform: translateY(-46px); transition: transform .17s ease-out, opacity .15s; }
</style>
