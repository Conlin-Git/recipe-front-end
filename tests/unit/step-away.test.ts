// @vitest-environment jsdom
/** 暂时离开：换到别的页面人还坐在桌上，连接和语音不断；轮到我先喊我，一分钟没回来才请 AI；和「不玩了」、掉线、切出去分得清。用假的 WebSocket，不连服务器、不碰麦克风。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createRouter, createWebHistory, RouterView, type Router } from 'vue-router'
import { toastState } from '../../src/composables/useToast'
import { awayTable } from '../../src/games/core/away'
import { lostTable } from '../../src/games/core/comeback'
import { lendMic } from '../../src/games/core/micLoan'

/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
type Any = any
const wide = vi.hoisted(() => ({ on: false }))
const net = vi.hoisted(() => ({ room: { status: 'playing' } as object | null, voices: [] as unknown[] }))
vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' || (wide.on && q.includes('1080px')), addEventListener: () => {}, removeEventListener: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {}, audioContext: () => ({}) }))
vi.mock('../../src/api/rooms', async () => {
  const { ApiError } = await vi.importActual<typeof import('../../src/api/request')>('../../src/api/request')
  return { previewRoom: async (code: string) => { if (!net.room) throw new ApiError(404, '房间不存在或已过期'); return { code, kind: 'gomoku', hasPassword: false, ...net.room } }, createRoom: vi.fn(), getVoiceToken: vi.fn(), getLeaderboard: vi.fn(async () => ({ items: [], me: null, modes: ['solo'], metric: 'score', unit: '' })) }
})
vi.mock('../../src/games/core/ai', () => ({ computeAi: vi.fn(async (_kind: string, view: { board: number[] }) => ({ type: 'place', at: view.board.findIndex((v) => !v) })) }))
vi.mock('../../src/games/social/InteractionStage.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/social/RoomSocialDock.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/core/voice', async () => {
  const { reactive } = await import('vue')
  return { VoiceRoom: class {
    state = reactive({ phase: 'on', muted: false, allowed: true, ptt: false, holding: false, retrying: false, opening: false, speaking: false, quality: 3, denoise: true })
    peers = new Map(); available = true; live = true; isHost = false; seated = true; gone = false; lent = 0; joined = 0
    constructor() { net.voices.push(this) }
    dispose() { this.gone = true } setBlocked() {} silenced() { return false } hold() {} leave() {} join() { this.joined++ } lend() { this.lent++; return () => { this.lent-- } }
  } }
})

class Socket {
  static all: Socket[] = []
  static readonly OPEN = 1
  readyState = 1; sent: Array<Record<string, unknown>> = []
  onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: (e: { code: number }) => void
  constructor() { Socket.all.push(this) }
  send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.t === 'ping') queueMicrotask(() => this.push({ t: 'pong', now: Date.now() })) }
  close() { this.readyState = 3 }
  push(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
  /** 除了心跳、语音打招呼以外发出去的 */
  get said() { return this.sent.filter((m) => !['hello', 'ping', 'relay'].includes(m.t as string)) }
}
vi.stubGlobal('WebSocket', Socket)

const seat = (n: number, over: object = {}) => ({ seat: n - 1, id: `g:${n}`, kind: 'human', name: `玩家${n}`, avatar: null, connected: true, autopilot: false, difficulty: 'normal', away: null, ...over })
const info = (over: object = {}) => ({ code: 'ABCDEF', kind: 'gomoku', title: '五子棋', status: 'playing', host: 'g:2', options: {}, round: 1, hasPassword: false, spectators: [], voice: { enabled: true, open: false, muted: [] }, seats: [seat(1), seat(2)], closesAt: Date.now() + 6 * 3600_000, ...over })
const board = (turn: number, moves = 0) => ({ board: Array.from({ length: 225 }, (_, i) => (i < moves ? (i % 2) + 1 : 0)), moves: Array.from({ length: moves }, (_, i) => i), line: [], turn, black: 0, winner: null, draw: false, undo: true, solo: false })
const settle = async (ms = 1) => { await vi.advanceTimersByTimeAsync(ms); for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(1); await nextTick() } }
const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const one = (s: string, text = '') => { const el = all(s).find((e) => e.textContent!.includes(text)); if (!el) throw new Error(`没有 ${s} ${text}`); return el }
const tap = async (s: string, text = '') => { one(s, text).click(); await settle() }
const token = () => document.querySelector('.token')?.textContent ?? ''
let app: ReturnType<typeof createApp> | null = null, router: Router

