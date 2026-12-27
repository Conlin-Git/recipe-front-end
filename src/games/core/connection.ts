/**
 * 房间连接：WebSocket + 自动重连 + 25 秒心跳（桌游思考常超过 Nginx 默认的 60 秒空闲超时）。
 * 协议见 recipe-back-end/app/realtime/hub.py。
 */
import { reactive, shallowReactive } from 'vue'
import type { RoomKind } from '../catalog'
import type { AwayMark } from './away'
import type { GameResult, PlayerInfo, Seat } from './types'

export interface RoomInfo {
  code: string
  stamp?: string
  kind: RoomKind
  title: string
  status: 'waiting' | 'playing' | 'finished'
  host: string
  options: Record<string, unknown>
  optionsRev?: number
  round: number
  hasPassword: boolean
  /** 没有变化的话，房间会在这个时刻自动关闭（服务端时间，毫秒） */
  closesAt?: number
  seats: PlayerInfo[]
  spectators: Array<{ id: string; name: string; avatar: string | null; away?: AwayMark | null }>
  /** enabled：这台服务器现在能用语音；open：观战的人可以发言；muted：被房主禁麦的人 */
  voice?: { enabled: boolean; open: boolean; muted: string[] }
  /** 被管理员禁言的人：不能打字，照样能玩。旧后端不给 */
  gagged?: string[]
}
export interface ChatEntry { id: string; from: string; name: string; avatar: string | null; text: string; at: number; emote: boolean }
export interface ActionRequest { seq: number; seat: Seat; action: unknown; rand: number; now: number; cid?: string; from: string }
export interface RelayMessage { ch: string; from: string; name: string; data: unknown }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Message = { t: string; [key: string]: any }
type Handler = (message: Message) => void

export type ConnectionPhase = 'connecting' | 'open' | 'reconnecting' | 'closed'

/** 切回前台问一声之后，这么久没有任何回音就当链路已经断了 */
const PROBE_MS = 3000

export class RoomConnection {
  readonly code: string
  /** gone：房间本身没了（过期、已关闭），和被移出、密码不对这些「进不去」分开 */
  readonly status = reactive({ phase: 'connecting' as ConnectionPhase, error: '', fatal: false, gone: false })
  readonly room = shallowReactive<{ info: RoomInfo | null; you: string }>({ info: null, you: '' })
  readonly chat = reactive<ChatEntry[]>([])
  /** 服务端认得的新消息；旧后端没有这一项 */
  readonly features = new Set<string>()
  /** 本机时钟与服务端的差值，用于倒计时对齐 */
  clockOffset = 0

  private socket: WebSocket | null = null
  private readonly token: () => string
  private readonly password: string
  private readonly handlers = new Map<string, Set<Handler>>()
  private attempt = 0
  private version = -1
  private lastSeq = 0
  private disposed = false
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private heartbeat: ReturnType<typeof setInterval> | undefined
  private probeTimer: ReturnType<typeof setTimeout> | undefined
  private lastSeen = 0
  private lastProbe = -Infinity
  private reconnectOnWake = false
  private openedAt = 0

  constructor(code: string, token: () => string, password = '') {
    this.code = code
    this.token = token
    this.password = password
    this.open()
    document.addEventListener('visibilitychange', this.wake)
    window.addEventListener('online', this.wake)
  }

