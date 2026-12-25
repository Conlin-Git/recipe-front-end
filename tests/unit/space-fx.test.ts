// @vitest-environment jsdom
/** 四大空间的动效：翻牌入座、灯会晃、方糖推杯子、窗外的光、水彩换季。看的是什么时候出现、什么时候收干净。 */
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { lightAt } from '../../src/components/shell/windowLight'
import { kicked, REST, SWING_MS, swingAt, swingFrames } from '../../src/components/shell/pendulum'

const m = vi.hoisted(() => ({ calm: false, play: vi.fn() }))
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: m.play, vibrate: () => {} }))
// 这里测的是平时换季；过年那几天换不了季，另有用例。不然到了那几天跑测试会挂
vi.mock('../../src/design-system/festival', async (load) => ({ ...(await load<object>()), springOf: () => null }))
vi.mock('../../src/api/life', async (load) => ({ ...(await load<object>()), getMascot: vi.fn(async () => { throw new Error('没有') }), listZines: vi.fn(async () => []) }))
vi.mock('../../src/api/rooms', async (load) => ({ ...(await load<object>()), listRooms: vi.fn(async () => []), getBoardOverview: vi.fn(async () => ({})), getLeaderboard: vi.fn(async () => { throw new Error('没有') }) }))
vi.stubGlobal('matchMedia', (q: string) => ({ matches: m.calm && q.includes('reduced-motion'), addEventListener: () => {}, removeEventListener: () => {} }))

/** jsdom 没有动画：记下来，到时间就算放完 */
function fakeAnimate(this: Element, _frames: unknown, options: number | KeyframeAnimationOptions) {
  const o = typeof options === 'number' ? { duration: options } : options
  let stop = () => {}
  const finished = new Promise<void>((done, fail) => { const t = setTimeout(done, Number(o.duration ?? 0) + (o.delay ?? 0)); stop = () => { clearTimeout(t); fail(new Error('取消')) } })
  finished.catch(() => {})
  return { finished, cancel: () => stop() } as unknown as Animation
}
let app: App | null = null
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
async function mount(component: Component, props = {}, path = '/') {
  const page = { template: '<i/>', render: () => null }
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: page }, { path: '/games', name: 'games', component: page }, { path: '/games/:kind', name: 'game', component: page }, { path: '/:rest(.*)', component: page }] })
  await router.push(path)
  app = createApp({ render: () => h('div', [h(component, props), h('main', { id: 'main' }, [h('section', { class: 'card' })])]) })
  app.use(createPinia()).use(router).mount(document.body.appendChild(document.createElement('div')))
  await flush()
  return router
}
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const hidden = (on: boolean) => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  m.calm = false
  m.play.mockClear()
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  Element.prototype.animate = fakeAnimate
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  Element.prototype.getBoundingClientRect = () => ({ x: 0, y: 100, left: 0, top: 100, width: 300, height: 80, right: 300, bottom: 180, toJSON: () => '' })
})
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); document.body.replaceChildren(); delete (document as { startViewTransition?: unknown }).startViewTransition; delete document.documentElement.dataset.season })

