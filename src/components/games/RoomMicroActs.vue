<script setup lang="ts">
/** 桌边小动作的舞台：同桌敲来的木纹、飞过来的纸飞机、散场前碰的一杯。只是看的，不接收点击；页面在后台时不演。 */
import { onBeforeUnmount, onMounted, ref, type Directive } from 'vue'
import { burstSparks, comicPop, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, playAt, vibrate } from '../../design-system/sound'
import { anchorOf } from '../../games/social/anchor'
import { flightPath, type Spot, type TableAct, type TableActs } from '../../games/social/tableActs'
import { ripple } from '../desk/knock'

const props = defineProps<{ acts: TableActs }>()
type Plane = Extract<TableAct, { kind: 'plane' }>
interface Flight extends ReturnType<typeof flightPath> { key: string; act: Plane }
interface Slip { key: string; name: string; text: string; x: number; y: number; below: boolean }
const flights = ref<Flight[]>([])
const slips = ref<Slip[]>([])
const toast = ref<{ key: string; names: [string, string] } | null>(null)
const announce = ref('')
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const pan = (x: number) => (x / innerWidth) * 2 - 1

/** 找不到头像（观战、手机上收起）时：从屏幕底边起飞，落到顶部中间，和道具一样 */
const middle = (id: string, fallback: Spot): Spot => { const r = anchorOf(id)?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : fallback }
const bottom = (): Spot => ({ x: innerWidth / 2, y: innerHeight - 12 }), top = (): Spot => ({ x: innerWidth / 2, y: Math.min(150, innerHeight * 0.22) })

// ---- 纸飞机 ----
function throwPlane(act: Plane) {
  announce.value = `${act.name}飞给${props.acts.nameOf(act.to) || '同桌'}一架纸飞机：${act.text}`
  if (reducedMotion()) return unfold(act)
  play('fold')
  flights.value = [...flights.value.slice(-5), { key: act.key, act, ...flightPath(middle(act.from, bottom()), middle(act.to, top()), { w: innerWidth, h: innerHeight }) }]
}
const vFly: Directive<HTMLElement, Flight> = {
  mounted(el, { value: { frames, duration, mirror, act, key } }) {
    const land = () => { flights.value = flights.value.filter((f) => f.key !== key) }
    el.animate(frames.map((f, i) => ({ transform: `translate(${f.x.toFixed(1)}px, ${f.y.toFixed(1)}px) rotate(${f.turn.toFixed(1)}deg) scale(${i ? 1 : 0.5}, ${(i ? 1 : 0.5) * mirror})` })), { duration, easing: 'cubic-bezier(.35,.12,.42,1)', fill: 'both' })
      .finished.then(() => { land(); if (!gone) unfold(act) }, land)
  },
}
/** 落地摊开成一张小纸条。靠边时往里收，头顶放不下就放到头像下面；同一个人头上只留最新一张 */
function unfold(act: Plane) {
  const r = anchorOf(act.to)?.getBoundingClientRect(), at = middle(act.to, top()), below = r ? r.top < 130 : false, half = Math.min(118, innerWidth / 2 - 10)
  play('card')
  slips.value = [...slips.value.filter((s) => !s.key.startsWith(`${act.to}|`)), { key: `${act.to}|${act.key}`, name: act.name, text: act.text, x: Math.min(innerWidth - half, Math.max(half, at.x)), y: r ? (below ? r.bottom + 7 : r.top - 7) : at.y, below }].slice(-6)
  later(3000, () => { slips.value = slips.value.filter((s) => s.key !== `${act.to}|${act.key}`) })
}

// ---- 碰杯 ----
const MEET_MS = 430
function clink(act: Extract<TableAct, { kind: 'clink' }>) {
  const calm = reducedMotion(), centre = { x: innerWidth / 2, y: innerHeight * 0.44 }
  announce.value = `${act.names[0]}和${act.names[1]}碰了个杯`
  if (!calm) toast.value = { key: act.key, names: act.names }
  later(calm ? 0 : MEET_MS, () => {
    play('clink', 2)
    vibrate([16, 40, 24])
    comicPop({ x: centre.x, y: centre.y - 34 }, '干杯！', TINTS.accent)
    burstSparks(centre, TINTS.brass, 10)
  })
  later(2000, () => { if (toast.value?.key === act.key) toast.value = null })
}

function show(act: TableAct) {
  if (document.hidden) return
  if (act.kind === 'plane') return throwPlane(act)
  if (act.kind === 'clink') return clink(act)
  const at = { x: act.x * innerWidth, y: act.y * innerHeight }
  playAt(pan(at.x), 'knock')
  ripple(at, act.name)
}
let gone = false
let off = () => {}
onMounted(() => { off = props.acts.onAct(show) })
onBeforeUnmount(() => { gone = true; off(); timers.forEach(clearTimeout) })
</script>

