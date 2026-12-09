<script setup lang="ts">
import { ref } from 'vue'

/** 生成中（streaming / detached）时输入框和发送按钮都禁用 */
const props = defineProps<{
  disabled?: boolean
}>()

const emit = defineEmits<{
  send: [text: string]
}>()

const input = ref('')

function handleSend() {
  const text = input.value.trim()
  if (!text || props.disabled) return
  emit('send', text)
  input.value = ''
}

function onKeydown(e: KeyboardEvent) {
  // Enter 发送，Shift+Enter 换行
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault()
    handleSend()
  }
}
</script>

<template>
  <footer class="chat-input-area">
    <textarea
      v-model="input"
      aria-label="对话内容"
      class="chat-input"
      :placeholder="disabled ? '上一条还在生成中…' : '请输入你的问题'"
      :disabled="disabled"
      title="Enter 发送，Shift+Enter 换行"
      rows="2"
      @keydown="onKeydown"
    ></textarea>
    <button
      class="chat-send-btn"
      aria-label="发送消息"
      :disabled="disabled || !input.trim()"
      @click="handleSend"
    >
      <AppIcon name="top" :size="21" />
    </button>
  </footer>
</template>

<style scoped>
.chat-input-area { flex: none; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr) 44px; gap: 8px; align-items: end; margin: 0 clamp(12px, 4vw, 32px); padding: 8px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.chat-input-area:focus-within { border-color: var(--accent); }
.chat-input { width: 100%; min-width: 0; box-sizing: border-box; border: 0; outline: 0; padding: 6px 8px; background: transparent; color: var(--text-h); font: inherit; font-size: max(16px, 1rem); line-height: 1.5; resize: none; }
.chat-send-btn { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--accent); color: var(--on-accent); cursor: pointer; transition: transform 150ms var(--ease-out); }
.chat-send-btn:active:enabled { transform: scale(.92); }
.chat-send-btn:disabled { background: var(--code-bg); color: var(--text); cursor: default; }
</style>
