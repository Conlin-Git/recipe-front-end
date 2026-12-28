/** 本地与联机会话：对界面暴露同一个 GameSession，差异都收在这里。 */
import { getCurrentScope, onScopeDispose, shallowReactive } from 'vue'
import { rulesOnly } from '../social/handZones'
import { computeAi } from './ai'
import type { ActionRequest, CommitMessage, RoomConnection } from './connection'
import type { GameModule } from './registry'
import { freshSeed } from './rng'
import type { ActionContext, GameEvent, GameResult, GameSession, PlayerInfo, Seat, SeatInfo } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Listener = (events: GameEvent[], state: any, previous: any) => void

export interface LogEntry { seat: Seat; action: unknown; rand: number; now: number }
export interface ReplayData { players: PlayerInfo[]; seed: number; options: object; startedAt: number; log: LogEntry[] }

abstract class BaseSession implements GameSession<any, any> {
  abstract readonly mode: 'local' | 'online'
  protected readonly kind: string
  protected readonly module: GameModule
  protected readonly data = shallowReactive({
    state: null as any, players: [] as PlayerInfo[], result: null as GameResult | null, busy: false, previewing: false, mySeat: null as Seat | null, thinking: null as Seat | null, epoch: 0, undoable: 0, lag: 0,
  })
  private readonly listeners = new Set<Listener>()
  onError: (message: string) => void = () => {}

  constructor(kind: string, module: GameModule) {
    this.kind = kind
    this.module = module
  }
  get state() { return this.data.state }
  get players() { return this.data.players }
  get mySeat() { return this.data.mySeat }
  get result() { return this.data.result }
  get busy() { return this.data.busy }
  get previewing() { return this.data.previewing }
  get thinking() { return this.data.thinking }
  /** 悔棋一次加一：界面据此整体重建，不残留半截的选择和动画 */
  get epoch() { return this.data.epoch }
  /** 单机桌的钟比真实时间慢多少毫秒：停过、悔过棋的那段不走。联机一直是 0 */
  get lag() { return this.data.lag }
  get active(): Seat[] { return this.data.state && !this.data.result ? this.module.engine.active(this.data.state) : [] }
  /** 人不在的时候 AI 替得上；这一桌也就留得住 */
  get replaceable() { return !this.module.realtime && !this.module.attended }
  get isMyTurn() { return this.data.mySeat !== null && this.active.includes(this.data.mySeat) }

  onEvents(listener: Listener) {
    this.listeners.add(listener)
    const off = () => { this.listeners.delete(listener) }
    if (getCurrentScope()) onScopeDispose(off)
    return off
  }
  protected publish(state: any, events: GameEvent[]) {
    const previous = this.data.state
    this.data.state = state
    if (events.length) for (const listener of [...this.listeners]) listener(events, state, previous)
  }
  protected viewOf(state: any, seat: Seat | null) { return this.module.engine.view ? this.module.engine.view(state, seat) : state }
  protected eventsOf(events: GameEvent[], seat: Seat | null, state: any) {
    return this.module.engine.viewEvents ? this.module.engine.viewEvents(events, seat, state) : events
  }
  /** 让 AI 行动；大模型 AI 失败时退回本地规则 AI。 */
  protected async think(state: any, player: PlayerInfo) {
    const view = this.viewOf(state, player.seat)
    if (this.module.remoteAi && (this.module.remoteOn?.(view) ?? true)) {
      try { return await this.module.remoteAi(view, player.seat) } catch { /* 模型不可用：走本地 AI */ }
    }
    return computeAi(this.kind, view, player.seat, player.difficulty)
  }
  /**
   * 替 AI 座位想一步，保证拿回来的走得通：算到一半抛错、给出不合法的动作，就换轻松档、换一组随机数再想两次。
   * 都不行返回 null。不能让一款游戏的 AI 出一次错，整桌就停在那里。
   */
  protected async decide(state: any, player: PlayerInfo, now: () => number): Promise<{ action: unknown } | null> {
    const { engine } = this.module
    let why: unknown = null
    for (let tries = 0; tries < 3; tries++) {
      try {
        const action = await (tries ? computeAi(this.kind, this.viewOf(state, player.seat), player.seat, 'easy') : this.think(state, player))
        const ctx = { rand: 0, now: now() }
        why = engine.validate(state, player.seat, action, ctx)
        if (why) continue
        engine.reduce(state, player.seat, action, ctx) // 放行了也可能走到一半出错，先空走一遍
        return { action }
      } catch (error) { why = error }
    }
    // 有限时的环节（打字竞速没到点不能交卷）到点自然会往下走，不算出错
    if (!engine.deadline?.(state)) console.error(`[ai] ${this.kind} 座位 ${player.seat} 想不出能走的一步：`, why)
    return null
  }
  abstract dispatch(action: any): void
  abstract dispose(): void
}

