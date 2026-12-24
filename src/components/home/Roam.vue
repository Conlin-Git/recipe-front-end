<script setup lang="ts">
/**
 * 方糖串门：趁没人，从看板上跳到输入框顶边的当季小景里玩一会儿。夏天套着泳圈下海，冬天和水豚一起泡温泉，春天坐在樱花枝下看小鸟，秋天跟在刺猬后面扑叶子。
 * 你一动，它「！」一惊跳回原位。和偷玩、推杯子轮着来，协议也一样：整段只是看的，不接收点击，没人碰它时不出声，不到十秒就回来。
 */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { comicPop, TINTS } from '../../design-system/comicPop'
import type { Season } from '../../design-system/season'
import { play, vibrate } from '../../design-system/sound'
import MascotFigure from '../mascot/MascotFigure.vue'

/** spot：小景里它落脚的那一件，量它的位置 */
const props = defineProps<{ figure: HTMLElement; spot: HTMLElement; season: Season }>()
const emit = defineEmits<{ caught: [text: string]; done: [quiet: boolean] }>()

/** 落点按小景自己的画布算：画布多宽，中心在哪儿，方糖画多大 */
const PLACE: Record<Season, { wide: number; x: number; y: number; size: number }> = {
  summer: { wide: 96, x: 76, y: 26, size: 24 }, winter: { wide: 84, x: 65, y: 22, size: 21 },
  spring: { wide: 104, x: 40, y: 27, size: 23 }, autumn: { wide: 84, x: 6, y: 25, size: 22 },
}
const STAY = 7600, HOP = 620
const EXCUSES = ['咳，我一直都在这儿呀。', '没有没有，我只是去看看水温。', '回来啦回来啦，刚才谁叫我？']
const place = PLACE[props.season]
const at = ref<{ left: number; top: number; size: number } | null>(null)
const el = ref<HTMLElement | null>(null)
let phase: 'go' | 'stay' | 'back' | 'gone' = 'go'
let timer: ReturnType<typeof setTimeout> | undefined, flight: Animation | undefined, hiding: Animation | undefined
const settled = ref(false)

/** 从看板上的方糖到落脚点差多少：跳过去和跳回来用同一段弧线 */
function arc() {
  const from = props.figure.getBoundingClientRect(), to = at.value!, k = (from.width * 0.95) / to.size
  const dx = from.left + from.width / 2 - (to.left + to.size / 2), dy = from.top + from.height / 2 - (to.top + to.size / 2)
  return [{ transform: `translate(${dx}px, ${dy}px) scale(${k})` }, { transform: `translate(${dx * 0.45}px, ${Math.min(dy, 0) * 0.6 - 26}px) scale(${(k + 1) / 2}) rotate(-14deg)`, offset: 0.5 }, { transform: 'none' }]
}
function leap(out: boolean, ms: number) {
  const frames = arc()
  flight = el.value?.animate(out ? frames : frames.reverse().map((f) => ({ ...f, offset: undefined })), { duration: ms, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'both' })
}
function home(ms: number, quiet: boolean) {
  phase = 'back'
  settled.value = false
  leap(false, ms)
  clearTimeout(timer)
  timer = setTimeout(() => { phase = 'gone'; emit('done', quiet) }, ms)
}
function startle() {
  if (phase !== 'go' && phase !== 'stay') return
  const r = el.value?.getBoundingClientRect()
  if (r) comicPop({ x: r.left + r.width / 2, y: r.top }, '！', TINTS.accent)
  play('pop')
  vibrate(8)
  emit('caught', EXCUSES[Math.floor(Math.random() * EXCUSES.length)]!)
  home(280, false)
}
const quit = () => { if (phase !== 'gone') { phase = 'gone'; emit('done', false) } }
const onHide = () => { if (document.hidden) quit() }
const WAKING = ['pointermove', 'pointerdown', 'keydown'] as const
onMounted(async () => {
  const r = props.spot.getBoundingClientRect(), k = r.width / place.wide, size = place.size * Math.max(0.9, k)
  at.value = { left: r.left + place.x * k - size / 2, top: r.top + place.y * k - size / 2, size }
  for (const type of WAKING) addEventListener(type, startle, { capture: true, passive: true })
  addEventListener('resize', quit)
  // 小景跟着页面滚走了，悬在原地就穿帮
  addEventListener('scroll', quit, { capture: true, passive: true })
  document.addEventListener('visibilitychange', onHide)
  await nextTick()
  if (phase !== 'go') return
  // 看板上的那只先藏起来；这段动画一撤，它自己就回来了
  hiding = props.figure.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' })
  leap(true, HOP)
  timer = setTimeout(() => { phase = 'stay'; settled.value = true; timer = setTimeout(() => home(HOP, true), STAY) }, HOP)
})
onBeforeUnmount(() => {
  phase = 'gone'
  clearTimeout(timer)
  flight?.cancel()
  hiding?.cancel()
  for (const type of WAKING) removeEventListener(type, startle, { capture: true })
  removeEventListener('resize', quit)
  removeEventListener('scroll', quit, { capture: true })
  document.removeEventListener('visibilitychange', onHide)
})
</script>

