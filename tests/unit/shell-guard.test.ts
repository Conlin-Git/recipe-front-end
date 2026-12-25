// @vitest-environment jsdom
/** 外壳兜底：弹窗的代码没下载成要说一声；第一页没取到不留空白；开着弹窗按返回先关弹窗；发版以后提示刷新。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App, type Component } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

const m = vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  // 每条用例都换一套新的路由，上一套留在 window 上的返回监听要摘干净
  const pops: Array<[EventListener, unknown]> = [], add = window.addEventListener.bind(window)
  window.addEventListener = ((type: string, f: EventListener, o?: unknown) => { if (type === 'popstate') pops.push([f, o]); add(type, f, o as never) }) as never
  return { lost: new Set<string>(), unhook: () => { for (const [f, o] of pops.splice(0)) window.removeEventListener('popstate', f, o as never) } }
})
const gone = (name: string) => { throw new TypeError(`Failed to fetch dynamically imported module: https://x/assets/${name}-old.js`) }
vi.mock('../../src/components/auth/AuthDialog.vue', async (load) => (m.lost.has('登录框') ? gone('AuthDialog') : load()))
vi.mock('../../src/components/shell/CommandPalette.vue', async (load) => (m.lost.has('快速跳转') ? gone('CommandPalette') : load()))
vi.mock('../../src/components/table/TableHourglass.vue', async (load) => (m.lost.has('沙漏') ? gone('TableHourglass') : load()))
vi.mock('../../src/components/life/NoteComposer.vue', async (load) => (m.lost.has('便条') ? gone('NoteComposer') : load()))
vi.mock('../../src/components/shell/WindowLight.vue', async (load) => (m.lost.has('窗影') ? gone('WindowLight') : load()))

const jwt = `h.${btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 86400 }))}.s`
const settle = async (n = 12) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 5)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text) || b.getAttribute('aria-label') === text)!
/** 正在收起的不算 */
const dialogs = () => [...document.querySelectorAll('.overlay:not(.dialog-leave-active) [role=dialog] h2')].map((el) => el.textContent)
let app: App | null = null
const EMPTY: Array<[RegExp, unknown]> = [[/life\/today/, { rooms: 0, wordle_done: false, note: '' }], [/notes\/featured/, { total: 0, notes: [] }], [/users\/me$/, { id: 7, username: 'u' }], [/zines|volunteers|conversations|achievements|tickets/, []]]
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); sessionStorage.clear(); m.lost.clear()
  for (const level of ['warn', 'error'] as const) vi.spyOn(console, level).mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify({ code: 0, data: EMPTY.find(([at]) => at.test(url))?.[1] ?? null }))))
})
afterEach(() => { app?.unmount(); app = null; m.unhook(); document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'onLine'); Reflect.deleteProperty(navigator, 'serviceWorker') })

