<script setup lang="ts">
/**
 * 对话页：会话栏桌面可收起（记住选择），手机为抽屉。会话 id 与地址栏同步，刷新和后退都能回到原会话。
 * 登录校验由路由守卫负责；首页带来的问题存在 ui.draft，登录后进入这里自动发出。
 */
import { ChefHat, Code2, GraduationCap, PanelLeft, SmilePlus } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatInput from '../../components/chat/ChatInput.vue'
import ConversationList from '../../components/chat/ConversationList.vue'
import MessageList from '../../components/chat/MessageList.vue'
import BrandMark from '../../components/shell/BrandMark.vue'
import { useChatStream } from '../../composables/useChatStream'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import { useAuthStore } from '../../stores/auth'
import { useChatStore } from '../../stores/chat'
import { useUiStore } from '../../stores/ui'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const chat = useChatStore()
const { routeDomain, routeRag, pending, streaming, detachedGenerating, loadingHistory, currentConversationId, conversations, messages } = storeToRefs(chat)
const flow = useChatStream()

const drawer = ref(false)
const SIDEBAR_KEY = 'afu_chat_sidebar'
const narrow = matchMedia('(max-width: 767px)')
const isNarrow = ref(narrow.matches)
const collapsed = ref((() => { try { return localStorage.getItem(SIDEBAR_KEY) === 'off' } catch { return false } })())
const onNarrow = (e: MediaQueryListEvent) => { isNarrow.value = e.matches; drawer.value = false }
narrow.addEventListener('change', onNarrow)
onBeforeUnmount(() => narrow.removeEventListener('change', onNarrow))
const sidebarLabel = computed(() => (isNarrow.value ? '会话' : collapsed.value ? '展开侧栏' : '收起侧栏'))
function toggleSidebar() {
  play('slide')
  if (isNarrow.value) { drawer.value = !drawer.value; return }
  collapsed.value = !collapsed.value
  try { localStorage.setItem(SIDEBAR_KEY, collapsed.value ? 'off' : 'on') } catch { /* 仅本次生效 */ }
}
const loadingList = ref(false)
const text = ref('')
const messageList = ref<InstanceType<typeof MessageList> | null>(null)
const title = computed(() => conversations.value.find((c) => c.id === currentConversationId.value)?.title ?? '新对话')
/** 顶栏右侧：这次回答用到了哪类资料，来自服务端的路由结果 */
const SOURCES: Record<string, string> = { recipe: '菜谱图谱 RAG 已命中', dev: '技术书库 RAG 已命中', gaokao: '招生数据已查询' }
const source = computed(() => (routeRag.value ? SOURCES[routeDomain.value] ?? '' : ''))
const busy = computed(() => pending.value || streaming.value || detachedGenerating.value || loadingHistory.value)

const starters = [
  { icon: ChefHat, text: '五花肉和土豆能做什么下饭菜？' },
  { icon: GraduationCap, text: '四川物理类位次 38000，怎么报志愿？' },
  { icon: Code2, text: '用一个小例子讲讲闭包' },
  { icon: SmilePlus, text: '今天有点累，陪我聊两句' },
]

function ask(question: string) {
  drawer.value = false
  void flow.send(question)
  messageList.value?.resumeFollow()
}
function create() {
  drawer.value = false
  flow.startNewConversation()
  if (route.params.id) void router.push('/chat')
}
async function open(id: number) {
  drawer.value = false
  if (id !== Number(route.params.id)) await router.push(`/chat/${id}`)
  else await load(id)
}
async function load(id: number, ready?: Promise<unknown>) {
  try {
    await flow.selectConversation(id, ready)
  } catch (e) {
    toast.error(e instanceof Error ? e.message : '会话加载失败')
    void router.replace('/chat')
  }
}
async function remove(id: number) {
  await flow.removeConversation(id)
  if (Number(route.params.id) === id) void router.replace('/chat')
}

// 新会话拿到 id 后同步到地址栏
watch(currentConversationId, (id) => {
  if (id && id !== Number(route.params.id)) void router.replace(`/chat/${id}`)
})
watch(() => route.params.id, (id) => {
  if (route.name !== 'chat') return
  if (id) { if (Number(id) !== currentConversationId.value) void load(Number(id)) }
  else if (currentConversationId.value) flow.startNewConversation()
})