  /** 进房用的那份凭证：登录用户的、或者游客的。取语音、复盘日志时游客也要靠它 */
  get credential() { return this.token() }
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
    if (this.disposed || this.status.fatal || this.status.phase !== 'open' || this.socket?.readyState !== WebSocket.OPEN) return false
    try { this.socket.send(JSON.stringify(message)); return true } catch { return false }
  }
  relay(channel: string, data: unknown, to?: string) { return this.send({ t: 'relay', ch: channel, data, to }) }

  private open() {
    if (this.disposed || this.status.fatal || document.hidden) return
    this.clearTimers()
    this.reconnectOnWake = false
    const previous = this.socket
    this.openedAt = Date.now()
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = (this.socket = new WebSocket(`${scheme}://${location.host}/api/v1/ws/rooms/${this.code}`))
    previous?.close() // 同一时刻只留一条连接：旧的若晚一步完成握手，会把新的顶下线
    this.retryTimer = setTimeout(() => this.drop(socket), 12_000) // 等待握手和 welcome
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.lastSeen = Date.now()
      // 凭证放在首条消息里而不是 URL，避免进入反代访问日志
      socket.send(JSON.stringify({ t: 'hello', token: this.token(), password: this.password, features: ['probe'] }))
    }
    socket.onmessage = (event) => {
      if (this.socket !== socket || this.status.fatal) return
      let message: Message
      try { message = JSON.parse(event.data) } catch { return this.drop(socket) }
      if (typeof message?.t !== 'string') return this.drop(socket)
      if (this.status.phase !== 'open' && ['room', 'state', 'host', 'request'].includes(message.t)) return
      if (message.t === 'welcome' || message.t === 'room') {
        const room: RoomInfo = message.room
        if (room?.code !== this.code || !Number.isSafeInteger(room.round) || !['waiting', 'playing', 'finished'].includes(room.status) ||
            !Array.isArray(room.seats) || room.seats.some(p => !Number.isSafeInteger(p?.seat)) || !Array.isArray(room.spectators)) return this.drop(socket)
      }
      this.lastSeen = Date.now()
      clearTimeout(this.probeTimer)
      this.probeTimer = undefined
      this.receive(message)
    }
    socket.onclose = (event) => this.drop(socket, event.code)
  }
  private drop(socket: WebSocket, code = 0) {
    if (this.socket !== socket) return
    this.socket = null
    this.clearTimers()
    if (socket.readyState <= WebSocket.OPEN) socket.close()
    if (this.disposed || this.status.fatal) { this.status.phase = 'closed'; return }
    if ([4001, 4003, 4004, 4010].includes(code)) {
      this.status.fatal = true
      if (code === 4004 || code === 4010) this.status.gone = true
      this.status.phase = 'closed'
      this.status.error ||= code === 4010 ? '房间已关闭' : '已离开房间'
      this.emit({ t: 'fatal' })
      return
    }
    this.status.phase = 'reconnecting'
    if (document.hidden) return
    const delay = Math.min(8000, 500 * 2 ** this.attempt++) * (0.8 + Math.random() * 0.4)
    this.retryTimer = setTimeout(() => this.open(), delay)
  }
  private clearTimers() {
    clearTimeout(this.retryTimer)
    clearTimeout(this.probeTimer)
    this.probeTimer = undefined
    clearInterval(this.heartbeat)
  }
  private startHeartbeat() {
    clearInterval(this.heartbeat)
    if (document.hidden) return
    let previous = Date.now()
    this.heartbeat = setInterval(() => {
      if (document.hidden) return
      const now = Date.now()
      // 休眠期间页面可能始终可见，延误的心跳先探活，避免直接断开健康连接。
      if (now - previous > 30_000) return this.wake()
      previous = now
      if (now - this.lastSeen > 60_000 || !this.send({ t: 'ping' })) this.reconnect()
    }, 25_000)
  }

  /** 后台只暂停主动探活和重试，仍接收局面并回答房主探测。 */
  private readonly wake = () => {
    if (this.disposed || this.status.fatal) return
    if (document.hidden) { this.clearTimers(); this.lastProbe = -Infinity; return }
    if (this.status.phase === 'open') {
      if (this.reconnectOnWake) return this.reconnect()
      // 前台与联网通知常常同时到，连同步应答也只探一次。
      if (this.probeTimer !== undefined || Date.now() - this.lastProbe < 500) return
      this.startHeartbeat()
      return this.probe()
    }
    this.lastProbe = Date.now()
    const socket = this.socket, elapsed = this.lastProbe - this.openedAt
    if (!socket || socket.readyState > WebSocket.OPEN || elapsed >= 5000) return this.open()
    // 刚开始握手就切到后台，回来只补上原来的超时。
    clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => this.drop(socket), 12_000 - elapsed)
  }
  /** 先设超时再发包，同步应答也能撤销超时。 */
  private probe() {
    this.lastProbe = Date.now()
    const due = this.lastProbe + PROBE_MS
    this.probeTimer = setTimeout(() => {
      if (document.hidden || this.status.phase !== 'open') return
      // 计时器自己就迟到了（合盖、页面被冻结），回音可能还排在后面：重新问一次，不误断
      if (Date.now() - due > 1000) this.probe()
      else this.reconnect()
    }, PROBE_MS)
    if (!this.send({ t: 'ping' })) this.reconnect()
  }
  /** 不等旧连接关完，直接换一条。只在看着还连着时有用，已经在重连就不再添一条 */
  reconnect() {
    if (this.disposed || this.status.fatal || this.status.phase !== 'open') return
    // 玩家出手一直未确认，后台到期的强制换线留到恢复时完成。
    if (document.hidden) { this.reconnectOnWake = true; return }
    this.lastProbe = Date.now()
    this.status.phase = 'reconnecting'
    this.open()
  }

  private receive(message: Message) {
    const current = this.room.info
    switch (message.t) {
      case 'welcome':
        if (current?.stamp && current.stamp !== message.room.stamp) {
          this.fail('房间已变更，请向朋友索取新邀请')
          this.socket?.close()
          return
        }
        if (current && (message.room.round < current.round ||
            message.room.round === current.round && message.room.status !== 'waiting' && (
              !Number.isSafeInteger(message.version) || message.version < this.version ||
              current.status === 'waiting' || current.status === 'finished' && message.room.status !== 'finished'))) {
          this.fail('恢复进度落后，已暂停同步，请稍后重新加入')
          this.socket?.close()
          return
        }
        clearTimeout(this.retryTimer)
        this.startHeartbeat()
        this.attempt = 0
        this.version = Number.isSafeInteger(message.version) ? message.version : -1
        this.lastSeq = 0
        this.status.phase = 'open'
        this.status.error = ''
        this.room.you = message.you
        this.room.info = message.room
        this.features.clear()
        if (Array.isArray(message.features)) for (const name of message.features) if (typeof name === 'string') this.features.add(name)
        this.chat.splice(0, this.chat.length, ...(Array.isArray(message.chat) ? message.chat.slice(-120).filter(entry => typeof entry?.text === 'string') : []))
        break
      case 'room': {
        const room: RoomInfo = message.room
        if (!current || room.round < current.round) return
        // 回到等待室时仍用上一局的局号，再开局才会递增。
        if (room.round === current.round) {
          if (current.status === 'waiting' && room.status !== 'waiting') return
          if (current.status === 'finished' && room.status === 'playing') return
        } else {
          this.version = -1
          this.lastSeq = 0
        }
        this.room.info = room
        break
      }
      case 'state':
        if (!current || current.status === 'waiting' || message.round !== current.round || message.view?.state == null ||
            !Number.isSafeInteger(message.version) || message.version < this.version) return
        if (message.version === this.version) {
          // 重发成功时只需解锁本次动作，不能重播动画或结算。
          if (message.ack) this.emit({ t: 'ack', ack: message.ack })
          return
        }
        this.version = message.version
        break
      case 'host':
        // 移交时 host 先于 room，不能用旧房主身份丢弃交接。
        if (current?.status !== 'playing' || message.status !== 'playing' || !Array.isArray(message.pending) ||
            message.pending.some((request: ActionRequest) => !Number.isSafeInteger(request?.seq))) return
        this.lastSeq = message.pending.reduce((n: number, request: ActionRequest) => Math.max(n, request.seq), 0)
        break
      case 'request':
        if (!this.isHost || current?.status !== 'playing' || !Number.isSafeInteger(message.seq) || message.seq <= this.lastSeq) return
        this.lastSeq = message.seq
        break
      // 我是房主又切到了后台：服务端问页面还活着没有。应得上就接着由我算牌，手机被冻住应不上，就先换别人
      case 'probe': this.send({ t: 'ping' }); break
      case 'chat':
        if (typeof message.entry?.text !== 'string') return
        this.chat.push(message.entry)
        if (this.chat.length > 120) this.chat.shift()
        break
      case 'chatcleared': this.chat.splice(0); break
      case 'replaced': this.fail('已在另一个窗口打开这个房间'); break
      case 'kicked': this.fail('你已被房主移出房间'); break
      case 'closed': this.fail(message.message); break
      case 'error': if (message.code === 'gone') this.status.gone = true; if (['auth', 'gone', 'banned', 'full'].includes(message.code)) this.fail(message.message); break
    }
    if (Number.isFinite(message.now)) this.clockOffset = message.now - Date.now()
    this.emit(message)
  }
  private fail(message: string) { this.clearTimers(); this.status.error = message; this.status.fatal = true }
  private emit(message: Message) { for (const handler of [...(this.handlers.get(message.t) ?? [])]) handler(message) }

  dispose() {
    this.disposed = true
    this.status.phase = 'closed'
    this.clearTimers()
    document.removeEventListener('visibilitychange', this.wake)
    window.removeEventListener('online', this.wake)
    const socket = this.socket
    this.socket = null
    socket?.close(1000)
    this.handlers.clear()
  }
}

export type CommitMessage = { t: 'commit'; round: number; version: number; seq?: number; state: unknown; views?: Record<string, unknown>; events: unknown[]; result?: GameResult | null }
