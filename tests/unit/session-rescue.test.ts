// @vitest-environment jsdom
/** 会话的兜底：AI 出错不锁死整桌、收回托管后不再替人走、悔棋和暂离以后限时照剩下的数、房主看不到和自己无关的报错。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tableNow } from '../../src/games/core/clock'
import { findSolo, replaySolo, saveSolo, type Save } from '../../src/games/core/saves'
import { LocalSession, OnlineSession } from '../../src/games/core/session'

/* eslint-disable @typescript-eslint/no-explicit-any */
const brain = vi.hoisted(() => ({ calls: [] as Array<{ seat: number; difficulty: string }>, answer: (() => ({ type: 'go' })) as (n: number, difficulty: string) => unknown }))
vi.mock('../../src/games/core/ai', () => ({
  computeAi: async (_kind: string, _view: unknown, seat: number, difficulty: string) => { brain.calls.push({ seat, difficulty }); return brain.answer(brain.calls.length, difficulty) },
}))

const LIMIT = 20_000
/** 最小的一款游戏：两个人轮流走一步；开了 limit 就每步限时，到点自动走 */
const engine = {
  defaultOptions: { limit: false },
  init: (_p: unknown, _s: number, o: any, now: number) => ({ turn: 0, n: 0, auto: 0, limit: !!o.limit, due: now + LIMIT }),
  active: (s: any) => (s.n >= 40 ? [] : [s.turn]),
  validate: (s: any, seat: number, a: any, ctx: any) => (seat !== s.turn ? '还没轮到你' : a?.type === 'time' ? (ctx.now >= s.due - 50 ? null : '时间还没到') : a?.type === 'go' ? null : a?.type === 'crash' ? null : '没有这个动作'),
  reduce: (s: any, _seat: number, a: any, ctx: any) => {
    if (a.type === 'crash') throw new Error('走不下去')
    return { state: { ...s, turn: 1 - s.turn, n: s.n + 1, auto: s.auto + Number(a.type === 'time'), due: ctx.now + LIMIT }, events: [] }
  },
  result: (s: any) => (s.n >= 40 ? { winners: [0] } : null),
  ai: () => ({ type: 'go' }),
  deadline: (s: any) => (s.limit ? { at: s.due, seat: s.turn, action: { type: 'time' } } : null),
}
const module = { engine } as any
const person = (seat: number, kind = 'human', over: object = {}) => ({ seat, id: `g:${seat}`, kind, name: `P${seat}`, avatar: null, connected: true, autopilot: false, difficulty: 'normal', ...over }) as any
const solo = (options: object = {}) => new LocalSession('demo', module, [person(0), person(1, 'ai')], options)

