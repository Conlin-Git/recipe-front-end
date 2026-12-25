// @vitest-environment jsdom
/** 联机整条链路：房主的浏览器跑引擎、替走了的人出手、到点推进。服务端用一间假房间顶替。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/games/core/ai', async () => {
  const engines = Object.fromEntries(await Promise.all((['draw', 'soup', 'codenames', 'undercover'] as const).map(async (id) => [id, (await import(`../../src/games/${id}/engine.ts`)).engine])))
  return { computeAi: async (kind: string, view: any, seat: number, difficulty: string) => engines[kind].ai(JSON.parse(JSON.stringify(view)), seat, difficulty, () => 0.4) }
})
import { LocalSession, OnlineSession } from '../../src/games/core/session'
import codenames from '../../src/games/codenames'
import { clueGiver } from '../../src/games/codenames/engine'
import draw from '../../src/games/draw'
import { drawerOf } from '../../src/games/draw/engine'
import soup from '../../src/games/soup'
import undercover from '../../src/games/undercover'
import { speaker } from '../../src/games/undercover/engine'

/* eslint-disable @typescript-eslint/no-explicit-any */
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_700_000_000_000) })
afterEach(() => { vi.useRealTimers() })
const person = (seat: number, over: object = {}) => ({ seat, id: `g:${seat}`, kind: 'human', name: `P${seat}`, avatar: null, connected: true, autopilot: false, difficulty: 'normal', away: null, ...over }) as any

/** 0 号是房主。发出去的动作过 30 毫秒到服务端，再派回给房主 */
function open(kind: string, module: any, players: any[], options: object = {}) {
  const handlers = new Map<string, Set<(m: any) => void>>(), info = { seats: players, status: 'playing', round: 1, options, host: 'g:0', spectators: [], you: 'g:0' }
  const emit = (t: string, m: any = {}) => handlers.get(t)?.forEach((fn) => fn(m))
  let seq = 0, rand = 12345
  const conn: any = {
    mySeat: 0, isHost: true, clockOffset: 0, status: { phase: 'open', fatal: false }, room: { info, you: 'g:0' }, now: () => Date.now(),
    on: (t: string, fn: any) => { (handlers.get(t) ?? handlers.set(t, new Set()).get(t)!).add(fn); return () => handlers.get(t)!.delete(fn) },
    send(m: any) {
      if (m.t === 'action') setTimeout(() => emit('request', { seq: ++seq, seat: m.seat, action: m.action, rand: (rand = (rand * 48271) % 2147483647), now: Date.now(), cid: m.cid ?? null }), 30)
      if (m.t === 'commit') setTimeout(() => emit('state', { version: m.version, view: m.views?.['0'] ?? { state: m.state, events: m.events }, result: m.result, round: 1, ack: session.busy ? (session as any).flight?.cid : undefined }), 1)
      if (m.t === 'seat') { info.seats = info.seats.map((p) => (p.seat === m.seat ? { ...p, autopilot: m.on } : p)); setTimeout(() => emit('room'), 1) }
      return true
    },
  }
  const session = new OnlineSession(kind, module, conn)
  const full = () => (session as any).full
  emit('host', { version: 0, state: null, seed: 7, status: 'playing', pending: [] })
  const set = (seat: number, over: object) => { info.seats = info.seats.map((p) => (p.seat === seat ? { ...p, ...over } : p)); emit('room') }
  /** 别人走一步 */
  const from = async (seat: number, action: any) => { conn.send({ t: 'action', seat, action }); await vi.advanceTimersByTimeAsync(40) }
  return { session, full, set, from }
}
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('你画我猜', () => {
  it('画手走了：一秒内跳过这一幅，不用等满整轮；猜题的人走了不影响画手', async () => {
    const { session, full, set } = open('draw', draw, [person(0), person(1), person(2)], { rounds: 1, seconds: 80 })
    await pass(10)
    session.dispatch({ type: 'choose', index: 0 }); await pass(100)
    expect(full().phase).toBe('draw')
    set(2, { autopilot: true }); await pass(1500)
    expect(full()).toMatchObject({ phase: 'draw', away: [2] })
    set(0, { autopilot: true }); await pass(1000)
    expect(full().phase).toBe('reveal')
    session.dispose()
  })
  it('画手断线没回来：不到一分钟由托管接手，跳过这一幅', async () => {
    const { session, full, set, from } = open('draw', draw, [person(0), person(1), person(2)], { rounds: 1, seconds: 120 })
    await pass(10)
    session.dispatch({ type: 'choose', index: 0 }); await pass(100)
    session.dispatch({ type: 'giveup' }); await pass(6500) // 公布完答案，轮到 1 号画
    expect([full().phase, drawerOf(full())]).toEqual(['choose', 1])
    await from(1, { type: 'choose', index: 1 })
    set(1, { connected: false }); await pass(40_000)
    expect(full().phase).toBe('draw')
    await pass(18_000)
    expect(full().phase).not.toBe('draw')
    expect(full().history).toHaveLength(2)
    session.dispose()
  })
})

