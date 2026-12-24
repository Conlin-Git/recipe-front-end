// @vitest-environment jsdom
/** 票根册与桌子的抽屉：接口没有时整块收起；抽屉的键盘、焦点和监听；东西滚完就停；御神签最多留 30 支；同一房间只撕一次票。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import type { Ticket } from '../../src/api/games'
import { fit, jolt, pullOf, scatter, step, type Box } from '../../src/components/table/drawerPhysics'
import { draw, pastFortunes, saveFortune, today } from '../../src/components/table/fortunes'
import { saveTape } from '../../src/utils/keepsakes'

const api = vi.hoisted(() => ({ getTickets: vi.fn(), getAchievements: vi.fn() }))
vi.mock('../../src/api/games', () => ({ getTickets: api.getTickets }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), getAchievements: api.getAchievements }))
const route = reactive({ path: '/' })
vi.mock('vue-router', () => ({ useRoute: () => route }))

const ticket = (id: number, over: Partial<Ticket> = {}): Ticket => ({ id, game: 'catan', won: false, score: 41, players: ['阿花', '小明'], mvp: false, at: '2026-12-24T21:05:00', ...over })
const settle = async () => { for (let i = 0; i < 14; i++) await Promise.resolve(); await nextTick() }
let app: App | null = null, host: HTMLElement
let calm = false, coarse = false
async function show(component: Component, props: Record<string, unknown> = {}, login = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  if (login) (await import('../../src/stores/auth')).useAuthStore().token = 't'
  host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => h(component, props) })
  app.use(pinia).mount(host)
  await settle()
}
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  Object.values(api).forEach((f) => f.mockReset())
  calm = coarse = false
  route.path = '/'
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') ? calm : coarse, addEventListener: () => {} }))
})
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('票根册', () => {
  const open = async () => show((await import('../../src/components/table/TicketAlbum.vue')).default)
  it('接口 404 或失败、一张都没有：整块不显示，也不弹提示', async () => {
    const { toastState } = await import('../../src/composables/useToast')
    api.getTickets.mockRejectedValue(new Error('404'))
    await open()
    expect(host.children).toHaveLength(0)
    expect(toastState.list).toHaveLength(0)
    app!.unmount()
    api.getTickets.mockResolvedValue({ items: [], more: false })
    await open()
    expect(host.children).toHaveLength(0)
  })
  it('写着游戏、日期、同桌、胜负和 MVP；没有输赢的游戏不写胜负和分数', async () => {
    api.getTickets.mockResolvedValue({ items: [ticket(3, { won: true, mvp: true }), ticket(2, { game: 'watch', score: 9 }), ticket(1, { game: 'gomoku', score: 1 }), ticket(0, { game: '没有的游戏', score: 5 }), ticket(-1, { score: 0, players: [] })], more: false })
    await open()
    const text = [...host.querySelectorAll('.ticket')].map((t) => t.textContent!.replace(/\s+/g, ''))
    expect(text[0]).toBe('卡坦岛2026.12.2421:05阿花、小明赢了得分41MVP')
    expect(text[1]).toMatch(/同桌$/)
    expect(text[2]).toMatch(/惜败$/)
    expect(text[3]).toMatch(/^没有的游戏.*惜败$/)
    // 已下架的游戏没有封面，画一颗骰子顶上
    expect([...host.querySelectorAll('.cover')].map((c) => c.firstElementChild!.tagName)).toEqual(['IMG', 'IMG', 'IMG', 'svg', 'IMG'])
    // 早期的记录没有同桌名单；0 分是真的得了 0 分
    expect(text[4]).toBe('卡坦岛2026.12.2421:05惜败得分0')
    expect(host.querySelector('.next')).toBeNull()
  })
  it('往前翻带上最后一张的编号，重复的不会出现两次；翻失败时已有的还在', async () => {
    api.getTickets.mockResolvedValueOnce({ items: [ticket(9), ticket(8)], more: true })
    await open()
    api.getTickets.mockResolvedValueOnce({ items: [ticket(8), ticket(7)], more: true })
    host.querySelector<HTMLElement>('.next')!.click()
    await settle()
    expect(api.getTickets.mock.calls).toEqual([[undefined, 12], [8, 12]])
    expect(host.querySelectorAll('.ticket')).toHaveLength(3)
    api.getTickets.mockRejectedValueOnce(new Error('断网'))
    host.querySelector<HTMLElement>('.next')!.click()
    await settle()
    expect(host.querySelectorAll('.ticket')).toHaveLength(3)
    expect(host.querySelector<HTMLButtonElement>('.next')!.disabled).toBe(false)
  })
})

describe('抽屉里的东西怎么滚', () => {
  const box = (n = 6): Box => ({ w: 180, h: 160, bodies: Array.from({ length: n }, (_, i) => ({ x: 0, y: 0, r: 16, vx: 0, vy: 0, turn: 0, round: i % 2 === 0 })) })
  const inside = (b: Box) => b.bodies.every((o) => o.x >= o.r - 0.01 && o.x <= b.w - o.r + 0.01 && o.y >= o.r - 0.01 && o.y <= b.h - o.r + 0.01)
  it('歪的方向对得上，横着拿也对；从打开时的姿势算起', () => {
    const from = { beta: 50, gamma: 0 }
    expect(pullOf(50, 0, from)).toEqual({ x: 0, y: 0 })
    expect(pullOf(50, 20, from).x).toBeGreaterThan(300)
    expect(pullOf(70, 0, from).y).toBeGreaterThan(300)
    expect(pullOf(50, 20, from, 90).y).toBeLessThan(-300)
    expect(Math.abs(pullOf(179, 0, { beta: -179, gamma: 0 }).y)).toBeLessThan(60)
  })
  it('平放不动；歪一点圆的先滚，扁的赖着；一直待在格子里，最后停稳', () => {
    const b = box()
    scatter(b, 5)
    expect(inside(b)).toBe(true)
    const at = b.bodies.map((o) => o.x)
    for (let i = 0; i < 30; i++) step(b, { x: 0, y: 0 }, 0.016)
    expect(b.bodies.map((o) => o.x)).toEqual(at)
    const alone = box(2)
    Object.assign(alone.bodies[0]!, { x: 40, y: 30 }); Object.assign(alone.bodies[1]!, { x: 40, y: 120 })
    for (let i = 0; i < 40; i++) step(alone, { x: 180, y: 0 }, 0.016)
    expect(alone.bodies[0]!.x).toBeGreaterThan(50)
    expect(alone.bodies[1]!.x).toBe(40)
    jolt(b, 500, -700)
    let still = 0
    for (let i = 0; i < 600; i++) { still = step(b, { x: 700, y: 300 }, 0.016).moved < 0.12 ? still + 1 : 0; expect(inside(b)).toBe(true) }
    expect(still).toBeGreaterThan(12)
  })
  it('格子变小后仍都在里面', () => {
    const b = box()
    scatter(b, 9)
    fit(b, 110, 100)
    expect(inside(b)).toBe(true)
  })
})

describe('抽屉', () => {
  const sheet = () => document.querySelector<HTMLElement>('.drawer')
  const cell = (id: string) => document.querySelector<HTMLElement>(`[data-cell="${id}"]`)
  const key = async (el: Element, k: string, init: KeyboardEventInit = {}) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }); el.dispatchEvent(e); await settle(); return e }
  const closed = vi.fn()
  async function open(login = true) {
    closed.mockReset()
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 180 })
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 160 })
    const opener = document.body.appendChild(document.createElement('button'))
    opener.id = 'opener'
    opener.focus()
    await show((await import('../../src/components/table/DeskDrawer.vue')).default, { onClose: () => { closed(); app?.unmount(); app = null } }, login)
    await settle()
  }
  beforeEach(() => {
    api.getTickets.mockResolvedValue({ items: [ticket(2), ticket(1)], more: false })
    api.getAchievements.mockResolvedValue([{ code: 'a', name: '首胜', desc: '赢一局', icon: 'trophy', client: false, unlocked_at: '2026-12-01T10:00:00' }, { code: 'b', name: '没解锁的', desc: '', icon: 'cat', client: false, unlocked_at: null }])
    saveTape({ id: 'x', game: 'uno', at: 1, names: ['甲', '乙'], notes: [[0, 0, 0], [1, 900, 1]] })
  })

  it('四格都在；票根接口没有时只收起那一格；没登录只留本机的两格', async () => {
    await open()
    const ids = () => [...document.querySelectorAll<HTMLElement>('[data-cell]')].map((c) => [c.dataset.cell, c.querySelector('.num')!.textContent])
    expect(ids()).toEqual([['tickets', '2'], ['badges', '1'], ['tapes', '1'], ['fortunes', '0']])
    app!.unmount()
    api.getTickets.mockRejectedValue(new Error('404'))
    await open()
    expect(ids().map(([id]) => id)).toEqual(['badges', 'tapes', 'fortunes'])
    app!.unmount()
    api.getTickets.mockClear()
    await open(false)
    expect(ids().map(([id]) => id)).toEqual(['tapes', 'fortunes'])
    expect(api.getTickets).not.toHaveBeenCalled()
  })
  it('打开后焦点进抽屉，Tab 不会跑出去；进出一格焦点跟着走；Esc 关上并还给原来的按钮', async () => {
    await open()
    expect(sheet()!.getAttribute('role')).toBe('dialog')
    expect(document.activeElement).toBe(sheet())
    expect((await key(sheet()!, 'Tab', { shiftKey: true })).defaultPrevented).toBe(true)
    expect(document.activeElement!.className).toBe('lip')
    await key(document.activeElement!, 'Tab')
    expect(document.activeElement!.getAttribute('aria-label')).toBe('关上抽屉')
    cell('badges')!.click()
    await settle()
    expect(document.activeElement!.className).toContain('back')
    expect(sheet()!.textContent).toContain('首胜')
    expect(sheet()!.textContent).not.toContain('没解锁的')
    ;(document.activeElement as HTMLElement).click()
    await settle()
    expect(document.activeElement).toBe(cell('badges'))
    await key(document.activeElement!, 'Escape')
    vi.advanceTimersByTime(1000)
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(document.activeElement!.id).toBe('opener')
  })
  it('歪手机会滚，停稳后不再要帧；关上后监听全部撤掉', async () => {
    coarse = true
    vi.stubGlobal('DeviceOrientationEvent', class extends Event {})
    const on = vi.spyOn(window, 'addEventListener'), off = vi.spyOn(window, 'removeEventListener')
    await open()
    vi.advanceTimersByTime(12_000)
    const lean = (beta: number, gamma: number) => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }))
    const where = () => cell('badges')!.querySelector<HTMLElement>('.thing')!.style.transform
    lean(40, 0)
    const before = where(), ask = vi.spyOn(globalThis, 'requestAnimationFrame')
    lean(40.4, 0.3)
    expect(ask).not.toHaveBeenCalled()
    lean(40, 30)
    vi.advanceTimersByTime(5000)
    expect(where()).not.toBe(before)
    ask.mockClear()
    vi.advanceTimersByTime(3000)
    expect(ask).not.toHaveBeenCalled()
    await key(sheet()!, 'Escape')
    const kept = ['deviceorientation', 'resize'].map((type) => on.mock.calls.filter(([t]) => t === type).length - new Set(off.mock.calls.filter(([t]) => t === type).map(([, f]) => f)).size)
    expect(kept).toEqual([0, 0])
    vi.advanceTimersByTime(1000) // 收起的过渡自己要一帧
    ask.mockClear()
    lean(40, -40)
    expect(ask).not.toHaveBeenCalled()
  })
  it('iPhone：不自动弹系统框，点了按钮才申请；不同意就不再提', async () => {
    coarse = true
    const requestPermission = vi.fn().mockResolvedValue('denied')
    vi.stubGlobal('DeviceOrientationEvent', Object.assign(class extends Event {}, { requestPermission }))
    vi.resetModules()
    await open()
    const button = () => document.querySelector<HTMLElement>('.wide')
    expect(button()).toBeNull()
    vi.advanceTimersByTime(800)
    await settle()
    expect(requestPermission).not.toHaveBeenCalled()
    button()!.click()
    expect(requestPermission).toHaveBeenCalledTimes(1)
    await settle()
    expect(button()).toBeNull()
    app!.unmount()
    await open()
    vi.advanceTimersByTime(800)
    await settle()
    expect(button()).toBeNull()
  })
  it('减弱动效：东西照样摆好，但不滚、不监听方向', async () => {
    calm = coarse = true
    vi.stubGlobal('DeviceOrientationEvent', class extends Event {})
    const on = vi.spyOn(window, 'addEventListener')
    await open()
    expect(cell('badges')!.querySelector<HTMLElement>('.thing')!.style.transform).toContain('translate')
    expect(on.mock.calls.some(([t]) => t === 'deviceorientation')).toBe(false)
  })
  it('换了页面就收起', async () => {
    await open()
    route.path = '/me'
    await settle()
    expect(closed).toHaveBeenCalledTimes(1)
  })
  it('扔掉纸带可以捡回来', async () => {
    const { loadTapes } = await import('../../src/utils/keepsakes'), { runToastAction, toastState } = await import('../../src/composables/useToast')
    await open()
    cell('tapes')!.click()
    await settle()
    // 挑中的那条直接交给播放组件，两步就是两个孔
    expect(sheet()!.querySelectorAll('.tape-player .hole')).toHaveLength(2)
    document.querySelector<HTMLElement>('.toss')!.click()
    await settle()
    expect([loadTapes().length, sheet()!.textContent!.includes('还没有纸带')]).toEqual([0, true])
    runToastAction(toastState.list.at(-1)!)
    await settle()
    expect(loadTapes().map((t) => t.id)).toEqual(['x'])
  })
})

describe('抽屉把手', () => {
  it('只在客厅出现；点一下或往上一提拉开，别处用同一个开关打开', async () => {
    api.getTickets.mockRejectedValue(new Error('404'))
    api.getAchievements.mockResolvedValue([])
    Element.prototype.setPointerCapture = () => {}
    await show((await import('../../src/components/table/DrawerPull.vue')).default)
    const ui = (await import('../../src/stores/ui')).useUiStore(), pull = () => host.querySelector<HTMLElement>('.pull')
    const wait = async () => { for (let i = 0; i < 8; i++) { await vi.dynamicImportSettled(); await settle() } }
    pull()!.click()
    expect(ui.drawerOpen).toBe(true)
    await wait()
    expect(document.querySelector('.drawer')).not.toBeNull()
    ui.drawerOpen = false
    await settle()
    // 往上一提已经拉开了，浏览器补的那次点击不能再开第二次
    pull()!.dispatchEvent(new PointerEvent('pointerdown', { clientY: 700 }))
    pull()!.dispatchEvent(new PointerEvent('pointerup', { clientY: 660 }))
    expect(ui.drawerOpen).toBe(true)
    ui.drawerOpen = false
    pull()!.click()
    expect(ui.drawerOpen).toBe(false)
    route.path = '/me'
    await settle()
    expect(pull()).toBeNull()
    ui.drawerOpen = true
    await wait()
    expect(document.querySelector('.drawer')).not.toBeNull()
  })
})

describe('御神签留底', () => {
  it('抽一支记一支，新的在前，最多 30 支；当天那支照旧', () => {
    for (let i = 1; i <= 34; i++) saveFortune({ ...draw(`2026-01-${i}`, null), poem: `第${i}支` })
    const past = pastFortunes()
    expect([past.length, past[0]!.poem, past.at(-1)!.poem]).toEqual([30, '第34支', '第5支'])
    expect(JSON.parse(localStorage.getItem('fz_omikuji')!).poem).toBe('第34支')
  })
  it('有这份记录之前就抽好的今天那支也算；坏数据跳过', () => {
    const f = draw(today(), { id: 3, title: '番茄炒蛋' })
    localStorage.setItem('fz_omikuji', JSON.stringify(f))
    localStorage.setItem('fz_omikuji_log', JSON.stringify([null, 5, { day: 'x' }]))
    expect(pastFortunes()).toEqual([f])
    saveFortune({ ...f, poem: '再摇一支' })
    expect(pastFortunes().map((p) => p.poem)).toEqual(['再摇一支', f.poem])
    localStorage.setItem('fz_omikuji_log', '{坏的')
    expect(pastFortunes()).toHaveLength(1)
  })
})

describe('进房撕票', () => {
  const open = async (code: string) => { const done = vi.fn(); await show((await import('../../src/components/table/TicketTear.vue')).default, { kind: 'catan', code, onDone: done }); return done }
  const on = () => document.querySelector('.tear')
  it('演一次就收，同一个房间不再演，换个房间照演', async () => {
    const done = await open('AAAAAA')
    expect(on()!.textContent).toContain('AAAAAA')
    expect(done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2000)
    await settle()
    expect([on(), done.mock.calls.length]).toEqual([null, 1])
    app!.unmount()
    vi.resetModules()
    expect((await open('AAAAAA')).mock.calls).toHaveLength(1)
    expect(on()).toBeNull()
    app!.unmount()
    await open('BBBBBB')
    expect(on()).not.toBeNull()
  })
  it('减弱动效时不演，之后也不补', async () => {
    calm = true
    expect((await open('CCCCCC')).mock.calls).toHaveLength(1)
    calm = false
    app!.unmount()
    await open('CCCCCC')
    expect(on()).toBeNull()
  })
})
