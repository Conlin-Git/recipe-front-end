// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, type App } from 'vue'
import { seats } from './helpers'
import { engine, type State } from '../../src/games/guandan/engine'
import { identify, sorted } from '../../src/games/guandan/cards'
import { arranged, suggestions } from '../../src/games/guandan/hand'
import View from '../../src/games/guandan/View.vue'
import { play, vibrate } from '../../src/design-system/sound'

vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: vi.fn() }))

const hand = [6, 7, 8, 9, 10, 11, 13, 67, 55, 60]
const ctx = { rand: 3, now: 3 }
let app: App | undefined
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
function table(change: (s: State) => void = () => {}, seat: number | null = 0) {
  const players = seats(4).map(p => ({ ...p, id: String(p.seat), kind: 'human' as const, avatar: null, difficulty: 'normal' as const, connected: true, autopilot: false }))
  const s = engine.init(players, 4881, engine.defaultOptions, 0)
  s.hands[0] = sorted(hand, 0)
  change(s)
  const dispatch = vi.fn()
  const session = reactive({
    players, mode: 'online' as const, state: engine.view!(s, seat), mySeat: seat, isMyTurn: seat === s.turn, active: [s.turn],
    busy: false, result: null, dispatch, onEvents: () => () => {},
  })
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp(View, { session, conn: null })
  app.mount(host)
  const selected = () => [...host.querySelectorAll<HTMLElement>('.held.on')].map(n => Number(n.dataset.card)).sort((a, b) => a - b)
  const click = async (selector: string) => {
    host.querySelector<HTMLButtonElement>(selector)!.click()
    await nextTick()
  }
  return { host, s, session, dispatch, selected, click }
}
function key(key: string, el = document.body, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  el.dispatchEvent(event)
  return event.defaultPrevented
}

