<script setup lang="ts">
/**
 * 统一的说明气泡：鼠标悬停、键盘聚焦或手指长按带 data-tip 的元素时弹出，格式为「标题|正文」或一句话。
 * 带 data-tip-tap 的元素轻点就显示，用在「点不了」的地方说明原因。
 */
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const bubble = ref<HTMLElement | null>(null)
const tip = ref<{ title: string; text: string; x: number; y: number; below: boolean } | null>(null)
let owner: Element | null = null
let content = ''
let timer: ReturnType<typeof setTimeout> | undefined
let press: { x: number; y: number } | null = null
/** 长按看说明后，松手产生的那次点击不能触发操作 */
let swallow = false
const find = (target: EventTarget | null) => (target as Element | null)?.closest?.('[data-tip]') ?? null

function show(el: Element) {
  content = el.getAttribute('data-tip') ?? ''
  if (!content) return
  const [title, text] = content.includes('|') ? content.split('|', 2) : ['', content]
  const r = el.getBoundingClientRect(), below = r.top < 130
  owner = el
  tip.value = { title: title!, text: text!, x: r.left + r.width / 2, y: below ? r.bottom + 9 : r.top - 9, below }
  // 量出宽度后收进屏幕，靠边的元素不会把气泡挤出去
  void nextTick(() => { const half = (bubble.value?.offsetWidth ?? 0) / 2 + 10; if (tip.value) tip.value.x = Math.max(half, Math.min(innerWidth - half, tip.value.x)) })
}
function hide() { clearTimeout(timer); owner = null; tip.value = null }
const later = (fn: () => void, ms: number) => { clearTimeout(timer); timer = setTimeout(fn, ms) }

function onOver(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  const el = find(e.target)
  if (!el) { hide(); return }
  if (el !== owner || el.getAttribute('data-tip') !== content) later(() => { if (el.isConnected) show(el) }, tip.value ? 60 : 260)
}
function onDown(e: PointerEvent) {
  swallow = false
  hide()
  if (e.pointerType === 'mouse') return
  const el = find(e.target)
  // 第二根手指落下说明在缩放棋盘，不算长按
  if (!el || press) { press = null; return }
  press = { x: e.clientX, y: e.clientY }
  later(() => { if (!press || !el.isConnected) return; press = null; swallow = true; show(el); later(hide, 3600) }, 430)
}
function onMove(e: PointerEvent) { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) { press = null; clearTimeout(timer) } }
function onUp() { if (press) { press = null; clearTimeout(timer) } }
function onClick(e: MouseEvent) {
  if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); return }
  const el = find(e.target)
  if (el?.hasAttribute('data-tip-tap')) { show(el); later(hide, 2600) }
}
function onMenu(e: Event) { if (swallow || press) e.preventDefault() }
function onFocus(e: FocusEvent) { const el = find(e.target); if (el && (e.target as Element).matches(':focus-visible')) show(el) }

const events: Array<[string, (e: never) => void]> = [['pointerover', onOver], ['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['click', onClick], ['contextmenu', onMenu], ['focusin', onFocus], ['focusout', hide], ['scroll', hide]]
onMounted(() => events.forEach(([name, fn]) => document.addEventListener(name, fn as EventListener, true)))
onBeforeUnmount(() => { clearTimeout(timer); events.forEach(([name, fn]) => document.removeEventListener(name, fn as EventListener, true)) })
</script>

<template>
  <Teleport to="body">
    <Transition name="tip"><div v-if="tip" ref="bubble" class="tip-bubble" :class="{ below: tip.below }" role="tooltip" :style="{ left: `${tip.x}px`, top: `${tip.y}px` }"><b v-if="tip.title">{{ tip.title }}</b><span>{{ tip.text }}</span></div></Transition>
  </Teleport>
</template>

<style scoped>
.tip-bubble { position: fixed; z-index: 95; display: grid; gap: 2px; width: max-content; max-width: min(280px, calc(100vw - 24px)); padding: 9px 14px; border: 1px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text); font-size: 13px; line-height: 1.6; box-shadow: var(--shadow-3); pointer-events: none; translate: -50% -100%; }
.below { translate: -50% 0; }
b { color: var(--text-h); font-size: 14px; }
.tip-enter-active { transition: opacity .14s, transform .24s var(--ease-spring); } .tip-leave-active { transition: opacity .1s; }
.tip-enter-from { opacity: 0; transform: translateY(5px); } .tip-leave-to { opacity: 0; }
</style>
