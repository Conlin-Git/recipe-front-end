<script setup lang="ts">
/**
 * 掀桌：输了解解气。盖一层临时的小剧场，桌子掀起来、棋子滑一地，方糖进来一颗颗捡回去，约三秒演完就整层拿掉。
 * 真正的棋盘一根手指都不碰。轨迹先在脑子里算好，交给浏览器播，过程中没有循环在跑；点一下可以提前结束。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { comicPop } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import MascotFigure from '../mascot/MascotFigure.vue'
import type { Wear } from '../mascot/wear'

defineProps<{ wear?: Wear }>()
const emit = defineEmits<{ done: [] }>()
const COUNT = 18, SIZE = 30
const PAINTS = ['#d94a2b', '#2d7353', '#f6d365', '#2d6699', '#fffdf7', '#8a5a7c']
const SHAPES = ['M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19Z', 'm12 2 9 5v10l-9 5-9-5V7Z', 'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3Z', 'M7 2h10q1.500 0 1.500 1.500v17Q18.500 22 17 22H7q-1.500 0-1.500-1.500v-17Q5.500 2 7 2Z']
const pieces = Array.from({ length: COUNT }, (_, i) => ({ d: SHAPES[i % SHAPES.length]!, fill: PAINTS[i % PAINTS.length]! }))
const scene = ref<HTMLElement | null>(null), desk = ref<HTMLElement | null>(null), keeper = ref<HTMLElement | null>(null)
const line = ref('')
const calm = reducedMotion()
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }

/** 掀起来的那一下到落地停稳：重力、反弹、摩擦，每 1/60 秒算一步，每四步留一帧 */
function tumble(x: number, y: number, w: number, floor: number) {
  let vx = (Math.random() - 0.5) * w * 0.75, vy = -260 - Math.random() * 260, vr = (Math.random() - 0.5) * 900, r = 0
  const frames = [{ x, y, r }]
  for (let k = 1; k <= 88; k++) {
    vy += 1500 / 60
    x += vx / 60; y += vy / 60; r += vr / 60
    if (y > floor) { y = floor; vy *= -0.32; vx *= 0.72; vr *= 0.4 }
    if (x < 4 || x > w - SIZE - 4) { x = Math.min(w - SIZE - 4, Math.max(4, x)); vx *= -0.5 }
    if (k % 4 === 0) frames.push({ x, y, r })
  }
  return frames
}
const at = (p: { x: number; y: number; r: number }) => `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.r.toFixed(0)}deg)`

let over = false
function finish() { if (over) return; over = true; timers.forEach(clearTimeout); emit('done') }
const hidden = () => { if (document.hidden) finish() }
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') { e.stopPropagation(); finish() } }