describe('翻牌入座', () => {
  const named = () => $$('*').filter((el) => /^card-/.test((el.style as { viewTransitionName?: string }).viewTransitionName ?? '')).map((el) => [(el.style as { viewTransitionName?: string }).viewTransitionName, el.className])
  const support = () => { (document as { startViewTransition?: unknown }).startViewTransition = () => ({}) }
  const hall = async () => (await import('../../src/views/games/GamesHall.vue')).default
  const start = () => $('.play-cta')!.click()

  it('点开始：只有居中那张封面挂上名字，跳转不等代码下载', async () => {
    support()
    const router = await mount(await hall(), {}, '/games')
    const push = vi.spyOn(router, 'push')
    expect(named()).toEqual([])
    start()
    expect(push).toHaveBeenCalledWith('/games/lasvegas')
    await nextTick()
    expect(named()).toEqual([['card-out', 'art']])
  })
  it.each([['浏览器不支持', () => {}], ['减弱动效', () => { support(); m.calm = true }]])('%s：照旧直接跳', async (_, setup) => {
    setup()
    const router = await mount(await hall(), {}, '/games')
    const push = vi.spyOn(router, 'push')
    start()
    await nextTick()
    expect(push).toHaveBeenCalledWith('/games/lasvegas')
    expect(named()).toEqual([])
  })
  it('开局页的封面接住同一个名字；离开去开桌页时换成返程的名字，去别处不挂', async () => {
    support()
    const flight = await import('../../src/design-system/coverFlight')
    const GameSetup = (await import('../../src/components/games/GameSetup.vue')).default
    const { gameById } = await import('../../src/games/catalog')
    const module = (await import('../../src/games/gomoku/index')).default
    flight.takeOff('gomoku', Promise.resolve())
    await flush()
    // 离开守卫要在路由页面里才登记得上
    const { RouterView } = await import('vue-router')
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/games/:kind', name: 'game', component: GameSetup, props: { meta: gameById('gomoku'), module, creating: false } }, { path: '/games', name: 'games', component: { render: () => null } }, { path: '/me', component: { render: () => null } }] })
    await router.push('/games/gomoku')
    app = createApp({ render: () => h(RouterView) })
    app.use(createPinia()).use(router).mount(document.body.appendChild(document.createElement('div')))
    await flush()
    expect(named().map(([n]) => n)).toEqual(['card-out'])
    let leaving: unknown
    router.beforeResolve(async () => { await nextTick(); leaving = named().map(([n]) => n) })
    await router.push('/games')
    expect(leaving).toEqual(['card-back'])
  })
  it('路由只在代码已到齐时等开局页画好，最多 100 毫秒；放完自动摘掉名字', async () => {
    vi.useFakeTimers()
    support()
    const f = await import('../../src/design-system/coverFlight')
    let loaded = () => {}
    f.takeOff('uno', new Promise<void>((r) => { loaded = r }))
    expect(f.coverLanding('uno')).toBeUndefined() // 没下完：不等
    f.takeOff('uno', Promise.resolve())
    await flush()
    expect(f.coverLanding('gomoku')).toBeUndefined() // 去的是别处：不等
    let done = false
    void f.coverLanding('uno')!.then(() => { done = true })
    await vi.advanceTimersByTimeAsync(99); expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(2); expect(done).toBe(true)
    f.takeOff('uno', Promise.resolve())
    await flush()
    const early = f.coverLanding('uno')!
    f.seatCover('uno')
    await early
    expect(f.coverStyle('uno')).toEqual({ viewTransitionName: 'card-out' })
    expect(f.coverStyle('gomoku')).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(f.coverStyle('uno')).toBeUndefined()
    loaded()
    await flush()
    expect(f.coverLanding('uno')).toBeUndefined()
  })
})

