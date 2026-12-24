import { describe, expect, it } from 'vitest'
import { rngFrom, rollDie } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { CARD, CARDS, type CardId, type MarkId } from '../../src/games/machikoro/cards'
import { engine } from '../../src/games/machikoro/engine'
import { settle, type MachiAction, type MachiState, type Town } from '../../src/games/machikoro/rules'
import { housesOf } from '../../src/games/machikoro/street'
import { playToEnd, seats, start } from './helpers'

const town = (coins: number, cards: Partial<Record<CardId, number>> = {}, marks: MarkId[] = []): Town => ({ coins, cards, marks })
const game = (towns: Town[], patch: Partial<MachiState> = {}, harbor = false): MachiState => ({ ...structuredClone(start(engine, towns.length, { harbor }).state), towns, turn: 0, ...patch })
/** 找一个能掷出指定点数的随机数 */
function randFor(...dice: number[]): number {
  for (let rand = 0; ; rand++) { const rng = rngFrom(rand); if (dice.every((d) => rollDie(rng) === d)) return rand }
}
const go = (s: MachiState, action: MachiAction, rand = 1, seat = s.turn) => {
  expect(engine.validate(s, seat, action, { rand, now: 0 })).toBeNull()
  return engine.reduce(s, seat, action, { rand, now: 0 })
}
const roll = (s: MachiState, ...dice: number[]) => go(s, { type: 'roll', dice: dice.length as 1 | 2 }, randFor(...dice))
const why = (s: MachiState, action: unknown, seat = s.turn) => engine.validate(s, seat, action as MachiAction, { rand: 1, now: 0 })

describe('骰子街：开局与购买', () => {
  it('每人麦田 1、面包店 1、3 金币；基础市场 15 种，紫卡按人数放', () => {
    const { state } = start(engine, 3)
    expect(state.towns).toEqual(Array(3).fill(town(3, { wheat: 1, bakery: 1 })))
    expect(state.piles).toHaveLength(15)
    expect(state.piles.map((p) => p.left)).toEqual(state.piles.map((p) => (CARD[p.card].color === 'purple' ? 3 : 6)))
  })
  it('买得起才能买，紫卡每种限一张，卖完不能买，掷骰前不能买', () => {
    const s = game([town(7, { tv: 1 }), town(3)], { phase: 'buy' })
    expect(why(s, { type: 'buy', card: 'business' })).toBe('还差 1 块')
    expect(why(s, { type: 'buy', card: 'tv' })).toContain('只能有一张')
    expect(why(s, { type: 'buy', card: 'sushi' })).toContain('卖完')
    expect(why({ ...s, phase: 'roll' }, { type: 'buy', card: 'wheat' })).toContain('先掷骰子')
    const next = go(s, { type: 'buy', card: 'mine' }).state
    expect(next.towns[0]).toEqual(town(1, { tv: 1, mine: 1 }))
    expect(next.piles.find((p) => p.card === 'mine')!.left).toBe(5)
    expect([next.turn, next.phase]).toEqual([1, 'roll'])
  })
  it('挡住格式错误的动作', () => {
    const s = start(engine, 2).state
    for (const a of [null, {}, { type: 'x' }, { type: 'roll', dice: 3 }, { type: 'roll' }, { type: 'roll', dice: 2 }, { type: 'reroll' }, { type: 'tv', target: 1 }, { type: 'pass' }, { type: 'keep', plus: true }]) expect(typeof why(s, a)).toBe('string')
    const buy = { ...s, phase: 'buy' as const }
    for (const a of [{ type: 'buy' }, { type: 'buy', card: 'constructor' }, { type: 'build', mark: 'toString' }, { type: 'build', mark: 'harbor' }]) expect(typeof why(buy, a)).toBe('string')
    const trade = { ...s, phase: 'trade' as const }
    for (const a of [{ type: 'trade' }, { type: 'trade', target: s.turn, give: 'wheat', take: 'wheat' }, { type: 'trade', target: 9, give: 'wheat', take: 'wheat' }, { type: 'trade', target: 1 - s.turn, give: 'mine', take: 'wheat' }, { type: 'trade', target: 1 - s.turn, give: 'constructor', take: 'wheat' }]) expect(typeof why(trade, a)).toBe('string')
    expect(why(s, { type: 'roll', dice: 1 }, 1 - s.turn)).toBe('还没轮到你')
  })
})