/** seek：外壳发现本机有没打完的记录，把小牌先挂上 */
async function site(path: string, seek = false) {
  app?.unmount()
  router = createRouter({ history: createWebHistory(), routes: [{ path: '/games/:kind', name: 'game', component: () => import('../../src/views/games/GamePage.vue') }, { path: '/:any(.*)*', component: { render: () => h('p', { class: 'page' }, router.currentRoute.value.path) } }] })
  await router.push(path)
  const { default: ReturnToken } = await import('../../src/components/games/ReturnToken.vue')
  const pinia = createPinia(); setActivePinia(pinia)
  app = createApp({ render: () => [h(RouterView), awayTable.value || lostTable.value || seek ? h(ReturnToken) : null] })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
}
const welcome = (socket: Socket, room: object, turn = 1, features = ['dedupe', 'away']) => socket.push({ t: 'welcome', you: 'g:1', room, version: 1, view: { state: board(turn), events: [] }, result: null, chat: [], now: Date.now(), features })
async function sit({ room = info(), turn = 1, features = ['dedupe', 'away'] } = {}) {
  localStorage.setItem('afu_guest_ABCDEF', 'guest')
  await site('/games/gomoku?room=ABCDEF')
  await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
  const socket = Socket.all[0]!
  socket.onopen?.()
  welcome(socket, room, turn, features)
  await vi.waitFor(() => one('[aria-label="离开对局"]'), { timeout: 8000, interval: 5 })
  await settle()
  return socket
}
const state = (socket: Socket, turn: number, moves: number, result: object | null = null) => socket.push({ t: 'state', version: moves + 1, view: { state: board(turn, moves), events: [] }, result, round: 1, ack: null })
async function stepOut(why = '') { await tap('[aria-label="离开对局"]'); if (why) await tap('.whys button', why); await tap('.choice.stay'); await settle(30) }

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); Element.prototype.scrollTo ??= () => {}; history.replaceState(null, '', '/') })
afterEach(async () => {
  const { clearDesk } = await import('../../src/games/core/keeper')
  clearDesk(); lostTable.value = null
  app?.unmount(); app = null; document.body.replaceChildren(); localStorage.clear(); Socket.all.length = 0; net.voices.length = 0; net.room = { status: 'playing' }; toastState.list.length = 0; vi.useRealTimers()
})

