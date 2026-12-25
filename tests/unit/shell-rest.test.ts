// @vitest-environment jsdom
/** 外壳：设置和关于用到才放进页面且动画照旧、弹窗盖住时首页动画暂停、手机粒子省着画、微信里顶栏收窄。 */
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { compileStyle, parse } from 'vue/compiler-sfc'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const media = (coarse: boolean) => (query: string) => ({ matches: coarse && /coarse/.test(query), addEventListener() {}, removeEventListener() {} })
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) }) })
/** 假的逐帧时钟 */
let frames: Map<number, FrameRequestCallback>, serial: number
const step = async () => { const now = [...frames.values()]; frames.clear(); now.forEach((f) => f(performance.now())); await nextTick() }
let app: App | undefined
beforeEach(() => {
  frames = new Map(); serial = 0
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.set(++serial, f); return serial })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames.delete(id) })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":0,"data":null}')))
  const paint = new Proxy({}, { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => paint) as never
})
afterEach(() => { app?.unmount(); app = undefined; document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules() })

async function shell(path = '/', agent = 'Chrome') {
  vi.resetModules()
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: agent })
  const pinia = createPinia(); setActivePinia(pinia)
  const blank = { render: () => null }
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', name: 'home', component: blank }, { path: '/games/:kind', name: 'game', component: blank }, { path: '/:p(.*)*', component: blank }] })
  await router.push(path)
  const AppShell = (await import('../../src/components/shell/AppShell.vue')).default
  const { useUiStore } = await import('../../src/stores/ui')
  app = createApp(AppShell).use(pinia).use(router)
  app.mount(document.body.appendChild(document.createElement('div')))
  return { ui: useUiStore(), router, root: () => document.querySelector<HTMLElement>('.shell')! }
}
const dialog = () => document.querySelector<HTMLElement>('.dialog')

describe('设置弹窗', () => {
  it('没打开过就不进页面；第一次打开有弹入动画，关闭时先放完收起动画再消失', async () => {
    const { ui, root } = await shell()
    await nextTick()
    expect(dialog()).toBeNull()
    ui.settingsOpen = true
    await vi.waitFor(() => { if (!dialog()) throw new Error('还没打开') })
    // 弹入动画的起点类名还在，说明不是凭空出现
    expect(document.querySelector('.overlay')!.className).toContain('dialog-enter')
    expect(dialog()!.textContent).toContain('四季物候')
    expect(root().dataset.covered).toBe('true')
    ui.settingsOpen = false
    await nextTick()
    expect(document.querySelector('.overlay')?.className).toContain('dialog-leave')
    expect(root().dataset.covered).toBeUndefined()
    // 设置里点「关于」：一个收起，另一个弹出
    ui.aboutOpen = true
    await vi.waitFor(() => { if (!document.body.textContent!.includes('当前模型来源')) throw new Error('还没打开') })
    expect(root().dataset.covered).toBe('true')
  }, 20_000)
})

describe('弹窗盖住计数', () => {
  it('几层弹窗都关掉才算露出来；没关就被卸载也会撤掉', async () => {
    const { covered, useCover } = await import('../../src/design-system/rest')
    const a = ref(true), b = ref(false), alive = ref(true)
    const Dialog = defineComponent({ props: { open: Boolean }, setup(props) { useCover(() => props.open); return () => null } })
    app = createApp({ render: () => [h(Dialog, { open: a.value }), alive.value ? h(Dialog, { open: b.value }) : null] })
    app.mount(document.createElement('div'))
    expect(covered.value).toBe(true)
    b.value = true; await nextTick()
    a.value = false; await nextTick()
    expect(covered.value).toBe(true)
    alive.value = false; await nextTick()
    expect(covered.value).toBe(false)
  })
  it('滚出屏幕挂上 data-rest，回来摘掉', async () => {
    let tell!: (e: Array<{ isIntersecting: boolean }>) => void
    const gone = vi.fn()
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof tell) { tell = f } observe() {} disconnect = gone })
    const { useRest } = await import('../../src/design-system/rest')
    app = createApp({ setup() { const el = ref<HTMLElement | null>(null); useRest(el); return () => h('i', { ref: el }) } })
    const host = document.createElement('div'); app.mount(host)
    tell([{ isIntersecting: true }, { isIntersecting: false }])
    expect(host.firstElementChild!.hasAttribute('data-rest')).toBe(true)
    tell([{ isIntersecting: true }])
    expect(host.firstElementChild!.hasAttribute('data-rest')).toBe(false)
    app.unmount(); app = undefined
    expect(gone).toHaveBeenCalled()
  })
})

