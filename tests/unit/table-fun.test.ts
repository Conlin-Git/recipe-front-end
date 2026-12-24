// @vitest-environment jsdom
/** 掀桌、长按、方糖的眼神，以及结算弹窗里原有按钮不变样。 */
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, effectScope, h, nextTick, shallowReactive, shallowRef } from 'vue'
import { useLongPress } from '../../src/composables/useLongPress'
import MascotFigure from '../../src/components/mascot/MascotFigure.vue'
import { gazeAt } from '../../src/components/mascot/gaze'
import { SOCIAL, type Interaction } from '../../src/games/social/social'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, playAt: () => {}, vibrate: () => {} }))
vi.mock('../../src/design-system/motion', async (load) => ({ ...(await load<object>()), celebrate: async () => {} }))
const media = { fine: true, calm: false }
beforeEach(() => {
  media.fine = true
  media.calm = false
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') ? media.calm : q.includes('fine') ? media.fine : false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.replaceChildren() })

const pointer = (type: string, more: object = {}) => { const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...more }) as any; Object.defineProperty(e, 'pointerType', { value: (more as any).pointerType ?? 'mouse' }); return e }

describe('长按', () => {
  function press(enabled = true) {
    vi.useFakeTimers()
    const fire = vi.fn(), go = vi.fn(), scope = effectScope(), hold = scope.run(() => useLongPress(fire, () => enabled))!
    return { fire, go, scope, hold, click: (detail = 1) => hold.click(go)(new MouseEvent('click', { detail })) }
  }
  it('短按就是普通点击，看不到任何蓄力的样子', () => {
    const { fire, go, hold, click } = press()
    hold.on.pointerdown(pointer('pointerdown')); vi.advanceTimersByTime(180)
    expect(hold.holding.value).toBe(false)
    hold.on.pointerup(); click(); vi.advanceTimersByTime(2000)
    expect([fire.mock.calls.length, go.mock.calls.length]).toEqual([0, 1])
  })
  it('按满 0.6 秒触发一次，松手那一下 click 不算；下一次点击恢复正常', () => {
    const { fire, go, hold, click } = press()
    hold.on.pointerdown(pointer('pointerdown')); vi.advanceTimersByTime(590)
    expect([fire.mock.calls.length, hold.holding.value]).toEqual([0, true])
    vi.advanceTimersByTime(20); hold.on.pointerup(); click()
    expect([fire.mock.calls.length, go.mock.calls.length, hold.holding.value]).toEqual([1, 0, false])
    hold.on.pointerdown(pointer('pointerdown')); hold.on.pointerup(); click()
    expect(go).toHaveBeenCalledTimes(1)
  })
  it('长按之后用键盘触发的点击照常', () => {
    const { go, hold, click } = press()
    hold.on.pointerdown(pointer('pointerdown')); vi.advanceTimersByTime(700); hold.on.pointerup()
    click(0)
    expect(go).toHaveBeenCalledTimes(1)
  })
  it('手指滑开、移出、右键都不触发；不可用时按多久都是普通点击', () => {
    const a = press()
    a.hold.on.pointerdown(pointer('pointerdown', { clientX: 0 })); a.hold.on.pointermove(pointer('pointermove', { clientX: 30 })); vi.advanceTimersByTime(900)
    a.hold.on.pointerdown(pointer('pointerdown')); a.hold.on.pointerleave(); vi.advanceTimersByTime(900)
    a.hold.on.pointerdown(pointer('pointerdown', { button: 2 })); vi.advanceTimersByTime(900)
    expect(a.fire).not.toHaveBeenCalled()
    const b = press(false)
    b.hold.on.pointerdown(pointer('pointerdown')); vi.advanceTimersByTime(3000); b.hold.on.pointerup(); b.click()
    expect([b.fire.mock.calls.length, b.go.mock.calls.length, vi.getTimerCount()]).toEqual([0, 1, 0])
  })
})

