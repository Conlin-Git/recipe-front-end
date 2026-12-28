/**
 * 对话逻辑组合式函数：会话列表加载、历史加载、流式输出的观看控制。
 *
 * 生成与连接解耦（见后端 stream_service）：
 * - send 只点火（POST /chat），生成在服务端后台进行，token 缓存进 Redis Stream
 * - watchStream 订阅 SSE（可带断点 lastId 重连），支持停止生成（stop，真取消）/
 *   继续输出（resume）/ 断网自动重连 / 刷新页面自动续看
 * - 生成中可自由切换会话：切走只是停止观看，后端继续生成；侧边栏显示
 *   生成中动画，完成后（你不在这个会话时）由服务端 unread 标志打未读红点，
 *   靠 startPolling 定期同步
 * 上下文由服务端按 conversation_id 维护（Redis + MySQL）。
 */
import {
  conversationPageSize,
  getConversationStatuses,
  deleteConversation,
  getHistory,
  listConversations,
  markConversationRead,
  startChat,
  stopChat,
  subscribeStream,
} from '../api/chat'
import { getCurrentScope, onScopeDispose } from 'vue'
import type { Conversation } from '../types/chat'
import { ApiError } from '../api/request'
import { useAuthStore } from '../stores/auth'
import { useChatStore } from '../stores/chat'

/** 断线自动重连次数上限（指数退避 1s/2s/4s） */
const MAX_RETRY = 3

/** 后台生成轮询间隔：有会话在生成时同步列表（生成中动画/未读红点） */
const POLL_INTERVAL = 5000

/** 刷新页面会把排队事件从头重放一遍：攒这么久只取最后一条，提示不跟着来回闪 */
const QUEUE_SETTLE = 120

