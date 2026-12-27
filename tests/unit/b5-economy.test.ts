import { expect, it } from 'vitest'
import { engine as burgundy, legalActions } from '../../src/games/burgundy/engine'
import { engine as duel } from '../../src/games/duel/engine'
import { cardQuote, flipsAfter, legal, openSlots, statsOf } from '../../src/games/duel/rules'
import { cardOf } from '../../src/games/duel/data'
import { playToEnd, start } from './helpers'

const grain = { extVersion: 1, xDutyDepot: true, xSalvage: 1 }
const credits = { extVersion: 1, xSupplyOrder: true, xUnveil: 2 }
const ctx = { rand: 7, now: 10 }

it('拆料不耗骰，连锁中不可拆。原点取货每轮只奖励一次', () => {
  const { state } = start(burgundy, 3, grain)
  const seat = state.order[0]!
  const s = burgundy.reduce(state, seat, { type: 'roll' }, ctx).state
  const p = s.players[seat]!
  const i = s.depots.findIndex(d => d.tiles.some(t => t >= 0))
  s.white = p.dice[0] = i + 1
  const take = { type: 'take', die: 0, tile: s.depots[i]!.tiles.find(t => t >= 0)!, drop: null } as const
  expect(burgundy.validate(s, seat, take, ctx)).toBeNull()
  const t = burgundy.reduce(s, seat, take, ctx).state
  expect(t.players[seat]!.workers).toBe(p.workers + 1)
  expect(t.duty).toBe(false)
  const scrap = { type: 'salvage', slot: 0 } as const
  expect(legalActions(t, seat)).toContainEqual(scrap)
  expect(burgundy.validate({ ...t, pending: [{ type: 'castle' }] }, seat, scrap, ctx)).toBeTruthy()
  const u = burgundy.reduce(t, seat, scrap, ctx).state
  expect(u.players[seat]!.workers).toBe(p.workers + 3)
  expect(u.players[seat]!.used).toEqual([true, false])
  expect(u.players[seat]!.salvage).toBe(0)
  expect(t.players[seat]!.store[0]).toBe(take.tile)
  expect(burgundy.validate(u, seat, scrap, ctx)).toBeTruthy()
})

it('揭幕不展示暗牌，首翻一次，备料只能减购料费，换时代清空', () => {
  let { state: s } = start(duel, 2, credits)
  while (s.phase === 'draft') s = duel.reduce(s, s.turn, legal(s)[0]!, ctx).state
  let first = true, rewards = 0
  while (s.age === 1) {
    const seat = s.turn, slot = openSlots(s)[0]!, p = s.cities[seat]!
    const view = duel.view!(s, seat)
    expect(flipsAfter(view, slot)).toBe(flipsAfter(s, slot))
    const order = { type: 'sell', slot, order: true } as const
    if (first) expect(duel.validate(s, seat, order, ctx)).toBeNull()
    else if (p.order) {
      expect(duel.validate(s, seat, order, ctx)).toBeTruthy()
      const card = cardOf(s.board[slot]!.card!)
      const mine = statsOf(p), rival = statsOf(s.cities[1 - seat]!)
      const q = cardQuote(p, mine, rival, card)
      const full = cardQuote(p, mine, rival, card, true)
      expect(q.total).toBe(full.coins + Math.max(0, full.trade - 3))
    }
    const next = duel.reduce(s, seat, first ? order : { type: 'sell', slot }, ctx)
    rewards += next.events.filter(e => e.why === 'unveil').length
    if (first) expect(next.state.cities[seat]!.order).toBe(true)
    s = next.state
    first = false
  }
  expect(rewards).toBe(1)
  expect(s.rewarded).toBe(false)
  expect(s.cities.every(c => !c.order)).toBe(true)
})

it('双城与勃艮第两项同时开启时，AI 走完一局', () => {
  playToEnd(duel, 2, { options: credits, seeds: 1 })
  playToEnd(burgundy, 3, { options: grain, seeds: 1 })
})