describe('骰子街：结算', () => {
  it('红卡从掷骰者开始逆时针收，钱不够时后面的人收不到', () => {
    const towns = [town(3), town(0, { cafe: 1 }), town(0, { cafe: 2 }), town(0, { cafe: 2 })]
    const { coins, steps } = settle(towns, 0, 3)
    expect(coins).toEqual([0, 0, 1, 2])
    expect(steps.map((x) => [x.seat, x.amount, x.from])).toEqual([[3, 2, 0], [2, 1, 0]])
  })
  it('先红后蓝再绿：付不起的红卡不会拿到之后的收入', () => {
    const towns = [town(0, { bakery: 2, wheat: 1 }), town(0, { cafe: 1 })]
    const { coins, steps } = settle(towns, 0, 3)
    expect(coins).toEqual([2, 0])
    expect(steps.map((x) => x.card)).toEqual(['bakery'])
  })
  it('蓝卡人人有份，绿卡只给掷骰者', () => {
    expect(settle([town(0, { bakery: 1, ranch: 1 }), town(0, { bakery: 1, ranch: 2 })], 0, 2).coins).toEqual([2, 2])
  })
  it('工厂与市场按对应图标数量，购物中心给餐饮和商店每张 +1', () => {
    expect(settle([town(0, { cheese: 1, ranch: 3 }), town(0)], 0, 7).coins[0]).toBe(9)
    expect(settle([town(0, { furniture: 2, forest: 1, mine: 1 }), town(0)], 0, 8).coins[0]).toBe(12)
    expect(settle([town(0, { market: 1, wheat: 2, orchard: 1, garden: 1 }), town(0)], 0, 11).coins[0]).toBe(8)
    expect(settle([town(0, { bakery: 2, wheat: 1 }, ['mall']), town(0)], 0, 2).coins[0]).toBe(4)
    expect(settle([town(9), town(0, { family: 1 }, ['mall'])], 0, 9).coins).toEqual([6, 3])
  })
  it('体育场向每人收 2；电视台选一人收 5；商业中心交换建筑；三者依次进行', () => {
    const s = game([town(0, { stadium: 1, tv: 1, business: 1, wheat: 1 }), town(1, { mine: 1 }), town(9, { ranch: 1 })])
    const a = roll(s, 6).state
    expect(a.towns.map((t) => t.coins)).toEqual([3, 0, 7])
    expect(a.phase).toBe('tv')
    expect(why(a, { type: 'tv', target: 0 })).toBe('请选一位对手')
    const b = go(a, { type: 'tv', target: 2 }).state
    expect(b.towns.map((t) => t.coins)).toEqual([8, 0, 2])
    expect(b.phase).toBe('trade')
    expect(why(b, { type: 'trade', target: 1, give: 'tv', take: 'mine' })).toContain('紫色')
    const c = go(b, { type: 'trade', target: 1, give: 'wheat', take: 'mine' }).state
    expect(c.towns[0]!.cards).toEqual({ stadium: 1, tv: 1, business: 1, mine: 1 })
    expect(c.towns[1]!.cards).toEqual({ wheat: 1 })
    expect(c.phase).toBe('buy')
    expect(go(b, { type: 'notrade' }).state.phase).toBe('buy')
  })
})

