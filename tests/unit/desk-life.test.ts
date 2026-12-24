// @vitest-environment jsdom
/** 桌面小生态：热茶印会干会被擦掉、窗影里下雨飘尘、飞蛾打转歇脚、青烟和风车。重点看停下来是不是真的停。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { fly, hatch, QUIET_MS, scare, type Moth } from '../../src/components/desk/mothBrain'
import { at, blow, NODES, plume } from '../../src/components/desk/smoke'
import { addRing, centerOf, depth, DRY, DRY_MS, loadRings, MAX, paintRing, pickSpot, saveRings, STAY_MS, wetness, type Ring } from '../../src/components/desk/teaRing'
import { lightAt, skyAt } from '../../src/components/shell/windowLight'
import { DROPS, drift, H, litAt, newDrop, newMote, PANE, panes, rain, W } from '../../src/components/shell/windowScene'
import { rngFrom } from '../../src/games/core/rng'

const m = vi.hoisted(() => {
  const state = { calm: false, touch: false, play: (() => {}) as (...a: unknown[]) => void }
  // 有的模块一加载就问媒体查询，要赶在引用之前备好
  Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: q.includes('reduced-motion') ? state.calm : q.includes('coarse') ? state.touch : q.includes('fine') ? !state.touch : false, addEventListener: () => {}, removeEventListener: () => {} }) })
  return state
})
const play = vi.fn()
m.play = play
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (...a: unknown[]) => m.play(...a), vibrate: () => {} }))

const HOME = new Date(2026, 11, 24, 10).getTime()
let app: App | null = null, router: Router
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
const wait = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flush() }
const settle = async () => { for (let i = 0; i < 4; i++) { await vi.dynamicImportSettled(); await flush() } }
async function mount(component: Component, props: Record<string, unknown> = {}, path = '/', cards = 1) {
  const page = { render: () => null }
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: page }] })
  await router.push(path)
  const pinia = createPinia()
  setActivePinia(pinia)
  app = createApp({ render: () => h('div', [h(component, props), h('main', { id: 'main' }, Array.from({ length: cards }, () => h('section', { class: 'card' })))]) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div')))
  await flush()
}
const drop = () => { app?.unmount(); app = null }
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)]
const hide = async (on: boolean) => { Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await flush() }
function point(type: string, x: number, y: number, el: EventTarget = window) { const e = new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: performance.now() }); el.dispatchEvent(e) }
/** 一个能开能关的弹窗 */
async function dialog() {
  const { useCover } = await import('../../src/design-system/rest'), { effectScope, ref } = await import('vue'), open = ref(false), scope = effectScope()
  scope.run(() => useCover(() => open.value))
  return { set: async (on: boolean) => { open.value = on; await flush() }, stop: () => scope.stop() }
}
/** 挂着的整页监听有几个 */
let ears: Map<string, Set<unknown>>
const listening = (type: string) => ears.get(type)?.size ?? 0
/** 正在循环要帧 */
const running = async (ms = 200) => { const ask = vi.spyOn(globalThis, 'requestAnimationFrame'); ask.mockClear(); await wait(ms); return ask.mock.calls.length > 3 }
/** 画布假笔：什么都收，什么都不画 */
const pen = () => new Proxy({} as Record<string | symbol, unknown>, { get: (t, k) => (k in t ? t[k] : String(k).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ now: HOME })
  localStorage.clear()
  m.calm = m.touch = false
  play.mockClear()
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  Object.assign(window, { innerWidth: 1600, innerHeight: 900 })
  HTMLCanvasElement.prototype.getContext = (() => pen()) as never
  HTMLCanvasElement.prototype.toDataURL = () => 'data:,'
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.getBoundingClientRect = () => ({ x: 400, y: 300, left: 400, top: 300, width: 300, height: 120, right: 700, bottom: 420, toJSON: () => '' })
  ears = new Map()
  const on = window.addEventListener, off = window.removeEventListener
  vi.spyOn(window, 'addEventListener').mockImplementation(((t: string, f: never, o: never) => { if (!ears.has(t)) ears.set(t, new Set()); ears.get(t)!.add(f); on(t, f, o) }) as never)
  vi.spyOn(window, 'removeEventListener').mockImplementation(((t: string, f: never, o: never) => { ears.get(t)?.delete(f); off(t, f, o) }) as never)
})
afterEach(() => { drop(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren() })

const ring = (over: Partial<Ring> = {}): Ring => ({ id: 1, at: HOME, ink: 1, seed: 5, r: 36, margin: 0.2, u: 0.1, v: 0.5, ...over })

describe('热茶印的数', () => {
  it('十分钟从湿到干，之后只剩淡淡的木渍', () => {
    expect([0, 5 * 60_000, DRY_MS, DRY_MS * 9].map((t) => wetness(ring(), HOME + t))).toEqual([1, 0.5, 0, 0])
    expect(depth(ring(), HOME + DRY_MS)).toBeCloseTo(DRY, 6)
    expect(depth(ring({ ink: 0.5 }), HOME + DRY_MS)).toBeCloseTo(DRY / 2, 6)
    // 系统时间往回拨：当作刚放下，不会比刚放下更深
    expect(wetness(ring(), HOME - 60_000)).toBe(1)
  })
  it('最多八圈，旧的先走；存下来再读还是那几圈', () => {
    let rings: Ring[] = []
    for (let i = 0; i < 12; i++) rings = addRing(rings, ring({ id: i, at: HOME + i, seed: i }))
    expect(rings.map((r) => r.seed)).toEqual([4, 5, 6, 7, 8, 9, 10, 11])
    saveRings(rings)
    const back = loadRings()
    expect(back).toHaveLength(MAX)
    expect(back.map(({ seed, at: t }) => [seed, t])).toEqual(rings.map(({ seed, at: t }) => [seed, t]))
    expect(new Set(back.map((r) => r.id)).size).toBe(MAX)
  })
  it.each([[1300, 800], [1440, 900], [1920, 1080], [3000, 1400]])('宽 %i：圆心总在两侧留白里，不会压到正文', (w, height) => {
    for (let i = 0; i <= 100; i++) {
      const { x } = centerOf(ring({ margin: i / 100 }), w, height), side = (w - 1020) / 2
      expect(x < side ? x >= 50 && x <= side - 50 : x >= w - side + 50 && x <= w - 50, `${i} ${x}`).toBe(true)
    }
  })
  it('窄屏用整张桌面的比例；挑最空的地方放', () => {
    expect(centerOf(ring({ u: 0.1, v: 0.5 }), 390, 844)).toEqual({ x: 39, y: 422 })
    const random = rngFrom(3), spot = pickSpot(390, 844, (x) => (x > 300 ? 1 : 0.2), random)
    expect(centerOf({ ...ring(), ...spot }, 390, 844).x).toBeGreaterThan(300)
    // 哪儿都不空也要有个地方
    expect(pickSpot(390, 844, () => 0, random).v).toBeGreaterThan(0.1)
  })
  it.each([true, false])('水渍是圆的，整圈一笔画完，不叠出深点（有没有锥形渐变：%s）', (conic) => {
    const strokes: string[] = [], points: Array<[number, number]> = [], colors: unknown[] = [], sweep = { addColorStop: (_at: number, color: string) => { colors.push(color) } }
    const g = { beginPath() {}, closePath() {}, moveTo() {}, fill: () => strokes.push('fill'), stroke: () => strokes.push('stroke'), quadraticCurveTo: (_a: number, _b: number, x: number, y: number) => points.push([x, y]), set strokeStyle(v: unknown) { colors.push(v) }, ...(conic ? { createConicGradient: () => sweep } : {}) }
    paintRing(g as never, { seed: 9, r: 36 }, false)
    expect(strokes).toEqual(['fill', 'stroke', 'stroke', 'stroke'])
    const outer = points.slice(72, 108).map(([x, y]) => Math.hypot(x, y))
    expect(Math.max(...outer) - Math.min(...outer)).toBeLessThan(3.4)
    expect(Math.max(...outer) - Math.min(...outer)).toBeGreaterThan(0.4)
    // 相邻两点差得很小，看不出棱角
    expect(Math.max(...outer.map((r, i) => Math.abs(r - outer[(i + 1) % 36]!)))).toBeLessThan(1)
    expect(colors.some((c) => String(c).includes('NaN'))).toBe(false)
  })
  it.each([null, [], 'x', 3, {}, [null, 5, 'a', {}, { at: 'x', seed: 1 }]])('存的是 %j：当没有', (bad) => {
    localStorage.setItem('fz_tea_rings', JSON.stringify(bad))
    expect(loadRings()).toEqual([])
  })
  it('时刻比现在还晚的不要：系统时间调错过，会一直算湿的', () => {
    localStorage.setItem('fz_tea_rings', JSON.stringify([{ at: Date.now() + 40 * 86_400_000, seed: 4 }, { at: Date.now() - 1000, seed: 5 }]))
    expect(loadRings().map((r) => r.seed)).toEqual([5])
  })
  it('缺了几样的补上默认值', () => {
    localStorage.setItem('fz_tea_rings', JSON.stringify([{ at: HOME, seed: 4, ink: 9, r: 'x', v: -3 }]))
    expect(loadRings()[0]).toMatchObject({ ink: 1, r: 36, v: 0, u: 0.1 })
  })
})

describe('热茶印', () => {
  const layer = async () => (await import('../../src/components/desk/TeaRingLayer.vue')).default
  const rings = () => $$('.tea-mark:not(.tea-ring-leave-active)')
  /** 圆心在屏幕上的位置 */
  const middle = (i = 0) => { const s = rings()[i]!.style; return { x: parseFloat(s.left), y: parseFloat(s.top) } }
  async function rubbing(far: number, from = middle()) {
    let x = from.x - 18, way = 1
    point('pointermove', x, from.y)
    for (let gone = 0; gone < far; gone += 12) { vi.advanceTimersByTime(16); if (Math.abs(x + way * 12 - from.x) > 20) way = -way; x += way * 12; point('pointermove', x, from.y) }
    await flush()
  }

  it('在厨房坐满三分钟才有；离开座位、切到后台都不计时', async () => {
    await mount(await layer(), {}, '/kitchen')
    await wait(100_000)
    await router.push('/games'); await flush()
    await wait(600_000)
    await router.push('/study'); await flush()
    await wait(40_000)
    await hide(true)
    await wait(600_000)
    expect(rings()).toHaveLength(0)
    await hide(false)
    await wait(39_000)
    expect(rings()).toHaveLength(0)
    await wait(2000)
    expect(rings()).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem('fz_tea_rings')!)).toHaveLength(1)
  })
  it('安静档不自己添杯；手动泡的照样有，这一层重新挂上不会凭空再多一圈', async () => {
    const { setLively } = await import('../../src/design-system/lively'), { pours } = await import('../../src/components/desk/deskLife')
    setLively('quiet')
    await mount(await layer(), {}, '/kitchen')
    await wait(600_000)
    expect(rings()).toHaveLength(0)
    pours.value++; await flush()
    expect(rings()).toHaveLength(1)
    expect($$('.vapour')).toHaveLength(0)
    drop()
    await mount(await layer(), {}, '/kitchen'); await flush()
    expect(rings()).toHaveLength(1)
    setLively('normal')
  })
  it('正开着弹窗时满了三分钟：先不放，关上弹窗才放', async () => {
    await mount(await layer(), {}, '/kitchen')
    const cover = await dialog()
    await cover.set(true)
    await wait(STAY_MS + 60_000)
    expect(rings()).toHaveLength(0)
    await cover.set(false); cover.stop()
    expect(rings()).toHaveLength(1)
  })
  it('弹窗盖着、手底下是卡片时来回划都不算擦；露着的桌面照样擦得掉', async () => {
    saveRings([ring()])
    await mount(await layer(), {}, '/kitchen')
    const cover = await dialog()
    await cover.set(true)
    await rubbing(900)
    expect([rings().length, listening('pointermove')]).toEqual([1, 0])
    await cover.set(false); cover.stop()
    const { x, y } = middle(), card = $('.card')!
    for (let i = 0; i < 80; i++) { vi.advanceTimersByTime(16); point('pointermove', x + (i % 2 ? 12 : -12), y, card) }
    await flush()
    expect(rings()).toHaveLength(1)
    await rubbing(900)
    expect(rings()).toHaveLength(0)
  })
  it('在客厅坐多久都没有', async () => {
    await mount(await layer(), {}, '/')
    await wait(STAY_MS * 3)
    expect(rings()).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })
  it('坐在子页面里也算，回到厨房那一刻才看得见放下', async () => {
    await mount(await layer(), {}, '/life/checkins')
    await wait(STAY_MS + 1000)
    expect(rings()).toHaveLength(0)
    await router.push('/kitchen'); await flush()
    expect(rings()).toHaveLength(1)
  })
  it('没干之前不添新的；干了以后重新坐满三分钟才有下一杯', async () => {
    await mount(await layer(), {}, '/kitchen')
    await wait(STAY_MS + 100)
    await wait(DRY_MS - 1000)
    expect(rings()).toHaveLength(1)
    await wait(20_000 + STAY_MS)
    expect(rings()).toHaveLength(2)
  })
  it('在子页面里干掉的，接着坐也照样有下一杯', async () => {
    saveRings([ring()])
    await mount(await layer(), {}, '/life/checkins')
    await wait(DRY_MS + STAY_MS + 5000)
    await router.push('/kitchen'); await flush()
    expect(rings()).toHaveLength(2)
  })
  it('都干了以后没有定时器、不听指针；热气一半时就散了', async () => {
    saveRings([ring()])
    await mount(await layer(), {}, '/')
    expect(listening('pointermove')).toBe(1)
    expect($('.vapour')).not.toBeNull()
    await wait(DRY_MS / 2 + 16_000)
    expect($('.vapour')).toBeNull()
    await wait(DRY_MS / 2)
    expect([vi.getTimerCount(), listening('pointermove'), rings().length]).toEqual([0, 0, 1])
  })
  it('刷新后按放下的时刻接着算；切到后台停表，回来马上对时', async () => {
    saveRings([ring({ at: HOME - DRY_MS / 2 })])
    await mount(await layer(), {}, '/')
    const wet = () => Number(rings()[0]!.style.getPropertyValue('--wet'))
    await wait(10)
    expect(wet()).toBeCloseTo(0.5, 2)
    await hide(true)
    expect(vi.getTimerCount()).toBe(0)
    await wait(DRY_MS / 4)
    expect(wet()).toBeCloseTo(0.5, 2)
    await hide(false)
    expect(wet()).toBeCloseTo(0.25, 2)
  })
  it('来回擦够一段才掉色，路过不算；擦没了就从桌上和本机都拿走', async () => {
    saveRings([ring()])
    await mount(await layer(), {}, '/')
    const { useUiStore } = await import('../../src/stores/ui'), ui = useUiStore()
    const ink = () => loadRings()[0]?.ink
    const c = middle()
    // 横着划过去一趟
    for (let x = c.x - 200; x <= c.x + 200; x += 20) { vi.advanceTimersByTime(16); point('pointermove', x, c.y) }
    await wait(500)
    expect(ink()).toBe(1)
    await rubbing(300)
    await wait(500)
    expect(ink()).toBeLessThan(0.85)
    expect(play.mock.calls.some(([name]) => name === 'scratch')).toBe(true)
    await rubbing(700)
    await wait(1200)
    expect(rings()).toHaveLength(0)
    expect(ui.say).toContain('擦干')
    expect(loadRings()).toEqual([])
    expect([listening('pointermove'), vi.getTimerCount()]).toEqual([0, 0])
  })
  it('干掉的木渍擦不掉，旁边那圈湿的照样能擦', async () => {
    saveRings([ring({ at: HOME - DRY_MS * 2, seed: 1, margin: 0.1, v: 0.3 }), ring({ seed: 2, margin: 0.9, v: 0.7 })])
    await mount(await layer(), {}, '/')
    await rubbing(400)
    await wait(500)
    expect(loadRings().map((r) => r.ink)).toEqual([1, 1])
    await rubbing(400, middle(1))
    await wait(500)
    expect(loadRings()[0]!.ink).toBe(1)
    expect(loadRings()[1]!.ink).toBeLessThan(1)
  })
  it('手动泡一杯马上就有；连着泡最多留八圈；卸载后什么都不剩', async () => {
    await mount(await layer(), {}, '/')
    const { pours } = await import('../../src/components/desk/deskLife')
    for (let i = 0; i < 10; i++) { pours.value++; await wait(10) }
    expect(loadRings()).toHaveLength(8)
    await wait(1200)
    expect(rings()).toHaveLength(8)
    drop()
    expect([vi.getTimerCount(), listening('pointermove'), listening('resize')]).toEqual([0, 0, 0])
  })
  it('减弱动效时没有热气', async () => {
    m.calm = true
    saveRings([ring()])
    await mount(await layer(), {}, '/')
    expect(rings()).toHaveLength(1)
    expect($('.vapour')).toBeNull()
  })
  it('存不了东西也照样能放、能擦', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('满了') })
    await mount(await layer(), {}, '/')
    const { pours } = await import('../../src/components/desk/deskLife')
    pours.value++
    await flush()
    await rubbing(1000)
    await wait(1200)
    expect(rings()).toHaveLength(0)
  })
})

