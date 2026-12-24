<script setup lang="ts">
/** 对面的手：同桌的人在公共区域上移动时，在我的牌桌上投一只淡淡的影子。不接点击；都停稳了就没有循环在跑。 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import type { RoomConnection } from '../core/connection'
import { CHANNEL, HandSender, parseSpot, placeOf } from './hands'

const props = defineProps<{ conn: RoomConnection; kind: string; root: HTMLElement; /** 现在能不能把我的手发出去 */ sending: boolean; muted?: ReadonlySet<string> }>()
const MOST = 7
/** 对方断线时等不到收手，这么久没消息就自己收 */
const LOST = 2500
interface Hand { id: string; name: string; turn: number }
interface Body { el: HTMLElement | null; x: number; y: number; vx: number; vy: number; tx: number; ty: number; gone: ReturnType<typeof setTimeout> | undefined }
const hands = ref<Hand[]>([])
const bodies = new Map<string, Body>()

// ---- 发 ----
const sender = new HandSender(props.kind, props.root, (spot) => props.conn.relay(CHANNEL, spot))
watch(() => props.sending, (on) => { if (on) sender.start(); else sender.stop() }, { immediate: true })

// ---- 收 ----
/** 坐在对面的手从上面伸过来，人多时左右分开 */
function turnOf(id: string) {
  const seats = props.conn.room.info?.seats ?? [], n = seats.length, me = seats.find((s) => s.id === props.conn.room.you)?.seat ?? -1
  const others = Array.from({ length: n }, (_, i) => seats[(me + 1 + i + n) % n]!).filter((s) => s.id !== props.conn.room.you), i = others.findIndex((s) => s.id === id)
  return others.length < 2 ? 8 : -52 + (104 * i) / (others.length - 1)
}
function drop(id: string) {
  const b = bodies.get(id)
  if (!b) return
  clearTimeout(b.gone)
  bodies.delete(id)
  hands.value = hands.value.filter((h) => h.id !== id)
}
const off = props.conn.onRelay(CHANNEL, (data, from, name) => {
  const { info, you } = props.conn.room
  // 只认坐着的真人；观战的不发，发了也不看
  if (from === you || props.muted?.has(from) || !info?.seats.some((s) => s.id === from && s.kind === 'human')) return
  const spot = parseSpot(props.kind, data)
  if (spot === undefined || document.hidden) return
  const at = spot && placeOf(props.root, spot)
  if (!at) return drop(from)
  const frame = props.root.getBoundingClientRect(), tx = at.x - frame.left, ty = at.y - frame.top
  let b = bodies.get(from)
  if (!b) {
    if (bodies.size >= MOST) return
    b = { el: null, x: tx, y: ty - 26, vx: 0, vy: 0, tx, ty, gone: undefined }
    bodies.set(from, b)
    hands.value = [...hands.value, { id: from, name, turn: turnOf(from) }]
  }
  Object.assign(b, { tx, ty })
  clearTimeout(b.gone)
  b.gone = setTimeout(() => drop(from), LOST)
  if (reducedMotion()) { Object.assign(b, { x: tx, y: ty, vx: 0, vy: 0 }); paint(b) } else wake()
})
watch(() => props.muted?.size, () => { for (const id of [...bodies.keys()]) if (props.muted?.has(id)) drop(id) })

function paint(b: Body) { if (b.el) b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px)` }
function hold(id: string, el: unknown) { const b = bodies.get(id); if (b && el instanceof HTMLElement && b.el !== el) { b.el = el; paint(b) } }
let frame = 0, last = 0
function wake() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick) } }
/** 一秒只来几条位置，中间靠弹簧补 */
function tick(now: number) {
  const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000))
  last = now
  let busy = false
  for (const b of bodies.values()) {
    b.vx += ((b.tx - b.x) * 95 - b.vx * 17) * dt
    b.vy += ((b.ty - b.y) * 95 - b.vy * 17) * dt
    b.x += b.vx * dt
    b.y += b.vy * dt
    if (Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) < 0.4 && Math.abs(b.vx) + Math.abs(b.vy) < 4) Object.assign(b, { x: b.tx, y: b.ty, vx: 0, vy: 0 }); else busy = true
    paint(b)
  }
  frame = busy ? requestAnimationFrame(tick) : 0
}
onBeforeUnmount(() => { off(); sender.stop(); cancelAnimationFrame(frame); for (const id of [...bodies.keys()]) drop(id) })
</script>

<template>
  <div class="hands" aria-hidden="true">
    <TransitionGroup name="reach">
      <span v-for="h in hands" :key="h.id" :ref="(el) => hold(h.id, el)" class="reach">
        <span class="arm" :style="{ '--turn': `${h.turn}deg` }">
          <svg viewBox="0 0 48 136" width="48" height="136"><path d="M17 0h22l-1.500 62q5.500 6 6 16v16q0 7-4.500 7-1.500 3-4.200 1.600-1.800 3.400-4.800 1.400l-1.400 27q-.4 5-4 5t-4-5l-1.600-27q-6.500 3-10.500-1-3.500-3.500 1-6.500 3-2.500 3-8.500V78q.5-10 6.100-16Z" /></svg>
          <b v-if="conn.room.info && conn.room.info.seats.length > 2">{{ h.name.slice(0, 5) }}</b>
        </span>
      </span>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* 压在棋盘上、压在提示条下面 */
.hands { position: absolute; z-index: 15; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
.reach { position: absolute; left: 0; top: 0; width: 0; height: 0; transition: opacity .22s; }
.reach-enter-from, .reach-leave-to { opacity: 0; }
/* 指尖正好落在原点上，手臂往外淡出去 */
.arm { position: absolute; left: -24px; top: -136px; width: 48px; height: 136px; transform: rotate(var(--turn)); transform-origin: 24px 136px; }
.arm svg { display: block; opacity: .2; -webkit-mask: linear-gradient(transparent, #000 62%); mask: linear-gradient(transparent, #000 62%); } .arm path { fill: #211b16; }
[data-theme='dark'] .arm svg { opacity: .42; }
@media (max-width: 767px) { .arm svg { transform: scale(.8); transform-origin: 24px 136px; } }
.arm b { position: absolute; left: 24px; top: 44px; padding: 1px 6px; border-radius: 99px; background: rgba(33, 27, 22, .5); color: #fffdf7; font-size: 10.5px; font-weight: 600; line-height: 1.5; white-space: nowrap; transform: translate(-50%, -50%) rotate(calc(var(--turn) * -1)); }
</style>
