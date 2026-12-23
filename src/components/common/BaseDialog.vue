<script setup lang="ts">
/**
 * 通用弹窗：桌面居中卡片，手机为底部抽屉。
 * Esc / 点遮罩 / × 关闭；打开时把焦点移入并锁在弹窗内，关闭后还给触发元素。
 */
import { X } from 'lucide-vue-next'
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<{ title: string; open: boolean; wide?: boolean; persistent?: boolean }>(), {})
const emit = defineEmits<{ close: [] }>()
const card = ref<HTMLElement | null>(null)
const titleId = useId()
let opener: HTMLElement | null = null

function focusables() {
  return [...(card.value?.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])]
    .filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null)
}
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.isComposing) {
    event.stopPropagation()
    if (!props.persistent) emit('close')
  } else if (event.key === 'Tab') {
    const items = focusables()
    const first = items[0], last = items.at(-1)
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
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
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog">
      <div v-if="open" class="overlay" @click.self="!persistent && emit('close')" @keydown="onKeydown">
        <div ref="card" class="dialog" :class="{ wide }" role="dialog" aria-modal="true" :aria-labelledby="titleId" tabindex="-1">
          <header>
            <h2 :id="titleId">{{ title }}</h2>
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
.overlay { position: fixed; inset: 0; z-index: 100; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; padding: 20px; background: var(--scrim); backdrop-filter: blur(3px); }
.dialog { width: 100%; max-width: 420px; max-height: min(86dvh, 820px); display: flex; flex-direction: column; border: 1px solid var(--border-strong); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-3); outline: none; }
.wide { max-width: 720px; }
header { display: flex; align-items: center; gap: 12px; padding: 22px 18px 10px 28px; }
h2 { flex: 1; min-width: 0; font-size: 17px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.body { flex: 1; min-height: 0; overflow: auto; padding: 12px 28px 28px; overscroll-behavior: contain; }
footer { padding: 16px 28px 22px; border-top: 1px solid var(--border); }
.dialog-enter-active, .dialog-leave-active { transition: opacity .18s ease; }
.dialog-enter-active .dialog { transition: transform .34s var(--ease-spring); }
.dialog-leave-active .dialog { transition: transform .16s ease; }
.dialog-enter-from, .dialog-leave-to { opacity: 0; }
.dialog-enter-from .dialog { transform: scale(.92) translateY(12px); }
.dialog-leave-to .dialog { transform: scale(.98); }
@media (max-width: 640px) {
  .overlay { place-items: end stretch; padding: 0; }
  .dialog { max-width: none; max-height: 90dvh; border-width: 1px 0 0; border-radius: 20px 20px 0 0; padding-bottom: env(safe-area-inset-bottom); }
  .dialog-enter-from .dialog, .dialog-leave-to .dialog { transform: translateY(100%); }
  header { padding: 20px 14px 8px 22px; }
  .body { padding-inline: 22px; }
}
</style>
