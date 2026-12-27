// @vitest-environment jsdom
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createApp, nextTick, type Component } from 'vue'
import { seats, start, playToEnd } from './helpers'
import { engine as gd, RELAY, returnable, type State as Guandan } from '../../src/games/guandan/engine'
import { engine as ddz } from '../../src/games/doudizhu/engine'
import { bombBudget, timesOf, type DdzAction } from '../../src/games/doudizhu/rules'
import { engine as mj } from '../../src/games/mahjong/engine'
import { remaining, winning } from '../../src/games/mahjong/rules'
import { settle } from '../../src/games/mahjong/settlement'
import GuandanView from '../../src/games/guandan/View.vue'
import DdzView from '../../src/games/doudizhu/View.vue'
import MahjongView from '../../src/games/mahjong/View.vue'

vi.mock('../../src/design-system/sound', async load => ({ ...await load<object>(), play() {}, vibrate() {} }))
vi.mock('../../src/design-system/voicePack', () => ({ preloadCalls() {}, stopCalls() {}, playCalls() {} }))
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  onTestFinished(() => vi.unstubAllGlobals())
})
const ctx = { now: 100, rand: 42 }
const gdRules = { extVersion: 1, xRelayLead: true, match: true, xReturnLimit: 8 }
const ddzRules = { extVersion: 1, xBombCap: 1, limit: 20, xTimeBank: 5 }
const mjRules = { extVersion: 1, mode: 'flow', sea: false, xWallLight: 8, xCrossSuit: true, exchange: false, ding: false, heaven: false }
const click = async (el: HTMLElement, selector: string) => {
  el.querySelector<HTMLButtonElement>(selector)!.click()
  await nextTick()
}
async function mount(view: Component, state: unknown, n: number) {
  const dispatch = vi.fn()
  const session = { players: seats(n), mode: 'online', state, mySeat: 0, active: [0], isMyTurn: true,
    busy: false, result: null, dispatch, onEvents: () => () => {} }
  const app = createApp(view, { session, conn: { room: {}, now: () => ctx.now } })
  const root = document.body.appendChild(document.createElement('div'))
  app.mount(root)
  onTestFinished(() => { app.unmount(); root.remove() })
  await nextTick()
  return { root, dispatch }
}

it('无 extVersion 或前置条件不符时维持经典规则', () => {
  expect(start(gd, 4, { ...gdRules, extVersion: 2 }).state).toEqual(start(gd, 4, { match: true }).state)
  expect(start(gd, 4, { ...gdRules, match: false }).state.returnLimit).toBeUndefined()
  expect(start(ddz, 3, { ...ddzRules, extVersion: undefined }).state).toEqual(start(ddz, 3, { limit: 20 }).state)
  expect(start(ddz, 3, { ...ddzRules, limit: 0 }).state.bank).toBeUndefined()
  expect(start(mj, 4, { ...mjRules, sea: true, mode: 'battle' }).state.options).not.toHaveProperty('extVersion')
  expect(start(mj, 4, { ...mjRules, extVersion: undefined }).state.options).not.toHaveProperty('xWallLight')
})

describe('掼蛋', () => {
  function table() {
    const s = start(gd, 4, gdRules).state
    s.hands = [[10, 1], [8, 2], [7, 3], [9, 4]]
    return s
  }
  function play(s: Guandan, id?: number, at = 0) {
    const a = id == null ? { type: 'pass', at } : { type: 'play', cards: [id], at }
    expect(gd.validate(s, s.turn, a, ctx)).toBeNull()
    return gd.reduce(s, s.turn, a, ctx).state
  }
  it('赢墩才扣全队机会，出完按接风处理，压过后原声明失效', () => {
    const lead = play(table(), 1, RELAY)
    const won = play(play(play(lead)))
    expect(won.turn).toBe(2)
    expect(won.relay?.left).toEqual([false, true])
    expect(gd.validate(won, 2, { type: 'play', cards: [3], at: RELAY }, ctx)).toBeTruthy()
    const caught = play(lead, 2)
    expect(caught.relay).toEqual({ left: [true, true], declared: false })
    const back = play(play(play(caught)), 10)
    expect(back.relay?.declared).toBe(false)
    const final = table()
    final.hands[0] = [1]
    // 走完最后一张时禁止声明让先，普通出牌赢墩仍由队友接风且不扣机会。
    expect(gd.validate(final, 0, { type: 'play', cards: [1], at: RELAY }, ctx)).toBeTruthy()
    const out = play(final, 1)
    expect(out.relay).toEqual({ left: [true, true], declared: false })
    expect(out.news).not.toContain('让先')
    const wind = play(play(play(out)))
    expect(wind.turn).toBe(2)
    expect(wind.relay?.left[0]).toBe(true)
    expect(wind.news).toContain('接风')
  })
  it('限贡按牌面值和本人余牌找候选，跳过级牌，无候选只能还最小牌', () => {
    const s = table()
    s.returns = [[0, 1], [2, 3]]
    s.level = 5
    s.hands[0] = [5, 8, 7, 6]
    s.hands[2] = [11, 10]
    expect(returnable(s, 0)).toEqual([6])
    expect(returnable(s, 2)).toEqual([10])
    expect(gd.validate(s, 0, { type: 'return', at: RELAY, cards: [6] }, ctx)).toBeTruthy()
    s.returnLimit = 9
    expect(returnable(s, 0)).toEqual([7, 6])
  })
  it('声明先预览再跟出牌一起提交', async () => {
    const { root, dispatch } = await mount(GuandanView, gd.view!(table(), 0), 4)
    await click(root, '.hint')
    await click(root, '.turn-line [data-tip]')
    expect(dispatch).not.toHaveBeenCalled()
    await click(root, '.confirm')
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'play', at: RELAY }))
  })
})