<template>
  <Teleport to="body">
    <div class="micro-acts">
      <svg v-for="f in flights" :key="f.key" v-fly="f" class="plane" viewBox="-20 -14 40 28" aria-hidden="true" stroke="#211b16" stroke-width="1.6" stroke-linejoin="round"><path d="M19 0-17-11l6 11Z" fill="#fffdf7" /><path d="M19 0-11 0l-6 11Z" fill="#f3ecde" /><path d="M19 0-11 0l3 7Z" fill="#d6cab4" /><path d="M-13-6.500 6-1" stroke="#d94a2b" stroke-width="1.200" fill="none" /></svg>
      <TransitionGroup name="slip"><p v-for="s in slips" :key="s.key" class="slip" :class="{ below: s.below }" :style="{ left: `${s.x}px`, top: `${s.y}px` }"><small>{{ s.name }}</small>{{ s.text }}</p></TransitionGroup>
      <Transition name="cups">
        <div v-if="toast" :key="toast.key" class="toast" aria-hidden="true">
          <span v-for="(name, i) in toast.names" :key="i" class="cup" :class="i ? 'right' : 'left'">
            <svg viewBox="0 0 54 60" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path :d="i ? 'M42 24h5a6 6 0 0 1 0 16h-7' : 'M12 24H7a6 6 0 0 0 0 16h7'" fill="none" /><path d="M10 14h34l-3 34q-1 7-8 7H21q-7 0-8-7Z" :fill="i ? '#2d7353' : '#d94a2b'" /><path d="M12 20h30" stroke="#f6d365" stroke-width="5" /><path d="M18 30v14" stroke="#fffdf7" stroke-width="2.600" opacity=".55" /><g fill="#fffdf7"><circle cx="17" cy="13" r="5" /><circle cx="26" cy="11" r="6" /><circle cx="36" cy="13" r="5" /></g></svg>
            <b>{{ name }}</b>
          </span>
          <i v-for="n in 9" :key="n" class="bubble" :style="{ '--x': `${(n - 5) * 17}px`, '--y': `${-52 - ((n * 37) % 46)}px` }" />
        </div>
      </Transition>
      <span class="sr" role="status">{{ announce }}</span>
    </div>
  </Teleport>
</template>

<style scoped>
/* 结算弹窗上面也要看得见杯子 */
.micro-acts { position: fixed; z-index: 949; inset: 0; overflow: hidden; pointer-events: none; contain: strict; }
.plane { position: absolute; left: -20px; top: -14px; width: 40px; height: 28px; max-width: none; overflow: visible; filter: drop-shadow(0 6px 5px rgba(38, 28, 16, .3)); will-change: transform; }
.slip { position: absolute; width: max-content; max-width: min(236px, calc(100vw - 20px)); padding: 7px 14px 9px; border: 1.8px solid var(--ink); border-radius: 3px 13px 4px 12px; background: linear-gradient(90deg, transparent 49.5%, rgba(33, 27, 22, .1) 50%, transparent 51%), var(--ivory); color: var(--ink); font-size: 14px; font-weight: 700; line-height: 1.45; text-align: center; box-shadow: 0 3px 0 rgba(33, 27, 22, .26); translate: -50% -100%; } .below { translate: -50% 0; }
.slip small { display: block; overflow: hidden; color: #a63218; font-size: 11px; font-weight: 700; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
/* 沿着中间的折痕摊开 */
.slip-enter-active { transition: transform .32s var(--ease-spring), opacity .12s; } .slip-enter-from { opacity: 0; transform: rotate(-9deg) scale(.12, .8); } .slip-leave-active { transition: transform .5s ease-in, opacity .5s; } .slip-leave-to { opacity: 0; transform: translateY(-12px); }
.toast { position: absolute; left: 50%; top: 44%; width: 0; height: 0; }
.cup { position: absolute; top: -36px; width: 64px; } .left { right: 0; } .right { left: 0; } .cup svg { width: 64px; height: 71px; filter: drop-shadow(0 6px 6px rgba(38, 28, 16, .3)); }
.left svg { transform-origin: 70% 90%; animation: from-left .43s cubic-bezier(.5, 0, .85, .6) both, knock-left .5s .43s var(--ease-spring) both; } .right svg { transform-origin: 30% 90%; animation: from-right .43s cubic-bezier(.5, 0, .85, .6) both, knock-right .5s .43s var(--ease-spring) both; }
@keyframes from-left { from { opacity: 0; transform: translateX(-46vw) rotate(-16deg); } } @keyframes from-right { from { opacity: 0; transform: translateX(46vw) rotate(16deg); } }
@keyframes knock-left { 35% { transform: translateX(-13px) rotate(15deg); } to { transform: translateX(-3px) rotate(8deg); } } @keyframes knock-right { 35% { transform: translateX(13px) rotate(-15deg); } to { transform: translateX(3px) rotate(-8deg); } }
.cup b { position: absolute; top: 78px; max-width: 7em; padding: 3px 10px; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 99px; background: var(--ivory); color: var(--ink); font-size: 12px; font-weight: 800; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; animation: name-in .3s .5s var(--ease-spring) both; } .left b { right: 4px; } .right b { left: 4px; } @keyframes name-in { from { opacity: 0; transform: translateY(8px); } }
/* 溅出来的啤酒花 */
.bubble { position: absolute; left: -4px; top: -34px; width: 9px; height: 9px; border: 1.3px solid var(--ink); border-radius: 50%; background: var(--ivory); opacity: 0; animation: bubble .9s .43s ease-out both; } .bubble:nth-of-type(3n) { width: 6px; height: 6px; } .bubble:nth-of-type(even) { background: var(--gold); }
@keyframes bubble { 0% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translate(var(--x), var(--y)) scale(.7); } }
.cups-leave-active { transition: opacity .35s; } .cups-leave-to { opacity: 0; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
