import { describe, expect, it } from 'vitest'
import { engine } from '../../src/games/azul/engine'
import { bonuses, CENTER, COLORS, colOf, floorPenalty, MARKER, placeScore, spill, type AzulAction, type AzulState } from '../../src/games/azul/rules'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 12345, now: 0 }
const wallOf = (...cells: Array<[number, number]>) => { const w = Array(25).fill(0) as number[]; for (const [r, c] of cells) w[r * 5 + c] = 1; return w }
/** 两人局，只剩 center 里的砖，轮到 0 号；其余砖都算在袋里 */
function lastPick(center: number[], patch: (s: AzulState) => void = () => {}): AzulState {
  const s = structuredClone(start(engine, 2).state)
  Object.assign(s, { turn: 0, factories: s.factories.map(() => []), center, marker: false, first: 1, bag: Array(COLORS).fill(16), bagLeft: 80, lid: Array(COLORS).fill(0), lidLeft: 0 })
  patch(s)
  return s
}
const go = (s: AzulState, a: Omit<AzulAction, 'type'>, seat = s.turn) => {
  const action: AzulAction = { type: 'take', ...a }
  expect(engine.validate(s, seat, action, ctx)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
/** 场上（墙、样式行、地板、工厂、中央、袋、弃砖盒）一共有多少块砖 */
const tiles = (s: AzulState) => s.bagLeft + s.lidLeft + s.center.length + s.factories.flat().length
  + s.boards.reduce((n, b) => n + b.wall.reduce((x, y) => x + y, 0) + b.lines.reduce((x, l) => x + l.count, 0) + b.floor.filter((c) => c !== MARKER).length, 0)

describe('花砖物语：开局与拿砖', () => {
  it('工厂数按人数为 5 / 7 / 9，每个 4 块', () => {
    for (const [n, f] of [[2, 5], [3, 7], [4, 9]] as const) {
      const { state } = start(engine, n)
      expect(state.factories).toHaveLength(f)
      expect(state.factories.every((x) => x.length === 4)).toBe(true)
      expect(state.bagLeft).toBe(100 - f * 4)
    }
  })
  it('从工厂拿走一种颜色，其余进中央；首个从中央拿的人得到起始标记并占地板一格', () => {
    let s: AzulState = { ...structuredClone(start(engine, 2).state), turn: 0 }
    s.factories[0] = [0, 0, 1, 2]
    s = go(s, { from: 0, color: 0, row: 1 }).state
    expect(s.center).toEqual([1, 2])
    expect(s.boards[0]!.lines[1]).toEqual({ color: 0, count: 2 })
    expect(s.turn).toBe(1)
    s = go(s, { from: CENTER, color: 1, row: 0 }).state
    expect(s.boards[1]!.floor).toEqual([MARKER])
    expect([s.marker, s.first]).toEqual([false, 1])
    s = go(s, { from: CENTER, color: 2, row: 0 }).state
    expect(s.boards[0]!.floor).toEqual([])
  })
  it('一行只能一种颜色，墙面该行已有的颜色不能再放，满行不能放', () => {
    const s = lastPick([0, 1], (x) => { x.boards[0]!.lines[2] = { color: 1, count: 1 }; x.boards[0]!.wall[3 * 5 + colOf(3, 0)] = 1; x.boards[0]!.lines[1] = { color: 0, count: 2 } })
    const why = (color: number, row: number) => engine.validate(s, 0, { type: 'take', from: CENTER, color, row }, ctx)
    expect(why(0, 2)).toContain('别的颜色')
    expect(why(0, 3)).toContain('已经有这个颜色')
    expect(why(0, 1)).toContain('满了')
    expect(why(0, 4)).toBeNull()
    expect(why(0, -1)).toBeNull()
    expect(why(3, 4)).toContain('没有这种颜色')
  })
  it('挡住格式错误的动作', () => {
    const { state } = start(engine, 2)
    const bad = [null, {}, { type: 'x' }, { type: 'take' }, { type: 'take', from: 99, color: 0, row: 0 }, { type: 'take', from: 0, color: 7, row: 0 }, { type: 'take', from: 0.5, color: 0, row: 0 }, { type: 'take', from: '__proto__', color: 0, row: 0 }, { type: 'take', from: 0, color: state.factories[0]![0], row: 9 }, { type: 'take', from: 0, color: state.factories[0]![0], row: '0' }]
    for (const a of bad) expect(typeof engine.validate(state, state.turn, a as never, ctx)).toBe('string')
    expect(engine.validate(state, 1 - state.turn, { type: 'take', from: 0, color: state.factories[0]![0]!, row: 0 }, ctx)).toBe('还没轮到你')
  })
})

describe('花砖物语：计分', () => {
  it('孤立得 1，横竖分别按连续长度相加', () => {
    expect(placeScore(wallOf(), 2, 2).points).toBe(1)
    expect(placeScore(wallOf([2, 1], [2, 3]), 2, 2).points).toBe(3)
    expect(placeScore(wallOf([2, 1], [2, 3], [1, 2]), 2, 2).points).toBe(5)
    expect(placeScore(wallOf([2, 0], [4, 2]), 2, 2).points).toBe(1)
  })
  it('轮末从上到下铺墙，先铺的砖会给后铺的加分，其余砖进弃砖盒', () => {
    const s = lastPick([0], (x) => { x.boards[0]!.lines[1] = { color: colorFor(1, 0), count: 2 }; x.boards[0]!.lines[2] = { color: 3, count: 2 } })
    const { state, events } = go(s, { from: CENTER, color: 0, row: 0 })
    // (0,0) 孤立得 1；(1,0) 与上方相连得 2
    expect(events.filter((e) => e.type === 'tile').map((e) => e.points)).toEqual([1, 2])
    expect(state.boards[0]!.score).toBe(3)
    expect(state.boards[0]!.lines[2]).toEqual({ color: 3, count: 2 })
    expect(state.lidLeft).toBe(1)
    expect([state.round, state.turn]).toEqual([2, 1])
  })
  it('地板线扣分为 -1 -1 -2 -2 -2 -3 -3，溢出不再扣，总分不低于 0', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(floorPenalty)).toEqual([-1, -2, -4, -6, -8, -11, -14, -14])
    const s = lastPick(Array(9).fill(2), (x) => { x.boards[0]!.score = 20; x.boards[1]!.score = 1; x.boards[1]!.floor = [0, 0, 0] })
    const { state, events } = go(s, { from: CENTER, color: 2, row: -1 })
    expect(events[0]).toMatchObject({ dropped: 9, placed: 0 })
    expect(state.boards.map((b) => b.score)).toEqual([6, 0])
    expect(state.lidLeft).toBe(12)
  })
  it('预告的掉落数与实际一致', () => {
    const s = lastPick([1, 1, 1, 1], (x) => { x.boards[0]!.lines[2] = { color: 1, count: 1 } })
    expect(spill(s.boards[0]!, 2, 4)).toBe(2)
    expect(go(s, { from: CENTER, color: 1, row: 2 }).events[0]).toMatchObject({ placed: 2, dropped: 2 })
  })
  it('完成横行后终局，横行 +2、竖列 +7、同色 +10', () => {
    const cells: Array<[number, number]> = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 0], [2, 0], [3, 0], [4, 0], [1, 1], [2, 2], [3, 3], [4, 4]]
    const s = lastPick([0], (x) => { x.boards[0]!.wall = wallOf(...cells) })
    const { state, events } = go(s, { from: CENTER, color: 0, row: 0 })
    expect(events.filter((e) => e.type === 'bonus').map((e) => [e.kind, e.points])).toEqual([['row', 2], ['col', 7], ['color', 10]])
    // 横 5 + 竖 5 + 加分 19
    expect(state.boards[0]!.score).toBe(29)
    expect(engine.result(state)).toMatchObject({ winners: [0], scores: [29, 0] })
    expect(engine.active(state)).toEqual([])
    expect(bonuses(wallOf())).toEqual([])
  })
  it('同分比完整横行数，仍相同则并列', () => {
    const base = { ...structuredClone(start(engine, 3).state), over: true }
    base.boards.forEach((b) => { b.score = 40 })
    const row = [0, 1, 2, 3, 4]
    base.boards[1]!.wall = wallOf(...row.map((c) => [0, c] as [number, number]))
    expect(engine.result(base)!.winners).toEqual([1])
    base.boards[2]!.wall = wallOf(...row.map((c) => [3, c] as [number, number]))
    expect(engine.result(base)!.winners).toEqual([1, 2])
  })
})

