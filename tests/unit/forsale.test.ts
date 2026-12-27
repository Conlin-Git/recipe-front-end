import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { HOUSE_ART } from '../../src/games/forsale/art'
import { worth } from '../../src/games/forsale/ai'
import { HOUSE_NAMES, tierOf } from '../../src/games/forsale/data'
import { engine } from '../../src/games/forsale/engine'
import { explain, summarize } from '../../src/games/forsale/explain'
import game from '../../src/games/forsale/index'
import { CHEQUES, chequesOf, coinsFor, type ForsaleAction, type ForsaleOptions, type ForsaleState, halfOf, HOUSES, lastSales, leaderOf, lotsLeft, removedOf, roundsOf, settleSale, sum, topBid, totalOf, unseenCheques } from '../../src/games/forsale/rules'
import { openPicks } from '../../src/games/shared/simultaneous'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1000 }
const reject = (s: ForsaleState, seat: number, action: unknown) => engine.validate(s, seat, action as ForsaleAction, ctx)
function act(s: ForsaleState, seat: Seat, action: ForsaleAction, now = ctx.now) {
  expect(reject(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, { ...ctx, now })
}
const bid = (amount: number): ForsaleAction => ({ type: 'bid', amount })
const pass: ForsaleAction = { type: 'pass' }
/** 摆一轮竞价：0 号先手 */
function auction(lots: number[], extra: Partial<ForsaleState> = {}): ForsaleState {
  const n = lots.length
  return { ...start(engine, n, {}, 3).state, lots, first: 0, turn: 0, bids: Array(n).fill(0), ...extra }
}
/** 摆一轮卖房 */
function market(houses: number[][], cheques: number[], extra: Partial<ForsaleState> = {}, options: Partial<ForsaleOptions> = {}): ForsaleState {
  const n = houses.length, base = start(engine, n, options, 5).state
  return { ...base, phase: 'sell', round: 1, lots: [], takers: [], houseDeck: [], housesLeft: 0, houses, cheques, picks: openPicks<number>(n), ...extra }
}
/** 按「座位, 动作」依次走完 */
function play(s: ForsaleState, steps: Array<[Seat, ForsaleAction]>) {
  let state = s, events: GameEvent[] = []
  for (const [seat, action] of steps) ({ state, events } = act(state, seat, action))
  return { state, events }
}
const choose = (s: ForsaleState, picks: number[]) => play(s, picks.map((house, seat) => [seat, { type: 'sell', house, round: s.round }]))
const known = (s: ForsaleState) => s.coins.map((c) => c!)

describe('牌库与开局', () => {
  it('30 套房产、30 张支票；没有 1 万的支票', () => {
    expect(HOUSES).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
    expect(CHEQUES).toHaveLength(30)
    expect(CHEQUES).not.toContain(1)
    for (const v of [0, 2, 3, 9, 15]) expect(CHEQUES.filter((c) => c === v)).toHaveLength(2)
    expect(sum(CHEQUES)).toBe(238)
  })
  it.each([[3, 6, 18, 8], [4, 2, 18, 7], [5, 0, 14, 6], [6, 0, 14, 5]])('%i 人局：各移除 %i 张、起始 %i 枚、每阶段 %i 轮', (n, removed, coins, rounds) => {
    expect([removedOf(n), coinsFor(n), roundsOf(n)]).toEqual([removed, coins, rounds])
    for (let seed = 1; seed < 12; seed++) {
      const { state: s } = start(engine, n, {}, seed)
      expect(s.coins).toEqual(Array(n).fill(coins))
      expect(s.lots).toHaveLength(n)
      expect(s.lots).toEqual([...s.lots].sort((a, b) => a - b))
      expect([s.housesLeft, s.chequesLeft]).toEqual([30 - removed - n, 30 - removed])
      expect([s.houseDeck.length, s.chequeDeck.length]).toEqual([s.housesLeft, s.chequesLeft])
      expect(new Set([...s.lots, ...s.houseDeck]).size).toBe(30 - removed)
      expect(engine.active(s)).toEqual([s.first])
    }
  })
  it('移除的牌随种子变化，先手也不固定', () => {
    const games = Array.from({ length: 30 }, (_, i) => start(engine, 3, {}, i + 1).state)
    expect(new Set(games.map((s) => [...s.lots, ...s.houseDeck].sort((a, b) => a - b).join())).size).toBeGreaterThan(25)
    expect(new Set(games.map((s) => s.first))).toEqual(new Set([0, 1, 2]))
  })
  it('实际打完的轮数与每人房产数一致', () => {
    for (const n of [3, 4, 5, 6]) {
      let buys = 0, sells = 0
      const [s] = playToEnd(engine, n, { seeds: 1, difficulty: 'easy', check: (state) => { if (state.phase === 'buy') buys = Math.max(buys, state.round); if (state.phase === 'sell') { sells = Math.max(sells, state.round); if (state.round === 1 && !state.picks.done.some(Boolean)) expect(state.houses.every((h) => h.length === roundsOf(n))).toBe(true) } } })
      expect([buys, sells]).toEqual([roundsOf(n), roundsOf(n)])
      expect(s!.sales.every((list) => list.length === roundsOf(n))).toBe(true)
    }
  })
  it('房规非法时退回不限时', () => {
    for (const limit of [15, -1, null, 'x', Number.NaN]) expect(start(engine, 3, { limit: limit as 0 }).state.options).toEqual({ limit: 0 })
    expect(start(engine, 3, { limit: 30 }).state.options.limit).toBe(30)
    expect(start(engine, 3, { limit: 60 }).state.options.limit).toBe(60)
  })
})

describe('买房', () => {
  it.each([[0, 0, 0], [1, 1, 0], [2, 1, 1], [3, 2, 1], [4, 2, 2], [7, 4, 3]])('出价 %i 后弃权：付 %i，拿回 %i', (mine, paid, back) => {
    expect(halfOf(mine)).toBe(paid)
    const s = auction([4, 11, 20], { bids: [mine, mine + 1, 0], turn: 0 })
    const { state, events } = act(s, 0, pass)
    expect(events[0]).toMatchObject({ type: 'pass', seat: 0, house: 4, bid: mine, paid, back })
    expect(state.coins[0]).toBe(18 - paid)
    expect(state.houses[0]).toEqual([4])
    expect(state.bids[0]).toBe(0)
    expect(lotsLeft(state)).toEqual([11, 20])
  })
  it('弃权的人依次拿走当前最低的，最后一人付全额拿最好的，并成为下一轮先手', () => {
    const s = auction([4, 11, 20, 27])
    const { state, events } = play(s, [[0, bid(1)], [1, bid(3)], [2, pass], [3, bid(4)], [0, pass], [1, pass]])
    expect(events.map((e) => e.type)).toEqual(['pass', 'win', 'lots'])
    expect(events[1]).toMatchObject({ seat: 3, house: 27, paid: 4 })
    expect(state.houses).toEqual([[11], [20], [4], [27]])
    expect(state.coins).toEqual([17, 16, 18, 14])
    expect(state).toMatchObject({ round: 2, first: 3, turn: 3, bids: [0, 0, 0, 0], takers: [], last: { lots: [4, 11, 20, 27], takers: [2, 0, 1, 3], paid: [1, 2, 0, 4] } })
  })
  it('一直没人出价：最后留下的人不花钱拿走最好的', () => {
    const { state } = play(auction([4, 11, 20]), [[0, pass], [1, pass]])
    expect(state.houses).toEqual([[4], [11], [20]])
    expect(state.coins).toEqual([18, 18, 18])
    expect(state.first).toBe(2)
  })
  it('轮转跳过已经弃权的人', () => {
    let s = auction([4, 11, 20, 27])
    s = play(s, [[0, bid(1)], [1, pass], [2, bid(2)], [3, bid(3)]]).state
    expect(engine.active(s)).toEqual([0])
    s = act(s, 0, bid(4)).state
    expect(engine.active(s)).toEqual([2])
    expect([topBid(s), leaderOf(s)]).toEqual([4, 0])
    expect(reject(s, 1, bid(9))).toContain('已经拿到')
  })
  it('出价必须是更高的整数，且不超过自己的硬币', () => {
    const s = auction([4, 11, 20], { bids: [0, 0, 5], coins: [7, 18, 18] })
    for (const amount of [5, 4, 0, -1, 5.5, Number.NaN, Infinity, '6', null]) expect(reject(s, 0, { type: 'bid', amount })).toBeTruthy()
    expect(reject(s, 0, bid(6))).toBeNull()
    expect(reject(s, 0, bid(7))).toBeNull()
    expect(reject(s, 0, bid(8))).toBe('你只有 7 枚硬币')
    expect(reject(s, 1, bid(6))).toBe('还没轮到你')
    expect(reject(auction([4, 11, 20]), 0, bid(0))).toBe('出价至少 1 枚')
  })
  it('硬币用完或不够加价的人只能弃权，AI 也会弃权', () => {
    for (const [coins, top] of [[0, 0], [5, 5], [3, 8]] as const) {
      const s = auction([1, 15, 30], { bids: [0, 0, top], coins: [coins, 18, 18] })
      for (let amount = 0; amount <= 20; amount++) expect(reject(s, 0, bid(amount))).toBeTruthy()
      expect(reject(s, 0, pass)).toBeNull()
      for (const level of ['easy', 'normal', 'hard'] as const) expect(engine.ai(engine.view!(s, 0), 0, level, rngFrom(1))).toEqual(pass)
    }
  })
  it('硬币守恒：花掉的等于每次付款之和，任何时候都不为负、出价不超过持有', () => {
    for (const n of [3, 4, 5, 6]) for (let seed = 1; seed <= 4; seed++) {
      const rng = rngFrom(seed * 97)
      let s = start(engine, n, {}, seed).state, spent = Array(n).fill(0) as number[]
      while (s.phase === 'buy') {
        const seat = s.turn, { state, events } = act(s, seat, engine.ai(engine.view!(s, seat), seat, seed % 2 ? 'normal' : 'easy', rng))
        for (const e of events) if (e.type === 'pass' || e.type === 'win') spent = spent.map((v, i) => (i === e.seat ? v + e.paid : v))
        s = state
        expect(known(s).map((c, i) => c + spent[i]!)).toEqual(Array(n).fill(coinsFor(n)))
        expect(known(s).every((c, i) => c >= 0 && c >= s.bids[i]!)).toBe(true)
      }
      const after = s.coins
      while (!engine.result(s)) { const seat = engine.active(s)[0]!; s = act(s, seat, { type: 'sell', house: s.houses[seat]![0]!, round: s.round }).state }
      expect(s.coins).toEqual(after)
    }
  })
  it('房产买完进入卖房阶段：翻出支票，全员暗选', () => {
    const s = auction([4, 11, 20], { houseDeck: [], housesLeft: 0, round: 8 })
    const { state, events } = play(s, [[0, pass], [1, pass]])
    expect(events.map((e) => e.type)).toEqual(['pass', 'win', 'stage', 'cheques'])
    expect(state).toMatchObject({ phase: 'sell', round: 1, dueAt: null })
    expect(state.cheques).toHaveLength(3)
    expect(engine.active(state)).toEqual([0, 1, 2])
    expect(reject(state, 0, pass)).toContain('房产已经卖完')
  })
})

describe('卖房', () => {
  it('房产从高到低领走从高到低的支票', () => {
    expect(settleSale([5, 30, 12, 21], [0, 15, 7, 9])).toEqual([{ seat: 1, house: 30, cheque: 15 }, { seat: 3, house: 21, cheque: 9 }, { seat: 2, house: 12, cheque: 7 }, { seat: 0, house: 5, cheque: 0 }])
    const { state, events } = choose(market([[5, 8], [2, 30], [12, 13]], [3, 9, 14]), [8, 2, 12])
    expect(events.map((e) => e.type)).toEqual(['pick', 'reveal', 'cheques'])
    expect(state.sales).toEqual([[{ house: 8, cheque: 9 }], [{ house: 2, cheque: 3 }], [{ house: 12, cheque: 14 }]])
    expect(state.houses).toEqual([[5], [30], [13]])
    expect(lastSales(state).map((x) => x.seat)).toEqual([2, 0, 1])
    expect(state.round).toBe(2)
  })
  it('同额支票：配对仍按房产高低，两人领到一样多', () => {
    const { state } = choose(market([[5, 8], [2, 30], [12, 13]], [6, 11, 11]), [5, 30, 12])
    expect(state.sales.map((x) => x[0]!.cheque)).toEqual([6, 11, 11])
    const zero = choose(market([[5, 8], [2, 30], [12, 13]], [0, 0, 4]), [5, 2, 12]).state
    expect(zero.sales.map((x) => x[0]!.cheque)).toEqual([0, 0, 4])
  })
  it('全员选好之前可以换，选好的人不算在待行动里', () => {
    let s = market([[5, 8], [2, 30], [12, 13]], [3, 9, 14])
    s = act(s, 0, { type: 'sell', house: 5, round: 1 }).state
    expect(engine.active(s)).toEqual([1, 2])
    expect(reject(s, 0, { type: 'sell', house: 5, round: 1 })).toBe('已经选了这一套')
    const changed = act(s, 0, { type: 'sell', house: 8, round: 1 })
    expect(changed.events).toEqual([{ type: 'pick', seat: 0, again: true }])
    s = play(changed.state, [[1, { type: 'sell', house: 2, round: 1 }], [2, { type: 'sell', house: 12, round: 1 }]]).state
    expect(s.sales[0]).toEqual([{ house: 8, cheque: 9 }])
  })
  it('揭晓之后才到的旧选择会被挡住，不会算进下一轮', () => {
    const s = choose(market([[5, 8], [2, 30], [12, 13]], [3, 9, 14]), [5, 2, 12]).state
    expect(reject(s, 0, { type: 'sell', house: 8, round: 1 })).toContain('已经揭晓')
    expect(reject(s, 0, { type: 'sell', house: 5, round: 2 })).toBe('这套房产不在你手里')
    expect(reject(s, 0, { type: 'sell', house: 8, round: 2 })).toBeNull()
  })
  it('还没露面的支票：全部减去已兑走和场上的', () => {
    const s = choose(market([[5, 8], [2, 30], [12, 13]], [3, 9, 14], { chequeDeck: [1, 2, 3], chequesLeft: 3 }), [5, 2, 12]).state
    expect(unseenCheques({ ...s, cheques: [2, 15, 15] })).toHaveLength(24)
    expect(unseenCheques({ ...s, cheques: [2, 15, 15] })).not.toContain(15)
  })
})

describe('限时', () => {
  it('不限时没有截止；限时只管卖房', () => {
    expect(engine.deadline!(market([[5], [2], [12]], [3, 9, 14]))).toBeNull()
    expect(engine.deadline!(start(engine, 3, { limit: 30 }).state)).toBeNull()
  })
  it('进入卖房和每次揭晓后重新计时，留出动画时间', () => {
    for (const limit of [30, 60] as const) {
      const s: ForsaleState = { ...auction([4, 11, 20], { houseDeck: [], housesLeft: 0 }), options: { limit } }
      const opened = play(s, [[0, pass], [1, pass]]).state
      expect(opened.dueAt! - ctx.now).toBeGreaterThanOrEqual(limit * 1000)
      expect(opened.dueAt! - ctx.now).toBeLessThan(limit * 1000 + 8000)
    }
  })
  it('到点依次替没选的人出编号最小的，已经选好的不动，最后照常结算', () => {
    let s = market([[5, 8], [2, 30], [12, 13]], [3, 9, 14], { dueAt: 5000 }, { limit: 30 })
    s = act(s, 1, { type: 'sell', house: 30, round: 1 }).state
    const auto: Array<[Seat, number]> = []
    while (s.round === 1) {
      const due = engine.deadline!(s)!
      expect(due.at).toBe(5000)
      auto.push([due.seat, (due.action as { house: number }).house])
      s = act(s, due.seat, due.action, 5100).state
    }
    expect(auto).toEqual([[0, 5], [2, 12]])
    expect(s.sales.map((x) => x[0]!.house)).toEqual([5, 30, 12])
    expect(s.dueAt).toBeGreaterThan(5100 + 30_000)
  })
  it('谁都不动也能靠限时打完整个卖房阶段', () => {
    let s = market([[5, 8], [2, 30], [12, 13]], [3, 9, 14], { dueAt: 1, chequeDeck: [2, 4, 6], chequesLeft: 3 }, { limit: 60 })
    for (let i = 0; i < 6; i++) { const due = engine.deadline!(s)!; s = act(s, due.seat, due.action, due.at).state }
    expect(engine.result(s)).not.toBeNull()
    expect(engine.deadline!(s)).toBeNull()
  })
})

describe('终局', () => {
  /** 只剩最后一轮的局面：已有支票 earned、硬币 coins，最后各出一套换 cheques */
  const finale = (earned: number[], coins: number[], cheques = [2, 3, 4]) => choose(market([[1], [2], [3]], cheques, { chequeDeck: [], chequesLeft: 0, coins, sales: earned.map((cheque, i) => [{ house: 20 + i, cheque }]) }), [1, 2, 3]).state
  it('支票加剩余硬币最高者获胜', () => {
    const s = finale([10, 12, 5], [0, 1, 9])
    expect(engine.result(s)).toMatchObject({ winners: [2], scores: [12, 16, 18] })
    expect(engine.active(s)).toEqual([])
    expect(reject(s, 0, pass)).toBe('对局已经结束')
  })
  it('总额相同比剩余硬币，再相同并列', () => {
    expect(engine.result(finale([10, 7, 0], [3, 5, 1]))).toMatchObject({ winners: [1], scores: [15, 15, 5] })
    const tie = engine.result(finale([10, 9, 0], [3, 3, 1]))!
    expect(tie).toMatchObject({ winners: [0, 1], scores: [15, 15, 5] })
    expect(tie.reason).toContain('并列')
  })
  it('三人全平时三人并列', () => {
    expect(engine.result(finale([10, 9, 8], [3, 3, 3]))!.winners).toEqual([0, 1, 2])
  })
  it('得分构成相加等于总分；买房花费只作参考', () => {
    for (const n of [3, 4, 5, 6]) for (const s of playToEnd(engine, n, { seeds: 3 })) {
      const { scores } = engine.result(s)!, { breakdown } = summarize(s)
      expect(breakdown!.map((row) => [row.label, !!row.plain])).toEqual([['支票合计', false], ['剩余硬币', false], ['买房花费', true]])
      expect(scores).toEqual(scores!.map((_, i) => sum(breakdown!.filter((row) => !row.plain).map((row) => row.values[i]!))))
      expect(breakdown![2]!.values).toEqual(known(s).map((c) => coinsFor(n) - c))
      expect(scores!.map((_, i) => engine.score!(s, i))).toEqual(scores)
      // 用上的支票全部发完
      expect(s.sales.flat()).toHaveLength(30 - removedOf(n))
    }
  })
})

describe('隐藏信息', () => {
  it('每个座位和观战者都看不到别人的硬币、暗选和牌堆', () => {
    for (const n of [3, 6]) {
      const rng = rngFrom(n)
      let s = start(engine, n, { limit: 30 }, n * 5).state
      while (!engine.result(s)) {
        // 把秘密换成一眼能认出来的数，再查整份 JSON
        const marked: ForsaleState = {
          ...s, coins: s.coins.map((_, i) => 7000 + i), houseDeck: s.houseDeck.map((_, i) => 8000 + i), chequeDeck: s.chequeDeck.map((_, i) => 8500 + i),
          picks: { ...s.picks, value: s.picks.value.map((v, i) => (v === null ? null : 9000 + i)) },
        }
        for (const seat of [null, ...seats(n).map((p) => p.seat)]) {
          const view = engine.view!(marked, seat), text = JSON.stringify(view)
          for (let i = 0; i < n; i++) if (i !== seat) { expect(text).not.toContain(String(7000 + i)); expect(text).not.toContain(String(9000 + i)) }
          expect(text).not.toMatch(/8[05]\d\d/)
          expect(view.coins.map((c) => c === null)).toEqual(s.coins.map((_, i) => i !== seat))
          expect([view.housesLeft, view.chequesLeft, view.picks.done]).toEqual([s.housesLeft, s.chequesLeft, s.picks.done])
          for (let i = 0; i < n; i++) expect(engine.score!(view, i)).toBe(chequesOf(s, i))
        }
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, 'easy', rng), { state, events } = act(s, seat, action)
        // 揭晓前的事件只说谁选好了
        for (const e of events) if (e.type === 'pick') expect(Object.keys(e).sort()).toEqual(['again', 'seat', 'type'])
        for (const viewer of [null, 0, 1, 2]) {
          const text = JSON.stringify(engine.viewEvents ? engine.viewEvents(events, viewer, state) : events)
          expect(text).not.toContain('coins')
          if (events.length === 1 && action.type === 'sell') expect(text).not.toContain(`${action.house}`.padStart(2, '"'))
        }
        s = state
      }
      // 终局公开
      expect(engine.view!(s, null).coins).toEqual(s.coins)
    }
  })
  it('校验的提示只在自己出价过高时提到自己的硬币', () => {
    const s = auction([4, 11, 20], { coins: [7, 13, 11] })
    expect(reject(s, 0, bid(14))).not.toMatch(/13|11/)
  })
})

