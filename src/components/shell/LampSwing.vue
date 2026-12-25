<script setup lang="ts">
/**
 * 拉完灯绳，吊灯从顶栏后面探出来荡几下，暖光圈跟着走，卡片的影子往反方向挪一点。
 *
 * 三样都是临时图层，只动 transform 和 opacity，动画整段交给浏览器放，这里没有逐帧循环；停稳就通知外面整个移除。
 * 影子是照着卡片位置另画的，垫在正文下面，不动卡片自己的阴影，也就不会引起重绘。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { feast } from '../../design-system/season'
import { kicked, REST, SWING_MS, swingAt, swingFrames, type Pose } from './pendulum'

/** kick 每加一就是又拉了一下 */
const props = defineProps<{ kick: number }>()
const emit = defineEmits<{ rest: [] }>()
const lamp = ref<HTMLElement | null>(null)
const pool = ref<HTMLElement | null>(null)
const shades = ref<HTMLElement | null>(null)
const leaving = ref(false)

interface Shade { left: string; top: string; width: string; height: string; borderRadius: string }
const cards = ref<Shade[]>([])
/** 只量一次看得见的卡片。扇形牌堆里两边的牌是斜的，外框对不上，只取正中那张 */
function measure() {
  const list: Shade[] = []
  for (const el of document.querySelectorAll<HTMLElement>('#main .card, #main .tcg.center')) {
    const r = el.getBoundingClientRect()
    if (r.width < 60 || r.height < 36 || r.bottom < 0 || r.top > innerHeight || el.parentElement?.closest('.card')) continue
    list.push({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: getComputedStyle(el).borderRadius })
    if (list.length === 12) break
  }
  cards.value = list
}

let from: Pose = REST, began = 0
let playing: Animation[] = []
let timers: Array<ReturnType<typeof setTimeout>> = []
function stop() { for (const a of playing) a.cancel(); playing = []; timers.forEach(clearTimeout); timers = [] }
function swing() {
  // 从眼下的角度和速度接着荡，连着拉也不会跳一下
  from = kicked(playing.length ? swingAt(from, performance.now() - began) : REST)
  began = performance.now()
  stop()
  leaving.value = false
  const angles = swingFrames(from), wide = innerWidth >= 1024
  const run = (el: HTMLElement | null, pose: (a: number) => string) => { if (el) playing.push(el.animate(angles.map((a) => ({ transform: pose(a) })), { duration: SWING_MS })) }
  run(lamp.value, (a) => `rotate(${a.toFixed(4)}rad)`)
  run(pool.value, (a) => `translateX(${(-a * (wide ? 230 : 150)).toFixed(1)}px)`)
  run(shades.value, (a) => `translateX(${(a * (wide ? 26 : 18)).toFixed(1)}px)`)
  timers = [setTimeout(() => { leaving.value = true }, SWING_MS - 260), setTimeout(() => emit('rest'), SWING_MS + 60)]
}
/** 一滚动，照着量的影子就对不上了 */
const scrolled = () => { cards.value = [] }
onMounted(() => { measure(); swing(); addEventListener('scroll', scrolled, { capture: true, passive: true }) })
watch(() => props.kick, () => { measure(); swing() })
onBeforeUnmount(() => { stop(); removeEventListener('scroll', scrolled, { capture: true }) })
</script>

<template>
  <div class="lamp-swing" :class="{ leaving }" aria-hidden="true">
    <div ref="shades" class="shades"><i v-for="(s, i) in cards" :key="i" :style="s" /></div>
    <div class="glow"><div ref="pool" class="pool" /></div>
    <div class="hook"><svg ref="lamp" class="lamp" viewBox="0 0 84 96"><path d="M42 0v44" stroke="#c4821a" stroke-width="3" /><path d="M36 44v-6h12v6" fill="#8c6239" stroke="#211b16" stroke-width="2.2" stroke-linejoin="round" /><template v-if="feast"><g stroke="#211b16" stroke-width="2.200" stroke-linejoin="round"><ellipse cx="42" cy="62" rx="27" ry="19" fill="#d94a2b" /><path d="M32 42h20v5H32ZM32 78h20v5H32Z" fill="#f0b942" /></g><path d="M42 44v36M32 45.500q-10 16 0 33M52 45.500q10 16 0 33" fill="none" stroke="#f6d365" stroke-width="1.800" /><path d="M36 84v10M42 84v13M48 84v10" stroke="#d94a2b" stroke-width="2.600" stroke-linecap="round" /><path d="M20 54q1-8 9-8 1-6 9-5 5-3 10 0 7-1 8 5 8 0 8 8-6-4-11-1-6-3-11 0-6-3-11 0-6-3-11 1Z" fill="#fffdf7" stroke="#7fa6c8" stroke-width="1.500" stroke-linejoin="round" /></template><template v-else><path d="M28 44h28l18 32H10Z" fill="#d94a2b" stroke="#211b16" stroke-width="2.4" stroke-linejoin="round" /><path d="m31 49-11 21" stroke="#fffdf7" stroke-width="3" stroke-linecap="round" opacity=".32" /><ellipse cx="42" cy="77" rx="17" ry="6" fill="#f6d365" stroke="#211b16" stroke-width="1.8" /></template></svg></div>
  </div>
</template>

<style scoped>
.lamp-swing { --drop: calc(var(--nav-h) + var(--safe-t)); }
.lamp-swing, .lamp-swing * { pointer-events: none; }
/* 影子排在正文前面，正文盖在它上面，只从卡片边上露出来一点 */
.shades { position: fixed; inset: 0; will-change: transform; animation: come .3s ease-out; transition: opacity .24s; } .shades i { position: absolute; background: rgba(32, 22, 12, .2); box-shadow: 0 5px 9px 1px rgba(32, 22, 12, .26); } [data-theme='dark'] .shades i { background: rgba(0, 0, 0, .5); box-shadow: 0 5px 10px 2px rgba(0, 0, 0, .6); }
.glow { position: fixed; z-index: 34; inset: var(--drop) 0 0; overflow: hidden; animation: come .3s ease-out; transition: opacity .24s; }
.pool { position: absolute; left: 50%; top: -60px; width: 520px; height: 400px; margin-left: -260px; background: radial-gradient(closest-side, rgba(246, 205, 96, .34), rgba(238, 180, 80, .13) 52%, transparent 76%); will-change: transform; } [data-theme='dark'] .pool { background: radial-gradient(closest-side, rgba(246, 211, 101, .2), rgba(230, 174, 71, .075) 52%, transparent 76%); }
/* 挂在顶栏后面，只露出灯罩下半截，大致落在顶栏和第一行内容之间的空隙里 */
.hook { position: fixed; z-index: 35; left: 50%; top: calc(var(--drop) - 34px); width: 54px; margin-left: -27px; animation: drop .42s var(--ease-spring); transition: transform .24s ease-in; }
.lamp { width: 100%; height: auto; overflow: visible; transform-origin: 50% 0; will-change: transform; }
.leaving .hook { transform: translateY(-40px); } .leaving .shades, .leaving .glow { opacity: 0; }
@keyframes come { from { opacity: 0; } } @keyframes drop { from { transform: translateY(-40px); } }
@media (min-width: 1024px) { .hook { top: calc(var(--drop) - 38px); width: 72px; margin-left: -36px; } .pool { top: -70px; width: 860px; height: 520px; margin-left: -430px; } .leaving .hook { transform: translateY(-50px); } @keyframes drop { from { transform: translateY(-50px); } } }
</style>
