<script setup lang="ts">
import { Check, Copy, RotateCcw } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import type { Message } from '../../types/chat'
import { createAnswerPresentation, presentAnswer } from '../../utils/answerPresentation'
import { plainAnswer } from '../../utils/plainAnswer'
import { sanitizeHtml } from '../../utils/sanitize'
import { copyText } from '../../utils/share'
import UserAvatar from '../common/UserAvatar.vue'
import MascotFigure from '../mascot/MascotFigure.vue'

const props = defineProps<{
  message: Message
  avatarUrl?: string | null
  /** SSE 流式输出中：内容尾部显示闪烁光标 */
  streaming?: boolean
  canRetry?: boolean
  /** 还在排队：前面有几位 */
  ahead?: number
}>()
const emit = defineEmits<{ retry: [] }>()

const bubble = ref<HTMLElement>()
const copied = ref(false)
const presentation = createAnswerPresentation()
const html = computed(() => (props.message.html ? sanitizeHtml(props.message.html) : ''))
/** 还没有排好版的回答：先去掉图片链接和星号井号，写完换成上面那份。自己发的话原样 */
const words = computed(() => (props.message.role === 'assistant' ? plainAnswer(props.message.content) : props.message.content))

/** 正文高亮与代码块复制按钮；同一帧内的多次流式更新只处理一次。 */
let frame = 0
function schedule() {
  if (props.streaming && !props.message.html) return
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    await nextTick()
    const content = bubble.value?.querySelector<HTMLElement>('.message-html, .message-text')
    if (content && props.message.role === 'assistant') presentAnswer(content, !!props.streaming, presentation)
    bubble.value?.querySelectorAll('pre').forEach((pre) => {
      if (pre.querySelector('.code-copy-btn')) return
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'code-copy-btn'
      btn.textContent = '复制'
      pre.appendChild(btn)
    })
  })
}
watch(() => [html.value, props.message.content, props.streaming], schedule, { immediate: true, flush: 'post' })
const timers = new Set<ReturnType<typeof setTimeout>>()
onBeforeUnmount(() => { cancelAnimationFrame(frame); timers.forEach(clearTimeout) })

async function copy(text: string, onDone: (ok: boolean) => void) {
  if (!(await copyText(text))) { toast.error('浏览器不允许复制，请手动选择文字'); return }
  play('notify')
  onDone(true)
  const timer = setTimeout(() => { timers.delete(timer); onDone(false) }, 1500)
  timers.add(timer)
}
function copyAnswer() { void copy(props.message.content, (ok) => { copied.value = ok }) }

/** 按钮随 v-html 重建，点击监听挂在气泡容器上 */
function onBubbleClick(event: MouseEvent) {
  const btn = (event.target as HTMLElement).closest<HTMLElement>('.code-copy-btn')
  const pre = btn?.closest('pre')
  if (!btn || !pre) return
  void copy(pre.querySelector('code')?.innerText ?? '', (ok) => {
    btn.textContent = ok ? '✓ 已复制' : '复制'
    btn.classList.toggle('done', ok)
  })
}
</script>

<template>
  <div class="message-row" :class="message.role">
    <UserAvatar v-if="message.role === 'assistant'" role="assistant" :size="30" class="face" />
    <div class="stack">
      <div ref="bubble" class="message-bubble" :class="message.role" @click="onBubbleClick">
        <!-- 服务端已消毒，这里用 DOMPurify 再清洗一次 -->
        <div v-if="html" class="message-html" v-html="html" />
        <span v-else-if="words" class="message-text">{{ words }}</span>
        <span v-else class="typing" role="status"><MascotFigure :size="42" :mood="ahead ? 'calm' : 'write'" />{{ ahead ? `前面还有 ${ahead} 位，轮到了方糖马上写` : '方糖沙沙写字中…' }}</span>
        <span v-if="streaming && (html || words)" class="cursor" />
        <div v-if="message.role === 'assistant' && message.content && !streaming" class="actions">
          <button type="button" data-silent :class="{ done: copied }" @click="copyAnswer"><Check v-if="copied" :size="14" /><Copy v-else :size="14" />{{ copied ? '已复制' : '复制' }}</button>
          <button v-if="canRetry" type="button" @click="emit('retry')"><RotateCcw :size="14" />重新回答</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.message-row { display: flex; align-items: flex-start; gap: 14px; animation: message-in .34s var(--ease-spring); }
