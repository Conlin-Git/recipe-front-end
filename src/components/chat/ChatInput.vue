<script setup lang="ts">
import { SendHorizontal, Square } from 'lucide-vue-next'
import { nextTick, onMounted, ref, watch } from 'vue'

const props = defineProps<{ busy?: boolean; stoppable?: boolean }>()
const emit = defineEmits<{ send: [text: string]; stop: [] }>()
const text = defineModel<string>({ default: '' })
const area = ref<HTMLTextAreaElement | null>(null)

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
  <div class="composer">
    <textarea ref="area" v-model="text" rows="1" maxlength="4000" aria-label="对话内容" placeholder="继续追问，或换个话题" enterkeyhint="send" @keydown="onKeydown" />
    <button v-if="stoppable" class="send stop" type="button" aria-label="停止生成" @click="emit('stop')"><Square :size="13" fill="currentColor" />停止</button>
    <button v-else class="send" type="button" aria-label="发送" :disabled="busy || !text.trim()" @click="submit"><SendHorizontal :size="15" />发送</button>
  </div>
</template>

<style scoped>
.composer { display: flex; align-items: flex-end; gap: 10px; padding: 10px; border: 1px solid var(--border-strong); border-radius: 16px; background: var(--surface-2); transition: border-color .2s, box-shadow .25s; }
.composer:focus-within { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-bg); }
textarea { flex: 1; min-width: 0; max-height: 180px; padding: 8px 6px 8px 14px; border: 0; outline: 0; resize: none; background: transparent; color: var(--text-h); font-size: 16px; line-height: 1.6; }
textarea::placeholder { color: var(--text-faint); font-size: 14.5px; }
.send { flex: none; display: inline-flex; align-items: center; gap: 8px; height: 42px; padding: 0 20px; border: 0; border-radius: 12px; background: var(--accent-solid); color: #fff; font-size: 13px; font-weight: 600; transition: transform .28s var(--ease-spring), opacity .2s; }
.send:hover:enabled { transform: translateY(-1px); } .send:active:enabled { transform: scale(.955); }
.send:disabled { opacity: .45; }
.stop { background: var(--surface-3); color: var(--text-h); }
</style>