/** boot：像真的打开网站那样，第一次跳转由挂上路由时发起 */
async function open(path: string, extra?: Component, boot = false) {
  localStorage.setItem('recipe_token', jwt)
  const pinia = createPinia(); setActivePinia(pinia)
  const { router } = await import('../../src/router')
  const Shell = (await import('../../src/components/shell/AppShell.vue')).default
  if (extra) router.addRoute({ path: '/desk', component: extra })
  router.addRoute({ path: '/stale', component: () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Stale.js')) })
  if (!boot) await router.replace(path).catch(() => {})
  app = createApp({ render: () => h(Shell as Component) }).use(pinia).use(router)
  await router.isReady().catch(() => {})
  app.config.errorHandler = () => {}
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
  const { useUiStore } = await import('../../src/stores/ui'), { useAuthStore } = await import('../../src/stores/auth'), { toastState } = await import('../../src/composables/useToast')
  return { router, ui: useUiStore(), auth: useAuthStore(), toasts: () => toastState.list.map((t) => t.text), at: () => [router.currentRoute.value.path, location.pathname] }
}
const back = async () => { history.back(); await settle() }

describe('点了才下载的弹窗没下载成', () => {
  // 这条要排在前面：装饰层在别的用例里正常下载过以后，就换不成失败的了
  it('自己出现的装饰层没下载成：不出现，也不打扰', async () => {
    m.lost = new Set(['窗影'])
    const s = await open('/')
    expect([$('.window-light'), s.toasts(), !!$('.home')]).toEqual([null, [], true])
  }, 20_000)
  it('收回打开状态，说一声，给「刷新」；再点还会再说', async () => {
    m.lost = new Set(['登录框', '快速跳转', '沙漏', '便条'])
    const s = await open('/')
    const { toastState } = await import('../../src/composables/useToast')
    for (const [name, run, shut] of [
      ['登录框', () => s.ui.requireLogin(), () => !s.ui.authOpen], ['快速跳转', () => button('快速跳转').click(), () => !s.ui.commandOpen], ['沙漏', () => button('玻璃沙漏计时').click(), () => !s.ui.hourglassOpen], ['便条', () => button('+ 贴一张').click(), () => true],
    ] as const) {
      for (let i = 0; i < 2; i++) {
        toastState.list.splice(0)
        run(); await settle()
        expect([name, s.toasts(), toastState.list[0]?.action?.label, shut()]).toEqual([name, [`${name}没有加载出来，刷新一下再试`], '刷新', true])
      }
    }
  }, 20_000)
})

describe('打开网站的第一页就没取到', () => {
  const online = (on: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, value: on })
  function watchReload() { const reload = vi.fn(), { host, protocol, origin, href } = location; vi.stubGlobal('location', { host, protocol, origin, href, pathname: '/stale', search: '', hash: '', assign: vi.fn(), replace() {}, reload }); return reload }
  it('刷新补救过还不行：说明原因，给「重试」，连上网自己再来', async () => {
    online(false)
    sessionStorage.setItem('afu_chunk_reload', '/stale')
    const reload = watchReload()
    await open('/stale', undefined, true)
    expect($('#main')!.textContent).toContain('这一页没有加载出来')
    expect($('#main')!.textContent).toContain('网络断着')
    button('重试').click()
    expect(reload).toHaveBeenCalledTimes(1)
    online(true); dispatchEvent(new Event('online'))
    expect(reload).toHaveBeenCalledTimes(2)
  }, 20_000)
  it('还没补救过的：照旧先自己刷新一次', async () => {
    watchReload()
    await open('/stale', undefined, true)
    await vi.waitFor(() => expect(location.assign).toHaveBeenCalledWith('/stale'))
    expect($('#main')!.textContent).not.toContain('这一页没有加载出来')
  }, 20_000)
  it('平时没有这块', async () => { await open('/'); expect($('#main')!.textContent).not.toContain('这一页没有加载出来') }, 20_000)
})

describe('开着弹窗按返回键', () => {
  it('先关最上面那层，人留在原页，地址不动；再按才真的退', async () => {
    const s = await open('/')
    await s.router.push('/kitchen'); await s.router.push('/life/checkins'); await settle()
    const position = history.state.position
    button('打卡').click(); s.ui.settingsOpen = true
    await vi.waitFor(() => expect(dialogs()).toEqual(['美食打卡', '设置'])); await settle()
    await back()
    expect([dialogs(), s.at(), history.state.position]).toEqual([['美食打卡'], ['/life/checkins', '/life/checkins'], position])
    await back()
    expect([dialogs(), s.at(), history.state.position]).toEqual([[], ['/life/checkins', '/life/checkins'], position])
    await back()
    expect(s.at()).toEqual(['/kitchen', '/kitchen'])
  }, 20_000)
  it('命令面板、抽屉也一样；从面板里选了地方照常跳', async () => {
    const s = await open('/')
    await s.router.push('/kitchen'); await settle()
    s.ui.commandOpen = true; await vi.waitFor(() => { if (!$('.palette')) throw new Error('还没开') })
    await back()
    expect([$('.palette'), s.at()]).toEqual([null, ['/kitchen', '/kitchen']])
    s.ui.commandOpen = true; await vi.waitFor(() => { if (!$('.palette')) throw new Error('还没开') })
    ;[...document.querySelectorAll<HTMLElement>('.palette li')].find((li) => li.textContent!.includes('美食打卡'))!.click(); await settle()
    expect([$('.palette'), s.at()]).toEqual([null, ['/life/checkins', '/life/checkins']])
    const { covered } = await import('../../src/design-system/rest')
    s.ui.drawerOpen = true; await vi.waitFor(() => { if (!covered.value) throw new Error('抽屉还没开') }, 3000); await settle()
    await back()
    expect([covered.value, s.at()[0]]).toEqual([false, '/life/checkins'])
  }, 20_000)
  it('前进键照常往前走', async () => {
    const s = await open('/')
    await s.router.push('/kitchen'); await s.router.push('/life/checkins'); await settle()
    await back()
    s.ui.settingsOpen = true; await vi.waitFor(() => expect(dialogs()).toEqual(['设置'])); await settle()
    history.forward(); await settle()
    expect(s.at()).toEqual(['/life/checkins', '/life/checkins'])
  }, 20_000)
  it('关不得的弹窗、叫它关却不关的弹窗：不把人困住，还是能退', async () => {
    for (const [persistent, presses] of [[true, 1], [false, 2]] as const) {
      const BaseDialog = (await import('../../src/components/common/BaseDialog.vue')).default
      const s = await open('/', { render: () => h(BaseDialog, { open: true, title: '不肯关', persistent }) })
      await s.router.push('/desk'); await settle()
      for (let i = 1; i < presses; i++) { await back(); expect(s.at()[0]).toBe('/desk') }
      await back()
      expect(s.at()).toEqual(['/', '/'])
      app!.unmount(); m.unhook(); document.body.replaceChildren(); vi.resetModules()
    }
  }, 20_000)
  it('关弹窗会接着换页的（登录到期按返回不登了）：先退回原处再关，地址和页面对得上', async () => {
    const s = await open('/')
    await s.router.push('/kitchen'); await s.router.push('/life/checkins'); await settle()
    const position = history.state.position
    s.auth.expire(s.auth.token, s.auth.sessionVersion)
    await vi.waitFor(() => expect(dialogs()).toEqual(['欢迎回来'])); await settle()
    await back()
    expect([dialogs(), s.at(), history.state.position, s.auth.expired]).toEqual([[], ['/', '/'], position, false])
    await back()
    // 厨房要登录：又弹登录框，页面不动
    expect(s.router.currentRoute.value.path).toBe('/')
  }, 20_000)
  /** 照对局页的样子：离开先问，选好了再退 */
  it('页面自己的离开询问：没有弹窗时照旧先问；问的时候再按返回是「再想想」；选了离开就真的退', async () => {
    const BaseDialog = (await import('../../src/components/common/BaseDialog.vue')).default, { depart } = await import('../../src/utils/depart')
    const asking = ref(false), rules = ref(false), undo = vi.fn()
    let steps = 0, sure = false
    const s = await open('/', { setup() {
      const here = history.state.position
      onBeforeRouteLeave(() => { if (sure) return; steps = history.state.position - here; asking.value = true; return false })
      return () => [h(BaseDialog, { open: rules.value, title: '规则', onClose: () => { rules.value = false } }), h(BaseDialog, { open: asking.value, title: '离开吗', onClose: () => { asking.value = false } })]
    } })
    await s.router.push('/kitchen'); await s.router.push('/desk'); await settle()
    rules.value = true; await settle()
    await back()
    expect([rules.value, asking.value, s.at()]).toEqual([false, false, ['/desk', '/desk']]) // 只关规则，不问
    await back()
    expect([asking.value, steps, s.at()]).toEqual([true, -1, ['/desk', '/desk']])
    await back()
    expect([asking.value, s.at()]).toEqual([false, ['/desk', '/desk']])
    await back()
    expect(asking.value).toBe(true)
    // 选「离开」：哪怕还有别的弹窗开着也不拦
    sure = true; rules.value = true; asking.value = false; await nextTick()
    depart(s.router, '/kitchen', steps, undo); await settle(20)
    expect([s.at(), undo.mock.calls.length]).toEqual([['/kitchen', '/kitchen'], 0])
  }, 20_000)
  it('真的对局：开着规则按返回只关规则；再按才问要不要离开；选不玩了回到原来那页', async () => {
    const s = await open('/')
    await s.router.push('/kitchen'); await s.router.push('/games/gomoku')
    await vi.waitFor(() => { if (!document.querySelector('.setup-scroll button')) throw new Error('还没到开局页') }, 8000); await settle()
    const { desk } = await import('../../src/games/core/keeper')
    ;[...document.querySelectorAll('button')].find((b) => /开始|开局|坐下|单机/.test(b.textContent!) && b.classList.contains('primary'))?.click()
    await vi.waitFor(() => { if (!desk.session?.state) throw new Error('还没开局') }, 5000)
    const session = desk.session as unknown as { dispatch: (a: unknown) => void; isMyTurn: boolean; replay: { log: Array<{ seat: number }> } }
    // 谁先手是抽的：等轮到自己，真的落了子，离开才会问
    await vi.waitFor(() => { if (!session.isMyTurn) throw new Error('还没轮到') }, 8000)
    session.dispatch({ type: 'place', at: 0 }); await settle(20)
    expect(session.replay.log.some((step) => step.seat === 0)).toBe(true)
    $('[aria-label^="更多"]')!.click(); await settle()
    expect(dialogs()).toHaveLength(1)
    await back()
    expect([dialogs(), s.at()]).toEqual([[], ['/games/gomoku', '/games/gomoku']])
    await back()
    expect([dialogs().length, s.at()]).toEqual([1, ['/games/gomoku', '/games/gomoku']])
    await back()
    expect([dialogs(), s.at()]).toEqual([[], ['/games/gomoku', '/games/gomoku']])
    await back()
    button('不玩了').click(); await settle(20)
    expect([dialogs(), s.at(), desk.session]).toEqual([[], ['/kitchen', '/kitchen'], null])
  }, 30_000)
})

describe('发版以后还开着的页面', () => {
  const MIN = 60_000
  async function watching(controller: object | null = { v: 1 }, keeper?: object) {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(1_000_000_000_000)
    const worker = Object.assign(new EventTarget(), { controller, getRegistration: async () => registration }), registration = { installing: null as object | null, waiting: null, update: vi.fn(async () => {}) }
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker })
    const route = ref({ name: 'home' as string })
    const { watchVersion } = await import('../../src/components/shell/freshness'), { toastState } = await import('../../src/composables/useToast'), { awayTable } = await import('../../src/games/core/away')
    watchVersion({ currentRoute: route } as never, keeper as never)
    const look = async (minutes: number) => { vi.setSystemTime(Date.now() + minutes * MIN); document.dispatchEvent(new Event('visibilitychange')); await settle(3) }
    /** 发一版：下次去问就开始装，装好马上接管 */
    const release = () => registration.update.mockImplementation(async () => { registration.installing = {}; setTimeout(() => { worker.controller = { v: 2 }; registration.installing = null; worker.dispatchEvent(new Event('controllerchange')) }) })
    return { registration, route, look, release, awayTable, toasts: () => toastState.list.map((t) => [t.text, t.action?.label]) }
  }
  afterEach(() => { vi.useRealTimers() })
  it('切回来时去看，至少隔半小时；有新版才提示，不自己刷', async () => {
    const s = await watching()
    await s.look(10)
    expect(s.registration.update).not.toHaveBeenCalled()
    await s.look(25)
    expect([s.registration.update.mock.calls.length, s.toasts()]).toEqual([1, []])
    s.release()
    await s.look(5); expect(s.registration.update).toHaveBeenCalledTimes(1)
    await s.look(31)
    expect(s.toasts()).toEqual([['有新版本，刷新一下就换上', '刷新']])
  })
  it('正在对局、或者有一桌暂时离开着：先不说，离开了再说', async () => {
    const s = await watching(); s.release()
    s.route.value = { name: 'game' }
    await s.look(40)
    expect(s.toasts()).toEqual([])
    s.awayTable.value = { path: '/games/uno', kind: 'uno', name: 'UNO', online: true, at: 0 }
    s.route.value = { name: 'kitchen' }; await settle(2)
    expect(s.toasts()).toEqual([])
    s.awayTable.value = null; await settle(2)
    expect(s.toasts()).toHaveLength(1)
  })
  it('闲下来之前离线脚本已经换成新版：按打开那一刻的算，照样提示', async () => {
    const s = await watching({ v: 2 }, { v: 1 })
    await s.look(40)
    expect(s.toasts()).toHaveLength(1)
  })
  it('头一次来，离线脚本刚装上，不算新版', async () => {
    const s = await watching(null)
    ;(navigator.serviceWorker as unknown as { controller: object }).controller = { v: 1 }
    await s.look(40)
    expect(s.toasts()).toEqual([])
  })
})
