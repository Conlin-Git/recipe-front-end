import { expect, it } from 'vitest'
import { playToEnd, start } from './helpers'
import { engine as valley, habitatDelta, habitats, total } from '../../src/games/valley/engine'
import { board } from '../../src/games/valley/land'
import { engine as market, marketBonus, pairs } from '../../src/games/nightfair/engine'
import { engine as fort, orders, supplyPath, valueAt } from '../../src/games/tinfort/engine'
import { place } from '../../src/games/shared/parcel'
const v = { extVersion: 1, xWetland: 2, xMigration: true }
const m = { extVersion: 1, xStreetPair: 3, xLampTour: true }
const f = { extVersion: 1, xSupplyChain: 2, xFieldWorks: true }
const ctx = { now: 0, rand: 4 }
it('自然和弦两面地图均按顶层判定湿地，第三格水会撤回奖励，预览不更改版图', () => {
  for (const islands of [false, true]) {
    const s = start(valley, 1, { ...v, islands }).state
    const field = s.fields[0]!
    const neighbours = board(field).edges[1]!
    field[1]!.stack = islands ? [2] : [3, 1]
    field[neighbours[0]!]!.stack = [0]
    field[neighbours[1]!]!.stack = [0]
    const at = neighbours[2]!
    expect(habitatDelta(s, field, at, 0)).toBe(-2)
    expect(habitats(s, field).score).toBe(2)
    expect(habitats(start(valley, 1, { ...v, extVersion: 0 }).state, field).score).toBe(0)
    s.hand = [0]
    s.taken = true
    const next = valley.reduce(s, 0, { type: 'place', at }, ctx).state
    expect(habitats(next, next.fields[0]!).score).toBe(0)
    expect(next.scores[0]).toBe(total(next, 0))
  }
})
it('迁徙廊道含自然之灵，两片合并只算一次，实际落户与预览同分', () => {
  const s = start(valley, 1, v).state
  const field = s.fields[0]!
  for (const i of [0, 1, 2, 9, 10, 11]) field[i] = { stack: [2], cube: true }
  field[5]!.stack = [2]
  s.cards[0] = [{ id: 33, count: 0 }]
  expect(habitats(s, field).migration).toBe(6)
  expect(habitatDelta(s, field, 5)).toBe(-3)
  const a = { type: 'settle', at: 5 }
  expect(valley.validate(s, 0, a, ctx)).toBeNull()
  const next = valley.reduce(s, 0, a, ctx).state
  expect(habitats(next, next.fields[0]!).migration).toBe(3)
  expect(next.scores[0]).toBe(total(next, 0))
})
it('夜市巡场先后有别，预览不扣机会，重算不重复奖励', () => {
  const s = start(market, 2, m).state
  s.round = 4
  s.stock[0] = 4
  const board = s.map[0] = [1,-1,2, 1,-1,2, 2,-1,1]
  expect(pairs(place(board, 4, 3))).toEqual([0, 2])
  expect(marketBonus(s, 0, place(board, 4, 4))).toBe(2)
  expect(s.tours![0]).toEqual([])
  const next = market.reduce(s, 0, { type: 'place', at: 4 }, ctx).state
  expect(next.tours![0]).toEqual([4])
  expect(marketBonus(next, 0, next.map[0]!)).toBe(2)
  next.tours![0] = []
  expect(marketBonus(next, 0, next.map[0]!)).toBe(0)
})
it('铁皮据点断线降分，筑垒扣弹且仅一次', () => {
  const s = start(fort, 2, f).state
  s.units[1] = s.units[5] = 1
  expect(supplyPath(s, 5)).toEqual([0,1,5])
  expect(valueAt(s, 5)).toBe(5)
  s.units[1] = 0
  expect(valueAt(s, 5)).toBe(3)
  const a = { type: 'build', at: 5 }
  expect(fort.validate(s, 0, a, ctx)).toBeNull()
  const next = fort.reduce(s, 0, a, ctx).state
  expect(next.units[5]).toBe(3)
  expect(next.ammo).toEqual([1,2])
  next.units[3] = 1
  expect(orders(next, 0).some(x => x.type === 'build')).toBe(false)
})
it('两款铺图和铁皮前线启用全部扩展后 AI 可完成整局', () => {
  playToEnd(valley, 1, { seeds: 1, options: v, difficulty: 'hard' })
  playToEnd(valley, 4, { seeds: 1, options: { ...v, xWetland: 3, islands: true, spirits: true } })
  playToEnd(market, 3, { seeds: 1, options: m, difficulty: 'hard' })
  playToEnd(fort, 2, { seeds: 1, options: f })
})
