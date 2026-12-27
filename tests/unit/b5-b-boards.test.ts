import { describe, expect, it } from 'vitest'
import { engine as island, rate, visitingPort } from '../../src/games/catan/engine'
import { GRID, ANY_PORT } from '../../src/games/catan/data'
import { engine as city } from '../../src/games/monopoly/engine'
import { GROUPS, lotAt } from '../../src/games/monopoly/data'
import { renewalGroup } from '../../src/games/monopoly/rules'
import { start, playToEnd } from './helpers'

const opts = { extVersion: 1, xVisitingPort: true, xContractRoad: 2, xRenewal: 20, xFirstBid: true } as const
const ctx = { now: 0, rand: 49 }
describe('策略大图 · 海岛与街区', () => {
  it('商港依轮移动，专港不耗优惠，缺货不扣', () => {
    const { state: s } = start(island, 3, opts)
    expect(visitingPort(s)).toBe(-1)
    s.phase = 'main'
    s.turns = 1
    const mark = visitingPort(s), seat = s.turn
    expect(s.ports[mark]!.kind).toBe(ANY_PORT)
    expect(visitingPort({ ...s, turns: 3 })).toBe(mark)
    expect(visitingPort({ ...s, turns: 4 })).toBe(visitingPort(s, 1))
    const own = (edge: number) => { const vertex = GRID.edges[edge]!.a; s.owner[vertex] = seat; s.level[vertex] = 1 }
    own(s.ports[mark]!.edge)
    own(s.ports.find(p => p.kind === 4)!.edge)
    s.hands[seat] = [4, 0, 0, 0, 4]
    s.count[seat] = 8
    const bank = { type: 'bank', give: 0, want: 1 } as const
    s.bank[1] = 0
    expect(island.validate(s, seat, bank, ctx)).toBeTruthy()
    expect(s.portUsed).toBe(false)
    s.bank[1] = 10
    const a = island.reduce(s, seat, { ...bank, give: 4 }, ctx).state
    expect(a.portUsed).toBe(false)
    expect(rate(a, seat, 0)).toBe(2)
    const b = island.reduce(a, seat, bank, ctx).state
    expect(b.portUsed).toBe(true)
    expect(rate(b, seat, 0)).toBe(3)
    expect(rate(b, seat, 4)).toBe(2)
    expect(island.reduce(b, seat, { type: 'end' }, ctx).state.portUsed).toBe(false)
  })
  it('主阶段雇工只付 1 木 2 羊，免费道路不能用', () => {
    const { state: s } = start(island, 3, opts)
    const seat = s.turn
    const at = 1, v = GRID.edges[at]!.a
    s.owner[v] = seat
    s.level[v] = 1
    s.lastTown = v
    s.hands[seat] = [0, 1, 2, 0, 0]
    s.count[seat] = 3
    const road = { type: 'road', at, contract: true } as const
    for (const phase of ['setup-road', 'roads'] as const) expect(island.validate({ ...s, phase }, seat, road, ctx)).toBeTruthy()
    s.phase = 'main'
    expect(island.validate(s, seat, { type: 'road', at }, ctx)).toBeTruthy()
    expect(island.validate(s, seat, road, ctx)).toBeNull()
    const b = island.reduce(s, seat, road, ctx).state
    expect(b.contracts?.[seat]).toBe(1)
    expect(b.hands[seat]).toEqual([0, 0, 0, 0, 0])
    expect(b.roadLen[seat]).toBe(1)
  })
  it('翻修须先付全价，拆除重建不重复返，升级酒店不消耗', () => {
    const { state: s } = start(city, 3, opts)
    const group = GROUPS[renewalGroup(s)]!, at = group[0]!, price = lotAt(at).house
    const seat = s.turn
    group.forEach(i => { s.owner[i] = seat })
    const build = { type: 'build', at } as const
    s.players[seat]!.cash = price - 1
    expect(city.validate(s, seat, build, ctx)).toBeTruthy()
    s.players[seat]!.cash = price * 3
    expect(city.validate(s, seat, build, ctx)).toBeNull()
    const a = city.reduce(s, seat, build, ctx)
    expect(a.events.filter(e => e.type === 'pay').map(e => e.amount)).toEqual([price, 20])
    const b = city.reduce(a.state, seat, { type: 'sell', at }, ctx).state
    expect(city.reduce(b, seat, build, ctx).events.filter(e => e.type === 'pay')).toHaveLength(1)
    group.forEach(i => { s.houses[i] = 4 })
    expect(city.reduce(s, seat, build, ctx).state.renewal?.paidRound).toBe(0)
  })
  it('用签后先付 170 再退 40，落败也耗签，禁拍不发签', () => {
    expect(start(city, 3, { ...opts, auctions: false }).state.signatures).toBeUndefined()
    const { state: s } = start(city, 2, opts)
    s.phase = 'auction'
    s.auction = { at: 1, bidder: null, bid: 0, queue: [0, 1] }
    const bid = { type: 'bid', sign: true, amount: 170 } as const
    s.players[0]!.cash = 169
    expect(city.validate(s, 0, bid, ctx)).toBeTruthy()
    s.players[0]!.cash = 170
    expect(city.validate(s, 0, bid, ctx)).toBeNull()
    const a = city.reduce(s, 0, bid, ctx).state
    expect(city.validate(a, 1, { ...bid, amount: 200 }, ctx)).toBeTruthy()
    const b = city.reduce(a, 1, { type: 'pass' }, ctx)
    expect(b.events.filter(e => e.type === 'pay').map(e => e.amount)).toEqual([170, 40])
    expect(b.state.players[0]!.cash).toBe(40)
    const c = city.reduce(a, 1, { type: 'bid', amount: 200 }, ctx).state
    expect(c.signatures).toEqual([false, true])
    expect(c.players[0]!.cash).toBe(170)
    expect(c.owner[1]).toBe(1)
  })
  it('经典牌序和地图不受扩展影响，AI 能正常完赛', () => {
    const legacy = { ...opts, extVersion: undefined }
    expect(start(city, 3, legacy)).toEqual(start(city, 3))
    expect(start(island, 3, legacy)).toEqual(start(island, 3))
    expect(start(city, 3, opts).state.piles).toEqual(start(city, 3).state.piles)
    expect(start(island, 3, opts).state.ports).toEqual(start(island, 3).state.ports)
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(island, 3, { difficulty, options: { ...opts, target: 8 }, seeds: 1 })
      playToEnd(city, 3, { difficulty, options: { ...opts, rounds: 15, deal: true }, seeds: 1 })
    }
  })
})
