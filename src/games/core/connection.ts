/**
 * 房间连接：WebSocket + 自动重连 + 25 秒心跳（桌游思考常超过 Nginx 默认的 60 秒空闲超时）。
 * 协议见 recipe-back-end/app/realtime/hub.py。
 */
import { reactive, shallowReactive } from 'vue'
import type { RoomKind } from '../catalog'
import type { GameResult, PlayerInfo, Seat } from './types'

export interface RoomInfo {
  code: string
  kind: RoomKind
  title: string
  status: 'waiting' | 'playing' | 'finished'
  host: string
  options: Record<string, unknown>
  round: number
  hasPassword: boolean
  /** 没有变化的话，房间会在这个时刻自动关闭（服务端时间，毫秒） */
  closesAt?: number
  seats: PlayerInfo[]
  spectators: Array<{ id: string; name: string; avatar: string | null }>
  /** enabled：这台服务器现在能用语音；open：观战的人可以发言；muted：被房主禁麦的人 */
  voice?: { enabled: boolean; open: boolean; muted: string[] }
}
export interface ChatEntry { id: string; from: string; name: string; avatar: string | null; text: string; at: number; emote: boolean }
export interface ActionRequest { seq: number; seat: Seat; action: unknown; rand: number; now: number; cid?: string; from: string }
export interface RelayMessage { ch: string; from: string; name: string; data: unknown }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Message = { t: string; [key: string]: any }
type Handler = (message: Message) => void

export type ConnectionPhase = 'connecting' | 'open' | 'reconnecting' | 'closed'

export class RoomConnection {
  readonly code: string
  readonly status = reactive({ phase: 'connecting' as ConnectionPhase, error: '', fatal: false })
  readonly room = shallowReactive<{ info: RoomInfo | null; you: string }>({ info: null, you: '' })
  readonly chat = reactive<ChatEntry[]>([])
  /** 本机时钟与服务端的差值，用于倒计时对齐 */
  clockOffset = 0

  private socket: WebSocket | null = null
  private readonly token: () => string
  private readonly password: string
  private readonly handlers = new Map<string, Set<Handler>>()
  private attempt = 0
  private disposed = false
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private heartbeat: ReturnType<typeof setInterval> | undefined
  private lastSeen = 0
  private openedAt = 0

  constructor(code: string, token: () => string, password = '') {
    this.code = code
    this.token = token
    this.password = password
    this.open()
    document.addEventListener('visibilitychange', this.wake)
    window.addEventListener('online', this.wake)
  }

  get isHost() { return !!this.room.info && this.room.info.host === this.room.you }
  get mySeat(): Seat | null { return this.room.info?.seats.find((s) => s.id === this.room.you)?.seat ?? null }
  now() { return Date.now() + this.clockOffset }

  on(type: string, handler: Handler) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set())
    this.handlers.get(type)!.add(handler)
    return () => { this.handlers.get(type)?.delete(handler) }
  }
  onRelay(channel: string, handler: (data: unknown, from: string, name: string) => void) {
    return this.on('relay', (m) => { if (m.ch === channel) handler(m.data, m.from, m.name) })
  }
  send(message: Message) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false
    this.socket.send(JSON.stringify(message))
    return true
  }
  relay(channel: string, data: unknown, to?: string) { return this.send({ t: 'relay', ch: channel, data, to }) }

  private open() {
    if (this.disposed) return
    const previous = this.socket
    this.openedAt = Date.now()
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = (this.socket = new WebSocket(`${scheme}://${location.host}/api/v1/ws/rooms/${this.code}`))
    previous?.close() // 同一时刻只留一条连接：旧的若晚一步完成握手，会把新的顶下线
    socket.onopen = () => {
      this.lastSeen = Date.now()
      // 凭证放在首条消息里而不是 URL，避免进入反代访问日志
      socket.send(JSON.stringify({ t: 'hello', token: this.token(), password: this.password }))
      clearInterval(this.heartbeat)
      this.heartbeat = setInterval(() => {
        // 两次心跳都没有任何回应，说明链路已经假死
        if (Date.now() - this.lastSeen > 60_000) return socket.close()
        this.send({ t: 'ping' })
      }, 25_000)
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.lastSeen = Date.now()
      this.receive(JSON.parse(event.data as string))
    }
    socket.onclose = (event) => {
      if (this.socket !== socket) return
      clearInterval(this.heartbeat)
      if (this.disposed || this.status.fatal) { this.status.phase = 'closed'; return }
      if ([4001, 4003, 4004, 4010].includes(event.code)) {
        this.status.fatal = true
        this.status.phase = 'closed'
        this.status.error ||= event.code === 4010 ? '房间已关闭' : '已离开房间'
        this.emit({ t: 'fatal' })
        return
      }
      this.status.phase = 'reconnecting'
      const delay = Math.min(8000, 500 * 2 ** this.attempt++) * (0.8 + Math.random() * 0.4)
      this.retryTimer = setTimeout(() => this.open(), delay)
    }
  }

  /** 切回前台或网络恢复时立即重连，不等退避计时。 */
  private readonly wake = () => {
    if (document.hidden || this.disposed || this.status.fatal) return
    if (this.status.phase !== 'reconnecting') { this.send({ t: 'ping' }); return }
    // 切回前台和网络恢复常常同时触发；刚发起的重连先等它几秒，不重复开
    if (this.socket && this.socket.readyState <= WebSocket.OPEN && Date.now() - this.openedAt < 5000) return
    clearTimeout(this.retryTimer)
    this.open()
  }

  private receive(message: Message) {
    if (typeof message.now === 'number') this.clockOffset = message.now - Date.now()
    switch (message.t) {
      case 'welcome':
        this.attempt = 0
        this.status.phase = 'open'
        this.status.error = ''
        this.room.you = message.you
        this.room.info = message.room
        this.chat.splice(0, this.chat.length, ...message.chat)
        break
      case 'room': this.room.info = message.room; break
      case 'chat': this.chat.push(message.entry); if (this.chat.length > 120) this.chat.shift(); break
      case 'chatcleared': this.chat.splice(0); break
      case 'replaced': this.fail('已在另一个窗口打开这个房间'); break
      case 'kicked': this.fail('你已被房主移出房间'); break
      case 'closed': this.fail(message.message); break
      case 'error': if (['auth', 'gone', 'banned', 'full'].includes(message.code)) this.fail(message.message); break
    }
    this.emit(message)
  }
  private fail(message: string) { this.status.error = message; this.status.fatal = true }
  private emit(message: Message) { for (const handler of [...(this.handlers.get(message.t) ?? [])]) handler(message) }

  dispose() {
    this.disposed = true
    clearTimeout(this.retryTimer)
    clearInterval(this.heartbeat)
    document.removeEventListener('visibilitychange', this.wake)
    window.removeEventListener('online', this.wake)
    this.socket?.close(1000)
    this.handlers.clear()
  }
}

export type CommitMessage = { t: 'commit'; round: number; version: number; seq?: number; state: unknown; views?: Record<string, unknown>; events: unknown[]; result?: GameResult | null }
