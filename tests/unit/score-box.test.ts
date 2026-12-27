// @vitest-environment jsdom
/** 成绩不丢：先存本机再交、没交成自动补交、只补自己的；跳一跳和方块中途离开也记；单机桌游离开前先问。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, shallowReactive, type App } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { ApiError } from '../../src/api/request'
import { toastState } from '../../src/composables/useToast'
import { gameById } from '../../src/games/catalog'
import { useAuthStore } from '../../src/stores/auth'

const api = vi.hoisted(() => ({ submit: vi.fn(), get: vi.fn() }))
const world = vi.hoisted(() => ({ on: null as any, jumps: 7 }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), submitScore: api.submit, getLeaderboard: api.get }))
vi.mock('../../src/games/jump/world', () => ({ JumpWorld: class { get jumps() { return world.jumps } constructor(_: unknown, on: object) { world.on = on; world.jumps = 7 } setDark() {} resize() {} reset() {} press() {} release() {} destroy() {} } }))
vi.mock('../../src/games/tetris/render', () => ({ Stage: class { calm = true; [k: string]: unknown; constructor() { return new Proxy(this, { get: (t, k) => (k in t ? t[k as string] : () => false) }) } } }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))

const jwt = (id: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp: 9e9 }))}.s`
const saved = (over = {}) => ({ best: 80, record: false, unlocked: [], ...over })
const box = () => JSON.parse(localStorage.getItem('fz_scores') ?? '[]') as Array<{ id: string; uid: number; score: number }>
const settle = async (ms = 0) => { for (let i = 0; i < 8; i++) { await vi.advanceTimersByTimeAsync(i ? 0 : ms); await nextTick() } }
let kit: typeof import('../../src/utils/scoreBox'), app: App | null = null
const run = (over = {}) => ({ id: 'run-00000001', game: 'jump', score: 80, ...over })
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] })
  vi.resetModules()
  localStorage.clear()
  setActivePinia(createPinia())
  api.submit.mockReset().mockResolvedValue(saved()); api.get.mockReset().mockResolvedValue({ items: [], me: null, modes: ['solo'], metric: 'high_score', unit: '分' })
  kit = await import('../../src/utils/scoreBox')
  await login(1)
})
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; toastState.list.length = 0; vi.useRealTimers() })
async function login(id: number | null) { (await import('../../src/stores/auth')).useAuthStore().token = id === null ? '' : jwt(id); useAuthStore().token = id === null ? '' : jwt(id) }

describe('成绩小盒子', () => {
  it('交成了就拿掉；断网、忙、过期都留着，内容不合格的不留', async () => {
    expect(await kit.settleScore(run())).toMatchObject({ ok: true, best: 80 })
    expect(box()).toEqual([])
    const { ApiError: Err } = await import('../../src/api/request')
    for (const [error, kept] of [[new TypeError('Failed to fetch'), true], [new Err(408, '慢'), true], [new Err(429, '太频繁'), true], [new Err(503, '忙'), true], [new Err(401, '过期'), true], [new Err(400, '不对'), false], [new Err(422, '不对'), false]] as const) {
      api.submit.mockRejectedValueOnce(error)
      expect([(await kit.settleScore(run()) as { kept: boolean }).kept, box().length]).toEqual([kept, kept ? 1 : 0])
      localStorage.clear()
    }
  })
  it('没交成的隔一会儿自动再交，带同一个编号，越等越久；补上了也不出声', async () => {
    api.submit.mockRejectedValueOnce(new TypeError()).mockRejectedValueOnce(new TypeError())
    await kit.settleScore(run())
    await settle(4900)
    expect(api.submit).toHaveBeenCalledTimes(1)
    await settle(200)
    expect(api.submit).toHaveBeenCalledTimes(2)
    await settle(20_100)
    expect(api.submit.mock.calls.map((c) => [c[1], c[4]])).toEqual([[80, 'run-00000001'], [80, 'run-00000001'], [80, 'run-00000001']])
    expect(box()).toEqual([])
    await settle(600_000)
    expect(api.submit).toHaveBeenCalledTimes(3)
    expect((await import('../../src/composables/useToast')).toastState.list).toEqual([])
  })
  it('只补自己的；别人的留给他自己，一周以上的丢掉，坏数据不碍事', async () => {
    const at = Date.now()
    localStorage.setItem('fz_scores', JSON.stringify([null, { id: 'x' }, { ...run({ id: 'mine-0001' }), uid: 1, at }, { ...run({ id: 'other-001' }), uid: 2, at }, { ...run({ id: 'old-00001' }), uid: 1, at: at - 8 * 86400_000 }]))
    await kit.flushScores()
    expect([api.submit.mock.calls.map((c) => c[4]), box().map((s) => s.id)]).toEqual([['mine-0001'], ['other-001']])
    await login(null); await kit.flushScores()
    await login(2); await kit.flushScores()
    expect([api.submit.mock.calls.length, box()]).toEqual([2, []])
  })
  it('有一局交不动就先停，不会把服务器打个不停；同时叫两次只跑一轮', async () => {
    const at = Date.now()
    localStorage.setItem('fz_scores', JSON.stringify([1, 2, 3].map((n) => ({ ...run({ id: `run-0000000${n}` }), uid: 1, at }))))
    api.submit.mockRejectedValueOnce(new ApiError(429, '太频繁'))
    await Promise.all([kit.flushScores(), kit.flushScores()])
    expect([api.submit.mock.calls.length, box().length]).toEqual([1, 3])
    await settle(5_100)
    expect([api.submit.mock.calls.length, box().length]).toEqual([4, 0])
  })
  it('边玩边存的那一局，这一页自己会交：补交时跳过；重新打开后才补', async () => {
    kit.draftScore(run({ score: 30 })); kit.draftScore(run({ score: 50 }))
    expect(box()).toMatchObject([{ id: 'run-00000001', score: 50 }])
    await kit.flushScores()
    expect(api.submit).not.toHaveBeenCalled()
    vi.resetModules()
    const next = await import('../../src/utils/scoreBox')
    ;(await import('../../src/stores/auth')).useAuthStore().token = jwt(1)
    await next.flushScores()
    expect([api.submit.mock.calls[0]![1], box()]).toEqual([50, []])
  })
  it('本机存不了时照样能交', async () => {
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    expect(await kit.settleScore(run())).toMatchObject({ ok: true })
    api.submit.mockRejectedValueOnce(new TypeError())
    expect(await kit.settleScore(run())).toMatchObject({ ok: false, kept: false })
    set.mockRestore()
  })
  it('正在补交旧的一份时，这一局又打出更高的分：高分留着，接着交', async () => {
    const old = { ...run({ id: 'old-00001', score: 9 }), uid: 1, at: Date.now() }
    localStorage.setItem('fz_scores', JSON.stringify([old]))
    kit.draftScore(run({ score: 80 }))
    let finish!: (v: object) => void
    api.submit.mockImplementationOnce(() => new Promise((ok) => { finish = ok }))
    const flushing = kit.flushScores()
    await settle()
    api.submit.mockRejectedValueOnce(new TypeError()) // 120 分打完，没交成
    expect(await kit.settleScore(run({ score: 120 }))).toMatchObject({ ok: false, kept: true })
    finish(saved()); await flushing; await settle(5_100)
    expect([api.submit.mock.calls.map((c) => `${c[4]}=${c[1]}`), box()]).toEqual([['old-00001=9', 'run-00000001=120', 'run-00000001=120'], []])
  })
  it('另一个标签页正在补交 80，这边涨到了 120：120 不会被拿掉', async () => {
    kit.draftScore(run({ score: 80 }))
    vi.resetModules()
    const other = await import('../../src/utils/scoreBox')
    ;(await import('../../src/stores/auth')).useAuthStore().token = jwt(1)
    let finish!: (v: object) => void
    api.submit.mockImplementationOnce(() => new Promise((ok) => { finish = ok }))
    const flushing = other.flushScores()
    await settle()
    kit.draftScore(run({ score: 120 }))
    finish(saved()); await flushing
    expect(box()).toMatchObject([{ score: 120 }])
  })
  it('局中登录过期：接着玩到的分照存，重新登录后补上', async () => {
    kit.draftScore(run({ score: 80 }))
    await login(null)
    kit.draftScore(run({ score: 100 }))
    expect(await kit.settleScore(run({ score: 120 }))).toEqual({ ok: false, kept: true, message: '登录过期了', later: '先存在这台设备上了，重新登录后自动补交' })
    expect(await kit.settleScore(run({ id: 'board-0001', score: 50 }), 1)).toMatchObject({ kept: true }) // 桌游没有草稿，靠开局时记下的账号
    expect(api.submit).not.toHaveBeenCalled()
    await login(1); await kit.flushScores()
    expect(api.submit.mock.calls.map((c) => c[1])).toEqual([120, 50])
  })
  it('服务器单单处理不了某一局时，不挡住后面的；接连三局不行就先停', async () => {
    const at = Date.now(), Err = (await import('../../src/api/request')).ApiError
    const fill = (n: number) => localStorage.setItem('fz_scores', JSON.stringify(Array.from({ length: n }, (_, i) => ({ ...run({ id: `run-0000000${i}` }), uid: 1, at }))))
    fill(3); api.submit.mockRejectedValueOnce(new Err(500, '坏'))
    await kit.flushScores()
    expect(box().map((s) => s.id)).toEqual(['run-00000000'])
    api.submit.mockReset().mockRejectedValue(new Err(502, '坏')); fill(6)
    await kit.flushScores()
    expect([api.submit.mock.calls.length, box().length]).toEqual([3, 6])
  })
  it('交到一半换了账号：新账号的过一会儿也会补', async () => {
    const at = Date.now()
    localStorage.setItem('fz_scores', JSON.stringify([{ ...run({ id: 'a-0000001' }), uid: 1, at }, { ...run({ id: 'a-0000002' }), uid: 1, at }, { ...run({ id: 'b-0000001' }), uid: 2, at }]))
    let finish!: (v: object) => void
    api.submit.mockImplementationOnce(() => new Promise((ok) => { finish = ok }))
    const flushing = kit.flushScores()
    await settle(); await login(2)
    finish(saved()); await flushing; await settle(5_100)
    expect([api.submit.mock.calls.map((c) => c[4]), box().map((s) => s.id)]).toEqual([['a-0000001', 'b-0000001'], ['a-0000002']])
  })
  it('本机满了只存下较低的那份：不说已经存好', async () => {
    kit.draftScore(run({ score: 80 }))
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    api.submit.mockRejectedValueOnce(new TypeError())
    expect(await kit.settleScore(run({ score: 120 }))).toMatchObject({ ok: false, kept: false })
    set.mockRestore()
  })
  it('没登录不存也不交', async () => {
    await login(null)
    kit.draftScore(run())
    expect(await kit.settleScore(run())).toMatchObject({ ok: false, kept: false, message: '登录后才能记成绩' })
    expect([api.submit.mock.calls.length, box()]).toEqual([0, []])
  })
})

describe('中途离开也记分', () => {
  const toasts = async () => (await import('../../src/composables/useToast')).toastState.list.map((t) => t.text)
  async function jump() {
    const View = (await import('../../src/games/jump/View.vue')).default
    const gone = vi.fn()
    app = createApp({ render: () => h(View as never, { conn: null, meta: { id: 'jump', name: '跳一跳' }, rules: [], onExit: gone }) })
    app.use(createPinia())
    ;(await import('../../src/stores/auth')).useAuthStore().token = jwt(1)
    app.mount(document.body.appendChild(document.createElement('div')))
    await settle()
    return gone
  }
  it('跳一跳：跳到 80 分点返回，80 分照记，不出声', async () => {
    await jump()
    world.jumps = 6; world.on.score(30, 1)
    expect(box()).toMatchObject([{ score: 30 }])
    world.jumps = 7; world.on.score(80, 3)
    expect(box()).toMatchObject([{ score: 80 }])
    app!.unmount(); app = null
    await settle()
    expect(api.submit.mock.calls).toEqual([['jump', 80, { jumps: 7 }, undefined, expect.any(String)]])
    expect([await toasts(), box()]).toEqual([[], []])
  })
  it('跳一跳：自动存档间隙退出，按最后一次落地记分', async () => {
    await jump()
    world.jumps = 9; world.on.score(90, 1)
    world.jumps = 10; world.on.score(100, 1)
    expect(box()).toMatchObject([{ score: 90 }])
    app!.unmount(); app = null
    await settle()
    expect(api.submit.mock.calls).toEqual([['jump', 100, { jumps: 10 }, undefined, expect.any(String)]])
    expect(box()).toEqual([])
  })
  it('跳一跳：离开时断网也不出声，会自动补交；真的记不上才说', async () => {
    api.submit.mockRejectedValueOnce(new TypeError())
    await jump()
    world.on.score(80, 3)
    app!.unmount(); app = null
    await settle()
    expect([await toasts(), box().length]).toEqual([[], 1])
    localStorage.clear()
    api.submit.mockRejectedValueOnce(new (await import('../../src/api/request')).ApiError(400, '成绩超出合理范围'))
    await jump()
    world.on.score(80, 3)
    app!.unmount(); app = null
    await settle()
    expect([await toasts(), box().length]).toEqual([['跳一跳 80 分没有记上：成绩超出合理范围'], 0])
  })
  it('跳一跳：掉下去照常结算，离开时不再交第二次；重来是新的一局', async () => {
    await jump()
    world.on.score(80, 3); world.on.over(80, 9)
    await settle()
    ;[...document.querySelectorAll('button')].find((b) => b.textContent!.includes('再来一次'))!.click()
    await settle()
    world.on.score(0, 0); world.on.score(20, 1); world.on.over(20, 3)
    await settle()
    app!.unmount(); app = null
    await settle()
    expect(api.submit.mock.calls.map((c) => c[1])).toEqual([80, 20])
    expect(new Set(api.submit.mock.calls.map((c) => c[4])).size).toBe(2)
  })
  it('跳一跳：一步没跳就走，什么也不交', async () => {
    await jump()
    world.on.score(0, 0)
    app!.unmount(); app = null
    await settle()
    expect(api.submit).not.toHaveBeenCalled()
  })
  it('跳一跳：交的时候断网，写明分数还在', async () => {
    api.submit.mockRejectedValue(new TypeError())
    await jump()
    world.on.score(80, 3); world.on.over(80, 9)
    await settle()
    expect(document.querySelector('.over [role=alert]')!.textContent).toBe('网络断开了。成绩先存在这台设备上了，网络好了自动补交')
    expect(box()).toMatchObject([{ score: 80 }])
  })
})

describe('单机桌游离开前先问', () => {
  async function table(over: { log?: unknown[]; result?: object | null; humans?: number; id?: string; module?: object } = {}) {
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default
    const { LocalSession } = await import('../../src/games/core/session')
    const players = [0, 1].map((seat) => ({ seat, id: `p${seat}`, name: `P${seat}`, avatar: null, kind: seat < (over.humans ?? 1) ? 'human' : 'ai', difficulty: 'easy', connected: true, autopilot: false }))
    const session = Object.assign(shallowReactive(Object.create(LocalSession.prototype)), { data: { players, result: over.result ?? null, mySeat: 0, state: {}, thinking: null, epoch: 0, undoable: 0 }, replay: { log: over.log ?? [{ seat: 1 }, { seat: 0 }], startedAt: 0, players, options: {} }, module: { engine: { active: () => [0] } }, onEvents: () => () => {} })
    const emitted = vi.fn()
    const Page = defineComponent(() => () => h(GameTable as never, { meta: gameById((over.id ?? 'azul') as never), module: { engine: {}, ...over.module }, view: defineComponent(() => () => h('div')), session, conn: null, onExit: emitted }))
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => h('p', '首页') } }, { path: '/games', component: { render: () => h('p', '大厅') } }, { path: '/games/:kind', component: Page }] })
    await router.push('/games'); await router.push('/games/azul')
    app = createApp({ render: () => h(RouterView) })
    app.use(createPinia()).use(router).mount(document.body.appendChild(document.createElement('div')))
    await settle()
    const press = async (t: string) => { [...document.querySelectorAll('button')].filter((b) => b.textContent!.trim() === t).at(-1)!.click(); await settle() }
    const quit = async () => { document.querySelector<HTMLButtonElement>('.choice.bye')!.click(); await settle() }
    return { router, emitted, quit, press, at: () => router.currentRoute.value.path, asked: () => document.querySelector('[role=dialog]')?.textContent ?? '' }
  }
  it('返回手势先拦下来问，说清不计成绩；确认后去原来想去的地方', async () => {
    const t = await table()
    await t.router.push('/'); await settle()
    expect([t.at(), t.asked()]).toEqual(['/games/azul', expect.stringContaining('没打完的这一局不计成绩')])
    await t.press('继续玩')
    expect(t.at()).toBe('/games/azul')
    await t.router.push('/'); await settle()
    await t.quit()
    expect([t.at(), t.emitted.mock.calls.length]).toEqual(['/', 0])
  })
  it('从页面上的返回按钮离开，回开局设置，不会跳到上次想去的地方', async () => {
    const t = await table()
    await t.router.push('/'); await settle(); await t.press('继续玩')
    document.querySelector<HTMLButtonElement>('[aria-label="离开对局"]')!.click(); await settle()
    await t.quit()
    expect([t.at(), t.emitted.mock.calls.length]).toEqual(['/games/azul', 1])
  })
  it('换到另一款游戏也问', async () => {
    const t = await table()
    await t.router.push('/games/uno'); await settle()
    expect([t.at(), !!t.asked()]).toEqual(['/games/azul', true])
  })
  it.each([['还没动过', { log: [] }], ['只有电脑先走了', { log: [{ seat: 1 }] }], ['已经打完', { result: { winners: [0] } }], ['方块自己会记分', { module: { realtime: { leave: '', leaveSolo: '' } } }]])('%s：直接走', async (_, over) => {
    const t = await table(over)
    await t.router.push('/'); await settle()
    expect(t.at()).toBe('/')
  })
  it.each([['同屏多人', { humans: 2 }], ['只比胜场的游戏', { id: 'gomoku' }]])('%s：照样问，但不提成绩（本来就不记）', async (_, over) => {
    const t = await table(over)
    await t.router.push('/'); await settle()
    expect(t.asked()).toContain('收桌，进度不留。')
  })
  it('确认了离开但没走成（比如要先登录）：留在原地，下次还会问', async () => {
    const t = await table()
    await t.router.push('/'); await settle()
    const off = t.router.beforeEach(() => false) // 登录守卫拦下来时就是这样
    await t.quit(); await settle(900)
    off()
    expect(t.at()).toBe('/games/azul')
    await t.router.push('/'); await settle() // 不复位的话，这一下会不问就走
    expect([t.at(), !!t.asked()]).toEqual(['/games/azul', true])
  })
  it('确认离开以后，浏览器不再拦第二次', async () => {
    const t = await table()
    await t.router.push('/'); await settle()
    vi.spyOn(t.router, 'push').mockResolvedValueOnce(undefined as never)
    await t.quit()
    const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e)
    expect(e.defaultPrevented).toBe(false)
  })
  it('刷新或关页面：没打完才拦', async () => {
    await table()
    const unload = () => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented }
    expect(unload()).toBe(true)
    app!.unmount(); app = null
    expect(unload()).toBe(false)
  })
})