const AI_DELAY = 650
/** AI 想不出能走的一步时，隔这么久再试 */
const AI_RETRY = 8000
const AI_STUCK = 'AI 牌友这一步没想出来，过一会儿会再试'
const seatInfo = (players: PlayerInfo[]): SeatInfo[] => players.map((p) => ({ seat: p.seat, name: p.name, kind: p.kind === 'ai' ? 'ai' : 'human' }))

// 保留日志和每 32 步的完整局面。回到任意一步至多重演 31 个动作，沿用原时钟和随机数。
const INTERVAL = 32
function advance(module: GameModule, log: LogEntry[], state: any, from: number, to: number) {
  for (let i = from; i < to; i++) {
    const entry = log[i]!
    state = module.engine.reduce(state, entry.seat, entry.action, entry).state
  }
  return state
}

// ---------------- 本地：单人对 AI / 同屏多人 ----------------

export class LocalSession extends BaseSession {
  readonly mode = 'local' as const
  readonly replay: ReplayData
  private full: any
  private timer: ReturnType<typeof setTimeout> | undefined
  private deadlineTimer: ReturnType<typeof setTimeout> | undefined
  private disposed = false
  /** 每次真人动作前的日志下标，不再引用每一步的局面 */
  private readonly past: number[] = []
  private readonly checkpoints: any[] = []
  /** 悔掉的动作用过的随机数：重走时按原顺序再用，悔棋不能用来重掷骰子、重摸牌 */
  private fate: number[] = []
  /** 整桌停住的时刻；在走就是 0 */
  private pausedAt = 0
  /** 每走一步、悔一步都叫一声，用来存进度 */
  onStep: () => void = () => {}