describe('结算里的掀桌', () => {
  async function finish(winners: number[], { mySeat = 0 as number | null, online = false } = {}) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default
    const { gameById } = await import('../../src/games/catalog')
    const module = (await import('../../src/games/gomoku/index')).default
    const players = [0, 1].map((seat) => ({ seat, id: `u:${seat}`, name: `P${seat}`, avatar: null, kind: !online && seat ? 'ai' : 'human', difficulty: 'easy', connected: true, autopilot: false }))
    const session = shallowReactive({
      mode: online ? 'online' : 'local', state: module.engine.init(players as never, 1, module.engine.defaultOptions as never, 0), players, result: null as unknown, mySeat,
      active: [0], isMyTurn: false, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {},
    })
    const again = vi.fn(), send = vi.fn(() => true), info = { status: 'finished', round: 1, options: {}, seats: players, spectators: [], host: 'u:0' }
    const conn = online ? { isHost: true, code: 'ABC', chat: [], status: { phase: 'open' }, room: { you: `u:${mySeat ?? 9}`, info }, send() {}, on: () => () => {}, onRelay: () => () => {}, relay() {} } : null
    const app = createApp({ render: () => h(GameTable as never, { meta: gameById('gomoku'), module: { ...module, guide: undefined }, view: defineComponent(() => () => h('div')), session, conn, onAgain: again }) })
    app.provide(SOCIAL, shallowRef(online ? ({ send, state: {}, muted: new Set() } as any) : null))
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    await nextTick()
    const before = document.body.textContent!.includes('掀桌')
    session.result = { winners }
    await nextTick(); vi.advanceTimersByTime(1000); await nextTick()
    const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('.result-acts button')].find((b) => b.textContent!.includes(text))
    const settle = async () => { vi.useRealTimers(); await vi.dynamicImportSettled(); await new Promise((r) => setTimeout(r, 30)) }
    return { app, session, again, send, button, before, settle }
  }
  it('输了：短按仍是再来一局；长按掀桌、不开新局，并给同桌发一个表情', async () => {
    const t = await finish([1], { online: true }), b = t.button('再来一局')!
    expect(t.before).toBe(false)
    b.dispatchEvent(pointer('pointerdown')); vi.advanceTimersByTime(120); b.dispatchEvent(pointer('pointerup')); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect([t.again.mock.calls.length, t.send.mock.calls.length]).toEqual([1, 0])
    b.dispatchEvent(pointer('pointerdown')); vi.advanceTimersByTime(650); b.dispatchEvent(pointer('pointerup')); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(t.again).toHaveBeenCalledTimes(1)
    expect(t.send.mock.calls).toEqual([['emote', 'flip-table']])
    t.app.unmount()
  })
  it('不靠长按也能掀：有一个写着「掀桌」的按钮；演出层只盖一层，演完拿掉', async () => {
    const t = await finish([1])
    t.button('掀桌')!.click(); await nextTick()
    await t.settle()
    // jsdom 没有动画接口，演出直接收场，不会留下一层挡着
    expect(document.querySelector('.flip')).toBeNull()
    expect(t.button('再来一局')).toBeTruthy()
    t.app.unmount()
  })
  it('赢了、平局、观战都没有掀桌；赢家按住再久也是再来一局', async () => {
    const won = await finish([0]), b = won.button('再来一局')!
    expect(won.button('掀桌')).toBeUndefined()
    b.dispatchEvent(pointer('pointerdown')); vi.advanceTimersByTime(3000); b.dispatchEvent(pointer('pointerup')); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(won.again).toHaveBeenCalledTimes(1)
    won.app.unmount()
    for (const [winners, option] of [[[0, 1], {}], [[], {}], [[1], { mySeat: null, online: true }]] as const) {
      const t = await finish([...winners], option)
      expect(t.button('掀桌')).toBeUndefined()
      t.app.unmount()
    }
  })
  it('「听听这一局」：单机能听，联机没登录的游客看不到', async () => {
    const solo = await finish([1])
    expect(solo.button('听听这一局')).toBeTruthy()
    solo.app.unmount()
    const guest = await finish([1], { online: true })
    expect(guest.button('听听这一局')).toBeUndefined()
    expect(guest.button('复盘')).toBeTruthy()
    guest.app.unmount()
  })
})

