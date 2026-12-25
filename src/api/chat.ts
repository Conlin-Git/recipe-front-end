import { BASE_URL, request, SLOW_MS } from './request'
import { useAuthStore } from '../stores/auth'
import type { Conversation, MessagePage, StreamCallbacks } from '../types/chat'
import { SseParser } from '../utils/sse'

interface StreamEvent {
  type: 'meta' | 'queue' | 'delta' | 'error' | 'done' | 'stopped'
  id?: string
  conversation_id: number
  turn_id?: string
  rag?: boolean
  question?: string
  domain?: string
  confidence?: number
  user_message_id?: number
  delta?: string
  html?: string
  message?: string
  ahead?: number
}

export const conversationPageSize = 40

export function listConversations(before?: Pick<Conversation, 'updated_at' | 'id'>) {
  const params = new URLSearchParams({ limit: String(conversationPageSize) })
  if (before) {
    params.set('before_id', String(before.id))
    params.set('before_updated_at', before.updated_at)
  }
  return request<Conversation[]>(`/conversations?${params}`)
}

export function getConversationStatuses(ids: number[]) {
  const params = new URLSearchParams()
  for (const id of ids) params.append('ids', String(id))
  return request<Conversation[]>(`/conversations?${params}`)
}

/** 历史消息分页：beforeId 为空取最新一页（首屏），否则取更早一页（下拉加载） */
export function getHistory(conversationId: number, beforeId?: number) {
  const query = beforeId ? `?before_id=${beforeId}` : ''
  return request<MessagePage>(`/conversations/${conversationId}/messages${query}`)
}

export function deleteConversation(conversationId: number) {
  return request<void>(`/conversations/${conversationId}`, { method: 'DELETE' })
}

/** 显式已读：观看中的生成刚完成时补调（消息落库晚于上次查看历史） */
export function markConversationRead(conversationId: number) {
  return request<void>(`/conversations/${conversationId}/read`, { method: 'POST' })
}

/**
 * 手动停止生成：取消后端任务并等待状态清理，已输出的部分被抛弃，
 * 历史里只留用户问题。与断开 SSE（断网/切换会话）不同——那些只是
 * 停止观看，后端继续生成。
 */
export function stopChat(conversationId: number) {
  return request<void>(`/chat/${conversationId}/stop`, { method: 'POST', timeout: SLOW_MS })
}

/**
 * 点火：起后台生成任务，立即返回会话ID。
 * token 事件由服务端缓存进 Redis Stream，凭返回的 ID 调 subscribeStream 订阅。
 */
export function startChat(
  message: string,
  conversationId: number | null,
  clientTurnId?: string,
) {
  return request<{ conversation_id: number; turn_id: string }>('/chat', {
    method: 'POST',
    timeout: SLOW_MS,
    body: JSON.stringify({
      message,
      conversation_id: conversationId,
      client_turn_id: clientTurnId,
    }),
  })
}

/**
 * 订阅生成过程（SSE）：lastId 之后的事件重放 + 阻塞跟随，直到 done/error。
 * 生成在服务端独立进行，本连接可随时 abort（终止观看）或断线重连（断网续传），
 * 重连时带上最近收到的事件 id 即可从断点继续。
 * EventSource 不支持自定义 header，这里用 fetch + ReadableStream 手动解析。
 */
export async function subscribeStream(
  conversationId: number,
  lastId: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const auth = useAuthStore()
  const headers: Record<string, string> = {}
  const { token, sessionVersion } = auth
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const resp = await fetch(
    `${BASE_URL}/chat/${conversationId}/stream?last_id=${encodeURIComponent(lastId)}`,
    { headers, signal },
  )

  if (resp.status === 401) {
    // 过期了等他登回来；别的标签页刚换过凭证的话已经换上，上层重连时就用新的
    auth.expire(token, sessionVersion)
    throw new Error('登录已过期，请重新登录')
  }
  if (!resp.ok || !resp.body) {
    // 错误响应也是标准封装 {code, data, msg}，尽量带出服务端信息
    let msg = `请求失败: ${resp.status}`
    try {
      const body = await resp.json()
      if (body?.msg) msg = body.msg
    } catch { /* 非 JSON 时用默认信息 */ }
    throw new Error(msg)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let finished = false

  const parser = new SseParser((data) => {
    if (finished) return
    if (data === '[DONE]') { finished = true; return }
    let event: StreamEvent
    try {
      event = JSON.parse(data)
    } catch {
      // 单帧损坏只丢这一帧；断点 id 没有推进，后续重连会补发
      console.warn('[chat] 跳过无法解析的流事件')
      return
    }
    if (event.id) callbacks.onId?.(event.id)
    if (event.type === 'meta') {
      callbacks.onMeta?.(event.conversation_id, !!event.rag, event.question, event.turn_id, event.domain, event.confidence, event.user_message_id)
    } else if (event.type === 'queue') {
      callbacks.onQueue?.(event.ahead ?? 0, event.turn_id)
    } else if (event.type === 'delta') {
      callbacks.onToken(event.delta ?? '', event.html, event.turn_id)
    } else if (event.type === 'error') {
      callbacks.onError(event.message ?? '回复中断，请重试', event.turn_id)
      finished = true
    } else if (event.type === 'done' || event.type === 'stopped') {
      callbacks.onDone?.(event.turn_id, event.html, event.type === 'stopped')
      finished = true
    }
  })

  try {
    while (!finished) {
      const { done, value } = await reader.read()
      if (done) {
        parser.feed(decoder.decode())
        parser.flush()
        if (!finished) throw new Error('回复流提前关闭')
        return
      }
      parser.feed(decoder.decode(value, { stream: true }))
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
