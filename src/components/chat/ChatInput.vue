<script setup lang="ts">
import { SendHorizontal, Square } from 'lucide-vue-next'
import { nextTick, onMounted, ref, watch } from 'vue'
import { useInkTyping } from '../../composables/useInkTyping'

const props = defineProps<{ busy?: boolean; stoppable?: boolean }>()
const emit = defineEmits<{ send: [text: string]; stop: [] }>()
const text = defineModel<string>({ default: '' })
const area = ref<HTMLTextAreaElement | null>(null)
const ink = useInkTyping()

function resize() {
  const el = area.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 180)}px`
}
watch(text, () => nextTick(resize))
onMounted(() => {
  resize()
  if (matchMedia('(pointer: fine)').matches) area.value?.focus()
})
function submit() {
  const value = text.value.trim()
  if (!value || props.busy) return
  emit('send', value)
  text.value = ''
}
function onKeydown(e: KeyboardEvent) {
  // Enter 发送、Shift+Enter 换行；触屏键盘的回车只换行，用按钮发送
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229 && matchMedia('(pointer: fine)').matches) {
    e.preventDefault()
    submit()
  }
}
</script>

<template>
  <div class="composer season-paper">
    <textarea ref="area" v-model="text" v-on="ink" rows="1" maxlength="4000" aria-label="对话内容" placeholder="继续问方糖…" enterkeyhint="send" @keydown="onKeydown" />
    <button v-if="stoppable" class="send stop" type="button" aria-label="停止生成" @click="emit('stop')"><Square :size="13" fill="currentColor" />停止</button>
    <button v-else class="send" type="button" aria-label="发送" :disabled="busy || !text.trim()" @click="submit"><SendHorizontal :size="15" />发送</button>
  </div>
</template>

<style scoped>
.composer { position: relative; z-index: 2; display: flex; align-items: flex-end; gap: 8px; padding: 6px 6px 8px; overflow: hidden; border: 1.5px solid var(--season-border); border-radius: 15px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s; }
.composer:focus-within { border-color: var(--accent); }
textarea { flex: 1; min-width: 0; max-height: 180px; padding: 6px 4px 6px 10px; border: 0; outline: 0; resize: none; background: transparent; color: var(--text-h); font-size: 16px; line-height: 1.6; }
textarea::placeholder { color: var(--text-faint); font-size: 14px; }
.send { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 38px; padding: 0 15px; border: 0; border-radius: 11px; background: var(--accent-solid); color: var(--on-accent); font-size: 13px; font-weight: 800; box-shadow: 0 2.5px 0 var(--accent-dark); transition: transform .18s var(--ease-spring), box-shadow .14s, opacity .2s; }
.send:active:enabled { transform: translateY(2.5px); box-shadow: 0 0 0 var(--accent-dark); }
.send:disabled { opacity: .5; }
.stop { background: var(--surface-3); color: var(--text-h); box-shadow: 0 2.5px 0 var(--edge-3d); }
</style>