describe('健壮性', () => {
  const junk: unknown[] = [null, undefined, 0, '', 'pass', [], {}, { type: null }, { type: 'bid' }, { type: 'bid', amount: '3' }, { type: 'bid', amount: 1.5 }, { type: 'bid', amount: [3] }, { type: 'bid', amount: 1e9 }, { type: 'sell' }, { type: 'sell', house: null, round: 1 }, { type: 'sell', house: 1.5, round: 1 }, { type: 'sell', house: 99, round: 1 }, { type: 'sell', house: [5], round: 1 }, { type: 'sell', house: 5 }, { type: 'sell', house: 5, round: '1' }, { type: 'constructor' }]
  it('畸形动作给中文原因，不抛错', () => {
    const over = playToEnd(engine, 3, { seeds: 1, difficulty: 'easy' })[0]!
    for (const s of [auction([4, 11, 20]), market([[5, 8], [2, 30], [12, 13]], [3, 9, 14]), over]) for (const action of junk) expect(reject(s, 0, action), JSON.stringify(action)).toMatch(/[\u4e00-\u9fa5]/)
    for (const seat of [-1, 3, 0.5, Number.NaN]) expect(reject(auction([4, 11, 20]), seat, pass)).toBe('你不在这局里')
  })
  it.each([3, 4, 5, 6])('%i 人局三档难度都能打完；解说和脱敏解说没有空值', (n) => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed <= (difficulty === 'hard' ? 2 : 6); seed++) {
      let before: ForsaleState | null = null
      playToEnd(engine, n, { seeds: 1, seedFrom: seed, difficulty, options: { limit: n % 2 ? 30 : 0 }, check: (state, action) => {
        if (before) {
          const seat = action.type === 'sell' ? before.houses.findIndex((h) => h.includes(action.house)) : before.turn
          for (const s of [before, engine.view!(before, seat), engine.view!(before, null), engine.view!(before, (seat + 1) % n)]) {
            const e = explain(s, seat, action), text = `${e.text}${e.why ?? ''}${(e.targets ?? []).join()}`
            expect(text).not.toMatch(/undefined|NaN|null|Infinity/)
            expect(e.targets?.length).toBeGreaterThan(0)
          }
        }
        before = state
      } })
    }
  })
  it('30 套房产都有名字和插画，互不相同；档次递增，估值递增', () => {
    expect(new Set(HOUSE_NAMES).size).toBe(30)
    expect(new Set(HOUSE_ART.map((h) => h.art)).size).toBe(30)
    for (const h of HOUSE_ART) expect(h.art).not.toMatch(/undefined|NaN/)
    expect([1, 6, 7, 18, 25, 30].map(tierOf)).toEqual([0, 0, 1, 2, 4, 4])
    for (let h = 2; h <= 30; h++) expect(worth(h)).toBeGreaterThan(worth(h - 1))
  })
  it('模块齐全：选项与引擎默认值对得上，AI 等结算动画', () => {
    expect(game.options.map((o) => o.key)).toEqual([...Object.keys(engine.defaultOptions), 'xExitVoucher', 'xMidSale'])
    expect(game.guide.tour).toHaveLength(3)
    const s = market([[5, 8], [2, 30], [12, 13]], [3, 9, 14])
    expect(game.aiDelay({ ...s, picks: { ...s.picks, done: [true, false, false] } })).toBe(120)
    expect(game.aiDelay({ ...s, round: 2 })).toBeGreaterThan(2000)
    expect(totalOf(s, 0)).toBe(18)
  })
})

