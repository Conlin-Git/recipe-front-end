// @vitest-environment jsdom
import { expect, it, vi, onTestFinished } from 'vitest'
import { createApp, nextTick } from 'vue'
import View from '../../src/games/doudizhu/View.vue'
import { engine } from '../../src/games/doudizhu/engine'
import type { DdzState } from '../../src/games/doudizhu/rules'
import { seats } from './helpers'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} disconnect() {} },
  })
})
vi.mock('../../src/design-system/sound', async load => ({ ...await load<object>(), play() {}, vibrate() {} }))
vi.mock('../../src/design-system/voicePack', () => ({ preloadCalls() {}, stopCalls() {}, playCalls() {} }))

const players = seats(3)
const ctx = { rand: 7, now: 1000 }
const bid = engine.init(players, 741, { ...engine.defaultOptions, limit: 20 }, 0)
const game = engine.reduce(bid, bid.turn, { type: 'bid', value: 3 }, ctx).state

async function mount(width: number, height: number, state: DdzState, mode = 'online', clock = () => 1000) {
  const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  const h = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
  const dispatch = vi.fn()
  const session = { mode, mySeat: state.turn, players, active: engine.active(state), state: engine.view!(state, state.turn),
    result: null, busy: false, isMyTurn: true, dispatch, onEvents: () => () => {} }
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp(View, { session, conn: { room: {}, now: clock } } as never)
  app.mount(root)
  onTestFinished(() => { if (root.firstChild) app.unmount(); root.remove(); w.mockRestore(); h.mockRestore() })
  await nextTick()
  return { root, dispatch, app }
}
const key = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))

for (const [w, h] of [[480, 240], [512, 205], [640, 200], [640, 214], [640, 215], [667, 290], [320, 450], [1300, 720]] as const) {
  it(w + ' × ' + h + ' 实战保留 20 张牌、提示、出牌和可收起的记牌签', async () => {
    const { root, dispatch } = await mount(w, h, game)
    expect(root.querySelector('.compact')).toBeNull()
    expect(root.querySelectorAll('.hand .precise .held')).toHaveLength(20)
    if (h < 245) {
      const rows = new Set([...root.querySelectorAll<HTMLElement>('.held')].map(el => el.style.top))
      expect(rows.size).toBe(1)
    }
    expect(root.querySelector('.ticket')).toBeNull()
    root.querySelector<HTMLButtonElement>('.mid')!.click()
    await nextTick()
    expect(root.querySelectorAll('.bottom .slot')).toHaveLength(3)
    expect(root.querySelectorAll('.counter [role="cell"]')).toHaveLength(15)
    expect(root.querySelector('.factors')!.textContent).toContain('3 倍')
    expect(root.querySelector('.layout.reading')).toBeTruthy()
    root.querySelector<HTMLButtonElement>('[data-act="hint"]')!.click()
    await nextTick()
    expect(root.querySelector('.ticket')).toBeNull()
    expect(root.querySelectorAll('.held.on').length).toBeGreaterThan(0)
    root.querySelector<HTMLButtonElement>('[data-act="play"]')!.click()
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(engine.validate(game, game.turn, dispatch.mock.calls[0]![0], ctx)).toBeNull()
  })
}

it('短屏叫牌时不展示底牌，仍能叫三分', async () => {
  const { root, dispatch } = await mount(490, 208, { ...bid, round: 2 })
  root.querySelector<HTMLButtonElement>('.mid')!.click()
  await nextTick()
  expect(root.querySelectorAll('.slot .back')).toHaveLength(3)
  root.querySelector<HTMLButtonElement>('.ticket .fold')!.click()
  root.querySelector<HTMLButtonElement>('[data-act="bid-3"]')!.click()
  expect(dispatch).toHaveBeenCalledWith({ type: 'bid', value: 3 })
})

it('短屏复盘保留只读小牌条', async () => {
  const { root } = await mount(490, 208, game, 'replay')
  expect(root.querySelector('.compact')).toBeTruthy()
  expect(root.querySelector('.acts')).toBeNull()
})

it('快捷键避开语音空格和聊天输入', async () => {
  const { root, dispatch } = await mount(1200, 720, game)
  const field = root.appendChild(document.createElement('input'))
  field.focus()
  key('h')
  await nextTick()
  expect(root.querySelector('.held.on')).toBeNull()
  field.blur()
  key('h')
  await nextTick()
  expect(root.querySelector('.held.on')).toBeTruthy()
  key(' ')
  expect(dispatch).not.toHaveBeenCalled()
  key('Enter')
  expect(dispatch).toHaveBeenCalledTimes(1)
})

it('短屏保留高倍结算和下一局', async () => {
  const hands = game.hands.map((h, seat) => seat === game.turn ? h.slice(0, 1) : h)
  const state = engine.reduce({ ...game, hands, counts: hands.map(h => h.length), bombs: [1, 0, 0] },
    game.turn, { type: 'play', cards: hands[game.turn]! }, ctx).state
  const { root, dispatch } = await mount(512, 208, state)
  expect(root.querySelector('.recap .stamped')?.textContent).toContain('12 倍')
  root.querySelector<HTMLButtonElement>('.recap footer button')!.click()
  expect(dispatch).toHaveBeenCalledWith({ type: 'ready' })
})

it('限时牌局切后台释放计时器，回来重新对齐时钟，卸载不残留', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  try {
    const now = { value: game.turnUntil - 8200 }
    const { root, app } = await mount(667, 308, game, 'online', () => now.value)
    expect(root.querySelector('.acts .clock')?.textContent).toBe('9')
    root.querySelector<HTMLButtonElement>('.mid')!.click()
    await nextTick()
    expect(root.querySelector('.ticket')).toBeTruthy()
    hidden.mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(vi.getTimerCount()).toBe(0)
    now.value = game.turnUntil - 3500
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    expect(root.querySelector('.acts .clock.late')?.textContent).toBe('4')
    expect(root.querySelector('.ticket')).toBeNull()
    app.unmount()
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    hidden.mockRestore()
    vi.useRealTimers()
  }
})