describe('窗外的天', () => {
  const day = (min: number) => new Date(2026, 11, 24, 0, min)
  it('自动时和原来的窗影一分不差；手动选了，一天里任何时刻都有光', () => {
    for (let min = 0; min < 1440; min++) {
      const now = day(min)
      expect(skyAt('auto', false, now).light).toEqual(lightAt(now))
      for (const pref of ['sun', 'rain', 'moon'] as const) {
        const { sky, light } = skyAt(pref, false, now)
        expect(sky).toBe(pref)
        expect(light!.light, `${pref} ${min}`).toBeGreaterThan(0.05)
        expect(light!.dark, `${pref} ${min}`).toBeGreaterThan(0.02)
        expect([light!.x, light!.skew, light!.stretch].every(Number.isFinite)).toBe(true)
      }
      expect(skyAt('auto', true, now)).toMatchObject({ sky: 'rain' })
      expect(skyAt('auto', true, now).light).not.toBeNull()
    }
    expect([skyAt('auto', false, day(600)).sky, skyAt('auto', false, day(1380)).sky, skyAt('moon', true, day(600)).sky]).toEqual(['sun', 'moon', 'moon'])
  })
  it('窗棂和窗外不亮，窗格正中最亮', () => {
    const p = panes[0]!, q = panes[1]!
    expect(panes).toHaveLength(6)
    for (const [x, y] of [[(p.x + PANE.w + q.x) / 2, 40], [40, p.y + PANE.h + 6], [-5, 20], [W + 5, 20], [20, H + 4], [p.x + PANE.w, 50]] as const) expect(litAt(x, y)).toBe(0)
    for (const k of panes) expect(litAt(k.x + PANE.w / 2, k.y + PANE.h / 2)).toBe(1)
  })
  it('雨珠一直有滑下来的，不跑出玻璃、不越滑越大', () => {
    const random = rngFrom(8), drops = Array.from({ length: DROPS }, () => newDrop(random, true)), slid = new Set<number>()
    let dry = 0, longest = 0, wild = 0
    for (let i = 0; i < 30 * 240; i++) {
      rain(drops, 1 / 30, random)
      drops.forEach((d, n) => { if (d.state === 'slide') slid.add(n) })
      dry = drops.some((d) => d.state !== 'gather') ? 0 : dry + 1
      longest = Math.max(longest, dry)
      wild += drops.filter((d) => !(d.x > -6 && d.x < W + 6 && d.y >= 0 && d.y <= H + 12 && d.r > 0 && d.r <= 6)).length
    }
    expect([wild, slid.size]).toEqual([0, DROPS])
    // 四分钟里从没有超过十秒一颗都不动
    expect(longest / 30).toBeLessThan(10)
  })
  it('浮尘飘得很慢，一直在画面里', () => {
    const random = rngFrom(4), motes = Array.from({ length: 16 }, () => newMote(random))
    let fast = 0, out = 0
    for (let i = 0; i < 30 * 120; i++) {
      const was = motes.map((o) => [o.x, o.y] as const)
      drift(motes, 1 / 30, random)
      motes.forEach((o, n) => { const dx = Math.abs(o.x - was[n]![0]), dy = Math.abs(o.y - was[n]![1]); if (Math.hypot(Math.min(dx, W - dx), Math.min(dy, H - dy)) > 2) fast++; if (!(o.x >= 0 && o.x <= W && o.y >= 0 && o.y <= H)) out++ })
    }
    expect([fast, out]).toEqual([0, 0])
  })
})

