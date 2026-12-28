// @vitest-environment jsdom
/** 你画我猜：断线、刷新、换画手以后，所有人的画布和画手手里的一致，补发时也不碰服务端的大小和频率限制。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App } from 'vue'
import { createPinia } from 'pinia'
import type { RoomConnection } from '../../src/games/core/connection'
import { rngFrom } from '../../src/games/core/rng'
import { drawerOf, engine as draw, type DrawState } from '../../src/games/draw/engine'
import { Ink, type Stroke } from '../../src/games/draw/ink'
import DrawView from '../../src/games/draw/View.vue'
import { seats, start } from './helpers'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {} }))

const paper = () => new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => {}), set: (t, k, v) => { t[k as string] = v; return true } })
const shape = (strokes: Stroke[]) => strokes.map((s) => `${s.id}:${s.color}:${s.size}:${s.points.join()}`)

/** 和后端 hub.py 同一套：全屋转发最大 16KB，单条最大 96KB，每秒 45 条、最多连发 120 条，超了就丢 */
class Server {
  readonly people = new Map<string, Person>()
  readonly broken: string[] = []
  readonly log: Array<{ from: string; k: string; to?: string }> = []
  turn = 0
  constructor(ids: string[]) { for (const id of ids) this.people.set(id, new Person(this, id)); for (const p of this.people.values()) p.open(false) }
  get drawer() { return [...this.people.keys()][this.turn % this.people.size]! }
  post(from: Person, data: { k: string }, to?: string) {
    const raw = JSON.stringify({ t: 'relay', ch: 'ink', data, to })
    if (raw.length > 96 * 1024) { this.broken.push(`单条 ${raw.length}`); return }
    from.tokens = Math.min(120, from.tokens + ((Date.now() - from.stamp) / 1000) * 45); from.stamp = Date.now()
    if (from.tokens < 1) { this.broken.push('发得太快'); return }
    from.tokens--
    // 服务端按带空格的 JSON 量长度
    const size = raw.replace(/([,:])/g, '$1 ').length + 16
    if (!to && size > 16 * 1024) { this.broken.push(`全屋 ${size}`); return }
    this.log.push({ from: from.id, k: data.k, ...(to ? { to } : {}) })
    for (const p of this.people.values()) if (p !== from && p.wire === 'up' && (!to || to === p.id)) p.mail.push([JSON.parse(JSON.stringify(data)), from.id])
  }
  /** 在途的消息都送到，来回问答也等它们走完 */
  settle() { for (let busy = true; busy;) { busy = false; for (const p of this.people.values()) while (p.mail.length) { busy = true; const [data, from] = p.mail.shift()!; p.handlers.relay.forEach((f) => f(data, from)) } } }
  /** 换下一位画手。在线的人先看到选词，画布清空；不在线的回来才知道 */
  next() { this.turn++; for (const p of this.people.values()) if (p.wire === 'up') { p.turn = this.turn; p.ink.reset(this.turn, false) } }
}
class Person {
  handlers = { relay: [] as Array<(d: unknown, from: string) => void>, welcome: [] as Array<() => void> }
  mail: Array<[unknown, string]> = []
  /** up 连着；down 自己知道断了；dead 链路假死，发得出去但谁也收不到 */
  wire: 'up' | 'down' | 'dead' = 'up'
  tokens = 120; stamp = Date.now(); turn = 0
  ink!: Ink
  readonly server: Server
  readonly id: string
  constructor(server: Server, id: string) { this.server = server; this.id = id }
  get drawing() { return [...this.server.people.keys()][this.turn % this.server.people.size] === this.id }
  /** 打开对局页；midway：打开时这一幅已经在画 */
  open(midway: boolean) {
    this.handlers = { relay: [], welcome: [] }
    const conn = {
      onRelay: (_: string, f: (d: unknown, from: string) => void) => { this.handlers.relay.push(f); return () => {} }, on: (_: string, f: () => void) => { this.handlers.welcome.push(f); return () => {} },
      relay: (_: string, d: { k: string }, to?: string) => { if (this.wire === 'down') return false; if (this.wire === 'up') this.server.post(this, d, to); return true },
    } as unknown as RoomConnection
    this.ink = new Ink({ width: 100, height: 75, getContext: paper } as never, conn, { drawing: () => this.drawing, drawerId: () => [...this.server.people.keys()][this.turn % this.server.people.size] })
    this.ink.reset(this.turn, midway)
  }
  drop(how: 'down' | 'dead' = 'down') { this.wire = how; this.mail = [] }
  /** 连回来：先拿到最新局面，再收到欢迎；这期间换过画手，界面随后按新的一幅重来 */
  back() {
    if (this.wire === 'up') return
    this.wire = 'up'; this.tokens = 120; this.stamp = Date.now(); this.mail = []
    const moved = this.turn !== this.server.turn
    this.turn = this.server.turn
    this.handlers.welcome.forEach((f) => f())
    if (moved) this.ink.reset(this.turn, true)
  }
  refresh() { this.wire = 'up'; this.tokens = 120; this.stamp = Date.now(); this.mail = []; this.turn = this.server.turn; this.open(true) }
}
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000) })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
const line = (p: Person, n = 4) => { vi.advanceTimersByTime(60); p.ink.start(10, 10, '#211b16', 14); for (let i = 1; i < n; i++) p.ink.move(10 + (i % 2) * 500, (i * 7) % 740); p.ink.end() }
const table = (ids = ['a', 'b', 'c']) => { const s = new Server(ids); return { s, pen: s.people.get('a')!, b: s.people.get('b')!, c: s.people.get('c')! } }
/** 和画手手里的一模一样，而且没碰到服务端的限制 */
function same(s: Server) {
  const want = shape(s.people.get(s.drawer)!.ink.strokes)
  for (const p of s.people.values()) expect(shape(p.ink.strokes), `${p.id} 的画布`).toEqual(want)
  expect(s.broken).toEqual([])
  return want.length
}