onMounted(async () => {
  if (!auth.isLoggedIn) return
  flow.startPolling()
  const question = ui.draft.trim()
  const id = Number(route.params.id)
  // 从其他页面回来时 store 里还留着上一个会话，先清掉再按地址加载
  flow.startNewConversation()
  ui.draft = ''
  // 点进某个会话时只看会话，不替用户发东西
  if (question && !id) ask(question)
  loadingList.value = true
  const list = flow.loadConversations()
    .catch((e) => { toast.error(e instanceof Error ? e.message : '会话列表加载失败') })
    .finally(() => { loadingList.value = false })
  // 历史与列表并行：加载期间输入框是锁住的，不会把追问发成新会话
  if (id) await load(id, list)
})
onBeforeUnmount(() => { flow.stopPolling(); flow.stopWatching() })
</script>

<template>
  <div class="chat">
    <ConversationList :open="drawer" :collapsed="collapsed && !isNarrow" :loading="loadingList" :remove="remove" @close="toggleSidebar" @more="flow.loadMoreConversations" @select="open" @create="create" />
    <section class="panel" aria-label="对话">
      <header class="head">
        <button class="toggle" type="button" data-silent :aria-expanded="isNarrow ? drawer : !collapsed" @click="toggleSidebar"><PanelLeft :size="15" />{{ sidebarLabel }}</button>
        <i class="pulse" /><h1>{{ title }}</h1><span v-if="source" class="source">{{ source }}</span>
      </header>
      <MessageList ref="messageList" :avatar-url="auth.user?.avatar_url" :load-more="flow.loadOlderMessages" @resume="flow.resume" @retry="ask">
        <template #empty>
          <div class="welcome">
            <BrandMark :size="52" />
            <h2>想问什么，尽管说</h2>
            <p>菜谱、编程、高考志愿，或者只是聊聊天。</p>
            <ul>
              <li v-for="item in starters" :key="item.text"><button type="button" class="press" @click="ask(item.text)"><component :is="item.icon" :size="18" />{{ item.text }}</button></li>
            </ul>
          </div>
        </template>
      </MessageList>
      <div class="foot">
        <ChatInput v-model="text" :busy="busy" :stoppable="streaming || pending" @send="ask" @stop="flow.stop" />
        <p>{{ messages.length ? '回答由 AI 生成，请核实重要信息' : '阿福会记住同一会话里的上下文' }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.chat { display: flex; width: 100%; max-width: 1152px; min-height: 0; height: 100%; margin: 0 auto; padding: 20px 16px; }
.panel { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-card); }
.head { flex: none; display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 0 22px; border-bottom: 1px solid var(--border); }
.toggle { flex: none; display: inline-flex; align-items: center; gap: 8px; min-height: 34px; padding: 0 13px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 12.5px; white-space: nowrap; transition: transform .28s var(--ease-spring), border-color .2s; } .toggle:hover { border-color: var(--border-strong); } .toggle:active { transform: scale(.955); }
.head h1 { flex: 1; min-width: 0; overflow: hidden; font-size: 14.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.pulse { width: 8px; height: 8px; }
.source { flex: none; padding: 3px 11px; border-radius: 6px; background: var(--surface-2); font-size: 12px; }
.foot { flex: none; width: 100%; max-width: 820px; margin: 0 auto; padding: 0 22px 16px; }
.foot p { padding-top: 10px; text-align: center; font-size: 12px; color: var(--text); }
.welcome { margin: auto 0; padding: 24px 0; }
.welcome h2 { margin-top: 22px; font-size: clamp(22px, 3.4vw, 28px); letter-spacing: -.02em; }
.welcome p { margin-top: 8px; font-size: 14.5px; }
.welcome ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 32px 0 0; padding: 0; list-style: none; }
.welcome li button { display: flex; align-items: flex-start; gap: 13px; width: 100%; height: 100%; min-height: 64px; padding: 17px 19px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); color: var(--text-h); font-size: 13.5px; line-height: 1.65; text-align: left; }
@media (hover: hover) { .welcome li button:hover { border-color: var(--accent-border); transform: translateY(-1px); } }
.welcome li svg { flex: none; margin-top: 2px; color: var(--accent); }
@media (max-width: 767px) {
  .chat { padding: 0; }
  .panel { border: 0; border-radius: 0; background: none; box-shadow: none; }
  .head { min-height: 58px; padding: 0 14px; } .toggle { min-height: 40px; }
}
@media (max-width: 640px) {
  .foot { padding: 0 14px 10px; }
  .welcome ul { grid-template-columns: 1fr; margin-top: 20px; }
}
</style>