describe('联机：暂时离开', () => {
  it('保留连接回首页只在本机摇铃，回桌保留屏蔽，连点或摇一摇共用冷却', async () => {
    const socket = await sit()
    const { ringBell, tableBell } = await import('../../src/composables/useDinnerBell')
    const bell = tableBell.value
    const sent = () => socket.sent.filter((m) => m.t === 'relay' && m.ch === 'bell')
    await tap('[title="更多"]')
    await tap('.more-groups button', '屏蔽桌铃')
    expect(bell?.muted).toBe(true)
    await tap('[aria-label="关闭"]')
    await stepOut()
    expect(tableBell.value).toBeNull()
    ringBell(null)
    socket.push({ t: 'relay', ch: 'bell', from: 'g:2', name: '同桌' })
    await settle(1200)
    expect(sent()).toHaveLength(0)
    expect(document.querySelector('.bell-pulse')).toBeNull()
    await tap('.token .coin'); await settle(30)
    expect(tableBell.value).toBe(bell)
    expect(bell?.muted).toBe(true)
    await tap('[title="更多"]')
    await tap('.more-groups button', '恢复桌铃')
    await tap('.more-groups button', '摇铃提醒')
    ringBell(null)
    await settle(4000)
    ringBell(null)
    expect(sent()).toHaveLength(1)
    await settle(26_000)
    ringBell(null)
    expect(sent()).toHaveLength(2)
  })
  it('点离开先问；选暂时离开后人在客厅，连接和语音都没断，同桌知道他去倒水了', async () => {
    const socket = await sit()
    await tap('[aria-label="离开对局"]')
    expect(router.currentRoute.value.path).toBe('/games/gomoku')
    expect(one('[role=dialog]').textContent).toContain('暂时离开，还是不玩了？')
    await tap('.whys button', '倒杯水'); await tap('.choice.stay'); await settle(30)
    expect(router.currentRoute.value.path).toBe('/')
    expect([socket.readyState, Socket.all.length, (net.voices[0] as { gone: boolean }).gone]).toEqual([1, 1, false])
    expect(socket.said).toEqual([{ t: 'away', on: true, why: 'water' }])
    expect(token()).toContain('座位和语音都留着')
    expect(document.querySelector('.token .mic')).not.toBeNull()
  })
  it('按返回、去别的页面也先问，选好后去原来想去的地方', async () => {
    const socket = await sit()
    await router.push('/kitchen'); await settle()
    expect(router.currentRoute.value.path).toBe('/games/gomoku')
    expect(one('.choice.stay').textContent).toContain('去厨房')
    expect(one('.whys [aria-pressed="true"]').textContent).toBe('看菜谱')
    await tap('.choice.stay'); await settle(30)
    expect(router.currentRoute.value.path).toBe('/kitchen')
    expect(socket.said).toEqual([{ t: 'away', on: true, why: 'recipe' }])
  })
  it('要去的页面下载得很慢：等它下完再走，照样是暂时离开，不会变成断线', async () => {
    const socket = await sit()
    let ready = () => {}
    router.addRoute({ path: '/slow', component: () => new Promise((r) => { ready = () => r({ render: () => h('p', '慢页面') } as never) }) })
    await router.isReady(); void router.push('/slow'); await settle()
    await tap('.choice.stay'); await settle(5000)
    expect([router.currentRoute.value.path, socket.said]).toEqual(['/games/gomoku', []])
    ready(); await settle(50)
    expect([router.currentRoute.value.path, socket.readyState, socket.said]).toEqual(['/slow', 1, [{ t: 'away', on: true, why: '' }]])
  })
  it('没走成（页面没下载下来、要先登录）：还在桌上，什么都没断，下次照样问', async () => {
    const socket = await sit()
    router.addRoute({ path: '/broken', component: () => Promise.reject(new Error('下载失败')) })
    const off = router.beforeEach((to) => (to.path === '/login-first' ? false : undefined))
    for (const path of ['/broken', '/login-first']) {
      void router.push(path).catch(() => {}); await settle()
      if (path === '/broken') { await tap('.choice.stay'); await settle(50) }
      expect([router.currentRoute.value.path, socket.said, socket.readyState]).toEqual(['/games/gomoku', [], 1])
    }
    off()
    await router.push('/kitchen'); await settle()
    expect(document.querySelector('.choice.stay')).not.toBeNull()
  })
  it.each([['先问再走', false], ['勾过别再问', true]])('手机返回手势（%s）：退回来的那一页，桌子留着，再前进就是回桌', async (_, quiet) => {
    const socket = await sit()
    // sit 是直接打开对局页的：先去大厅再进来，历史里才有东西可退
    const { desk } = await import('../../src/games/core/keeper'); desk.noAsk = true
    await router.push('/games'); await settle(30)
    await router.push('/games/gomoku?room=ABCDEF'); await settle(30)
    desk.noAsk = quiet; socket.sent.length = 0
    history.back(); await settle(120)
    if (!quiet) { expect(router.currentRoute.value.path).toBe('/games/gomoku'); await tap('.choice.stay'); await settle(120) }
    expect([router.currentRoute.value.path, socket.readyState, socket.said]).toEqual(['/games', 1, [{ t: 'away', on: true, why: '' }]])
    history.forward(); await settle(120)
    expect([router.currentRoute.value.path, awayTable.value, socket.said.at(-1)]).toEqual(['/games/gomoku', null, { t: 'away', on: false }])
  })
  it('继续玩：什么都不发生', async () => {
    const socket = await sit()
    await tap('[aria-label="离开对局"]'); await tap('.foot button', '继续玩'); await settle(300)
    expect([router.currentRoute.value.path, socket.said, document.querySelector('[role=dialog]')]).toEqual(['/games/gomoku', [], null])
  })
  it('勾了别再问：下次直接算暂时离开', async () => {
    const socket = await sit()
    await tap('[aria-label="离开对局"]')
    ;(one('.foot input') as HTMLInputElement).click()
    await tap('.choice.stay'); await settle(30)
    await tap('.token .coin'); await settle(30)
    await router.push('/study'); await settle(30)
    expect(router.currentRoute.value.path).toBe('/study')
    expect(socket.said.map((m) => m.on)).toEqual([true, false, true])
  })
  it('轮到我：小牌弹出来倒计时；满一分钟才请 AI，回桌马上收回', async () => {
    const socket = await sit()
    await stepOut()
    await settle(6000)
    expect(document.querySelector('.token')!.classList.contains('tuck')).toBe(true)
    state(socket, 0, 1); await settle(600)
    expect(token()).toMatch(/轮到你了(60|59) 秒后 AI 先替你打/)
    expect(document.title).toContain('轮到你了')
    await settle(58_000)
    expect(socket.said.filter((m) => m.t === 'seat')).toEqual([])
    await settle(2500)
    expect(socket.said.at(-1)).toEqual({ t: 'seat', op: 'autopilot', seat: 0, on: true })
    socket.push({ t: 'room', room: info({ seats: [seat(1, { autopilot: true }), seat(2)] }) })
    state(socket, 1, 2); await settle()
    expect(token()).toContain('已经替了 1 手')
    state(socket, 0, 3); await settle(70_000) // 接手后一直替，不会每轮都让大家再等一分钟
    expect(socket.said.filter((m) => m.t === 'seat')).toHaveLength(1)
    await tap('.token .coin'); await settle(30)
    expect(router.currentRoute.value.fullPath).toBe('/games/gomoku?room=ABCDEF')
    expect(socket.said.slice(-2)).toEqual([{ t: 'away', on: false }, { t: 'seat', op: 'autopilot', seat: 0, on: false }])
    expect(one('.recap').textContent).toMatch(/离开了 .*桌上走了 3 手.*AI 替你走了 1 手/)
    expect(Socket.all).toHaveLength(1)
  })
  it('赶在一分钟内回来：不请 AI', async () => {
    const socket = await sit({ turn: 0 })
    await stepOut(); await settle(40_000)
    await tap('.token .coin'); await settle(60_000)
    expect(socket.said.some((m) => m.t === 'seat')).toBe(false)
  })
  it('桌上没有别人在等：多久都不请 AI', async () => {
    const socket = await sit({ turn: 0, room: info({ seats: [seat(1), seat(2, { kind: 'ai', id: 'ai:1' })] }) })
    await stepOut(); await settle(200_000)
    expect(socket.said.some((m) => m.t === 'seat')).toBe(false)
    expect(token()).toContain('不急')
  })
  it('离开期间网络重连：重新报一次离开，AI 接着替', async () => {
    const socket = await sit({ turn: 0 })
    await stepOut('接电话'); await settle(61_000)
    socket.push({ t: 'room', room: info({ seats: [seat(1, { autopilot: true }), seat(2)] }) }); await settle()
    socket.onclose?.({ code: 1006 }); await settle(1500)
    expect(token()).toContain('线断了')
    const next = Socket.all[1]!
    next.onopen?.(); welcome(next, info(), 0); await settle()
    expect(next.said).toEqual([{ t: 'seat', op: 'autopilot', seat: 0, on: true }, { t: 'away', on: true, why: 'phone' }])
  })
  it('AI 替了十分钟还没回来：先问，再过一分钟没应就真的离开；点「再等我会儿」重新算', async () => {
    const socket = await sit({ turn: 0 })
    await stepOut(); await settle(61_000)
    socket.push({ t: 'room', room: info({ seats: [seat(1, { autopilot: true }), seat(2)] }) })
    await settle(600_000)
    expect(token()).toContain('还回来吗')
    await tap('.token button', '再等我会儿'); await settle(120_000)
    expect(awayTable.value).not.toBeNull()
    await settle(545_000)
    expect(socket.said.at(-1)).toEqual({ t: 'leave' })
    expect([awayTable.value, socket.readyState, (net.voices[0] as { gone: boolean }).gone]).toEqual([null, 3, true])
  })
  it('不玩了：告诉服务端、挂断语音，没有小牌', async () => {
    const socket = await sit()
    await router.push('/kitchen'); await settle()
    await tap('.choice.bye'); await settle(30)
    expect([router.currentRoute.value.path, socket.said, socket.readyState]).toEqual(['/kitchen', [{ t: 'leave' }], 3])
    expect([(net.voices[0] as { gone: boolean }).gone, awayTable.value, token()]).toEqual([true, null, ''])
  })
  it('人在别的页面时房间解散、被请出去：说明原因，不把他拽走', async () => {
    const socket = await sit()
    await stepOut()
    await router.push('/kitchen'); await settle()
    socket.push({ t: 'closed', reason: 'dissolved', message: '玩家2解散了房间' }); await settle()
    expect([router.currentRoute.value.path, awayTable.value, toastState.list.map((t) => t.text)]).toEqual(['/kitchen', null, ['玩家2解散了房间']])
  })
  it('在另一个窗口打开了这一桌：小牌收掉，说一声', async () => {
    const socket = await sit()
    await stepOut()
    socket.push({ t: 'replaced' }); socket.onclose?.({ code: 4001 }); await settle()
    expect([awayTable.value, toastState.list.at(-1)?.text]).toEqual([null, '已在另一个窗口打开这个房间'])
  })
  it('旧后端不认识暂时离开：不发它听不懂的消息，座位照样留着、照样会请 AI', async () => {
    const socket = await sit({ turn: 0, features: ['dedupe'] })
    await stepOut(); await settle(61_000)
    expect(socket.said).toEqual([{ t: 'seat', op: 'autopilot', seat: 0, on: true }])
  })
  it('同桌喊我：小牌弹出来写着是谁', async () => {
    const socket = await sit()
    await stepOut(); await settle(6000)
    socket.push({ t: 'relay', ch: 'nudge', from: 'g:2', name: '玩家2', data: 1 }); await settle()
    expect(token()).toContain('玩家2喊你回来')
    await settle(7000)
    expect(document.querySelector('.token')!.classList.contains('tuck')).toBe(true)
  })
  it('录语音便条要用麦克风：房间语音让一让', async () => {
    await sit()
    const voice = net.voices[0] as { lent: number }, giveBack = lendMic.value!()
    expect(voice.lent).toBe(1); giveBack(); expect(voice.lent).toBe(0)
  })
})

