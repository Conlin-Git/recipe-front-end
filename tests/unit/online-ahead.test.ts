// @vitest-environment jsdom
/**
 * 联机时的三种自救与抢跑：切回前台的探测、没有回音时用同一编号重发、五子棋和象棋先在本机走给自己看。
 * 用假的 WebSocket，不连服务器。
 */
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { GAMES } from '../../src/games/catalog'
import { RoomConnection } from '../../src/games/core/connection'
import { isCustom, loadGame, type GameModule } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import { OnlineSession } from '../../src/games/core/session'
import { start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
class Socket {
  static all: Socket[] = []
  static readonly OPEN = 1
  readyState = 1; sent: any[] = []
  onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: (e: { code: number }) => void
  constructor() { Socket.all.push(this) }
  send(text: string) { this.sent.push(JSON.parse(text)) }
  close() { this.readyState = 2 } // 对面已经没了，关闭握手迟迟不结束
  push(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
  of(t: string) { return this.sent.filter((m) => m.t === t) }
}
const seat = (n: number) => ({ seat: n, id: `g:${n}`, kind: 'human', name: `玩家${n}`, avatar: null, connected: true, autopilot: false, difficulty: 'normal' })
const info = (over: object = {}) => ({ code: 'ABCDEF', kind: 'gomoku', title: '', status: 'playing', host: 'g:1', options: {}, round: 1, hasPassword: false, spectators: [], seats: [seat(0), seat(1)], ...over })
const last = () => Socket.all.at(-1)!
let hidden = false
function visible(on: boolean) { hidden = !on; document.dispatchEvent(new Event('visibilitychange')) }

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', Socket)
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
})
afterEach(() => { hidden = false; Socket.all.length = 0; vi.unstubAllGlobals(); vi.useRealTimers() })

function greet(socket: Socket, extra: object = {}) {
  socket.onopen?.()
  socket.push({ t: 'welcome', you: 'g:0', room: info(), version: 0, view: null, result: null, chat: [], now: Date.now(), ...extra })
}