  /** saved：接着打上次存下的那一局 */
  constructor(kind: string, module: GameModule, players: PlayerInfo[], options: object, saved?: { replay: ReplayData; states: any[]; at: number; fate: number[]; lag?: number }) {
    super(kind, module)
    this.data.players = players
    if (saved) {
      this.replay = saved.replay
      this.full = saved.states.at(-1)
      for (let i = 0; i < saved.states.length; i += INTERVAL) this.checkpoints.push(saved.states[i])
      saved.replay.log.forEach((entry, i) => {
        // 到点系统替他走的不算他走的：悔到那一步，剩的时间是 0，马上又会被代走
        const due = module.engine.deadline?.(saved.states[i]), late = due && due.seat === entry.seat && entry.now >= due.at && JSON.stringify(due.action) === JSON.stringify(entry.action)
        if (players[entry.seat]?.kind === 'human' && !late) this.past.push(i)
      })
      this.data.undoable = this.past.length
      this.fate = [...saved.fate]
      this.data.lag = Date.now() - saved.at + (saved.lag ?? 0)
    } else {
      const seed = freshSeed()
      this.replay = { players, seed, options, startedAt: Date.now(), log: [] }
      this.full = module.engine.init(seatInfo(players), seed, rulesOnly(options), this.replay.startedAt)
      this.checkpoints.push(this.full)
    }
    this.refresh([])
    this.schedule()
  }
  /** 悔棋后还没用掉的随机数：要和进度一起存，不然悔一步、刷新一下就能重掷骰子 */
  get unspent() { return this.fate }
  /** 没有遮挡的完整局面，存进度时留个指纹 */
  get board() { return this.full }
  /**
   * 桌上的钟：能停、能往回拨。引擎拿到的时间、限时环节、界面上的倒计时都看它，才不会一边显示还有时间、一边已经替人走了。
   * 暂时离开时停着；悔棋就拨回走那一步的时刻；存档接着打，从存的那一刻走起。
   */
  private now = () => Date.now() - this.data.lag
  /** 暂时离开：AI 不偷跑，倒计时也停 */
  pause() { if (this.pausedAt) return; this.pausedAt = Date.now(); this.schedule() }
  resume() { if (!this.pausedAt) return; this.data.lag += Date.now() - this.pausedAt; this.pausedAt = 0; this.schedule() }
  private humans() { return this.data.players.filter((p) => p.kind === 'human') }
  private refresh(events: GameEvent[]) {
    const active = this.module.engine.active(this.full)
    const humans = this.humans()
    // 只有一位真人时视角固定；同屏多人时跟随当前行动者
    this.data.mySeat = humans.length === 1 ? humans[0]!.seat : humans.find((p) => active.includes(p.seat))?.seat ?? this.data.mySeat ?? humans[0]?.seat ?? null
    this.data.result = this.module.engine.result(this.full)
    this.publish(this.viewOf(this.full, this.data.mySeat), this.eventsOf(events, this.data.mySeat, this.full))
  }
  private apply(seat: Seat, action: unknown, ctx: ActionContext = { rand: this.fate[0] ?? freshSeed(), now: this.now() }): string | null {
    const reason = this.module.engine.validate(this.full, seat, action, { ...ctx, local: true })
    if (reason) return reason
    this.fate.shift()
    const { state, events } = this.module.engine.reduce(this.full, seat, action, ctx)
    this.full = state
    this.replay.log.push({ seat, action, ...ctx })
    if (this.replay.log.length % INTERVAL === 0) this.checkpoints.push(state)
    this.refresh(events)
    this.schedule()
    this.onStep()
    return null
  }
  private schedule() {
    clearTimeout(this.timer)
    clearTimeout(this.deadlineTimer)
    // 最后一步常常是 AI 走的：结束时也要收掉「思考中」
    if (this.data.result || this.disposed || this.pausedAt) { this.data.thinking = null; return }
    const due = this.module.engine.deadline?.(this.full)
    if (due) {
      // 定时器会早到一两毫秒，规则那边还没到点就不放行：过一下再来，不然整桌停在这个环节
      let wait = 20
      const expire = () => { if (this.apply(due.seat, due.action)) this.deadlineTimer = setTimeout(expire, wait = Math.min(1000, wait * 2)) }
      this.deadlineTimer = setTimeout(expire, Math.max(0, due.at - this.now()))
    }
    const active = this.module.engine.active(this.full)
    const ai = this.data.players.find((p) => p.kind === 'ai' && active.includes(p.seat))
    if (!ai) { this.data.thinking = null; return }
    this.data.thinking = ai.seat
    const snapshot = this.full
    const attempt = async (again: boolean) => {
      const found = await this.decide(snapshot, ai, this.now)
      if (this.disposed || this.pausedAt || this.full !== snapshot) return
      if (found && !this.apply(ai.seat, found.action)) return
      if (!again && !this.module.engine.deadline?.(snapshot)) this.onError(AI_STUCK)
      this.timer = setTimeout(() => void attempt(true), AI_RETRY)
    }
    this.timer = setTimeout(() => void attempt(false), this.module.aiDelay?.(snapshot) ?? AI_DELAY)
  }
  dispatch(action: unknown) {
    // 收桌以后才到的（海龟汤的答复）不能再走，也不能把丢掉的进度又存回来
    if (this.disposed || this.pausedAt || this.data.mySeat === null || this.data.result) return
    const before = this.replay.log.length
    const reason = this.apply(this.data.mySeat, action)
    if (reason) { this.onError(reason); return }
    this.past.push(before)
    this.data.undoable = this.data.result ? 0 : this.past.length
  }
  get canUndo() { return this.data.undoable > 0 && !this.data.result }
  /** 回到上一次真人动作之前；之后 AI 走的几步一并撤销。 */
  undo() {
    if (this.disposed || this.pausedAt || !this.canUndo) return
    const log = this.past.pop()!
    const base = Math.floor(log / INTERVAL)
    const state = advance(this.module, this.replay.log, this.checkpoints[base], base * INTERVAL, log)
    this.checkpoints.length = base + 1
    this.data.lag = Date.now() - this.replay.log[log]!.now
    this.fate = [...this.replay.log.slice(log).map((entry) => entry.rand), ...this.fate]
    this.replay.log.length = log
    this.full = state
    this.data.undoable = this.past.length
    this.data.epoch++
    this.refresh([])
    this.schedule()
    this.onStep()
  }
  /** 单人局让 AI 按大师水平替我想一步，只返回建议，不落子。局面已变或想不出来时返回 null。 */
  async suggest(): Promise<unknown> {
    const seat = this.data.mySeat, snapshot = this.full
    if (seat === null || !this.isMyTurn || this.humans().length !== 1) return null
    const action = await computeAi(this.kind, this.viewOf(snapshot, seat), seat, 'hard')
    if (this.disposed || this.full !== snapshot) return null
    return this.module.engine.validate(snapshot, seat, action, { rand: 0, now: this.now() }) ? null : action
  }
  dispose() { this.disposed = true; clearTimeout(this.timer); clearTimeout(this.deadlineTimer) }
}

