<script setup lang="ts">
/**
 * 搓牌：默认插槽是牌面，back 插槽是牌背。按住从一角往里拖，牌背跟着手折起来，过半松手就翻开，没过半盖回去；轻点、回车、空格直接翻开。
 * 状态由 usePeel 给，掀开时发 open。圆角不同的牌用 --peel-r 对齐。放在按钮里时加 nested：键盘交给外面的按钮，点按不会漏给它。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { play, vibrate } from '../../design-system/sound'
import type { Peel } from './PeelCard'

const props = defineProps<{ state: Peel; /** 读屏用的名字 */ label?: string; nested?: boolean }>()
const emit = defineEmits<{ open: [] }>()
/** 手指动了这么多才算拖，否则算点；拖过一半就翻开 */
const SLOP = 8, HALF = 0.5

const cover = ref<HTMLElement | null>(null)
/** 从哪个角掀（sx、sy 朝牌里为正），角往里移到了哪 */
interface Fold { w: number; h: number; sx: 1 | -1; sy: 1 | -1; x: number; y: number }
const fold = ref<Fold | null>(null)
/** 松手之后自己归位的那一段才要过渡 */
const gliding = ref(false)
/** 没人碰的时候，翘起的那一角底下垫一层白纸：角色牌、立牌的边上带颜色，不垫就漏了底 */
const idle = ref(true)
let settling: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { clearTimeout(settling); clearTimeout(eating) })
/** 右下角平时翘起一点点，看得出能掀 */
function rest(): Fold | null {
  const w = cover.value?.offsetWidth ?? 0, h = cover.value?.offsetHeight ?? 0
  return w && h ? { w, h, sx: -1, sy: -1, x: w * 0.13, y: w * 0.15 } : null
}
watch(cover, (el) => { clearTimeout(settling); gliding.value = false; idle.value = true; fold.value = el ? rest() : null }, { flush: 'post' })

/**
 * 折痕是「原来的角」和「现在的角」的中垂线。外框转到和折痕平行、把折过去的那半裁掉，里面的牌背反着转回来，看上去就没动；
 * 翻起来的那片纸是同一张牌沿折痕的镜像。只用 transform，拖的时候不触发排版。
 */
const shape = computed(() => {
  const f = fold.value
  if (!f) return null
  const cx = f.sx > 0 ? 0 : f.w, cy = f.sy > 0 ? 0 : f.h, box = (f.w + f.h) * 2
  const mx = cx + (f.sx * f.x) / 2, my = cy + (f.sy * f.y) / 2, turn = Math.atan2(f.sy * f.y, f.sx * f.x)
  const back = `translate(0px, ${box / 2}px) rotate(${-turn}rad) translate(${-mx}px, ${-my}px)`, size = { width: `${f.w}px`, height: `${f.h}px` }
  return {
    frame: { width: `${box}px`, height: `${box}px`, transform: `translate(${mx}px, ${my}px) rotate(${turn}rad) translate(0px, ${-box / 2}px)` },
    sheet: { ...size, transform: back }, flap: { ...size, transform: `scaleX(-1) ${back}` },
  }
})

let grip: { id: number; x: number; y: number; far: boolean } | null = null
/** 松手后浏览器还会补一个 click，触屏上要隔一会儿才来，不能漏给底下的按钮；再按下去就是新的一下了 */
let eat = false, eating: ReturnType<typeof setTimeout> | undefined
function down(e: PointerEvent) {
  if (props.state !== 'shut' || e.button || grip) return
  eat = true
  grip = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false }
  try { cover.value?.setPointerCapture(e.pointerId) } catch { /* 指针已经抬起 */ }
}
function move(e: PointerEvent) {
  if (!grip || e.pointerId !== grip.id || props.state !== 'shut') return
  const dx = e.clientX - grip.x, dy = e.clientY - grip.y
  if (!grip.far) {
    if (Math.hypot(dx, dy) < SLOP) return
    grip.far = true
    const base = rest(), r = cover.value!.getBoundingClientRect()
    clearTimeout(settling)
    gliding.value = idle.value = false
    // 离手指最近的那个角翘起来
    if (base) fold.value = { ...base, sx: grip.x < r.left + r.width / 2 ? 1 : -1, sy: grip.y < r.top + r.height / 2 ? 1 : -1 }
  }
  const f = fold.value
  // 只能往里掀；两边都是 0 时折痕没有方向，留一点点
  if (f) fold.value = { ...f, x: Math.min(f.w * 1.6, Math.max(1, dx * f.sx)), y: Math.min(f.h * 1.6, Math.max(1, dy * f.sy)) }
}
const passed = (f: Fold | null) => !!f && Math.max(f.x / f.w, f.y / f.h) >= HALF
function up(e: PointerEvent) {
  if (!grip || e.pointerId !== grip.id) return
  const { far } = grip, cancelled = e.type === 'pointercancel'
  grip = null
  clearTimeout(eating)
  eating = setTimeout(() => { eat = false }, 400)
  if (props.state !== 'shut') return
  if (!cancelled && (!far || passed(fold.value))) { emit('open'); return }
  const back = rest()
  if (!far || !back || !fold.value) return
  // 顺着掀的那个角盖回去
  gliding.value = true
  fold.value = { ...back, sx: fold.value.sx, sy: fold.value.sy }
  settling = setTimeout(() => { idle.value = true }, 240)
}
function click(e: Event) {
  const shut = props.state === 'shut' && !!cover.value?.contains(e.target as Node)
  if (!eat && !shut) return
  e.preventDefault()
  e.stopPropagation()
  // 读屏软件只发 click，没有按下和抬起
  if (!eat) emit('open')
  eat = false
}
function key(e: KeyboardEvent) { if (!props.nested && !e.repeat) { e.preventDefault(); e.stopPropagation(); emit('open') } }