describe('灯会晃', () => {
  it('从正中荡开，越荡越小，到点正好停在正中', () => {
    const frames = swingFrames(kicked(REST))
    expect(frames[0]).toBe(0)
    expect(frames.at(-1)).toBe(0)
    const top = (from: number, to: number) => Math.max(...frames.slice(from, to).map(Math.abs))
    expect(top(0, 20)).toBeGreaterThan(0.2)
    expect(top(0, 20)).toBeLessThan(0.45)
    expect(top(40, 66)).toBeLessThan(top(0, 20) / 3)
    // 没有突然的跳变
    for (let i = 1; i < frames.length; i++) expect(Math.abs(frames[i]! - frames[i - 1]!)).toBeLessThan(0.09)
  })
  it('荡到一半再拉：从当时的位置接着走，力气有上限', () => {
    const mid = swingAt(kicked(REST), 500), next = kicked(mid)
    expect(next.angle).toBe(mid.angle)
    expect(swingAt(next, 0).angle).toBeCloseTo(mid.angle, 6)
    let pose = REST
    for (let i = 0; i < 20; i++) pose = kicked(swingAt(kicked(pose), 120))
    expect(Math.max(...swingFrames(pose).map(Math.abs))).toBeLessThan(0.52)
  })
  it('拉一下出现临时图层，连着拉也只有一份，停稳后整个移除；主题每次都立刻换', async () => {
    const Cord = (await import('../../src/components/shell/LampPullCord.vue')).default
    await mount(Cord)
    await import('../../src/components/shell/LampSwing.vue')
    vi.useFakeTimers()
    const before = document.documentElement.dataset.theme
    $('.cord')!.click()
    expect(document.documentElement.dataset.theme).not.toBe(before)
    await vi.advanceTimersByTimeAsync(50)
    expect($$('.lamp-swing')).toHaveLength(1)
    expect($$('.shades i')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1500)
    $('.cord')!.click()
    $('.cord')!.click()
    await vi.advanceTimersByTimeAsync(SWING_MS - 300)
    expect($$('.lamp-swing')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(500)
    expect($$('.lamp-swing')).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('减弱动效时只换主题', async () => {
    m.calm = true
    await mount((await import('../../src/components/shell/LampPullCord.vue')).default)
    const before = document.documentElement.dataset.theme
    $('.cord')!.click()
    await new Promise((r) => setTimeout(r, 60))
    expect(document.documentElement.dataset.theme).not.toBe(before)
    expect($('.lamp-swing')).toBeNull()
  })
})

describe('方糖推杯子', () => {
  async function idle(ms = 40_000) { await vi.advanceTimersByTimeAsync(ms); await flush(); await vi.advanceTimersByTimeAsync(0); await flush() }
  async function open() {
    await import('../../src/components/home/CupPush.vue') // 先下载好，计时才准
    const Desk = (await import('../../src/components/home/DeskMascot.vue')).default
    vi.useFakeTimers()
    await mount(Desk, { rooms: 0, name: '阿福' })
  }
  const line = () => $('.line')!.textContent
  const poke = (el: EventTarget, type = 'pointerdown') => el.dispatchEvent(new Event(type, { bubbles: true }))

  it('40 秒没动静才出现；中途动一下重新数', async () => {
    await open()
    await idle(39_000)
    expect($('.cup-push')).toBeNull()
    poke(document.body, 'pointermove')
    await idle(39_000)
    expect($('.cup-push')).toBeNull()
    await idle(1100)
    expect($('.cup-push')).not.toBeNull()
  })
  it('点住杯子救下来：本机记一次，方糖报数', async () => {
    await open()
    await idle()
    await vi.advanceTimersByTimeAsync(2000)
    poke($('.cup')!)
    poke($('.cup')!) // 连点只算一次
    await vi.advanceTimersByTimeAsync(1200)
    await flush()
    expect($('.cup-push')).toBeNull()
    expect(line()).toContain('救下的第 1 只')
    expect(JSON.parse(localStorage.getItem('fz_cups')!)).toEqual({ saved: 1, lost: 0 })
  })
  it('没管它：掉下去，冒出「哐当」，之后收干净', async () => {
    await open()
    await idle()
    await vi.advanceTimersByTimeAsync(6300)
    expect($$('.comic-pop').map((el) => el.textContent)).toContain('哐当！')
    await vi.advanceTimersByTimeAsync(800)
    await flush()
    expect($('.cup-push')).toBeNull()
    expect(line()).toContain('自己掉下去的')
    expect(JSON.parse(localStorage.getItem('fz_cups')!)).toEqual({ saved: 0, lost: 1 })
  })
  it('去点别的地方：收手，不算数', async () => {
    await open()
    await idle()
    poke(document.body)
    await flush()
    expect($('.cup-push')).toBeNull()
    expect(localStorage.getItem('fz_cups')).toBeNull()
  })
  it.each([
    ['有弹窗', () => { const d = document.createElement('div'); d.setAttribute('role', 'dialog'); document.body.append(d) }],
    ['正在输入', () => { const i = document.createElement('input'); document.body.append(i); i.focus() }],
    ['页面在后台', () => hidden(true)],
    ['减弱动效', () => { m.calm = true }],
  ])('%s时不出现', async (_, setup) => {
    await open()
    setup()
    await idle(130_000)
    expect($('.cup-push')).toBeNull()
  })
  it('每次打开页面最多两回，离开首页再回来也接着算；之后不再留定时器', async () => {
    await open()
    let shows = 0
    for (let i = 0; i < 4; i++) {
      await idle()
      if ($('.cup-push')) shows++
      poke(document.body)
      await flush()
      if (i === 0) { const Desk = (await import('../../src/components/home/DeskMascot.vue')).default; app!.unmount(); await mount(Desk, { rooms: 0, name: '' }) }
    }
    expect(shows).toBe(2)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('存的次数坏了从头数', async () => {
    const { countCup } = await import('../../src/components/home/CupPush.vue') as unknown as { countCup: (saved: boolean) => number }
    localStorage.setItem('fz_cups', '{坏的')
    expect(countCup(true)).toBe(1)
    localStorage.setItem('fz_cups', 'null')
    expect([countCup(false), countCup(false), countCup(true)]).toEqual([1, 2, 1])
  })
})

describe('窗外的光', () => {
  const at = (hour: number, minute = 0) => lightAt(new Date(2026, 11, 24, hour, minute))
  it('从左到右走一天，清晨和黄昏偏橘、又斜又长，正午最白', () => {
    const [dawn, noon, dusk] = [at(7)!, at(12)!, at(17, 30)!]
    expect(dawn.x).toBeLessThan(noon.x)
    expect(noon.x).toBeLessThan(dusk.x)
    expect(Math.min(dawn.stretch, dusk.stretch)).toBeGreaterThan(noon.stretch)
    expect(Math.min(noon.color[2] - dawn.color[2], noon.color[2] - dusk.color[2])).toBeGreaterThan(40)
  })
  it('夜里浅色下没有，深色下是很淡的月光；日出日落前后都暗下去，不会突然出现', () => {
    expect(at(22)).toMatchObject({ light: 0 })
    expect(at(22)!.dark).toBeGreaterThan(0)
    for (const t of [at(5, 31), at(18, 44), at(19, 31), at(4, 59)]) expect(Math.max(t?.light ?? 0, t?.dark ?? 0)).toBeLessThan(0.03)
    expect(at(19)).toBeNull()
  })
  it('全天任何时刻，直接写在桌面上的字对比度最多掉一成，正文不低于 4.5', () => {
    const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! }
    const contrast = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }
    // 画布、正文、最淡的小字，取自 style.css
    for (const [key, canvas, text, faint] of [['light', [245, 239, 228], [99, 88, 76], [152, 140, 125]], ['dark', [23, 20, 18], [169, 158, 144], [117, 107, 94]]] as const) {
      for (let min = 0; min < 1440; min += 10) {
        const l = at(0, min)
        if (!l) continue
        const lit = canvas.map((v, i) => v + (l.color[i]! - v) * l[key])
        expect(contrast(lit, [...text]), `${key} ${min}`).toBeGreaterThan(4.5)
        for (const ink of [text, faint]) expect(contrast(lit, [...ink]) / contrast([...canvas], [...ink]), `${key} ${min}`).toBeGreaterThan(0.9)
      }
    }
  })
  it('只在四大空间出现；每 10 分钟更新，切到后台停表，回来马上对时', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 24, 9) })
    const router = await mount((await import('../../src/components/shell/WindowLight.vue')).default, {}, '/kitchen')
    const pose = () => $('.beam')!.style.transform
    const first = pose()
    expect(first).toContain('translateX')
    await vi.advanceTimersByTimeAsync(9 * 60_000); expect(pose()).toBe(first)
    await vi.advanceTimersByTimeAsync(2 * 60_000); expect(pose()).not.toBe(first)
    const second = pose()
    hidden(true)
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(3 * 3600_000); expect(pose()).toBe(second)
    hidden(false); await nextTick(); expect(pose()).not.toBe(second)
    await router.push('/games/uno'); await nextTick()
    expect($('.window-light')).toBeNull()
  })
})