<template>
  <Teleport to="body">
    <div v-if="at" ref="el" class="roamer" :class="[season, { settled }]" :style="{ left: `${at.left}px`, top: `${at.top}px`, width: `${at.size}px`, height: `${at.size}px` }" aria-hidden="true">
      <span class="body"><MascotFigure :size="at.size" :mood="season === 'winter' ? 'sleepy' : 'happy'" still /></span>
      <svg v-if="settled" viewBox="0 0 32 32" stroke="#211b16" stroke-width="1.700" stroke-linejoin="round" stroke-linecap="round">
        <g v-if="season === 'summer'" class="body"><path d="M1 24q0-5 15-5t15 5-15 6-15-6Z" fill="#fffdf7" /><path d="M3 21.500l5 7M12 19.200v3M20 19.200v3M29 21.500l-5 7M14 25v5M18 25v5" stroke="#d94a2b" stroke-width="3" /><path d="M8 11.500h7v3q-3.500 3-7 0ZM17 11.500h7v3q-3.500 3-7 0ZM15 12.500h2" fill="#211b16" /></g>
        <template v-else-if="season === 'winter'"><path d="M8 5h16l-1 5H9Z" fill="#fffdf7" /><path d="M9 7.500h14" stroke="#d94a2b" stroke-width="1.500" /><path d="M1 24q15 5 30 0v9H1Z" fill="#a9dfe5" stroke="none" /><path d="M2 25q4-1.500 8 0t8 0 8 0" fill="none" stroke="#fffdf7" stroke-width="1.500" /></template>
        <g v-else-if="season === 'spring'" fill="#ffb8ce" stroke="#b9415f" stroke-width="1"><path class="fall" d="M4 2q4 0 4 4-4 0-4-4Z" /><path class="fall late" d="M25-2q4 0 4 4-4 0-4-4Z" /></g>
        <path v-else class="fall" d="M27 3q6 0 6 7-6 0-6-7Z" fill="#d9532b" stroke-width="1.200" />
      </svg>
    </div>
  </Teleport>
</template>

<style scoped>
/* 比小景高一层，比弹窗、顶栏都低 */
.roamer { position: fixed; z-index: 6; pointer-events: none; }
.roamer > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.body { display: block; } .roamer > .body { line-height: 0; }
/* 待着的这几秒各有各的小动作，走了就停 */
.settled.summer .body { animation: roam-bob 1.9s ease-in-out infinite; } .settled.winter > .body { animation: roam-bob 2.8s ease-in-out infinite; }
.settled.spring > .body { transform-origin: 50% 90%; animation: roam-tilt 2.4s ease-in-out infinite; }
.settled.autumn { animation: roam-chase 3.8s ease-in-out infinite; }
.fall { animation: roam-fall 2.4s ease-in infinite; } .late { animation-delay: -1.2s; }
@keyframes roam-bob { 50% { transform: translateY(2px) rotate(2deg); } }
@keyframes roam-tilt { 50% { transform: rotate(9deg); } }
@keyframes roam-chase { 0%, 100% { transform: none; } 12% { transform: translate(8px, -7px); } 24% { transform: translate(16px, 0); } 36% { transform: translate(24px, -8px) rotate(8deg); } 48%, 58% { transform: translate(32px, 0); } 78% { transform: translate(14px, -5px); } }
@keyframes roam-fall { 0% { opacity: 0; transform: translateY(-4px); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(-5px, 22px) rotate(140deg); } }
</style>