/** 翻开：折痕一路扫到对角，整张牌背掀出去 */
watch(() => props.state, async (now) => {
  if (now !== 'lift') return
  grip = null
  play('card')
  vibrate(8)
  clearTimeout(settling)
  gliding.value = true
  idle.value = false
  // 先让过渡挂上，再给终点
  await nextTick()
  const f = fold.value
  if (!f || props.state !== 'lift') return
  void cover.value?.offsetWidth
  const long = Math.hypot(f.x, f.y), reach = (2 * (f.w * f.x + f.h * f.y)) / long + 8
  fold.value = { ...f, x: (f.x / long) * reach, y: (f.y / long) * reach }
})
</script>

<template>
  <span class="pc" @pointerdown.capture="eat = false" @click.capture="click">
    <span class="pc-face" :aria-hidden="state === 'shut' || undefined"><slot /></span>
    <span
      v-if="state !== 'none'" ref="cover" class="pc-cover" :class="{ 'pc-glide': gliding, 'pc-away': state === 'lift' }" :role="nested ? undefined : 'button'" :tabindex="nested ? undefined : 0" :aria-label="nested ? undefined : `${label ?? '盖着的牌'}，按一下翻开`"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @contextmenu.prevent @dragstart.prevent @keydown.enter="key" @keydown.space="key"
    >
      <span class="pc-clip" :class="{ 'pc-idle': idle }">
        <span v-if="shape" class="pc-frame" :style="shape.frame"><span class="pc-sheet" :style="shape.sheet"><slot name="back" /></span><span class="pc-flap" :style="shape.flap" /><i class="pc-crease" /></span>
        <slot v-else name="back" />
      </span>
    </span>
  </span>
</template>

<style scoped>
.pc { position: relative; display: block; }
.pc-face { display: block; }
.pc-cover { position: absolute; z-index: 3; inset: 0; display: block; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
/* 手机上牌只有三四十像素宽，按的范围往外扩一圈 */
.pc-cover::before { content: ''; position: absolute; inset: -5px; }
.pc-clip { position: absolute; inset: 0; display: block; overflow: hidden; border-radius: var(--peel-r, 9% / 6.5%); }
.pc-idle { background: #f3ecde; }
.pc-cover:active { cursor: grabbing; }
.pc-cover:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 6px; }
/* 手指始终按在外面这一层上：里面的东西换来换去，触屏的拖动也不会断 */
.pc-cover > *, .pc-away { pointer-events: none; }
.pc-frame { position: absolute; left: 0; top: 0; display: block; overflow: hidden; transform-origin: 0 0; }
.pc-sheet, .pc-flap { position: absolute; left: 0; top: 0; display: block; transform-origin: 0 0; }
/* 掀起来的是卡纸的背面：象牙白，折痕旁边暗一道 */
.pc-flap { box-sizing: border-box; border: 1.5px solid #211b16; border-radius: var(--peel-r, 9% / 6.5%); background: linear-gradient(150deg, #fffdf7, #e7dac0); box-shadow: 0 0 7px rgba(38, 28, 16, .45); }
[data-theme='dark'] .pc-flap { background: linear-gradient(150deg, #efe6d5, #cdbfa4); }
.pc-crease { position: absolute; left: 0; top: 0; width: 9px; height: 100%; background: linear-gradient(90deg, rgba(38, 28, 16, .34), rgba(38, 28, 16, 0)); }
.pc-glide .pc-frame, .pc-glide .pc-sheet, .pc-glide .pc-flap { transition: transform .24s cubic-bezier(.35, .6, .35, 1); }
</style>
