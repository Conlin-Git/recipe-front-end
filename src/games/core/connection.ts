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
  private disposed = false
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private heartbeat: ReturnType<typeof setInterval> | undefined
  private probeTimer: ReturnType<typeof setTimeout> | undefined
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
      socket.send(JSON.stringify({ t: 'hello', token: this.token(), password: this.password, features: ['probe'] }))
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
      clearTimeout(this.probeTimer)
      this.receive(JSON.parse(event.data as string))
    }
    socket.onclose = (event) => {
      if (this.socket !== socket) return
      clearInterval(this.heartbeat)
      clearTimeout(this.probeTimer)
      if (this.disposed || this.status.fatal) { this.status.phase = 'closed'; return }
      if ([4001, 4003, 4004, 4010].includes(event.code)) {
        this.status.fatal = true
        if (event.code === 4004 || event.code === 4010) this.status.gone = true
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
    // 又切走了：后台的计时不准，回来时再重新问
    if (document.hidden) { clearTimeout(this.probeTimer); return }
    if (this.disposed || this.status.fatal) return
    if (this.status.phase !== 'reconnecting') { this.probe(); return }
    // 切回前台和网络恢复常常同时触发；刚发起的重连先等它几秒，不重复开
    if (this.socket && this.socket.readyState <= WebSocket.OPEN && Date.now() - this.openedAt < 5000) return
    clearTimeout(this.retryTimer)
    this.open()
  }
  /** 手机切走再回来，连接常常看着还开着、其实早断了：问一声，3 秒内什么消息都没有就换一条，不等心跳 */
  private probe() {
    clearTimeout(this.probeTimer)
    const sent = this.send({ t: 'ping' })
    if (this.status.phase !== 'open') return
    if (!sent) { this.reconnect(); return } // 正卡在关闭途中，等它关完还要很久
    const due = Date.now() + PROBE_MS
    this.probeTimer = setTimeout(() => {
      // 计时器自己就迟到了（合盖、页面被冻结），回音可能还排在后面：重新问一次，不误断
      if (Date.now() - due > 1000) this.probe()
      else this.reconnect()
    }, PROBE_MS)
  }
  /** 不等旧连接关完，直接换一条。只在看着还连着时有用，已经在重连就不再添一条 */
  reconnect() {
    if (this.disposed || this.status.fatal || this.status.phase !== 'open') return
    clearTimeout(this.probeTimer)
    clearInterval(this.heartbeat)
    this.status.phase = 'reconnecting'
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
        this.features.clear()
        if (Array.isArray(message.features)) for (const name of message.features) this.features.add(String(name))
        this.chat.splice(0, this.chat.length, ...message.chat)
        break
      case 'room': this.room.info = message.room; break
      // 我是房主又切到了后台：服务端问页面还活着没有。应得上就接着由我算牌，手机被冻住应不上，就先换别人
      case 'probe': this.send({ t: 'ping' }); break
      case 'chat': this.chat.push(message.entry); if (this.chat.length > 120) this.chat.shift(); break
      case 'chatcleared': this.chat.splice(0); break
      case 'replaced': this.fail('已在另一个窗口打开这个房间'); break
      case 'kicked': this.fail('你已被房主移出房间'); break
      case 'closed': this.fail(message.message); break
      case 'error': if (message.code === 'gone') this.status.gone = true; if (['auth', 'gone', 'banned', 'full'].includes(message.code)) this.fail(message.message); break
    }
    this.emit(message)
  }
  private fail(message: string) { this.status.error = message; this.status.fatal = true }
  private emit(message: Message) { for (const handler of [...(this.handlers.get(message.t) ?? [])]) handler(message) }

  dispose() {
    this.disposed = true
    clearTimeout(this.retryTimer)
    clearTimeout(this.probeTimer)
    clearInterval(this.heartbeat)
    document.removeEventListener('visibilitychange', this.wake)
    window.removeEventListener('online', this.wake)
    this.socket?.close(1000)
    this.handlers.clear()
  }
}

export type CommitMessage = { t: 'commit'; round: number; version: number; seq?: number; state: unknown; views?: Record<string, unknown>; events: unknown[]; result?: GameResult | null }
