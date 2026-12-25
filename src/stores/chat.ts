import { defineStore } from 'pinia'
import type { Conversation, Message } from '../types/chat'

let localKey = 0
/** 服务端消息用 id，本地占位用自增号；同一条消息的 key 在其生命周期内不变。 */
function withKey(msg: Message): Message {
  msg.key ??= msg.id ? `m${msg.id}` : `l${++localKey}`
  return msg
}

interface ChatState {
  conversations: Conversation[]
  currentConversationId: number | null
  /** 这次打开网站以来最近看的那条：从书房去别处再回来，接着它。自己点了「新对话」就不接了 */
  recentId: number | null
  messages: Message[]
  /** 当前会话：已发送、点火请求进行中（首个 token 未回，机器人 typing 中） */
  pending: boolean
  /** 正在加载会话历史（与「等待回复」分开，前者显示骨架屏） */
  loadingHistory: boolean
  /** 当前会话：正在观看流式输出 */
  streaming: boolean
  /** 当前会话：后端还在生成，但观看连接中断（断网重连失败，可点「继续输出」重连） */
  detachedGenerating: boolean
  /** 后端有生成任务在跑的会话（从列表接口的 generating 标志同步） */
  generatingIds: number[]
  /** 当前这一轮前面还排着几位，0 表示没在排队 */
  queueAhead: number
  /** 当前订阅的断点（流 entry id），断线重连/继续输出用 */
  lastStreamEventId: string
  /** 当前会话是否还有更早的历史可下拉加载 */
  hasMoreConversations: boolean
  hasMoreHistory: boolean
  routeDomain: string
  routeRag: boolean
  routeConfidence: number
}

export const useChatStore = defineStore('chat', {
  state: (): ChatState => ({
    conversations: [],
    currentConversationId: null,
    recentId: null,
    messages: [],
    pending: false,
    loadingHistory: false,
    streaming: false,
    detachedGenerating: false,
    generatingIds: [],
    queueAhead: 0,
    lastStreamEventId: '0',
    hasMoreConversations: false,
    hasMoreHistory: false,
    routeDomain: '',
    routeRag: false,
    routeConfidence: 0,
  }),
  actions: {
    setConversations(list: Conversation[]) {
      this.conversations = list
      // 与服务端的生成中标记保持同步（已结束的自动移出）
      this.generatingIds = list.filter((c) => c.generating).map((c) => c.id)
    },
    setCurrentConversation(id: number | null) {
      this.currentConversationId = id
      if (id) this.recentId = id
    },
    setMessages(list: Message[], hasMore = false) {
      this.messages = list.map(withKey)
      this.hasMoreHistory = hasMore
    },
    /** 下拉加载到的更早历史：前插（保持滚动位置由 MessageList 负责） */
    prependMessages(list: Message[]) {
      this.messages.unshift(...list.map(withKey))
    },
    setHasMoreHistory(value: boolean) {
      this.hasMoreHistory = value
    },
    setRouteMeta(domain: string, rag: boolean, confidence: number) {
      this.routeDomain = domain
      this.routeRag = rag
      this.routeConfidence = confidence
    },
    addMessage(msg: Message) {
      this.messages.push(withKey(msg))
    },
    /** 在最后一条消息前插入（刷新恢复时把用户气泡插回助手占位前） */
    insertMessageBeforeLast(msg: Message) {
      this.messages.splice(Math.max(this.messages.length - 1, 0), 0, withKey(msg))
    },
    appendToLastMessage(token: string, html?: string) {
      const last = this.messages[this.messages.length - 1]
      if (!last) return
      last.content += token
      if (html !== undefined) last.html = html
    },
    appendToTurnMessage(turnId: string | undefined, token: string, html?: string) {
      const last = this.messages.at(-1)
      // 流式 token 通常都属于末尾气泡；较早的轮次仍按 ID 匹配。
      const message = !turnId || (last?.role === 'assistant' && last.turn_id === turnId)
        ? last
        : this.messages.find(m => m.role === 'assistant' && m.turn_id === turnId)
      if (!message || message.role !== 'assistant') return
      message.content += token
      if (html !== undefined) message.html = html
    },
    setLoadingHistory(value: boolean) {
      this.loadingHistory = value
    },
    setPending(value: boolean) {
      this.pending = value
    },
    setStreaming(value: boolean) {
      this.streaming = value
    },
    setDetachedGenerating(value: boolean) {
      this.detachedGenerating = value
    },
    addGeneratingId(id: number) {
      if (!this.generatingIds.includes(id)) this.generatingIds.push(id)
    },
    removeGeneratingId(id: number) {
      this.generatingIds = this.generatingIds.filter((g) => g !== id)
    },
    setQueueAhead(ahead: number) {
      this.queueAhead = ahead > 0 ? ahead : 0
    },
    setLastStreamEventId(id: string) {
      this.lastStreamEventId = id
    },
    /** 本地清未读红点（打开会话/观看完成时调用，服务端由接口侧标记） */
    markConversationRead(id: number) {
      const conv = this.conversations.find((c) => c.id === id)
      if (conv) conv.unread = false
    },
    /** 新对话：清空当前会话状态 */
    resetConversation() {
      this.currentConversationId = null
      this.messages = []
      this.detachedGenerating = false
      this.queueAhead = 0
      this.lastStreamEventId = '0'
      this.hasMoreHistory = false
      this.routeDomain = ''
      this.routeRag = false
      this.routeConfidence = 0
    },
    removeConversation(id: number) {
      this.conversations = this.conversations.filter((c) => c.id !== id)
      this.removeGeneratingId(id)
      if (this.recentId === id) this.recentId = null
      if (this.currentConversationId === id) {
        this.resetConversation()
      }
    },
  },
})