describe('窗影里的天气', () => {
  const weather = async () => (await import('../../src/components/shell/WindowWeather.vue')).default
  const light = async () => (await import('../../src/components/shell/WindowLight.vue')).default
  it.each(['sun', 'rain', 'moon'] as const)('%s：切后台、开弹窗、按着镇纸都停，松开接着动，卸载后不要帧', async (sky) => {
    await mount(await weather(), { sky })
    const { weighted } = await import('../../src/components/desk/deskLife'), cover = await dialog()
    expect(vi.getTimerCount()).toBe(1)
    await hide(true); expect(vi.getTimerCount()).toBe(0)
    await hide(false); expect(vi.getTimerCount()).toBe(1)
    await cover.set(true); expect(vi.getTimerCount()).toBe(0)
    await cover.set(false); expect(vi.getTimerCount()).toBe(1)
    weighted.value = true; await flush(); expect(vi.getTimerCount()).toBe(0)
    expect($('.scene')!.classList.contains('still')).toBe(true)
    weighted.value = false; await flush(); expect(vi.getTimerCount()).toBe(1)
    drop()
    expect(vi.getTimerCount()).toBe(0)
    cover.stop()
  })
  it('减弱动效：不进循环', async () => {
    m.calm = true
    await mount(await weather(), { sky: 'rain' })
    expect(vi.getTimerCount()).toBe(0)
  })
  it('影子跟着光走：正午最实，黄昏光淡了影子也淡', async () => {
    const shades: number[] = []
    for (const hour of [12, 17.8]) {
      vi.setSystemTime(new Date(2026, 11, 24, Math.floor(hour), (hour % 1) * 60))
      await mount(await light(), { lively: true })
      await settle()
      shades.push(Number($('.scene')!.style.getPropertyValue('--shade')))
      drop()
    }
    expect(shades[0]).toBe(1)
    expect(shades[1]).toBeGreaterThan(0)
    expect(shades[1]).toBeLessThan(0.7)
  })
  it('闲下来以前不放；树影两层，跟窗影一样斜；换成雨天就没有树影', async () => {
    await mount(await light(), { lively: false })
    await settle()
    expect($('.scene')).toBeNull()
    drop()
    await mount(await light(), { lively: true })
    await settle()
    expect($$('.leaves')).toHaveLength(2)
    expect($('.scene')!.style.transform).toBe($('.beam')!.style.transform)
    const { setWeather } = await import('../../src/components/desk/deskLife')
    setWeather('rain'); await flush()
    expect([$$('.leaves').length, $('.scene canvas') !== null, localStorage.getItem('fz_weather')]).toEqual([0, true, '"rain"'])
  })
  it('浅色、晚上十点、自动：平时没有窗影；放起雨声，窗影出现并下雨；停了就收掉', async () => {
    vi.setSystemTime(new Date(2026, 11, 24, 22))
    const { theme } = await import('../../src/design-system/theme'), { raining } = await import('../../src/components/desk/deskLife')
    theme.value = 'light'
    await mount(await light(), { lively: true })
    await settle()
    const beam = () => Number($('.beam')!.style.opacity)
    expect([beam(), $('.scene')]).toEqual([0, null])
    raining.value = true
    await flush(); await settle(); await wait(300)
    expect(beam()).toBeCloseTo(0.42, 2)
    expect($('.scene canvas')).not.toBeNull()
    expect($$('.leaves')).toHaveLength(0)
    expect(vi.getTimerCount()).toBeGreaterThan(1)
    raining.value = false
    await flush()
    expect([beam(), $('.scene')]).toEqual([0, null])
    // 只剩十分钟对一次的表
    expect(vi.getTimerCount()).toBe(1)
  })
})