describe('同一时间只留一桌', () => {
  it('想开别的桌先问；选离开那桌才放行，并且真的离开', async () => {
    const socket = await sit()
    await stepOut(); await router.push('/games'); await settle()
    await router.push('/games/uno'); await settle()
    expect(router.currentRoute.value.path).toBe('/games')
    expect(one('[role=dialog]').textContent).toContain('你还有一桌没打完')
    await tap('.sure button', '离开那桌，去UNO'); await settle(50)
    expect([router.currentRoute.value.path, socket.said.at(-1), awayTable.value]).toEqual(['/games/uno', { t: 'leave' }, null])
  })
  it('从大厅点同一款游戏就是回去；从桌上直接去别的桌，没有暂时离开可选', async () => {
    const socket = await sit()
    await stepOut(); await router.push('/games/gomoku'); await settle(30)
    expect([router.currentRoute.value.fullPath, awayTable.value]).toEqual(['/games/gomoku?room=ABCDEF', null])
    await router.push('/games/uno'); await settle()
    expect(document.querySelector('.choice.stay')).toBeNull()
    expect(one('[role=dialog]').textContent).toContain('同一时间只能留一桌')
    await tap('.choice.bye'); await settle(50)
    expect([router.currentRoute.value.path, socket.said.at(-1)]).toEqual(['/games/uno', { t: 'leave' }])
  })
})

