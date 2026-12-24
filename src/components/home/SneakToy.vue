<script setup lang="ts">
/**
 * 方糖偷玩：左右瞄一眼没人，伸爪从桌沿底下摸出一件小东西，拨过去、勾回来，玩够了自己收好。
 * 你一动，它就「！」一惊，飞快塞回去装没事。和推杯子一样浮在说话那一块上，不占位置；整段只是看的，不接收点击。
 * 全程不到十秒，一定赶在推杯子之前收好；没人碰它时不出声。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { comicPop, TINTS } from '../../design-system/comicPop'
import { season } from '../../design-system/season'
import { play, vibrate } from '../../design-system/sound'

const props = defineProps<{ figure: HTMLElement }>()
/** caught：刚被撞见，text 是它的说辞；done：收拾好了，可以拿掉，quiet 为真是自己玩够的 */
const emit = defineEmits<{ caught: [text: string]; done: [quiet: boolean] }>()

const START = 34, SIZE = 25, DEEP = 48
const EXCUSES = ['呀！我什么都没拿，正乖乖值班呢！', '刚才那个……是桌子自己掉出来的。', '咳，方糖一直在认真看家。']
const toyKind = (['die', 'candy', 'nature'] as const)[Math.floor(Math.random() * 3)]!
const box = ref({ left: 0, width: 0 })
const arm = ref<SVGSVGElement | null>(null)
const toy = ref<HTMLElement | null>(null)
const spin = ref<SVGSVGElement | null>(null)

let phase: 'play' | 'caught' | 'gone' = 'play'
let x = 0, turn = 0
let playing: Animation[] = []
let timer: ReturnType<typeof setTimeout> | undefined
const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms) })
function move(el: Element | null, to: Keyframe[] | string, ms: number, options: KeyframeAnimationOptions = {}) {
  if (el) playing.push(el.animate(typeof to === 'string' ? [{ transform: to }] : to, { duration: ms, easing: 'ease-out', fill: 'forwards', ...options }))
}
/** 眼神叠加在眨眼上面；先撤掉上一次的再叠，不会越看越偏 */
let gaze = { x: 0, y: 0 }, eyes: Animation | undefined
function look(dx: number, dy: number) {
  const el = props.figure.querySelector('.eyes'), at = (g: typeof gaze) => ({ transform: `translate(${g.x}px,${g.y}px)` }), from = gaze
  gaze = { x: dx, y: dy }
  eyes?.cancel()
  eyes = el?.animate([at(from), at(gaze)], { duration: 170, easing: 'ease-out', fill: 'forwards', composite: 'add' })
}
const lean = (deg: number) => move(props.figure, `rotate(${deg}deg)`, 190)
const reach = (to: number, ms: number, dip = 0) => move(arm.value, `translate(${to}px,${dip}px)`, ms)
/** 滚到 to：走多远就转多少，不是平移过去的 */
function roll(to: number, ms: number, easing = 'cubic-bezier(.2,.7,.4,1)') {
  turn += ((to - x) / (Math.PI * SIZE)) * 360
  x = to
  move(toy.value, `translate(${x}px,0)`, ms, { easing })
  move(spin.value, `rotate(${turn}deg)`, ms, { easing })
}

/** 每一步之间都可能被撞见，phase 一变，剩下的就不演了 */
async function show() {
  const far = Math.max(18, box.value.width - START - SIZE)
  for (const [dx, tilt] of [[-3, -4], [3, 4], [-2, 0]] as const) {
    look(dx, -0.6)
    lean(tilt)
    await wait(430)
    if (phase !== 'play') return
  }
  // 探到桌沿底下摸一把，带着东西上来
  look(2.4, 2.6)
  lean(5)
  reach(-12, 260, 16)
  await wait(320)
  if (phase !== 'play') return
  move(toy.value, [{ transform: `translate(0,${DEEP}px)` }, { transform: 'translate(0,-10px)', offset: 0.7 }, { transform: 'translate(0,0)' }], 380)
  reach(-10, 300)
  lean(0)
  await wait(420)
  for (const trip of [0.6, 1, 0.42]) {
    if (phase !== 'play') return
    // 拨出去，眼睛跟着
    reach(2, 130)
    roll(trip * far, 780)
    look(3, 1.4)
    await wait(800)
    if (phase !== 'play') return
    reach(x + 9, 260)
    await wait(270)
    if (phase !== 'play') return
    // 勾住了往回拖
    roll(0, 520, 'ease-in-out')
    move(arm.value, 'translate(9px,0px)', 520, { easing: 'ease-in-out' })
    look(1.4, 1.6)
    await wait(560)
  }
  if (phase !== 'play') return
  tuck(340)
  look(0, 0)
  await wait(460)
  if (phase === 'play') finish(true)
}
/** 塞回桌沿底下 */
function tuck(ms: number) {
  move(toy.value, `translate(0,${DEEP}px)`, ms, { easing: 'cubic-bezier(.5,0,.9,.6)' })
  reach(-60, ms + 80)
  lean(0)
}
function finish(quiet: boolean) { phase = 'gone'; emit('done', quiet) }
async function startle() {
  if (phase !== 'play') return
  phase = 'caught'
  clearTimeout(timer)
  const r = props.figure.getBoundingClientRect()
  comicPop({ x: r.left + r.width * 0.8, y: r.top + 8 }, '！', TINTS.accent)
  play('pop')
  vibrate(8)
  emit('caught', EXCUSES[Math.floor(Math.random() * EXCUSES.length)]!)
  move(props.figure, [{ transform: 'none' }, { transform: 'translateY(-7px) scale(.96,1.06)', offset: 0.35 }, { transform: 'none' }], 300)
  tuck(150)
  look(0, -1.2)
  await wait(420)
  if (phase === 'caught') finish(false)
}
const onHide = () => { if (document.hidden) finish(false) }
const WAKING = ['pointermove', 'pointerdown', 'keydown'] as const
onMounted(() => {
  const bar = props.figure.parentElement!.getBoundingClientRect(), f = props.figure.getBoundingClientRect(), say = props.figure.nextElementSibling!.getBoundingClientRect()
  const left = f.left - bar.left + f.width / 2
  box.value = { left, width: Math.min(196, say.right - bar.left - left - 6) }
  for (const type of WAKING) addEventListener(type, startle, { capture: true, passive: true })
  document.addEventListener('visibilitychange', onHide)
  void show()
})
onBeforeUnmount(() => {
  phase = 'gone'
  clearTimeout(timer)
  eyes?.cancel()
  for (const a of playing) a.cancel()
  playing = []
  for (const type of WAKING) removeEventListener(type, startle, { capture: true })
  document.removeEventListener('visibilitychange', onHide)
})
</script>