// ---------------- 联机 ----------------

/** 出手后这么久没有回音，就用同一个编号再发一次；还没有回音就换一条连接 */
const RESEND_MS = 8000
/** 替 AI、到点动作发的那一步被退回后，缓一缓再重新安排，不会一直顶着发 */
const REPLAN_MS = 1000
/** 已经发出、还没等到确认的动作。cid 从头到尾不变，服务端靠它认出重发 */
interface Flight { cid: string; seat: Seat; action: unknown; round: number; tries: number }
interface HostHandover { version: number; state: any; seed: number; status: string; pending: ActionRequest[] }

export class OnlineSession extends BaseSession {
  readonly mode = 'online' as const
  get roomOptions() { return this.conn.room.info?.options }
  private readonly conn: RoomConnection
  private readonly offs: Array<() => void> = []
  /** 仅房主持有完整状态 */
  private full: any = null
  private fullVersion = 0
  private flight: Flight | null = null
  private flightTimer: ReturnType<typeof setTimeout> | undefined
  /** 服务端认得重发的动作时才自救，否则会多走一步 */
  private dedupe = false
  private actionAck = false
  /** 预览期间收着的权威局面 */
  private settled: any = null
  private aiTimers = new Map<Seat, ReturnType<typeof setTimeout>>()
  private deadlineTimer: ReturnType<typeof setTimeout> | undefined
  private offlineTimer: ReturnType<typeof setInterval> | undefined
  private replan: ReturnType<typeof setTimeout> | undefined
  private refusals = 0
  private refusedAt: any = null
  /** 现在看着的是第几局 */
  private round = 0
  private offlineSince = new Map<Seat, number>()

