<script setup lang="ts">
/**
 * 通用弹窗：桌面居中卡片，手机为底部抽屉。
 * Esc / 返回键 / 点遮罩 / × 关闭；打开时把焦点移入并锁在弹窗内，关闭后还给触发元素。
 */
import { X } from 'lucide-vue-next'
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useCover } from '../../design-system/rest'
import HandIcon from '../ui/HandIcon.vue'
import type { IconName } from '../ui/handIcons'

const props = withDefaults(defineProps<{ title: string; /** 标题前的手绘图标，纯装饰 */ icon?: IconName; open: boolean; wide?: boolean; roomLayout?: boolean; persistent?: boolean }>(), {})
const emit = defineEmits<{ close: [] }>()
const card = ref<HTMLElement | null>(null)
const titleId = useId()
let opener: HTMLElement | null = null

function focusables() {
  return [...(card.value?.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])]
    .filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0 && el.offsetParent !== null)
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.stopPropagation()
    if (!props.persistent) emit('close')
  } else if (event.key === 'Tab') {
    const items = focusables()
    const first = items[0], last = items.at(-1)
    if (!first || !last) { event.preventDefault(); return }
    // 刚打开时焦点在弹窗自己身上，往回走也不能出去
    if (event.shiftKey && (document.activeElement === first || document.activeElement === card.value)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
}
watch(() => props.open, async (open) => {
  if (open) {
    opener = document.activeElement as HTMLElement | null
    await nextTick()
    // 触屏设备不自动聚焦输入框，避免一打开就弹出键盘
    const target = matchMedia('(pointer: fine)').matches ? card.value?.querySelector<HTMLElement>('[autofocus], input:not([type=file]), textarea') : null
    ;(target ?? card.value)?.focus({ preventScroll: true })
  } else {
    opener?.focus?.({ preventScroll: true })
    opener = null
  }
}, { immediate: true })
onBeforeUnmount(() => opener?.focus?.({ preventScroll: true }))
useCover(() => props.open, () => (props.persistent ? undefined : () => emit('close')))
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="open" class="overlay" :class="{ 'room-layout': roomLayout }" @click.self="!persistent && emit('close')" @keydown="onKeydown">
        <div ref="card" class="dialog" :class="{ wide }" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <header>
            <h2 :id="titleId"><HandIcon v-if="icon" class="mark" :name="icon" :size="20" />{{ title }}</h2>
            <button v-if="!persistent" class="icon-button" type="button" aria-label="关闭" @click="emit('close')"><X :size="20" /></button>
          </header>
          <div class="body"><slot /></div>
          <footer v-if="$slots.footer"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 100; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 20px; background: var(--scrim); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); }
.dialog { width: 100%; max-width: 440px; max-height: min(86dvh, 820px); display: flex; flex-direction: column; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 22px; border-image: var(--nib-sheet); background: var(--feast-corner, none) no-repeat right -28px top -28px, radial-gradient(var(--halftone) 1px, transparent 1px) 0 0 / 14px 14px, var(--surface); box-shadow: var(--shadow-float); outline: none; }
.wide { max-width: 720px; }
header { flex: none; display: flex; align-items: center; gap: 10px; padding: 14px 14px 11px 20px; border-bottom: 1px solid var(--border); }
h2 { flex: 1; min-width: 0; font-size: 16px; font-weight: 800; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mark { margin-right: 7px; }
header .icon-button { width: 34px; height: 34px; border: 1px solid var(--border-strong); border-radius: 10px; border-image: var(--nib-sm); background: var(--surface-2); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); } header .icon-button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.body { flex: 1; min-height: 0; overflow: auto; padding: 18px 20px 22px; overscroll-behavior: contain; }
footer { flex: none; padding: 14px 20px 18px; border-top: 1px solid var(--border); }
.dialog-enter-active, .dialog-leave-active { transition: opacity .18s ease; }
.dialog-enter-active .dialog { transition: transform .36s var(--ease-spring); }
.dialog-leave-active .dialog { transition: transform .16s ease; }
.dialog-enter-from, .dialog-leave-to { opacity: 0; }
.dialog-enter-from .dialog { transform: translateY(28px) scale(.96); }
.dialog-leave-to .dialog { transform: scale(.98); }
@media (max-width: 640px) {
  .overlay { place-items: end stretch; padding: 12px 12px calc(12px + env(safe-area-inset-bottom)); }
  .dialog { max-width: none; max-height: 86dvh; }
  .dialog-enter-from .dialog, .dialog-leave-to .dialog { transform: translateY(60%); }
  .body { padding: 16px 16px 18px; } header { padding-left: 16px; } footer { padding: 12px 16px 14px; }
}
/* 房规由 Teleport 挂在 body 下，避让安全区和限宽都从本层开始。 */
.room-layout { padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); }
.room-layout .dialog { position: relative; max-height: min(86dvh, 100%); }
.room-layout .body { flex: 0 1 auto; }
@media (orientation: portrait) {
  .room-layout { place-items: end center; }
  .room-layout .dialog { max-width: 560px; }
}
@media (orientation: landscape) and (min-width: 1024px) {
  .room-layout .wide { max-width: 880px; }
}
@media (orientation: landscape) and (max-height: 500px) {
  .room-layout { place-items: center; padding: max(4px, env(safe-area-inset-top)) max(4px, env(safe-area-inset-right)) max(4px, env(safe-area-inset-bottom)) max(4px, env(safe-area-inset-left)); }
  .room-layout .dialog { max-width: 880px; max-height: 100%; }
  .room-layout header { height: 44px; padding: 0 8px 0 12px; }
  .room-layout h2 { padding-right: 110px; }
  .room-layout footer { position: absolute; top: 2px; right: 52px; width: 102px; border: 0; padding: 0; }
  .room-layout footer :deep(.ui-button) { min-height: 38px; padding-inline: 8px; }
  .room-layout .body { padding: clamp(4px, 1.5vmin, 8px) clamp(8px, 3vmin, 16px); }
}
</style>