describe('海龟汤', () => {
  const puzzle = { id: 'a', title: '汤', surface: '有人死了', level: '简单' }
  it('两人局走了一个：我点一下就能看汤底，也没有人被替着点头；我自己从头到尾没被说成轮到我', async () => {
    const { session, full, set } = open('soup', soup, [person(0), person(1)])
    await pass(10)
    session.dispatch({ type: 'pick', puzzle }); await pass(60)
    set(1, { autopilot: true, connected: false }); await pass(2000)
    expect(full().giveup).toEqual([])
    session.dispatch({ type: 'giveup' }); await pass(60)
    session.dispatch({ type: 'gone', seats: [1] }); await pass(60)
    expect(session.isMyTurn).toBe(false)
    for (let i = 0; i < 6; i++) { set(1, {}); await pass(300) }
    expect(full().giveup).toEqual([0])
    session.dispatch({ type: 'reveal', answer: '汤底' }); await pass(60)
    expect(session.result).toMatchObject({ winners: [] })
    session.dispose()
  })
})

describe('行动代号', () => {
  it('线索是 constructor：AI 队员照样翻牌，不会整桌卡住', async () => {
    const { session, full } = open('codenames', codenames, [person(0), person(1), person(2, { kind: 'ai' }), person(3, { kind: 'ai' })])
    await pass(10)
    for (let i = 0; i < 3 && !session.result; i++) {
      const giver = clueGiver(full())!, turn = full().turn, before = full().history.length
      if (giver === 0) session.dispatch({ type: 'clue', word: 'constructor', count: 1 }); else (session as any).conn.send({ t: 'action', seat: giver, action: { type: 'clue', word: 'toString', count: 1 } })
      await pass(6000)
      expect(full().history.length).toBe(before + 1)
      expect(full().history.at(-1).picks.length).toBeGreaterThan(0)
      if (!session.result) expect(full().turn).toBe(1 - turn)
    }
    session.dispose()
  })
  it('联机限时：没人出线索、没人猜，牌局自己往下走', async () => {
    const { session, full } = open('codenames', codenames, [person(0), person(1), person(2), person(3)], { seconds: 90 })
    await pass(10)
    const first = full().turn
    await pass(89_000); expect(full().phase).toBe('clue')
    await pass(2000); expect(full()).toMatchObject({ phase: 'guess', turn: first, left: 2 })
    await pass(91_000); expect(full()).toMatchObject({ phase: 'clue', turn: 1 - first })
    session.dispose()
  })
  it('单机限时：暂时离开的那段不算', async () => {
    const s = new LocalSession('codenames', codenames as any, [person(0), person(1), person(2), person(3)], { aiSpymaster: false, seconds: 90 })
    await pass(60_000); s.pause(); await pass(500_000); s.resume()
    await pass(28_000); expect(s.state.phase).toBe('clue')
    await pass(3000); expect(s.state.phase).toBe('guess')
    s.dispose()
  })
})

describe('谁是卧底', () => {
  it('被投出的白板已经走了：托管直接放弃，不用等满 25 秒', async () => {
    const { session, full, set, from } = open('undercover', undercover, Array.from({ length: 5 }, (_, i) => person(i)), { blank: true, blankGuess: true, seconds: 60 })
    await pass(10)
    session.dispatch({ type: 'words', civilian: '饺子', undercover: '包子' }); await pass(60)
    const blank = full().roles.indexOf('blank')
    while (full().phase === 'describe') await from(speaker(full())!, { type: 'say', text: '好吃' })
    for (let i = 0; i < 5; i++) await from(i, { type: 'vote', target: i === blank ? -1 : blank })
    expect(full()).toMatchObject({ phase: 'guess', out: { seat: blank } })
    set(blank, { autopilot: true }); await pass(1000)
    expect(full()).toMatchObject({ phase: 'reveal', guess: { seat: blank, text: '', hit: false } })
    session.dispose()
  })
})