beforeEach(() => { vi.useFakeTimers(); brain.calls.length = 0; brain.answer = () => ({ type: 'go' }); vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

describe('单机：AI 出错', () => {
  it('抛一次错：换轻松档马上再想，牌局照常往下走', async () => {
    brain.answer = (n) => { if (n === 1) throw new Error('算到一半'); return { type: 'go' } }
    const s = solo()
    s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(700)
    expect(s.state).toMatchObject({ turn: 0, n: 2 })
    expect(brain.calls.map((c) => c.difficulty)).toEqual(['normal', 'easy'])
    s.dispose()
  })
  it('三次都给不出合法动作：说一声，隔 8 秒再试，好了就接上', async () => {
    brain.answer = (n) => (n <= 3 ? { type: '乱来' } : { type: 'go' })
    const s = solo(), said: string[] = []
    s.onError = (m) => said.push(m)
    s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(700)
    expect(s.state.n).toBe(1)
    expect(said).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(8100)
    expect(s.state).toMatchObject({ turn: 0, n: 2 })
    expect(said).toHaveLength(1)
    s.dispose()
  })
})

describe('单机：限时环节', () => {
  it('过了截止时间再悔棋：按走那一步时还剩的时间接着数，不会马上被代走', async () => {
    const s = solo({ limit: true })
    await vi.advanceTimersByTimeAsync(5000) // 还剩 15 秒
    s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(700) // AI 走完，轮到我
    await vi.advanceTimersByTimeAsync(18_000)
    s.undo()
    expect(s.state).toMatchObject({ n: 0, turn: 0 })
    await vi.advanceTimersByTimeAsync(14_000)
    expect(s.state.n).toBe(0)
    expect(Math.round((s.state.due - tableNow(s, null)) / 1000)).toBe(1)
    await vi.advanceTimersByTimeAsync(1100)
    expect(s.state).toMatchObject({ n: 1, auto: 1 })
    s.dispose()
  })
  it('暂时离开再回来：界面的倒计时和到点代走是同一个数', async () => {
    const s = solo({ limit: true })
    await vi.advanceTimersByTimeAsync(4000)
    s.pause()
    await vi.advanceTimersByTimeAsync(300_000)
    s.resume()
    expect(Math.round((s.state.due - tableNow(s, null)) / 1000)).toBe(16)
    await vi.advanceTimersByTimeAsync(15_500)
    expect(s.state.n).toBe(0)
    await vi.advanceTimersByTimeAsync(600)
    expect(s.state.auto).toBe(1)
    s.dispose()
  })
  it('悔棋以后刷新：欠着的时间跟着进度一起存', async () => {
    const s = solo({ limit: true })
    await vi.advanceTimersByTimeAsync(5000)
    s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(700)
    s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(30_000) // 又走了几步
    while (s.state.n > 2) s.undo()
    const save = { kind: 'gomoku', who: '', at: Date.now(), setup: {} as any, replay: structuredClone(s.replay), fate: [], lag: s.lag } satisfies Save
    const left = s.state.due - tableNow(s, null)
    s.dispose()
    await vi.advanceTimersByTimeAsync(60_000)
    const again = new LocalSession('demo', module, save.replay.players, save.replay.options, replaySolo(module, save)!)
    expect(again.state.due - tableNow(again, null)).toBe(left)
    again.dispose()
  })
})

describe('单机：桌上的钟', () => {
  it('暂时离开过、又刷新过，再悔棋：照走那一步时剩的时间数，不会马上被代走', async () => {
    const s = solo({ limit: true })
    await vi.advanceTimersByTimeAsync(5000); s.pause()
    await vi.advanceTimersByTimeAsync(300_000); s.resume()
    s.dispatch({ type: 'go' }) // 还剩 15 秒时走的
    await vi.advanceTimersByTimeAsync(700)
    const save = { kind: 'gomoku', who: '', at: Date.now(), setup: {} as any, replay: structuredClone(s.replay), fate: [], lag: s.lag } satisfies Save
    s.dispose()
    await vi.advanceTimersByTimeAsync(90_000)
    const again = new LocalSession('demo', module, save.replay.players, save.replay.options, replaySolo(module, save)!)
    again.undo()
    expect(Math.round((again.state.due - tableNow(again, null)) / 1000)).toBe(15)
    await vi.advanceTimersByTimeAsync(14_000)
    expect(again.state.n).toBe(0)
    await vi.advanceTimersByTimeAsync(1200)
    expect(again.state.auto).toBe(1)
    again.dispose()
  })
  it('接着打的局：到点系统替我走的那步不算我走的，悔棋直接回到自己走的上一步', async () => {
    const s = solo({ limit: true })
    await vi.advanceTimersByTimeAsync(5000); s.dispatch({ type: 'go' })
    await vi.advanceTimersByTimeAsync(700 + 20_100) // AI 走完，我一直没动，被代走
    await vi.advanceTimersByTimeAsync(700)
    expect(s.state).toMatchObject({ turn: 0, n: 4, auto: 1 })
    const save = { kind: 'gomoku', who: '', at: Date.now(), setup: {} as any, replay: structuredClone(s.replay), fate: [], lag: s.lag } satisfies Save
    s.dispose()
    const again = new LocalSession('demo', module, save.replay.players, save.replay.options, replaySolo(module, save)!)
    again.undo()
    expect(again.state).toMatchObject({ n: 0, turn: 0 })
    expect(again.canUndo).toBe(false)
    again.dispose()
  })
  it('真的德州：限时局悔棋以后，倒计时走完就会代为弃牌，不会停在 0', async () => {
    const { engine: holdem } = await import('../../src/games/holdem/engine')
    brain.answer = () => null
    const s = new LocalSession('holdem', { engine: holdem } as any, [person(0), person(1, 'ai')], { ...holdem.defaultOptions, clock: 20 })
    while (!s.isMyTurn) { const a = (s as any).full; (s as any).apply(1, holdem.validate(a, 1, { type: 'check' }, { rand: 1, now: Date.now() }) ? { type: 'call' } : { type: 'check' }) }
    await vi.advanceTimersByTimeAsync(3000)
    s.dispatch({ type: s.state.players[0].bet < s.state.high ? 'call' : 'check' })
    await vi.advanceTimersByTimeAsync(60_000)
    const steps = s.replay.log.length
    s.undo()
    const from = s.replay.log.length
    expect(steps).toBeGreaterThan(from)
    const left = s.state.dueAt - tableNow(s, null)
    expect(left).toBeGreaterThan(10_000)
    await vi.advanceTimersByTimeAsync(left - 100)
    expect(s.replay.log).toHaveLength(from)
    await vi.advanceTimersByTimeAsync(200)
    expect(s.replay.log[from]).toMatchObject({ seat: 0, action: { type: 'timeout' } })
    s.dispose()
  })
  it('存档带着局面的指纹：规则改过、重放出来不是原来那个局面，就不接', () => {
    const s = solo(); s.dispatch({ type: 'go' })
    const save: Save = { kind: 'gomoku', who: '', at: Date.now(), setup: {} as any, replay: structuredClone(s.replay), fate: [] }
    s.dispose()
    expect(replaySolo(module, save)).not.toBeNull() // 更新前存的没有指纹，能重放就接
    expect(replaySolo(module, { ...save, mark: 1 })).toBeNull()
    expect(replaySolo(module, { ...save, kind: 'camelup', replay: { ...save.replay, options: { crazy: true } } })).toBeNull()
    expect(replaySolo(module, { ...save, kind: 'camelup' })).not.toBeNull()
    localStorage.clear()
    const t = solo(); t.dispatch({ type: 'go' })
    saveSolo('gomoku', 'me', module, { seats: 2, difficulty: 'easy', hotseat: false, options: {} }, t)
    const kept = findSolo('gomoku', 'me')!
    expect(kept.mark).toEqual(expect.any(Number))
    expect(replaySolo(module, kept)).not.toBeNull()
    t.dispose()
  })
})

/** 假的房间连接：只记下发了什么 */
function room(players: any[], host = 'g:0') {
  const handlers = new Map<string, Set<(m: any) => void>>(), sent: any[] = []
  const conn = {
    room: { info: { status: 'playing', round: 1, options: {}, host, seats: players } as any, you: 'g:0' }, status: { fatal: false, phase: 'open' },
    get isHost() { return this.room.info.host === 'g:0' }, get mySeat() { return 0 }, now: () => Date.now(),
    on(t: string, f: (m: any) => void) { if (!handlers.has(t)) handlers.set(t, new Set()); handlers.get(t)!.add(f); return () => handlers.get(t)!.delete(f) },
    send(m: any) { sent.push(m); return true }, reconnect() {},
  }
  const push = (t: string, m: object = {}) => handlers.get(t)?.forEach((f) => f({ t, ...m }))
  const s = new OnlineSession('demo', module, conn as any), said: string[] = []
  s.onError = (m) => said.push(m)
  const actions = () => sent.filter((m) => m.t === 'action')
  return { s, conn, sent, push, said, actions, seats: (list: any[]) => { conn.room.info = { ...conn.room.info, seats: list }; push('room') } }
}
const host = (r: ReturnType<typeof room>, state: object = {}) => r.push('host', { version: 1, state: { turn: 1, n: 1, auto: 0, limit: false, due: 0, ...state }, seed: 1, status: 'playing', pending: [] })

describe('联机：房主替别人走', () => {
  it('AI 抛错不锁死：换一档再想，照样出手', async () => {
    brain.answer = (n) => { if (n === 1) throw new Error('constructor'); return { type: 'go' } }
    const r = room([person(0), person(1, 'ai')])
    host(r)
    await vi.advanceTimersByTimeAsync(700)
    expect(r.actions()).toEqual([{ t: 'action', seat: 1, action: { type: 'go' } }])
    r.s.dispose()
  })
  it('一直想不出来：只提示一次，每 8 秒再试', async () => {
    brain.answer = () => { throw new Error('坏了') }
    const r = room([person(0), person(1, 'ai')])
    host(r)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(r.said).toHaveLength(1)
    expect(brain.calls).toHaveLength(9)
    brain.answer = () => ({ type: 'go' })
    await vi.advanceTimersByTimeAsync(8000)
    expect(r.actions()).toHaveLength(1)
    r.s.dispose()
  })
  it('想的时候人回来收走了托管：这一步留给他自己', async () => {
    let done = (_: unknown) => {}
    brain.answer = () => new Promise((resolve) => { done = resolve })
    const r = room([person(0), person(1, 'human', { autopilot: true })])
    host(r)
    await vi.advanceTimersByTimeAsync(700)
    expect(brain.calls).toHaveLength(1)
    r.seats([person(0), person(1)])
    done({ type: 'go' })
    await vi.advanceTimersByTimeAsync(100)
    expect(r.actions()).toHaveLength(0)
    r.s.dispose()
  })
  it('替别人发的被退回：不弹给房主，过一秒按最新局面再来', async () => {
    const r = room([person(0), person(1, 'ai')])
    host(r)
    await vi.advanceTimersByTimeAsync(700)
    r.push('reject', { cid: null, message: '时间还没到' })
    expect(r.said).toEqual([])
    await vi.advanceTimersByTimeAsync(1700)
    expect(r.actions()).toHaveLength(2)
    r.push('error', { code: 'not_host', message: '只有房主可以这样做' })
    r.push('error', { code: 'not_your_seat', message: '这不是你的座位' })
    expect(r.said).toEqual([])
    r.s.dispose()
  })
  it('一直被退回：头几次隔一秒再来，之后放慢，只告诉房主一次', async () => {
    const r = room([person(0), person(1, 'ai')])
    host(r)
    for (let i = 0, seen = 0; i < 600; i++) { await vi.advanceTimersByTimeAsync(100); if (r.actions().length > seen) { seen = r.actions().length; r.push('reject', { cid: null, message: '走不了' }) } }
    expect(r.actions().length).toBeLessThan(12)
    expect(r.said).toHaveLength(1)
    r.s.dispose()
  })
  it('几个 AI 的动作一起被退回：只算一次，不误报「没想出来」', async () => {
    const r = room([person(0), person(1, 'ai')])
    host(r)
    await vi.advanceTimersByTimeAsync(700)
    for (let i = 0; i < 5; i++) r.push('reject', { cid: null, message: '现在不是表决的时候' })
    await vi.advanceTimersByTimeAsync(1700)
    expect(r.said).toEqual([])
    expect(r.actions()).toHaveLength(2)
    r.s.dispose()
  })
  it('AI 给的动作校验放行、却走到一半出错：换一档再想，不会一直撞同一堵墙', async () => {
    brain.answer = (n) => (n === 1 ? { type: 'crash' } : { type: 'go' })
    const r = room([person(0), person(1, 'ai')])
    host(r)
    await vi.advanceTimersByTimeAsync(700)
    expect(r.actions()).toEqual([{ t: 'action', seat: 1, action: { type: 'go' } }])
    r.s.dispose()
  })
  it('自己走的一步被退回、座位不对：照样告诉本人', () => {
    const r = room([person(0), person(1)])
    host(r, { turn: 0, n: 0 })
    r.push('welcome', { view: { state: { turn: 0, n: 0 } }, result: null, features: ['dedupe'] })
    r.s.dispatch({ type: 'go' })
    r.push('error', { code: 'not_your_seat', message: '这不是你的座位' })
    expect(r.said).toEqual(['这不是你的座位'])
    expect(r.s.busy).toBe(false)
    r.s.dispose()
  })
  it('校验放行却走不下去的动作：退回去，局面不动', () => {
    const r = room([person(0), person(1)])
    host(r)
    r.push('request', { seq: 7, seat: 1, action: { type: 'crash' }, rand: 1, now: Date.now(), from: 'g:1' })
    expect(r.sent.at(-1)).toMatchObject({ t: 'reject', seq: 7 })
    r.push('request', { seq: 8, seat: 1, action: { type: 'go' }, rand: 1, now: Date.now(), from: 'g:1' })
    expect(r.sent.at(-1)).toMatchObject({ t: 'commit', seq: 8, state: { n: 2 } })
    r.s.dispose()
  })
})