  constructor(kind: string, module: GameModule, conn: RoomConnection) {
    super(kind, module)
    this.conn = conn
    this.offs.push(
      conn.on('welcome', (m) => {
        // 出手时连的服务端还不会记编号（正好赶上它升级重启）：分不清走没走过，不能重发
        this.clearHost()
        const known = this.dedupe
        this.dedupe = Array.isArray(m.features) && m.features.includes('dedupe')
        this.actionAck = Array.isArray(m.features) && m.features.includes('actionAck')
        this.sync()
        this.data.result = m.result
        const flight = known && this.dedupe && m.view && !m.result ? this.flight : null
        if (!flight) this.land()
        this.withdraw()
        if (m.view) this.publish(m.view.state, []); else this.data.state = null
        // 断线时手里那一步不知道送到没有：原样再发，没走过的会走，走过的只回一句确认
        if (flight) this.launch(flight)
      }),
      conn.on('room', () => { this.sync(); this.drive() }),
      conn.on('ack', (m) => { if (m.ack === this.flight?.cid) this.land() }),
      conn.on('state', (m) => {
        if (m.round !== this.round) return
        this.data.result = m.result
        if (m.result || (m.ack && m.ack === this.flight?.cid)) this.land()
        this.withdraw()
        this.publish(m.view.state, m.view.events ?? [])
      }),
      conn.on('reject', (m) => {
        // 不带编号的是房主的浏览器替 AI、到点动作发的，和自己手头的事无关：不提示，按最新局面重新安排
        if (typeof m.cid !== 'string') { this.refused(); return }
        if (m.cid !== this.flight?.cid) return
        this.land()
        this.onError(m.message)
      }),
      conn.on('error', (m) => {
        // 刚把房主交出去、座位刚换人，路上那条替 AI 出的手才会被挡下：不是我点的，不提示
        if (m.code === 'not_host' || (m.code === 'not_your_seat' && !this.flight)) return
        // 新裁判按编号逐条拒绝。全桌暂停、成员和聊天提示都不能解锁仍在重试的出手。
        if (!this.actionAck && !m.retrying && m.code !== 'too_fast' && m.code !== 'bad_target' &&
            !(m.code === 'busy' && m.message?.includes('重试'))) this.land()
        if (!conn.status.fatal) this.onError(m.message)
      }),
      conn.on('host', (m) => this.takeOver(m as unknown as HostHandover)),
      conn.on('request', (m) => this.process(m as unknown as ActionRequest)),
    )
    this.offlineTimer = setInterval(() => this.watchOffline(), 5000)
    this.sync()
  }

  private sync() {
    const info = this.conn.room.info
    if (!info) return
    const nextRound = info.round !== this.round
    const seat = this.conn.mySeat
    if (nextRound || info.status !== 'playing' || !this.conn.isHost) this.clearHost()
    // 先撤回预览再清局面，避免上一局的预览底稿在换局或换座后被还原、重发。
    if (this.flight && (info.status !== 'playing' || nextRound || this.flight.seat !== seat)) this.land()
    if (nextRound || info.status === 'waiting' || seat !== this.data.mySeat) {
      this.data.state = null
      this.data.result = null
    }
    this.round = info.round
    this.data.players = info.seats
    this.data.mySeat = seat
    // 转盘管理权跟随当前房主，不能沿用开局时的房主位。观战房主没有可操作座位。
    if (this.kind === 'wheel' && info.status === 'playing') {
      const host = info.seats.find(p => p.id === info.host)?.seat ?? -1
      if (this.data.state && this.data.state.host !== host) this.data.state = { ...this.data.state, host }
      if (this.full && this.full.host !== host) this.full = { ...this.full, host }
    }
  }