describe('切回前台的探测', () => {
  function connect() { const conn = new RoomConnection('ABCDEF', () => 'token'); greet(last()); return conn }
  it('3 秒内没有任何消息：换一条新连接，旧的那条之后再说什么都不算数', async () => {
    const conn = connect(), old = last()
    visible(false); visible(true)
    expect(old.of('ping')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2900)
    expect(Socket.all).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(Socket.all).toHaveLength(2)
    expect(conn.status.phase).toBe('reconnecting')
    old.onclose?.({ code: 1006 })
    await vi.advanceTimersByTimeAsync(4000)
    expect(Socket.all).toHaveLength(2)
    greet(last())
    expect(conn.status.phase).toBe('open')
    conn.dispose()
  })
  it('有任何一条消息就不断开，不只认 pong', async () => {
    const conn = connect()
    visible(false); visible(true)
    await vi.advanceTimersByTimeAsync(2800)
    last().push({ t: 'room', room: info() })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(Socket.all).toHaveLength(1)
    expect(conn.status.phase).toBe('open')
    conn.dispose()
  })
  it('来回切十几次：只有最后一次的探测算数，最多换一条连接', async () => {
    const conn = connect()
    for (let i = 0; i < 12; i++) { visible(false); await vi.advanceTimersByTimeAsync(300); visible(true); window.dispatchEvent(new Event('online')); await vi.advanceTimersByTimeAsync(300) }
    expect(Socket.all).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(4000)
    expect(Socket.all).toHaveLength(2)
    conn.dispose()
  })
  it('问完又切走：后台不判断，免得计时不准误断', async () => {
    const conn = connect()
    visible(false); visible(true); visible(false)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(Socket.all).toHaveLength(1)
    conn.dispose()
  })
  it('计时器自己迟到了（合盖、页面被冻结）：先重新问一次，不直接断', async () => {
    const conn = connect()
    visible(false); visible(true)
    await vi.advanceTimersByTimeAsync(1000)
    vi.setSystemTime(Date.now() + 60_000)
    await vi.advanceTimersByTimeAsync(2100)
    expect(Socket.all).toHaveLength(1)
    expect(last().of('ping')).toHaveLength(2)
    last().push({ t: 'pong', now: Date.now() })
    await vi.advanceTimersByTimeAsync(5000)
    expect(Socket.all).toHaveLength(1)
    conn.dispose()
  })
  it('离开房间后不再留下计时器', async () => {
    const conn = connect()
    visible(false); visible(true)
    conn.dispose()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(Socket.all).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})

async function table(kind: 'gomoku' | 'xiangqi' | 'nimmt', features?: string[]) {
  const module = (await loadGame(kind)) as GameModule
  const conn = new RoomConnection('ABCDEF', () => 'token')
  const session = new OnlineSession(kind, module, conn)
  const errors: string[] = [], events: any[] = []
  session.onError = (m) => errors.push(m)
  session.onEvents((list, _, previous) => events.push({ list, previous }))
  const options = kind === 'gomoku' ? { first: 'host' } : {}
  const state = start(module.engine, 2, options as never).state as any
  const view = { state: module.engine.view ? module.engine.view(state, 0) : state, events: [] }
  const hello = { ...(features ? { features } : {}), view }
  greet(last(), hello)
  /** 服务端把某个动作走完，像真的一样广播 */
  const commit = (from: any, who: number, action: any, ack: string | null, version = 1) => {
    const next = module.engine.reduce(from, who, action, { rand: 7, now: 0 })
    last().push({ t: 'state', version, view: { state: next.state, events: next.events }, result: module.engine.result(next.state), round: 1, ack })
    return next.state as any
  }
  return { module, conn, session, errors, events, state, hello, commit, done: () => { session.dispose(); conn.dispose() } }
}
const PLACE = { type: 'place', at: 112 }

describe('没有回音时用同一编号重发', () => {
  it('服务端支持去重：8 秒重发同一个 cid，再 8 秒换连接，连上后接着发，全程不解锁', async () => {
    const t = await table('gomoku', ['dedupe'])
    t.session.dispatch(PLACE)
    const { cid } = last().of('action')[0]
    await vi.advanceTimersByTimeAsync(7900)
    expect(last().of('action')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(last().of('action').map((m) => m.cid)).toEqual([cid, cid])
    t.session.dispatch({ type: 'place', at: 3 }) // 等待中再点不算
    expect(last().of('action')).toHaveLength(2)
    expect(Socket.all).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(8000)
    expect(Socket.all).toHaveLength(2)
    expect(t.session.busy).toBe(true)
    greet(last(), t.hello)
    expect(t.session.busy).toBe(true)
    expect(last().of('action')).toEqual([{ t: 'action', seat: 0, action: PLACE, cid }])
    // 之后只重发，不反复换连接
    await vi.advanceTimersByTimeAsync(40_000)
    expect(Socket.all).toHaveLength(2)
    expect(new Set(last().of('action').map((m) => m.cid))).toEqual(new Set([cid]))
    const next = t.commit(t.state, 0, PLACE, cid)
    expect(t.session.busy).toBe(false)
    expect(t.session.state).toEqual(next)
    last().sent.length = 0
    await vi.advanceTimersByTimeAsync(20_000)
    expect(last().of('action')).toEqual([])
    t.done()
  })
  it('服务端没声明 dedupe：保持原样，不重发也不换连接，重连后照旧解锁', async () => {
    const t = await table('gomoku')
    t.session.dispatch(PLACE)
    await vi.advanceTimersByTimeAsync(24_000)
    expect(last().of('action')).toHaveLength(1)
    expect(Socket.all).toHaveLength(1)
    greet(last(), t.hello)
    expect(t.session.busy).toBe(false)
    expect(t.session.state).toEqual(t.state)
    t.done()
  })
  it('出手时服务端还不认编号、重连后才认（正好赶上升级重启）：不重发，照旧解锁', async () => {
    const t = await table('gomoku')
    t.session.dispatch(PLACE)
    greet(last(), { ...t.hello, features: ['dedupe'] })
    expect(last().of('action')).toHaveLength(1)
    expect(t.session.busy).toBe(false)
    t.done()
  })
  it('积压是没被收下：直接解锁并提示，不再重发，下一次点是新的一步', async () => {
    const t = await table('gomoku', ['dedupe'])
    t.session.dispatch(PLACE)
    last().push({ t: 'error', code: 'busy', message: '操作积压，请稍候' })
    expect([t.session.busy, t.session.previewing, t.errors]).toEqual([false, false, ['操作积压，请稍候']])
    expect(t.session.state).toEqual(t.state)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(last().of('action')).toHaveLength(1)
    t.session.dispatch(PLACE)
    const [first, second] = last().of('action')
    expect(second.cid).not.toBe(first.cid)
    t.done()
  })
  it('重发后最后一步的回应带着结果和 ack：照样落实并结算', async () => {
    const t = await table('gomoku', ['dedupe'])
    t.session.dispatch(PLACE)
    const { cid } = last().of('action')[0]
    await vi.advanceTimersByTimeAsync(8000)
    const state = { ...t.state, winner: 0 }
    last().push({ t: 'state', version: 9, view: { state, events: [] }, result: { winners: [0] }, round: 1, ack: cid })
    expect([t.session.busy, t.session.result, t.errors]).toEqual([false, { winners: [0] }, []])
    await vi.advanceTimersByTimeAsync(20_000)
    expect(last().of('action')).toHaveLength(2)
    t.done()
  })
  it('无关的提示不解锁；被拒才解锁', async () => {
    const t = await table('gomoku', ['dedupe'])
    t.session.dispatch(PLACE)
    const { cid } = last().of('action')[0]
    last().push({ t: 'error', code: 'too_fast', message: '说得太快啦' })
    expect(t.session.busy).toBe(true)
    last().push({ t: 'reject', cid, message: '这里已经有子了' })
    expect(t.session.busy).toBe(false)
    expect(t.session.state).toEqual(t.state)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(last().of('action')).toHaveLength(1)
    t.done()
  })
  it('这一局结束或重开：手里那一步作废，不带进下一局', async () => {
    const t = await table('gomoku', ['dedupe'])
    t.session.dispatch(PLACE)
    last().push({ t: 'room', room: info({ status: 'waiting' }) })
    expect(t.session.busy).toBe(false)
    last().push({ t: 'room', room: info({ round: 2 }) })
    last().push({ t: 'state', version: 1, view: { state: t.state, events: [] }, result: null, round: 2, ack: null })
    await vi.advanceTimersByTimeAsync(30_000)
    expect(last().of('action')).toHaveLength(1)
    t.session.dispatch(PLACE)
    expect(last().of('action')).toHaveLength(2)
    t.done()
  })
  it('隐藏信息的游戏也能重发，但不抢跑', async () => {
    const t = await table('nimmt', ['dedupe'])
    const before = t.session.state
    expect(t.session.isMyTurn).toBe(true)
    t.session.dispatch(t.module.engine.ai(before, 0, 'easy', rngFrom(1)))
    expect([t.session.previewing, t.session.busy]).toEqual([false, true])
    expect(t.session.state).toBe(before)
    await vi.advanceTimersByTimeAsync(8000)
    expect(last().of('action')).toHaveLength(2)
    t.done()
  })
})

describe('先在本机走给自己看', () => {
  it('五子棋：点下去马上看到，确认前没有事件和结算；确认后事件只来一次', async () => {
    const t = await table('gomoku')
    t.session.dispatch(PLACE)
    expect(t.session.previewing).toBe(true)
    expect(t.session.state.board[112]).toBe(1)
    expect([t.session.busy, t.session.isMyTurn, t.session.result, t.events.length]).toEqual([true, false, null, 0])
    const { cid } = last().of('action')[0]
    t.commit(t.state, 0, PLACE, cid)
    expect([t.session.previewing, t.session.busy]).toEqual([false, false])
    expect(t.events).toHaveLength(1)
    expect(t.events[0].list.map((e: any) => e.type)).toEqual(['place'])
    expect(t.events[0].previous).toEqual(t.state) // 事件拿到的「之前」是权威局面，不是预览
    t.done()
  })
  it('被拒：回到原样并提示', async () => {
    const t = await table('gomoku')
    const before = t.session.state
    t.session.dispatch(PLACE)
    last().push({ t: 'reject', cid: last().of('action')[0].cid, message: '还没轮到你' })
    expect(t.session.state).toBe(before)
    expect([t.session.isMyTurn, t.session.busy, t.errors, t.events.length]).toEqual([true, false, ['还没轮到你'], 0])
    t.done()
  })
  it('权威局面和预览不一样：以权威为准', async () => {
    const t = await table('gomoku')
    t.session.dispatch(PLACE)
    const other = t.commit(t.state, 0, { type: 'place', at: 5 }, null)
    expect(t.session.previewing).toBe(false)
    expect(t.session.state).toEqual(other)
    expect(t.session.state.board[112]).toBe(0)
    expect(t.session.busy).toBe(true) // 自己那一步还没有结果
    t.done()
  })
  it('不合法的动作当场提示，不发出去', async () => {
    const t = await table('gomoku')
    t.session.dispatch({ type: 'undo' })
    expect(t.errors).toEqual(['还没有可以悔的棋'])
    expect(last().of('action')).toEqual([])
    expect(t.session.busy).toBe(false)
    t.done()
  })
  it('断着线：不留下半截预览', async () => {
    const t = await table('gomoku')
    const before = t.session.state
    last().readyState = 3
    t.session.dispatch(PLACE)
    expect(t.session.state).toBe(before)
    expect([t.session.busy, t.session.previewing, t.errors]).toEqual([false, false, ['网络已断开，正在重连']])
    t.done()
  })
  it('会分出胜负的一步、认输和提和都不抢跑，等权威局面', async () => {
    const t = await table('gomoku')
    let state = t.state
    for (let i = 0; i < 4; i++) { state = t.module.engine.reduce(state, 0, { type: 'place', at: i }, {} as never).state; state = t.module.engine.reduce(state, 1, { type: 'place', at: 30 + i }, {} as never).state }
    last().push({ t: 'state', version: 8, view: { state, events: [] }, result: null, round: 1, ack: null })
    t.session.dispatch({ type: 'place', at: 4 })
    expect([t.session.previewing, t.session.state.board[4], t.session.result]).toEqual([false, 0, null])
    const end = t.commit(state, 0, { type: 'place', at: 4 }, last().of('action')[0].cid, 9)
    expect(end.winner).toBe(0)
    expect(t.session.result?.winners).toEqual([0])
    t.done()
    const x = await table('xiangqi')
    const before = x.session.state
    x.session.dispatch({ type: 'offer' })
    expect(x.session.previewing).toBe(false)
    expect(x.session.state).toBe(before)
    x.done()
  })
  it('象棋：走子先到位，被拒退回', async () => {
    const t = await table('xiangqi')
    const move = t.module.engine.ai(t.state, 0, 'easy', rngFrom(2)) as { from: number; to: number }
    t.session.dispatch(move)
    expect(t.session.previewing).toBe(true)
    expect([t.session.state.board[move.from], t.session.state.moves.length]).toEqual([0, 1])
    last().push({ t: 'reject', cid: last().of('action')[0].cid, message: '还没轮到你' })
    expect(t.session.state).toEqual(t.state)
    t.done()
  })
  it('象棋吃子后断线，重连时那一步已经走成：被吃的子收进吃子区，不留在半路', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    const t = await table('xiangqi', ['dedupe'])
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    const { default: View } = await import('../../src/games/xiangqi/View.vue')
    const app = createApp({ render: () => h(View, { session: t.session as never, conn: t.conn }) })
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    // 开局炮打对面的马：第一步就能吃子
    const targets = t.state.board.flatMap((piece: number, to: number) => (piece ? [to] : []))
    const move = t.state.board.flatMap((_: number, from: number) => targets.map((to: number) => ({ type: 'move', from, to }))).find((m: any) => t.module.engine.validate(t.state, 0, m) === null)
    // 像真人一样在棋盘上点两下：把一格当成 100 像素
    const board = document.querySelector<HTMLElement>('.board')!, [x, y, w, tall] = board.dataset.openFrame!.split(' ').map(Number) as [number, number, number, number]
    Object.defineProperty(board, 'clientWidth', { value: 900 / w }); board.setPointerCapture = () => {}
    const tap = async (at: number) => {
      const cell = document.querySelector<HTMLElement>(`[data-at="${at}"]`)!.style
      const init = { bubbles: true, button: 0, clientX: x * 900 / w + 50 + 100 * +cell.getPropertyValue('--x'), clientY: y * 1000 / tall + 50 + 100 * +cell.getPropertyValue('--y') }
      for (const type of ['pointerdown', 'pointerup']) board.dispatchEvent(Object.defineProperties(new MouseEvent(type, init), { isPrimary: { value: true }, pointerType: { value: 'mouse' }, pointerId: { value: 1 } }))
      await nextTick()
    }
    await tap(move.from); await tap(move.to)
    expect([t.session.previewing, document.querySelectorAll('.victim').length]).toEqual([true, 1])
    const { cid } = last().of('action')[0], next = t.module.engine.reduce(t.state, 0, move, { rand: 7, now: 0 }).state
    greet(last(), { features: ['dedupe'], version: 1, view: { state: next, events: [] } })
    last().push({ t: 'state', version: 1, view: { state: next, events: [] }, result: null, round: 1, ack: cid })
    await nextTick()
    expect([t.session.previewing, document.querySelectorAll('.victim, .mini.away').length, document.querySelectorAll('.mini').length]).toEqual([false, 0, 1])
    app.unmount(); t.done()
  })
  it('只有五子棋和象棋开了，而且都没有隐藏信息、结果不看随机数', async () => {
    const opened: string[] = []
    for (const g of GAMES) {
      const m = await loadGame(g.id)
      if (isCustom(m) || !m.foresee) continue
      opened.push(g.id)
      expect(m.engine.view).toBeUndefined()
      const rng = rngFrom(5)
      let { state } = start(m.engine, 2)
      for (let i = 0; i < 40 && !m.engine.result(state); i++) {
        const who = m.engine.active(state)[0]!, action = m.engine.ai(state, who, 'easy', rng)
        const a = m.engine.reduce(state, who, action, { rand: 0, now: 1 }), b = m.engine.reduce(state, who, action, { rand: 4_000_000_000, now: 9_999_999 })
        if (m.foresee(action)) expect(a.state).toEqual(b.state)
        state = b.state
      }
    }
    expect(opened.sort()).toEqual(['gomoku', 'xiangqi'])
  })
})
