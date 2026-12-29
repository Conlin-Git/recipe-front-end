// @vitest-environment jsdom
/** 从等待室到再来一局：加座位、掉线的人、断线提示、开局按钮、原班人马直接再开。用假的 WebSocket，不连服务器。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { toastState } from '../../src/composables/useToast'

const log = vi.hoisted(() => ({ asked: [] as unknown[][], load: vi.fn<() => Promise<unknown>>() }))
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {} }))
vi.mock('../../src/api/rooms', () => ({ previewRoom: async (code: string) => ({ code, kind: 'gomoku', hasPassword: false }), createRoom: vi.fn(), getVoiceToken: vi.fn(), getRoomLog: async (...args: unknown[]) => { log.asked.push(args); return log.load() } }))
vi.mock('../../src/games/social/InteractionStage.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/social/RoomSocialDock.vue', () => ({ __esModule: true, default: { render: () => null } }))

class Socket {
  static all: Socket[] = []
  static readonly OPEN = 1
  readyState = 1; sent: Array<Record<string, any>> = [] // eslint-disable-line @typescript-eslint/no-explicit-any
  onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: (e: { code: number }) => void
  constructor() { Socket.all.push(this) }
  send(text: string) { this.sent.push(JSON.parse(text)) }
  close() { this.readyState = 3 }
  push(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
  of(t: string) { return this.sent.filter((m) => m.t === t) }
}
vi.stubGlobal('WebSocket', Socket)

const seat = (n: number, over: object = {}) => ({ seat: n - 1, id: `g:${n}`, kind: 'human', name: `玩家${n}`, avatar: null, connected: true, autopilot: false, difficulty: 'normal', ...over })
const empty = (n: number) => seat(n, { id: `ai:${n - 1}`, kind: 'empty', name: '', connected: false })
const info = (over: object = {}) => ({ code: 'ABCDEF', kind: 'uno', title: '', status: 'waiting', host: 'g:1', options: {}, round: 0, hasPassword: false, spectators: [], seats: [seat(1), seat(2)], closesAt: Date.now() + 6 * 3600_000, ...over })
const settle = async () => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(1); await nextTick() } }
const button = (label: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label).at(-1)
const text = () => document.body.textContent ?? ''
const welcome = (room: object, over: object = {}) => ({ t: 'welcome', you: 'g:1', room, version: 0, view: null, result: null, chat: [], now: Date.now(), features: ['dedupe'], ...over })
let app: ReturnType<typeof createApp> | null = null

async function enter(room: object = info(), kind = 'uno', over: object = {}) {
  localStorage.setItem('afu_guest_ABCDEF', 'guest')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/games/:kind', name: 'game', component: () => import('../../src/views/games/GamePage.vue') }, { path: '/:any(.*)*', component: { render: () => h('p', '首页') } }] })
  const rooms = await import('../../src/api/rooms')
  vi.mocked(rooms).previewRoom = (async (code: string) => ({ code, kind, hasPassword: false })) as never
  await router.push(`/games/${kind}?room=ABCDEF`)
  const pinia = createPinia(); setActivePinia(pinia)
  app = createApp({ render: () => h(RouterView) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
  const socket = Socket.all[0]!
  socket.onopen?.()
  socket.push(welcome(room, over))
  await settle()
  return socket
}
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); Element.prototype.scrollTo ??= () => {}; log.asked.length = 0; log.load.mockReset().mockRejectedValue(new Error('没有日志')) })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); localStorage.clear(); Socket.all.length = 0; toastState.list.length = 0; vi.useRealTimers() })

describe('等待室', () => {
  it('服务端房规快照不触发回写，省略的字段恢复默认值，房主操作只发一次', async () => {
    const socket = await enter(info({ options: { stack: false, swap: true } }))
    const settings = () => [...document.querySelectorAll('button')].find(b => b.textContent?.startsWith('设置房规'))!
    settings().click(); await settle()
    const swap = () => [...document.querySelectorAll<HTMLButtonElement>('[role="switch"]')].find((b) => b.textContent?.startsWith('7-0 换牌'))!
    expect(swap().getAttribute('aria-checked')).toBe('true')
    socket.push({ t: 'room', room: info({ options: { stack: true } }) }); await settle()
    await vi.advanceTimersByTimeAsync(350)
    expect(swap()).toBeUndefined()
    settings().click(); await settle()
    expect(swap().getAttribute('aria-checked')).toBe('false')
    expect(socket.of('options')).toEqual([])
    swap().click(); await settle()
    expect(socket.of('options')).toEqual([])
    button('就这样')!.click(); await settle()
    expect(socket.of('options')).toMatchObject([{ t: 'options', options: { stack: true, swap: true } }])
    socket.push({ t: 'room', room: info({ options: { stack: true, swap: true } }) }); await settle()
    expect(socket.of('options')).toHaveLength(1)
  })
  it('只在自己玩时有用的房规（行动代号的大模型开关）不列在等待室', async () => {
    await enter(info({ kind: 'codenames', options: {} }), 'codenames')
    ;[...document.querySelectorAll('button')].find(b => b.textContent?.startsWith('设置房规'))!.click(); await settle()
    const listed = [...document.querySelectorAll('[data-option]')].map((e) => (e as HTMLElement).dataset.option)
    expect(listed).toContain('aiSpymaster')
    expect(listed).not.toContain('llm')
  })
  it('屏蔽本桌提示立即生效，恢复后仍按桌限频，已屏蔽的玩家不能摇铃打扰我', async () => {
    const socket = await enter()
    const { desk } = await import('../../src/games/core/keeper')
    const pulse = () => document.querySelector('.bell-pulse')?.textContent
    const ring = async (from = 'g:2') => {
      socket.push({ t: 'relay', ch: 'bell', from, name: '同桌' })
      await settle()
    }
    await ring('g:1')
    expect(pulse()).toBeUndefined()
    await ring()
    expect(pulse()).toContain('同桌')
    button('屏蔽桌铃')!.click()
    await settle()
    expect(pulse()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(10_000)
    await ring()
    expect(pulse()).toBeUndefined()
    button('恢复桌铃')!.click()
    desk.social!.toggleMute('g:2')
    await ring()
    expect(pulse()).toBeUndefined()
    desk.social!.toggleMute('g:2')
    await ring()
    expect(pulse()).toContain('同桌')
    await vi.advanceTimersByTimeAsync(2100)
    await ring()
    expect(pulse()).toBeUndefined()
  })
  it('房主能加座位，加到这款游戏的上限为止；不是房主看不到', async () => {
    const socket = await enter()
    button('加一个座位')!.click()
    expect(socket.of('seat')).toEqual([{ t: 'seat', op: 'resize', size: 3 }])
    socket.push({ t: 'room', room: info({ seats: Array.from({ length: 8 }, (_, i) => (i < 2 ? seat(i + 1) : empty(i + 1))) }) })
    // 座位格是带过场的，收走要等一帧
    const gone = () => vi.waitFor(() => { if (button('加一个座位')) throw new Error('还在') }, { timeout: 2000, interval: 10 })
    await gone()
    socket.push({ t: 'room', room: info() }); await settle()
    expect(button('加一个座位')).toBeDefined()
    socket.push({ t: 'room', room: info({ host: 'g:2' }) })
    await gone()
  })
  it('座位满了才进来的人：说明为什么坐不下', async () => {
    const socket = await enter(info({ host: 'g:2', seats: [seat(2), seat(3)], spectators: [{ id: 'g:1', name: '玩家1', avatar: null }] }))
    expect(text()).toContain('座位满了，先看着。房主加了座位，你就会坐下')
    socket.push({ t: 'room', room: info({ host: 'g:2', seats: [seat(2), empty(2)], spectators: [{ id: 'g:1', name: '玩家1', avatar: null }] }) })
    await settle()
    expect(text()).not.toContain('座位满了')
  })
  it('掉线的朋友点 × 只空出座位；在线的先问一声，确认了才请出去', async () => {
    const socket = await enter(info({ seats: [seat(1), seat(2, { connected: false }), seat(3), seat(4, { id: 'ai:3', kind: 'ai', name: '小麦' })] }))
    button('空出 玩家2 的座位')!.click()
    expect(socket.sent.at(-1)).toEqual({ t: 'seat', op: 'clear', seat: 1 })
    button('移除 AI')!.click()
    expect(socket.sent.at(-1)).toEqual({ t: 'seat', op: 'clear', seat: 3 })
    button('请 玩家3 离开')!.click(); await settle()
    expect(socket.of('kick')).toEqual([])
    button('算了')!.click(); await vi.advanceTimersByTimeAsync(400); await settle()
    expect(socket.of('kick')).toEqual([])
    button('请 玩家3 离开')!.click(); await settle()
    button('请他离开')!.click()
    expect(socket.of('kick')).toEqual([{ t: 'kick', member: 'g:3' }])
  })
  it('断着线：有横幅，按钮先停用；连上就恢复', async () => {
    const socket = await enter()
    expect(text()).not.toContain('线断了')
    socket.onclose?.({ code: 1006 }); await settle()
    expect(text()).toContain('线断了')
    for (const name of ['开始', '改为观战', '加一个座位']) expect(button(name)!.disabled, name).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    const next = Socket.all[1]!
    next.onopen?.(); next.push(welcome(info())); await settle()
    expect(text()).not.toContain('线断了')
    expect(button('开始')!.disabled).toBe(false)
  })
  it('点「开始」时线正好断了：重新连上就放开按钮，不会一直转圈', async () => {
    const socket = await enter()
    button('开始')!.click(); await settle()
    expect(socket.of('start')).toHaveLength(1)
    expect(button('开始')!.getAttribute('aria-busy')).toBe('true')
    socket.onclose?.({ code: 1006 })
    await vi.advanceTimersByTimeAsync(2000)
    const next = Socket.all[1]!
    next.onopen?.(); next.push(welcome(info())); await settle()
    expect(button('开始')!.disabled).toBe(false)
  })
  it('连接已经在关、消息根本发不出去：马上说一声，按钮不锁住', async () => {
    const socket = await enter()
    socket.readyState = 2
    button('开始')!.click(); await settle()
    expect(toastState.list.map((t) => t.text).join()).toContain('网络断了')
    expect(button('开始')!.disabled).toBe(false)
  })
  it('服务端问「在吗」：马上应一声', async () => {
    const socket = await enter()
    expect(socket.sent[0]).toMatchObject({ t: 'hello', features: ['probe'] })
    const n = socket.of('ping').length
    socket.push({ t: 'probe' })
    expect(socket.of('ping')).toHaveLength(n + 1)
  })
})

const board = (over: object = {}) => ({ board: Array(225).fill(0), moves: [], line: [], turn: 0, black: 0, winner: null, draw: false, undo: true, solo: false, ...over })
async function finished(room: object = {}) {
  const socket = await enter(info({ kind: 'gomoku', status: 'playing', round: 1, ...room }), 'gomoku', { view: { state: board() }, version: 1 })
  socket.push({ t: 'state', version: 2, view: { state: board({ winner: 1 }), events: [] }, result: { winners: [1] }, round: 1, ack: null })
  socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'finished', round: 1, ...room }) })
  await vi.waitFor(() => { if (!button('复盘')) throw new Error('还没结算') }, { timeout: 8000, interval: 20 })
  return socket
}
describe('再来一局', () => {
  it('人都在：点一下就开，中间不闪回等待室；新局面到了接着打', async () => {
    const socket = await finished()
    button('再来一局')!.click(); await settle()
    expect(socket.of('lobby')).toEqual([])
    expect(socket.of('start')).toMatchObject([{ t: 'start', size: 2 }])
    socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'playing', round: 2 }) }); await settle()
    expect(text()).toContain('重新发牌')
    expect(text()).not.toContain('邀请函')
    expect(document.querySelector('.bill')).toBeNull()
    socket.push({ t: 'state', version: 1, view: { state: board({ turn: 1 }), events: [] }, result: null, round: 2, ack: null }); await settle()
    expect(text()).not.toContain('重新发牌')
    expect(document.querySelector('.stage')).toBeTruthy()
    await vi.advanceTimersByTimeAsync(3000); await settle()
    expect(document.querySelector('.bill')).toBeNull()
  })
  it('有人不在：先回等待室；想换人换房规的，也能直接回去', async () => {
    const away = await finished({ seats: [seat(1), seat(2, { connected: false })] })
    button('再来一局')!.click(); await settle()
    expect(away.of('start')).toEqual([])
    expect(away.of('lobby')).toHaveLength(1)
    app!.unmount(); app = null; document.body.replaceChildren(); Socket.all.length = 0
    const here = await finished()
    button('回等待室')!.click(); await settle()
    expect(here.of('lobby')).toHaveLength(1)
  })
  it('连点两下只开一局；新局面一直没到时也能离开', async () => {
    const socket = await finished()
    button('再来一局')!.click(); button('再来一局')?.click(); await settle()
    expect(socket.of('start')).toHaveLength(1)
    socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'playing', round: 2 }) }); await settle()
    socket.onclose?.({ code: 1006 }); await settle()
    expect(text()).toContain('线断了')
    const { useUiStore } = await import('../../src/stores/ui'), ui = useUiStore()
    expect(ui.immersive).toBe(true)
    button('离开房间')!.click(); await settle()
    expect(text()).toContain('首页')
    expect(ui.immersive).toBe(false) // 不放回来的话，全站的顶栏和底栏都不见了
  })
  it('等新局面时房间被解散、或者房主回了等待室：顶栏底栏照样放回来', async () => {
    const { useUiStore } = await import('../../src/stores/ui')
    for (const end of [{ t: 'closed', reason: 'dissolved', message: '散了' }, { t: 'room', room: info({ kind: 'gomoku', status: 'waiting', round: 2 }) }]) {
      const socket = await finished()
      socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'playing', round: 2 }) }); await settle()
      expect(useUiStore().immersive).toBe(true)
      socket.push(end); await settle()
      expect(useUiStore().immersive).toBe(false)
      app!.unmount(); app = null; document.body.replaceChildren(); Socket.all.length = 0
    }
  })
  it('看结果时刷新过的人：房主直接再开一局，同样不闪回等待室', async () => {
    const socket = await enter(info({ kind: 'gomoku', status: 'finished', round: 1 }), 'gomoku', { view: { state: board({ winner: 1 }) }, result: { winners: [1] }, version: 2 })
    socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'playing', round: 2 }) }); await settle()
    expect(text()).toContain('重新发牌')
    expect(text()).not.toContain('邀请函')
  })
  const record = { options: { first: 'host' }, seed: 1, log: [{ seat: 0, action: { type: 'place', at: 112 }, rand: 0, now: 1000 }] }
  it('新一局发牌后，上一局迟到的日志不会再打开复盘', async () => {
    const socket = await finished()
    let ready!: (value: object) => void
    log.load.mockImplementationOnce(() => new Promise((resolve) => { ready = resolve }))
    button('复盘')!.click(); await settle()
    socket.push({ t: 'room', room: info({ kind: 'gomoku', status: 'playing', round: 2 }) }); await settle()
    socket.push({ t: 'state', version: 1, view: { state: board(), events: [] }, result: null, round: 2, ack: null })
    await settle()
    ready(record); await settle()
    expect(document.querySelector('.stage')).toBeTruthy()
    expect(document.querySelector('.replay')).toBeNull()
    expect(toastState.list.map((t) => t.text)).not.toContain('复盘加载失败')
  })
  it('自动复盘切后台停在原步，回前台继续', async () => {
    await finished()
    log.load.mockResolvedValueOnce(record)
    button('复盘')!.click(); await settle()
    button('自动播放')!.click(); await settle()
    const step = () => document.querySelector<HTMLInputElement>('[aria-label="复盘进度"]')?.value
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(2100)
      expect(step()).toBe('0')
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(750)
      expect(step()).toBe('1')
    } finally { hidden.mockRestore() }
  })
  it('游客看复盘：带上自己进房用的凭证', async () => {
    await finished()
    button('复盘')!.click(); await settle()
    expect(log.asked).toEqual([['ABCDEF', 'guest']])
  })
})

it('对局中能发邀请；自己带界面的那几款和单机没有这个按钮', async () => {
  const writeText = vi.fn(async (_: string) => {})
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  await enter(info({ kind: 'gomoku', status: 'playing', round: 1 }), 'gomoku', { view: { state: board() }, version: 1 })
  document.querySelector<HTMLButtonElement>('[title="更多"]')!.click(); await settle()
  button('邀请朋友')!.click(); await settle()
  expect(writeText.mock.calls[0]![0]).toContain('/games/gomoku?room=ABCDEF')
})
