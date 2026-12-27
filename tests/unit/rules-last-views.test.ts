// @vitest-environment jsdom
/** 除引擎外的切页、操作在途和本地保存回归。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App, type Component } from 'vue'
import { createPinia } from 'pinia'
import { seats, start } from './helpers'
import { engine as holdem } from '../../src/games/holdem/engine'
import HoldemView from '../../src/games/holdem/View.vue'
import { engine as mp } from '../../src/games/monopoly/engine'
import { DECKS } from '../../src/games/monopoly/data'
import DrawView from '../../src/games/draw/View.vue'
import { engine as draw } from '../../src/games/draw/engine'
import TypingView from '../../src/games/typing/View.vue'
import { engine as typing } from '../../src/games/typing/engine'
import { buildText } from '../../src/games/typing/texts'
import { galleryStore } from '../../src/games/draw/gallery'
import SoupView from '../../src/games/soup/View.vue'
import { engine as soup } from '../../src/games/soup/engine'
import WheelView from '../../src/games/wheel/View.vue'
import { engine as wheel } from '../../src/games/wheel/engine'
import { flushMix, setTrack } from '../../src/components/toys/ambience'
import PixelPage from '../../src/views/life/PixelPage.vue'

const sounds = vi.hoisted(() => [] as string[])
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
})
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (name: string) => sounds.push(name), vibrate: vi.fn(), audioContext: () => ({}) }))
vi.mock('../../src/design-system/motion', async (load) => ({ ...(await load<object>()), reducedMotion: () => false, celebrate: vi.fn(), flyTo: async () => {} }))
vi.mock('../../src/api/party', () => ({ askSoup: vi.fn(), generateSoup: vi.fn(), listSoups: async () => [], revealSoup: vi.fn() }))

let app: App | null = null
const drop = () => { app?.unmount(); app = null; document.body.replaceChildren() }
beforeEach(() => { vi.useFakeTimers(); sounds.length = 0; localStorage.clear() })
afterEach(() => { drop(); vi.restoreAllMocks(); vi.useRealTimers() })
const ctx = { now: 0, rand: 0 }

async function sit<T>(view: Component, state: T, n = 2) {
  type Receive = (events: unknown[], state: T, before: T) => void
  const heard: Receive[] = []
  const players = seats(n).map(p => ({ ...p, id: 'u:' + p.seat, avatar: null, connected: true, autopilot: false }))
  const session = shallowReactive({
    mode: 'online', state, players, mySeat: 0, active: [], isMyTurn: false, result: null, busy: false,
    dispatch: vi.fn(), onEvents: (fn: Receive) => { heard.push(fn); return () => {} },
  })
  const conn = { room: shallowReactive({ you: 'u:0', info: { host: 'u:0', code: 'test', round: 1, status: 'playing', gagged: [] } }), relay: vi.fn(), status: { phase: 'open' }, clockOffset: 0, now: () => Date.now(), onRelay: () => () => {}, on: () => () => {} }
  app = createApp({ render: () => h(view, { session, conn }) })
  app.use(createPinia())
  app.mount(document.body.appendChild(document.createElement('div')))
  await nextTick()
  return { session, conn, turn: async (next: T, events: unknown[] = []) => {
    const before = session.state
    session.state = next
    heard.forEach(fn => fn(events, next, before))
    await nextTick()
  } }
}

it('R26 翻牌发出第一声后离桌，后两声取消', async () => {
  const s = holdem.view!({ ...start(holdem, 2).state, hand: 2 }, 0)
  const { turn } = await sit(HoldemView, s)
  await turn(s, [{ type: 'street', street: 1, cards: ['SA', 'H2', 'D3'] }])
  await vi.advanceTimersByTimeAsync(180)
  expect(sounds.filter(v => v === 'card')).toHaveLength(1)
  drop()
  await vi.advanceTimersByTimeAsync(2000)
  expect(sounds.filter(v => v === 'card')).toHaveLength(1)
})

it('R33 出狱卡使用或欠银行破产归牌底，欠玩家破产移交且不复制', () => {
  for (const mode of ['pardon', 'bank', 'heir']) {
    const s = start(mp, 3).state, seat = s.turn, p = s.players[seat]!, heir = (seat + 1) % 3
    const id = DECKS[0].findIndex(c => c.effect.do === 'free')
    s.piles[0] = s.piles[0].filter(i => i !== id)
    s.left[0] = s.piles[0].length
    p.pardons = [0]
    if (mode === 'pardon') p.jail = 1
    else {
      p.cash = 0
      s.phase = 'debt'
      s.debts = [{ from: seat, to: mode === 'bank' ? null : heir, amount: 2000, why: '欠款' }]
    }
    const action = mode === 'pardon' ? { type: 'pardon' as const } : { type: 'bankrupt' as const }
    expect(mp.validate(s, seat, action, ctx)).toBeNull()
    const after = mp.reduce(s, seat, action, ctx).state
    expect(after.players[seat]!.pardons).toEqual([])
    expect(after.players[heir]!.pardons).toEqual(mode === 'heir' ? [0] : [])
    expect(after.piles[0]).toEqual(mode === 'heir' ? s.piles[0] : [...s.piles[0], id])
    expect(after.left[0]).toBe(after.piles[0].length)
  }
})

it('R45 已收笔迹同局恢复、重写不重复，换桌、主动清空或过期不保留', () => {
  const brush = { id: 1, color: '#ffffff', size: 10, points: [5, 1, 8, 3] }
  const a = galleryStore('a')
  expect(a.keep(1, [brush])).toBe(true)
  expect(a.keep(1, [{ ...brush, id: 2 }])).toBe(true)
  expect(galleryStore('a').entries()).toEqual([{ turn: 1, strokes: [{ ...brush, id: 2 }] }])
  expect(galleryStore('b').entries()).toEqual([])
  const b = galleryStore('b')
  b.keep(1, [brush])
  b.clear()
  expect(galleryStore('b').entries()).toEqual([])
  b.keep(1, [brush])
  vi.advanceTimersByTime(86_400_001)
  expect(galleryStore('b').entries()).toEqual([])
})

it('R45 第一幅揭晓后离桌，第二幅回桌，终局可再次保存第一幅，回到等待室清理', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({} as CanvasRenderingContext2D, { get: () => () => {} }))
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/webp;base64,AA==')
  const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const first = draw.reduce(start(draw, 2, { rounds: 1 }).state, 0, { type: 'choose', index: 0 }, ctx).state
  const a = await sit(DrawView, draw.view!(first, 0))
  const canvas = document.querySelector<HTMLCanvasElement>('.draw canvas')!
  canvas.setPointerCapture = vi.fn()
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 320, 240)
  canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 20, clientY: 10 }))
  canvas.dispatchEvent(new MouseEvent('pointerup', { button: 0, clientX: 20, clientY: 10 }))
  const reveal = draw.reduce(first, 0, { type: 'giveup' }, ctx).state
  await a.turn(draw.view!(reveal, 0))
  drop()
  expect(localStorage.getItem('afu_draw_gallery_v1')).toContain('points')
  const second = draw.reduce(reveal, 0, { type: 'time' }, { ...ctx, now: reveal.endsAt }).state
  const b = await sit(DrawView, draw.view!(second, 0))
  const begin = draw.reduce(second, 1, { type: 'choose', index: 0 }, ctx).state
  await b.turn(draw.view!(begin, 0))
  const done = draw.reduce(begin, 1, { type: 'giveup' }, ctx).state
  await b.turn(draw.view!(done, 0))
  const over = draw.reduce(done, 0, { type: 'time' }, { ...ctx, now: done.endsAt }).state
  await b.turn(draw.view!(over, 0))
  expect(document.querySelector('.gallery b')?.textContent).toBe(first.word!.text)
  document.querySelector<HTMLButtonElement>('.gallery button')!.click()
  expect(save).toHaveBeenCalledOnce()
  b.conn.room.info.status = 'waiting'
  drop()
  expect(localStorage.getItem('afu_draw_gallery_v1')).toBeNull()
})

it('R47 等待超过四秒保留原问题，第二次等待遇到揭晓取消发送', async () => {
  const s = start(soup, 3).state
  s.phase = 'ask'
  s.puzzle = { id: 'elevator', title: '汤', surface: '题', level: '一般' }
  const { session, turn } = await sit(SoupView, s, 3)
  session.busy = true
  const input = document.querySelector<HTMLInputElement>('input.input')!
  input.value = '有人在场吗'
  input.dispatchEvent(new Event('input'))
  const submit = () => document.querySelector('form.dock')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await nextTick()
  submit()
  await vi.advanceTimersByTimeAsync(4500)
  expect(session.dispatch).not.toHaveBeenCalled()
  expect(input.value).toBe('有人在场吗')
  submit()
  await turn({ ...s, phase: 'over', answer: '已揭晓' })
  session.busy = false
  await vi.advanceTimersByTimeAsync(200)
  expect(session.dispatch).not.toHaveBeenCalled()
})

it('R49 连转显示前次结果，移除选项清掉当前结果且保留历史', async () => {
  let s = start(wheel, 2, { drop: true, per: 4 }).state
  for (const text of ['春', '夏', '秋', '冬']) s = wheel.reduce(s, 0, { type: 'add', text }, ctx).state
  const { turn } = await sit(WheelView, s)
  const spin = async () => {
    const { state, events } = wheel.reduce(s, 0, { type: 'spin' }, ctx)
    s = state
    await turn(state, events)
  }
  const verdict = () => document.querySelector('.verdict')!.textContent
  await spin()
  await spin()
  expect(verdict()).toContain('春')
  expect(document.querySelector('.history')!.textContent).toContain('春')
  await vi.advanceTimersByTimeAsync(6400)
  expect(verdict()).toContain('夏')
  const removed = wheel.reduce(s, 0, { type: 'remove', id: s.spin!.id }, ctx)
  await turn(removed.state, removed.events)
  expect(verdict()).not.toContain('夏')
  expect(document.querySelector('.history')!.textContent).toContain('夏')
})

it('R50 输入法上屏前不记分，错字不留原文，重连后退格修正接上已确认游标', async () => {
  vi.setSystemTime(5000)
  const initial = { ...start(typing, 2).state, verified: true }
  const text = buildText('poem', initial.seed)
  const a = await sit(TypingView, initial)
  const field = document.querySelector('textarea')!
  field.value = 'abc'
  field.dispatchEvent(new InputEvent('input', { isComposing: true }))
  await vi.advanceTimersByTimeAsync(2100)
  expect(a.session.dispatch).not.toHaveBeenCalled()
  field.value = text.slice(0, 2) + '错'
  field.dispatchEvent(new CompositionEvent('compositionend'))
  await vi.advanceTimersByTimeAsync(400)
  const first = a.session.dispatch.mock.calls[0]![0]
  expect(first.edits).toEqual([[2600, 0, text.slice(0, 2) + '□']])
  const after = typing.reduce(initial, 0, first, { ...ctx, now: Date.now() }).state
  drop()
  const b = await sit(TypingView, typing.view!(after, 0))
  const restored = document.querySelector('textarea')!
  expect(restored.value).toBe(text.slice(0, 2) + '□')
  restored.value = text.slice(0, 2)
  restored.dispatchEvent(new Event('input'))
  restored.value = text.slice(0, 4)
  restored.dispatchEvent(new Event('input'))
  await vi.advanceTimersByTimeAsync(2100)
  const update = b.session.dispatch.mock.calls[0]![0]
  expect(update).toMatchObject({ type: 'batch', offset: 1, keys: 5, correct: 4, wrong: 1 })
  expect(typing.validate(after, 0, update, { ...ctx, now: Date.now() })).toBeNull()
})

it('R51 拖动仅在静止200毫秒或手动收尾写一次', () => {
  const spy = vi.spyOn(Storage.prototype, 'setItem')
  const count = () => spy.mock.calls.filter(([key]) => key === 'afu_ambience').length
  for (let i = 0; i < 50; i++) setTrack('rain', 0)
  vi.advanceTimersByTime(199)
  expect(count()).toBe(0)
  vi.advanceTimersByTime(1)
  expect(count()).toBe(1)
  setTrack('rain', 0)
  flushMix()
  expect(count()).toBe(2)
  vi.advanceTimersByTime(250)
  expect(count()).toBe(2)
})

it('R53 画第一格后100毫秒卸载，同步落盘完整草稿', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(new Proxy({} as CanvasRenderingContext2D, { get: () => () => {} }))
  app = createApp(PixelPage)
  app.use(createPinia())
  app.mount(document.body.appendChild(document.createElement('div')))
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.paper')!
  canvas.setPointerCapture = vi.fn()
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 160, 160)
  canvas.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 4, clientY: 4 }))
  await vi.advanceTimersByTimeAsync(100)
  expect(localStorage.getItem('afu_pixel')).toBeNull()
  drop()
  const draft = JSON.parse(localStorage.getItem('afu_pixel')!)
  expect([draft.size, draft.palette, draft.cells[0], draft.cells.length]).toEqual([16, 'famicom', 5, 256])
})
