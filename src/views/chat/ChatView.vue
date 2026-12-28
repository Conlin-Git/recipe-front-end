<script setup lang="ts">
/**
 * 对话页：会话栏桌面可收起（记住选择），手机为抽屉。会话 id 与地址栏同步，刷新和后退都能回到原会话。
 * 登录校验由路由守卫负责；首页带来的问题存在 ui.draft，登录后进入这里自动发出。
 * embedded：嵌在书房里的单栏版，不带会话栏；会话 id 放在地址的 c 参数里，刷新和返回同样能接上。
 */
import { ChefHat, Code2, GraduationCap, PanelLeft, SmilePlus } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatInput from '../../components/chat/ChatInput.vue'
import ConversationList from '../../components/chat/ConversationList.vue'
import MessageList from '../../components/chat/MessageList.vue'
import MascotFigure from '../../components/mascot/MascotFigure.vue'
import SeasonInputCap from '../../components/season/SeasonInputCap.vue'
import { useChatStream } from '../../composables/useChatStream'
import { toast } from '../../composables/useToast'
import { useCover } from '../../design-system/rest'
import { play } from '../../design-system/sound'
import { liftAboveKeyboard } from '../../design-system/wechat'
import { useAuthStore } from '../../stores/auth'
import { useChatStore } from '../../stores/chat'
import { useUiStore } from '../../stores/ui'

const props = defineProps<{ embedded?: boolean }>()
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
useCover(() => isNarrow.value && drawer.value, () => () => { drawer.value = false })
const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && isNarrow.value) drawer.value = false }
window.addEventListener('keydown', onEsc)
onBeforeUnmount(() => window.removeEventListener('keydown', onEsc))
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
  chat.recentId = null
  if (props.embedded) pin(null)
  else if (route.params.id) void router.push('/chat')
}
/** 书房地址里的会话编号 */
const pinned = () => Number(route.query.c) || 0
function pin(id: number | null) { if (route.name === 'study') void router.replace({ query: { ...route.query, c: id ? String(id) : undefined } }) }
async function open(id: number) {
  drawer.value = false
  if (id !== Number(route.params.id)) await router.push(`/chat/${id}`)
  else await load(id)
}
/** 刷新回来时那条回答可能还在写，要先问一声才知道接不接。完整页从列表里看，书房没有列表，单独问这一条 */
async function load(id: number, ready = props.embedded ? flow.syncConversation(id).catch(() => {}) : undefined) {
  try {
    await flow.selectConversation(id, ready)
  } catch (e) {
    if (auth.expired) return // 登回来会重新取，见下面
    chat.recentId = null
    toast.error(e instanceof Error ? e.message : '会话加载失败')
    if (props.embedded) { flow.startNewConversation(); pin(null) }
    else void router.replace('/chat')
  }
}
async function remove(id: number) {
  await flow.removeConversation(id)
  if (Number(route.params.id) === id) void router.replace('/chat')
}

// 新会话拿到 id 后同步到地址栏
watch(currentConversationId, (id) => {
  if (!id) return
  if (props.embedded) { if (id !== pinned()) pin(id) }
  else if (id !== Number(route.params.id)) void router.replace(`/chat/${id}`)
})
watch(() => route.query.c, () => {
  if (!props.embedded || route.name !== 'study') return
  const id = pinned()
  if (id && id !== currentConversationId.value) void load(id)
  // 点底栏「书房」会把参数带没，正在聊的会话补回去
  else if (!id && currentConversationId.value) pin(currentConversationId.value)
})
watch(() => route.params.id, (id) => {
  if (route.name !== 'chat') return
  if (id) { if (Number(id) !== currentConversationId.value) void load(Number(id)) }
  else { if (currentConversationId.value) flow.startNewConversation(); takeDraft() }
})
/** 人已经在对话页，别处（菜谱弹窗、御神签）又递来一个问题：另开一条发出去 */
function takeDraft() {
  const question = ui.draft.trim()
  if (!question || props.embedded) return
  ui.draft = ''
  flow.startNewConversation()
  ask(question)
}
watch(() => ui.draft, () => { if (route.name === 'chat' && !route.params.id) takeDraft() })

