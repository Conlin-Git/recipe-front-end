export interface Message {
  /** 服务端消息 id（历史分页游标）；流式期间的本地占位消息没有 */
  id?: number
  role: 'user' | 'assistant'
  /** 原始 Markdown 文本（用于多轮 history 回传） */
  content: string
  /** 后端渲染好的完整 HTML（assistant 消息直接 v-html 展示） */
  html?: string
  /** 生成轮次标识，流式 token 按它定位消息，避免切换会话后串写 */
  turn_id?: string
  /** 仅前端：列表渲染用的稳定标识，插入历史或流式更新时气泡不会错位复用 */
  key?: string
}

/** 历史消息分页：首屏最近一页，更早的下拉加载 */
export interface MessagePage {
  messages: Message[]
  has_more: boolean
}

export interface Conversation {
  id: number
  title: string
  created_at: string
  updated_at: string
  /** 后端是否有生成任务在进行（刷新页面后据此自动续看） */
  generating?: boolean
  /** 是否有未读消息（后台生成完成的回答等），侧边栏打红点 */
  unread?: boolean
}

/** SSE 流式回调（生成与连接解耦版：事件带断点 id，可断线重连） */
export interface StreamCallbacks {
  /** 每个事件的流 entry id：断线重连的断点 */
  onId?: (id: string) => void
  /** meta 事件：会话ID + 是否命中RAG + 原始问题（刷新恢复时重建用户气泡用） */
  onMeta?: (
    conversationId: number,
    rag: boolean,
    question?: string,
    turnId?: string,
    domain?: string,
    confidence?: number,
    userMessageId?: number,
  ) => void
  /** 大模型忙，这一轮在排队：前面还有几位，轮到时为 0 */
  onQueue?: (ahead: number, turnId?: string) => void
  /** 原始 Markdown 增量；兼容旧事件中的 HTML 快照 */
  onToken: (token: string, html?: string, turnId?: string) => void
  /** 服务端发来的业务错误事件（流随后正常结束） */
  onError: (message: string, turnId?: string) => void
  /** 生成正常完成 */
  onDone?: (turnId?: string, html?: string, stopped?: boolean) => void
}
