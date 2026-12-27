import { describe, expect, it } from 'vitest'
import { visibleOptions } from '../../src/games/core/types'
import game from '../../src/games/mahjong'
import { engine, nextGhost } from '../../src/games/mahjong/engine'
import { choices, discardable, pattern, quads, winning, type Action, type State } from '../../src/games/mahjong/rules'
import { exhausted, horseSeat, kongScore, settle } from '../../src/games/mahjong/settlement'
import { defaults, normalize } from '../../src/games/mahjong/settings'
import { playToEnd, start } from './helpers'

const gd = { region: 'guangdong' }
const ctx = { now: 100, rand: 9 }
const init = (options: Partial<typeof defaults> = {}) => start(engine, 4, options).state
const move = (s: State, seat: number, a: Action) => {
  expect(engine.validate(s, seat, a, ctx)).toBeNull()
  return engine.reduce(s, seat, a, ctx).state
}
const waiting = [0, 1, 2, 3, 4, 5, 9, 10, 11, 13, 14, 15, 7]
const ready = (o: Partial<typeof defaults> = {}) => {
  const s = init({ exchange: false, heaven: false, ...o })
  s.phase = 'play'
  s.pending = [0]
  s.players.forEach((p, i) => {
    p.lack = o.region === 'guangdong' ? null : 2
    p.hand = i === 0 ? [...waiting, 7] : [...waiting]
  })
  s.drawn = 7
  return s
}
const score = (s: State) => s.players.map(p => p.score)
const hand = (tiles: number[], options: Partial<typeof defaults> = {}) => {
  const s = ready(options)
  return pattern({ ...s.players[0]!, hand: tiles }, s.options)
}

describe('房规与可见性', () => {
  it('房规按地区及子项联动，裁判忽略伪造的倍数、番数和鬼牌', () => {
    const fields = (o: object) => visibleOptions(game.options, { ...defaults, ...o }).map(f => f.key)
    expect(fields({})).toContain('dragon')
    expect(fields({ wind: false })).not.toContain('refund')
    expect(fields(gd)).not.toContain('exchange')
    expect(fields({ ...gd, ghost: 'red' })).toContain('hardWin')
    expect(fields({ ...gd, style: 'push' })).not.toContain('chow')
    expect(normalize({ multiplier: 7, cap: 99, jokerTile: 2 })).toMatchObject({ multiplier: 1, cap: 4, jokerTile: -1 })
    const keys = game.options.map(f => f.key)
    expect(Object.keys(defaults).sort()).toEqual(keys.filter(k => !/^x[A-Z]/.test(k)).sort())
    expect(keys.filter(k => /^x[A-Z]/.test(k)).sort()).toEqual(['xCrossSuit', 'xWallLight'])
    expect(fields({ sea: false, mode: 'flow' })).toEqual(expect.arrayContaining(['xWallLight', 'xCrossSuit']))
    expect(fields({})).not.toContain('xWallLight')
    expect(fields({ ...gd, mode: 'flow' })).not.toContain('xCrossSuit')
  })
  it('手牌、牌墙、换牌、未揭晓的缺门与暗杠不泄露', () => {
    let s = init()
    expect(engine.validate(s, 0, { type: 'exchange', tiles: [0, 1, 10] }, ctx)).toBeTruthy()
    for (let i = 0; i < 4; i++) {
      const a = engine.ai(engine.view!(s, i), i, 'normal', () => 0)
      s = move(s, i, a)
      expect(engine.view!(s, null).swaps.every(x => x === null)).toBe(true)
    }
    expect(s.phase).toBe('lack')
    expect(engine.view!(s, 0).players[0]!.received).toHaveLength(3)
    expect(engine.view!(s, null).players.every(p => !p.received.length)).toBe(true)
    s = move(s, 0, { type: 'lack', suit: 0 })
    const view = engine.view!(s, 1)
    expect(view.players[0]!.lack).toBeNull()
    expect(view.players[0]!.hand.every(t => t === -1)).toBe(true)
    expect(view.wall.every(t => t === -1)).toBe(true)
    for (const seat of [1, 2, 3]) s = move(s, seat, { type: 'lack', suit: 1 })
    expect(engine.view!(s, null).players[0]!.lack).toBe(0)
    s.players[0]!.hand = [9, 9, 9, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21]
    s = move(s, 0, { type: 'quad', tile: 9 })
    expect(engine.view!(s, null).players[0]!.melds[0]!.tiles).toEqual([-1, -1, -1, -1])
    expect(score(s)).toEqual([6, -2, -2, -2])
  })
  it('非行动者、坏数据、打错缺门均拒绝', () => {
    const s = ready()
    for (const a of [null, 4, {}, { type: 'quad' }, { type: 'discard', tile: '0' }]) expect(engine.validate(s, 0, a as Action, ctx)).toBeTruthy()
    expect(engine.validate(s, 1, { type: 'hu' }, ctx)).toBeTruthy()
    s.players[0]!.hand[0] = 20
    expect(discardable(s, s.players[0]!, 7)).toBe(false)
    expect(winning(s, 0, true)).toBeNull()
  })
})