describe('季节粒子', () => {
  async function canvas(phone: boolean) {
    vi.resetModules()
    vi.stubGlobal('matchMedia', media(phone))
    vi.stubGlobal('screen', phone ? { width: 390, height: 844 } : { width: 1920, height: 1080 })
    vi.stubGlobal('devicePixelRatio', 3)
    localStorage.setItem('fz_season', 'winter')
    const main = document.body.appendChild(document.createElement('main')); main.id = 'main'
    const host = document.body.appendChild(document.createElement('div'))
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, value: 390 })
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, value: 800 })
    const { default: SeasonCanvas } = await import('../../src/components/season/SeasonCanvas.vue')
    app = createApp(SeasonCanvas); app.mount(host)
    await nextTick()
    return { main, el: host.querySelector('canvas')! }
  }
  it('手机按 1 倍画；滚动时停住，停下 150 毫秒后接着飘，停住期间没有逐帧循环', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { main, el } = await canvas(true)
    expect(el.width).toBe(390)
    await step()
    expect(frames.size).toBe(1)
    main.dispatchEvent(new Event('scroll')); await step()
    expect(frames.size).toBe(0)
    vi.advanceTimersByTime(100); main.dispatchEvent(new Event('scroll'))
    vi.advanceTimersByTime(140); await nextTick()
    expect(frames.size).toBe(0)
    vi.advanceTimersByTime(20); await nextTick()
    expect(frames.size).toBe(1)
  })
  it('电脑上照旧：2 倍分辨率，滚动不停', async () => {
    const { main, el } = await canvas(false)
    expect(el.width).toBe(780)
    main.dispatchEvent(new Event('scroll')); await step()
    expect(frames.size).toBe(1)
  })
})

describe('季节粒子省着画', () => {
  /** 按给定的刷新率走一秒，数真正画了几次 */
  async function second(hz: number, cover = false) {
    vi.resetModules()
    vi.stubGlobal('matchMedia', media(false)); vi.stubGlobal('devicePixelRatio', 1)
    localStorage.setItem('fz_season', 'winter')
    let paints = 0
    const paint = new Proxy({}, { get: (_, key) => (key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : key === 'clearRect' ? () => { paints++ } : () => {}), set: () => true })
    HTMLCanvasElement.prototype.getContext = (() => paint) as never
    const { default: SeasonCanvas } = await import('../../src/components/season/SeasonCanvas.vue'), { useCover } = await import('../../src/design-system/rest')
    const open = ref(false), Dialog = defineComponent({ setup() { useCover(() => open.value); return () => null } })
    app = createApp({ render: () => [h(SeasonCanvas), h(Dialog)] }); app.mount(document.body.appendChild(document.createElement('div')))
    await nextTick()
    const begin = performance.now()
    const run = async (from: number, frameCount: number) => { for (let i = 1; i <= frameCount; i++) { const now = [...frames.values()]; frames.clear(); now.forEach((f) => f(begin + from + (i * 1000) / hz)); await nextTick() } }
    await run(0, hz)
    const full = paints
    if (!cover) return full
    open.value = true; await nextTick(); await run(1000, 3)
    const still = frames.size
    window.dispatchEvent(new Event('resize')); paints = 0; await run(2000, 3)
    const redrawn = paints
    open.value = false; await nextTick(); await run(3000, 1)
    return [still, redrawn, frames.size]
  }
  it.each([60, 90, 120, 144])('%i 赫兹的屏幕上每秒最多画 30 次', async (hz) => { const n = await second(hz) as number; expect(n).toBeGreaterThan(25); expect(n).toBeLessThanOrEqual(31) })
  it('电脑上被弹窗盖住也停；停着时改窗口大小会补画一次，不留空白；露出来接着飘', async () => { expect(await second(60, true)).toEqual([0, 1, 1]) })
})

describe('微信里的顶栏', () => {
  it('收窄的样式只作用于顶栏自己：游戏里也有叫 .me 的元素，不能被压扁', () => {
    const { descriptor } = parse(readFileSync('src/components/shell/AppShell.vue', 'utf8'))
    const { code } = compileStyle({ source: descriptor.styles[0]!.content, filename: 'AppShell.vue', id: 'data-v-x', scoped: true })
    const selectors = [...code.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*\.snug[^{}]*)\{/g)].flatMap((m) => m[1]!.split(/,(?![^(]*\))/)).map((x) => x.trim())
    expect(selectors.length).toBeGreaterThan(5)
    // 每条的最后一截都要带上作用域标记；.mark 是顶栏里子组件的，靠前一截限定
    for (const one of selectors) expect(one).toMatch(/\[data-v-x\][^ ]*$|\.topbar\[data-v-x\] \.mark$/)
  })
  const WX = 'iPhone MicroMessenger/8.0.50'
  it('对局和等待室收窄，其他页面、其他浏览器不变', async () => {
    const wx = await shell('/games/uno?room=ABCDEF', WX)
    expect(wx.root().classList.contains('snug')).toBe(true)
    await wx.router.push('/games/uno'); await nextTick()
    expect(wx.root().classList.contains('snug')).toBe(false)
    wx.ui.immersive = true; await nextTick()
    expect(wx.root().classList.contains('snug')).toBe(true)
    app!.unmount(); app = undefined
    const plain = await shell('/games/uno?room=ABCDEF')
    plain.ui.immersive = true; await nextTick()
    expect(plain.root().classList.contains('snug')).toBe(false)
  }, 20_000)
})