  // ---- 玩家 ----
  dispatch(action: unknown) {
    const seat = this.data.mySeat
    if (!this.data.state || this.conn.room.info?.status !== 'playing' || seat === null || this.data.busy || this.data.result) return
    const ahead = this.foresee(seat, action)
    if (typeof ahead === 'string') { this.onError(ahead); return }
    const flight = { cid: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, seat, action, round: this.conn.room.info!.round, tries: 0 }
    this.flight = flight
    this.data.busy = true
    if (ahead) { this.settled = this.data.state; this.data.previewing = true; this.data.state = ahead.state }
    if (!this.launch(flight)) {
      this.land()
      this.onError('网络已断开，正在重连')
    }
  }
  /**
   * 先在本机走一遍，界面不用等来回。只用于声明了 foresee 的模块，而且引擎不能有隐藏信息。
   * 返回文字是不合法的原因，返回局面就先显示出来，返回 null 照旧等确认。
   */
  private foresee(seat: Seat, action: unknown): string | { state: any } | null {
    const { engine, foresee } = this.module, now = this.data.state
    if (!foresee || engine.view || !now) return null
    const ctx = { rand: 0, now: this.conn.now() }
    try {
      const reason = engine.validate(now, seat, action, ctx)
      if (reason) return reason
      if (!foresee(action)) return null
      const { state } = engine.reduce(now, seat, action, ctx)
      // 会分出胜负的一步不提前演：结算、战绩、成就只认权威局面
      return engine.result(state) ? null : { state }
    } catch { return null }
  }
  /** 收起预览，回到最近一次权威局面 */
  private withdraw() {
    if (!this.data.previewing) return
    this.data.state = this.settled
    this.settled = null
    this.data.previewing = false
  }
  /** 手里这一步有了结果（或者作废）：解锁 */
  private land() {
    clearTimeout(this.flightTimer)
    this.flight = null
    this.data.busy = false
    this.withdraw()
  }
  private launch({ cid, seat, action, round }: Flight) {
    clearTimeout(this.flightTimer)
    if (this.dedupe) this.flightTimer = setTimeout(() => this.retry(), RESEND_MS)
    return this.conn.send({ t: 'action', seat, action, cid, ...(this.actionAck ? { round } : {}) })
  }
  private retry() {
    // 正在重连：连上后的 welcome 会接着发
    if (!this.flight || this.conn.status.phase !== 'open') return
    // 重发也没有回音，多半是链路假死，换一条连接。只换一次：再没动静就是房主那边慢，安心等着
    if (++this.flight.tries === 2) this.conn.reconnect()
    else this.launch(this.flight)
  }