describe('四川', () => {
  it('龙七对可关，按封顶番数和积分倍数结算，根不重复计', () => {
    const seven = [0, 0, 0, 0, 3, 3, 7, 7, 9, 9, 10, 10, 11, 11]
    expect(hand(seven, { multiplier: 5 })).toMatchObject({ tags: ['龙七对'], points: 40 })
    expect(hand(seven, { dragon: false })?.points).toBe(4)
    expect(hand([0, 0, 0, 0, 2, 2, 3, 3, 4, 4, 6, 6, 7, 7], { cap: 3 })?.points).toBe(8)
    expect(hand([0, 1, 2, 6, 7, 8, 9, 10, 11, 15, 16, 17, 0, 0])?.tags).toContain('带幺九')
    expect(hand([1, 1, 1, 4, 4, 4, 7, 7, 7, 10, 10, 10, 13, 13])?.tags).toContain('将对')
  })
  it('一炮多响按座次，不按网络应答先后；血战胡后退场', () => {
    for (const multiple of [true, false]) {
      let s = move(ready({ multiple }), 0, { type: 'discard', tile: 7 })
      for (const i of [3, 2, 1]) s = move(s, i, { type: 'hu' })
      expect(score(s)).toEqual(multiple ? [-3, 1, 1, 1] : [-1, 1, 0, 0])
      expect(s.pending).toEqual(multiple ? [] : [2])
    }
  })
  it('血流锁手可胡多次，流局前仍有收付', () => {
    const opening = ready({ mode: 'flow' })
    opening.wall[0] = 5
    const s = move(opening, 0, { type: 'hu' })
    expect(score(s)).toEqual([6, -2, -2, -2])
    expect(s.pending).toEqual([1])
    expect(discardable(s, s.players[0]!, 1)).toBe(false)
    const next = move(s, 1, { type: 'discard', tile: 7 })
    expect(choices(next, 0)).toEqual([{ type: 'hu' }])
    settle(next, [0], false)
    expect(next.players[0]!.wins).toBe(2)
  })
  it('补杠可抢，抢成不收杠分，明刻保持原状', () => {
    let s = ready()
    s.players[0]!.melds.push({ kind: 'pong', tiles: [7, 7, 7] })
    s.players[0]!.hand = [7, ...waiting.slice(0, 10)]
    s = move(s, 0, { type: 'quad', tile: 7 })
    expect(s.last?.rob).toBe(true)
    for (const i of [1, 2, 3]) s = move(s, i, { type: i === 1 ? 'hu' : 'pass' })
    expect(score(s)).toEqual([-2, 2, 0, 0])
    expect(s.players[0]!.melds[0]!.kind).toBe('pong')
  })
  it('刮风开关、点杠包付、呼叫转移、流局退税和查叫', () => {
    const s = ready({ wind: false })
    kongScore(s, 0, 'hidden', null)
    expect(score(s)).toEqual([0, 0, 0, 0])
    s.options.wind = true
    kongScore(s, 0, 'kong', 1)
    s.last = { seat: 0, tile: 7, rob: false }
    settle(s, [2], false)
    expect(score(s)).toEqual([-2, -2, 4, 0])
    const end = ready({ pigs: false })
    end.players[0]!.hand = [0, 1, 3, 4, 6, 8, 9, 10, 11, 13, 14, 16, 17]
    kongScore(end, 0, 'hidden', null)
    exhausted(end)
    expect(score(end)).toEqual([-3, 1, 1, 1])
    const cover = ready({ flower: 'cover', wind: false })
    kongScore(cover, 0, 'kong', 2)
    settle(cover, [0], true)
    expect(score(cover)).toEqual([9, 0, -9, 0])
  })
})

