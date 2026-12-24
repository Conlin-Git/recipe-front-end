// @vitest-environment jsdom
/** 邀请链接点进来会看到什么：信封、加入界面、桌子散了；等待室的邀请和海报入口；分享出去的菜谱页；卡坦岛的提示圈。用假的 WebSocket 和接口。 */
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'
import { ApiError } from '../../src/api/request'
import { toastState } from '../../src/composables/useToast'
import { useAuthStore } from '../../src/stores/auth'
import { useUiStore } from '../../src/stores/ui'

const calm = vi.hoisted(() => ({ on: false }))
vi.stubGlobal('matchMedia', (q: string) => ({ matches: calm.on && q.includes('reduce'), addEventListener: () => {}, removeEventListener: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, vibrate: () => {} }))
const api = vi.hoisted(() => ({ previewRoom: vi.fn(), createRoom: vi.fn(), joinAsGuest: vi.fn(), getPublicRecipe: vi.fn() }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), ...api, getVoiceToken: vi.fn() }))
vi.mock('../../src/api/publicRecipe', () => ({ getPublicRecipe: api.getPublicRecipe }))
vi.mock('../../src/games/social/InteractionStage.vue', () => ({ __esModule: true, default: { render: () => null } }))
vi.mock('../../src/games/social/RoomSocialDock.vue', () => ({ __esModule: true, default: { render: () => null } }))
const drawInvitePoster = vi.hoisted(() => vi.fn(async (..._: unknown[]) => new Blob(['png'], { type: 'image/png' })))
vi.mock('../../src/utils/invitePoster', async (load) => ({ ...(await load<object>()), drawInvitePoster }))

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

const seat = (n: number, kind = 'human') => ({ seat: n - 1, id: kind === 'human' ? `u:${n}` : `ai:${n - 1}`, kind, name: kind === 'human' ? `玩家${n}` : '', avatar: null, connected: true, autopilot: false, difficulty: 'normal' })
const info = (over: object = {}) => ({ code: 'ABCDEF', kind: 'uno', title: 'UNO', status: 'waiting', host: 'u:1', options: { stack: true, secret: '题目' }, round: 0, hasPassword: false, spectators: [], seats: [seat(1), seat(2), seat(3, 'empty'), seat(4, 'empty'), seat(5, 'empty')], closesAt: Date.now() + 6 * 3600_000, ...over })
const invited = (over: object = {}) => ({ code: 'ABCDEF', kind: 'uno', title: 'UNO', status: 'waiting', hasPassword: false, host: '阿福', seated: 1, capacity: 5, ...over })
const lost = () => new ApiError(404, '房间不存在或已过期')
const settle = async (ms = 1) => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(ms); await nextTick() } }
const button = (label: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label).at(-1)
const has = (text: string) => document.body.textContent?.includes(text)
const until = (check: () => unknown) => vi.waitFor(() => { if (!check()) throw new Error(`还没出现：${document.body.textContent?.slice(0, 200)}`) }, { timeout: 8000, interval: 5 })
let app: ReturnType<typeof createApp> | null = null, router: Router

async function visit(path: string, token = '') {
  const pinia = createPinia(); setActivePinia(pinia)
  if (token) useAuthStore().token = token
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/games/:kind', name: 'game', component: () => import('../../src/views/games/GamePage.vue') },
    { path: '/recipe/:id(\\d+)', name: 'recipe', component: () => import('../../src/views/recipe/RecipePage.vue') },
    { path: '/:any(.*)*', component: { render: () => h('p', '首页') } },
  ] })
  await router.push(path)
  app = createApp({ render: () => h(RouterView) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); Element.prototype.scrollTo ??= () => {}; api.previewRoom.mockResolvedValue(invited()); api.createRoom.mockImplementation(async (data: { kind: string }) => ({ ...invited(), code: 'NEWONE', kind: data.kind })) })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); localStorage.clear(); Socket.all.length = 0; toastState.list.length = 0; calm.on = false; vi.clearAllMocks(); vi.useRealTimers() })

