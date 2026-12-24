// @vitest-environment jsdom
/** 慢慢搓牌：点、拖、键盘、到点自己翻；按了行动按钮算看过；观战、复盘、托管、安静档不盖；没翻开前不剧透、不发消息。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref, shallowReactive, type App, type Component } from 'vue'

const system = vi.hoisted(() => ({ reduced: false }))
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: system.reduced, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))

import { setLively } from '../../src/design-system/lively'
import type { GameEngine, GameEvent, PlayerInfo } from '../../src/games/core/types'
import { engine as davinci } from '../../src/games/davinci/engine'
import type { DavinciState } from '../../src/games/davinci/rules'
import DavinciView from '../../src/games/davinci/View.vue'
import { engine as holdem } from '../../src/games/holdem/engine'
import type { HoldemState } from '../../src/games/holdem/rules'
import HoldemView from '../../src/games/holdem/View.vue'
import { engine as love } from '../../src/games/loveletter/engine'
import type { LoveState } from '../../src/games/loveletter/rules'
import LoveView from '../../src/games/loveletter/View.vue'
import { LIFT_MS, PEEL_MS, peelAll, usePeel } from '../../src/games/shared/PeelCard'
import PeelCard from '../../src/games/shared/PeelCard.vue'
import { start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
let app: App | null = null
const flush = async (ms = 0) => { await vi.advanceTimersByTimeAsync(ms); await nextTick(); await nextTick() }
const one = (selector: string) => document.querySelector<HTMLElement>(selector)
const cover = () => one('.pc-cover:not(.pc-away)')
function mount(component: Component, props: object = {}) {
  app = createApp({ render: () => h(component as any, props) })
  app.mount(document.body.appendChild(document.createElement('div')))
}
function point(type: string, x: number, y: number) { const el = one('.pc-cover')!; el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, clientX: x, clientY: y, button: 0 })) }
async function drag(dx: number, dy: number, end = 'pointerup') { point('pointerdown', 95, 135); await nextTick(); point('pointermove', 95 + dx / 2, 135 + dy / 2); point('pointermove', 95 + dx, 135 + dy); await nextTick(); point(end, 95 + dx, 135 + dy); await nextTick() }

beforeEach(() => {
  vi.useFakeTimers()
  system.reduced = false
  setLively('normal')
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(140)
  Element.prototype.animate = (() => ({ finished: Promise.resolve() })) as never
})
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear() })

describe('搓牌公共件', () => {
  /** 外面套一个按钮，看点按会不会漏出去 */
  const allowed = ref(true), leaked = vi.fn()
  let peel: ReturnType<typeof usePeel>
  async function lay(nested = false) {
    allowed.value = true
    leaked.mockClear()
    mount(defineComponent({ setup() { peel = usePeel(() => allowed.value); return () => h(nested ? 'button' : 'div', { class: 'host', onClick: leaked }, h(PeelCard, { state: peel.state.value, label: '河牌', nested, onOpen: peel.open }, { default: () => h('b', '黑桃 A'), back: () => h('i', '牌背') })) } }))
    peel.cover()
    await flush(5) // 时间不走的话，Vue 会把同一毫秒里的事件当成监听挂上之前发生的
    expect(cover()).not.toBeNull()
  }
  it('轻点一下直接翻开，掀走之后牌背不留在页面上', async () => {
    await lay()
    point('pointerdown', 50, 70); point('pointerup', 52, 71)
    expect(peel.closed.value).toBe(false)
    await flush(LIFT_MS)
    expect(one('.pc-cover')).toBeNull()
  })
  it('拖过一半松手翻开；没过半、往外拖、被系统打断都盖回去', async () => {
    await lay()
    await drag(-40, -30)
    expect(peel.closed.value).toBe(true)
    await drag(90, 60)
    expect(peel.closed.value).toBe(true)
    await drag(-80, -60, 'pointercancel')
    expect(peel.closed.value).toBe(true)
    await drag(-60, -20)
    expect(peel.closed.value).toBe(false)
  })
  it('拖着的时候折痕跟着手走，触屏不带着页面滚', async () => {
    await lay()
    const before = one('.pc-frame')!.style.transform
    point('pointerdown', 95, 135); point('pointermove', 60, 100); await nextTick()
    const near = one('.pc-frame')!.style.transform
    point('pointermove', 40, 90); await nextTick()
    expect(new Set([before, near, one('.pc-frame')!.style.transform]).size).toBe(3)
    const { readFileSync } = await import('node:fs')
    expect(readFileSync('src/games/shared/PeelCard.vue', 'utf8')).toMatch(/\.pc-cover \{[^}]*touch-action: none/)
  })
  it.each(['Enter', ' '])('键盘 %j 直接翻开', async (key) => {
    await lay()
    expect(cover()!.getAttribute('aria-label')).toBe('河牌，按一下翻开')
    cover()!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    expect(peel.closed.value).toBe(false)
  })
  it('四秒没掀自己翻开', async () => {
    await lay()
    await flush(PEEL_MS - 50)
    expect(peel.closed.value).toBe(true)
    await flush(60)
    expect(peel.closed.value).toBe(false)
    await flush(LIFT_MS)
    expect(peel.state.value).toBe('none')
  })
  it('放在按钮里：掀牌那一下补发的 click 不漏给按钮，下一次点按照常生效', async () => {
    await lay(true)
    point('pointerdown', 50, 70); point('pointerup', 50, 70)
    await nextTick()
    const face = one('.pc-face b')!
    face.click() // 触屏的 click 会晚一点来，这时牌背已经让开了
    expect(leaked).not.toHaveBeenCalled()
    face.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }))
    face.click()
    expect(leaked).toHaveBeenCalledTimes(1)
  })
  it('盖着时牌面不给读屏念；读屏只发 click 也能翻开', async () => {
    await lay()
    expect(one('.pc-face')!.getAttribute('aria-hidden')).toBe('true')
    cover()!.click()
    expect([peel.closed.value, leaked.mock.calls.length]).toEqual([false, 0])
    await flush()
    expect(one('.pc-face')!.hasAttribute('aria-hidden')).toBe(false)
  })
  it('不该搓的时候：安静档、减弱动效不盖；半路变成不许搓，当场亮出来', async () => {
    await lay()
    allowed.value = false
    expect(peel.state.value).toBe('none')
    allowed.value = true
    setLively('quiet'); peel.cover()
    expect(peel.state.value).toBe('none')
    setLively('normal'); system.reduced = true; peel.cover()
    expect(peel.state.value).toBe('none')
    system.reduced = false; peel.cover()
    expect(peel.state.value).toBe('shut')
    setLively('quiet')
    expect(peel.state.value).toBe('none')
  })
})