@keyframes message-in { from { opacity: 0; transform: translateY(10px) scale(.985); } }
.message-row.user { justify-content: flex-end; }
.face { margin-top: 3px; }
.stack { min-width: 0; max-width: 100%; }
.assistant .stack { flex: 1; }
.user .stack { max-width: min(86%, 560px); }
.message-bubble { min-width: 0; font-size: 15px; line-height: 1.85; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-h); }
.message-bubble.user { padding: 10px 15px; border-radius: 15px 15px 4px 15px; background: var(--accent-solid); color: var(--on-accent); line-height: 1.65; box-shadow: 0 2.5px 0 var(--accent-dark); }
.message-bubble.assistant { padding: 14px 18px; border: 1.5px solid var(--border); border-radius: 15px 15px 15px 4px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.actions { display: flex; gap: 10px; margin-top: 18px; white-space: normal; }
.actions button { display: inline-flex; align-items: center; gap: 7px; min-height: 34px; padding: 0 14px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 12.5px; line-height: 1; transition: transform .28s var(--ease-spring), border-color .2s, color .2s; }
.actions button:active { transform: scale(.955); }
.actions button:hover { border-color: var(--border-strong); color: var(--text-h); }
.actions .done, .actions .done:hover { border-color: transparent; background: var(--emerald-bg); color: var(--emerald); }

/* 富文本内容排版（v-html 内部元素需用 :deep 穿透 scoped） */
.message-html {
  line-height: 1.9;
  /* 覆盖气泡的 pre-wrap：HTML 源码里标签间的换行不能再渲染成空行 */
  white-space: normal;
}

.message-html :deep(h1),
.message-html :deep(h2),
.message-html :deep(h3),
.message-html :deep(h4) {
  margin: 1.15rem 0 .5rem;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.4;
}

.message-html :deep(h1:first-child),
.message-html :deep(h2:first-child),
.message-html :deep(h3:first-child),
.message-html :deep(p:first-child) {
  margin-top: 0;
}

.message-html :deep(p) {
  margin: .6rem 0;
}

.message-html :deep(ul),
.message-html :deep(ol) {
  margin: 0.375rem 0;
  padding-left: 1.375rem;
}

.message-html :deep(ul) { list-style: disc; }
.message-html :deep(ol) { list-style: decimal; }
.message-html :deep(li::marker) { color: var(--text-faint); }
.message-html :deep(a) { color: var(--accent); text-underline-offset: 3px; text-decoration: underline; }

.message-html :deep(li) {
  margin: 0.4rem 0;
}

/* 步骤配图：固定 4:3 画幅预留位置（防加载时布局抖动），
   未加载完成时显示骨架微光动画，object-fit 裁切适配 */
.message-html :deep(img) {
  display: block;
  width: min(100%, 420px);
  aspect-ratio: 4 / 3;
  object-fit: cover;
  margin: 10px 0;
  border-radius: 14px;
  background: var(--surface-3);
}

.message-html :deep(code) { padding: .12rem .38rem; border-radius: 6px; font-size: .84em; font-family: var(--mono); background: var(--surface-3); }

.message-html :deep(pre) { position: relative; margin: .8rem 0; padding: 14px 16px; border: 1px solid var(--border); border-radius: 14px; overflow-x: auto; white-space: pre; background: var(--surface); }

.message-html :deep(pre code) {
  padding: 0;
  background: transparent;
  /* 覆盖气泡的换行规则：代码保持原样换行，长行交给 pre 滚动 */
  white-space: pre;
  overflow-wrap: normal;
  word-break: normal;
}

/* 代码块复制按钮（JS 注入，事件委托在气泡容器上） */
.message-html :deep(.code-copy-btn) { position: absolute; top: 8px; right: 8px; min-height: 30px; padding: 0 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface); color: var(--text); font: 500 12px var(--sans); opacity: 0; transition: opacity .15s, background-color .15s; }
.message-html :deep(.code-copy-btn.done) { background: var(--emerald-bg); border-color: transparent; color: var(--emerald); }

.message-html :deep(pre:hover .code-copy-btn),
.message-html :deep(.code-copy-btn:focus-visible) {
  opacity: 1;
}

.message-html :deep(.answer-records) { margin: 1rem 0; }
.message-html :deep(.answer-record + .answer-record) { margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--border); }
.message-html :deep(.answer-record p) { margin: .35rem 0; line-height: 1.8; }

.message-html :deep(blockquote) {
  margin: 0.5rem 0;
  padding: 0.25rem 0.75rem;
  border-left: 2px solid var(--border-strong);
  color: var(--text);
}

.message-html :deep(p:last-child),
.message-html :deep(ul:last-child),
.message-html :deep(ol:last-child) {
  margin-bottom: 0;
}

/* SSE 流式光标：细竖线闪烁，跟在最后内容尾部 */
.cursor {
  display: inline-block;
  width: 2px;
  height: 1em;
  margin-left: 0.125rem;
  vertical-align: -0.125em;
  background: var(--accent);
  animation: cursor-blink 0.9s ease infinite;
}

@keyframes cursor-blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0; }
}

/* 等回复：桌灵趴在桌上写字，代替三个圆点 */
.typing { display: inline-flex; align-items: center; gap: 10px; color: var(--text); font-size: 13px; white-space: normal; }

/* No added inline padding: highlighting does not change the original text's measure. */
.message-bubble :deep(.answer-entity) {
  color: inherit;
  border-radius: 4px;
  background: linear-gradient(180deg, transparent 12%, var(--entity-tint) 12%, var(--entity-tint) 92%, transparent 92%);
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.message-bubble :deep(.entity-school) { --entity-tint: color-mix(in srgb, var(--hue-gaokao) 16%, transparent); }
.message-bubble :deep(.entity-major) { --entity-tint: color-mix(in srgb, var(--hue-toys) 15%, transparent); }
.message-bubble :deep(.entity-rank) { --entity-tint: color-mix(in srgb, var(--hue-games) 16%, transparent); font-variant-numeric: tabular-nums; }
.message-bubble :deep(.stream-char) { display: inline-block; animation: answer-char-in 240ms var(--ease-out) both; }
@keyframes answer-char-in {
  from { opacity: .25; transform: translate3d(0, 2px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}

@media (pointer: coarse) { .actions button { min-height: 40px; padding: 0 13px; } }
@media (hover: none) { .message-html :deep(.code-copy-btn) { opacity: 1; } }
@media (max-width: 680px) {
  .face { display: none; }
  .message-bubble.user { padding: 9px 14px; } .message-bubble.assistant { padding: 13px 15px; }
}
</style>
