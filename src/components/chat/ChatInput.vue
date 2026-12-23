<script setup lang="ts">
import { ArrowUp, Square } from 'lucide-vue-next'
import { motion } from 'motion-v'
import { nextTick, onMounted, ref, watch } from 'vue'
import { spring } from '../../design-system/motion'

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
    <textarea ref="area" v-model="text" rows="1" maxlength="4000" aria-label="对话内容" placeholder="问点什么" enterkeyhint="send" @keydown="onKeydown" />
    <motion.button v-if="stoppable" class="send stop" type="button" aria-label="停止生成" :while-press="{ scale: 0.86 }" :transition="spring" @click="emit('stop')"><Square :size="15" fill="currentColor" /></motion.button>
    <motion.button v-else class="send" type="button" aria-label="发送" :disabled="busy || !text.trim()" :while-press="{ scale: 0.86 }" :transition="spring" @click="submit"><ArrowUp :size="20" :stroke-width="2.4" /></motion.button>
  </div>
</template>

<style scoped>
.composer { display: flex; align-items: flex-end; gap: 8px; padding: 7px; border: 1px solid var(--border); border-radius: 24px; background: var(--surface); box-shadow: var(--shadow-2); transition: border-color .15s; }
.composer:focus-within { border-color: var(--accent-border); }
textarea { flex: 1; min-width: 0; max-height: 180px; padding: 8px 6px 8px 14px; border: 0; outline: 0; resize: none; background: transparent; color: var(--text-h); font-size: 16px; line-height: 1.5; }
textarea::placeholder { color: var(--text-faint); }
.send { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); transition: background-color .15s, opacity .15s; }
.send:disabled { background: var(--surface-3); color: var(--text-faint); }
.stop { background: var(--text-h); color: var(--surface); }
</style>
