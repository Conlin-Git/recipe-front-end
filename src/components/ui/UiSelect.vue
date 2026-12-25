<script setup lang="ts" generic="T extends string | number">
/**
 * 下拉：打开是一张折着的纸条，用胶带粘在框下面；选中就拿当季的笔圈一下。长什么样由皮肤定，见 design-system/skins.ts。
 *
 * 选项多时铺成格子，一眼看全。纸条挂在 body 上，不会被横向滚动的一行裁掉；在弹窗里时挂在弹窗上，读屏才够得着。
 * 键盘：上下键、Home、End、回车、Esc，也可以直接敲开头的字；焦点一直留在按钮上。
 */
import { computed, nextTick, onBeforeUnmount, onDeactivated, ref, shallowRef, useId, watch } from 'vue'
import { reducedMotion } from '../../design-system/motion'
import { useCover } from '../../design-system/rest'
import { skin } from '../../design-system/season'
import { ringOf, type Stroke } from '../../design-system/skins'
import { play } from '../../design-system/sound'
import SkinCaret from './SkinCaret.vue'

const props = withDefaults(defineProps<{
  options: Array<{ value: T; label: string }>
  /** 选的是什么，给读屏念 */
  label: string
  disabled?: boolean
  /** field 和输入框一样高；chip 是筛选用的胶囊；mini 放在对局、放映室的工具条里 */
  shape?: 'field' | 'chip' | 'mini'
}>(), { shape: 'field' })
const model = defineModel<T>({ required: true })

const id = useId()
const box = ref<HTMLElement | null>(null), button = ref<HTMLButtonElement | null>(null), slip = ref<HTMLElement | null>(null)
const open = ref(false), up = ref(false)
/** 屏幕太矮，整张放不下，要在里面滚 */
const tight = ref(false)
/** 换过选项才有「写上去」那一下，页面刚打开时不演 */
const wrote = ref(false)
/** 键盘或鼠标正停在第几个 */
const at = ref(0)
/** 圈着第几个。点下去就圈它，不等父组件把新值送回来：有的页面的值来自地址栏或接口，会晚一拍 */
const marked = ref(-1)
/** 已经挑好、正在画圈：这时点别处不该被挡住 */
const chosen = ref(false)
const host = shallowRef<HTMLElement | string>('body')
const place = ref<Record<string, string>>({})
const current = computed(() => props.options.findIndex((o) => o.value === model.value))
const shown = computed(() => props.options[current.value]?.label ?? '')

/** 汉字算一格，数字字母算半格多一点 */
const wide = (text: string) => [...text].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.58), 0)
/** 最长的一项垫在底下撑住宽度，换选项时框不会忽宽忽窄 */
const longest = computed(() => props.options.reduce((a, o) => (wide(o.label) > wide(a) ? o.label : a), ''))
/** 超过 8 个就铺成格子，一行放几个看最长的有几个字；字太长的还是一行一个 */
const cols = computed(() => { const w = wide(longest.value); return props.options.length <= 8 || w > 9 ? 1 : w <= 4 ? 4 : w <= 6 ? 3 : 2 })
/** 格子的宽度：最长的一项放得下，还留得出圈的位置 */
const cell = computed(() => Math.max(84, Math.ceil(wide(longest.value) * 14.5) + 24))
/** 选项不多时一折一折展开，多了就整张放下来 */
const folds = computed(() => cols.value === 1 && props.options.length <= 6)

// ---- 摆在哪：跟着按钮走。弹窗还在往上滑时就点开，头一下量到的是半路上的位置 ----
let frame = 0, seen = ''
function settle() {
  const b = button.value?.getBoundingClientRect(), el = slip.value
  if (!b || !el) return
  // 不用 innerHeight：手机的地址栏收起放下时，它和铺满的这一层不一样高
  const h = el.parentElement!.clientHeight
  const key = [b.left, b.top, b.width, innerWidth, h].map(Math.round).join()
  if (key === seen) return
  // 框滚出屏幕了，纸条没有地方可粘
  if (seen && (b.bottom < 0 || b.top > h)) { close(); return }
  seen = key
  const gap = 8, edge = 7, width = Math.min(innerWidth - gap * 2, Math.max(b.width + edge * 2, cols.value > 1 ? cols.value * cell.value + 16 : 0, need))
  const left = b.left + b.width / 2 > innerWidth / 2 ? b.right + edge - width : b.left - edge
  const below = h - b.bottom - edge - gap, above = b.top - edge - gap, tall = height
  up.value = tall > below && above > below
  const room = Math.max(120, up.value ? above : below)
  tight.value = tall > room
  place.value = {
    left: `${Math.round(Math.min(Math.max(left, gap), innerWidth - gap - width))}px`, width: `${Math.round(width)}px`, '--room': `${Math.round(room)}px`,
    ...(up.value ? { bottom: `${Math.round(h - b.top + edge)}px` } : { top: `${Math.round(b.bottom + edge)}px` }),
  }
}
function follow() { settle(); if (open.value) frame = requestAnimationFrame(follow) }
/** 纸条不受限制时有多宽、多高，打开时量一次 */
let need = 0, height = 0