describe('切到后台', () => {
  const hide = async (on: boolean) => { Object.defineProperty(document, 'hidden', { configurable: true, value: on }); document.dispatchEvent(new Event('visibilitychange')); await settle() }
  afterEach(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }) })
  it('手机上切走马上告诉同桌是切出去了，回来就取消；等太久同样请 AI', async () => {
    const socket = await sit({ turn: 0 })
    await hide(true)
    expect(socket.said).toEqual([{ t: 'away', on: true, why: 'bg' }])
    await settle(61_000)
    expect(socket.said.at(-1)).toMatchObject({ op: 'autopilot', on: true })
    await hide(false)
    expect(socket.said.slice(-2)).toEqual([{ t: 'away', on: false }, { t: 'seat', op: 'autopilot', seat: 0, on: false }])
  })
  it('等待室里切去微信发邀请链接：不算切出去', async () => {
    localStorage.setItem('afu_guest_ABCDEF', 'guest')
    await site('/games/gomoku?room=ABCDEF')
    await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
    const socket = Socket.all[0]!
    socket.onopen?.(); socket.push({ t: 'welcome', you: 'g:1', room: info({ status: 'waiting' }), version: 0, view: null, result: null, chat: [], now: Date.now(), features: ['away'] }); await settle()
    await hide(true); await settle(61_000)
    expect(socket.said).toEqual([])
  })
})

describe('刷新以后找回那一桌', () => {
  const mark = (over: object = {}) => localStorage.setItem('fz_table', JSON.stringify({ code: 'ABCDEF', kind: 'gomoku', who: 'guest', voice: true, at: Date.now() - 3000, open: false, ...over }))
  const look = async () => { const { lookBack } = await import('../../src/games/core/comeback'); await site('/'); void lookBack(router); await settle(50) }
  it('对局中一直记着；关页面时标上关了；打完就擦掉', async () => {
    const socket = await sit()
    await settle(5100)
    const read = () => JSON.parse(localStorage.getItem('fz_table') ?? 'null')
    expect(read()).toMatchObject({ code: 'ABCDEF', kind: 'gomoku', open: true, voice: true })
    dispatchEvent(new Event('pagehide')); expect(read()).toMatchObject({ open: false })
    dispatchEvent(new Event('pageshow'))
    state(socket, 0, 9, { winners: [1] }); await settle()
    expect(read()).toBeNull()
  })
  it('首页给出小牌，点一下回去，语音一起接上', async () => {
    localStorage.setItem('afu_guest_ABCDEF', 'guest'); mark()
    await look()
    expect(token()).toContain('五子棋还在等你')
    await tap('.token button', '回桌'); await settle(30)
    await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
    Socket.all[0]!.onopen?.(); welcome(Socket.all[0]!, info()); await settle(30)
    expect([(net.voices[0] as { joined: number }).joined, lostTable.value]).toEqual([1, null])
  })
  it.each([['房间已经没了', {}, null], ['已经打完了', {}, { status: 'finished' }], ['别人登录时留下的', { who: '7' }, { status: 'playing' }], ['太久以前的', { at: Date.now() - 7 * 3600_000 }, { status: 'playing' }]])('%s：不提示', async (_, over, room) => {
    localStorage.setItem('afu_guest_ABCDEF', 'guest'); mark(over); net.room = room
    await look()
    expect(lostTable.value).toBeNull()
  })
  it('另一个窗口还开着那一桌：不提示，免得点过去把那边顶下线；那边没动静了才提示', async () => {
    localStorage.setItem('afu_guest_ABCDEF', 'guest'); mark({ open: true, at: Date.now() - 1000 })
    await look()
    expect(lostTable.value).toBeNull()
    mark({ open: true, at: Date.now() }) // 那边又记了一笔
    await settle(14_000)
    expect(lostTable.value).toBeNull()
    await look(); await settle(14_000)
    expect(lostTable.value).toMatchObject({ name: '五子棋', online: true })
  })
})

