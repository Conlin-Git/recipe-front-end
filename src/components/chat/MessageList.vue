<script setup lang="ts">
/** 消息滚动区：智能滚底（上翻超过 80px 暂停跟随）、顶部加载更早历史、骨架屏。 */
import { ArrowDown } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { inkIn } from '../../composables/useInkTyping'
import { useChatStore } from '../../stores/chat'
import UiButton from '../ui/UiButton.vue'
import MessageItem from './MessageItem.vue'

const props = defineProps<{ avatarUrl?: string | null; loadMore?: () => Promise<void> }>()
const emit = defineEmits<{ resume: []; retry: [text: string] }>()
const { messages, pending, streaming, detachedGenerating, loadingHistory, currentConversationId, hasMoreHistory, queueAhead } = storeToRefs(useChatStore())

const FOLLOW_THRESHOLD = 80
const TOP_THRESHOLD = 60
const list = ref<HTMLElement | null>(null)
const following = ref(true)
const loadingOlder = ref(false)
const busy = computed(() => pending.value || streaming.value || detachedGenerating.value)

let frame = 0
let observer: ResizeObserver | null = null
function toBottom(smooth = false) {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => {
    const el = list.value
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  })
}
function resumeFollow() { following.value = true; toBottom(true) }

let lastTop = 0
function onScroll() {
  const el = list.value
  if (!el) return
  const gap = el.scrollHeight - el.scrollTop - el.clientHeight
  // 只有用户主动上翻才暂停跟随；内容变高造成的距离变化不算
  if (el.scrollTop < lastTop - 2 && gap > FOLLOW_THRESHOLD) following.value = false
  else if (gap < FOLLOW_THRESHOLD / 2) following.value = true
  lastTop = el.scrollTop
  if (el.scrollTop < TOP_THRESHOLD) void loadOlder()
}
async function loadOlder() {
  const el = list.value
  if (!el || !props.loadMore || loadingOlder.value || !hasMoreHistory.value || loadingHistory.value) return
  loadingOlder.value = true
  const cid = currentConversationId.value
  const height = el.scrollHeight
  const top = el.scrollTop
  try {
    await props.loadMore()
    await nextTick()
    if (currentConversationId.value !== cid) return // 途中切了会话，滚动位置归新会话管
    // 前插后补偿高度，让视口停在原来的消息上
    el.scrollTop = el.scrollHeight - height + top
  } catch { /* 网络失败时停在原处，再次上滑会重试 */ } finally {
    if (currentConversationId.value === cid) loadingOlder.value = false
  }
}

// 自己刚发出消息：无论停在哪里都回到底部
watch(() => messages.value.at(-1)?.key, () => {
  if (loadingOlder.value) return
  if (messages.value.at(-1)?.role === 'assistant' && busy.value) following.value = true
  if (following.value) toBottom()
  // 刚落笔的那一句：墨水晕开再吃进纸里。载入的历史都带着服务端编号，也不在等回答，不会触发
  const sent = messages.value.at(-2)
  if (pending.value && sent?.role === 'user' && !sent.id) void nextTick(() => inkIn([...(list.value?.querySelectorAll('.message-bubble.user') ?? [])].at(-1)))
})
watch(currentConversationId, () => { loadingOlder.value = false; following.value = true; toBottom() })
onMounted(() => {
  const content = list.value?.firstElementChild
  if (!content) return
  // 图片加载、流式增高统一由内容尺寸变化驱动，不逐 token 监听
  observer = new ResizeObserver(() => { if (following.value && !loadingOlder.value) toBottom() })
  observer.observe(content)
})
onBeforeUnmount(() => { cancelAnimationFrame(frame); observer?.disconnect() })

/**
 * 步骤图原图 404 时回退到 200_ 缩略图，缩略图也失败就隐藏占位。
 * 永不重新赋值相同 URL，否则会触发 error → 赋值 → error 的死循环。
 */
function onImgError(e: Event) {
  const img = e.target
  if (!(img instanceof HTMLImageElement)) return
  const next = img.src.replace(/\/([^/]+)$/, '/200_$1')
  if (img.src.includes('/200_') || next === img.src) img.style.display = 'none'
  else img.src = next
}
/** 输入区被键盘顶起、列表变矮之后：原来停在底部的还停在底部 */
const settle = () => { if (following.value) toBottom() }
defineExpose({ resumeFollow, settle })
</script>

<template>
  <div class="wrap">
    <div ref="list" class="scroll" @scroll.passive="onScroll" @error.capture="onImgError">
      <div class="column">
        <div v-if="loadingHistory" class="skeletons" aria-label="正在加载历史消息">
          <div class="skeleton" style="width: 46%; margin-left: auto" /><div class="skeleton tall" /><div class="skeleton" style="width: 34%; margin-left: auto" /><div class="skeleton tall" style="width: 78%" />
        </div>
        <template v-else>
          <p v-if="loadingOlder" class="note">加载更早的消息…</p>
          <slot v-if="!messages.length" name="empty" />
          <MessageItem
            v-for="(msg, index) in messages" :key="msg.key" :message="msg" :avatar-url="avatarUrl"
            :streaming="streaming && index === messages.length - 1 && msg.role === 'assistant'"
            :ahead="streaming && index === messages.length - 1 && msg.role === 'assistant' ? queueAhead : 0"
            :can-retry="!busy && index === messages.length - 1 && msg.role === 'assistant'"
            @retry="index > 0 && emit('retry', messages[index - 1]?.content ?? '')"
          />
          <div v-if="detachedGenerating" class="resume"><span>连接中断，回答仍在后台生成</span><UiButton size="sm" @click="emit('resume')">继续查看</UiButton></div>
        </template>
      </div>
    </div>
    <Transition name="rise">
      <button v-if="!following && messages.length" class="to-bottom" type="button" @click="resumeFollow"><ArrowDown :size="16" />回到底部</button>
    </Transition>
  </div>
</template>

<style scoped>
.wrap { position: relative; flex: 1; min-height: 0; display: flex; }
.scroll { flex: 1; min-width: 0; overflow: hidden auto; overscroll-behavior: contain; overflow-anchor: none; }
.column { display: flex; flex-direction: column; gap: 28px; width: 100%; max-width: 820px; min-height: 100%; margin: 0 auto; padding: 28px 22px 36px; }
.note { text-align: center; font-size: 13px; color: var(--text-faint); }
.skeletons { display: grid; gap: 22px; }
.skeletons .skeleton { height: 44px; border-radius: 16px; }
.skeletons .tall { height: 132px; }
.resume { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; font-size: 14px; }
.to-bottom { position: absolute; left: 50%; bottom: 14px; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border: 1px solid var(--border); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 13px; box-shadow: var(--shadow-2); transform: translateX(-50%); }
.rise-enter-active { transition: opacity .15s, transform .34s var(--ease-spring); }
.rise-leave-active { transition: opacity .12s; }
.rise-enter-from { opacity: 0; transform: translate(-50%, 14px); }
.rise-leave-to { opacity: 0; }
@media (max-width: 767px) { .column { padding: 20px 14px 28px; gap: 24px; } }
</style>