describe('飞蛾的脑子', () => {
  const bounds = { w: 1600, h: 900 }, hub = { x: 800, y: 400 }
  const run = (o: Moth, seconds: number, seat: { x: number; y: number } | null, from = 0) => { for (let i = 0; i < seconds * 60; i++) fly(o, 1 / 60, from + (i * 1000) / 60, hub, seat, bounds) }
  it('绕着中心打转，不停也不飞远', () => {
    const o = hatch({ x: 1500, y: 90 }, 1)
    run(o, 6, null)
    let still = 0, far = 0
    for (let i = 0; i < 600; i++) { const { x, y } = o; fly(o, 1 / 60, 6000 + (i * 1000) / 60, hub, null, bounds); if (Math.hypot(o.x - x, o.y - y) < 0.2) still++; far = Math.max(far, Math.hypot(o.x - hub.x, o.y - hub.y)) }
    expect(far).toBeLessThan(150)
    expect(still).toBeLessThan(60)
    expect(o.landed).toBe(false)
  })
  it.each([60, 25, 144])('给个落脚点就稳稳落下，不抖（每秒 %i 帧）', (fps) => {
    const o = hatch({ x: 200, y: 800 }, 0), seat = { x: 680, y: 305 }
    let landed = -1, shook = 0
    for (let i = 0; i < fps * 14; i++) { fly(o, 1 / fps, (i * 1000) / fps, hub, seat, bounds); if (o.landed && landed < 0) landed = i / fps; if (landed >= 0 && !(o.landed && o.x === seat.x && o.y === seat.y)) shook++ }
    expect(landed).toBeGreaterThan(1)
    expect(landed).toBeLessThan(9)
    expect(shook).toBe(0)
  })
  it('受惊往反方向弹开，过一会儿缓过来；歇着的也会惊飞；不出屏幕', () => {
    const o = hatch({ x: 300, y: 300 }, 0)
    run(o, 8, { x: 300, y: 300 })
    expect(o.landed).toBe(true)
    scare(o, { x: 260, y: 300 }, 8000)
    expect([o.mode, o.landed]).toEqual(['flee', false])
    for (let i = 0; i < 30; i++) fly(o, 1 / 60, 8000 + i * 16, hub, null, bounds)
    expect(o.x).toBeGreaterThan(400)
    for (let i = 0; i < 60; i++) fly(o, 1 / 60, 9000 + i * 16, hub, null, bounds)
    expect(o.mode).toBe('orbit')
    // 正好压在光标上也不会算出坏数
    scare(o, { x: o.x, y: o.y }, 12_000)
    run(o, 2, null, 12_000)
    expect(Number.isFinite(o.x + o.y)).toBe(true)
    const corner = hatch({ x: 20, y: 20 }, 0)
    scare(corner, { x: 60, y: 60 }, 0)
    for (let i = 0; i < 50; i++) { fly(corner, 1 / 60, i * 16, hub, null, bounds); expect(corner.x >= 14 && corner.y >= 14).toBe(true) }
  })
})