describe('等待室：关掉网页去发邀请，再打开网站', () => {
  const read = () => JSON.parse(localStorage.getItem('fz_table') ?? 'null')
  const waiting = (over: object = {}) => info({ status: 'waiting', round: 0, host: 'g:1', seats: [seat(1), seat(2, { kind: 'empty', id: 'ai:1', name: '' })], ...over })
  /** 开好桌、在等待室里 */
  async function lobby(room = waiting()) {
    localStorage.setItem('afu_guest_ABCDEF', 'guest'); net.room = { status: 'waiting' }
    await site('/games/gomoku?room=ABCDEF', true)
    await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
    const socket = Socket.all[0]!
    socket.onopen?.(); socket.push({ t: 'welcome', you: 'g:1', room, version: 0, view: null, result: null, chat: [], now: Date.now(), features: ['away'] })
    await vi.waitFor(() => one('button', '离开房间'), { timeout: 8000, interval: 5 })
    return socket
  }
  /** 关掉网页，过一会儿重新打开首页。模拟关网页：页面说完再见就没了，不会走站内离开那一套 */
  async function reopen(later: number) {
    dispatchEvent(new Event('pagehide'))
    const kept = localStorage.getItem('fz_table')
    await site('/')
    if (kept) localStorage.setItem('fz_table', kept); else localStorage.removeItem('fz_table')
    lostTable.value = null; Socket.all.length = 0
    vi.setSystemTime(Date.now() + later)
    await site('/', true); await settle(50)
  }
  it('首页弹出小牌，写着还留几分钟；点一下回到原来的房间', async () => {
    await lobby(); await reopen(3 * 60_000)
    expect(token()).toContain('五子棋的房间还开着'); expect(token()).toContain('还留 7 分钟')
    await tap('.token button', '回房间')
    await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
    expect(router.currentRoute.value.fullPath).toBe('/games/gomoku?room=ABCDEF')
    expect(lostTable.value).toBeNull()
  })
  it('房间已经关了：不提示，记录也擦掉', async () => {
    await lobby(); net.room = null; await reopen(11 * 60_000)
    expect([lostTable.value, read()]).toEqual([null, null])
  })
  it('房主自己改成观战也算；只是来看的人不提示', async () => {
    const watching = { seats: [seat(2)], spectators: [{ id: 'g:1', name: '我', avatar: null }] }
    const socket = await lobby(waiting(watching))
    expect(read()).toMatchObject({ code: 'ABCDEF' })
    socket.push({ t: 'room', room: waiting({ ...watching, host: 'g:2' }) }); await settle()
    expect(read()).toBeNull()
  })
  it('没关网页，只是去了别的页面：一样给小牌', async () => {
    await lobby(); await router.push('/kitchen'); await settle(50)
    expect(token()).toContain('五子棋的房间还开着')
  })
  it('自己点了离开、房间解散、被请出去：都不再提', async () => {
    await lobby(); await tap('button', '离开房间'); await settle(50)
    expect([read(), lostTable.value]).toEqual([null, null])
    for (const last of [{ t: 'closed', reason: 'dissolved', message: '房主解散了房间' }, { t: 'kicked' }]) {
      Socket.all.length = 0
      const socket = await lobby()
      expect(read()).not.toBeNull()
      socket.push(last); await settle(50)
      dispatchEvent(new Event('pagehide'))
      expect(read()).toBeNull()
    }
  })
  it('小牌一直没点：到点房间关了就收掉；朋友在里面就留着，他们开局了换个说法', async () => {
    const coin = () => document.querySelector('.coin')?.getAttribute('aria-label') ?? '' // 手机上过几秒就贴边，只剩圆牌
    await lobby(); await reopen(9.5 * 60_000)
    expect(token()).toContain('还留 1 分钟')
    await settle(35_000); expect(coin()).toContain('五子棋的房间还开着') // 有朋友在，过了十分钟也没关
    net.room = { status: 'playing' }; await settle(60_000); expect(coin()).toContain('五子棋还在等你')
    lostTable.value = null; Socket.all.length = 0
    await lobby(); await reopen(0)
    net.room = null; await settle(9 * 60_000); expect(coin()).toContain('五子棋的房间还开着')
    await settle(65_000); expect([coin(), read()]).toEqual(['', null])
  })
  it('过了十分钟才打开，朋友还在里面：照样能回去，不再报分钟数', async () => {
    await lobby(); await reopen(25 * 60_000)
    expect(token()).toContain('回去接着等朋友')
  })
  it('点「不玩了」：说清楚房间不会马上关，之后不再提', async () => {
    await lobby(); await reopen(0)
    await tap('.token button', '不玩了')
    expect(document.body.textContent).toContain('没人在的话过一阵自己收起来')
    await tap('.sure button', '不玩了')
    expect([read(), lostTable.value]).toEqual([null, null])
  })
})

