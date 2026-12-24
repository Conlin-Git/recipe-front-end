/**
 * 联机仿真：两个真人客户端、AI 座位和一名观战者，经过一个按服务端规则定序的假房间打完整局。
 * 每条消息都过一遍 JSON，等于真的走了网络；中途房主掉线、由另一个人接管，再重新连回来，验证还能打完。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GAMES } from '../../src/games/catalog'
import type { RoomConnection } from '../../src/games/core/connection'
import { loadGame, type GameModule } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import { LocalSession, OnlineSession } from '../../src/games/core/session'

/* eslint-disable @typescript-eslint/no-explicit-any */
const wire = <T>(value: T): T => (value === undefined ? value : JSON.parse(JSON.stringify(value)))
/** 房主单次提交的上限，与后端 MAX_COMMIT_BYTES 一致 */
const MAX_COMMIT = 1024 * 1024

class Room {
  host = 'u:1'
  status = 'playing'
  version = 0
  seq = 0
  state: any = null
  views: any = null
  result: any = null
  pending = new Map<number, any>()
  log: any[] = []
  largest = 0
  rejects: string[] = []
  readonly clients = new Map<string, Client>()
  private readonly rng: () => number
  constructor(readonly seats: any[], readonly seed: number, readonly options: object) { this.rng = rngFrom(seed * 97 + 5) }
  info() { return { code: 'TEST01', kind: 'x', title: '', status: this.status, host: this.host, options: this.options, round: 1, hasPassword: false, seats: this.seats, spectators: [{ id: 'g:9', name: '看客', avatar: null }] } }
  viewFor(id: string) { const seat = this.seats.find((s) => s.id === id)?.seat; return this.views ? this.views[seat ?? 'spec'] : { state: this.state, events: [] } }
  handOver() { this.clients.get(this.host)!.deliver({ t: 'host', status: this.status, seed: this.seed, version: this.version, state: this.state, pending: [...this.pending.values()] }) }
  receive(from: string, m: any) {
    this.largest = Math.max(this.largest, JSON.stringify(m).length)
    if (m.t === 'action') {
      const seat = this.seats[m.seat]
      if (seat.id !== from && !(from === this.host && (seat.kind === 'ai' || m.system))) throw new Error(`${from} 替别人的座位 ${m.seat} 行动`)
      if (this.status !== 'playing') return
      const request = { t: 'request', seq: ++this.seq, seat: m.seat, action: m.action, rand: Math.floor(this.rng() * 2 ** 32), now: Date.now(), cid: m.cid, from }
      this.pending.set(request.seq, request)
      this.clients.get(this.host)!.deliver(request)
    }
    if (m.t === 'reject') { const r = this.pending.get(m.seq); this.pending.delete(m.seq); this.rejects.push(`座位 ${r.seat}：${m.message}（${JSON.stringify(r.action)}）`); this.clients.get(r.from)?.deliver({ t: 'reject', cid: r.cid, message: m.message }) }
    if (m.t === 'commit') {
      expect(from).toBe(this.host)
      if (m.version !== this.version + 1) return this.handOver()
      const request = this.pending.get(m.seq)
      this.pending.delete(m.seq)
      this.version++
      this.state = m.state; this.views = m.views ?? null
      this.log.push(request ? { seat: request.seat, action: request.action } : null)
      if (m.result) { this.status = 'finished'; this.result = m.result; this.pending.clear() }
      for (const c of this.clients.values()) c.deliver({ t: 'state', version: this.version, view: this.views ? this.viewFor(c.id) : { state: this.state, events: m.events }, result: m.result, round: 1, ack: request?.from === c.id ? request.cid : null })
      if (m.result) for (const c of this.clients.values()) c.deliver({ t: 'room', room: this.info() })
    }
  }
}
class Client {
  readonly status = { fatal: false, error: '', phase: 'open' }
  readonly room: { info: any; you: string }
  private readonly handlers = new Map<string, Set<(m: any) => void>>()
  constructor(readonly id: string, private readonly server: Room) { this.room = { info: wire(server.info()), you: id }; server.clients.set(id, this) }
  get isHost() { return this.room.info.host === this.id }
  get mySeat() { return this.room.info.seats.find((s: any) => s.id === this.id)?.seat ?? null }
  now() { return Date.now() }
  on(t: string, fn: (m: any) => void) { if (!this.handlers.has(t)) this.handlers.set(t, new Set()); this.handlers.get(t)!.add(fn); return () => this.handlers.get(t)!.delete(fn) }
  // 消息不会同步回来，和真实网络一样至少晚一个微任务
  send(m: any) { const copy = wire(m); void Promise.resolve().then(() => this.server.receive(this.id, copy)); return true }
  deliver(m: any) { const copy = wire(m); void Promise.resolve().then(() => { if (copy.t === 'room') this.room.info = copy.room; for (const fn of [...(this.handlers.get(copy.t) ?? [])]) fn(copy) }) }
}

const boards = GAMES.filter((g) => g.online && (g.category === 'board' || g.category === 'strategy' || g.id === 'avalon'))