describe('深夜的小客人', () => {
  const guest = async (cards = 1) => { const Guest = (await import('../../src/components/desk/NightMoth.vue')).default; vi.spyOn(Math, 'random').mockReturnValue(0.9); await mount(Guest, {}, '/', cards) }
  const mode = () => $('.moth')!.className
  it('有人动着就一直飞；四秒没动静落到卡片右上角，落稳后不再要帧，只留一个再起飞的闹钟', async () => {
    await guest()
    for (let i = 0; i < 20; i++) { point('pointermove', 800 + (i % 2) * 4, 500); await wait(1000) }
    expect(mode()).toContain('orbit')
    await wait(QUIET_MS + 9000)
    expect(mode()).toContain('landed')
    expect(await running(3000)).toBe(false)
    expect(vi.getTimerCount()).toBe(1)
    expect($('.moth')!.style.transform).toContain('translate3d(666.0px, 291.0px, 0)')
    point('pointermove', 500, 500)
    await wait(300)
    expect(mode()).toContain('orbit')
  })
  it('页面上一张卡片都没有，也找得到地方歇', async () => {
    await guest(0)
    await wait(QUIET_MS + 12_000)
    expect(mode()).toContain('landed')
    expect(await running(2000)).toBe(false)
  })
  it('手机上：歇着时手指从旁边快速划过会惊飞', async () => {
    m.touch = true
    await guest()
    await wait(QUIET_MS + 9000)
    expect(mode()).toContain('landed')
    point('pointermove', 600, 305); vi.advanceTimersByTime(16); point('pointermove', 660, 305)
    await wait(120)
    expect(mode()).toContain('flee')
  })
  it('切后台、开弹窗都停；卸载后监听和帧都没了', async () => {
    await guest()
    await wait(500)
    await hide(true)
    expect(vi.getTimerCount()).toBe(0)
    point('pointermove', 500, 500)
    expect(vi.getTimerCount()).toBe(0)
    await hide(false)
    expect(vi.getTimerCount()).toBe(1)
    const cover = await dialog()
    await cover.set(true); expect(vi.getTimerCount()).toBe(0)
    await cover.set(false); expect(vi.getTimerCount()).toBe(1)
    cover.stop()
    drop()
    expect([vi.getTimerCount(), ...['pointermove', 'pointerdown', 'scroll', 'resize'].map(listening)]).toEqual([0, 0, 0, 0, 0])
  })
})