<template>
  <div class="sneak-toy" :style="{ left: `${box.left}px`, width: `${box.width}px` }" aria-hidden="true">
    <span ref="toy" class="toy"><svg ref="spin" viewBox="0 0 30 30" stroke="#211b16" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      <g v-if="toyKind === 'die'"><rect x="4" y="4" width="22" height="22" rx="6" fill="#e2b574" /><path d="M8 8.500q6-2 11 0" fill="none" stroke="#fffdf7" stroke-width="1.800" opacity=".7" /><g fill="#211b16" stroke="none"><circle cx="10" cy="20" r="2" /><circle cx="20" cy="10.500" r="2" /></g><circle cx="15" cy="15" r="2.600" fill="#d94a2b" stroke="none" /></g>
      <g v-else-if="toyKind === 'candy'"><path d="M9 11 2 7l1.500 8L2 23l7-4ZM21 11l7-4-1.500 8L28 23l-7-4Z" fill="#f6d365" /><circle cx="15" cy="15" r="8" fill="#e66487" /><path d="M10 11q5 3 4 11M15 7.500q5 4 4.500 13" fill="none" stroke="#fffdf7" stroke-width="2" /></g>
      <g v-else-if="season === 'autumn'"><path d="M15 27v-9" stroke="#8c6239" /><path d="m15 3 3 6 5-2-1 6 5 1-5 4 1 4-8-1-8 1 1-4-5-4 5-1-1-6 5 2Z" fill="#d9532b" /><path d="M15 8v11M15 15l5-3M15 15l-5-3" stroke-width="1.200" fill="none" /></g>
      <g v-else-if="season === 'winter'"><path d="M14 15q-4-8-11-7 1 3-.500 5 3 1 3 4 4 0 8.500-2ZM16 15q4-8 11-7-1 3 .500 5-3 1-3 4-4 0-8.500-2Z" fill="#2d7353" stroke-width="1.700" /><g fill="#d94a2b" stroke-width="1.600"><circle cx="11.500" cy="20" r="3.600" /><circle cx="18.500" cy="20" r="3.600" /><circle cx="15" cy="15" r="3.600" /></g></g>
      <g v-else-if="season === 'summer'" stroke-width="1.600"><g fill="#f6d365"><ellipse v-for="a in 8" :key="a" cx="15" cy="6.500" rx="3" ry="4.600" :transform="`rotate(${a * 45} 15 15)`" /></g><circle cx="15" cy="15" r="5" fill="#8c6239" /></g>
      <g v-else stroke-width="1.700"><g fill="#ffb8ce"><path v-for="a in 5" :key="a" d="M15 14c-5-3-4.500-10-1.500-11l1.500 2 1.500-2c3 1 3.500 8-1.500 11Z" :transform="`rotate(${a * 72} 15 15)`" /></g><circle cx="15" cy="15" r="2.200" fill="#f6d365" stroke="none" /></g>
    </svg></span>
    <div class="paw"><svg ref="arm" class="arm" viewBox="0 0 264 16"><path d="M-10 8h264" stroke="#211b16" stroke-width="14" stroke-linecap="round" /><path d="M-10 8h264" stroke="#fff3e0" stroke-width="9.500" stroke-linecap="round" /><path d="M252 5v2M255.500 6v2" stroke="#211b16" stroke-width="1.300" stroke-linecap="round" /></svg></div>
  </div>
</template>

<style scoped>
/* 条的下沿就是桌沿：东西从那儿冒出来，也缩回那儿去，外面裁掉 */
.sneak-toy { position: absolute; z-index: 0; top: 0; bottom: 0; overflow: hidden; pointer-events: none; animation: come .26s ease-out; }
.toy { position: absolute; left: 34px; bottom: 9px; width: 25px; height: 25px; transform: translateY(48px); filter: drop-shadow(0 2px 1.500px rgba(38, 28, 16, .28)); } .toy svg { width: 100%; height: 100%; overflow: visible; }
.paw { position: absolute; left: 0; right: 0; bottom: 14px; height: 14px; }
/* 胳膊要够长：拨到最远时另一头还藏在身子后面 */
.arm { position: absolute; left: -194px; top: 0; width: 231px; max-width: none; height: 14px; transform: translateX(-60px); }
@keyframes come { from { opacity: 0; } }
</style>