describe('广东', () => {
  const red = { ...gd, ghost: 'red' }
  it('不同牌数和翻鬼边界，只有上家可吃，推倒胡不吃', () => {
    expect(init(gd).wall).toHaveLength(83)
    const s = init({ ...gd, style: 'short', ghost: 'flip' })
    expect(s.wall).toHaveLength(46)
    expect(s.wall.every(t => t >= 9)).toBe(true)
    expect([8, 17, 26, 30, 33].map(nextGhost)).toEqual([0, 9, 18, 27, 31])
    const r = ready(gd)
    r.last = { seat: 0, tile: 6, rob: false }
    expect(choices(r, 1).some(a => a.type === 'chi')).toBe(true)
    expect(choices(r, 2).some(a => a.type === 'chi')).toBe(false)
    r.options.style = 'push'
    expect(choices(r, 1)).toEqual([])
  })
  it('红中可补顺、刻、将、七对、十三幺，不可明用或暗杠', () => {
    const base = [0, 1, 2, 9, 10, 11, 20, 20, 20]
    for (const rest of [[6, 8, 31, 29, 29], [7, 8, 31, 29, 29], [27, 27, 31, 29, 29], [2, 3, 4, 27, 31]]) {
      expect(hand([...base, ...rest], red)).toBeTruthy()
      expect(hand([...base, ...rest], gd)).toBeNull()
    }
    expect(hand([0, 0, 2, 2, 5, 5, 9, 9, 11, 11, 12, 12, 27, 31], red)?.tags).toContain('七对')
    expect(hand([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 0], red)?.tags).toContain('十三幺')
    const s = ready(red)
    s.players[0]!.hand.splice(0, 4, 31, 31, 31, 31)
    expect(quads(s, s.players[0]!)).not.toContain(31)
    s.last = { seat: 0, tile: 31, rob: false }
    expect(choices(s, 1)).toEqual([])
  })
  it('取最高倍与叠加计番分开，清碰 6 倍，自摸再翻倍，仍受封顶限制', () => {
    const tiles = [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5]
    expect(hand(tiles, gd)?.points).toBe(16)
    const opts = { ...gd, gdScoring: 'best', multiplier: 3 }
    expect(hand(tiles, opts)).toMatchObject({ tags: ['清碰'], points: 18 })
    const s = ready(opts)
    s.players[0]!.hand = tiles
    s.drawn = 5
    expect(winning(s, 0, true)?.points).toBe(36)
    s.options.cap = 3
    expect(winning(s, 0, true)?.points).toBe(24)
    expect(hand([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33, 0], opts)?.points).toBe(30)
  })
  it('预留马牌不能摸也不能补杠，明杠可收三底，抢杠可包三家', () => {
    const s = ready({ ...gd, horses: 2, reserve: true, exposed: 3 })
    s.wall = [0, 1, 2]
    s.players[0]!.hand.splice(0, 4, 6, 6, 6, 6)
    const next = move(s, 0, { type: 'quad', tile: 6 })
    expect(next.drawn).toBe(0)
    expect(next.wall).toEqual([1, 2])
    expect(quads(next, next.players[0]!)).toEqual([])
    kongScore(s, 0, 'kong', 1)
    expect(score(s)).toEqual([3, -3, 0, 0])
    const rob = ready({ ...gd, robCover: true })
    rob.last = { seat: 0, tile: 7, rob: true }
    settle(rob, [1], false)
    expect(score(rob)).toEqual([-12, 12, 0, 0])
  })
  it('广东鸡胡门槛、七对开关、买马和包付', () => {
    const tiles = [0, 1, 2, 9, 10, 11, 20, 20, 20, 4, 5, 6, 29, 29]
    expect(hand(tiles, gd)?.tags).toEqual(['鸡胡'])
    expect(hand(tiles, { ...gd, chicken: 'no' })).toBeNull()
    expect(hand([0, 0, 2, 2, 5, 5, 9, 9, 11, 11, 12, 12, 27, 27], { ...gd, seven: false })).toBeNull()
    expect([0, 4, 8, 27, 31, 32, 33].map(horseSeat)).toEqual([0, 0, 0, 0, 0, 1, 2])
    const s = ready({ ...gd, horses: 2, liability: true })
    s.players[0]!.cover = 1
    s.wall.push(4, 27)
    settle(s, [0], true)
    expect(score(s)).toEqual([36, -36, 0, 0])
  })
})

for (const difficulty of ['easy', 'normal', 'hard'] as const) {
  it(difficulty + ' · 六种配置均可完成，暗牌视图能驱动 AI，牌张与积分守恒', () => {
    for (const options of [{}, { mode: 'flow' }, { mode: 'single', exchange: false, ding: false }, gd,
      { ...gd, style: 'push', ghost: 'red', horses: 4, reserve: true, gdScoring: 'best' }, { ...gd, style: 'short', ghost: 'flip' }]) {
      playToEnd(engine, 4, { difficulty, seeds: 2, options, maxSteps: 400, check(s) {
        const tiles = [...s.wall, ...s.wonTiles, ...s.horses, ...s.players.flatMap(p => [...p.hand, ...p.river, ...p.melds.flatMap(m => m.tiles)])]
        if (s.indicator !== null) tiles.push(s.indicator)
        if (s.phase === 'reply' && s.last!.rob) tiles.push(s.last!.tile)
        expect(tiles).toHaveLength(s.options.region === 'sichuan' ? 108 : s.options.style === 'short' ? 100 : 136)
        expect(score(s).reduce((a, b) => a + b)).toBe(0)
      } })
    }
  })
}