export function useChatStream() {
  const chatStore = useChatStore()
  const auth = useAuthStore()
  let viewVersion = 0
  let listVersion = 0
  let refreshingStatus = false
  let loadingNextPage = false
  let pageCursor: Pick<Conversation, 'id' | 'updated_at'> | undefined

  function rememberPage(page: Conversation[]) {
    const last = page.at(-1)
    pageCursor = last && { id: last.id, updated_at: last.updated_at }
    chatStore.hasMoreConversations = page.length === conversationPageSize
  }
  function currentView() {
    const version = viewVersion
    // 认人不认凭证：登录过期又登回来的还是同一个人，看到一半的接着看
    const who = auth.who
    return () => viewVersion === version && auth.who === who
  }
  let queueTimer: ReturnType<typeof setTimeout> | undefined
  /** 前面还有几位；0 是轮到了或不再排队，立刻收起 */
  function showQueue(ahead: number) {
    clearTimeout(queueTimer)
    if (ahead > 0) queueTimer = setTimeout(() => chatStore.setQueueAhead(ahead), QUEUE_SETTLE)
    else chatStore.setQueueAhead(0)
  }
  let abortController: AbortController | null = null
  let pollTimer: ReturnType<typeof setInterval> | null = null

  async function loadConversations() {
    // setConversations 会顺带同步 generatingIds（服务端生成中标记）
    const who = auth.who
    const version = ++listVersion
    const list = await listConversations()
    if (who !== auth.who || version !== listVersion) return
    chatStore.setConversations(list)
    rememberPage(list)
  }

  async function loadMoreConversations() {
    const before = pageCursor
    if (!before || !chatStore.hasMoreConversations || loadingNextPage) return
    const version = listVersion
    const who = auth.who
    loadingNextPage = true
    try {
      const page = await listConversations(before)
      if (version !== listVersion || who !== auth.who) return
      const seen = new Set(chatStore.conversations.map(c => c.id))
      const extra = page.filter(c => !seen.has(c.id))
      chatStore.conversations.push(...extra)
      for (const c of extra) if (c.generating) chatStore.addGeneratingId(c.id)
      rememberPage(page)
    } finally {
      loadingNextPage = false
    }
  }

  async function syncConversation(id: number) {
    const who = auth.who
    const statuses = await getConversationStatuses([id])
    const status = statuses.find(c => c.id === id)
    if (auth.who !== who || !status) return
    const rows = chatStore.conversations.filter(row => row.id !== id)
    rows.push(status)
    rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id)
    chatStore.conversations = rows
    if (status.generating) chatStore.addGeneratingId(id)
    else chatStore.removeGeneratingId(id)
  }

  async function refreshStatuses() {
    if (refreshingStatus || !chatStore.generatingIds.length) return
    refreshingStatus = true
    const who = auth.who
    const version = listVersion
    const ids = [...chatStore.generatingIds]
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const batch = ids.slice(i, i + 100)
        const statuses = await getConversationStatuses(batch)
        if (auth.who !== who || version !== listVersion) return
        const running = new Set(statuses.filter(c => c.generating).map(c => c.id))
        for (const id of batch) if (!running.has(id)) chatStore.removeGeneratingId(id)
        for (const status of statuses) {
          const row = chatStore.conversations.find(c => c.id === status.id)
          if (row) Object.assign(row, status)
        }
      }
    } finally {
      refreshingStatus = false
    }
  }

  /** 后台生成轮询：登录后启动，生成中的会话完成后未读红点靠它及时出现 */
  function startPolling() {
    if (pollTimer) return
    pollTimer = setInterval(() => {
      void refreshStatuses().catch(() => { /* 下轮轮询重试 */ })
    }, POLL_INTERVAL)
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  /** 断开当前观看（≠停止生成）：切换会话/新对话/停止生成时调用，后端不受影响 */
  function stopWatching() {
    viewVersion++
    chatStore.setPending(false)
    chatStore.setLoadingHistory(false)
    abortController?.abort()
    abortController = null
    chatStore.setStreaming(false)
    showQueue(0)
  }

  /** ready：需要先等的列表请求（刷新进来时，是否正在生成要看列表），与历史并行，不会拒绝 */
  async function selectConversation(id: number, ready?: Promise<unknown>) {
    if (id === chatStore.currentConversationId) return
    // 生成中也可自由切换：切走只是停止观看，后端继续生成（完成后来未读红点）
    stopWatching()
    const active = currentView()
    chatStore.setMessages([])
    chatStore.setCurrentConversation(id)
    // 终止态和断点都绑定具体会话，切换时重置
    chatStore.setDetachedGenerating(false)
    chatStore.setLastStreamEventId('0')
    // 首屏只取最近一页（够上下文即可），更早的下拉加载
    chatStore.setLoadingHistory(true)
    try {
      let [page] = await Promise.all([getHistory(id), ready])
      if (!active()) return
      // 两个请求之间回答可能恰好写完：历史里还没有，列表又说已不在生成，补拉一次
      if (ready && page.messages.at(-1)?.role === 'user' && !chatStore.generatingIds.includes(id)) {
        page = await getHistory(id)
        if (!active()) return
      }
      chatStore.setMessages(page.messages, page.has_more)
    } catch (error) {
      if (!active()) return // 已经切到别的会话或离开：迟到的失败与当前画面无关
      chatStore.resetConversation()
      throw error
    } finally {
      if (active()) chatStore.setLoadingHistory(false)
    }
    // getHistory 服务端查看即已读，本地同步清红点
    chatStore.markConversationRead(id)
    await maybeResumeGenerating(id)
  }

  /** 下拉加载更早的历史：以当前最早一条消息的 id 为游标，取更早一页前插 */
  async function loadOlderMessages() {
    const cid = chatStore.currentConversationId
    const firstId = chatStore.messages[0]?.id
    if (!cid || !firstId || !chatStore.hasMoreHistory) return
    const active = currentView()
    const page = await getHistory(cid, firstId)
    if (!active() || chatStore.messages[0]?.id !== firstId) return
    chatStore.prependMessages(page.messages)
    chatStore.setHasMoreHistory(page.has_more)
  }

  function startNewConversation() {
    // 生成中也可开新对话：旧会话后台继续，完成后打未读
    stopWatching()
    chatStore.resetConversation()
  }

  async function removeConversation(id: number) {
    const who = auth.who
    await deleteConversation(id)
    if (auth.who !== who) return
    if (chatStore.currentConversationId === id) stopWatching()
    chatStore.removeConversation(id)
  }

  /**
   * 观看生成流：订阅 → 逐 token 渲染 → 结束清理。
   * 刷新恢复时按服务端用户消息 ID 合并历史与重放。
   */
  async function watchStream(
    cid: number,
    fromId: string,
    rebuildUserBubble = false,
    attempt = 0,
  ): Promise<void> {
    const controller = new AbortController()
    abortController = controller
    chatStore.setStreaming(true)
    chatStore.setDetachedGenerating(false)
    // 从头看起时等服务端重新报位置；从断点续看只会补发之后的变化，先沿用断开前的
    if (fromId === '0') showQueue(0)
    const viewActive = currentView()
    const active = () => viewActive() && !controller.signal.aborted
    let receivedAny = false
    let reconcile = rebuildUserBubble
    let alreadySaved = false

    try {
      await subscribeStream(
        cid,
        fromId,
        {
          onId: (id) => { if (active()) chatStore.setLastStreamEventId(id) },
          onMeta: (_cid, rag, question, turnId, domain, confidence, userMessageId) => {
            if (!active() || _cid !== chatStore.currentConversationId) return
            showQueue(0)
            chatStore.setRouteMeta(domain ?? '', rag, confidence ?? 0)
            const last = chatStore.messages[chatStore.messages.length - 1]
            if (last?.role === 'assistant' && !last.turn_id && turnId) {
              last.turn_id = turnId
            }
            if (rebuildUserBubble && question) {
              // 历史来自已提交的用户消息。旧版事件缺少 ID 时沿用历史。
              const userIndex = chatStore.messages.findIndex(m => m.id === userMessageId && m.role === 'user')
              const next = chatStore.messages[userIndex + 1]
              if (userMessageId && userIndex >= 0 && next?.id && next.role === 'assistant') {
                chatStore.messages.pop() // 仅移除重放时创建的空占位
                alreadySaved = true
              } else if (userMessageId && userIndex < 0) {
                chatStore.insertMessageBeforeLast({ id: userMessageId, role: 'user', content: question, turn_id: turnId })
              }
              rebuildUserBubble = false
            }
          },
          onQueue: (ahead) => { if (active()) showQueue(ahead) },
          onToken: (token, html, turnId) => {
            if (!active()) return
            showQueue(0)
            if (alreadySaved) return
            receivedAny = true
            chatStore.appendToTurnMessage(turnId, token, html)
          },
          onDone: (turnId, html, stopped) => {
            if (!active()) return
            showQueue(0)
            reconcile ||= !!stopped
            if (html !== undefined) chatStore.appendToTurnMessage(turnId, '', html)
          },
          onError: (message, turnId) => {
            if (!active()) return
            showQueue(0)
            receivedAny = true
            reconcile = false
            chatStore.appendToTurnMessage(turnId, `⚠️ ${message}`)
          },
        },
        controller.signal,
      )
      if (!active()) return
      // 正常到 [DONE]：本轮生成结束
      showQueue(0)
      chatStore.removeGeneratingId(cid)
      if (chatStore.currentConversationId === cid) {
        // 生成事件可能在连接收尾前已落库；如果占位气泡仍为空，
        // 统一从历史对齐，避免 SSE 解析/热更新丢帧导致“后端有回答、前端空白”。
        const last = chatStore.messages[chatStore.messages.length - 1]
        if (reconcile || !receivedAny || (last?.role === 'assistant' && !last.content.trim())) {
          const page = await getHistory(cid)
          if (!active()) return
          chatStore.setMessages(page.messages, page.has_more)
        }
      }
      // 回答落库晚于进入会话时的已读标记：正在观看的当前会话补一次已读
      let read: Promise<unknown> = Promise.resolve()
      if (chatStore.currentConversationId === cid) {
        chatStore.markConversationRead(cid)
        read = markConversationRead(cid).catch(() => {})
      }
      // 等已读写完再同步，否则可能读到旧状态，又把刚看完的会话标成未读
      void read.then(() => syncConversation(cid)).catch(() => {})
    } catch (e) {
      if (!active()) return // 主动终止：detached 由 stop() 设置
      if (attempt < MAX_RETRY) {
        // 断网等意外：带断点自动重连（指数退避）
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
        if (!active()) return
        return watchStream(
          cid,
          chatStore.lastStreamEventId,
          rebuildUserBubble,
          attempt + 1,
        )
      }
      // 重连期间后台可能已经完成；从持久化历史恢复漏掉的终态。
      try {
        const statuses = await getConversationStatuses([cid])
        const status = statuses.find(row => row.id === cid)
        if (active() && status && !status.generating) {
          const page = await getHistory(cid)
          if (!active()) return
          chatStore.setMessages(page.messages, page.has_more)
          chatStore.markConversationRead(cid)
          chatStore.removeGeneratingId(cid)
          return
        }
      } catch {
        // 状态接口也离线时保留断点，供用户稍后继续。
      }
      if (!active()) return
      chatStore.setDetachedGenerating(true)
    } finally {
      // 重连递归会换新的 controller，旧帧不动全局状态
      if (abortController === controller) {
        chatStore.setStreaming(false)
        abortController = null
      }
    }
  }

  /** 后端在生成而本地没在观看（刷新/切换会话进来）：全量重放接上 */
  async function maybeResumeGenerating(cid: number) {
    if (!chatStore.generatingIds.includes(cid) || chatStore.streaming) return
    chatStore.setLastStreamEventId('0')
    chatStore.addMessage({ role: 'assistant', content: '' })
    await watchStream(cid, '0', true)
  }

  /** 对话页已经收掉：不能在没人看的地方开一条关不掉的连接 */
  let gone = false
  if (getCurrentScope()) onScopeDispose(() => { gone = true })

  /** 发送请求还没返回就点了停止：此时还没有生成可停，记下来等拿到会话后立刻停 */
  let stopWanted = false

  async function send(text: string) {
    const content = text.trim()
    if (!content || chatStore.pending || chatStore.loadingHistory || chatStore.streaming || chatStore.detachedGenerating)
      return

    const active = currentView()
    const who = auth.who
    const isNewConversation = chatStore.currentConversationId === null
    const clientTurnId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`

    // 用户消息入列 + 系统消息占位，随即进入 typing（pending）态：禁止再次输入
    chatStore.addMessage({ role: 'user', content, turn_id: clientTurnId })
    chatStore.addMessage({ role: 'assistant', content: '', turn_id: clientTurnId })
    chatStore.setLastStreamEventId('0')
    chatStore.setPending(true)
    stopWanted = false

    let cid: number
    try {
      ;({ conversation_id: cid } = await startChat(
        content,
        chatStore.currentConversationId,
        clientTurnId,
      ))
    } catch (e) {
      if (!active()) return
      chatStore.appendToLastMessage(
        `⚠️ 出错了: ${e instanceof Error ? e.message : String(e)}`,
      )
      chatStore.setPending(false)
      return
    }

    // 点火成功，进入流式观看（watchStream 会置 streaming），typing 态结束
    if (who !== auth.who) return
    chatStore.addGeneratingId(cid)
    if (!active()) {
      await syncConversation(cid).catch(() => {})
      // 等的时候切走过、现在又停在这条会话上：历史里还没有这个问题，接上去看。取历史那一趟会自己接的不重复开
      if (gone || chatStore.currentConversationId !== cid || chatStore.streaming || chatStore.pending || chatStore.loadingHistory) return
      if (chatStore.generatingIds.includes(cid)) { await maybeResumeGenerating(cid); return }
      const here = currentView(), page = await getHistory(cid)
      if (!here() || gone) return
      chatStore.setMessages(page.messages, page.has_more)
      chatStore.markConversationRead(cid)
      return
    }
    chatStore.setCurrentConversation(cid)
    // 新会话：刷新侧边栏列表，让新会话出现
    if (isNewConversation) void syncConversation(cid).catch(() => {})
    if (stopWanted) {
      await halt(cid)
      if (!active()) return
    }
    chatStore.setPending(false)
    await watchStream(cid, '0')
  }

  /**
   * 停止生成：真正中断后端任务（唯一会终止生成的操作）。
   * 已输出的部分被后端抛弃、只留用户问题，拉历史对齐后输入框立即可用。
   */
  async function stop() {
    if (chatStore.pending) { stopWanted = true; return }
    const cid = chatStore.currentConversationId
    if (cid) await halt(cid)
  }
  /** 停下之后当前观看随之作废（currentView 失效）；没停成则保持原样继续观看 */
  async function halt(cid: number) {
    const active = currentView()
    try {
      await stopChat(cid)
    } catch (e) {
      if (!active()) return
      // 409 = 生成刚好已完成：同样走收尾刷新；其他错误保持观看并提示
      if (!(e instanceof ApiError && e.status === 409)) {
        chatStore.appendToLastMessage(
          `⚠️ 停止失败: ${e instanceof Error ? e.message : String(e)}`,
        )
        return
      }
    }
    if (!active()) return
    stopWatching()
    const afterStop = currentView()
    chatStore.removeGeneratingId(cid)
    // 后端只落库了用户问题（部分输出已抛弃）：拉历史对齐（顺带标已读）
    const page = await getHistory(cid)
    if (!afterStop()) return
    chatStore.setMessages(page.messages, page.has_more)
    chatStore.markConversationRead(cid)
    await syncConversation(cid)
  }

  /** 继续输出：从断点重连，重放缓存后接上实时流 */
  async function resume() {
    const cid = chatStore.currentConversationId
    if (!cid || chatStore.streaming) return
    if (!chatStore.generatingIds.includes(cid) && !chatStore.detachedGenerating) return
    // 占位气泡：当前回答始终渲染在最后一条 assistant 上
    const last = chatStore.messages[chatStore.messages.length - 1]
    if (!last || last.role !== 'assistant') {
      chatStore.addMessage({ role: 'assistant', content: '' })
    }
    await watchStream(cid, chatStore.lastStreamEventId)
  }

  return {
    send,
    stop,
    resume,
    loadConversations,
    selectConversation,
    startNewConversation,
    removeConversation,
    startPolling,
    stopPolling,
    stopWatching,
    loadOlderMessages,
    loadMoreConversations,
    syncConversation,
  }
}
