// @vitest-environment jsdom
/** 2026-12-23 审查发现的问题，每条先能复现再验证修好。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, shallowReactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import AuthDialog from '../../src/components/auth/AuthDialog.vue'
import AppShell from '../../src/components/shell/AppShell.vue'
import SlideThumb from '../../src/components/ui/SlideThumb.vue'
import { useChatStream } from '../../src/composables/useChatStream'
import { RoomConnection } from '../../src/games/core/connection'
import { rebuild } from '../../src/games/core/session'
import { drawerOf, engine as draw } from '../../src/games/draw/engine'
import { eraserSize, Ink, type Stroke } from '../../src/games/draw/ink'
import { engine as gomoku } from '../../src/games/gomoku/engine'
import { engine as monopoly } from '../../src/games/monopoly/engine'
import typing from '../../src/games/typing'
import { WatchSync } from '../../src/games/watch/sync'
import { engine as wheel } from '../../src/games/wheel/engine'
import WheelView from '../../src/games/wheel/View.vue'
import { useAuthStore } from '../../src/stores/auth'
import { useChatStore } from '../../src/stores/chat'
import { useUiStore } from '../../src/stores/ui'
import { useVolunteerStore } from '../../src/stores/volunteer'
import { start } from './helpers'

// 主题模块在引入时就要读系统深浅色，jsdom 没有这个接口
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })

const seats = (n: number) => Array.from({ length: n }, (_, seat) => ({ seat, name: `P${seat}`, kind: 'human' as const }))
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
const reply = (data: unknown, status = 200) => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg: status === 200 ? '' : '出错了' }), { status })
/** 假房间：同一间里的人互相转发，顺序与真实 WebSocket 一致 */
function room(ids: string[]) {
  const peers = new Map<string, { handlers: Array<(d: unknown, from: string) => void>; conn: never }>()
  for (const id of ids) {
    const handlers: Array<(d: unknown, from: string) => void> = []
    const conn = {
      room: { info: { host: ids[0] }, you: id }, get isHost() { return id === ids[0] }, now: () => 0,
      onRelay: (_ch: string, fn: (d: unknown, from: string) => void) => { handlers.push(fn); return () => {} }, on: () => () => {},
      relay: (_ch: string, data: unknown, to?: string) => { for (const [other, peer] of peers) if (other !== id && (!to || to === other)) peer.handlers.forEach((fn) => fn(JSON.parse(JSON.stringify(data)), id)); return true },
    }
    peers.set(id, { handlers, conn: conn as never })
  }
  return (id: string) => { const p = peers.get(id)!; p.handlers.length = 0; return p.conn }
}

describe('志愿表保存', () => {
  let puts: Array<{ revision: number; title: string }>, server: { revision: number; title: string }, release: Array<() => void>, down: boolean
  beforeEach(() => {
    setActivePinia(createPinia()); vi.useFakeTimers()
    puts = []; release = []; down = false; server = { revision: 1, title: '旧' }
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit = {}) => {
      if (init.method !== 'PUT') return reply([{ id: 1, items: [], profile: {}, updated_at: '', ...server }])
      const body = JSON.parse(String(init.body))
      puts.push(body)
      await new Promise<void>((r) => release.push(r))
      if (down) throw new TypeError('Failed to fetch')
      if (body.revision !== server.revision) return reply(null, 409)
      server = { revision: body.revision + 1, title: body.title }
      return reply({ id: 1, items: [], profile: {}, updated_at: '', ...server })
    }))
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const drain = async () => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(1); release.splice(0).forEach((r) => r()) } }

  it('保存途中再改：排队再存一次，不会和自己冲突', async () => {
    const store = useVolunteerStore()
    await store.load()
    store.rename('第一次'); const first = store.flush()
    await vi.advanceTimersByTimeAsync(1)
    store.rename('第二次'); const second = store.flush()
    await vi.advanceTimersByTimeAsync(1)
    expect(puts).toHaveLength(1)
    await drain(); await Promise.all([first, second])
    expect(puts.map((p) => p.revision)).toEqual([1, 2])
    expect(server.title).toBe('第二次')
    expect(store.current!.title).toBe('第二次')
    expect(store.status).toBe('idle')
  })
  it('这张表已在别处删除：以云端为准，不会卡住', async () => {
    const store = useVolunteerStore()
    await store.load()
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit = {}) => (init.method === 'PUT' ? reply(null, 404) : reply([{ id: 2, items: [], profile: {}, updated_at: '', revision: 1, title: '另一张' }]))))
    store.rename('改名'); await store.flush()
    expect([store.status, store.lists.map((l) => l.id)]).toEqual(['idle', [2]])
    expect(store.current?.id).toBe(2)
  })
  it('断网没存上，联网后自动补存', async () => {
    const store = useVolunteerStore()
    await store.load()
    down = true
    store.rename('离线改的'); const saving = store.flush(); await drain(); await saving
    expect(store.status).toBe('error')
    down = false
    dispatchEvent(new Event('online')); await drain()
    expect(server.title).toBe('离线改的')
    expect(store.status).toBe('idle')
  })
})