describe('联机整局', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000) })
  afterEach(() => { vi.useRealTimers() })
  it.each(boards.map((g) => [g.id, Math.min(g.players[1], Math.max(g.players[0], 4))] as const))('%s：%i 个座位，房主掉线换人再连回，打到结算且三端一致', async (id, n) => {
    const m = (await loadGame(id)) as GameModule, { engine } = m
    const people = Array.from({ length: n }, (_, seat) => ({ seat, id: seat === 0 ? 'u:1' : seat === 1 ? 'g:1' : `ai:${seat}`, name: `P${seat}`, avatar: null, kind: seat < 2 ? 'human' : 'ai', difficulty: 'easy', connected: true, autopilot: false }))
    const room = new Room(people, 11, engine.defaultOptions)
    const clients = ['u:1', 'g:1', 'g:9'].map((who) => new Client(who, room))
    const errors: string[] = []
    const join = (c: Client) => { const s = new OnlineSession(id, m, c as unknown as RoomConnection); s.onError = (e) => errors.push(`${c.id}：${e}`); return s }
    const sessions = clients.map(join)
    const rng = rngFrom(23)
    room.handOver()
    let swapped = false
    for (let i = 0; i < 6000 && !room.result; i++) {
      await vi.advanceTimersByTimeAsync(130)
      for (const s of sessions.slice(0, 2)) if (s.isMyTurn && !s.busy) s.dispatch(engine.ai(wire(s.state), s.mySeat!, 'easy', rng))
      if (!swapped && room.version > 12) {
        swapped = true
        sessions[0]!.dispose()
        room.host = 'g:1'
        clients[1]!.deliver({ t: 'room', room: room.info() })
        room.handOver()
        await vi.advanceTimersByTimeAsync(3000)
        clients[0] = new Client('u:1', room)
        sessions[0] = join(clients[0])
        clients[0].deliver({ t: 'welcome', view: room.viewFor('u:1'), result: room.result })
      }
    }
    expect(room.result, `${id} 没有打完，停在第 ${room.version} 步`).toBeTruthy()
    await vi.advanceTimersByTimeAsync(50)
    expect(room.rejects).toEqual([])
    expect(errors).toEqual([])
    for (const [i, s] of sessions.entries()) {
      expect(s.result).toEqual(room.result)
      expect(s.state, `${clients[i]!.id} 的画面和服务端不一致`).toEqual(wire(engine.view ? engine.view(room.state, s.mySeat) : room.state))
      s.dispose()
    }
    // 行动代号偶尔十来步就翻到刺客打完了，还没轮到换人
    expect(swapped || room.version <= 13).toBe(true)
    expect(room.largest).toBeLessThan(MAX_COMMIT / 4)
  }, 60_000)
})

it.each(['nimmt', 'camelup', 'lasvegas'] as const)('单机 %s：打完之后没有人还停在「思考中」', async (id) => {
  vi.useFakeTimers()
  const m = (await loadGame(id)) as GameModule, rng = rngFrom(3)
  const players = Array.from({ length: 4 }, (_, seat) => ({ seat, id: `local:${seat}`, name: `P${seat}`, avatar: null, kind: seat ? 'ai' as const : 'human' as const, difficulty: 'easy' as const, connected: true, autopilot: false }))
  const s = new LocalSession(id, m, players, m.engine.defaultOptions)
  for (let i = 0; i < 6000 && !s.result; i++) {
    await vi.advanceTimersByTimeAsync(700)
    if (s.isMyTurn && !s.result) s.dispatch(m.engine.ai(wire(s.state), 0, 'easy', rng))
  }
  expect(s.result).toBeTruthy()
  expect(s.thinking).toBeNull()
  s.dispose()
  vi.useRealTimers()
}, 30_000)

it('把房主转给别人后，原房主排好的 AI 行动全部取消，不会替别人的座位出手', async () => {
  vi.useFakeTimers()
  const m = (await loadGame('splendor')) as GameModule
  const people = Array.from({ length: 4 }, (_, seat) => ({ seat, id: ['u:1', 'g:1'][seat] ?? `ai:${seat}`, name: `P${seat}`, avatar: null, kind: seat < 2 ? 'human' : 'ai', difficulty: 'easy', connected: true, autopilot: false }))
  const room = new Room(people, 5, m.engine.defaultOptions), rng = rngFrom(8)
  const clients = ['u:1', 'g:1'].map((who) => new Client(who, room))
  const sessions = clients.map((c) => new OnlineSession('splendor', m, c as unknown as RoomConnection))
  const actions: string[] = []
  const receive = room.receive.bind(room)
  room.receive = (from, message) => { if (message.t === 'action') { actions.push(`${from}→${message.seat}`); if (room.seats[message.seat].kind === 'ai' && from !== room.host) return } receive(from, message) }
  room.handOver()
  // 打到轮到 AI、原房主的计时器已经排好的那一刻再换人
  for (let i = 0; i < 200 && !m.engine.active(room.state ?? m.engine.init(people as never, 5, m.engine.defaultOptions, 0)).some((s) => s >= 2); i++) {
    await vi.advanceTimersByTimeAsync(20)
    for (const s of sessions) if (s.isMyTurn && !s.busy) s.dispatch(m.engine.ai(wire(s.state), s.mySeat!, 'easy', rng))
  }
  await vi.advanceTimersByTimeAsync(100)
  room.host = 'g:1'
  for (const c of clients) c.deliver({ t: 'room', room: room.info() })
  room.handOver()
  actions.length = 0
  await vi.advanceTimersByTimeAsync(5000)
  expect(actions.filter((a) => /→[23]$/.test(a)).length).toBeGreaterThan(0) // 新房主接着走
  expect(actions.filter((a) => /^u:1→[23]$/.test(a))).toEqual([])
  sessions.forEach((s) => s.dispose())
  vi.useRealTimers()
}, 30_000)
