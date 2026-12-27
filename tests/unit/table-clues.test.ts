// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, type App, type Component } from 'vue'
import { seats } from './helpers'
import Relay from '../../src/games/relay/View.vue'
import Lanterns from '../../src/games/lanterns/View.vue'
import Werewolf from '../../src/games/werewolf/View.vue'
import { engine as relay } from '../../src/games/relay/engine'
import { engine as lanterns } from '../../src/games/lanterns/engine'
import { engine as werewolf } from '../../src/games/werewolf/engine'

vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: vi.fn() }))

let app: App
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function table<S>(view: Component, state: S, n: number, seat: number | null = 0, mode = 'online') {
  const dispatch = vi.fn()
  const session = reactive({
    players: seats(n), state, mode, mySeat: seat, isMyTurn: seat !== null, active: [0], busy: false, result: null,
    dispatch, onEvents: () => () => {},
  })
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp(view, { session, conn: null })
  app.mount(host)
  const click = async (selector: string) => {
    host.querySelector<HTMLButtonElement>(selector)!.click()
    await nextTick()
  }
  return { session, dispatch, host, click }
}

describe('炸弹克星 · 牌架', () => {
  it('只允许标记自己的蓝线，点过确认才发给裁判', async () => {
    const s = relay.init(seats(2), 2, relay.defaultOptions, 0)
    const { host, click, dispatch } = table(Relay, relay.view!(s, 0), 2)
    expect(host.querySelectorAll('.wire.hidden')).toHaveLength(12)
    expect(host.querySelectorAll('.wire:enabled')).toHaveLength(12)
    await click('.wire:enabled')
    expect(host.querySelectorAll('.wire.picked')).toHaveLength(1)
    expect(dispatch).not.toHaveBeenCalled()
    await click('.commit')
    expect(dispatch).toHaveBeenCalledWith({ type: 'mark', at: 0 })
  })
  it('标记后仍要先选自己的线才能选队友的目标', async () => {
    const s = relay.init(seats(3), 2, relay.defaultOptions, 0)
    s.marking = false
    s.wires[6]!.known = true
    const { host, click, dispatch } = table(Relay, relay.view!(s, 0), 3)
    expect(host.querySelector('.public:enabled')).toBeNull()
    await click('.wire:enabled')
    await click('.public')
    expect(dispatch).not.toHaveBeenCalled()
    await click('.commit')
    expect(dispatch).toHaveBeenCalledWith({ type: 'cut', at: 600 })
  })
})

describe('灯会密语 · 目标灯楼', () => {
  it('已标记的心愿灯显示目标楼和三分收益，点击后按原动作送出', async () => {
    const s = lanterns.init(seats(2), 9, {}, 0)
    s.hands[0] = [0, 2, 1]
    s.notes[0] = [0, -1, -1]
    const { host, click, dispatch } = table(Lanterns, lanterns.view!(s, 0), 2)
    await click('.own .paper')
    expect(host.querySelector('.target')!.textContent).toContain('送月楼')
    expect(host.querySelector('.round-help')!.textContent).toContain('得3分')
    expect(dispatch).not.toHaveBeenCalled()
    await click('.target')
    expect(dispatch).toHaveBeenCalledWith({ type: 'light', at: 0 })
  })
  it('已送出的图案参与排除，推断只剩一种时高亮，未知不猜', async () => {
    const s = lanterns.init(seats(2), 2, {}, 0)
    s.hands[0] = [1, -2, 2]
    s.notes[0] = [-1, 0, -1]
    const { host, session, click } = table(Lanterns, lanterns.view!(s, 0), 2)
    await click('.own .paper')
    expect(host.querySelector('.target')).toBeNull()
    session.state.notes[0]![2] = 2
    await nextTick()
    expect(host.querySelector('.target')!.textContent).toContain('送梅楼')
    expect(host.querySelector('.round-help')!.textContent).toContain('推断')
  })
})

function village() {
  const s = werewolf.init(seats(6), 7, {}, 0)
  s.roles = ['预言家', '狼人', '守卫', '狼人', '村民', '村民']
  s.seen[0]![1] = 1
  s.day = 2
  s.history = ['第 1 夜 昨夜平安', '1 号怀疑 3 号', '投票 1→3  3→1', '第 1 天 平票，无人出局']
  return s
}
describe('狼人杀 · 私密身份与村庄记事', () => {
  it.each(['blur', 'visibilitychange', 'pagehide', 'phase', 'turn', 'timer', 'submit'])('%s 后自动收起身份与查验', async reason => {
    vi.useFakeTimers()
    const { session, host, click } = table(Werewolf, werewolf.view!(village(), 0), 6)
    expect(host.textContent).not.toContain('查验')
    await click('.identity')
    expect(host.textContent).toContain('查验为狼')
    expect(host.textContent).not.toContain('守卫')
    if (reason === 'blur' || reason === 'pagehide') window.dispatchEvent(new Event(reason))
    if (reason === 'visibilitychange') document.dispatchEvent(new Event(reason))
    if (reason === 'phase') session.state.phase = 'talk'
    if (reason === 'turn') session.isMyTurn = false
    if (reason === 'timer') vi.advanceTimersByTime(8000)
    if (reason === 'submit') {
      await click('.person:enabled')
      await click('.commit')
    }
    await nextTick()
    expect(host.querySelector('.identity')!.textContent).toBe('查看身份')
    expect(host.textContent).not.toContain('查验')
    expect(vi.getTimerCount()).toBe(0)
  })
  it('回顾只显示已公开记录，打开时先收起身份', async () => {
    const { host, click } = table(Werewolf, werewolf.view!(village(), 0), 6)
    await click('.identity')
    await click('.journal')
    expect(host.querySelector('.identity')!.textContent).toBe('查看身份')
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('投票 1→3')
    expect(dialog.textContent).not.toMatch(/查验|预言家|守卫|狼人/)
  })
})

for (const [mode, seat] of [['online', null], ['replay', 0]] as const) {
  describe(mode === 'online' ? '观战' : '复盘', () => {
    it('隐藏未公开的队友牌，禁止提交操作', () => {
      const s = relay.init(seats(2), 3, relay.defaultOptions, 0)
      s.wires[6]!.known = true
      const { host } = table(Relay, relay.view!(s, seat), 2, seat, mode)
      expect(host.querySelector('.wire:enabled')).toBeNull()
      expect(host.querySelectorAll('.wire.hidden')).toHaveLength(seat === null ? 23 : 11)
    })
    it('不能从未标记手牌猜出灯楼', () => {
      const { host } = table(Lanterns, lanterns.init(seats(2), 2, {}, 0), 2, seat, mode)
      expect([...host.querySelectorAll('.paper')].every(p => p.textContent === '？')).toBe(true)
      expect(host.querySelector('.target')).toBeNull()
    })
    it('不展示身份和私人查验', async () => {
      const { host, click } = table(Werewolf, village(), 6, seat, mode)
      await click('.identity')
      expect(host.querySelector('.identity:disabled')).toBeTruthy()
      expect(host.textContent).not.toMatch(/预言家|查验为狼|选择袭击/)
    })
  })
}