/** 手机上看的是志愿台那一栏，对话藏着：先不接上次的会话，取了历史就算看过，未读的红点会悄悄没了 */
const tucked = computed(() => props.embedded === true && isNarrow.value && route.query.tab === 'gaokao')
watch(tucked, (now) => { if (!now && auth.isLoggedIn && !currentConversationId.value && !messages.value.length && !busy.value) void enter() })
async function enter() {
  const question = ui.draft.trim()
  // 书房地址里没写是哪条：接着这次打开以来最近的那条；带着新问题来的另开一条
  const id = props.embedded ? pinned() || (!question && !tucked.value && chat.recentId) || 0 : Number(route.params.id)
  // 从其他页面回来时 store 里还留着上一个会话，先清掉再按地址加载
  flow.startNewConversation()
  ui.draft = ''
  // 点进某个会话时只看会话，不替用户发东西
  if (question && !id) ask(question)
  if (props.embedded) { if (id) { if (id !== pinned()) pin(id); await load(id) } return }
  // 历史与列表并行：加载期间输入框是锁住的，不会把追问发成新会话
  const list = loadList()
  if (id) await load(id, list)
}
async function loadList() {
  loadingList.value = true
  try { await flow.loadConversations() } catch (e) { toast.error(e instanceof Error ? e.message : '会话列表加载失败') } finally { loadingList.value = false }
}
const me = auth.who
onMounted(() => { if (auth.isLoggedIn) { flow.startPolling(); void enter() } })
// 登录过期后他又登回来了：断在半路的回答接上，那会儿没取到的重新取。输入框里的字一直在
watch(() => auth.token, (token) => {
  if (!token || auth.who !== me) return
  if (detachedGenerating.value) void flow.resume()
  else if (!currentConversationId.value && !messages.value.length) void enter()
  else if (!props.embedded && !conversations.value.length) void loadList()
})
onBeforeUnmount(() => { flow.stopPolling(); flow.stopWatching() })
const foot = ref<HTMLElement | null>(null)
let letGo = () => {}
onMounted(() => { letGo = liftAboveKeyboard(foot.value!, () => messageList.value?.settle()) })
onBeforeUnmount(() => letGo())
/** 书房右侧的志愿台可以把问题递过来 */
defineExpose({ ask: (question: string) => { if (busy.value) toast.error('方糖还在写上一个回答，等它写完'); else ask(question) } })
</script>

