/**
 * 联机时的一局：推进自己的方块，收发快照和攻击，盯着对手有没有掉线。
 * 对战不能暂停：进度只跟真实时间走。切后台、断网、刷新页面之后，一次把落下的时间追上，期间方块照常下落。
 */
import type { RoomConnection } from '../core/connection'
import { encodeBoard } from './board'
import { DuelLog } from './duelProof'
import { OFFLINE_LIMIT, reportOf, survived, type Action, type Report, type State } from './engine'
import { CHANNEL, holeOf, Inbox, packAttack, packFrame, readMessage, Silence, type Frame } from './net'
import { PREVIEW, STEP, Tetris, type Saved, type SimEvent } from './sim'

const STORE = 'afu_tetris_duel'
const FRAME_MS = 100, KEEP_MS = 1000
/** 两次推进隔了这么久，说明页面被切走或冻住过 */
const AWAY_MS = 1500
interface Snapshot { trace: string | null; cursor: number; seed: number; seat: number; game: Saved; inbox: ReturnType<Inbox['save']>; foe: Report | null }

export interface DuelOptions { preview?: number; holdWait?: number; conn: RoomConnection; seat: number; /** 对手的成员编号；房间里只有我一个人时为 null */ foe: string | null; seed: number; startAt: number }

export class Duel {
  readonly game: Tetris
  /** 对手最近一次发来的画面 */
  foe: Frame | null = null
  /** 刷新之前看到的对手成绩：刷新后对手刚好掉线时用 */
  private before: Report | null = null
  /** 对手多久没动静了，毫秒 */
  silent = 0
  onAway: (ms: number) => void = () => {}
  onHit: (lines: number) => void = () => {}

  private readonly o: DuelOptions
  private readonly log: DuelLog
  private recovered?: Snapshot
  private inbox = new Inbox()
  private readonly silence = new Silence(performance.now())
  private readonly off: () => void
  /** 单调时钟与服务端时间的差：开局后不受校时抖动影响，只有差得太多（睡眠唤醒）才重新对 */
  private base: number
  private ticked: number
  private sentAt = 0
  private sentVersion = -1
  private savedAt = 0

  constructor(options: DuelOptions) {
    this.o = options
    const saved = this.restore()
    this.game = saved ?? new Tetris(options.seed, options.foe !== null, options)
    this.log = new DuelLog(this.game, this.recovered?.trace)
    if (this.recovered) this.log.resume(this.recovered.cursor)
    this.base = options.conn.now() - performance.now()
    this.ticked = this.game.time
    this.off = options.conn.onRelay(CHANNEL, (data, from) => { if (from === options.foe) this.receive(data) })
  }
  /** 开局以来的毫秒数，倒计时期间为负 */
  elapsed(): number {
    const wall = this.o.conn.now(), drift = wall - performance.now() - this.base
    if (Math.abs(drift) > 1000) this.base += drift
    return performance.now() + this.base - this.o.startAt
  }
  /** 推进到现在。返回需要演出的事件；刚追上一大段时间时不逐个演 */
  tick(): SimEvent[] {
    const now = this.elapsed(), mono = performance.now(), gap = now - this.ticked
    if (now < 0) this.silence.heard(mono)
    this.silent = this.o.foe ? this.silence.check(mono, this.o.conn.status.phase === 'open') : 0
    if (gap > AWAY_MS && !this.game.dead) this.onAway(gap)
    this.ticked = Math.max(this.ticked, now)
    this.game.advance(now)
    const events = this.game.drain()
    for (const e of events) if (e.type === 'attack') this.o.conn.relay(CHANNEL, packAttack(this.o.seed, e.seq, e.lines))
    const { game } = this
    if (mono - this.sentAt >= (game.version === this.sentVersion ? KEEP_MS : FRAME_MS)) {
      this.sentAt = mono
      this.sentVersion = game.version
      this.o.conn.relay(CHANNEL, packFrame(this.o.seed, Math.round(this.o.conn.now()), game))
    }
    if (events.some((e) => e.type === 'lock') || mono - this.savedAt > 1000) { this.savedAt = mono; this.save() }
    return gap > AWAY_MS ? events.filter((e) => e.type === 'dead') : events
  }
  private receive(data: unknown) {
    const m = readMessage(data)
    if (!m || m.g !== this.o.seed) return
    this.silence.heard(performance.now())
    if (m.k === 'a') return this.hit(this.inbox.attack(m.seq, m.lines), m.seq)
    if (!this.foe || m.frame.at > this.foe.at) this.foe = m.frame
    this.hit(this.inbox.sync(m.frame.seq, m.frame.sent), m.frame.seq, true)
  }
  private hit(lines: number, seq: number, sync = false) {
    if (!lines || this.game.dead) return
    // 页面停住或刷新过，积压的攻击会比第一次推进先到，这时进度还停在离开那一刻。按真实到达的时刻记，
    // 不然裁判复算会以为收到得比对方发出还早。对齐到整步，这一次推进就执行掉，不会漏进存档
    const t = Math.max(this.game.time, Math.floor(this.elapsed() / STEP) * STEP)
    this.game.input({ t, junk: lines, seq, sync, hole: holeOf(this.o.seed, this.o.seat, seq) })
    this.onHit(lines)
  }
  /** 对手来不及自己上报时，用最后看到的画面顶上 */
  foeReport(): Report | null {
    const f = this.foe
    if (!f) return this.before
    return { ms: f.ms, board: encodeBoard(f.board), parts: [f.score, 0, 0, 0], lines: f.lines, sent: f.sent, combo: Math.max(0, f.combo), quads: 0, spins: 0, pieces: 0 }
  }

