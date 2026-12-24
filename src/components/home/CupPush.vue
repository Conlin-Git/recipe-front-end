<script lang="ts">
/** 救下和摔掉的杯子，只记在这台设备上 */
const KEY = 'fz_cups'
export function countCup(saved: boolean): number {
  let cups = { saved: 0, lost: 0 }
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); cups = { saved: Number(v?.saved) || 0, lost: Number(v?.lost) || 0 } } catch { /* 存的值坏了就从头数 */ }
  const n = ++cups[saved ? 'saved' : 'lost']
  try { localStorage.setItem(KEY, JSON.stringify(cups)) } catch { /* 记不住就只在这次报数 */ }
  return n
}
</script>

<script setup lang="ts">
/**
 * 方糖推杯子：伸爪子把杯子一点点往搁板边上推，每推一下回头看看你。点住杯子就救下，不然「哐当」。
 * 整个浮在桌灵条里说话的那一块上，不占位置，不会把首页撑高；只有杯子能点。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { burstSparks, comicPop, pointOf, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'

const props = defineProps<{ figure: HTMLElement }>()
/** 演完了，text 是方糖接下来说的话；切到后台时什么也不说 */
const emit = defineEmits<{ done: [text: string] }>()

const PUSHES = 4, CUP = 30, START = 34
const box = ref({ left: 0, width: 0 })
const cup = ref<HTMLElement | null>(null)
const arm = ref<HTMLElement | null>(null)

let phase: 'push' | 'fall' | 'saved' | 'gone' = 'push'
let x = 0
let playing: Animation[] = []
let timer: ReturnType<typeof setTimeout> | undefined
const wait = (ms: number) => new Promise<void>((r) => { timer = setTimeout(r, ms) })
function move(el: Element | null, to: Keyframe[] | string, ms: number, options: KeyframeAnimationOptions = {}) {
  if (el) playing.push(el.animate(typeof to === 'string' ? [{ transform: to }] : to, { duration: ms, easing: 'ease-out', fill: 'forwards', ...options }))
}
/** 眼神叠加在眨眼上面，不会冲掉它 */
const look = (dx: number, dy: number) => move(props.figure.querySelector('.eyes'), `translate(${dx}px,${dy}px)`, 170, { composite: 'add' })
const lean = (deg: number) => move(props.figure, `translateX(${x * 0.05}px) rotate(${deg}deg)`, 190)

/** 四下推到边上，掉下去。中途被救下或打断时 phase 会变，剩下的步子就不走了 */
async function show() {
  const step = (box.value.width - START - CUP / 2) / PUSHES
  move(arm.value, 'translateX(-6px)', 260)
  await wait(420)
  for (let i = 1; i <= PUSHES; i++) {
    if (phase !== 'push') return
    look(3, 1.2)
    lean(0)
    await wait(480)
    if (phase !== 'push') return
    x = i * step
    move(arm.value, `translateX(${x}px)`, 200)
    move(cup.value, `translateX(${x}px) rotate(${i === PUSHES ? 8 : 0}deg)`, 200)
    lean(3)
    await wait(260)
    if (phase !== 'push') return
    // 推完回头看你有没有发现
    look(-3, -1.6)
    lean(-6)
    await wait(560)
  }
  if (phase !== 'push') return
  phase = 'fall'
  move(arm.value, 'translateX(-60px)', 320)
  move(cup.value, [{ opacity: 1, transform: `translateX(${x}px) rotate(8deg)` }, { opacity: 1, offset: 0.7 }, { opacity: 0, transform: `translate(${x + 14}px,92px) rotate(130deg)` }], 460, { easing: 'cubic-bezier(.5,0,.9,.6)' })
  await wait(430)
  const r = props.figure.parentElement!.getBoundingClientRect()
  comicPop({ x: r.left + box.value.left + box.value.width + 14, y: r.bottom + 14 }, '哐当！', TINTS.accent)
  // 没人碰它时自己掉下去：只冒字，不出声、不震动，免得把旁边的人吓一跳
  const n = countCup(false)
  await wait(620)
  emit('done', n > 1 ? `杯子又自己掉下去了，真的。（第 ${n} 只）` : '杯子是自己掉下去的，真的。')
}
async function save(e: Event) {
  if (phase !== 'push') return
  phase = 'saved'
  clearTimeout(timer)
  const at = pointOf(e)
  comicPop(at, '好险！', TINTS.pine)
  burstSparks(at, TINTS.brass)
  play('success')
  vibrate(12)
  move(arm.value, 'translateX(-60px)', 260)
  move(cup.value, [{ transform: `translateX(${x}px)` }, { transform: `translate(${x / 2}px,-14px)` }, { transform: 'none' }], 440, { easing: 'ease-in-out' })
  x = 0
  look(0, 0)
  lean(0)
  const n = countCup(true)
  await wait(900)
  emit('done', `好险！这是你救下的第 ${n} 只杯子☕`)
}
/** 你去做别的事了：方糖收手，不算数。Tab 除外，键盘要靠它走到杯子上 */
function other(e: Event) {
  if (phase !== 'push' || (e.target as Element | null)?.closest?.('.cup') || (e as KeyboardEvent).key === 'Tab') return
  phase = 'gone'
  emit('done', '……方糖若无其事地收回了爪子')
}
const onHide = () => { if (document.hidden) emit('done', '') }
onMounted(() => {
  // 照着桌灵和说话那块的实际位置摆，手机和宽屏都合适
  const bar = props.figure.parentElement!.getBoundingClientRect(), f = props.figure.getBoundingClientRect(), say = props.figure.nextElementSibling!.getBoundingClientRect()
  const left = f.left - bar.left + f.width / 2
  box.value = { left, width: Math.min(190, say.right - bar.left - left - 24) }
  addEventListener('pointerdown', other, { capture: true, passive: true })
  addEventListener('keydown', other, { capture: true })
  document.addEventListener('visibilitychange', onHide)
  void show()
})
onBeforeUnmount(() => {
  phase = 'gone'
  clearTimeout(timer)
  for (const a of playing) a.cancel()
  removeEventListener('pointerdown', other, { capture: true })
  removeEventListener('keydown', other, { capture: true })
  document.removeEventListener('visibilitychange', onHide)
})
</script>