describe('同桌看到的掀桌', () => {
  async function stage() {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { default: InteractionStage } = await import('../../src/games/social/InteractionStage.vue')
    let emit: (e: Interaction) => void = () => {}
    const social = { me: 'u:1', people: [], muted: new Set(), onEvent: (fn: any) => { emit = fn; return () => {} } }
    const app = createApp(InteractionStage, { social } as any)
    app.mount(document.createElement('div')); await nextTick()
    const say = async (id: string, from: string) => { emit({ key: `${id}${from}`, kind: 'emote', id, from, name: '小麦', to: null, combo: 1, pack: '' }); await nextTick(); return [...document.querySelectorAll('.bub')].map((b) => b.textContent) }
    return { app, say }
  }
  it('只冒一句话，不放全屏演出；自己掀的不重复提示', async () => {
    const { app, say } = await stage()
    expect(await say('flip-table', 'u:1')).toEqual([])
    expect(await say('flip-table', 'u:2')).toEqual(['哗啦——掀桌了！'])
    expect(document.querySelector('.flip')).toBeNull()
    app.unmount()
  })
  it('不认识的表情静静忽略（没更新的客户端收到掀桌就是这样）', async () => {
    const { app, say } = await stage()
    expect(await say('some-future-emote', 'u:2')).toEqual([])
    app.unmount()
  })
})

describe('方糖的眼神', () => {
  const EYES = '<g class="eyes"><g fill="#211b16"><circle cx="24" cy="35" r="3"></circle><circle cx="40" cy="35" r="3"></circle></g><g fill="#fff"><circle cx="25" cy="34" r="1"></circle><circle cx="41" cy="34" r="1"></circle></g></g>'
  const clean = (host: Element) => host.innerHTML.replace(/ data-v-[a-z0-9]+=""/g, '')
  async function mount(props: object) { const host = document.body.appendChild(document.createElement('div')), app = createApp({ render: () => h(MascotFigure, props) }); app.mount(host); await nextTick(); await nextTick(); return { host, app } }
  it('没传朝向：眼睛这一段的标签和从前一字不差，也不监听光标', async () => {
    const listen = vi.spyOn(window, 'addEventListener'), { host, app } = await mount({ plain: true })
    expect(clean(host)).toContain(EYES)
    expect(host.innerHTML).not.toContain('style')
    expect(listen.mock.calls.filter(([t]) => t === 'pointermove')).toHaveLength(0)
    listen.mockRestore()
    app.unmount()
  })
  it('朝向：方向对、有上限、贴脸时不乱动', () => {
    expect(gazeAt({ x: 100, y: 100 }, { x: 900, y: 100 })).toEqual({ x: 2.4, y: 0 })
    expect(gazeAt({ x: 100, y: 100 }, { x: 100, y: -900 })).toEqual({ x: 0, y: -1.8 })
    expect(gazeAt({ x: 100, y: 100 }, { x: 100, y: 100 })).toEqual({ x: 0, y: 0 })
  })
  it('给一个元素就看向它，拿掉就平视', async () => {
    const look = shallowRef<Element | null>(null), host = document.body.appendChild(document.createElement('div')), app = createApp({ render: () => h(MascotFigure, { plain: true, look: look.value }) })
    app.mount(host); await nextTick()
    expect(clean(host)).toContain(EYES)
    const box = (left: number) => () => ({ left, top: 0, width: 40, height: 40 }) as DOMRect
    host.querySelector('svg')!.getBoundingClientRect = box(500)
    const target = document.createElement('i'); target.getBoundingClientRect = box(0)
    look.value = target; await nextTick(); await nextTick()
    expect(host.querySelector<SVGGElement>('.eyes .look')!.style.transform).toBe('translate(-2.4px, 0px)')
    look.value = null; await nextTick(); await nextTick()
    expect(host.querySelector<SVGGElement>('.eyes .look')!.style.transform).toBe('translate(0px, 0px)')
    app.unmount()
  })
  it('跟着光标：全站只听一份，看不见的不动，手指不算，都走了就不再听', async () => {
    vi.useFakeTimers()
    const seen: Array<(on: boolean) => void> = []
    vi.stubGlobal('IntersectionObserver', class { constructor(fn: any) { seen.push((on) => fn([{ isIntersecting: on }])) } observe() {} disconnect() {} })
    const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener'), count = (m: typeof add) => m.mock.calls.filter(([t]) => t === 'pointermove').length
    const a = await mount({ look: 'pointer' }), b = await mount({ look: 'pointer' })
    for (const { host } of [a, b]) host.querySelector('svg')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 40 }) as DOMRect
    expect(count(add)).toBe(0)
    seen[0]!(true); seen[1]!(true); seen[1]!(false)
    expect(count(add)).toBe(1)
    window.dispatchEvent(pointer('pointermove', { clientX: 900, clientY: 20, pointerType: 'touch' })); vi.advanceTimersByTime(200)
    expect(a.host.querySelector('.look')).toBeNull()
    for (let i = 0; i < 20; i++) window.dispatchEvent(pointer('pointermove', { clientX: 900, clientY: 20 }))
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(200); await nextTick()
    expect(a.host.querySelector<SVGGElement>('.look')!.style.transform).toBe('translate(2.4px, 0px)')
    expect([b.host.querySelector('.look'), vi.getTimerCount()]).toEqual([null, 0])
    a.app.unmount(); b.app.unmount()
    expect(count(remove)).toBe(1)
  })
  it('触屏设备和减弱动态效果时不跟光标', async () => {
    const made = vi.fn()
    vi.stubGlobal('IntersectionObserver', class { constructor() { made() } observe() {} disconnect() {} })
    media.fine = false; (await mount({ look: 'pointer' })).app.unmount()
    media.fine = true; media.calm = true; (await mount({ look: 'pointer' })).app.unmount()
    expect(made).not.toHaveBeenCalled()
  })
})

