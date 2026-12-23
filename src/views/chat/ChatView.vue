<script setup lang="ts">
/**
 * 对话页：桌面左侧会话栏常驻，手机为抽屉。会话 id 与地址栏同步，刷新和后退都能回到原会话。
 * 登录校验由路由守卫负责；首页带来的问题存在 ui.draft，登录后进入这里自动发出。
 */
import { ChefHat, Code2, GraduationCap, PanelLeftOpen, SmilePlus } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatInput from '../../components/chat/ChatInput.vue'
import ConversationList from '../../components/chat/ConversationList.vue'
import MessageList from '../../components/chat/MessageList.vue'
import BrandMark from '../../components/shell/BrandMark.vue'
import { useChatStream } from '../../composables/useChatStream'
import { toast } from '../../composables/useToast'
import { useAuthStore } from '../../stores/auth'
import { useChatStore } from '../../stores/chat'
import { useUiStore } from '../../stores/ui'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const chat = useChatStore()
const { pending, streaming, detachedGenerating, loadingHistory, currentConversationId, conversations, messages } = storeToRefs(chat)
const flow = useChatStream()

const drawer = ref(false)
const loadingList = ref(false)
const text = ref('')
const messageList = ref<InstanceType<typeof MessageList> | null>(null)
const title = computed(() => conversations.value.find((c) => c.id === currentConversationId.value)?.title ?? '新对话')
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
async function load(id: number) {
  try {
    await flow.selectConversation(id)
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
  if (question) {
    ui.draft = ''
    ask(question)
  }
  loadingList.value = true
  try {
    await flow.loadConversations()
  } catch (e) {
    toast.error(e instanceof Error ? e.message : '会话列表加载失败')
  } finally {
    loadingList.value = false
  }
  if (id && !question) await load(id)
})
onBeforeUnmount(() => { flow.stopPolling(); flow.stopWatching() })
</script>

<template>
  <div class="chat">
    <ConversationList :open="drawer" :loading="loadingList" :remove="remove" @close="drawer = false" @more="flow.loadMoreConversations" @select="open" @create="create" />
    <section class="panel" aria-label="对话">
      <header class="head">
        <button class="icon-button" type="button" aria-label="打开会话列表" @click="drawer = true"><PanelLeftOpen :size="19" /></button>
        <h1>{{ title }}</h1>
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
.chat { display: flex; min-height: 0; height: 100%; }
.panel { flex: 1; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.head { display: none; }
.foot { flex: none; width: 100%; max-width: 800px; margin: 0 auto; padding: 0 20px 10px; }
.foot p { padding-top: 7px; text-align: center; font-size: 12px; color: var(--text-faint); }
.welcome { margin: auto 0; padding: 24px 0; }
.welcome h2 { margin-top: 18px; font-size: clamp(26px, 4vw, 34px); letter-spacing: -.02em; }
.welcome p { margin-top: 6px; font-size: 16px; }
.welcome ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 28px 0 0; padding: 0; list-style: none; }
.welcome li button { display: flex; align-items: flex-start; gap: 12px; width: 100%; height: 100%; min-height: 60px; padding: 14px 16px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); color: var(--text-h); font-size: 14.5px; line-height: 1.5; text-align: left; }
.welcome li button:hover { border-color: var(--border-strong); }
.welcome li svg { flex: none; margin-top: 2px; color: var(--accent); }
@media (max-width: 900px) {
  .head { display: flex; align-items: center; gap: 4px; height: 46px; padding: 0 8px; border-bottom: 1px solid var(--border); }
  .head h1 { flex: 1; min-width: 0; padding-right: 44px; text-align: center; font-size: 15px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
@media (max-width: 640px) {
  .foot { padding: 0 12px 6px; }
  .welcome ul { grid-template-columns: 1fr; margin-top: 22px; }
}
</style>