describe('拆火漆信封', () => {
  const seal = () => document.querySelector<HTMLButtonElement>('.seal')
  it('没登录的朋友先看到信封；按开后是原来的加入界面，同一个房间不再出现', async () => {
    await visit('/games/uno?room=ABCDEF')
    await until(seal)
    expect(has('阿福')).toBe(true)
    expect(document.querySelector('form')).toBeNull()
    seal()!.click()
    await settle(100)
    expect(document.querySelector('form')).toBeNull() // 还在拆
    await vi.advanceTimersByTimeAsync(1500)
    await until(() => document.querySelector('form'))
    expect(has('阿福邀请你玩UNO')).toBe(true)
    expect(button('加入房间')).toBeDefined()
    app!.unmount(); document.body.replaceChildren()
    await visit('/games/uno?room=ABCDEF')
    await until(() => document.querySelector('form'))
    expect(seal()).toBeNull()
  })
  it('可以跳过；减弱动态效果时按下直接打开', async () => {
    await visit('/games/uno?room=ABCDEF')
    await until(seal)
    button('不拆了，直接加入')!.click()
    await until(() => document.querySelector('form'))
    app!.unmount(); document.body.replaceChildren(); localStorage.clear()
    calm.on = true
    await visit('/games/uno?room=ABCDEF')
    await until(seal)
    seal()!.click()
    await settle()
    await until(() => document.querySelector('form'))
  })
  it('已登录的照旧直接入座，填过昵称的游客照旧直接回来，都不经过信封', async () => {
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    expect(seal()).toBeNull()
    app!.unmount(); document.body.replaceChildren(); Socket.all.length = 0
    localStorage.setItem('afu_guest_ABCDEF', 'guest')
    await visit('/games/uno?room=ABCDEF')
    await until(() => Socket.all.length)
    expect(seal()).toBeNull()
  })
})

describe('桌子散了', () => {
  it('旧链接：说明已经散了，按原来的座位数再开一桌', async () => {
    api.previewRoom.mockRejectedValue(lost())
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => has('这桌已经散了'))
    expect(has('进不去这个房间')).toBe(false)
    button('再开一桌同样的')!.click()
    await until(() => Socket.all.length)
    // 这台设备没进过那桌，不知道几个座位：开满，开局时空位会去掉
    expect(api.createRoom).toHaveBeenCalledExactlyOnceWith({ kind: 'uno', size: 8, password: undefined, options: {} })
    Socket.all[0]!.onopen?.()
    Socket.all[0]!.push({ t: 'welcome', you: 'u:1', room: info({ code: 'NEWONE' }), version: 0, view: null, result: null, chat: [], now: Date.now() })
    await settle()
    expect(router.currentRoute.value.query.room).toBe('NEWONE')
    expect(has('这桌已经散了')).toBe(false)
    expect(has('NEWONE')).toBe(true)
  })
  it('没登录：先引导登录，登录完接着开；取消登录就不开', async () => {
    api.previewRoom.mockRejectedValue(lost())
    await visit('/games/uno?room=ABCDEF')
    await until(() => has('这桌已经散了'))
    const ui = useUiStore()
    button('登录后再开一桌同样的')!.click()
    expect([ui.authOpen, ui.redirect]).toEqual([true, '/games/uno?room=ABCDEF'])
    ui.authOpen = false
    await settle()
    expect(api.createRoom).not.toHaveBeenCalled()
    button('登录后再开一桌同样的')!.click()
    useAuthStore().token = 'member'
    ui.authOpen = false
    await until(() => Socket.all.length)
    expect(api.createRoom).toHaveBeenCalledTimes(1)
  })
  it('坐着坐着桌子没了：座位数和房规照旧，开局时现出的题目不带过去', async () => {
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    const socket = Socket.all[0]!
    socket.onopen?.()
    socket.push({ t: 'welcome', you: 'u:1', room: info(), version: 0, view: null, result: null, chat: [], now: Date.now() })
    socket.push({ t: 'room', room: info({ seats: [seat(1), seat(2)] }) }) // 开局时空座位去掉了
    socket.push({ t: 'error', code: 'gone', message: '房间不存在或已过期' })
    socket.onclose?.({ code: 4004 })
    await until(() => has('这桌已经散了'))
    button('再开一桌同样的')!.click()
    await until(() => Socket.all.length === 2)
    const setup = api.createRoom.mock.calls[0]![0]
    expect(setup.size).toBe(5)
    expect(JSON.stringify(setup)).not.toContain('题目')
  })
  it('关掉过「看得见对面的手」：再开一桌也关着，不会自己打开', async () => {
    api.previewRoom.mockResolvedValue(invited({ kind: 'gomoku', capacity: 2 }))
    await visit('/games/gomoku?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    const socket = Socket.all[0]!
    socket.onopen?.()
    socket.push({ t: 'welcome', you: 'u:1', room: info({ kind: 'gomoku', options: { hands: false } }), version: 0, view: null, result: null, chat: [], now: Date.now() })
    socket.push({ t: 'error', code: 'gone', message: '房间不存在或已过期' })
    socket.onclose?.({ code: 4004 })
    await until(() => has('这桌已经散了'))
    button('再开一桌同样的')!.click()
    await until(() => Socket.all.length === 2)
    expect(api.createRoom.mock.calls[0]![0].options.hands).toBe(false)
  })
  it.each([
    ['被移出', { t: 'kicked' }, 4003, '你已被房主移出房间'], ['被禁', { t: 'error', code: 'banned', message: '你已被移出该房间' }, 4003, '你已被移出该房间'],
    ['人满', { t: 'error', code: 'full', message: '房间人数已满' }, 4003, '房间人数已满'], ['换了窗口', { t: 'replaced' }, 4001, '已在另一个窗口打开这个房间'],
  ])('%s：还是原来的提示，不说散了', async (_, message, close, text) => {
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    Socket.all[0]!.onopen?.()
    Socket.all[0]!.push(message)
    Socket.all[0]!.onclose?.({ code: close })
    await until(() => has(text))
    expect(has('已离开房间')).toBe(true)
    expect(has('这桌已经散了')).toBe(false)
  })
  it('密码不对：回到填密码的地方；接口限流、断网：还是原来的提示', async () => {
    api.previewRoom.mockResolvedValue(invited({ hasPassword: true }))
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    Socket.all[0]!.onopen?.()
    Socket.all[0]!.push({ t: 'error', code: 'auth', message: '房间密码不正确' })
    Socket.all[0]!.onclose?.({ code: 4003 })
    await until(() => has('房间密码'))
    expect(has('这桌已经散了')).toBe(false)
    app!.unmount(); document.body.replaceChildren()
    api.previewRoom.mockRejectedValue(new ApiError(429, '操作太频繁，请稍后再试'))
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => has('操作太频繁'))
    expect(has('进不去这个房间')).toBe(true)
  })
})