<template>
  <div class="cup-push" :style="{ left: `${box.left}px`, width: `${box.width}px` }">
    <svg class="shelf" viewBox="0 0 190 12" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path d="M-20 2h206q3 0 3 3v2q0 3-3 3H-20Z" fill="#e2b574" stroke="#211b16" stroke-width="1.8" /><path d="M-20 6.500h150M142 6.500h30" stroke="#8c6239" stroke-width="1" opacity=".5" /></svg>
    <div class="reach" aria-hidden="true"><svg ref="arm" class="arm" viewBox="0 0 160 16"><path d="M-10 8h160" stroke="#211b16" stroke-width="14" stroke-linecap="round" /><path d="M-10 8h160" stroke="#fff3e0" stroke-width="9.500" stroke-linecap="round" /><path d="M148 5v2M151.500 6v2" stroke="#211b16" stroke-width="1.300" stroke-linecap="round" /></svg></div>
    <button ref="cup" type="button" class="cup" data-silent aria-label="扶住杯子" @pointerdown="save" @click="save"><svg viewBox="0 0 40 36" stroke="#211b16" stroke-width="2.200" stroke-linejoin="round"><path class="steam" d="M12 6q-3-3 0-5M20 6q-3-3 0-5" stroke="#988c7d" stroke-width="1.700" fill="none" stroke-linecap="round" /><path d="M29 14h3.500a5 5 0 0 1 0 11H29" fill="none" /><path d="M3 9h27v18q0 7-7 7H10q-7 0-7-7Z" fill="#d94a2b" /><path d="M4.500 11h24" stroke="#6b4e38" stroke-width="3.400" /><path d="M8 17v8" stroke="#fffdf7" stroke-width="2.200" stroke-linecap="round" opacity=".45" /></svg></button>
  </div>
</template>

<style scoped>
.cup-push { position: absolute; z-index: 0; top: 0; bottom: 0; pointer-events: none; animation: come .26s ease-out; }
.shelf { position: absolute; left: 0; right: 0; bottom: 8px; width: 100%; height: 12px; }
/* 爪子从身子后面伸出来，左边裁掉 */
.reach { position: absolute; left: 0; right: -20px; bottom: 21px; height: 14px; overflow: hidden; }
.arm { position: absolute; left: -103px; top: 0; width: 140px; max-width: none; height: 14px; transform: translateX(-60px); }
.cup { position: absolute; left: 34px; bottom: 18px; width: 30px; height: 27px; padding: 0; border: 0; background: none; transform-origin: 80% 100%; pointer-events: auto; touch-action: none; } .cup svg { width: 100%; height: 100%; overflow: visible; } .cup::after { content: ''; position: absolute; inset: -9px -8px -7px; }
.steam { animation: steam 2.2s ease-in-out infinite; }
@keyframes come { from { opacity: 0; } } @keyframes steam { 0%, 100% { opacity: .35; } 50% { opacity: .9; transform: translateY(-1.500px); } }
</style>
