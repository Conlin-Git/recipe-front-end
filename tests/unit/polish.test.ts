// @vitest-environment jsdom
/** 动效与素材精修、聚会游戏默认本地词库。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import AssetImage from '../../src/components/games/AssetImage.vue'
import FloatingDelta from '../../src/components/ui/FloatingDelta.vue'
import RollingNumber from '../../src/components/ui/RollingNumber.vue'
import { flyTo, resetPointer, trackPointer } from '../../src/design-system/motion'
import codenames from '../../src/games/codenames'
import { engine as codenamesEngine } from '../../src/games/codenames/engine'
import { WORDS } from '../../src/games/codenames/words'
import { rngFrom } from '../../src/games/core/rng'
import { LocalSession } from '../../src/games/core/session'
import undercover from '../../src/games/undercover'
import { engine as undercoverEngine } from '../../src/games/undercover/engine'
import UndercoverView from '../../src/games/undercover/View.vue'
import { PAIRS, pickPair, THEMES } from '../../src/games/undercover/words'

vi.mock('virtual:game-assets', () => ({ default: { 'a/one': '/game-assets/a/one.webp?v=1', 'a/two': '/game-assets/a/two.webp?v=1' } }))

let reduced = false
let app: App | null = null
beforeEach(() => { reduced = false; vi.stubGlobal('matchMedia', () => ({ matches: reduced })) })
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; vi.unstubAllGlobals(); vi.useRealTimers() })
function mount(component: Component, props: object, slots?: object) {
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => h(component, props, slots) })
  app.mount(host)
  return host
}

describe('卡片倾斜', () => {
  it('移动期间挂 tilting 跟手，离开后移除；触屏不触发', () => {
    const el = document.createElement('div')
    const event = (pointerType: string) => ({ pointerType, currentTarget: el, clientX: 0, clientY: 0 }) as unknown as PointerEvent
    trackPointer(event('touch'))
    expect(el.classList.contains('tilting')).toBe(false)
    trackPointer(event('mouse'))
    expect(el.classList.contains('tilting')).toBe(true)
    resetPointer(event('mouse'))
    expect(el.classList.contains('tilting')).toBe(false)
    expect(el.style.getPropertyValue('--tilt-x')).toBe('0deg')
  })
})

describe('飞行动效', () => {
  const calls: Array<{ el: Element; frames: Keyframe[]; options: KeyframeAnimationOptions; land: () => void }> = []
  const original = Element.prototype.animate
  beforeEach(() => {
    calls.length = 0
    Element.prototype.animate = function (frames: Keyframe[], options: KeyframeAnimationOptions) {
      let land = () => {}
      const finished = new Promise<void>((resolve) => { land = resolve })
      calls.push({ el: this, frames, options, land })
      return { finished } as unknown as Animation
    } as never
  })
  afterEach(() => { Element.prototype.animate = original })
  function box(width: number, style = '') {
    const el = document.body.appendChild(document.createElement('div'))
    el.style.cssText = style
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: 20 }) as DOMRect
    return el
  }

  it('副本锁住原字号；落地后目标叠加式轻弹，承诺在落地时就完成', async () => {
    const from = box(40, 'font-size: 23px'), to = box(100)
    const flight = flyTo(from, to)
    expect((calls[0]!.el as HTMLElement).style.fontSize).toBe('23px')
    calls[0]!.land()
    await flight
    expect(document.body.contains(calls[0]!.el)).toBe(false)
    expect(calls).toHaveLength(2)
    expect(calls[1]!.el).toBe(to)
    expect(calls[1]!.frames.map((f) => f.transform)).toEqual(['scale(1)', 'scale(1.07)', 'scale(1)'])
    expect(calls[1]!.options).toMatchObject({ duration: 220, composite: 'add' })
  })
  it('接连落进同一处只弹一次，弹完才能再弹；大面板按像素封顶；可以指定由容器来接', async () => {
    const from = box(40), panel = box(1200), icon = box(10)
    const one = flyTo(from, icon, { catcher: panel }), two = flyTo(from, icon, { catcher: panel })
    calls[0]!.land(); calls[1]!.land()
    await Promise.all([one, two])
    expect(calls).toHaveLength(3)
    expect(calls[2]!.el).toBe(panel)
    expect(calls[2]!.frames[1]!.transform).toBe('scale(1.01)')
    calls[2]!.land()
    await new Promise((r) => setTimeout(r))
    const three = flyTo(from, icon, { catcher: panel })
    calls[3]!.land()
    await three
    expect(calls).toHaveLength(5)
  })
  it('减少动态效果时既不飞也不弹', async () => {
    reduced = true
    await flyTo(box(40), box(100))
    expect(calls).toHaveLength(0)
  })
})

describe('滚动数字', () => {
  it('300 毫秒内缓出到位，中途再变从当前数字接着滚', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const props = reactive({ value: 100 })
    const host = mount(RollingNumber, props)
    const shown = () => Number(host.textContent)
    props.value = 200
    await nextTick()
    vi.advanceTimersByTime(100); await nextTick()
    const mid = shown()
    expect(mid).toBeGreaterThan(130)
    expect(mid).toBeLessThan(200)
    props.value = 0
    await nextTick()
    vi.advanceTimersByTime(17); await nextTick()
    expect(shown()).toBeGreaterThan(mid * 0.6)
    vi.advanceTimersByTime(320); await nextTick()
    expect(shown()).toBe(0)
    expect(host.querySelector('.rolling')).toBeNull()
  })
  it('拖动滑块时一帧一变，数字紧跟不停住；停手后的下一次变化照常滚动', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const props = reactive({ value: 60000 })
    const host = mount(RollingNumber, props)
    for (let i = 1; i <= 30; i++) { props.value = 60000 - i * 900; await nextTick(); vi.advanceTimersByTime(16); await nextTick(); if (i > 1) expect(Number(host.textContent)).toBe(props.value) }
    vi.advanceTimersByTime(200)
    props.value = 0
    await nextTick(); vi.advanceTimersByTime(50); await nextTick()
    expect(Number(host.textContent)).toBeGreaterThan(0)
  })
  it('减少动态效果时直接到位，并支持自定义格式', async () => {
    reduced = true
    const props = reactive({ value: 1, format: (n: number) => `第${n}` })
    const host = mount(RollingNumber, props)
    props.value = 9000
    await nextTick()
    expect(host.textContent).toBe('第9000')
  })
})

describe('增减飘字', () => {
  it('盯着数值飘出差值，过后移除；首次显示和减少动态效果时不飘', async () => {
    vi.useFakeTimers()
    const props = reactive({ value: 10 })
    const host = mount(FloatingDelta, props)
    expect(host.querySelectorAll('i')).toHaveLength(0)
    props.value = 60; await nextTick()
    props.value = 40; await nextTick()
    expect([...host.querySelectorAll('i')].map((i) => [i.textContent, i.classList.contains('minus')])).toEqual([['+50', false], ['-20', true]])
    vi.advanceTimersByTime(1200); await nextTick()
    expect(host.querySelectorAll('i')).toHaveLength(0)
    reduced = true
    props.value = 0; await nextTick()
    expect(host.querySelectorAll('i')).toHaveLength(0)
  })
  it('也可以由外层逐笔给出', () => {
    expect(mount(FloatingDelta, { items: [{ id: 1, amount: 200 }, { id: 2, amount: -3 }] }).textContent).toBe('+200-3')
  })
})

describe('素材缓存', () => {
  const probes: Array<{ src: string; onload: () => void }> = []
  beforeEach(() => { probes.length = 0; vi.stubGlobal('Image', class { src = ''; onload = () => {}; constructor() { probes.push(this) } }) })
  const slots = { fallback: () => h('svg', { class: 'art' }) }
  it('第一次先画矢量图再淡入；再次挂载同步显示，不闪也不重复淡入', async () => {
    let host = mount(AssetImage, { src: 'a/one' }, slots)
    expect(host.querySelector('.art')).not.toBeNull()
    probes[0]!.onload(); await nextTick()
    expect(host.querySelector('img')!.classList.contains('asset-fresh')).toBe(true)
    app!.unmount()
    host = mount(AssetImage, { src: 'a/one' }, slots)
    expect(host.querySelector('.art')).toBeNull()
    expect(host.querySelector('img')!.classList.contains('asset-fresh')).toBe(false)
    expect(probes).toHaveLength(1)
    // 缓存被清掉又取不到：退回矢量图
    host.querySelector('img')!.dispatchEvent(new Event('error')); await nextTick()
    expect(host.querySelector('.art')).not.toBeNull()
  })
  it('切到没加载过的图时重新走加载', async () => {
    const props = reactive({ src: 'a/two' })
    const host = mount(AssetImage, props, slots)
    probes[0]!.onload(); await nextTick()
    props.src = 'a/none'; await nextTick()
    expect(host.querySelector('.art')).not.toBeNull()
    props.src = 'a/two'; await nextTick()
    expect(host.querySelector('img')).not.toBeNull()
  })
})

describe('谁是卧底内置词库', () => {
  const all = Object.values(PAIRS).flat()
  it('300 对以上，每个主题至少 30 对，词不重复、互不包含', () => {
    expect(all.length).toBeGreaterThanOrEqual(300)
    for (const theme of THEMES) expect(PAIRS[theme]!.length, theme).toBeGreaterThanOrEqual(30)
    for (const pair of all) {
      expect(pair, pair.join()).toHaveLength(2)
      for (const w of pair) expect(w).toMatch(/^[\u4e00-\u9fa5]{2,6}$/)
      expect(pair[0].includes(pair[1]) || pair[1].includes(pair[0]), pair.join()).toBe(false)
    }
    const words = all.flat()
    expect(words.filter((w, i) => words.indexOf(w) !== i)).toEqual([])
  })
  it('房规里的每个主题都有词；避开用过的，用完后仍能抽', () => {
    const themes = undercover.options.find((o) => o.key === 'theme')!.choices!.map((c) => c.value)
    expect(themes).toEqual(['', ...THEMES])
    const rng = rngFrom(3)
    const key = (p: string[]) => [...p].sort().join()
    const food = new Set(PAIRS['美食']!.map(key))
    const [first, ...rest] = PAIRS['美食']!
    for (let i = 0; i < 40; i++) expect(food.has(key(pickPair(rng, '美食')))).toBe(true)
    expect(key(pickPair(rng, '美食', rest.flat()))).toBe(key(first!))
    expect(food.has(key(pickPair(rng, '美食', PAIRS['美食']!.flat())))).toBe(true)
  })
  it('默认不用大模型；没人发词时到点由引擎从所选主题里抽', () => {
    expect(undercoverEngine.defaultOptions.llm).toBe(false)
    const players = [0, 1, 2, 3].map((seat) => ({ seat, name: `P${seat}`, kind: 'human' as const }))
    const s = undercoverEngine.init(players, 1, { blank: false, seconds: 60, theme: '出行' }, 0)
    const words = [1, 2, 3, 4, 5].map((rand) => undercoverEngine.reduce(s, 0, { type: 'time' }, { rand, now: 30_000 }).state.words!)
    for (const w of words) expect(PAIRS['出行']!.flat()).toContain(w.civilian)
    expect(new Set(words.map((w) => w.civilian)).size).toBeGreaterThan(1)
    expect(PAIRS['出行']!.flat()).toContain((undercoverEngine.ai(s, 0, 'normal', rngFrom(9)) as { civilian: string }).civilian)
  })
})

describe('谁是卧底发词', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
  function open(llm: boolean, mode: 'local' | 'online' = 'local') {
    const players = [0, 1, 2].map((seat) => ({ seat, id: `u${seat}`, name: `P${seat}`, kind: 'human' as const, avatar: null, connected: true, autopilot: false }))
    const state = undercoverEngine.init(players, 1, { blank: false, seconds: 60, theme: '动物', llm }, Date.now())
    const dispatch = vi.fn()
    const session = { mode, state: undercoverEngine.view!(state, 0), players, mySeat: 0, active: [0], isMyTurn: true, busy: false, result: null, dispatch, onEvents: () => () => {} }
    const conn = mode === 'online' ? { clockOffset: 0, now: () => Date.now(), room: { info: { host: 'u0' } } } : null
    const host = mount(UndercoverView, { session, conn })
    return { dispatch, hint: () => host.querySelector('.status strong')!.textContent }
  }
  const animals = PAIRS['动物']!.flat()

  it.each([true, false])('联机等待裁判，不在房主端生成或记录双方词，现编开关 %s', async (llm) => {
    const { dispatch, hint } = open(llm, 'online')
    await nextTick()
    expect(hint()).toBe('正在发词')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
    expect(localStorage.getItem('afu_undercover_used')).toBeNull()
  })
  it('本地默认进场就从内置词库发词，不请求接口，并记下用过的词', () => {
    const { dispatch, hint } = open(false)
    expect(hint()).toBe('正在发词')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledTimes(1)
    const { type, civilian, undercover: spy } = dispatch.mock.calls[0]![0]
    expect(type).toBe('words')
    expect(animals).toContain(civilian)
    expect(animals).toContain(spy)
    expect(JSON.parse(localStorage.getItem('afu_undercover_used')!)).toEqual([civilian, spy])
  })
  it('本地打开现编开关才请求；请求失败用内置词', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 0, data: { civilian: '甲词', undercover: '乙词', source: 'ai' }, msg: '' })))
    const first = open(true)
    expect(first.hint()).toBe('AI 正在现编词语')
    await vi.waitFor(() => expect(first.dispatch).toHaveBeenCalledWith({ type: 'words', civilian: '甲词', undercover: '乙词' }))
    app!.unmount(); document.body.innerHTML = ''
    fetchMock.mockRejectedValueOnce(new Error('断网'))
    const second = open(true)
    await vi.waitFor(() => expect(second.dispatch).toHaveBeenCalledTimes(1))
    expect(animals).toContain(second.dispatch.mock.calls[0]![0].civilian)
  })
})

describe('行动代号默认本地联想', () => {
  const fetchMock = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(() => {}))
  beforeEach(() => {
    setActivePinia(createPinia()); localStorage.clear(); fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock)
    history.replaceState(null, '', '/games/codenames?room=ABC234')
    localStorage.setItem('afu_guest_ABC234', 'guest-token')
  })
  afterEach(() => { history.replaceState(null, '', '/') })
  const players = [0, 1, 2, 3].map((seat) => ({ seat, id: `local:${seat}`, name: `P${seat}`, kind: 'ai' as const, difficulty: 'normal' as const, avatar: null, connected: true, autopilot: false }))
  const think = (llm?: boolean) => {
    const session = new LocalSession('codenames', codenames, players, { aiSpymaster: false, ...(llm === undefined ? {} : { llm }) })
    const state = session.replay && codenamesEngine.init(players, 1, { aiSpymaster: false, llm }, 0)
    void (session as unknown as { think: (s: unknown, p: unknown) => Promise<unknown> }).think(state, players[0]).catch(() => {})
    session.dispose()
  }

  it('词库 500 个以上；房规没打开时不请求大模型，打开才请求', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(500)
    expect(codenamesEngine.defaultOptions.llm).toBe(false)
    vi.stubGlobal('Worker', class { postMessage() {} terminate() {} addEventListener() {} })
    think(); think(false)
    expect(fetchMock).not.toHaveBeenCalled()
    think(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('等 4 秒就放弃；同一条线索猜词失败后不再逐张重试', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const base = codenamesEngine.init(players, 1, { aiSpymaster: false, llm: true }, 0)
    const s = { ...base, phase: 'guess' as const, left: 3, history: [{ team: base.turn, word: '海洋', count: 2, picks: [] }] }
    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ code: 502, data: null, msg: '忙' }), { status: 502 }))
    await expect(codenames.remoteAi(s, 2)).rejects.toThrow()
    expect(timeout).toHaveBeenCalledWith(4000)
    await expect(codenames.remoteAi(s, 2)).rejects.toThrow('交给本地 AI')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    timeout.mockRestore()
  })
})