describe('水彩换季', () => {
  async function dress() {
    const s = await import('../../src/design-system/season')
    await import('../../src/design-system/seasonBloom')
    vi.useFakeTimers()
    s.installSeason(ref<'light' | 'dark'>('light'))
    await flush()
    return s
  }
  const at = { x: 200, y: 30 }
  const worn = () => document.documentElement.dataset.season

  it('从点按处晕开，颜色铺过来时才换底色，放完移除', async () => {
    const s = await dress(), old = worn()
    const next = s.cycleSeason(at)
    expect(s.season.value).toBe(next) // 图标、提示照旧马上变
    await vi.advanceTimersByTimeAsync(20)
    expect($$('.season-bloom')).toHaveLength(1)
    expect(worn()).toBe(old)
    await vi.advanceTimersByTimeAsync(300)
    expect(worn()).toBe(next)
    await vi.advanceTimersByTimeAsync(1200)
    expect($$('.season-bloom')).toHaveLength(0)
  })
  it('连着快点：最多两层，停手后落在最后那一季', async () => {
    const s = await dress()
    let most = 0, last = ''
    for (let i = 0; i < 11; i++) { last = s.cycleSeason(at); await vi.advanceTimersByTimeAsync(40); most = Math.max(most, $$('.season-bloom').length) }
    expect(most).toBe(2)
    await vi.advanceTimersByTimeAsync(300)
    expect(worn()).toBe(last)
    await vi.advanceTimersByTimeAsync(1500)
    expect($$('.season-bloom')).toHaveLength(0)
  })
  it.each([['设置里改', () => {}, undefined], ['减弱动效', () => { m.calm = true }, at], ['页面在后台', () => hidden(true), at]])('%s：直接换，不铺颜色', async (_, setup, from) => {
    const s = await dress()
    setup()
    const next = s.cycleSeason(from)
    await nextTick()
    expect(worn()).toBe(next)
    expect($$('.season-bloom')).toHaveLength(0)
  })
  it('晕开途中关掉季节：最后停在没有季节，不会被旧颜色盖回来', async () => {
    const s = await dress()
    s.cycleSeason(at)
    await vi.advanceTimersByTimeAsync(20)
    s.setSeason('off')
    await vi.advanceTimersByTimeAsync(2000)
    expect(worn()).toBeUndefined()
  })
})
