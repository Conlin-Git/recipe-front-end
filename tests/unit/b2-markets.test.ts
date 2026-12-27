import { describe, expect, it } from 'vitest'
import { engine as cattle } from '../../src/games/nimmt/engine'
import { capacity } from '../../src/games/nimmt/rules'
import { engine as city } from '../../src/games/machikoro/engine'
import { priceOf, refundOf } from '../../src/games/machikoro/rules'
import { engine as race } from '../../src/games/camelup/engine'
import { nextStation } from '../../src/games/camelup/rules'
import { start, playToEnd } from './helpers'

const opts = { extVersion: 1, xNarrowRow: true, xMarketTrick: 3, xLastShop: true, xLocalTrain: true, xDuneWatch: true, xSoloTicket: 2 } as const
const ctx = { now: 1, rand: 86 }
describe('经营竞速 · 市场与赛道', () => {
  it('赶集日先接 42 吃窄行，41 需选行，之后按局轮换', () => {
    const { state: s } = start(cattle, 2, opts)
    s.trick = 3
    s.rows = [[37, 38, 39, 40], [51], [56], [71]]
    s.hands = [[41], [42]]
    const pre = cattle.reduce(s, 0, { type: 'play', card: 41 }, ctx).state
    const res = cattle.reduce(pre, 1, { type: 'play', card: 42 }, ctx)
    expect(res.events.find(e => e.type === "reveal")).toMatchObject({ cards: [{ card: 42 }, { card: 41 }] })
    expect(res.state.rows[0]).toEqual([42])
    expect(res.state.phase).toBe('row')
    expect(res.state.queue[0]).toEqual({ seat: 0, card: 41 })
    expect(cattle.reduce(res.state, 0, { type: 'row', row: 1 }, ctx).state.rows[1]).toEqual([41])
    expect(capacity({ ...s, round: 2 }, 1)).toBe(4)
  })
  it('慢车减价后检查余额，最后一张买后才返', () => {
    const { state: s } = start(city, 2, opts)
    s.turn = 0
    s.phase = 'buy'
    s.dice = [1]
    s.towns[0]!.marks = ['station']
    s.towns[0]!.coins = 1
    s.piles.forEach(p => { p.left = 1 })
    const buy = { type: 'buy', card: 'forest' } as const
    expect(priceOf(s, 'forest')).toBe(2)
    expect(priceOf({ ...s, dice: [1, 1] }, 'forest')).toBe(3)
    expect(refundOf(s, 'stadium')).toBe(0)
    expect(city.validate(s, 0, buy, ctx)).toBeTruthy()
    s.towns[0]!.coins = 2
    expect(city.validate(s, 0, buy, ctx)).toBeNull()
    const a = city.reduce(s, 0, buy, ctx)
    expect(a.events[0]).toMatchObject({ cost: 2, refund: 1 })
    expect(a.state.towns[0]!.coins).toBe(1)
  })
  it('观测站首次踩板发双奖，越界休站', () => {
    const { state: s } = start(race, 3, opts)
    s.track = Array.from({ length: 18 }, () => [])
    s.track[3] = [0, 1, 2, 3, 4]
    s.station = nextStation(s.track)
    s.tiles[0] = { at: 5, kind: 1 }
    const rolls = Array.from({ length: 32 }, (_, rand) => race.reduce(s, s.turn, { type: 'roll' }, { ...ctx, rand }).state)
    expect(rolls.some(a => a.station === 0 && a.players[0]!.ledger.tile === 2)).toBe(true)
    s.track[15] = s.track[3]!
    s.track[3] = []
    expect(nextStation(s.track)).toBe(0)
  })
  it('独揽两张亚军票只奖一次，分持即取消独家', () => {
    const { state: s } = start(race, 3, opts)
    s.track = Array.from({ length: 18 }, () => [])
    s.track[1] = [0, 3, 4]
    s.track[10] = [2]
    s.track[11] = [1]
    s.dice = [1, 2, 3, 4].map(camel => ({ camel, value: 1 }))
    s.players[0]!.bets = [{ camel: 2, value: 5 }, { camel: 2, value: 3 }]
    const roll = () => race.reduce(s, s.turn, { type: 'roll' }, ctx).state
    expect(roll().players[0]!.ledger.leg).toBe(4)
    expect(roll().last?.items.filter(t => t.bonus)).toHaveLength(1)
    s.players[1]!.bets = [{ camel: 2, value: 2 }]
    expect(roll().players[0]!.ledger.leg).toBe(2)
  })
  it('旧房间忽略未版本化的扩展，三档 AI 都能完赛', () => {
    const legacy = { ...opts, extVersion: undefined }
    expect(start(race, 3, legacy)).toEqual(start(race, 3))
    expect(start(city, 3, legacy)).toEqual(start(city, 3))
    expect(start(cattle, 3, legacy)).toEqual(start(cattle, 3))
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(cattle, 5, { options: { ...opts, both: true, limit: 0 }, difficulty })
      playToEnd(city, 3, { options: { ...opts, harbor: true, highlow: true }, difficulty })
      playToEnd(race, 4, { options: { ...opts, crazy: true }, difficulty })
    }
  })
})