  // ---- 房主：确定性引擎 ----
  private takeOver(message: HostHandover) {
    if (message.status !== 'playing') return
    const info = this.conn.room.info!
    this.clearTimers()
    this.fullVersion = message.version
    if (message.state) {
      this.full = message.state
    } else {
      this.full = this.module.engine.init(seatInfo(info.seats), message.seed, rulesOnly({ ...this.module.engine.defaultOptions, ...info.options }), this.conn.now())
      this.commit([])
    }
    for (const request of message.pending) this.process(request)
    this.drive()
  }
  private process(request: ActionRequest) {
    if (!this.full) return
    const ctx = { rand: request.rand, now: request.now }
    let reason: string | null
    try { reason = this.module.engine.validate(this.full, request.seat, request.action, ctx) } catch { reason = '动作格式不正确' }
    if (reason) { this.conn.send({ t: 'reject', seq: request.seq, message: reason }); return }
    let next: { state: any; events: GameEvent[] }
    try { next = this.module.engine.reduce(this.full, request.seat, request.action, ctx) } catch (error) {
      // 放行了却走不下去：退回给出手的人，牌局停在原处，别人照样能走
      console.error(`[engine] ${this.kind} 座位 ${request.seat} 这一步走不下去：`, error)
      this.conn.send({ t: 'reject', seq: request.seq, message: '这一步没走成，换一步试试' })
      return
    }
    this.full = next.state
    this.commit(next.events, request.seq)
    this.drive()
  }
  private commit(events: GameEvent[], seq?: number) {
    const engine = this.module.engine
    const result = engine.result(this.full)
    const message: CommitMessage = { t: 'commit', round: this.conn.room.info!.round, version: ++this.fullVersion, seq, state: this.full, events, result }
    if (engine.view) {
      const pack = (seat: Seat | null) => ({ state: engine.view!(this.full, seat), events: this.eventsOf(events, seat, this.full) })
      message.views = Object.fromEntries(this.data.players.map((p) => [String(p.seat), pack(p.seat)]))
      message.views.spec = pack(null)
      message.events = []
    }
    this.conn.send(message)
    if (result) this.clearTimers()
  }
  /** 替别人发的那一步没走成：缓一缓按最新局面再来。同一个局面连着几次都不行就放慢，是 AI 的座位就说一声 */
  private refused() {
    if (!this.full || !this.conn.isHost) return
    // 几个 AI 同时行动时，一轮里会有好几条一起被退回：已经在等重排了，只算一次
    if (this.replan && this.refusedAt === this.full) return
    this.refusals = this.refusedAt === this.full ? this.refusals + 1 : 1
    this.refusedAt = this.full
    const active = this.module.engine.active(this.full)
    if (this.refusals === 3 && this.data.players.some((p) => active.includes(p.seat) && (p.kind === 'ai' || p.autopilot))) this.onError(AI_STUCK)
    clearTimeout(this.replan)
    this.replan = setTimeout(() => { this.replan = undefined; this.drive() }, this.refusals < 3 ? REPLAN_MS : AI_RETRY)
  }
  /** 房主负责推进 AI 座位、托管座位与限时环节。 */
  private drive() {
    // 房主交给别人后，之前排好的 AI 行动要全部取消，否则会替别人的座位出手而被服务端拒绝
    if (!this.conn.isHost) return this.clearTimers()
    if (!this.full || this.module.engine.result(this.full)) return
    const active = this.module.engine.active(this.full)
    for (const player of this.data.players) {
      const automatic = player.kind === 'ai' || player.autopilot
      if (!automatic || !active.includes(player.seat)) { clearTimeout(this.aiTimers.get(player.seat)); this.aiTimers.delete(player.seat); continue }
      if (!this.aiTimers.has(player.seat)) this.summon(player, this.module.aiDelay?.(this.full) ?? AI_DELAY)
    }
    clearTimeout(this.deadlineTimer)
    const due = this.module.engine.deadline?.(this.full)
    if (due) {
      const snapshot = this.full
      this.deadlineTimer = setTimeout(() => {
        if (this.full === snapshot && this.conn.isHost) this.conn.send({ t: 'action', seat: due.seat, action: due.action, system: true })
      }, Math.max(0, due.at - this.conn.now()) + 150)
    }
  }
  /** 过 delay 毫秒替这个座位走一步。again：上次没想出来，这是重试 */
  private summon(player: PlayerInfo, delay: number, again = false) {
    const snapshot = this.full, { seat } = player
    const timer = setTimeout(async () => {
      // 等待期间局面已变：旧局面不用再算
      if (this.full !== snapshot) { this.aiTimers.delete(seat); return this.drive() }
      const found = await this.decide(snapshot, player, () => this.conn.now())
      // 想的时候已经收走、另排了一次：这一次作废
      if (this.aiTimers.get(seat) !== timer) return
      this.aiTimers.delete(seat)
      // 思考期间局面已变（真人回归、其他人先动）或房主换了人：按最新情况重新安排
      if (this.full !== snapshot || !this.conn.isHost) return this.drive()
      // 局面没变、人刚回来把托管收走了：这一步留给他自己走
      if (!this.data.players.some((p) => p.seat === seat && (p.kind === 'ai' || p.autopilot))) return
      if (found) { this.conn.send({ t: 'action', seat, action: found.action }); return }
      if (!again && !this.module.engine.deadline?.(snapshot)) this.onError(AI_STUCK)
      this.summon(player, AI_RETRY, true)
    }, delay)
    this.aiTimers.set(seat, timer)
  }
  /** 真人掉线超过 45 秒且轮到他行动：自动交给 AI 托管，回来后自动收回。切出去之后才断的（去回微信了）多等一会儿，和暂时离开一样。 */
  private watchOffline() {
    if (!this.conn.isHost || !this.full || this.conn.status.phase !== 'open' || this.conn.room.info?.status !== 'playing') return
    const active = this.module.engine.active(this.full)
    for (const p of this.data.players) {
      if (p.kind !== 'human' || p.connected || p.autopilot) { this.offlineSince.delete(p.seat); continue }
      const since = this.offlineSince.get(p.seat) ?? Date.now()
      this.offlineSince.set(p.seat, since)
      if (active.includes(p.seat) && Date.now() - since > (p.away ? 60_000 : 45_000)) this.conn.send({ t: 'seat', op: 'autopilot', seat: p.seat, on: true })
    }
  }
  private clearTimers() {
    for (const timer of this.aiTimers.values()) clearTimeout(timer)
    this.aiTimers.clear()
    clearTimeout(this.deadlineTimer)
    clearTimeout(this.replan)
    this.replan = undefined
  }
  private clearHost() {
    this.clearTimers()
    this.full = null
    this.refusedAt = null
    this.refusals = 0
    this.offlineSince.clear()
  }
  dispose() {
    this.clearHost()
    this.land()
    this.data.state = null
    clearInterval(this.offlineTimer)
    this.offs.forEach((off) => off())
  }
}