onMounted(() => {
  document.addEventListener('visibilitychange', hidden)
  window.addEventListener('keydown', onKey, true)
  const box = scene.value, table = desk.value, cat = keeper.value
  if (!box || !table || !cat || !box.animate) return finish()
  if (calm) { line.value = '……我来收'; later(1500, finish); return }
  const w = box.clientWidth, h = box.clientHeight, t = table.getBoundingClientRect(), els = [...box.querySelectorAll<HTMLElement>('.piece')]
  play('whoosh')
  vibrate([24, 40, 16])
  comicPop({ x: w / 2, y: t.top - 6 }, '哗啦——！')
  table.animate([{ transform: 'none' }, { transform: 'perspective(900px) rotateX(-58deg) translateY(-14px)', offset: 0.18, easing: 'ease-out' }, { transform: 'perspective(900px) rotateX(-46deg)', offset: 0.3 }, { transform: 'perspective(900px) rotateX(-46deg)', offset: 0.62, easing: 'cubic-bezier(.34,1.4,.64,1)' }, { transform: 'none', offset: 0.78 }, { transform: 'none' }], { duration: 3000 })
  for (let i = 0; i < 6; i++) later(230 + i * 110, () => play('wood'))
  els.forEach((el, i) => {
    const col = i % 6, row = Math.floor(i / 6)
    const home = { x: t.left + t.width * (0.1 + col * 0.147) + Math.random() * 8, y: t.top + t.height * (0.16 + row * 0.26) + Math.random() * 8, r: 0 }
    const fall = tumble(home.x, home.y, w, h - SIZE - 12 - Math.random() * 14), down = fall.at(-1)!
    // 先躺着，轮到自己了再被捡回桌上
    const pick = 1960 + i * 34, FULL = 3000, k = (ms: number) => Math.min(1, ms / FULL)
    el.animate([
      ...fall.map((p, n) => ({ transform: at(p), offset: k(60 + n * 66) })),
      { transform: at(down), offset: k(pick) },
      { transform: at({ x: (down.x + home.x) / 2, y: Math.min(home.y, down.y) - 46, r: down.r / 3 }), offset: k(pick + 170) },
      { transform: at(home), offset: k(pick + 320) },
      { transform: at(home), offset: 1 },
    ].map((f, n) => (n ? f : { ...f, offset: 0 })), { duration: FULL, fill: 'both' })
    if (i % 3 === 0) later(pick + 300, () => play('ceramic', i / 3))
  })
  const walk = Math.min(w * 0.3, 210)
  cat.animate([{ transform: 'translateX(-110px)' }, { transform: 'translateX(-110px)', offset: 0.42 }, { transform: `translate(${walk * 0.5}px,-9px)`, offset: 0.52 }, { transform: `translateX(${walk}px)`, offset: 0.6 }, { transform: `translate(${walk + 10}px,-5px)`, offset: 0.72 }, { transform: `translateX(${walk}px)`, offset: 0.84 }, { transform: `translateX(${walk}px)` }], { duration: 3000, fill: 'both' })
  later(1500, () => { line.value = '……我来收' })
  later(3150, finish)
})
onBeforeUnmount(() => { over = true; timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('keydown', onKey, true) })
</script>

<template>
  <Teleport to="body">
    <div ref="scene" class="flip" :class="{ calm }" role="presentation" @click="finish">
      <div ref="desk" class="desk" />
      <svg v-for="(p, i) in calm ? [] : pieces" :key="i" class="piece" viewBox="0 0 24 24" :width="SIZE" :height="SIZE" aria-hidden="true"><path :d="p.d" :fill="p.fill" stroke="#211b16" stroke-width="2" stroke-linejoin="round" /></svg>
      <div ref="keeper" class="keeper"><b v-if="line">{{ line }}</b><MascotFigure :size="84" mood="search" :wear="wear" /></div>
      <p class="sr" role="status">你掀了桌子，方糖正在把棋子捡回来。</p>
    </div>
  </Teleport>
</template>

<style scoped>
.flip { position: fixed; z-index: 940; inset: 0; overflow: hidden; background: var(--scrim); animation: veil .16s ease-out; contain: strict; } @keyframes veil { from { opacity: 0; } }
.desk { position: absolute; left: 50%; top: 30%; width: min(430px, 82vw); height: min(230px, 34vh); margin-left: calc(min(430px, 82vw) / -2); border: 2px solid var(--ink); border-radius: 16px; background: repeating-linear-gradient(92deg, rgba(140, 98, 57, .16) 0 2px, transparent 2px 19px), #e2b574; box-shadow: 0 8px 0 #8c6239, 0 9.500px 0 1.500px var(--ink); transform-origin: 50% 0; }
.piece { position: absolute; left: 0; top: 0; }
.keeper { position: absolute; left: 0; bottom: max(14px, env(safe-area-inset-bottom)); width: 84px; } .calm .keeper { left: 50%; bottom: 22%; margin-left: -42px; }
.keeper b { position: absolute; left: 62px; bottom: 84px; padding: 7px 13px; border: 2px solid var(--ink); border-radius: 14px; background: #fffdf7; color: #211b16; font-size: 13.5px; line-height: 1.4; white-space: nowrap; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
