<script setup lang="ts">
/**
 * 打字面板：单人练习与好友 PK 共用。
 * 用一个透明的 textarea 接收输入，中文输入法的组字过程不计入成绩，上屏后才判定。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { play } from '../../design-system/sound'
import type { TypingMode } from '../../games/typing/texts'

export interface TypingProgress { index: number; correct: number; keys: number; wrong: number }
const props = defineProps<{ text: string; mode: TypingMode; disabled?: boolean; rival?: number }>()
const emit = defineEmits<{ begin: []; edit: [keep: number, added: string]; progress: [value: TypingProgress] }>()

const typed = ref('')
const composing = ref('')
const focused = ref(false)
const field = ref<HTMLTextAreaElement | null>(null)
const view = ref<HTMLElement | null>(null)
let keys = 0
let wrong = 0
let started = false

/** 只渲染光标附近的一段，长文本也不会卡 */
const chars = computed(() => [...props.text].map((c, i) => ({ c, i })))
const lines = computed(() => {
  const out: Array<Array<{ c: string; i: number }>> = [[]]
  for (const item of chars.value) { out.at(-1)!.push(item); if (item.c === '\n') out.push([]) }
  return out
})
const cursor = computed(() => typed.value.length)
const currentLine = computed(() => lines.value.findIndex((l) => l.length && l.at(-1)!.i >= cursor.value))
const visible = computed(() => { const at = Math.max(0, currentLine.value - 2); return lines.value.slice(at, at + 12) })
const stateOf = (i: number) => (i >= cursor.value ? '' : typed.value[i] === props.text[i] ? 'ok' : 'bad')

function accept(next: string) {
  if (props.disabled) return sync()
  next = next.slice(0, props.text.length)
  const before = typed.value
  if (next === before) return sync()
  let keep = 0
  while (keep < before.length && before[keep] === next[keep]) keep++
  const added = next.slice(keep).split('').map((c, i) => c === props.text[keep + i] ? c : '□').join('')
  if (!started && next.length) { started = true; emit('begin') }
  emit('edit', keep, added)
  if (added.length) {
    for (let i = keep; i < next.length; i++) {
      keys++
      const good = next[i] === props.text[i]
      if (!good) wrong++
      play('key')
      if (!good) play('error')
    }
    // 代码换行后自动补缩进，和编辑器的习惯一致
    if (next.endsWith('\n') && props.text[next.length - 1] === '\n') while (props.text[next.length] === ' ') next += ' '
  } else if (next.length < before.length) play('tick')
  typed.value = next.slice(0, props.text.length)
  let correct = 0
  for (let i = 0; i < typed.value.length; i++) if (typed.value[i] === props.text[i]) correct++
  emit('progress', { index: typed.value.length, correct, keys, wrong })
  sync()
}
/** 输入框内容始终与已接受的文本一致，光标固定在末尾 */
function sync() { const el = field.value; if (!el) return; if (el.value !== typed.value) el.value = typed.value; el.setSelectionRange(el.value.length, el.value.length) }
function onInput(e: Event) { if (!(e as InputEvent).isComposing) accept((e.target as HTMLTextAreaElement).value) }
function onCompose(e: CompositionEvent) { composing.value = e.type === 'compositionend' ? '' : e.data }
function onComposeEnd(e: CompositionEvent) { onCompose(e); accept((e.target as HTMLTextAreaElement).value) }
function onKeydown(e: KeyboardEvent) {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key) && !e.isComposing) e.preventDefault()
}
watch(currentLine, () => nextTick(() => view.value?.querySelector('.now')?.scrollIntoView?.({ block: 'nearest' })))
const focus = () => field.value?.focus({ preventScroll: true })
function reset() { typed.value = ''; composing.value = ''; keys = wrong = 0; started = false; sync() }
function restore(receipt: { text: string; keys: number; wrong: number }) {
  typed.value = receipt.text; keys = receipt.keys; wrong = receipt.wrong; started = true; sync()
}
defineExpose({ focus, reset, restore })
onMounted(() => { if (matchMedia('(pointer: fine)').matches) focus() })
</script>

<template>
  <div class="board" :class="[mode, { off: disabled }]" @click="focus">
    <textarea ref="field" :disabled="disabled" aria-label="在这里打字" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" @input="onInput" @compositionstart="onCompose" @compositionupdate="onCompose" @compositionend="onComposeEnd" @keydown="onKeydown" @paste.prevent @drop.prevent @focus="focused = true" @blur="focused = false" />
    <div ref="view" class="text" aria-hidden="true">
      <p v-for="line in visible" :key="line[0]?.i ?? 'end'"><template v-for="ch in line" :key="ch.i"><span v-if="ch.i === cursor && composing" class="ime">{{ composing }}</span><span :class="[stateOf(ch.i), { now: ch.i === cursor, rival: ch.i === rival }]">{{ ch.c === '\n' ? (mode === 'code' || ch.i === cursor ? '↵' : '') : ch.c }}</span></template></p>
    </div>
    <p v-if="!focused && !disabled" class="wake">点这里开始打字</p>
  </div>
</template>

<style scoped>
.board { position: relative; overflow: hidden; height: 100%; min-height: 180px; padding: 22px 26px; border: 1px solid var(--border); border-radius: 22px; background: var(--surface); cursor: text; }
/* 16px 避免 iOS 聚焦时放大页面 */
textarea { position: absolute; left: 0; bottom: 0; width: 100%; height: 40px; padding: 0; border: 0; opacity: 0; font-size: 16px; resize: none; pointer-events: none; }
.text { height: 100%; overflow: hidden; color: var(--text-faint); font-size: clamp(20px, 2.6vw, 27px); line-height: 1.85; letter-spacing: .02em; }
.text p { min-height: 1.85em; overflow-wrap: anywhere; }
.code .text { font: 500 clamp(14px, 1.7vw, 18px)/1.75 var(--mono); letter-spacing: 0; }
.code .text p { min-height: 1.75em; white-space: pre-wrap; }
.ok { color: var(--text-h); }
.bad { color: var(--danger); background: color-mix(in srgb, var(--danger) 16%, transparent); border-radius: 3px; }
.now { position: relative; }
.now::before { content: ''; position: absolute; left: -1.5px; top: 12%; width: 3px; height: 76%; border-radius: 2px; background: var(--accent); animation: blink 1.1s steps(2) infinite; }
.rival { box-shadow: -2px 0 0 var(--hue-toys); }
.ime { color: var(--accent); text-decoration: underline; text-underline-offset: 5px; }
@keyframes blink { 50% { opacity: .25; } }
.off { cursor: default; } .off .now::before { display: none; }
.wake { position: absolute; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--surface) 72%, transparent); backdrop-filter: blur(3px); color: var(--text-h); font-size: 16px; }
@media (max-width: 640px) { .board { padding: 14px 16px; border-radius: 18px; } }
</style>