describe('骰子街：地标', () => {
  it('没有火车站不能掷两颗', () => {
    expect(why(game([town(0), town(0)]), { type: 'roll', dice: 2 })).toContain('火车站')
    expect(why(game([town(0, {}, ['station']), town(0)]), { type: 'roll', dice: 2 })).toBeNull()
  })
  it('有游乐场且两颗相同时再来一回合，没有游乐场则正常轮转', () => {
    const again = go(roll(game([town(0, {}, ['station', 'park']), town(0)]), 4, 4).state, { type: 'pass' })
    expect([again.state.turn, again.state.phase, again.state.again]).toEqual([0, 'roll', false])
    expect(again.events.some((e) => e.type === 'again')).toBe(true)
    expect(go(roll(game([town(0, {}, ['station', 'park']), town(0)]), 4, 5).state, { type: 'pass' }).state.turn).toBe(1)
    expect(go(roll(game([town(0, {}, ['station']), town(0)]), 4, 4).state, { type: 'pass' }).state.turn).toBe(1)
  })
  it('广播塔可以重掷一次，重掷前不结算，重掷后立即结算', () => {
    const s = game([town(0, { wheat: 1, forest: 1 }, ['radio']), town(0)])
    const a = roll(s, 1).state
    expect([a.phase, a.towns[0]!.coins]).toEqual(['rolled', 0])
    expect(go(a, { type: 'keep', plus: false }).state.towns[0]!.coins).toBe(1)
    const b = go(a, { type: 'reroll' }, randFor(5)).state
    expect([b.phase, b.dice, b.towns[0]!.coins]).toEqual(['buy', [5], 1])
    expect(why(b, { type: 'reroll' })).not.toBeNull()
  })
  it('先建成全部地标者立即获胜', () => {
    const s = game([town(22, {}, ['station', 'mall', 'park']), town(99, {}, ['station'])], { phase: 'buy' })
    const { state } = go(s, { type: 'build', mark: 'radio' })
    expect(engine.result(state)).toMatchObject({ winners: [0], scores: [4, 1] })
    expect(engine.active(state)).toEqual([])
    expect(why(state, { type: 'pass' }, 0)).toBe('对局已经结束')
  })
})

describe('骰子街：港口扩展', () => {
  it('市场固定为 10 摞不同建筑，买空一摞会补上新的', () => {
    let { state } = start(engine, 2, { harbor: true })
    expect(state.piles).toHaveLength(10)
    expect(new Set(state.piles.map((p) => p.card)).size).toBe(10)
    const sum = (s: MachiState) => s.deck.length + s.piles.reduce((n, p) => n + p.left, 0)
    expect(sum(state)).toBe(CARDS.reduce((n, c) => n + (c.color === 'purple' ? 2 : 6), 0))
    const card = state.piles[0]!.card
    state = { ...state, phase: 'buy', towns: state.towns.map((t) => ({ ...t, coins: 50 })), piles: state.piles.map((p, i) => (i ? p : { ...p, left: 1 })) }
    const next = go(state, { type: 'buy', card }).state
    expect(next.piles).toHaveLength(10)
    expect(next.deckLeft).toBe(next.deck.length)
  })
  it('牌堆顺序不下发，只给剩余数量', () => {
    const { state } = start(engine, 2, { harbor: true })
    for (const seat of [0, 1, null]) { const v = engine.view!(state, seat); expect(v.deck).toEqual([]); expect(v.deckLeft).toBe(state.deck.length) }
  })
  it('港口：两骰合计 10 点以上可以加 2', () => {
    const s = game([town(0, { orchard: 1, market: 1, wheat: 1 }, ['station', 'harbor']), town(0)], {}, true)
    const a = roll(s, 5, 5).state
    expect(a.phase).toBe('rolled')
    expect(go(a, { type: 'keep', plus: true }).state.towns[0]!.coins).toBe(4)
    expect(go(a, { type: 'keep', plus: false }).state.towns[0]!.coins).toBe(3)
    expect(roll(s, 5, 4).state.phase).toBe('buy')
  })
  it('市政厅在买之前补 1 块；机场在不买时给 10 块；六个地标全建成才算赢', () => {
    const s = game([town(0, {}, ['airport', 'station', 'mall', 'park', 'radio']), town(0)], {}, true)
    const a = go(roll(s, 1).state, { type: 'keep', plus: false }).state
    expect(a.towns[0]!.coins).toBe(1)
    const b = go(a, { type: 'pass' }).state
    expect(b.towns[0]!.coins).toBe(11)
    expect(engine.result(b)).toBeNull()
    expect(engine.result(go({ ...b, turn: 0, phase: 'buy' }, { type: 'build', mark: 'harbor' }).state)!.winners).toEqual([0])
  })
  it('海鲜类建筑要有港口才有收入，金枪鱼船全场共用一次掷骰', () => {
    expect(settle([town(9), town(0, { sushi: 1 })], 0, 1).coins).toEqual([9, 0])
    expect(settle([town(9), town(0, { sushi: 1 }, ['harbor'])], 0, 1).coins).toEqual([6, 3])
    expect(settle([town(0, { mackerel: 2 }, ['harbor']), town(0, { mackerel: 1 })], 1, 8).coins).toEqual([6, 0])
    const s = game([town(0, {}, ['station']), town(0, { tuna: 2 }, ['harbor'])], {}, true)
    const { state, events } = go(s, { type: 'roll', dice: 2 }, randFor(6, 6, 2, 3))
    expect(events.find((e) => e.type === 'tuna')).toMatchObject({ dice: [2, 3], total: 5 })
    expect(state.towns[1]!.coins).toBe(10)
  })
  it('花店、食品仓库、出版社、税务局按官方效果结算', () => {
    expect(settle([town(0, { florist: 2, garden: 3 }), town(0)], 0, 6).coins[0]).toBe(6)
    expect(settle([town(0, { warehouse: 1, cafe: 2, pizza: 1 }), town(0)], 0, 13).coins[0]).toBe(6)
    expect(settle([town(0, { publisher: 1 }), town(9, { cafe: 1, bakery: 2 }), town(1, { store: 4 })], 0, 7).coins).toEqual([4, 6, 0])
    expect(settle([town(0, { tax: 1 }), town(9), town(11)], 0, 8).coins).toEqual([5, 9, 6])
  })
})

