<script setup lang="ts">
/** 会话侧栏：桌面可收起，手机为顶栏下方滑出的抽屉。支持搜索、按时间分组与删除二次确认。 */
import { Plus, Search, Trash2, X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import { useChatStore } from '../../stores/chat'
import type { Conversation } from '../../types/chat'
import BaseDialog from '../common/BaseDialog.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{ open: boolean; collapsed?: boolean; loading?: boolean; remove: (id: number) => Promise<void>; more: () => Promise<void> }>()
const emit = defineEmits<{ close: []; select: [id: number]; create: [] }>()
const { conversations, currentConversationId, generatingIds, hasMoreConversations } = storeToRefs(useChatStore())
const keyword = ref('')
const target = ref<Conversation | null>(null)
const removing = ref(false)
const failure = ref('')

const DAY = 86400_000
const groups = computed(() => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = today.getTime()
  const buckets = [
    { label: '今天', from: start }, { label: '昨天', from: start - DAY },
    { label: '近 7 天', from: start - 7 * DAY }, { label: '近 30 天', from: start - 30 * DAY }, { label: '更早', from: -Infinity },
  ].map((b) => ({ ...b, items: [] as Conversation[] }))
  const word = keyword.value.trim().toLowerCase()
  for (const conv of conversations.value) {
    if (word && !conv.title.toLowerCase().includes(word)) continue
    const time = new Date(conv.updated_at).getTime()
    buckets.find((b) => time >= b.from)?.items.push(conv)
  }
  return buckets.filter((b) => b.items.length)
})

const fetching = ref(false), missed = ref(false)
async function older() {
  fetching.value = true
  missed.value = false
  try { await props.more() } catch { missed.value = true } finally { fetching.value = false }
}

