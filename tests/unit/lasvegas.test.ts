import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { engine } from '../../src/games/lasvegas/engine'
import { explain } from '../../src/games/lasvegas/explain'
import lasvegas from '../../src/games/lasvegas/index'
import { BILL_COUNT, BILLS, cash, neutralEach, passBlock, settleCasino, standing, sum, type CasinoState, type LvAction, type LvState } from '../../src/games/lasvegas/rules'
import { settleMs, SETTLE_LIMIT } from '../../src/games/lasvegas/timing'
import { playToEnd, seats, start } from './helpers'

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
const bills = (s: LvState) => [...s.deck, ...s.discard, ...s.casinos.flatMap((c) => c.bills), ...s.wallets.flat()]
const FULL = BILLS.flatMap(([value, count]) => Array<number>(count).fill(value))
const sorted = (list: number[]) => [...list].sort((a, b) => a - b)
const why = (s: LvState, action: unknown, seat = s.turn) => engine.validate(s, seat, action as LvAction, { rand: 1, now: 0 })
const go = (s: LvState, action: LvAction, rand = 1) => {
  expect(why(s, action)).toBeNull()
  return engine.reduce(s, s.turn, action, { rand, now: 0 })
}
/** 摆一个局面：没写的赌场是空的，钞票从牌堆里取走，保持 54 张 */
function table(n: number, casinos: Record<number, CasinoState>, patch: Partial<LvState> = {}): LvState {
  const s = structuredClone(start(engine, n).state)
  s.deck.push(...s.casinos.flatMap((c) => c.bills))
  s.casinos = s.casinos.map((_, i) => casinos[i + 1] ?? { bills: [], dice: Array<number>(n + 1).fill(0) })
  for (const { bills: taken } of s.casinos) for (const b of taken) s.deck.splice(s.deck.indexOf(b), 1)
  s.hands = s.hands.map(() => ({ own: 0, neutral: 0 }))
  s.deckLeft = s.deck.length
  return { ...s, ...patch }
}
/** 最后一颗骰子押到 face：只剩 seat 手上这一颗，押完立即结算 */
function lastDie(s: LvState, seat: number, face: number, neutral = false) {
  s.turn = seat
  s.phase = 'place'
  s.hands[seat] = { own: neutral ? 0 : 1, neutral: neutral ? 1 : 0 }
  s.roll = { own: neutral ? [] : [face], neutral: neutral ? [face] : [] }
  return go(s, { type: 'place', face })
}

describe('拉斯维加斯：开局', () => {
  it('54 张钞票，六座赌场各不少于 5 万，面额从大到小', () => {
    expect(FULL).toHaveLength(BILL_COUNT)
    for (const n of [2, 3, 4, 5]) for (let seed = 1; seed <= 20; seed++) {
      const { state: s } = start(engine, n, {}, seed)
      expect(sorted(bills(s))).toEqual(FULL)
      expect(s.casinos).toHaveLength(6)
      for (const c of s.casinos) {
        expect(sum(c.bills)).toBeGreaterThanOrEqual(5)
        expect(c.bills).toEqual([...c.bills].sort((a, b) => b - a))
        expect(c.dice).toEqual(Array(n + 1).fill(0))
      }
      expect(s.deckLeft).toBe(s.deck.length)
    }
  })
  it('翻到够 5 万就停：去掉最后翻出的那张一定不够', () => {
    const s = start(engine, 3).state
    for (const c of s.casinos) expect(c.bills.some((b) => sum(c.bills) - b < 5)).toBe(true)
  })
  it('搅局骰：两人每人 4 颗，三四人每人 2 颗，五人或关掉房规时没有', () => {
    expect([2, 3, 4, 5].map((n) => neutralEach(n, true))).toEqual([4, 2, 2, 0])
    expect([2, 3, 4, 5].map((n) => start(engine, n).state.hands[0])).toEqual([4, 2, 2, 0].map((neutral) => ({ own: 8, neutral })))
    expect(start(engine, 2, { neutral: false }).state.hands).toEqual(Array(2).fill({ own: 8, neutral: 0 }))
  })
})