/** 一桌真规则、假网络：act 让某个座位走一步，界面收到的和联机时一样，只有自己座位的视图 */
function sit<S, A>(engine: GameEngine<S, A, any>, first: S, over: { mode?: 'online' | 'replay'; mySeat?: number | null; players?: Partial<PlayerInfo>[] } = {}) {
  let full = first
  const seat = over.mySeat === undefined ? 0 : over.mySeat, listeners = new Set<(e: GameEvent[], s: S, p: S | null) => void>(), dispatch = vi.fn()
  const session: any = shallowReactive({
    mode: over.mode ?? 'online', state: engine.view!(first, seat), mySeat: seat, result: null, busy: false, dispatch,
    players: [0, 1].map((i) => ({ seat: i, id: `p${i}`, name: `玩家${i}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false, ...over.players?.[i] })),
    get active(): number[] { return this.result ? [] : engine.active(this.state) }, get isMyTurn(): boolean { return this.mySeat !== null && this.active.includes(this.mySeat) },
    onEvents(fn: any) { listeners.add(fn); return () => listeners.delete(fn) },
  })
  const act = (who: number, action: A) => {
    const ctx = { rand: 7, now: 1000 }
    expect(engine.validate(full, who, action, ctx)).toBeNull()
    const { state, events } = engine.reduce(full, who, action, ctx), before = session.state
    full = state
    session.result = engine.result(state)
    session.state = engine.view!(state, seat)
    listeners.forEach((fn) => fn(engine.viewEvents ? engine.viewEvents(events, seat, state) : events, session.state, before))
  }
  return { session, act, dispatch, get full() { return full } }
}
const text = (selector: string) => one(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
const button = (word: string) => [...document.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.includes(word))!

describe('德州扑克的河牌', () => {
  /** 两人局：0 号拿 A 9，牌面 A K 7 2，河牌再来一张 A */
  function table(): HoldemState {
    const s = start(holdem, 2, { clock: 0 }, 3).state as HoldemState
    const seat = s.turn
    s.players[0]!.cards = ['SA', 'H9']; s.players[1]!.cards = ['SQ', 'DJ']
    s.deck = ['C3', 'C4', 'C5', 'HA', 'D3', 'C2', 'D4', 'S7', 'DK', 'CA', 'D5']
    s.left = s.deck.length
    expect([0, 1]).toContain(seat)
    return s
  }
  async function toRiver(over: Parameters<typeof sit>[2] = {}) {
    const t = sit(holdem as any, table() as any, over) as any
    mount(HoldemView, { session: t.session, conn: null })
    await flush(4000)
    for (let i = 0; i < 12 && t.full.board.length < 5; i++) { const who = t.full.turn, owe = t.full.high - t.full.players[who].bet; t.act(who, { type: owe ? 'call' : 'check' }); await flush(t.full.board.length === 5 ? 1400 : 2600) }
    expect(t.full.board).toHaveLength(5)
    return t
  }
  it('盖着时牌型只按前四张说，翻开后才说三条；全程不发消息', async () => {
    const t = await toRiver()
    expect(cover()).not.toBeNull()
    expect(text('.verdict')).toBe('河牌盖着点一下翻开')
    expect(one('.board .cell:last-child .best')).toBeNull()
    expect(document.querySelectorAll('.board .pc-cover')).toHaveLength(1)
    button('牌型').click(); await flush()
    expect(text('.book .mine .text b')).toBe('一对你现在')
    cover()!.click(); await flush()
    expect(text('.book .mine .text b')).toBe('三条你现在')
    expect(text('.verdict')).toContain('三条')
    expect(t.dispatch).not.toHaveBeenCalled()
  })
  it('行动按钮随时能按，按下去就算看过了', async () => {
    const t = await toRiver()
    if (t.full.turn !== 0) { t.act(1, { type: 'check' }); await flush(700) }
    expect(cover()).not.toBeNull()
    one('[data-act="call"]')!.click()
    await flush()
    expect(cover()).toBeNull()
    expect(t.dispatch.mock.calls).toEqual([[{ type: 'check' }]])
  })
  it.each([['观战', { mySeat: null }], ['复盘', { mode: 'replay' as const }], ['托管中', { players: [{ autopilot: true }] }]])('%s：河牌直接亮着', async (_, over) => {
    await toRiver(over)
    expect(one('.pc-cover')).toBeNull()
    expect(document.querySelectorAll('.board .poker-face')).toHaveLength(5)
  })
  it('要亮牌比大小了还没掀：先翻开再比', async () => {
    const t = await toRiver()
    expect(cover()).not.toBeNull()
    t.act(t.full.turn, { type: 'check' }); t.act(t.full.turn, { type: 'check' })
    await flush(1200)
    expect(cover()).toBeNull()
  })
})

describe('达芬奇密码抽到的牌', () => {
  function table(turn = 0): DavinciState {
    const s = start(davinci, 2, {}, 3).state as DavinciState
    let k = 0
    const row = (list: Array<[0 | 1, number]>) => list.map(([c, n]) => ({ k: k++, c, n, up: false }))
    return { ...s, rows: [row([[0, 1], [1, 4], [0, 8]]), row([[1, 2], [0, 5], [1, 9]])], pool: [[3, 6], [7, 10]], left: [2, 2], phase: 'draw', ready: [true, true], turn, drawn: null, dealt: k, log: [] } as never
  }
  const digit = () => one('.stand .pc-face .digit')?.textContent
  async function draw(over: Parameters<typeof sit>[2] = {}, turn = 0) {
    const t = sit(davinci as any, table(turn) as any, over) as any
    mount(DavinciView, { session: t.session, conn: null })
    await flush(50)
    t.act(turn, { type: 'draw', c: 0 })
    await flush(900)
    return t
  }
  it('自己抽的先盖着：说明和提示都不带数字，掀开才有', async () => {
    await draw()
    expect(cover()).not.toBeNull()
    expect(one('.stand .held')!.hasAttribute('data-tip')).toBe(false)
    expect(text('.stand small')).toBe('点一下翻开')
    cover()!.click(); await flush()
    expect(one('.stand .held')!.dataset.tip).toContain(digit()!)
  })
  it('点「提示一步」之前先全掀开，提示不会赶在自己看牌之前说出来', async () => {
    await draw()
    peelAll(); await flush()
    expect(cover()).toBeNull()
    expect(one('.stand .held')!.dataset.tip).toContain(digit()!)
  })
  it('去点对手的牌就算看过了；猜出去也不会还盖着', async () => {
    const t = await draw()
    one('.foe .spot.can')!.click(); await flush()
    expect(cover()).toBeNull()
    expect(document.querySelector('.dial')).not.toBeNull()
    expect(t.dispatch).not.toHaveBeenCalled()
  })
  it.each([['别人抽的', {}, 1], ['观战', { mySeat: null }, 0], ['复盘', { mode: 'replay' as const }, 0]])('%s不盖', async (_, over, turn) => {
    await draw(over, turn)
    expect(one('.pc-cover')).toBeNull()
  })
})

describe('情书摸到的牌', () => {
  /** 1 号先走一步侍女，然后 0 号摸到国王；手里原来是女伯爵 */
  function table(drawn = 6): LoveState {
    const s = start(love, 2, {}, 3).state as LoveState
    return { ...s, deck: [1, 1, 3, drawn], left: 4, aside: 8, buried: true, open: [], turn: 1, log: [], players: [[7], [4, 2]].map((hand) => ({ hand, count: hand.length, out: false, safe: false, pile: [] })) } as never
  }
  async function draw(over: Parameters<typeof sit>[2] = {}, drawn = 6) {
    const t = sit(love as any, table(drawn) as any, over) as any
    mount(LoveView, { session: t.session, conn: null })
    await flush(50)
    t.act(1, { type: 'play', card: 4 })
    await flush(3600)
    return t
  }
  const grips = () => [...document.querySelectorAll<HTMLElement>('.hand .grip')]
  it('不提前说：提示、记牌、读屏名字里都没有这张', async () => {
    await draw()
    expect(cover()).not.toBeNull()
    expect(grips()).toHaveLength(2)
    expect(text('.bar p')).toBe('刚摸的牌还盖着，点一下翻开')
    expect(grips()[1]!.getAttribute('aria-label')).not.toContain('国王')
    expect(document.querySelectorAll('.grip.dim')).toHaveLength(0) // 女伯爵规则生效会把国王压暗
    expect(text('.tracker .cell:nth-of-type(6)')).toContain('×1')
    grips()[1]!.click(); await flush() // 键盘在按钮上按回车
    expect(text('.bar p')).toContain('必须打出女伯爵')
    expect(text('.tracker .cell:nth-of-type(6)')).toContain('×0')
  })
  it('掀牌不会顺手把它选中；直接点另一张就当看过了，照常选中', async () => {
    const t = await draw({}, 1)
    cover()!.click(); await flush(LIFT_MS)
    expect(document.querySelectorAll('.chosen')).toHaveLength(0)
    app!.unmount(); document.body.replaceChildren()
    await draw({}, 1)
    grips()[0]!.click(); await flush()
    expect(cover()).toBeNull()
    expect([...document.querySelectorAll<HTMLElement>('.chosen')].map((g) => g.dataset.card)).toEqual(['7'])
    expect(t.dispatch).not.toHaveBeenCalled()
  })
  it.each([['观战', { mySeat: null }], ['复盘', { mode: 'replay' as const }], ['托管中', { players: [{ autopilot: true }] }]])('%s：直接亮着', async (_, over) => {
    await draw(over)
    expect(one('.pc-cover')).toBeNull()
  })
})