const token24h = `x.${btoa(JSON.stringify({ sub: '7', exp: 4102444800 }))}.x`
describe('单机', () => {
  async function solo() {
    localStorage.setItem('recipe_token', token24h)
    await site('/games/gomoku')
    await vi.waitFor(() => one('button', '开始'), { timeout: 8000, interval: 5 })
    await settle()
    one('.form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await settle(20)
    await vi.waitFor(() => one('[aria-label="离开对局"]'), { timeout: 8000, interval: 5 })
    const { desk } = await import('../../src/games/core/keeper')
    return desk.session as import('../../src/games/core/session').LocalSession
  }
  const steps = () => (JSON.parse(localStorage.getItem('fz_solo') ?? '[]') as Array<{ replay: { log: unknown[] } }>)[0]?.replay.log.length ?? 0
  async function play(session: Awaited<ReturnType<typeof solo>>) { if (!session.isMyTurn) await settle(900); session.dispatch({ type: 'place', at: 112 }); await settle() }
  it('暂时离开整桌停住，回来接着走；进度一直存着', async () => {
    const session = await solo()
    await play(session)
    const log = session.replay.log.length
    expect(steps()).toBe(log)
    await stepOut(); await settle(5000)
    expect([session.replay.log.length, awayTable.value?.online]).toEqual([log, false])
    expect(token()).toContain('五子棋先停着')
    await tap('.token .coin'); await settle(1000)
    expect(session.replay.log.length).toBe(log + 1)
  })
  it('关掉再来：开局页能接着打，悔棋也还能用；不要了就清掉', async () => {
    const first = await solo()
    await play(first); await settle(900)
    const before = JSON.stringify(first.state), log = first.replay.log.length
    app!.unmount(); app = null; document.body.replaceChildren()
    await site('/games/gomoku')
    await vi.waitFor(() => one('.saved', `停在第 ${log} 手`), { timeout: 8000, interval: 5 })
    await tap('.saved button', '接着打')
    const { desk } = await import('../../src/games/core/keeper'), again = desk.session as typeof first
    expect(JSON.stringify(again.state)).toBe(before)
    expect(again.canUndo).toBe(true)
    await tap('[aria-label="离开对局"]'); await tap('.choice.bye'); await settle(30)
    expect([localStorage.getItem('fz_solo'), document.querySelector('.saved')]).toEqual([null, null])
  })
  it('规则改过、对不上的旧进度作废，不硬接', async () => {
    const session = await solo()
    await play(session); await settle(900)
    const saved = JSON.parse(localStorage.getItem('fz_solo')!)
    saved[0].replay.log.at(-1).action = { type: 'place', at: 112 }
    app!.unmount(); app = null; document.body.replaceChildren()
    localStorage.setItem('fz_solo', JSON.stringify(saved))
    await site('/games/gomoku')
    await vi.waitFor(() => one('.saved'), { timeout: 8000, interval: 5 })
    await tap('.saved button', '接着打')
    expect([toastState.list.at(-1)?.text, localStorage.getItem('fz_solo')]).toEqual(['规则更新过，上次那一局接不上了，重新开一局吧', null])
  })
})

describe('独立审查抓到过的', () => {
  it('桌沿点离开、选不玩了：真的离开对局页，不会卡在带房间码的开局页', async () => {
    await sit(); await tap('[aria-label="离开对局"]'); await tap('.choice.bye'); await settle(200)
    expect(router.currentRoute.value.fullPath).toBe('/')
  })
  it('结算弹窗里点离开也一样', async () => {
    const socket = await sit(); state(socket, 0, 9, { winners: [1] }); await settle(2000)
    await tap('.result-acts button', '离开'); await settle(200)
    expect(router.currentRoute.value.fullPath).toBe('/')
  })
  it('观战时点离开也一样', async () => {
    await sit({ room: info({ seats: [seat(2), seat(3)].map((s, i) => ({ ...s, seat: i })), spectators: [{ id: 'g:1', name: 'me', avatar: null }] }) })
    await tap('[aria-label="离开对局"]'); await settle(200)
    expect(router.currentRoute.value.fullPath).toBe('/')
  })
  it('联机方块切后台一分多钟：不请 AI，方块的 AI 只会认输', async () => {
    const { Presence } = await import('../../src/games/core/presence'), { OnlineSession } = await import('../../src/games/core/session'), { default: mod } = await import('../../src/games/tetris/index')
    const sent: Any[] = [], handlers: Record<string, Array<(m: Any) => void>> = {}
    const conn: Any = { room: { you: 'g:1', info: { ...info(), kind: 'tetris' } }, status: { phase: 'open', fatal: false }, features: new Set(['away']), isHost: false, mySeat: 0, now: () => Date.now(), on: (t: string, f: Any) => { (handlers[t] ??= []).push(f); return () => {} }, send: (m: Any) => { sent.push(m); return true } }
    const s = new OnlineSession('tetris', mod as never, conn), p = new Presence(conn, s)
    handlers.welcome!.forEach((f) => f({ t: 'welcome', features: ['away'], view: { state: mod.engine.init([{ seat: 0 }, { seat: 1 }] as never, 1, {} as never, Date.now()), events: [] }, result: null }))
    Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(70_000)
    Object.defineProperty(document, 'hidden', { configurable: true, value: false }); p.dispose(); s.dispose()
    expect(sent.filter((m) => m.op === 'autopilot')).toEqual([])
  })
  it('在桌上从快速跳转点同一款：留在桌上，不断线', async () => {
    const socket = await sit(); void router.push('/games/gomoku'); await settle(200)
    expect([socket.readyState, (net.voices[0] as { gone: boolean }).gone]).toEqual([1, false])
  })
  it('离开期间回到等待室：不拿 0 去减旧分', async () => {
    const { desk } = await import('../../src/games/core/keeper')
    const socket = await sit(), m = desk.module as never as Any
    desk.module = { ...m, engine: { ...m.engine, score: (_s: unknown, n: number) => [12, 7][n] } }
    await stepOut(); state(socket, 0, 1); await settle()
    socket.push({ t: 'room', room: info({ status: 'waiting' }) }); await settle()
    await tap('.token .coin'); await settle(50)
    expect(desk.recap?.gains ?? []).toEqual([])
  })
  it('单机去别的游戏并选不玩了：进度清掉', async () => {
    localStorage.setItem('recipe_token', token24h); await site('/games/gomoku')
    await vi.waitFor(() => one('button', '开始'), { timeout: 8000, interval: 5 }); await settle()
    one('.form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await settle(20)
    await vi.waitFor(() => one('[aria-label="离开对局"]'), { timeout: 8000, interval: 5 })
    const { desk } = await import('../../src/games/core/keeper'), s = desk.session as never as Any
    if (!s.isMyTurn) await settle(900)
    s.dispatch({ type: 'place', at: 112 }); await settle()
    void router.push('/games/uno'); await settle(50); await tap('.choice.bye'); await settle(200)
    expect(localStorage.getItem('fz_solo')).toBeNull()
  })
  it('轮到我时回桌：标题是这一桌的，不是上一页的', async () => {
    const socket = await sit()
    router.afterEach((to) => { document.title = to.path === '/kitchen' ? '厨房 · 方桌' : '方桌' })
    await stepOut(); await router.push('/kitchen'); await settle(50)
    state(socket, 0, 1); await settle(600); await tap('.token .coin'); await settle(300)
    expect(document.title).toContain('五子棋')
  })
  it('侧栏里已经看过的消息，收起侧栏后不算未读', async () => {
    wide.on = true
    const { slim } = await import('../../src/components/games/tableForm')
    try {
      const socket = await sit()
      for (let i = 0; i < 3; i++) { socket.push({ t: 'chat', entry: { id: `c${i}`, from: 'g:2', name: '玩家2', avatar: null, text: `hi${i}`, at: Date.now(), emote: false } }); await settle() }
      slim.side = true; await settle()
      expect(document.querySelector('.chat-toggle i')?.textContent ?? '').toBe('')
    } finally { slim.side = false; wide.on = false }
  })
  it('不玩了以后才到的动作（海龟汤的答复）：不把进度又存回去', async () => {
    localStorage.setItem('recipe_token', token24h); await site('/games/gomoku')
    await vi.waitFor(() => one('button', '开始'), { timeout: 8000, interval: 5 }); await settle()
    one('.form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); await settle(20)
    await vi.waitFor(() => one('[aria-label="离开对局"]'), { timeout: 8000, interval: 5 })
    const { desk } = await import('../../src/games/core/keeper'), s = desk.session as never as Any
    if (!s.isMyTurn) await settle(900)
    await tap('[aria-label="离开对局"]'); await tap('.choice.bye'); await settle(50)
    s.dispatch({ type: 'place', at: 112 }); await settle()
    expect(localStorage.getItem('fz_solo')).toBeNull()
  })
  it('联机没打完、先进过对局页再出来，或者后来才登录：照样会找回', async () => {
    localStorage.setItem('fz_solo', JSON.stringify([{ kind: 'gomoku', who: '7', at: Date.now(), setup: {}, replay: { seed: 1, players: [{ kind: 'human' }], options: {}, startedAt: 0, log: [{ seat: 0 }] } }]))
    await site('/', true); await settle(50)
    expect(lostTable.value).toBeNull() // 还没登录，不是这个人的不提
    ;(await import('../../src/stores/auth')).useAuthStore().setToken(token24h); await settle(50)
    expect(lostTable.value).toMatchObject({ name: '五子棋', online: false, steps: 1 })
    await router.push('/games/gomoku'); await vi.waitFor(() => one('.saved'), { timeout: 8000, interval: 5 })
    expect(lostTable.value).toBeNull()
    await router.push('/'); await settle(50)
    expect(lostTable.value).toMatchObject({ name: '五子棋', online: false, steps: 1 })
  })
  it('悔棋后刷新再接着打：掷出来的还是同一把，不能靠刷新重掷', async () => {
    const { LocalSession } = await import('../../src/games/core/session'), { replaySolo, saveSolo, findSolo } = await import('../../src/games/core/saves')
    // 每一步把随机数记进局面里
    const mod = { engine: { defaultOptions: {}, init: () => ({ seen: [] as number[] }), active: () => [0], validate: () => null, result: () => null, reduce: (s: { seen: number[] }, _seat: number, _a: unknown, ctx: { rand: number }) => ({ state: { seen: [...s.seen, ctx.rand] }, events: [] }) } } as never
    const players = [{ seat: 0, id: 'a', name: 'A', avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false }] as never
    const first = new LocalSession('gomoku', mod, players, {})
    first.dispatch({}); first.dispatch({})
    const [, second] = first.state.seen
    first.undo(); saveSolo('gomoku', '7', mod, {} as never, first)
    const save = findSolo('gomoku', '7')!, again = new LocalSession('gomoku', mod, save.replay.players, {}, replaySolo(mod, save) as never)
    again.dispatch({})
    expect(again.state.seen[1]).toBe(second)
    first.dispose(); again.dispose()
  })
  it('单机限时的一手停住再回来：剩下多少接着数；同一个环节里别人先应了，也不会马上超时', async () => {
    const { LocalSession } = await import('../../src/games/core/session')
    const at = Date.now() + 10_000, timeouts = vi.fn()
    const mod = { engine: { defaultOptions: {}, init: () => ({ n: 0, over: false }), active: () => [0], validate: () => null, result: () => null, deadline: (s: { over: boolean }) => (s.over ? null : { at, seat: 0, action: 'timeout' }), reduce: (s: { n: number }, _seat: number, a: unknown) => { if (a === 'timeout') timeouts(); return { state: { n: s.n + 1, over: a === 'timeout' }, events: [] } } } } as never
    const s = new LocalSession('gomoku', mod, [{ seat: 0, kind: 'human' }] as never, {})
    await vi.advanceTimersByTimeAsync(4000); s.pause(); await vi.advanceTimersByTimeAsync(60_000); s.resume()
    s.dispatch('reply'); await vi.advanceTimersByTimeAsync(5000)
    expect(timeouts).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1500)
    expect(timeouts).toHaveBeenCalledOnce()
    s.dispose()
  })
})