describe('AI', () => {
  /** 一名 hero 对一桌 foe，轮换座位，返回胜率（并列平分） */
  function winRate(hero: Difficulty, foe: Difficulty, n: number, games: number) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const me = g % n, rng = rngFrom(g * 7919 + 13)
      let s = start(engine, n, {}, g + 1).state
      while (!engine.result(s)) { const seat = engine.active(s)[0]!; s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, seat === me ? hero : foe, rng), ctx).state }
      const { winners } = engine.result(s)!
      if (winners.includes(me)) wins += 1 / winners.length
    }
    return wins / games
  }
  it('大师明显强过普通和轻松，普通明显强过轻松', () => {
    expect(winRate('hard', 'easy', 4, 40)).toBeGreaterThan(0.5)
    expect(winRate('hard', 'normal', 4, 40)).toBeGreaterThan(0.42)
    expect(winRate('normal', 'easy', 4, 120)).toBeGreaterThan(0.6)
  }, 20_000)
  it('差距大的房产才加价：高低几乎一样时直接弃权', () => {
    for (const level of ['normal', 'hard'] as const) {
      let flat = 0, steep = 0
      for (let seed = 1; seed <= 12; seed++) {
        const at = (lots: number[]) => engine.ai(engine.view!(auction(lots, { bids: [0, 3, 0] }), 0), 0, level, rngFrom(seed)).type === 'bid'
        if (at([14, 15, 16])) flat++
        if (at([2, 3, 30])) steep++
      }
      expect(flat).toBeLessThanOrEqual(1)
      expect(steep).toBeGreaterThanOrEqual(9)
    }
  })
  it('支票差价大时出好房，差价小时出便宜房', () => {
    const hands = [[3, 9, 16, 22, 29], [4, 10, 15, 21, 27], [2, 8, 17, 23, 28]]
    for (const level of ['normal', 'hard'] as const) {
      const average = (cheques: number[]) => sum(Array.from({ length: 12 }, (_, i) => (engine.ai(engine.view!(market(hands, cheques, { chequesLeft: 12 }), 0), 0, level, rngFrom(i + 1)) as { house: number }).house)) / 12
      expect(average([0, 2, 15])).toBeGreaterThan(average([7, 7, 8]) + 8)
    }
  })
  it('大师单步很快', () => {
    const s = start(engine, 6, {}, 9).state, deck = market(Array.from({ length: 3 }, (_, i) => HOUSES.filter((h) => h % 3 === i).slice(0, 8)), [0, 8, 15], { chequesLeft: 21 })
    engine.ai(engine.view!(s, s.turn), s.turn, 'hard', rngFrom(1))
    const from = performance.now()
    for (let i = 0; i < 5; i++) { engine.ai(engine.view!(s, s.turn), s.turn, 'hard', rngFrom(i)); engine.ai(engine.view!(deck, 0), 0, 'hard', rngFrom(i)) }
    expect((performance.now() - from) / 10).toBeLessThan(300)
  })
})