<template>
  <div class="chat" :class="{ embedded }">
    <ConversationList v-if="!embedded" :open="drawer" :collapsed="collapsed && !isNarrow" :loading="loadingList" :remove="remove" :more="flow.loadMoreConversations" @close="toggleSidebar" @select="open" @create="create" />
    <section class="panel" aria-label="对话">
      <header class="head">
        <button v-if="embedded" class="toggle" type="button" @click="router.push(currentConversationId ? `/chat/${currentConversationId}` : '/chat')"><PanelLeft :size="15" />全部会话</button><button v-else class="toggle" type="button" data-silent :aria-expanded="isNarrow ? drawer : !collapsed" @click="toggleSidebar"><PanelLeft :size="15" />{{ sidebarLabel }}</button>
        <h1>{{ title }}</h1><span v-if="source" class="source">{{ source }}</span><i class="pulse" title="桌灵在线中" /><button v-if="embedded && messages.length" class="toggle" type="button" @click="create">新对话</button>
      </header>
      <MessageList ref="messageList" :avatar-url="auth.user?.avatar_url" :load-more="flow.loadOlderMessages" @resume="flow.resume" @retry="ask">
        <template #empty>
          <div class="welcome">
            <div class="hello"><MascotFigure :size="58" /><p>喵～我是方桌的桌灵「方糖」！冰箱剩菜、代码架构，或者高考冲稳保，都可以直接问我哦。</p></div>
            <ul>
              <li v-for="item in starters" :key="item.text"><button type="button" class="press" @click="ask(item.text)"><component :is="item.icon" :size="18" />{{ item.text }}</button></li>
            </ul>
          </div>
        </template>
      </MessageList>
      <div ref="foot" class="foot">
        <SeasonInputCap><ChatInput v-model="text" :busy="busy" :stoppable="streaming || pending" @send="ask" @stop="flow.stop" /></SeasonInputCap>
        <p>{{ messages.length ? '回答由 AI 生成，请核实重要信息' : '方糖会记住同一会话里的上下文' }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.chat { display: flex; width: 100%; max-width: 1020px; min-height: 0; height: 100%; margin: 0 auto; padding: 16px 24px; }
.panel { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border: 1.5px solid var(--season-border); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-card); }
.head { flex: none; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 0 16px; border-bottom: 1px solid var(--border); }
.toggle { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 11px; border: 1.5px solid var(--border-strong); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 12px; font-weight: 700; white-space: nowrap; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .toggle:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.head h1 { flex: 1; min-width: 0; overflow: hidden; font-size: 14.5px; font-weight: 800; text-overflow: ellipsis; white-space: nowrap; }
.pulse { width: 8px; height: 8px; }
.source { flex: none; padding: 3px 9px; border-radius: 8px; background: var(--pine-soft); color: var(--pine); font-size: 11.5px; font-weight: 700; }
.foot { flex: none; width: 100%; max-width: 820px; margin: 0 auto; padding: 0 18px 12px; }
.foot p { padding-top: 8px; text-align: center; font-size: 11.5px; color: var(--text-faint); }
.welcome { margin: auto 0; padding: 16px 0; }
.hello { display: flex; align-items: flex-end; gap: 12px; } .hello p { position: relative; max-width: 460px; padding: 12px 16px; border: 1.5px solid var(--border); border-radius: 16px 16px 16px 4px; background: var(--surface-2); color: var(--text-h); font-size: 14px; line-height: 1.6; }
.welcome ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; margin: 20px 0 3px; padding: 0; list-style: none; }
.welcome li button { display: flex; align-items: center; gap: 10px; width: 100%; height: 100%; min-height: 54px; padding: 10px 14px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 600; line-height: 1.5; text-align: left; box-shadow: 0 2.5px 0 var(--edge-3d); transition: transform .2s var(--ease-spring), box-shadow .14s, border-color .2s; } .welcome li button:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
@media (hover: hover) { .welcome li button:hover:not(:active) { border-color: var(--accent-border); transform: translateY(-1px); } }
.welcome li svg { flex: none; color: var(--accent); }
.embedded { max-width: none; padding: 0; } .embedded .head { min-height: 46px; padding: 0 12px; } .embedded .foot { padding: 0 12px 9px; } .embedded .foot p { padding-top: 6px; font-size: 11px; } .embedded .welcome ul { gap: 9px; margin-top: 14px; }
.embedded :deep(.column) { gap: 14px; padding: 14px 13px 18px; } .embedded :deep(.message-bubble) { font-size: 13.5px; line-height: 1.7; } .embedded :deep(.face) { display: none; }
@media (max-width: 767px) {
  .chat:not(.embedded) { padding: 0; }
  .chat:not(.embedded) .panel { border: 0; border-radius: 0; background: none; box-shadow: none; }
  .head { padding: 0 12px; } .chat:not(.embedded) .toggle { min-height: 38px; }
}
@media (max-width: 640px) {
  .foot { padding: 0 12px 9px; }
  .welcome ul { grid-template-columns: 1fr; margin-top: 14px; } .welcome li button { min-height: 48px; } .hello p { font-size: 13.5px; }
}
</style>