async function confirmRemove() {
  if (!target.value || removing.value) return
  removing.value = true
  failure.value = ''
  try {
    await props.remove(target.value.id)
    target.value = null
  } catch (e) {
    failure.value = e instanceof Error ? e.message : '删除失败，请重试'
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <Transition name="fade"><div v-if="open" class="backdrop" @click="emit('close')" /></Transition>
  <aside class="sidebar" :class="{ open, collapsed }" :inert="collapsed" aria-label="会话列表">
    <div class="head">
      <UiButton block variant="primary" @click="emit('create')"><Plus :size="16" />新建对话</UiButton>
      <button class="fold" type="button" data-silent aria-label="收起侧栏" @click="emit('close')"><X :size="16" /></button>
    </div>
    <label class="find"><Search :size="15" aria-hidden="true" /><input v-model="keyword" type="search" placeholder="搜索会话" aria-label="搜索会话" /></label>
    <div class="list">
      <template v-if="loading"><div v-for="i in 5" :key="i" class="skeleton row-skeleton" /></template>
      <section v-for="group in groups" :key="group.label">
        <h3>{{ group.label }}</h3>
        <ul>
          <li v-for="conv in group.items" :key="conv.id" :class="{ active: conv.id === currentConversationId }">
            <button class="item" type="button" :aria-current="conv.id === currentConversationId || undefined" @click="emit('select', conv.id)">
              <span class="title">{{ conv.title }}</span>
              <span v-if="generatingIds.includes(conv.id)" class="dot running" title="正在生成" />
              <span v-else-if="conv.unread && conv.id !== currentConversationId" class="dot" title="有新回复" />
            </button>
            <button class="remove" type="button" :aria-label="`删除会话：${conv.title}`" @click="target = conv; failure = ''"><Trash2 :size="15" /></button>
          </li>
        </ul>
      </section>
      <p v-if="!loading && !groups.length" class="empty">{{ keyword ? '没有匹配的会话' : '还没有会话' }}</p>
      <button v-if="hasMoreConversations" class="more" type="button" :disabled="fetching" aria-live="polite" @click="older">{{ fetching ? '正在加载…' : missed ? '没有取到，点这里再试' : '加载更早的会话' }}</button>
    </div>
  </aside>

  <BaseDialog :open="!!target" title="删除这个会话？" @close="target = null">
    <p>「{{ target?.title }}」及其全部消息会被永久删除，无法恢复。</p>
    <p v-if="failure" class="fail" role="alert">{{ failure }}</p>
    <div class="confirm">
      <UiButton @click="target = null">取消</UiButton>
      <UiButton variant="danger" :loading="removing" @click="confirmRemove">删除会话</UiButton>
    </div>
  </BaseDialog>
</template>

<style scoped>
.sidebar { flex: none; width: 264px; margin-right: 16px; display: flex; flex-direction: column; min-height: 0; padding: 16px 12px 12px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-card); transition: margin .3s var(--ease-out), opacity .2s ease, visibility 0s; }
/* 收起：整栏向左滑出自身宽度，右侧聊天区随之铺满 */
.collapsed { margin-left: -264px; margin-right: 0; opacity: 0; visibility: hidden; transition: margin .3s var(--ease-out), opacity .2s ease, visibility 0s .3s; }
.head { display: flex; align-items: center; gap: 8px; padding: 0 4px; } .head .ui-button { flex: 1; }
.fold { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); color: var(--text); transition: transform .28s var(--ease-spring); } .fold:active { transform: scale(.955); }
.find { display: flex; align-items: center; gap: 10px; margin: 14px 4px 8px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--text); }
.find input { flex: 1; min-width: 0; height: 40px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 14px; }
.find:focus-within { box-shadow: 0 0 0 2px var(--accent-border); }
.list { flex: 1; min-height: 0; overflow: auto; }
h3 { padding: 18px 14px 8px; font-size: 12px; font-weight: 500; color: var(--text-faint); }
ul { margin: 0; padding: 0; list-style: none; }
li { position: relative; display: flex; border-radius: 12px; } li + li { margin-top: 4px; }
li:hover { background: var(--surface-2); }
li.active { background: var(--accent-bg); }
.item { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 14px; border: 0; background: none; text-align: left; }
.title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; color: var(--text); }
li:hover .title { color: var(--text-h); }
.active .title { color: var(--accent); font-weight: 550; }
.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--danger); }
.dot.running { background: var(--accent); animation: pulse 1.2s ease-in-out infinite; }
@keyframes pulse { 50% { transform: scale(.6); opacity: .5; } }
.remove { flex: none; width: 36px; border: 0; background: none; display: grid; place-items: center; color: var(--text-faint); opacity: 0; transition: opacity .12s, color .12s; }
li:hover .remove, .remove:focus-visible { opacity: 1; }
.remove:hover { color: var(--danger); }
.empty { padding: 24px 12px; text-align: center; font-size: 14px; color: var(--text-faint); }
.more { width: 100%; min-height: 40px; border: 0; background: none; color: var(--text); font-size: 13px; }
.row-skeleton { height: 34px; margin: 8px 6px; }
.backdrop { display: none; }
.fail { margin-top: 10px; color: var(--danger); font-size: 14px; }
.confirm { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.fade-enter-active, .fade-leave-active { transition: opacity .2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
@media (max-width: 767px) {
  .backdrop { display: block; position: fixed; inset: 0; z-index: 38; background: rgba(0, 0, 0, .5); backdrop-filter: blur(3px); }
  /* 抽屉在固定顶栏之下、底栏之上展开，两条栏始终可点 */
  .sidebar { position: fixed; z-index: 39; inset: calc(var(--nav-h) + var(--safe-t)) auto calc(var(--tabbar-h) + var(--safe-b)) 0; width: min(288px, 82vw); margin: 0; padding: 12px 10px 12px max(10px, env(safe-area-inset-left)); border-width: 0 1px 0 0; border-radius: 0 16px 16px 0; transform: translateX(-104%); visibility: hidden; transition: transform .3s var(--ease-out), visibility 0s .3s; box-shadow: var(--shadow-3); }
  .sidebar.open { transform: none; visibility: visible; transition: transform .3s var(--ease-out); }
  .fold { width: 42px; height: 42px; }
  .item { min-height: 50px; }
}
@media (hover: none) { .remove { opacity: .7; } }
/* 触屏上输入控件小于 16px，iPhone 一点就会放大整页 */
@media (pointer: coarse) { .find input { font-size: 16px; } }
</style>
