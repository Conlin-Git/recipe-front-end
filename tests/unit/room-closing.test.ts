// @vitest-environment jsdom
/** 房间关闭：收到后不再重连、说明原因并回大厅；主动离开和解散各发什么消息；最后一分钟的倒计时。用假的 WebSocket，不连服务器。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { toastState } from '../../src/composables/useToast'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {} }))
vi.mock('../../src/api/rooms', () => ({ previewRoom: async (code: string) => ({ code, kind: 'gomoku', hasPassword: false }), createRoom: vi.fn(), getVoiceToken: vi.fn() }))
vi.mock('../../src/games/social/InteractionStage.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/social/RoomSocialDock.vue', () => ({ __esModule: true, default: { render: () => null } }))

class Socket {
  static all: Socket[] = []
  static readonly OPEN = 1
  readyState = 1; sent: Array<Record<string, unknown>> = []
  onopen?: () => void; onmessage?: (e: { data: string }) => void; onclose?: (e: { code: number }) => void
  constructor() { Socket.all.push(this) }
  send(text: string) { this.sent.push(JSON.parse(text)) }
  close() { this.readyState = 3 }
  push(message: object) { this.onmessage?.({ data: JSON.stringify(message) }) }
}
vi.stubGlobal('WebSocket', Socket)

const seat = (n: number, connected = true) => ({ seat: n - 1, id: `g:${n}`, kind: 'human', name: `玩家${n}`, avatar: null, connected, autopilot: false, difficulty: 'normal' })
const info = (over: object = {}) => ({ code: 'ABCDEF', kind: 'gomoku', title: '五子棋', status: 'waiting', host: 'g:1', options: {}, round: 0, hasPassword: false, spectators: [], seats: [seat(1), seat(2)], closesAt: Date.now() + 6 * 3600_000, ...over })
const settle = async () => { for (let i = 0; i < 5; i++) { await vi.advanceTimersByTimeAsync(1); await nextTick() } }
const button = (label: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label).at(-1)
let app: ReturnType<typeof createApp> | null = null, router: Router

async function enter(room = info()) {
  localStorage.setItem('afu_guest_ABCDEF', 'guest')
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/games/:kind', name: 'game', component: () => import('../../src/views/games/GamePage.vue') }, { path: '/:any(.*)*', component: { render: () => h('p', '首页') } }] })
  await router.push('/games/gomoku?room=ABCDEF')
  const pinia = createPinia(); setActivePinia(pinia)
  app = createApp({ render: () => h(RouterView) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await vi.waitFor(() => { if (!Socket.all.length) throw new Error('还没有连接') }, { timeout: 8000, interval: 5 })
  const socket = Socket.all[0]!
  socket.onopen?.()
  socket.push({ t: 'welcome', you: 'g:1', room, version: 0, view: null, result: null, chat: [], now: Date.now() })
  await settle()
  return socket
}
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); Element.prototype.scrollTo ??= () => {} })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); localStorage.clear(); Socket.all.length = 0; toastState.list.length = 0; vi.useRealTimers() })

describe('房间关闭', () => {
  it('房主解散：说明原因、回首页、不再重连，也不留游客凭证', async () => {
    const socket = await enter()
    socket.push({ t: 'closed', reason: 'dissolved', message: '阿福解散了房间' })
    socket.onclose?.({ code: 4010 })
    await settle()
    expect(toastState.list.map((t) => t.text)).toEqual(['阿福解散了房间'])
    expect(router.currentRoute.value.path).toBe('/')
    expect(localStorage.getItem('afu_guest_ABCDEF')).toBeNull()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(Socket.all).toHaveLength(1)
  })
  it('只收到关闭码 4010 也不重连；普通断线照常重连', async () => {
    const socket = await enter()
    socket.onclose?.({ code: 4010 })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(Socket.all).toHaveLength(1)
    expect(document.body.textContent).toContain('房间已关闭')
    app!.unmount(); app = null; Socket.all.length = 0
    const again = await enter()
    again.onclose?.({ code: 1006 })
    await vi.advanceTimersByTimeAsync(2000)
    expect(Socket.all).toHaveLength(2)
  })
  it('离开发 leave 并马上断开', async () => {
    const socket = await enter()
    button('离开房间')!.click()
    await settle()
    expect(socket.sent.at(-1)).toEqual({ t: 'leave' })
    expect([socket.readyState, router.currentRoute.value.path]).toEqual([3, '/'])
  })
  it('解散前先确认房间里还有几个人；只剩自己就直接解散；不是房主没有这个按钮', async () => {
    const socket = await enter(info({ seats: [seat(1), seat(2), seat(3, false)] }))
    button('解散房间')!.click()
    await settle()
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('还有 1 个人')
    expect(socket.sent.some((m) => m.t === 'dissolve')).toBe(false)
    const confirmed = button('解散房间')!
    confirmed.click()
    expect(socket.sent.at(-1)).toEqual({ t: 'dissolve' })
    socket.sent.length = 0
    // 退场中的旧确认按钮仍在 DOM 里，连点不重复发；等它退完再点等待室里的按钮。
    confirmed.click()
    expect(socket.sent).toEqual([])
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    socket.push({ t: 'room', room: info({ seats: [seat(1), seat(2, false)] }) })
    await settle()
    button('解散房间')!.click()
    expect(socket.sent).toEqual([{ t: 'dissolve' }])
    socket.push({ t: 'room', room: info({ host: 'g:2' }) })
    // 确认框收走有过场，机器忙时要等一等
    await vi.waitFor(() => { if (button('解散房间')) throw new Error('还在') }, { timeout: 3000, interval: 10 })
    expect(button('离开房间')).toBeDefined()
  })
  it('结算弹窗里解散：先收起结算，确认框才不会被压在下面；取消后还能再看结果', async () => {
    const socket = await enter(info({ status: 'playing', round: 1 }))
    const state = { board: Array(225).fill(0), moves: [], line: [], turn: 0, black: 0, winner: 1, draw: false, undo: true, solo: false }
    socket.push({ t: 'state', version: 1, view: { state, events: [] }, result: { winners: [1] }, round: 1, ack: null })
    await vi.waitFor(() => { if (!button('再来一局')) throw new Error('还没结算') }, { timeout: 8000, interval: 20 })
    ;[...document.querySelectorAll<HTMLButtonElement>('[aria-label="解散房间"]')].at(-1)!.click()
    await vi.advanceTimersByTimeAsync(600); await settle()
    expect([...document.querySelectorAll('[role="dialog"] h2')].map((h2) => h2.textContent)).toEqual(['解散房间？'])
    button('再等等')!.click(); await settle()
    expect(socket.sent.some((m) => m.t === 'dissolve')).toBe(false)
    expect(button('查看结果')).toBeDefined()
  })
  it('解散确认期间房主换人，旧确认不能继续发送', async () => {
    const socket = await enter()
    button('解散房间')!.click(); await settle()
    const confirm = button('解散房间')!
    socket.push({ t: 'room', room: info({ host: 'g:2' }) })
    await settle()
    confirm.click(); await settle()
    expect(socket.sent.some((m) => m.t === 'dissolve')).toBe(false)
    await vi.advanceTimersByTimeAsync(500)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
  })
  it('后台不唤醒关闭倒计时，返回后按房间时钟重新计算', async () => {
    await enter(info({ closesAt: Date.now() + 45_000 }))
    const banner = () => document.querySelector('.closing b')?.textContent
    const start = Number(banner())
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(15_000)
      expect(Number(banner())).toBe(start)
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await nextTick()
      expect(Number(banner())).toBeCloseTo(start - 15, -1)
    } finally { hidden.mockRestore() }
  })
  it('最后一分钟出现倒计时，再来一局后消失', async () => {
    const socket = await enter(info({ closesAt: Date.now() + 90_000 }))
    const banner = () => document.querySelector('.closing')?.textContent?.trim()
    expect(banner()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(35_000)
    expect(banner()).toMatch(/5[45] 秒后自动关闭/)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(banner()).toMatch(/4[45] 秒后自动关闭/)
    socket.push({ t: 'room', room: info() })
    await settle()
    expect(banner()).toBeUndefined()
  })
})