describe('一缕青烟', () => {
  it('没人碰时偏移一直是零；扫过去散开，几秒后聚拢；烟头不动', () => {
    const nodes = plume(), widest = () => Math.max(...nodes.map((n) => Math.abs(n.dx)))
    expect(nodes).toHaveLength(NODES)
    for (let i = 0; i < 60; i++) blow(nodes, null, i * 16, 1, 128, 0)
    expect(widest()).toBe(0)
    for (let i = 0; i < 6; i++) blow(nodes, { x: 0, y: -70, vx: 20 }, 1000 + i * 16, 1, 128, 0)
    for (let i = 0; i < 10; i++) blow(nodes, null, 1100 + i * 16, 1, 128, 0)
    expect(widest()).toBeGreaterThan(8)
    expect(nodes[0]).toEqual({ dx: 0, vx: 0 })
    for (let i = 0; i < 360; i++) blow(nodes, null, 2000 + i * 16, 1, 128, 0)
    expect(widest()).toBeLessThan(0.5)
  })
  it('使多大劲都不会飞出画布或算出坏数', () => {
    const nodes = plume()
    for (let i = 0; i < 400; i++) blow(nodes, { x: Math.sin(i) * 60, y: -(i % 128), vx: 26 }, i * 16, 3, 128, 1)
    nodes.forEach((n, i) => { expect(Math.abs(n.dx)).toBeLessThanOrEqual(60); expect(Number.isFinite(at(n, i, 9999, 128, 1).x)).toBe(true) })
  })
})