describe('掼蛋手牌助手', () => {
  it('按花色理牌保留双副牌号与全部配牌，不改引擎里的顺序', () => {
    const original = [...hand]
    const bySuit = arranged(hand, 0, true)
    expect(bySuit.slice(0, 2)).toEqual([13, 67])
    expect(bySuit.filter(c => c === 6 || c === 60)).toEqual([6, 60])
    expect(hand).toEqual(original)
    expect(arranged(bySuit, 0, false)).toEqual(sorted(hand, 0))
  })
  it('可借红心级牌补同花顺，每组物理牌号去重，提示按当前台面过滤', () => {
    const cards = [1, 2, 3, 4, 13]
    expect(suggestions(cards, 0, null).flushes).toHaveLength(1)
    expect(suggestions(cards, 0, identify([27, 28, 29, 30, 31], 0, null)).flushes).toEqual([])
    const wall = identify([0, 26, 39, 54, 80, 93], 0, null)
    expect(suggestions(hand, 0, wall).flushes).toEqual([])
  })
  it('十副真实发牌的推荐和同花顺都通过原有裁判校验', () => {
    for (let seed = 0; seed < 10; seed++) {
      const s = engine.init(seats(4), seed, { level: seed }, 0)
      for (const last of [null, identify([2, 15], seed, null)]) {
        s.last = last
        const { hints, flushes } = suggestions(s.hands[0]!, s.level, last)
        for (const cards of hints) expect(engine.validate(s, 0, { type: 'play', at: 0, cards }, ctx)).toBeNull()
        for (const cards of flushes) expect(identify(cards, s.level, last)?.kind).toBe('同花顺')
      }
    }
  })
  it('理牌、轮选同花顺只改变预览，选牌按唯一牌号保留，点出牌才提交', async () => {
    const { host, s, selected, click, dispatch } = table()
    expect(host.querySelectorAll('[data-table-keep]')).toHaveLength(2)
    expect(host.querySelectorAll('.wild-mark')).toHaveLength(2)
    expect(host.querySelector('.card-fan.precise')).toBeTruthy()
    await click('.flush')
    const first = selected()
    expect(first).toHaveLength(5)
    expect(host.querySelector('.status')!.textContent).toContain('同花顺 1/')
    await click('.sort')
    expect(selected()).toEqual(first)
    await click('.flush')
    const second = selected()
    expect(second).not.toEqual(first)
    expect(dispatch).not.toHaveBeenCalled()
    await click('.confirm')
    expect(dispatch).toHaveBeenCalledOnce()
    const action = dispatch.mock.calls[0]![0]
    expect(engine.validate(s, 0, action, ctx)).toBeNull()
    expect(action.cards.slice().sort((a: number, b: number) => a - b)).toEqual(second)
  })
  it('还贡只能单选符合房规的牌，轮选后仍要求确认', async () => {
    const { host, dispatch, click } = table(s => { s.returns = [[0, 2]] })
    expect(host.querySelector('.flush')).toBeNull()
    await click('[data-card="13"]')
    expect(host.querySelector('.confirm:disabled')).toBeTruthy()
    await click('.hint')
    expect(dispatch).not.toHaveBeenCalled()
    await click('.confirm')
    expect(dispatch.mock.calls[0]![0]).toMatchObject({ type: 'return', cards: [expect.any(Number)] })
  })
  it('540 × 258 的短横屏还贡满手仍然单排，28 张都在可用宽度内', async () => {
    vi.stubGlobal('ResizeObserver', class {
      cb: () => void
      constructor(cb: () => void) { this.cb = cb }
      observe(el: HTMLElement) {
        Object.defineProperties(el, {
          clientWidth: { value: el.classList.contains('guandan') ? 540 : 524 },
          clientHeight: { value: 258 },
        })
        this.cb()
      }
      disconnect() {}
    })
    const { host } = table(s => {
      s.returns = [[0, 2]]
      s.hands[0] = Array.from({ length: 28 }, (_, i) => i)
    })
    await nextTick()
    const held = [...host.querySelectorAll<HTMLElement>('.held')]
    expect(held).toHaveLength(28)
    expect(new Set(held.map(e => e.style.top)).size).toBe(1)
    expect(parseFloat(host.querySelector<HTMLElement>('.spread')!.style.width)).toBeLessThanOrEqual(524)
  })
  it('观战不显示手牌、提示、理牌和牌号，不处理快捷键', () => {
    const { host, dispatch } = table(undefined, null)
    expect(host.querySelector('.round-actions,.held,[data-card]')).toBeNull()
    expect(host.textContent).toContain('手牌保密')
    expect(key('h')).toBe(false)
    expect(dispatch).not.toHaveBeenCalled()
  })
  it('确认快捷键避开输入法、按钮、聊天框、弹窗和按住说话，轮次推进后清空选择', async () => {
    const { selected, dispatch, session, host } = table()
    expect(key('f')).toBe(true)
    await nextTick()
    expect(selected()).toHaveLength(5)
    const input = document.body.appendChild(document.createElement('input'))
    expect(key('Enter', input)).toBe(false)
    expect(key('Enter', host.querySelector('button')!)).toBe(false)
    expect(key('Enter', document.body, { isComposing: true })).toBe(false)
    expect(key('Enter', document.body, { repeat: true })).toBe(false)
    expect(key(' ')).toBe(false)
    const dialog = document.body.appendChild(document.createElement('aside'))
    dialog.setAttribute('role', 'dialog')
    expect(key('Enter')).toBe(false)
    dialog.remove()
    expect(dispatch).not.toHaveBeenCalled()
    expect(key('Enter')).toBe(true)
    expect(dispatch).toHaveBeenCalledOnce()
    session.state.step++
    await nextTick()
    expect(selected()).toEqual([])
  })
  it('大牌印章仅在公开出牌时触发，过牌与重连追帧不会重复震动', async () => {
    const { session, host } = table()
    session.state.last = identify([6, 7, 8, 9, 10], 0, null)
    session.state.step++
    await nextTick()
    expect(host.querySelector('.seal')!.textContent).toBe('同花顺')
    expect(play).toHaveBeenCalledWith('stamp')
    expect(vibrate).toHaveBeenCalledOnce()
    session.state.passes++
    session.state.step++
    await nextTick()
    session.state.passes = 0
    session.state.step += 3
    await nextTick()
    expect(vibrate).toHaveBeenCalledOnce()
  })
})