describe('拉斯维加斯：回合', () => {
  it('掷出手上全部骰子，结果只由随机数决定', () => {
    const s = start(engine, 2).state
    const a = go(s, { type: 'roll' }, 7).state
    expect([a.roll!.own.length, a.roll!.neutral.length, a.phase, a.turn]).toEqual([8, 4, 'place', s.turn])
    expect(go(s, { type: 'roll' }, 7).state).toEqual(a)
    expect(go(s, { type: 'roll' }, 8).state.roll).not.toEqual(a.roll)
    expect(why(a, { type: 'roll' })).toContain('已经掷过')
    expect(why(s, { type: 'place', face: 1 })).toContain('先掷骰子')
  })
  it('选中的点数整组押下，搅局骰一起走，没掷出的点数不能押', () => {
    const s = { ...start(engine, 2).state, phase: 'place' as const, roll: { own: [3, 3, 5, 1, 1, 1, 6, 5], neutral: [3, 5, 5, 5] } }
    expect(why(s, { type: 'place', face: 2 })).toContain('没有掷出 2 点')
    const { state, events } = go(s, { type: 'place', face: 5 })
    expect(state.casinos[4]!.dice).toEqual(s.turn === 0 ? [2, 0, 3] : [0, 2, 3])
    expect(state.hands[s.turn]).toEqual({ own: 6, neutral: 1 })
    expect([state.phase, state.roll, state.turn]).toEqual(['roll', null, 1 - s.turn])
    expect(events).toEqual([{ type: 'place', seat: s.turn, face: 5, own: 2, neutral: 3 }])
  })
  it('只掷出搅局骰的点数也能选', () => {
    const s = { ...start(engine, 2).state, phase: 'place' as const, roll: { own: [1, 1, 1, 1, 1, 1, 1, 1], neutral: [4, 1, 1, 1] } }
    const { state } = go(s, { type: 'place', face: 4 })
    expect(state.casinos[3]!.dice).toEqual([0, 0, 1])
    expect(state.hands[s.turn]).toEqual({ own: 8, neutral: 3 })
  })
  it('骰子押完的人被跳过', () => {
    const s = table(3, {}, { turn: 0, phase: 'place', roll: { own: [2], neutral: [] } })
    s.hands = [{ own: 3, neutral: 0 }, { own: 0, neutral: 0 }, { own: 1, neutral: 0 }]
    const a = go(s, { type: 'place', face: 2 }).state
    expect(a.turn).toBe(2)
    a.hands[2] = { own: 0, neutral: 0 }
    a.hands[0] = { own: 2, neutral: 0 }
    const b = go({ ...a, turn: 0, phase: 'place', roll: { own: [4, 6], neutral: [] } }, { type: 'place', face: 4 }).state
    expect([b.turn, b.round]).toEqual([0, 1])
  })
  it('起始玩家每轮顺延一位，打满四轮结束', () => {
    let s = start(engine, 3, {}, 5).state
    const firsts = [s.first]
    const rng = rngFrom(9)
    while (!engine.result(s)) {
      const round = s.round
      s = engine.reduce(s, s.turn, engine.ai(s, s.turn, 'easy', rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      if (s.round !== round) { firsts.push(s.first); expect([s.turn, s.hands[0]!.own]).toEqual([s.first, 8]) }
    }
    expect(firsts).toEqual([0, 1, 2, 3].map((i) => (firsts[0]! + i) % 3))
    expect([s.round, s.income.length]).toEqual([4, 4])
    expect(why(s, { type: 'roll' }, 0)).toBe('对局已经结束')
  })
})

describe('拉斯维加斯：结算', () => {
  it('两人平手抵消，骰子更少的第三人拿走最大面额', () => {
    const s = table(3, { 6: { bills: [9, 2], dice: [2, 1, 1, 0] } })
    const { state, events } = lastDie(s, 1, 6)
    expect(state.wallets).toEqual([[], [], [9]])
    expect(state.income).toEqual([[0, 0, 9]])
    const result = events.find((e) => e.type === 'settle')!.casinos[5]
    expect(result).toEqual({ bills: [9, 2], dice: [2, 2, 1, 0], tied: [0, 1], pays: [{ party: 2, bill: 9 }], back: [2] })
    expect(state.deck.at(-1)).toBe(2)
  })
  it('三方平手全部出局，剩下的人照样拿钱', () => {
    expect(settleCasino({ bills: [8, 5, 1], dice: [3, 3, 3, 1, 0] })).toEqual({ bills: [8, 5, 1], dice: [3, 3, 3, 1, 0], tied: [0, 1, 2], pays: [{ party: 3, bill: 8 }], back: [5, 1] })
  })
  it('两组平手互不影响：3-3-1-1-2 只有 2 颗的人拿钱', () => {
    expect(standing([3, 1, 3, 2, 1, 0], [7, 4])).toEqual({ tied: [0, 1, 2, 4], order: [3], takes: [3, null] })
  })
  it('按数量从多到少依次拿最大、次大……人多钱少时后面的人拿不到', () => {
    expect(settleCasino({ bills: [6, 3], dice: [1, 4, 2, 0] }).pays).toEqual([{ party: 1, bill: 6 }, { party: 2, bill: 3 }])
  })
  it('全部抵消时，钞票按顺序回到牌堆底', () => {
    const s = table(2, { 2: { bills: [7, 1], dice: [1, 0, 0] }, 4: { bills: [6], dice: [0, 0, 0] } }, { round: 4 })
    const deck = [...s.deck]
    const { state } = lastDie(s, 1, 2)
    expect(state.wallets).toEqual([[], []])
    expect(state.deck).toEqual([...deck, 7, 1, 6])
    expect(state.last!.casinos[1]!.tied).toEqual([0, 1])
    expect(engine.result(state)).toMatchObject({ winners: [0, 1], scores: [2, 2] }) // 各剩 2 枚筹码
  })
  it('搅局骰参与抵消，让持平的玩家出局', () => {
    const s = table(2, { 3: { bills: [9], dice: [2, 1, 1] } }, { round: 4 })
    const { state } = lastDie(s, 0, 3, true)
    // 红 2、蓝 1、白 2：红白抵消，蓝拿 9 万
    expect(state.wallets).toEqual([[], [9]])
  })
  it('搅局骰赢到的钞票直接弃掉，不进任何人的口袋，也不回牌堆', () => {
    const s = table(2, { 3: { bills: [9, 4, 1], dice: [2, 1, 2] } }, { round: 4 })
    const deck = [...s.deck]
    const { state } = lastDie(s, 0, 3, true)
    expect(state.discard).toEqual([9])
    expect(state.wallets).toEqual([[4], [1]])
    expect(state.deck).toEqual(deck)
    expect(sorted(bills(state))).toEqual(FULL)
  })
  it('最不利的牌序也发得满四轮：每座赌场都凑得到 5 万', () => {
    for (const order of [sorted(FULL), sorted(FULL).reverse()]) {
      const s = structuredClone(start(engine, 5).state)
      // 六座赌场里全是玩家独占，没有一张钞票回牌堆
      s.deck = order
      s.casinos = s.casinos.map(() => ({ bills: [], dice: [0, 0, 0, 0, 0, 0] }))
      s.hands = s.hands.map(() => ({ own: 0, neutral: 0 }))
      let state = lastDie(s, 0, 1).state
      // 第一轮已在上面空过，这里再把后三轮的钞票全部拿走
      for (let round = 2; round <= 4; round++) {
        for (const c of state.casinos) expect(sum(c.bills)).toBeGreaterThanOrEqual(5)
        const rich = structuredClone(state)
        rich.hands = rich.hands.map(() => ({ own: 0, neutral: 0 }))
        rich.casinos = rich.casinos.map((c) => ({ ...c, dice: [5, 4, 3, 2, 1, 0] }))
        state = lastDie(rich, 0, 1).state
      }
      expect(engine.result(state)).not.toBeNull()
    }
  })
  it('同额比张数，再相同则并列', () => {
    const end = (wallets: number[][], chips: number[] = []) => engine.result({ ...table(3, {}), phase: 'over', wallets, chips })!
    expect(end([[9], [5, 4], [8]])).toMatchObject({ winners: [1], scores: [9, 9, 8] })
    expect(end([[9], [5, 4], [8]]).reason).toContain('张数')
    expect(end([[6, 3], [5, 4], [8]]).winners).toEqual([0, 1])
    expect(end([[9, 9], [5, 4], [8]])).toMatchObject({ winners: [0], reason: expect.stringContaining('18 万') })
    // 剩余筹码算钱、不算钞票张数
    expect(end([[9], [5, 4], [8]], [0, 0, 2])).toMatchObject({ winners: [2], scores: [9, 9, 10] })
    expect(end([[9], [5, 3], [8]], [0, 1, 0])).toMatchObject({ winners: [1], scores: [9, 9, 8] })
  })
})

describe('拉斯维加斯：完整对局', () => {
  for (const n of [2, 3, 4, 5]) for (const difficulty of LEVELS) it(`${n} 人 ${difficulty}：钞票守恒 54 张，赌场发足 5 万，解说与得分构成正确`, () => {
    let prev: LvState | null = null
    const finals = playToEnd(engine, n, {
      seeds: difficulty === 'hard' ? 2 : 6, difficulty,
      check: (s, action) => {
        expect(sorted(bills(s))).toEqual(FULL)
        expect(s.deckLeft).toBe(s.deck.length)
        if (s.phase !== 'over') for (const c of s.casinos) expect(sum(c.bills)).toBeGreaterThanOrEqual(5)
        if (prev && prev.phase !== 'over') for (const seen of [prev, engine.view!(prev, prev.turn), engine.view!(prev, null)]) {
          const e = explain(seen, prev.turn, action)
          expect(`${e.text}${e.why ?? ''}${JSON.stringify(e.targets)}`).not.toMatch(/undefined|NaN|null/)
          expect(e.text.length).toBeGreaterThan(3)
        }
        prev = s
      },
    })
    for (const s of finals) {
      const { scores } = engine.result(s)!
      const rows = lasvegas.summarize(s).breakdown!
      expect(rows.filter((r) => !r.plain).map((r) => r.label).slice(4)).toEqual(['剩余筹码（万）'])
      expect(scores!.map((_, i) => sum(rows.filter((r) => !r.plain).map((r) => r.values[i]!)))).toEqual(scores)
      expect(scores!.map((v, i) => engine.score!(s, i) === `${v} 万`)).not.toContain(false)
    }
  })
  it('关掉搅局骰也能打完，中立方始终没有骰子', () => {
    for (const s of playToEnd(engine, 2, { seeds: 3, options: { neutral: false }, check: (x) => { for (const c of x.casinos) expect(c.dice[2]).toBe(0) } })) expect(s.discard).toEqual([])
  })
  it('牌堆内容不下发：任何座位和观战者只看得到剩余张数', () => {
    const s = go(start(engine, 3).state, { type: 'roll' }).state
    for (const seat of [0, 1, 2, null]) {
      const view = engine.view!(s, seat)
      expect(view.deck).toEqual([])
      expect(view.deckLeft).toBe(s.deck.length)
      expect(JSON.stringify(view)).not.toContain(s.deck.slice(0, 6).join(','))
    }
    expect(s.deck.length).toBeGreaterThan(20)
    const settled = lastDie(table(2, { 1: { bills: [9], dice: [0, 0, 0] } }), 0, 1)
    expect(JSON.stringify(settled.events)).not.toContain(settled.state.deck.slice(0, 6).join(','))
  })
  it('AI 只看脱敏视图，局面不同的牌堆给出同样的选择', () => {
    const s = go(start(engine, 3).state, { type: 'roll' }, 3).state
    const other = { ...s, deck: [...s.deck].reverse() }
    for (const level of LEVELS) expect(engine.ai(engine.view!(s, s.turn), s.turn, level, rngFrom(4))).toEqual(engine.ai(engine.view!(other, s.turn), s.turn, level, rngFrom(4)))
  })
  it('挡住格式错误的动作', () => {
    const s = start(engine, 2).state, placing = go(s, { type: 'roll' }).state
    for (const a of [null, undefined, 1, 'roll', [], {}, { type: 'x' }, { type: 'place' }]) for (const state of [s, placing]) expect(typeof why(state, a)).toBe('string')
    for (const face of [null, undefined, 0, 7, -1, 1.5, NaN, Infinity, '1', [1], {}]) expect(typeof why(placing, { type: 'place', face })).toBe('string')
    expect(why(s, { type: 'roll' }, 1 - s.turn)).toBe('还没轮到你')
    for (const seat of [-1, 2, 0.5]) expect(typeof why(s, { type: 'roll' }, seat)).toBe('string')
  })
  it('结算演出有时间上限，AI 等演出放完才开新一轮', () => {
    for (const s of playToEnd(engine, 4, { seeds: 4 })) expect(settleMs(s.last!.casinos)).toBeLessThanOrEqual(SETTLE_LIMIT)
    const s = lastDie(table(2, { 1: { bills: [9], dice: [0, 0, 0] } }), 0, 1).state
    expect(lasvegas.aiDelay(s)).toBeGreaterThan(settleMs(s.last!.casinos))
    expect(lasvegas.aiDelay(start(engine, 2).state)).toBeLessThan(1000)
  })
})

describe('拉斯维加斯：筹码跳过', () => {
  const hands = (...own: number[]) => own.map((n) => ({ own: n, neutral: 0 }))
  it('掷骰前后都能跳过：扣一枚，骰子一颗不少，赌场不变，轮到下一位还有骰子的人', () => {
    for (const patch of [{ phase: 'roll' as const, roll: null }, { phase: 'place' as const, roll: { own: [2, 5, 5], neutral: [] } }]) {
      const s = table(3, {}, { turn: 0, hands: hands(3, 0, 1), ...patch })
      const { state, events } = go(s, { type: 'pass' })
      expect([state.chips, state.hands, state.turn, state.phase, state.roll, state.passStreak]).toEqual([[1, 2, 2], s.hands, 2, 'roll', null, 1])
      expect(state.casinos).toEqual(s.casinos)
      expect(events).toEqual([{ type: 'pass', seat: 0 }])
    }
  })
  it('筹码用完、只剩自己有骰子、其他人刚跳过一圈时必须押；有人押下后重新计', () => {
    const at = (patch: Partial<LvState>) => why(table(3, {}, { turn: 0, hands: hands(3, 2, 1), ...patch }), { type: 'pass' })
    expect(at({ chips: [0, 2, 2] })).toContain('用完')
    expect(at({ hands: hands(3, 0, 0) })).toContain('只剩你')
    expect(at({ passStreak: 2 })).toContain('都跳过了')
    expect(at({ passStreak: 1 })).toBeNull()
    expect(at({ hands: hands(3, 0, 1), passStreak: 1 })).toContain('都跳过了')
    let s = table(2, {}, { turn: 0, hands: hands(3, 3) })
    s = go(s, { type: 'pass' }).state
    expect(why(s, { type: 'pass' })).toContain('都跳过了')
    const rolledState = go(s, { type: 'roll' }).state
    s = go(rolledState, { type: 'place', face: rolledState.roll!.own[0]! }).state
    expect([s.passStreak, why(s, { type: 'pass' })]).toEqual([0, null])
  })
  it('关掉房规退回经典版：没有筹码、不能跳过、得分只看钞票', () => {
    const s = start(engine, 3, { chips: false }).state
    expect([s.chips, why(s, { type: 'pass' }), cash(s, 0)]).toEqual([[], '这局没有开启筹码跳过', 0])
    for (const x of playToEnd(engine, 3, { seeds: 3, options: { chips: false } })) {
      expect(engine.result(x)!.scores).toEqual(x.wallets.map(sum))
      expect(lasvegas.summarize(x).breakdown!.some((r) => r.label.includes('筹码'))).toBe(false)
    }
  })
  it('更新前就开着的对局没有这两项：照常打完，按没有筹码算', () => {
    const { chips: _c, passStreak: _p, ...old } = start(engine, 2).state
    let s = old as LvState
    const rng = rngFrom(3)
    expect(passBlock(s, 0)).toContain('没有开启')
    while (!engine.result(s)) s = engine.reduce(s, s.turn, engine.ai(engine.view!(s, s.turn), s.turn, 'normal', rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
    expect(engine.result(s)!.scores).toEqual(s.wallets.map(sum))
  })
  it('普通和大师会在太亏时跳过，轻松从不跳过；每人整局最多用 2 枚', () => {
    const used = (difficulty: Difficulty, seeds: number) => {
      let passes = 0
      for (const s of playToEnd(engine, 3, { seeds, difficulty, check: (x, a) => { if (a.type === 'pass') passes++; expect(Math.min(...x.chips)).toBeGreaterThanOrEqual(0) } })) expect(s.chips.every((c) => c <= 2)).toBe(true)
      return passes
    }
    expect(used('easy', 6)).toBe(0)
    expect(used('normal', 20)).toBeGreaterThan(0)
    expect(used('hard', 3)).toBeGreaterThan(0)
  })
})

describe('拉斯维加斯：AI 强弱', () => {
  /** 一位高手对一桌同档对手，轮流坐每个座位；并列按人数折算 */
  function rate(strong: Difficulty, weak: Difficulty, n: number, games: number) {
    let won = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 97 + 13), me = g % n
      let s = engine.init(seats(n), g + 1, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const action = engine.ai(engine.view!(s, s.turn), s.turn, s.turn === me ? strong : weak, rng)
        s = engine.reduce(s, s.turn, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(me)) won += 1 / winners.length
    }
    return won / games
  }
  it('大师稳赢轻松，也明显强于普通；普通强于轻松', () => {
    expect(rate('hard', 'easy', 2, 16)).toBeGreaterThan(0.8)
    expect(rate('hard', 'normal', 2, 20)).toBeGreaterThan(0.7)
    expect(rate('normal', 'easy', 2, 60)).toBeGreaterThan(0.8)
    expect(rate('normal', 'easy', 4, 80)).toBeGreaterThan(0.45)
  })
  it('大师单步远低于 300 毫秒', () => {
    for (const n of [2, 5]) {
      const s = go(start(engine, n).state, { type: 'roll' }, 11).state
      const from = performance.now()
      engine.ai(engine.view!(s, s.turn), s.turn, 'hard', rngFrom(1))
      expect(performance.now() - from).toBeLessThan(300)
    }
  })
  it('能凑平领先者时会去抵消：自己拿不到，也不让对手拿 9 万', () => {
    const s = table(2, { 1: { bills: [1, 1], dice: [3, 4, 0] }, 6: { bills: [9], dice: [1, 2, 0] } }, { turn: 0, phase: 'place', round: 4, roll: { own: [1, 6], neutral: [] } })
    s.hands = [{ own: 2, neutral: 0 }, { own: 0, neutral: 0 }]
    for (const level of ['normal', 'hard'] as const) expect(engine.ai(engine.view!(s, 0), 0, level, rngFrom(3))).toEqual({ type: 'place', face: 6 })
  })
})