describe('等待室', () => {
  async function lobby(over: object = {}) {
    await visit('/games/uno?room=ABCDEF', 'member')
    await until(() => Socket.all.length)
    Socket.all[0]!.onopen?.()
    Socket.all[0]!.push({ t: 'welcome', you: 'u:1', room: info(over), version: 0, view: null, result: null, chat: [], now: Date.now() })
    await until(() => button('复制邀请'))
  }
  it('复制的是整段邀请；失败时还是原来的说法', async () => {
    const write = vi.fn(async (_: string) => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write } })
    await lobby()
    button('复制邀请')!.click()
    await until(() => button('已复制'))
    expect(write.mock.calls[0]![0]).toBe(`🪵【方桌开桌】玩家1 邀你来玩《UNO》\n🪑 5 人桌 · 房间码：ABCDEF\n👇 点链接直接入座，不用下载：\n${location.origin}/games/uno?room=ABCDEF`)
    await vi.advanceTimersByTimeAsync(2000)
    write.mockRejectedValueOnce(new Error('denied'))
    button('复制邀请')!.click()
    await until(() => toastState.list.length)
    expect(toastState.list.at(-1)!.text).toBe('复制失败，请长按链接手动复制')
  })
  it('海报点开才画，画的内容里没有密码字段', async () => {
    await lobby({ hasPassword: true })
    expect(drawInvitePoster).not.toHaveBeenCalled()
    button('邀请海报')!.click()
    await until(() => document.querySelector('img.poster'))
    expect(document.querySelector<HTMLImageElement>('img.poster')!.src).toMatch(/^data:image\/png/) // 微信里长按才存得下来
    expect(drawInvitePoster.mock.calls[0]![0]).toEqual({ kind: 'uno', game: 'UNO', tagline: '叠加、换牌、喊出 UNO', host: '玩家1', seats: 5, code: 'ABCDEF', locked: true })
    expect(button('保存图片')).toBeDefined()
  })
})