describe('骰子街：街景', () => {
  const built = (t: Town, harbor = false) => housesOf(t, harbor).filter((x) => x.built).map((x) => x.key)
  it('每买一张建筑街上多一栋，同一种买几张就有几栋；原来的房子还是那几栋', () => {
    const s = game([town(20, { wheat: 1, bakery: 1 }), town(0, { mine: 3 })], { phase: 'buy' }), before = built(s.towns[0]!)
    expect(before).toEqual(['wheat-0', 'bakery-0'])
    const after = built(go(s, { type: 'buy', card: 'bakery' }).state.towns[0]!)
    expect(after).toEqual([...before, 'bakery-1'])
  })
  it('地标没建成时只有影子，建成就亮起来；基础版四座，港口扩展六座', () => {
    const s = game([town(20), town(0)], { phase: 'buy' }), plan = housesOf(s.towns[0]!, false)
    expect(plan.map((x) => [x.key, x.built])).toEqual([['station', false], ['mall', false], ['park', false], ['radio', false]])
    expect(built(go(s, { type: 'build', mark: 'mall' }).state.towns[0]!)).toEqual(['mall'])
    expect(housesOf(town(0), true)).toHaveLength(6)
  })
})

describe('骰子街：AI', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) for (const n of [2, 3, 4]) {
    it(`${n} 人 ${level} 自对弈到结束，金币不为负`, () => {
      const check = (s: MachiState) => { for (const t of s.towns) expect(t.coins).toBeGreaterThanOrEqual(0) }
      playToEnd(engine, n, { seeds: 4, difficulty: level, check })
      playToEnd(engine, n, { seeds: 3, difficulty: level, options: { harbor: true }, check })
    })
  }
  it('大师明显强于轻松与普通', () => {
    expect(duel(['hard', 'easy'], 16)).toBeGreaterThanOrEqual(14)
    expect(duel(['normal', 'easy'], 16)).toBeGreaterThanOrEqual(13)
    expect(duel(['hard', 'normal'], 60)).toBeGreaterThanOrEqual(36)
  })
})

/** 双人对战若干局，轮换座位，返回第一位的胜场 */
function duel(levels: [Difficulty, Difficulty], games: number): number {
  let wins = 0
  for (let g = 1; g <= games; g++) {
    const rng = rngFrom(g * 31337)
    const me = g % 2
    let s = engine.init(seats(2), g, engine.defaultOptions, 0)
    while (!engine.result(s)) {
      const action = engine.ai(engine.view!(s, s.turn), s.turn, s.turn === me ? levels[0] : levels[1], rng)
      s = engine.reduce(s, s.turn, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
    }
    if (engine.result(s)!.winners.includes(me)) wins++
  }
  return wins
}