// ---- 开合 ----
let folding: ReturnType<typeof setTimeout> | undefined
async function unfold() {
  if (open.value || props.disabled || !props.options.length) return
  const dialog = button.value?.closest<HTMLElement>('[role="dialog"]') ?? null
  // 弹窗还在滑进来：等它停稳。滑动中的弹窗会带着纸条一起挪，还会把它裁掉
  const sliding = dialog?.getAnimations?.().filter((a) => a.playState === 'running') ?? []
  if (sliding.length) { await Promise.race([Promise.allSettled(sliding.map((a) => a.finished)), new Promise((r) => setTimeout(r, 450))]); if (open.value || !button.value?.isConnected || props.disabled) return }
  host.value = dialog ?? 'body'
  clearTimeout(folding)
  at.value = Math.max(0, current.value)
  marked.value = current.value
  chosen.value = false
  seen = ''; need = height = 0
  ring.value = null
  tight.value = false
  place.value = { left: '0', top: '0', visibility: 'hidden' }
  open.value = true
  play('fold')
  // iPhone 点按钮不给焦点，键盘和读屏要靠它
  button.value?.focus({ preventScroll: true })
  await nextTick()
  if (!slip.value) return
  need = cols.value === 1 ? slip.value.offsetWidth : 0
  // 列表自己有个最高限，矮屏上要看它里面实际多高
  height = Math.max(slip.value.offsetHeight, slip.value.querySelector('ul')!.scrollHeight)
  follow()
  await nextTick()
  circle(false)
  reveal()
}
function close() {
  clearTimeout(folding)
  cancelAnimationFrame(frame)
  open.value = false
}
const toggle = () => { if (open.value) close(); else void unfold() }
useCover(() => open.value, () => close)
watch(() => props.disabled, (off) => { if (off) close() })
onBeforeUnmount(close)
// 高考那几页切走后还留在内存里，纸条不能跟到下一页去
onDeactivated(close)

// ---- 圈住选中的 ----
const ring = ref<{ w: number; h: number; strokes: Stroke[]; draw: boolean } | null>(null)
const PAD = { x: 12, y: 6 }
function circle(draw: boolean) {
  const word = slip.value?.querySelector<HTMLElement>('.marked .word')
  if (!word) { ring.value = null; return }
  const w = word.offsetWidth + PAD.x * 2, h = word.offsetHeight + PAD.y * 2
  ring.value = { w, h, strokes: ringOf(skin.value, w, h, marked.value), draw }
}
function pick(i: number) {
  const next = props.options[i]
  if (!next) return
  at.value = i
  if (i === marked.value) { close(); return }
  marked.value = i
  chosen.value = true
  // 值当场就改，圈画完再收；圈到一半又点了别的，就改圈那个
  model.value = next.value
  wrote.value = true
  play('pencil')
  // 原生的下拉会冒泡一个 input，外层表单靠它知道有人动过
  box.value?.dispatchEvent(new Event('input', { bubbles: true }))
  clearTimeout(folding)
  if (reducedMotion()) { close(); return }
  void nextTick(() => { if (open.value) circle(true) })
  folding = setTimeout(close, 420)
}

// ---- 键盘 ----
const reveal = () => slip.value?.querySelectorAll('li')[at.value]?.scrollIntoView?.({ block: 'nearest' })
function go(i: number) { at.value = i; void nextTick(reveal) }
let typed = '', typing: ReturnType<typeof setTimeout> | undefined
/** 敲字直接跳到以它开头的那项 */
function seek(char: string) {
  clearTimeout(typing)
  typed += char
  typing = setTimeout(() => { typed = '' }, 600)
  const found = props.options.findIndex((o) => o.label.toLowerCase().startsWith(typed.toLowerCase()))
  if (found >= 0) go(found)
}
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return
  // ⌘K 这类快捷键照常，但要先收起来，不然会盖在打开的东西上面
  if (e.metaKey || e.ctrlKey || e.altKey) { if (e.key.length === 1) close(); return }
  const last = props.options.length - 1, step: Record<string, number> = { ArrowDown: cols.value, ArrowUp: -cols.value, ...(cols.value > 1 ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }
  if (!open.value) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    e.stopPropagation()
    void unfold()
    return
  }
  if (e.key === 'Tab') { close(); return }
  // 开着的时候按键都归它：不然手账刊会跟着翻页，弹窗会跟着关
  e.stopPropagation()
  if (e.key in step) {
    e.preventDefault()
    const to = at.value + step[e.key]!
    // 一行一个时首尾相接；格子里走到边就停
    if (cols.value === 1) go((to + last + 1) % (last + 1)); else if (to >= 0 && to <= last) go(to)
  } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); go(e.key === 'Home' ? 0 : last) }
  else if (e.key === 'Enter' || (e.key === ' ' && !typed)) { e.preventDefault(); pick(at.value) }
  else if (e.key === 'Escape') { e.preventDefault(); close() }
  else if (e.key.length === 1) { e.preventDefault(); seek(e.key) }
}
</script>