describe('花砖物语：补砖', () => {
  it('袋空时把弃砖盒倒回去继续抽', () => {
    const s = lastPick([0], (x) => { x.bag = [3, 0, 0, 0, 0]; x.bagLeft = 3; x.lid = [0, 20, 20, 0, 0]; x.lidLeft = 40 })
    const { state, events } = go(s, { from: CENTER, color: 0, row: 4 })
    expect(state.factories.every((f) => f.length === 4)).toBe(true)
    expect(state.factories.flat().filter((c) => c === 0)).toHaveLength(3)
    expect([state.bagLeft, state.lidLeft]).toEqual([23, 0])
    expect(events.at(-1)).toMatchObject({ type: 'round', refilled: true })
  })
  it('袋和弃砖盒都不够时工厂不满也照常开始，一块都没有就结算', () => {
    const few = lastPick([0], (x) => { x.bag = [0, 0, 0, 0, 2]; x.bagLeft = 2 })
    expect(go(few, { from: CENTER, color: 0, row: 4 }).state.factories.flat()).toEqual([4, 4])
    const none = lastPick([0], (x) => { x.bag = [0, 0, 0, 0, 0]; x.bagLeft = 0 })
    expect(engine.result(go(none, { from: CENTER, color: 0, row: 4 }).state)).not.toBeNull()
  })
  it('视图只给袋子和弃砖盒的数量，不给颜色', () => {
    const { state } = start(engine, 2)
    for (const seat of [0, 1, null]) {
      const v = engine.view!(state, seat)
      expect([v.bag, v.lid]).toEqual([[], []])
      expect(v.bagLeft).toBe(80)
    }
  })
})