describe('桌角摆件', () => {
  async function put(kind: 'incense' | 'pinwheel' | 'woodfish' | 'weight') {
    const life = await import('../../src/components/desk/deskLife')
    life.putOut(kind)
    await mount((await import('../../src/components/desk/TableOrnament.vue')).default)
    return life
  }
  const thing = () => $('.thing')!
  const tap = async () => { point('pointerdown', 450, 380, thing()); point('pointerup', 450, 380, thing()); thing().click(); await flush() }
  const strikes = () => play.mock.calls.filter(([n]) => n === 'woodfish').length

  it('香：一直冒烟，点一下掐灭就停，再点又冒；十分钟自己烧完', async () => {
    await put('incense')
    expect(await running()).toBe(true)
    await tap()
    expect([$('.ember'), await running()]).toEqual([null, false])
    await tap()
    expect(await running()).toBe(true)
    await wait(610_000)
    expect([$('.ember'), await running(), vi.getTimerCount()]).toEqual([null, false, 0])
  })
  it('风车：没风不转；吹一口转起来，慢慢停住后不再要帧', async () => {
    await put('pinwheel')
    expect(await running()).toBe(false)
    await tap()
    expect(await running()).toBe(true)
    expect($('.thing g')!.getAttribute('transform')).not.toBe('rotate(0 50 42)')
    await wait(20_000)
    expect([await running(), vi.getTimerCount()]).toEqual([false, 0])
  })
  it('唱机放着风声：风车自己转，关了风声就停', async () => {
    await put('pinwheel')
    const { ambience } = await import('../../src/components/toys/ambience')
    ambience.mix.wind = 0.8
    ambience.playing = true
    await flush()
    await wait(8000)
    expect(await running()).toBe(true)
    ambience.playing = false
    await wait(30_000)
    expect(await running()).toBe(false)
  })
  it('切后台、开弹窗停，回来接着；卸载干净；减弱动效不进循环', async () => {
    await put('incense')
    const cover = await dialog()
    await hide(true); expect(await running()).toBe(false)
    await hide(false); expect(await running()).toBe(true)
    await cover.set(true); expect(await running()).toBe(false)
    await cover.set(false); expect(await running()).toBe(true)
    cover.stop()
    drop()
    expect([vi.getTimerCount(), listening('pointermove'), listening('pointerdown')]).toEqual([0, 0, 0])
    m.calm = true
    await put('incense')
    expect(await running()).toBe(false)
    drop()
    await put('pinwheel'); await tap()
    expect(await running()).toBe(false)
  })
  it('木鱼：敲一下一声，跟着节奏算连击，停久了从头数；键盘也能敲', async () => {
    await put('woodfish')
    for (let i = 0; i < 6; i++) { await tap(); await wait(300) }
    expect(strikes()).toBe(6)
    expect($$('.merit').at(-1)!.textContent).toContain('×6')
    await wait(3000)
    expect($$('.merit')).toHaveLength(0)
    thing().click(); await flush()
    expect($('.merit')!.textContent).toMatch(/\+1$/)
  })
  it('镇纸：按住才压稳，松手、取消、切后台、收走都放开', async () => {
    const life = await put('weight')
    const press = async () => { point('pointerdown', 450, 380, thing()); await flush(); expect(life.weighted.value).toBe(true) }
    await press(); point('pointerup', 450, 380, thing()); expect(life.weighted.value).toBe(false)
    await press(); point('pointercancel', 450, 380, thing()); expect(life.weighted.value).toBe(false)
    await press(); await hide(true); expect(life.weighted.value).toBe(false); await hide(false)
    await press(); life.putOut('incense'); expect(life.weighted.value).toBe(false); await flush()
    life.putOut('weight'); await flush()
    await press(); drop(); expect(life.weighted.value).toBe(false)
  })
  it('镇纸用键盘也能按住：松键、焦点移走都放开，别的摆件不受影响', async () => {
    const life = await put('weight')
    const key = (type: string, k: string) => { thing().dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true })); return life.weighted.value }
    expect([key('keydown', 'Tab'), key('keydown', ' '), key('keydown', ' '), key('keyup', ' ')]).toEqual([false, true, true, false])
    key('keydown', 'Enter'); thing().dispatchEvent(new FocusEvent('blur'))
    expect(life.weighted.value).toBe(false)
    life.putOut('woodfish'); await flush()
    expect(key('keydown', 'Enter')).toBe(false)
  })
  it('节拍器一响风车就转一点，停了慢慢停住；开着弹窗不理', async () => {
    const life = await put('pinwheel'), cover = await dialog()
    await cover.set(true)
    life.beats.value++; await flush()
    expect(await running()).toBe(false)
    await cover.set(false); cover.stop()
    life.beats.value++; await flush()
    expect(await running()).toBe(true)
    await wait(20_000)
    expect(await running()).toBe(false)
  })
  it('摆在上半屏时菜单往下展开，下半屏往上', async () => {
    const life = await put('weight')
    $('.more')!.click(); await flush()
    expect($('.menu')!.classList.contains('down')).toBe(false)
    life.moveOrnament({ right: true, y: 0.2 }); await flush()
    expect($('.menu')!.classList.contains('down')).toBe(true)
  })
  it('拖着放到哪边记住；拖完补的那次点击不算敲', async () => {
    const life = await put('woodfish')
    point('pointerdown', 40, 600, thing()); point('pointermove', 1200, 420, thing()); await flush()
    expect($('.ornament')!.className).toContain('free')
    point('pointerup', 1200, 420, thing()); thing().click(); await flush()
    expect(strikes()).toBe(0)
    expect(life.ornamentSpot.value).toEqual({ right: true, y: 420 / 900 })
    expect(JSON.parse(localStorage.getItem('fz_ornament')!)).toMatchObject({ kind: 'woodfish', right: true })
  })
  it('拖到一半被系统打断（来电、手势）：之后头一次敲照样算', async () => {
    await put('woodfish')
    point('pointerdown', 40, 600, thing()); point('pointermove', 200, 420, thing()); point('pointercancel', 200, 420, thing()); await flush()
    // 键盘触发的点击前面没有按下
    thing().click(); await flush()
    expect(strikes()).toBe(1)
  })
  it('菜单里换一件，点当前这件也会合上；收回抽屉后不再出现', async () => {
    const life = await put('woodfish')
    $('.more')!.click(); await flush()
    $$('.menu button')[2]!.click(); await flush()
    expect([life.ornament.value, $('.menu')]).toEqual(['woodfish', null])
    $('.more')!.click(); await flush()
    $$('.menu button')[0]!.click(); await flush()
    expect([life.ornament.value, $('.menu'), $('.smoke') !== null]).toEqual(['incense', null, true])
    $('.more')!.click(); await flush()
    $('.put')!.click(); await wait(1500)
    expect([$('.ornament'), vi.getTimerCount()]).toEqual([null, 0])
  })
  it.each([null, [], '"x"', { kind: '没有的', y: 'a' }, { kind: 'weight', y: 99, right: 'yes' }])('存的是 %j 也不出错', async (bad) => {
    localStorage.setItem('fz_ornament', JSON.stringify(bad))
    localStorage.setItem('fz_weather', JSON.stringify(bad))
    const life = await import('../../src/components/desk/deskLife')
    expect([null, 'weight']).toContain(life.ornament.value)
    expect(life.ornamentSpot.value.y).toBeLessThanOrEqual(0.9)
    expect([life.ornamentSpot.value.right, life.weatherPref.value]).toEqual([false, 'auto'])
  })
})