describe('斗地主', () => {
  function table() {
    const s = start(ddz, 3, ddzRules).state
    s.phase = 'play'
    s.landlord = s.turn = 0
    s.bid = 2
    s.hands = [['S3', 'H3', 'C3', 'D3', 'S4', 'H4', 'C4', 'D4', 'X1', 'X2'], ['D6'], ['D7']]
    s.counts = [10, 1, 1]
    return s
  }
  it('三炸含王炸，只有首炸翻倍，春天另算，积分守恒', async () => {
    let s = table()
    const act = (a: DdzAction) => {
      expect(ddz.validate(s, s.turn, a, ctx)).toBeNull()
      s = ddz.reduce(s, s.turn, a, ctx).state
    }
    for (let i = 0; i < 2; i++) {
      act({ type: 'play', cards: s.hands[0]!.slice(0, 4) })
      expect(timesOf(s)).toBe(4)
      expect(bombBudget(s)).toBe(0)
      act({ type: 'pass' })
      act({ type: 'pass' })
    }
    act({ type: 'play', cards: ['X1', 'X2'] })
    expect(s.records[0]).toMatchObject({ times: 8, bombs: [3, 0, 0], countedBombs: 1, gains: [16, -8, -8] })
    const { root } = await mount(DdzView, s, 3)
    expect(root.querySelector('.recap')?.textContent).toContain('3 炸计 1 次 ×2')
  })
  it('留时牌不改变手牌、选牌或轮次，过期及重复请求无效，按新截止点代走', async () => {
    const s = table(), a = { type: 'extend', until: s.turnUntil } as const
    const { root, dispatch } = await mount(DdzView, ddz.view!(s, 0), 3)
    await click(root, '[data-act="extend"]')
    expect(dispatch).toHaveBeenCalledWith(a)
    expect(ddz.validate(s, 1, a, ctx)).toBeTruthy()
    expect(ddz.validate(s, 0, a, { ...ctx, now: a.until })).toBeTruthy()
    expect(ddz.validate(s, 0, a, ctx)).toBeNull()
    const next = ddz.reduce(s, 0, a, ctx).state
    expect(next).toMatchObject({ turn: 0, bank: [false, true, true], hands: s.hands, moves: [] })
    expect(ddz.validate(next, 0, { ...a, until: next.turnUntil }, ctx)).toBeTruthy()
    expect(ddz.validate(next, 0, { type: 'timeout' }, { ...ctx, now: a.until })).toBeTruthy()
    expect(ddz.deadline!(JSON.parse(JSON.stringify(next)))?.at).toBe(a.until + 5000)
  })
})

describe('麻将', () => {
  const wait = [0, 1, 2, 3, 4, 5, 9, 10, 11, 13, 14, 15, 7]
  const won = { tile: 11, from: 3, fan: 1, points: 2, tags: ['平胡'] }
  it('广东预留四匹马，余十一张时尾灯已亮，杠补可得，预览不消耗', async () => {
    const s = start(mj, 4, { ...mjRules, region: 'guangdong', horses: 4, reserve: true }).state
    s.players[0]!.hand = [...wait, 7]
    s.drawn = 7
    s.kong = { bill: -1, from: null }
    s.wall.length = 12
    expect(winning(s, 0, true)?.tags).not.toContain('尾灯')
    s.wall.pop()
    expect(remaining(s)).toBe(7)
    const r = winning(s, 0, true)
    expect(r?.tags).toContain('尾灯')
    expect(s.players[0]!.usedWallLight).toBeUndefined()
    const { root } = await mount(MahjongView, mj.view!(s, 0), 4)
    expect(root.querySelector('.compass')?.textContent).toContain('尾灯 7')
    settle(s, [0], true)
    expect(s.players[0]!.usedWallLight).toBe(true)
  })
  it('血流封顶仍记两项，双响逐人比较换门，过手胡比较含加番且只收一张', () => {
    const s = start(mj, 4, { ...mjRules, pass: 'higher' }).state
    s.wall.length = 4
    const p = s.players[0]!
    p.hand = [...wait, 7]
    p.win = won
    s.drawn = 7
    s.options.cap = 1
    expect(winning(s, 0, true)).toMatchObject({ fan: 1, tags: expect.arrayContaining(['尾灯', '换门连胡']) })
    settle(s, [0], true)
    expect(p.usedWallLight && p.usedCrossSuit).toBe(true)
    expect(mj.view!(s, 1).players[0]).not.toHaveProperty('usedCrossSuit')
    s.options.cap = 4
    s.last = { seat: 3, tile: 7, rob: false }
    s.players[3]!.river = [7]
    s.players[1]!.hand = wait.slice()
    s.players[1]!.win = won
    s.players[1]!.passed = winning(s, 0)!.points
    expect(winning(s, 1)?.tags).toContain('换门连胡')
    settle(s, [0, 1], false)
    expect(p.win.tags).not.toContain('换门连胡')
    expect(s.players[1]!.win?.tags).not.toContain('尾灯')
    expect(s.wonTiles).toEqual([7, 7])
    expect(s.players.reduce((n, pl) => n + pl.score, 0)).toBe(0)
  })
})

it('三桌双扩展均能以脱敏视图完成整局，动作可重放', () => {
  playToEnd(gd, 4, { seeds: 1, options: gdRules, maxSteps: 5000 })
  playToEnd(ddz, 3, { seeds: 1, options: ddzRules })
  playToEnd(mj, 4, { seeds: 1, options: mjRules })
}, 20000)
