import { describe, expect, it } from 'vitest'
import { engine as gems } from '../../src/games/splendor/engine'
import { CARDS, cardOf } from '../../src/games/splendor/cards'
import { pointsOf, showcaseSlot } from '../../src/games/splendor/model'
import { engine as cave } from '../../src/games/incan/engine'
import { engine as auction } from '../../src/games/forsale/engine'
import { openPicks } from '../../src/games/shared/simultaneous'
import { start, playToEnd } from './helpers'

const opts = { extVersion: 1, xShowcase: true, xCommission: 2, xExitVoucher: true, xMidSale: 2, xRopeBridge: 2, xSafePouch: true } as const
const ctx = { now: 0, rand: 39 }
describe('经营竞速 · 展柜与暗选', () => {
  it('按列领取展柜赠品，先支付再领，保留卡不同领', () => {
    const { state: s } = start(gems, 2, opts)
    const card = CARDS.find(c => c.level === 1 && c.cost[c.color])!
    s.table[0]![0] = card.id
    s.players[s.turn]!.gems = [...card.cost, 0]
    s.bank[card.color] = 0
    const buy = { type: 'buy', card: card.id, showcase: true } as const
    expect(gems.validate(s, s.turn, buy, ctx)).toBeNull()
    expect(gems.reduce(s, s.turn, buy, ctx).state.players[s.turn]!.gems[card.color]).toBe(1)
    expect(showcaseSlot({ ...s, round: 5 })).toBe(0)
    expect(gems.validate({ ...s, showcase: false }, s.turn, buy, ctx)).toBeTruthy()
  })
  it('暗留购回达标，奖励让 14 分触发终轮', () => {
    const { state: s } = start(gems, 2, opts)
    const p = s.players[s.turn]!
    const id = CARDS.find(c => c.points === 0)!.id
    p.selfBought = 1
    p.reserved = [{ id, level: 1, secret: true }]
    s.table = s.table.map(row => row.map(c => c === id ? null : c))
    p.cards = [...CARDS.filter(c => c.points === 5).slice(0, 2), CARDS.find(c => c.points === 4)!].map(c => c.id)
    p.gems = [...cardOf(id).cost, 0]
    expect(pointsOf(p)).toBe(14)
    expect(gems.view!(s, null).players[s.turn]!.reserved[0]?.id).toBeNull()
    expect(gems.validate(s, s.turn, { type: 'buy', card: id, showcase: true }, ctx)).toBeTruthy()
    const a = gems.reduce(s, s.turn, { type: 'buy', card: id }, ctx)
    expect(a.state.final).toBe(true)
    expect(pointsOf(a.state.players[s.turn]!)).toBe(15)
  })
  it('绳桥补给不取路上宝石与遗物，暗选后封袋防塌方', () => {
    const { state: s } = start(cave, 3, { ...opts, limit: 15 })
    s.path = [{ kind: 'gem', value: 7, left: 7 }, { kind: 'relic', id: 0, left: 1 }, { kind: 'trap', trap: 'snake', left: 0 }, { kind: 'trap', trap: 'fire', left: 0 }]
    s.deck = [{ kind: 'trap', trap: 'snake' }]
    s.deckLeft = 1
    s.hand = [0, 0, 3]
    expect(cave.deadline!(s)?.action.type).toBe('go')
    expect(cave.validate(s, 1, { type: 'pouch' }, ctx)).toBeTruthy()
    const a = cave.reduce(s, 2, { type: 'pouch' }, ctx)
    expect(a.events).toEqual([{ type: 'pick', seat: 2 }])
    expect(cave.view!(a.state, 0).picks.value[2]).toBeNull()
    expect(cave.view!(a.state, null).pouches).toEqual([true, true, true])
    const b = cave.reduce(a.state, 0, { type: 'back' }, ctx)
    const c = cave.reduce(b.state, 1, { type: 'back' }, ctx)
    expect(c.events.map(e => e.type).slice(1, 6)).toEqual(['reveal', 'home', 'pouch', 'flip', 'collapse'])
    expect(c.state.log[0]).toMatchObject({ left: 7, lost: [0, 0, 1] })
    expect(c.state.camp).toEqual([2, 2, 1])
    expect(c.state.relics).toEqual([[], [], []])
    expect(c.state.bridgeUsed).toBe(false)
    expect(c.state.pouches).toEqual([true, true, false])
  })
  it('被迫回营仍平分残留，不使用绳桥补给', () => {
    let { state: s } = start(cave, 3, opts)
    s.path = [{ kind: 'gem', value: 7, left: 7 }]
    s.deck = [{ kind: 'gem', value: 2 }]
    s.deckLeft = 1
    s.hand = [0, 0, 0]
    s.inside[0] = false
    s.picks = openPicks(3, [1, 2])
    for (const i of [1, 2]) s = cave.reduce(s, i, { type: 'go' }, ctx).state
    expect(s.camp).toEqual([0, 4, 4])
  })
  it('早退券只可随首次弃权使用，对手不见硬币', () => {
    const { state: s } = start(auction, 3, opts)
    const action = { type: 'pass', voucher: true } as const
    expect(auction.validate(s, s.turn, action, ctx)).toBeTruthy()
    s.bids = [3, 4, 5]
    s.turn = 0
    expect(auction.validate(s, 0, action, ctx)).toBeNull()
    const a = auction.reduce(s, 0, action, ctx).state
    expect(a.paid[0]).toBe(1)
    expect(auction.view!(a, 1).coins[0]).toBeNull()
    expect(a.vouchers?.[0]).toBe(false)
    expect(auction.validate(a, 1, action, ctx)).toBeTruthy()
  })
  it('专场只改第一名，揭牌之前不显示暗选房产', () => {
    let { state: s } = start(auction, 3, opts)
    s.phase = 'sell'
    s.round = 2
    s.picks = openPicks(3)
    s.cheques = [5, 10, 15]
    s.houses = [[14], [16], [30]]
    for (const [seat, house] of [14, 16, 30].entries()) {
      s = auction.reduce(s, seat, { type: 'sell', house, round: 2 }, ctx).state
      if (seat < 2) expect(auction.view!(s, null).picks.value).toEqual([null, null, null])
    }
    expect(s.sales.map(list => list[0]!.cheque)).toEqual([5, 15, 10])
  })
  it('缺版本保持经典，AI 能打完', () => {
    const legacy = { ...opts, extVersion: undefined }
    expect(start(gems, 3, legacy)).toEqual(start(gems, 3))
    expect(start(cave, 3, legacy)).toEqual(start(cave, 3))
    expect(start(auction, 3, legacy)).toEqual(start(auction, 3))
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(gems, 3, { difficulty, options: opts, seeds: 1 })
      playToEnd(cave, 4, { difficulty, options: opts, seeds: 2 })
      playToEnd(auction, 3, { difficulty, options: opts, seeds: 2 })
    }
  })
})