describe('对话', () => {
  beforeEach(() => { setActivePinia(createPinia()) })
  afterEach(() => { vi.unstubAllGlobals() })
  it('旧会话的历史迟到失败，不影响已经切过去的会话', async () => {
    let failA!: () => void
    vi.stubGlobal('fetch', vi.fn((url: string) => (/conversations\/1\//.test(url) ? new Promise((_, no) => { failA = () => no(new TypeError('断网')) }) : Promise.resolve(reply({ messages: [{ id: 9, role: 'user', content: '在 B' }], has_more: false })))))
    const flow = useChatStream(), store = useChatStore()
    const a = flow.selectConversation(1)
    await flow.selectConversation(2)
    failA()
    await expect(a).resolves.toBeUndefined()
    expect(store.currentConversationId).toBe(2)
    expect(store.messages[0]!.content).toBe('在 B')
  })
  it('历史与列表并行请求，期间不能把追问发成新会话', async () => {
    const calls: string[] = []
    let list!: () => void
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => { calls.push(`${init.method ?? 'GET'} ${url}`); return reply({ messages: [], has_more: false }) }))
    const flow = useChatStream()
    const opening = flow.selectConversation(102, new Promise<void>((r) => { list = r }))
    await settle()
    expect(calls).toHaveLength(1)
    await flow.send('追问')
    expect(calls.some((c) => c.startsWith('POST'))).toBe(false)
    list(); await opening
    expect(useChatStore().currentConversationId).toBe(102)
  })
  it('刷新时回答恰好在两个请求之间写完：补拉一次，不会缺最后一条', async () => {
    let finished = false
    const ask = { id: 1, role: 'user', content: '问' }, answer = { id: 2, role: 'assistant', content: '答' }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (/\/conversations\/5\//.test(url)) return reply({ messages: finished ? [ask, answer] : [ask], has_more: false })
      await settle(); finished = true
      return reply([{ id: 5, title: 't', updated_at: '2026-01-01', generating: false, unread: false }])
    }))
    const flow = useChatStream()
    await flow.selectConversation(5, flow.loadConversations())
    expect(useChatStore().messages.map((m) => m.role)).toEqual(['user', 'assistant'])
  })
  it('发送途中点停止：拿到会话后立刻停掉', async () => {
    const calls: string[] = []
    let ignite!: () => void
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${url.replace(/\?.*/, '')}`)
      if (init.method === 'POST' && /\/chat$/.test(url)) { await new Promise<void>((r) => { ignite = r }); return reply({ conversation_id: 7, turn_id: 't' }) }
      return reply(/history|messages/.test(url) ? { messages: [{ id: 1, role: 'user', content: '问' }], has_more: false } : [])
    }))
    const flow = useChatStream(), store = useChatStore()
    const sending = flow.send('问')
    await settle(); await flow.stop(); ignite(); await sending
    expect(calls.filter((c) => c.endsWith('/chat/7/stop'))).toHaveLength(1)
    expect(calls.some((c) => c.endsWith('/chat/7/stream'))).toBe(false)
    expect([store.pending, store.streaming]).toEqual([false, false])
  })
})

it('浏览器禁用站点存储时登录态留在内存，不抛错', () => {
  const broken = { getItem() { throw new DOMException('denied', 'SecurityError') }, setItem() { throw new DOMException('denied', 'SecurityError') }, removeItem() { throw new DOMException('denied', 'SecurityError') } }
  vi.stubGlobal('localStorage', broken)
  vi.stubGlobal('fetch', vi.fn(async () => reply(null)))
  setActivePinia(createPinia())
  const auth = useAuthStore()
  expect(auth.isLoggedIn).toBe(false)
  auth.setToken('t'); expect(auth.isLoggedIn).toBe(true)
  auth.logout(); expect(auth.isLoggedIn).toBe(false)
  vi.unstubAllGlobals()
})

describe('选中滑块', () => {
  it('换项时从上一项的位置滑过来，首次出现不动', async () => {
    const animate = vi.fn()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    Element.prototype.animate = animate as never
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const i = Number((this.closest('[data-i]') as HTMLElement | null)?.dataset.i ?? -1)
      return (i < 0 ? { left: 100, width: 300 } : { left: 100 + i * 80, width: 60 + i * 10 }) as DOMRect
    })
    const active = ref(2)
    const app = createApp({ render: () => h('nav', [0, 1, 2].map((i) => h('a', { key: i, 'data-i': i }, active.value === i ? [h(SlideThumb)] : []))) })
    app.mount(document.createElement('div'))
    expect(animate).not.toHaveBeenCalled()
    active.value = 0; await nextTick() // 新项在旧项前面，挂载与卸载的先后不能影响结果
    expect(animate.mock.calls[0]![0][0]).toEqual({ transform: 'translateX(160px)', width: '80px' })
    active.value = 1; await nextTick()
    expect(animate.mock.calls[1]![0][0]).toEqual({ transform: 'translateX(-80px)', width: '60px' })
    app.unmount(); rect.mockRestore(); vi.unstubAllGlobals()
  })
})

describe('你画我猜的笔迹', () => {
  const canvas = () => ({ width: 100, height: 75, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) as never
  const make = (conn: never, me: string) => { const ink = new Ink(canvas(), conn, { drawing: () => me === 'a', drawerId: () => 'a' }); return ink }
  const points = (list: Stroke[]) => list.map((s) => s.points.join())
  it('画手正在落笔时有人加入，也能拿到之前的全部笔迹', () => {
    const join = room(['a', 'b'])
    const pen = make(join('a'), 'a')
    pen.reset(0, false)
    for (let i = 0; i < 6; i++) { pen.start(i * 10, 0, '#000000', 6); pen.move(i * 10, 50); pen.end() }
    pen.start(500, 0, '#000000', 6); pen.move(500, 100)
    // 加入者发出请求后，先收到一段新的落笔，补发随后才到
    const conn = join('b') as unknown as { relay: (ch: string, d: unknown) => boolean }
    const ask = conn.relay
    let held: unknown = null
    conn.relay = (_ch, d) => { held = d; return true }
    const late = make(conn as never, 'b')
    late.reset(0, true)
    pen.move(500, 200); (pen as unknown as { flush: () => void }).flush()
    ask('ink', held)
    pen.move(500, 300); pen.end()
    expect(points(late.strokes)).toEqual(points(pen.strokes))
    expect(late.strokes).toHaveLength(7)
  })
  it('最粗一档的橡皮别人也看得到，撤销两边一致', () => {
    const join = room(['a', 'b'])
    const pen = make(join('a'), 'a'), other = make(join('b'), 'b')
    pen.reset(0, false); other.reset(0, false)
    pen.start(1, 1, '#000000', 6); pen.end()
    pen.start(2, 2, '#ffffff', eraserSize(54)); pen.end()
    expect(other.strokes).toHaveLength(2)
    pen.undo()
    expect(points(other.strokes)).toEqual(points(pen.strokes))
  })
})

it('你画我猜：有人猜中后其余人离开，立即揭晓', () => {
  let s = draw.init(seats(4), 1, { rounds: 1, seconds: 80 }, 0)
  const ctx = { rand: 1, now: 1000 }
  const d = drawerOf(s)
  s = draw.reduce(s, d, { type: 'choose', index: 0 }, ctx).state
  const [a, b, c] = [0, 1, 2, 3].filter((i) => i !== d) as [number, number, number]
  s = draw.reduce(s, a, { type: 'guess', text: s.word!.text }, ctx).state
  s = draw.reduce(s, b, { type: 'away' }, ctx).state
  expect(s.phase).toBe('draw')
  s = draw.reduce(s, c, { type: 'away' }, ctx).state
  expect(s.phase).toBe('reveal')
})

it('放映室：房主刷新后从其他人手里取回进度，之后的操作立即生效', () => {
  const join = room(['host', 'b', 'c'])
  const host = new WatchSync(join('host')), b = new WatchSync(join('b')), c = new WatchSync(join('c'))
  for (let i = 0; i < 5; i++) host.update({ source: { kind: 'url', url: 'https://a.com/v.mp4' }, position: i, open: false })
  const again = new WatchSync(join('host'))
  expect(again.state).toMatchObject({ rev: 5, position: 4 })
  again.update({ paused: false })
  expect([b.state.rev, c.state.rev]).toEqual([6, 6])
})

it('五子棋：联机只能收回自己刚下的一手，同屏与对 AI 不变', () => {
  const ctx = { rand: 1, now: 0 }
  const online = gomoku.reduce(gomoku.init(seats(2), 1, { first: 'host', undo: true }, 0), 0, { type: 'place', at: 0 }, ctx).state
  expect(gomoku.validate(online, 1, { type: 'undo' }, ctx)).toBeTruthy()
  expect(gomoku.validate(online, 0, { type: 'undo' }, ctx)).toBeNull()
  expect(gomoku.reduce(online, 0, { type: 'undo' }, ctx).state).toMatchObject({ turn: 0, moves: [] })
  const same = gomoku.reduce(gomoku.init(seats(2), 1, { first: 'host', undo: true, hotseat: true }, 0), 0, { type: 'place', at: 0 }, ctx).state
  expect(gomoku.validate(same, 1, { type: 'undo' }, ctx)).toBeNull()
})

it('大富翁：不限回合打到很后面，AI 也不会贱卖整组地', () => {
  const base = start(monopoly, 3, { cap: 0 } as never, 1).state
  const orange = [16, 18, 19]
  const reply = (round: number, cap: number) => {
    const s = { ...base, cap, round, turn: 0, owner: base.owner.map((o, at) => (orange.includes(at) ? 1 : o)), phase: 'trade' as const, trade: { from: 0, to: 1, give: { cash: 10, lots: [], pardons: 0 }, want: { cash: 0, lots: orange, pardons: 0 }, back: 'roll' as const } }
    expect(monopoly.active(s as never)).toEqual([1])
    return monopoly.ai(s as never, 1, 'hard', () => 0.5) as { type: string }
  }
  expect([reply(5, 0), reply(80, 0)]).toEqual([{ type: 'reject' }, { type: 'reject' }])
})

it('打字竞速的复盘能走到交卷', () => {
  const players = seats(2).map((p) => ({ ...p, id: `${p.seat}`, avatar: null, difficulty: 'normal' as const, connected: true, autopilot: false }))
  const opened = 1_000_000, finish = (seat: number, now: number) => ({ seat, action: { type: 'finish', correct: 50, keys: 60, wrong: 1 }, rand: 1, now })
  const log = [finish(0, opened + 64_600), finish(1, opened + 64_700)]
  expect(rebuild(typing as never, { players, seed: 3, options: { mode: 'poem', seconds: 60 }, startedAt: opened, log })).toHaveLength(3)
})

describe('房间连接', () => {
  class FakeSocket { static OPEN = 1; static list: FakeSocket[] = []; readyState = 0; onopen?: () => void; onclose?: (e: { code: number }) => void; onmessage?: unknown; sent: string[] = []; constructor() { FakeSocket.list.push(this) } send(t: string) { this.sent.push(t) } close() { this.readyState = 3 } }
  beforeEach(() => { vi.useFakeTimers(); FakeSocket.list = []; vi.stubGlobal('WebSocket', FakeSocket) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  it('切回前台与网络恢复同时触发，只重连一次；连不上时过几秒允许换一条', () => {
    const conn = new RoomConnection('ABC234', () => 't')
    FakeSocket.list[0]!.readyState = 3
    FakeSocket.list[0]!.onclose!({ code: 1006 })
    document.dispatchEvent(new Event('visibilitychange')); dispatchEvent(new Event('online'))
    expect(FakeSocket.list).toHaveLength(2)
    vi.advanceTimersByTime(6000)
    dispatchEvent(new Event('online'))
    expect(FakeSocket.list).toHaveLength(3)
    expect(FakeSocket.list[1]!.readyState).toBe(3)
    conn.dispose()
  })
})

describe('聚餐转盘', () => {
  it('上一次还没播完又转一次，且选项数变了：指针仍停在公布的结果上', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    let frames: Array<(t: number) => void> = []
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { frames.push(f); return frames.length })
    vi.stubGlobal('cancelAnimationFrame', () => { frames = [] })
    let listener: (events: unknown[], state: unknown) => void = () => {}
    let state = wheel.init(seats(2), 1, { per: 5, drop: true }, 0)
    const data = shallowReactive({ state })
    const session = { get state() { return data.state }, players: [{ name: 'a' }, { name: 'b' }], mySeat: 0, mode: 'online', busy: false, result: null, onEvents: (f: typeof listener) => { listener = f; return () => {} }, dispatch() {} }
    const act = async (action: unknown, rand = 0) => { const r = wheel.reduce(state, 0, action as never, { rand, now: 0 }); data.state = state = r.state; listener(r.events, state); await nextTick() }
    const el = document.createElement('div'), app = createApp({ render: () => h(WheelView as never, { session, conn: null }) })
    app.mount(el)
    for (const text of ['火锅', '烧烤', '日料', '湘菜']) await act({ type: 'add', text })
    await act({ type: 'spin' }, 0x12345671)
    await act({ type: 'spin' }, 0x2345672) // 抽中就拿掉：4 片变 3 片
    for (let i = 0; i < 5 && frames.length; i++) { const run = frames; frames = []; run.forEach((f) => f(performance.now() + 1e6)); await nextTick() }
    const angle = Number(/rotate\((-?[\d.]+)deg\)/.exec(el.querySelector('.turn')!.getAttribute('style')!)![1])
    const pointed = state.items[Math.floor((((-angle % 360) + 360) % 360) / (360 / state.items.length))]!.text
    expect(pointed).toBe(el.querySelector('.verdict strong')!.textContent)
    app.unmount(); vi.unstubAllGlobals()
  })
})

describe('应用外壳', () => {
  it('未登录时提问：登录成功后问题带到对话页，取消登录则作废', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    vi.stubGlobal('fetch', vi.fn(async () => reply(null)))
    const pinia = createPinia(); setActivePinia(pinia)
    const ui = useUiStore(), auth = useAuthStore()
    let taken: string | null = null
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/chat', component: { setup() { taken = ui.draft; return () => null } } }, { path: '/:p(.*)*', component: { render: () => null } }] })
    await router.push('/')
    const app = createApp(AppShell).use(pinia).use(router), el = document.body.appendChild(document.createElement('div'))
    app.mount(el)
    // 真实弹窗在登录成功时会连着发出「成功」和「关闭」
    const dialog = async () => { type Node = { type?: unknown; props?: Record<string, () => void>; component?: { subTree: Node }; children?: unknown }; const find = (v?: Node): Node | null => { if (!v) return null; if (v.type === AuthDialog || (v.type as { __asyncResolved?: unknown })?.__asyncResolved === AuthDialog) return v; for (const c of [v.component?.subTree, ...(Array.isArray(v.children) ? v.children as Node[] : [])]) { const hit = find(c); if (hit) return hit } return null }; return await vi.waitFor(() => { const v = find((el as unknown as { _vnode: Node })._vnode); if (!v?.props?.onSuccess) throw new Error('弹窗还没出现'); return v.props }) }
    ui.draft = '红烧肉怎么做'; ui.requireLogin('/chat')
    ;(await dialog()).onClose!()
    expect(ui.draft).toBe('')
    await nextTick()
    ui.draft = '红烧肉怎么做'; ui.requireLogin('/chat')
    const props = await dialog()
    auth.setToken('t'); props.onSuccess!(); props.onClose!()
    await vi.waitFor(() => { expect(router.currentRoute.value.path).toBe('/chat'); expect(taken).toBe('红烧肉怎么做') })
    app.unmount(); el.remove(); vi.unstubAllGlobals()
  })
  it('发版后代码块失效：先换上新的离线缓存再刷新，且只刷新一次', async () => {
    vi.useFakeTimers(); vi.resetModules(); sessionStorage.clear()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const steps: string[] = []
    let taken!: () => void
    const registration = { installing: null as unknown, waiting: null, update: async () => { steps.push('检查新版'); registration.installing = {} } }
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => registration, addEventListener: (_: string, fn: () => void) => { taken = fn } } })
    const assign = vi.fn(() => { steps.push('刷新') })
    const { host, protocol, origin, href } = location
    vi.stubGlobal('location', { host, protocol, origin, href, pathname: '/', search: '', hash: '', replace: () => {}, assign })
    setActivePinia(createPinia())
    const { router } = await import('../../src/router')
    router.addRoute({ path: '/stale', component: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module')) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await router.push('/stale').catch(() => {})
    await vi.advanceTimersByTimeAsync(100)
    expect(steps).toEqual(['检查新版']) // 新版还没接管，先不刷
    taken(); await vi.advanceTimersByTimeAsync(10)
    expect(steps).toEqual(['检查新版', '刷新'])
    await router.push('/stale').catch(() => {})
    await vi.advanceTimersByTimeAsync(5000)
    expect(assign).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(navigator, 'serviceWorker'); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals()
  })
})