// ---------------- 复盘 ----------------

/** 用动作日志重算出每一步的局面。引擎是确定性的，结果与当时完全一致。 */
export function rebuild(module: GameModule, data: ReplayData): any[] {
  const { engine } = module
  let state = engine.init(seatInfo(data.players), data.seed, rulesOnly({ ...engine.defaultOptions, ...data.options }), data.startedAt)
  const states = [state]
  // 兼容现有 states[i]、at、迭代和存档接口。日志可能在续玩后被截断，固定复盘时的动作序列。
  const log = data.log.slice()
  let cachedIndex = 0, cached = state
  function read(i: number) {
    const base = i - i % INTERVAL
    if (cachedIndex < base || cachedIndex > i) { cachedIndex = base; cached = states[base] }
    cached = advance(module, log, cached, cachedIndex, i)
    cachedIndex = i
    return cached
  }
  for (const entry of log) {
    if (engine.validate(state, entry.seat, entry.action, entry)) break
    state = engine.reduce(state, entry.seat, entry.action, entry).state
    const index = states.length
    if (index % INTERVAL === 0 || index === log.length) states.push(state)
    else Object.defineProperty(states, index, { enumerable: true, get: () => read(index) })
  }
  return states
}
export class ReplaySession implements GameSession<any, any> {
  readonly mode = 'replay' as const
  private readonly data = shallowReactive({ index: 0, seat: null as Seat | null })
  private readonly module: GameModule
  readonly states: any[]
  readonly log: LogEntry[]
  readonly players: PlayerInfo[]
  readonly active: Seat[] = []
  readonly isMyTurn = false
  readonly result = null
  readonly busy = false
  constructor(module: GameModule, replay: ReplayData) {
    this.module = module
    this.states = rebuild(module, replay)
    this.log = replay.log
    this.players = replay.players
    this.data.index = this.states.length - 1
  }
  /** 选定视角后按那位玩家能看到的内容脱敏；null 为全明牌 */
  get state() {
    const state = this.states[this.data.index]
    return this.data.seat === null || !this.module.engine.view ? state : this.module.engine.view(state, this.data.seat)
  }
  get mySeat() { return this.data.seat }
  get seat() { return this.data.seat }
  set seat(value: Seat | null) { this.data.seat = value }
  /** 走到当前局面的那一步动作；第 0 步是开局 */
  get entry(): LogEntry | null { return this.log[this.data.index - 1] ?? null }
  get index() { return this.data.index }
  set index(value: number) { this.data.index = Math.max(0, Math.min(this.states.length - 1, value)) }
  dispatch() {}
  onEvents() { return () => {} }
}