  /** 现在该向房间上报什么：我顶死了、对手先出局而我还活着、对手失联太久。没有就返回 null */
  verdict(s: State): Action | null {
    const { seat, foe: rival } = this.o, other = s.fate[1 - seat]
    if (s.over || s.fate[seat] !== 'play') return null
    if (!this.game.dead && other !== 'dead' && other !== 'quit' && this.silent < OFFLINE_LIMIT) return null
    const me = reportOf(this.game), foe = rival === null || s.verified ? null : this.foeReport()
    const trace = this.log.save()
    if (this.game.dead) return { type: 'dead', me, foe, trace }
    if (rival === null) return null
    if (other === 'quit' || (other === 'dead' && survived(this.game.time, s.reports[1 - seat]!.ms) && this.caught(s))) return { type: 'alive', me, foe, trace }
    return other === 'play' && this.silent >= OFFLINE_LIMIT ? { type: 'claim', me, foe, trace } : null
  }

  /**
   * 断线时漏收的攻击补齐了没有。对手顶死时交的记录随局面发了过来，里面有他发出的每一批，
   * 不用等他的画面：他报完就关页面也补得上。补的这一下要等下次推进执行掉才能报
   */
  private caught(s: State): boolean {
    const sent = s.audit?.[1 - this.o.seat]?.out ?? []
    const lines = this.inbox.sync(sent.length, sent.reduce((sum, b) => sum + b.lines, 0))
    this.hit(lines, sent.length, true)
    return !lines
  }

  // ---------------- 刷新页面后接着打 ----------------
  private save() {
    const data: Snapshot = { trace: this.log.save(), cursor: this.log.cursor(), seed: this.o.seed, seat: this.o.seat, game: this.game.save(), inbox: this.inbox.save(), foe: this.foeReport() }
    try { localStorage.setItem(STORE, JSON.stringify(data)) } catch { /* 存不下时刷新会从头追，不影响当前这局 */ }
  }
  private restore(): Tetris | null {
    try {
      const data = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Snapshot | null
      if (!data || data.seed !== this.o.seed || data.seat !== this.o.seat) return null
      const game = Tetris.load(data.game)
      if (game && (game.preview !== (this.o.preview ?? PREVIEW) || game.holdWait !== (this.o.holdWait ?? 0))) return null
      if (game) { this.recovered = data; this.inbox = Inbox.load(data.inbox); this.before = data.foe }
      return game
    } catch { return null }
  }
  forget() { try { localStorage.removeItem(STORE) } catch { /* 下一局种子不同，留着也不会误用 */ } }
  dispose() { this.off() }
}