<template>
  <span ref="box" class="ui-select" :class="`as-${shape}`">
    <button
      ref="button" type="button" class="field" role="combobox" aria-haspopup="listbox" data-silent :aria-label="label" :aria-expanded="open" :aria-controls="open ? `${id}-list` : undefined"
      :aria-activedescendant="open ? `${id}-${at}` : undefined" :disabled="disabled" @click="toggle" @keydown="onKey"
    >
      <span class="value"><i aria-hidden="true">{{ longest }}</i><b :key="shown" :class="{ wrote }">{{ shown }}</b></span>
      <SkinCaret class="caret" />
    </button>
    <Teleport :to="host">
      <Transition name="slip">
        <!-- 底下垫一层看不见的：点外面只收纸条，不会连带关掉弹窗或按到别的按钮 -->
        <div v-if="open" class="slip-layer" :class="{ chosen }" @click.self="close" @mousedown.prevent @wheel.self.prevent>
          <div ref="slip" class="slip" :class="{ up, folds: folds && !tight, tiled: cols > 1 }" :style="{ ...place, '--cols': cols, '--n': options.length }">
            <ul :id="`${id}-list`" role="listbox" :aria-label="label">
              <li
                v-for="(o, i) in options" :id="`${id}-${i}`" :key="o.value" role="option" :aria-selected="o.value === model" :class="{ at: i === at, marked: i === marked }" :style="{ '--i': i }"
                @click="pick(i)" @pointermove="$event.pointerType === 'mouse' && (at = i)"
              >
                <span class="word">{{ o.label }}
                  <svg v-if="ring && i === marked" class="loop" :class="{ draw: ring.draw }" :width="ring.w" :height="ring.h" :viewBox="`0 0 ${ring.w} ${ring.h}`" aria-hidden="true">
                    <defs v-if="ring.strokes.some((s) => s.rough)"><filter :id="`${id}-wax`" x="-20%" y="-40%" width="140%" height="180%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" result="d" /><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 4.6" result="m" /><feComposite in="d" in2="m" operator="in" /></filter></defs>
                    <path
                      v-for="(s, k) in ring.strokes" :key="`${i}-${k}`" :d="s.d" :class="s.late ? 'late' : 'go'" :pathLength="s.dash ? undefined : 1" :stroke="s.color ?? 'var(--pen-ring, var(--accent))'" :stroke-width="s.width" :opacity="s.opacity"
                      :stroke-dasharray="s.dash" :filter="s.rough ? `url(#${id}-wax)` : undefined"
                    />
                  </svg>
                </span>
              </li>
            </ul>
            <i class="edge" aria-hidden="true" /><i class="tape" aria-hidden="true" />
          </div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>