describe('花砖物语：AI', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) for (const n of [2, 3, 4]) {
    it(`${n} 人 ${level} 自对弈到结束，砖始终是 100 块`, () => {
      playToEnd(engine, n, { seeds: 4, difficulty: level, check: (s) => expect(tiles(s)).toBe(100) })
    })
  }
  it('大师明显强于轻松与普通', () => {
    expect(duel(['hard', 'easy'], 16)).toBeGreaterThanOrEqual(14)
    expect(duel(['hard', 'normal'], 16)).toBeGreaterThanOrEqual(11)
    expect(duel(['normal', 'easy'], 16)).toBeGreaterThanOrEqual(13)
  })
  it('大师单步不超过 1.5 秒', () => {
    const { state } = start(engine, 4)
    const t = performance.now()
    engine.ai(engine.view!(state, state.turn), state.turn, 'hard', () => 0.5)
    expect(performance.now() - t).toBeLessThan(1500)
  })
})

function colorFor(row: number, col: number) { return (col - row + COLORS) % COLORS }
/** 双人对战若干局，轮换座位，返回第一位的胜场 */
function duel(levels: [Difficulty, Difficulty], games: number): number {
  let wins = 0
  for (let g = 1; g <= games; g++) {
    const rng = rngFrom(g * 31337)
    const me = g % 2
    let s = engine.init(seats(2), g, {}, 0)
    while (!engine.result(s)) {
      const action = engine.ai(engine.view!(s, s.turn), s.turn, s.turn === me ? levels[0] : levels[1], rng)
      s = engine.reduce(s, s.turn, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
    }
    if (engine.result(s)!.winners.includes(me)) wins++
  }
  return wins
}