describe('分享出去的菜谱', () => {
  const dish = { id: 7, title: '番茄炒蛋', category: '家常菜', costtime: '10 分钟', difficulty: '简单', thumb: '', favnum: 1, description: '下饭', tip: '蛋液加一点水', ingredients: [{ name: '番茄', amount: '2 个', staple: false }], steps: [{ text: '炒蛋', image: '' }] }
  it('不登录就能看，页尾能去方桌', async () => {
    api.getPublicRecipe.mockResolvedValue(dish)
    await visit('/recipe/7')
    await until(() => has('番茄炒蛋'))
    expect(api.getPublicRecipe).toHaveBeenCalledWith(7)
    for (const text of ['2 个', '炒蛋', '蛋液加一点水', '分享这道菜']) expect(has(text)).toBe(true)
    expect(document.title).toBe('番茄炒蛋 · 方桌')
    button('去方桌看看')!.click()
    await settle()
    expect(router.currentRoute.value.path).toBe('/')
  })
  it('没有这道菜和网络不好分开说', async () => {
    api.getPublicRecipe.mockRejectedValueOnce(new ApiError(404, '没有找到这道菜'))
    await visit('/recipe/7')
    await until(() => has('没有找到这道菜'))
    expect(button('重试')).toBeUndefined()
    app!.unmount(); document.body.replaceChildren()
    api.getPublicRecipe.mockRejectedValueOnce(new Error('网络断了')).mockResolvedValue(dish)
    await visit('/recipe/7')
    await until(() => button('重试'))
    button('重试')!.click()
    await until(() => has('番茄炒蛋'))
  })
  it('路由不要求登录，归厨房高亮；月刊还是要登录', async () => {
    const source = readFileSync('src/router/index.ts', 'utf8')
    expect(source.match(/.*name: 'recipe'.*/)![0]).not.toContain('auth')
    expect(source.match(/.*name: 'zine'.*/)![0]).toContain('auth: true')
    const { spaceOf } = await import('../../src/components/shell/spaces')
    expect(spaceOf('/recipe/7')?.to).toBe('/kitchen')
  })
})

describe('卡坦岛的可放位置', () => {
  async function board(mode: string, spots: number[], armed: number | null) {
    const Board = (await import('../../src/games/catan/Board.vue')).default
    const { engine } = await import('../../src/games/catan/engine')
    const players = [0, 1, 2].map((n) => ({ seat: n, name: `P${n}`, kind: 'human' as const }))
    const state = engine.init(players, 1, engine.defaultOptions, 0)
    app = createApp({ render: () => h(Board as never, { state, mode, spots, armed, color: '#d94a2b', pulse: new Set() }) })
    app.mount(document.body.appendChild(document.createElement('div')))
  }
  it('54 个位置只有两层在闪；选中的那个单独画，不在闪的那层里', async () => {
    const all = Array.from({ length: 54 }, (_, i) => i)
    await board('town', all, null)
    expect(document.querySelectorAll('.hint')).toHaveLength(2)
    expect(document.querySelectorAll('.hint .spot-v')).toHaveLength(108)
    app!.unmount(); document.body.replaceChildren()
    await board('town', all, 5)
    expect(document.querySelectorAll('.hint .spot-v')).toHaveLength(106)
    expect([...document.querySelectorAll('.armed .spot-v')].every((el) => !el.closest('.hint'))).toBe(true)
    expect(document.querySelectorAll('.armed .spot-v')).toHaveLength(2)
    app!.unmount(); document.body.replaceChildren()
    await board('road', [1, 2, 3], 2)
    expect([document.querySelectorAll('.hint .spot-road').length, document.querySelectorAll('.armed .spot-road').length]).toEqual([4, 2])
  })
  it('样式里只有整层在做透明度动画', () => {
    const rules = readFileSync('src/games/catan/Board.vue', 'utf8').split('\n').filter((line) => /animation: hint/.test(line))
    expect(rules).toEqual(['.hint { animation: hint 1s ease-in-out infinite alternate; }'])
  })
})