describe('看得见对面的手：什么时候往外发', () => {
  it('车票只在轮到自己时发，免得在地图上比划出路线；别的游戏轮到别人时照发', async () => {
    const layer = { sending: null as boolean | null }
    vi.doMock('../../src/games/social/HandsLayer.vue', () => ({ __esModule: true, default: { props: ['sending'], render() { layer.sending = (this as any).sending; return null } } }))
    vi.resetModules()
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default
    const { gameById } = await import('../../src/games/catalog')
    const players = [0, 1].map((seat) => ({ seat, id: `u:${seat}`, name: `P${seat}`, avatar: null, kind: 'human', difficulty: 'easy', connected: true, autopilot: false }))
    const seen: Array<boolean | null> = []
    for (const [kind, mine] of [['ticket', false], ['ticket', true], ['gomoku', false]] as const) {
      const session = shallowReactive({ mode: 'online', state: {}, players, result: null, mySeat: 0, active: [mine ? 0 : 1], isMyTurn: mine, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {} })
      const info = { status: 'playing', round: 1, options: {}, seats: players, spectators: [], host: 'u:0' }
      const conn = { isHost: true, code: 'ABC', chat: [], status: { phase: 'open' }, room: { you: 'u:0', info }, send() {}, on: () => () => {}, onRelay: () => () => {}, relay() {} }
      const app = createApp({ render: () => h(GameTable as never, { meta: gameById(kind), module: { engine: {} }, view: defineComponent(() => () => h('div')), session, conn }) })
      app.provide(SOCIAL, shallowRef(null))
      app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
      layer.sending = null
      await vi.waitFor(() => { if (layer.sending === null) throw new Error('还没画出来') }, { timeout: 4000 })
      seen.push(layer.sending)
      app.unmount()
    }
    vi.doUnmock('../../src/games/social/HandsLayer.vue'); vi.resetModules()
    expect(seen).toEqual([false, true, true])
  })
})