<style scoped>
.ui-select { display: block; min-width: 0; }
.field {
  position: relative; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 46px; padding: 0 15px; border: 1.5px solid var(--border-strong); border-radius: var(--radius-ctl); border-image: var(--nib-ctl);
  background: var(--surface); color: var(--text-h); font-size: 16px; line-height: 1.3; text-align: left; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s, background-color .2s;
}
.field:active:enabled { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.field[aria-expanded='true'] { background: color-mix(in srgb, var(--pen-line) 7%, var(--surface)); }
.field:disabled { opacity: .55; }
/* 看不见的那份撑宽度，看得见的叠在上面 */
.value { flex: 1; min-width: 0; display: grid; } .value > * { grid-area: 1 / 1; min-width: 0; overflow: hidden; font-style: normal; font-weight: inherit; text-overflow: ellipsis; white-space: nowrap; } .value i { height: 0; visibility: hidden; }
.wrote { animation: write .26s var(--ease-out); }
.caret { flex: none; width: 20px; height: 20px; transition: transform .42s var(--ease-spring); } [aria-expanded='true'] > .caret { transform: rotate(180deg); }
.as-chip .field { gap: 8px; min-height: 36px; padding: 0 13px 0 15px; border-radius: 99px; border-image: var(--nib-pill); font-size: 14px; font-weight: 650; } .as-chip .caret { width: 17px; height: 17px; }
.as-mini .field { gap: 6px; min-height: 32px; padding: 0 9px 0 10px; border-radius: 9px; border-image: var(--nib-sm); background: var(--surface-2); font-size: 13px; } .as-mini .caret { width: 15px; height: 15px; }
@media (pointer: coarse) { .as-chip .field { min-height: 40px; } .as-mini .field::after { content: ''; position: absolute; inset: -5px 0; } }

.slip-layer { position: fixed; z-index: 130; inset: 0; touch-action: none; }
/* 挑好以后只等圈画完：底下的东西已经能点了，想改主意也还来得及 */
.chosen, .slip-leave-active { pointer-events: none; } .chosen:not(.slip-leave-active) .slip { pointer-events: auto; }
.slip { position: absolute; max-width: calc(100vw - 16px); }
/* 影子单独一层，等纸条展开了再出来 */
.slip::before { content: ''; position: absolute; inset: 0; border-radius: 12px; box-shadow: var(--shadow-float); }
ul { position: relative; perspective: 520px; max-height: var(--room, 60dvh); margin: 0; padding: 0; overflow: hidden auto; overscroll-behavior: contain; border-radius: 12px; list-style: none; scrollbar-width: none; } .folds ul { overflow: visible; }
li {
  position: relative; display: flex; align-items: center; min-height: 44px; padding: 5px 22px; background: var(--surface); color: var(--text-h); font-size: 15px; line-height: 1.35; cursor: pointer; transform-origin: top; user-select: none; -webkit-user-select: none; touch-action: manipulation;
}
li:first-child { min-height: 48px; padding-top: 8px; border-radius: 12px 12px 0 0; } li:last-child { min-height: 48px; padding-bottom: 8px; border-radius: 0 0 12px 12px; } li:only-child { border-radius: 12px; }
/* 两格之间的折线 */
li + li::before { content: ''; position: absolute; inset: 0 12px auto; border-top: 1px dashed color-mix(in srgb, var(--pen-line) 38%, transparent); }
li.at { background: color-mix(in srgb, var(--pen-line) 9%, var(--surface)); }
li.marked { font-weight: 700; }
.word { position: relative; }
.edge { position: absolute; z-index: 2; inset: 0; border: 1.5px solid var(--border-strong); border-radius: 12px; border-image: var(--nib-ctl); pointer-events: none; }
.tape { position: absolute; z-index: 3; top: -8px; right: 20px; width: 40px; height: 14px; background: var(--pen-tape); opacity: .93; transform: rotate(3deg); pointer-events: none; clip-path: polygon(0 0, 4% 18%, 0 36%, 4% 54%, 0 72%, 4% 88%, 0 100%, 100% 100%, 96% 84%, 100% 66%, 96% 48%, 100% 30%, 96% 14%, 100% 0); }
.up .tape { top: auto; bottom: -8px; }
/* 选项多：铺成格子 */
.tiled ul { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); padding: 8px; background: var(--surface); }
.tiled li { justify-content: center; min-height: 40px; padding: 0 4px; border-radius: 9px; font-size: 14.5px; } .tiled li + li::before { display: none; }

/* 一笔圈住 */
.loop { position: absolute; left: -12px; top: -6px; max-width: none; overflow: visible; pointer-events: none; }
.loop path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.draw .go { stroke-dasharray: 1; animation: draw .34s cubic-bezier(.5, .1, .3, 1) backwards; } .draw .late { animation: come .12s .26s backwards; }

/* 一折一折展开：单双数的格子朝相反的方向翻 */
.folds li { animation: unfold .3s calc(var(--i) * 38ms) var(--ease-out) backwards; } .folds li:nth-child(even) { transform-origin: bottom; }
.slip:not(.folds) ul { animation: drop .26s var(--ease-out); } .up:not(.folds) ul { animation-name: rise; }
.edge, .tape, .slip::before { animation: come .2s calc(min(var(--n), 6) * 38ms + 60ms) backwards; }
.slip-leave-active { transition: opacity .13s; } .slip-leave-active .slip { transition: transform .13s; transform-origin: top; } .slip-leave-active .up { transform-origin: bottom; }
.slip-leave-to { opacity: 0; } .slip-leave-to .slip { transform: scaleY(.9); }
@keyframes write { from { clip-path: inset(-4px 100% -4px 0); } to { clip-path: inset(-4px -4px -4px 0); } }
@keyframes unfold { from { opacity: 0; transform: rotateX(-86deg); } 40% { opacity: 1; } }
@keyframes drop { from { clip-path: inset(0 0 100%); } to { clip-path: inset(0); } }
@keyframes rise { from { clip-path: inset(100% 0 0); } to { clip-path: inset(0); } }
@keyframes come { from { opacity: 0; } }
@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
</style>