describe('重连以后画布一致', () => {
  it('观众断线时画手清空了、撤销到一笔不剩：回来不留旧画', () => {
    for (const wipe of ['clear', 'undo'] as const) {
      const { s, pen, b } = table()
      line(pen); line(pen); s.settle()
      b.drop()
      if (wipe === 'clear') pen.ink.clear(); else { pen.ink.undo(); pen.ink.undo() }
      s.settle(); b.back(); s.settle()
      expect(same(s)).toBe(0)
      line(pen); s.settle()
      expect(same(s)).toBe(1)
    }
  })
  it('画手断线时接着画、撤销、清空：回来以后大家都看得到他现在这一份，他自己的不丢', () => {
    for (const how of ['down', 'dead'] as const) for (const act of ['draw', 'undo', 'clear', 'redraw'] as const) {
      const { s, pen } = table()
      line(pen); line(pen); s.settle()
      pen.drop(how)
      if (act === 'draw') { line(pen); line(pen); line(pen) } else if (act === 'undo') pen.ink.undo(); else pen.ink.clear()
      if (act === 'redraw') line(pen)
      pen.back(); s.settle()
      expect(same(s), `${how} ${act}`).toBe({ draw: 5, undo: 1, clear: 0, redraw: 1 }[act])
    }
  })
  it('断线时正画到一半：连回来接着画，后半笔也接得上', () => {
    const { s, pen } = table()
    line(pen); s.settle()
    pen.ink.start(10, 10, '#211b16', 14); pen.ink.move(100, 100); vi.advanceTimersByTime(40); s.settle()
    pen.drop(); pen.ink.move(200, 200); vi.advanceTimersByTime(40); pen.ink.move(300, 300)
    pen.back(); s.settle()
    pen.ink.move(400, 400); pen.ink.end(); s.settle()
    expect(same(s)).toBe(2)
    expect(pen.ink.strokes[1]!.points).toEqual([10, 10, 100, 100, 200, 200, 300, 300, 400, 400])
  })
  it('画手断线时什么都没画：只报个数，不重发笔迹', () => {
    const { s, pen } = table()
    for (let i = 0; i < 30; i++) line(pen, 40)
    s.settle(); pen.drop(); s.log.length = 0
    pen.back(); s.settle()
    expect(s.log).toHaveLength(1)
    expect(s.log.some((m) => m.k === 'sync')).toBe(false)
    same(s)
  })
  it('画手刷新页面：向别人要回来；有人手里少几笔，也跟着补齐', () => {
    const { s, pen, b } = table()
    line(pen); line(pen); s.settle()
    pen.refresh(); s.settle()
    expect(same(s)).toBe(2)
    // 他刷新时 b 正好也断着，手里是旧的
    b.drop(); line(pen); s.settle(); pen.refresh(); s.settle(); b.back(); s.settle()
    expect(same(s)).toBe(3)
  })
  it('画手刷新时唯一有笔迹的人不在：等他连回来再要，不会反过来把他的也清掉', () => {
    const s = new Server(['a', 'b']), pen = s.people.get('a')!, b = s.people.get('b')!
    line(pen); line(pen); s.settle()
    b.drop(); pen.refresh(); s.settle()
    expect(pen.ink.strokes).toHaveLength(0)
    b.back(); s.settle()
    expect(same(s)).toBe(2)
  })
  it('全屋一起断开再连回来，先后顺序不同都一致', () => {
    for (const order of ['abc', 'cba', 'bca']) {
      const { s, pen } = table()
      line(pen); s.settle()
      for (const p of s.people.values()) p.drop()
      line(pen); pen.ink.undo(); pen.ink.undo(); line(pen); line(pen)
      for (const id of order) { s.people.get(id)!.back(); s.settle() }
      expect(same(s)).toBe(2)
    }
  })
  it('只认画手本人发来的整份笔迹：别人冒充的不收，报的数也不理', () => {
    const { s, pen, b, c } = table()
    line(pen); s.settle()
    const fake = { k: 'sync', turn: 0, first: true, last: true, strokes: [{ id: 1, color: '#ff0000', size: 14, points: [1, 1] }] }
    for (const to of [undefined, 'b', 'a']) s.post(c, fake, to)
    s.post(c, { k: 'have', turn: 0, v: 9, sum: '0' } as never)
    s.settle(); expect(same(s)).toBe(1)
    // 正等着画手回答的时候也一样
    b.drop(); line(pen); s.settle(); pen.drop(); b.back(); s.post(c, fake, 'b'); s.settle()
    expect(b.ink.strokes.map((x) => x.color)).toEqual(['#211b16'])
    pen.back(); s.settle(); expect(same(s)).toBe(2)
  })
  it('画得很满、屋里坐满人：整份重发也不超出单条大小和发送频率', () => {
    const s = new Server(Array.from({ length: 24 }, (_, i) => String.fromCharCode(97 + i))), pen = s.people.get('a')!
    pen.drop()
    // 几笔特别长的、几百个点、上百笔短的
    for (let i = 0; i < 6; i++) line(pen, 1990)
    for (let i = 0; i < 90; i++) { vi.advanceTimersByTime(20); pen.ink.start(1000 + i, 740, '#211b16', 6); pen.ink.end() }
    for (let i = 0; i < 120; i++) line(pen, 30)
    pen.back(); s.settle()
    expect(same(s)).toBe(216)
    expect(s.log.filter((m) => m.from === 'a').length).toBeLessThan(60)
  })
  it('随便怎么断线、刷新、撤销、清空、换幅，都连上以后一致', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const rng = rngFrom(seed * 7919), s = new Server(['a', 'b', 'c', 'd'].slice(0, 2 + (seed % 3))), all = [...s.people.values()], any = () => all[Math.floor(rng() * all.length)]!
      for (let i = 0; i < 40; i++) {
        vi.advanceTimersByTime(30 + Math.floor(rng() * 300))
        const pen = s.people.get(s.drawer)!, able = pen.turn === s.turn, r = rng()
        if (r < 0.45) { if (able) line(pen, 1 + Math.floor(rng() * 12)) }
        else if (r < 0.52) { if (able) pen.ink.undo() }
        else if (r < 0.56) { if (able) pen.ink.clear() }
        else if (r < 0.72) any().drop(rng() < 0.3 ? 'dead' : 'down')
        else if (r < 0.9) any().back()
        else if (r < 0.95) any().refresh()
        else s.next()
        if (rng() < 0.8) s.settle()
      }
      for (const p of all.sort(() => rng() - 0.5)) { p.back(); if (rng() < 0.5) s.settle() }
      s.settle(); vi.advanceTimersByTime(100); s.settle()
      try { same(s) } catch (e) { throw new Error(`种子 ${seed}：${(e as Error).message}`) }
    }
  })
})

describe('断线期间换了画手', () => {
  let app: App | null = null
  afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren() })
  it('连回来时新的一幅已经在画：按新的一幅要笔迹；正常换幅还没开画，不用要', async () => {
    HTMLCanvasElement.prototype.getContext = paper as never
    HTMLCanvasElement.prototype.toDataURL = () => 'data:,'
    let s = start(draw, 4).state as DrawState
    const step = (seat: number, action: Parameters<typeof draw.reduce>[2], now: number) => { s = draw.reduce(s, seat, action, { rand: 7, now }).state }
    step(0, { type: 'choose', index: 0 }, 1000)
    const sent: Array<{ k: string; turn: number }> = [], welcome: Array<() => void> = []
    const session = shallowReactive({ mode: 'online', state: draw.view!(s, 3), players: seats(4).map((p) => ({ ...p, id: `u:${p.seat}`, connected: true })), mySeat: 3, active: [], isMyTurn: true, result: null, busy: false, dispatch: vi.fn(), onEvents: () => () => {} })
    const conn = { clockOffset: 0, now: () => Date.now(), status: { phase: 'open' }, room: { you: 'u:3', info: { code: 'AB12', round: 1, status: 'playing', gagged: [] } }, onRelay: () => () => {}, on: (_: string, f: () => void) => { welcome.push(f); return () => {} }, relay: (_: string, d: { k: string; turn: number }) => { sent.push(d); return true } }
    app = createApp({ render: () => h(DrawView, { session, conn } as never) })
    app.use(createPinia()); app.mount(document.body.appendChild(document.createElement('div'))); await nextTick()
    expect(sent).toMatchObject([{ k: 'ask', turn: 0 }]); sent.length = 0
    // 离开的这会儿：0 号画完、1 号选好词，已经画了一阵
    step(0, { type: 'giveup' }, 20_000); step(0, { type: 'time' }, 27_000); step(1, { type: 'choose', index: 0 }, 30_000)
    session.state = draw.view!(s, 3); welcome.forEach((f) => f()); await nextTick(); await nextTick()
    expect(drawerOf(s)).toBe(1)
    expect(sent.at(-1)).toMatchObject({ k: 'ask', turn: 1 }); sent.length = 0
    // 一直在线、正常换到下一位：先选词，画布本来就是空的
    step(1, { type: 'giveup' }, 50_000); session.state = draw.view!(s, 3); await nextTick()
    step(1, { type: 'time' }, 57_000); session.state = draw.view!(s, 3); await nextTick()
    expect(sent).toEqual([])
  })
})
