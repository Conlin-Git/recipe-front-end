import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { engine } from '../../src/games/nimmt/engine'
import { explain, summarize } from '../../src/games/nimmt/explain'
import game from '../../src/games/nimmt/index'
import { asideOf, forecast, HAND, headsOf, type NimmtAction, type NimmtOptions, type NimmtState, poolSize, rowFor, sumHeads, totalsOf } from '../../src/games/nimmt/rules'
import { openPicks } from '../../src/games/shared/simultaneous'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 0 }
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
/** 按给定的四行和手牌摆一个局面 */
function setup(rows: number[][], hands: number[][], extra: Partial<NimmtState> = {}, options: Partial<NimmtOptions> = {}): NimmtState {
  return {
    ...start(engine, hands.length, options).state, rows, hands, seen: rows.flat(), picks: openPicks<number>(hands.length), rounds: [hands.map(() => 0)], ...extra,
  }
}
const reject = (s: NimmtState, seat: number, action: unknown) => engine.validate(s, seat, action as NimmtAction, ctx)
function act(s: NimmtState, seat: number, action: NimmtAction) {
  expect(reject(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
/** 所有人按座位顺序各出一张，返回最后一步的结果 */
function trick(s: NimmtState, cards: number[]) {
  let step: { state: NimmtState; events: GameEvent[] } = { state: s, events: [] }
  cards.forEach((card, seat) => { step = act(step.state, seat, { type: 'play', card }) })
  return step
}

describe('牌与开局', () => {
  it('104 张一共 171 个牛头，每种牛头数的张数正确', () => {
    const all = range(1, 104)
    expect(sumHeads(all)).toBe(171)
    expect([1, 2, 3, 5, 7].map((n) => all.filter((c) => headsOf(c) === n).length)).toEqual([76, 9, 10, 8, 1])
    expect([55, 11, 99, 10, 100, 5, 95, 1, 104].map(headsOf)).toEqual([7, 5, 5, 3, 3, 2, 2, 1, 1])
  })
  it('每人 10 张、四行各 1 张，不重复；10 人局 104 张正好用完', () => {
    for (let n = 2; n <= 10; n++) for (const lean of [false, true]) {
      const s = start(engine, n, { lean }, n * 3).state, dealt = [...s.hands.flat(), ...s.rows.flat()]
      expect(s.hands.every((h) => h.length === HAND)).toBe(true)
      expect(s.rows.map((r) => r.length)).toEqual([1, 1, 1, 1])
      expect(new Set(dealt).size).toBe(n * 10 + 4)
      expect(Math.max(...dealt)).toBeLessThanOrEqual(lean ? n * 10 + 4 : 104)
      expect(asideOf(s)).toBe(lean ? 0 : 104 - n * 10 - 4)
    }
    const ten = start(engine, 10, {}, 5).state
    expect([...ten.hands.flat(), ...ten.rows.flat()].sort((a, b) => a - b)).toEqual(range(1, 104))
    expect(poolSize(10, true)).toBe(104)
  })
  it('房规非法时退回默认值', () => {
    for (const limit of [7, -1, null, 'x', Number.NaN]) expect(start(engine, 3, { limit: limit as number, lean: 'yes' as unknown as boolean }).state.options).toEqual({ limit: 66, lean: false })
    expect(start(engine, 3, { limit: 33 }).state.options.limit).toBe(33)
    expect(start(engine, 3, { limit: 0 }).state.options.limit).toBe(0)
  })
})

describe('接牌', () => {
  const rows = [[12], [30, 37], [41], [58, 60, 67]]
  it('接到末尾小于它且最接近的一行', () => {
    expect(rowFor(rows, 45)).toBe(2)
    expect(rowFor(rows, 40)).toBe(1)
    expect(rowFor(rows, 13)).toBe(0)
    expect(rowFor(rows, 104)).toBe(3)
    expect(rowFor(rows, 11)).toBe(-1)
    expect(forecast(rows, 104)).toEqual({ row: 3, nth: 4, heads: 0 })
    expect(forecast(rows, 3)).toEqual({ row: -1, nth: 1, heads: sumHeads([12]) })
  })
  it('按数字从小到大依次接，后面的牌看新的行末', () => {
    const { state, events } = trick(setup(rows, [[45, 1], [43, 2], [44, 3]]), [45, 43, 44])
    expect(state.rows[2]).toEqual([41, 43, 44, 45])
    expect(state).toMatchObject({ phase: 'pick', trick: 2, queue: [], hands: [[1], [2], [3]] })
    expect(state.last.map((p) => [p.seat, p.card, p.row])).toEqual([[1, 43, 2], [2, 44, 2], [0, 45, 2]])
    expect(events.map((e) => e.type)).toEqual(['pick', 'reveal', 'place', 'place', 'place'])
    expect(events[1]!.cards.map((c: { card: number }) => c.card)).toEqual([43, 44, 45])
    expect(state.seen).toEqual(expect.arrayContaining([43, 44, 45]))
  })
  it('接成第 6 张时吃掉前 5 张，自己成为新的行首', () => {
    const { state, events } = trick(setup([[10, 20, 30, 44, 55], [70], [80], [90]], [[56, 1], [91, 2]]), [56, 91])
    expect(state.rows[0]).toEqual([56])
    expect(totalsOf(state)).toEqual([3 + 3 + 3 + 5 + 7, 0])
    expect(events.find((e) => e.type === 'take')).toMatchObject({ seat: 0, card: 56, row: 0, cards: [10, 20, 30, 44, 55], heads: 21, why: 'sixth' })
  })
  it('第 5 张不吃', () => {
    const { state } = trick(setup([[10, 20, 30, 44], [70], [80], [90]], [[56, 1], [91, 2]]), [56, 91])
    expect(state.rows[0]).toEqual([10, 20, 30, 44, 56])
    expect(totalsOf(state)).toEqual([0, 0])
  })
  it('同一轮里连续多人吃牛头，罚分各算各的', () => {
    // 21 吃第 1 行；22–25 接满后 26 又是第 6 张；71 吃第 2 行
    const before = setup([[1, 2, 3, 4, 20], [60, 61, 62, 63, 70], [90], [100]], [[21, 5], [22, 6], [23, 7], [24, 8], [25, 9], [26, 10], [71, 11]])
    const { state, events } = trick(before, [21, 22, 23, 24, 25, 26, 71])
    expect(events.filter((e) => e.type === 'take').map((e) => [e.seat, e.row, e.heads])).toEqual([[0, 0, 7], [5, 0, 10], [6, 1, 9]])
    expect(state.rows.slice(0, 2)).toEqual([[26], [71]])
    expect(totalsOf(state)).toEqual([7, 0, 0, 0, 0, 10, 9])
  })
})

describe('比四行都小', () => {
  const base = () => setup([[20, 21], [50], [55], [90, 91, 92, 93, 94]], [[3, 1], [22, 2], [95, 4]])
  it('暂停结算等他选行，选完后剩下的牌继续按序接', () => {
    const paused = trick(base(), [3, 22, 95])
    expect(paused.state).toMatchObject({ phase: 'row', trick: 1, queue: [{ seat: 0, card: 3 }, { seat: 1, card: 22 }, { seat: 2, card: 95 }] })
    expect(paused.state.rows).toEqual(base().rows)
    expect(paused.events.at(-1)).toEqual({ type: 'low', seat: 0, card: 3 })
    expect(engine.active(paused.state)).toEqual([0])
    expect(reject(paused.state, 1, { type: 'row', row: 0 })).toContain('不是你')
    expect(reject(paused.state, 0, { type: 'play', card: 1 })).toContain('选一行')
    const { state, events } = act(paused.state, 0, { type: 'row', row: 1 })
    expect(state.rows).toEqual([[20, 21, 22], [3], [55], [95]])
    expect(totalsOf(state)).toEqual([3, 0, sumHeads([90, 91, 92, 93, 94])])
    expect(events.map((e) => e.type)).toEqual(['take', 'place', 'take'])
    expect(events[0]).toMatchObject({ why: 'low', cards: [50] })
    expect(state).toMatchObject({ phase: 'pick', trick: 2, queue: [] })
  })
  it('选行改变后面的落点：收走的行变成最小的行首', () => {
    const paused = trick(base(), [3, 22, 95]).state
    const { state } = act(paused, 0, { type: 'row', row: 0 })
    expect(state.rows).toEqual([[3, 22], [50], [55], [95]])
    expect(totalsOf(state)[0]).toBe(sumHeads([20, 21]))
  })
  it('正常阶段不能选行', () => expect(reject(base(), 0, { type: 'row', row: 0 })).toContain('不用选行'))
})

describe('局与整场', () => {
  const last = (extra: Partial<NimmtState> = {}, options: Partial<NimmtOptions> = {}) => setup([[20], [50], [60], [90, 91, 92, 93, 94]], [[21], [95]], { trick: HAND, ...extra }, options)
  it('出完 10 张直接发下一局，事件里带本局小结', () => {
    const { state, events } = trick(last({ rounds: [[3, 4], [1, 0]], round: 2 }), [21, 95])
    const lost = sumHeads([90, 91, 92, 93, 94])
    expect(events.slice(-2)).toEqual([{ type: 'round', round: 2, gained: [1, lost], totals: [4, 4 + lost], over: false }, { type: 'deal', round: 3, rows: state.rows }])
    expect(state).toMatchObject({ round: 3, trick: 1, phase: 'pick', rounds: [[3, 4], [1, lost], [0, 0]], last: [], queue: [] })
    expect(state.hands.map((h) => h.length)).toEqual([HAND, HAND])
    expect(engine.result(state)).toBeNull()
  })
  it('中途到了上限也把这一局打完，第 10 张接完才结束', () => {
    const s = setup([[20], [50], [60], [90, 91, 92, 93, 94]], [[95, 1], [96, 2], [21, 3]], { rounds: [[57, 10, 10], [2, 0, 0]], round: 2, trick: 3 })
    const early = trick(s, [95, 96, 21])
    expect(totalsOf(early.state)[0]).toBeGreaterThanOrEqual(66)
    expect(early.state).toMatchObject({ phase: 'pick', round: 2, trick: 4 })
    expect(engine.result(early.state)).toBeNull()
    expect(early.events.some((e) => e.type === 'round')).toBe(false)
    const { state, events } = trick({ ...s, trick: HAND }, [95, 96, 21])
    const lost = sumHeads([90, 91, 92, 93, 94])
    expect(state.phase).toBe('over')
    expect(state.rows[3]).toEqual([95, 96])
    expect(engine.active(state)).toEqual([])
    expect(engine.result(state)).toMatchObject({ winners: [1, 2], scores: [-59 - lost, -10, -10] })
    expect(events.at(-1)).toMatchObject({ type: 'round', over: true })
    expect(reject(state, 0, { type: 'play', card: 1 })).toContain('结束')
  })
  it('打完一局时刚好等于上限就算达到，差一个不算', () => {
    const lost = sumHeads([90, 91, 92, 93, 94])
    for (const [limit, before, over] of [[33, 33 - lost, true], [33, 32 - lost, false], [66, 66 - lost, true], [66, 65 - lost, false]] as const) {
      const s = setup([[20], [50], [60], [90, 91, 92, 93, 94]], [[21], [95]], { rounds: [[0, before]], trick: HAND }, { limit })
      expect(trick(s, [21, 95]).state, `${limit} ${before}`).toMatchObject(over ? { phase: 'over', round: 1 } : { phase: 'pick', round: 2 })
    }
  })
  it('选行吃到上限：中途接着打，最后一张才结束', () => {
    const s = setup([[20], [50], [60], [90]], [[3, 1], [95, 2]], { rounds: [[63, 5]] })
    expect(act(trick(s, [3, 95]).state, 0, { type: 'row', row: 0 }).state).toMatchObject({ phase: 'pick', trick: 2 })
    const { state } = act(trick({ ...s, trick: HAND }, [3, 95]).state, 0, { type: 'row', row: 0 })
    expect(state.phase).toBe('over')
    expect(engine.result(state)).toMatchObject({ winners: [1], scores: [-66, -5] })
  })
  it('一局定胜负：打满 10 张结束，中途吃多少都不停', () => {
    expect(engine.result(trick(last({}, { limit: 0 }), [21, 95]).state)).toMatchObject({ winners: [0] })
    const s = setup([[20], [50], [60], [90, 91, 92, 93, 94]], [[21, 1], [95, 2]], { rounds: [[0, 99]] }, { limit: 0 })
    expect(trick(s, [21, 95]).state.phase).toBe('pick')
    for (const final of playToEnd(engine, 5, { seeds: 3, options: { limit: 0 } })) expect(final).toMatchObject({ round: 1, trick: HAND, phase: 'over' })
  })
  it('谁都没吃时得分是 0 而不是 -0', () => {
    const { state } = trick(setup([[20], [50], [60], [90]], [[21], [95]], { trick: HAND }, { limit: 0 }), [21, 95])
    expect(engine.result(state)).toMatchObject({ winners: [0, 1], scores: [0, 0] })
    expect(Object.is(engine.result(state)!.scores![0], 0)).toBe(true)
  })
})

it('格式错误的动作一律拒绝，不抛异常', () => {
  const pick = setup([[20], [50], [60], [90]], [[3, 1], [95, 2]]), row = trick(pick, [3, 95]).state
  const bads = [null, undefined, 1, 'play', [], {}, { type: 'x' }, { type: 'play' }, { type: 'play', card: '3' }, { type: 'play', card: 3.5 }, { type: 'play', card: [3] }, { type: 'play', card: null }, { type: 'play', card: 95 }, { type: 'play', card: Number.NaN }, { type: 'row' }, { type: 'row', row: -1 }, { type: 'row', row: 4 }, { type: 'row', row: 1.5 }, { type: 'row', row: '0' }, { type: 'row', row: null }]
  for (const s of [pick, row]) for (const bad of bads) expect(reject(s, 0, bad), JSON.stringify(bad)).toEqual(expect.any(String))
  for (const seat of [-1, 9, 0.5, null, '0']) for (const s of [pick, row]) expect(reject(s, seat as number, { type: 'play', card: 3 })).toEqual(expect.any(String))
  const once = act(pick, 0, { type: 'play', card: 3 }).state
  expect(reject(once, 0, { type: 'play', card: 1 })).toContain('已经选好')
})

describe('隐藏信息', () => {
  it('别人的手牌和已选的牌不泄露，事件里也没有', () => {
    let checked = 0
    for (const n of [2, 5, 10]) playToEnd(engine, n, { seeds: 1, options: { limit: 33 }, check: (s) => {
      for (const seat of [...range(0, n - 1), null]) {
        const v = JSON.parse(JSON.stringify(engine.view!(s, seat))) as NimmtState
        v.hands.forEach((hand, i) => { if (i !== seat && hand.length) throw new Error('看到了别人的手牌') })
        v.picks.value.forEach((card, i) => { if (i !== seat && card !== null) throw new Error('看到了别人暗选的牌') })
        // 把看不到的内容整个换掉，视图必须一个字都不变
        const other: NimmtState = { ...s, hands: s.hands.map((h, i) => (i === seat ? h : h.map(() => 1))), picks: { ...s.picks, value: s.picks.value.map((c, i) => (i === seat || c === null ? c : 1)) } }
        if (JSON.stringify(engine.view!(other, seat)) !== JSON.stringify(v)) throw new Error('视图随隐藏信息变化')
        checked++
      }
    } })
    expect(checked).toBeGreaterThan(300)
    const s = setup([[20], [50], [60], [90]], [[77, 1], [95, 2], [66, 4]])
    const first = act(s, 0, { type: 'play', card: 77 })
    expect(first.events).toEqual([{ type: 'pick', seat: 0 }])
    expect(engine.view!(first.state, 0).picks.value[0]).toBe(77)
    for (const seat of [1, 2, null]) {
      expect(JSON.stringify(engine.view!(first.state, seat))).not.toContain('77')
      expect(engine.view!(first.state, seat).picks.done).toEqual([true, false, false])
    }
  })
  it('发下一局的事件和状态都不含没发出去的牌', () => {
    const { state, events } = trick(setup([[20], [50], [60], [90]], [[21], [95]], { trick: HAND }), [21, 95])
    const secret = new Set(range(1, 104).filter((c) => !state.rows.flat().includes(c)))
    const dealt = events.find((e) => e.type === 'deal')!
    expect((dealt.rows as number[][]).flat().some((c) => secret.has(c))).toBe(false)
    expect(engine.view!(state, null).seen).toEqual(state.rows.flat())
  })
})

describe('说明与结算', () => {
  it('每个动作都有完整文案；完整状态与脱敏状态都能解释', () => {
    const kinds = new Set<string>()
    const say = (s: NimmtState, seat: number, a: NimmtAction) => {
      for (const state of [s, engine.view!(s, seat), engine.view!(s, null)]) {
        const e = explain(state, seat, a), text = JSON.stringify(e)
        if (/undefined|NaN|null|Infinity/.test(text) || !e.text || !e.why || !e.targets?.length) throw new Error(text)
      }
      kinds.add(a.type)
    }
    for (const n of [2, 4, 10]) for (let seed = 1; seed <= 2; seed++) {
      const rng = rngFrom(seed)
      let s = engine.init(seats(n), seed, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, 'easy', rng)
        say(s, seat, a)
        s = engine.reduce(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    expect([...kinds].sort()).toEqual(['play', 'row'])
  })
  it('各局罚分相加等于总罚分，胜者是牛头最少的人，没有任何一项会被标成最高', () => {
    for (const n of [2, 6, 10]) for (const s of playToEnd(engine, n, { seeds: 3 })) {
      const { scores, winners } = engine.result(s)!, { breakdown } = summarize(s)
      expect(breakdown).toHaveLength(s.round)
      expect(scores!.map((_, i) => breakdown!.filter((r) => !r.plain).reduce((sum, r) => sum + r.values[i]!, 0))).toEqual(scores)
      expect(winners).toEqual(range(0, n - 1).filter((i) => scores![i] === Math.max(...scores!)))
      expect(range(0, n - 1).map((i) => engine.score!(s, i))).toEqual(totalsOf(s))
      expect(Math.max(...totalsOf(s))).toBeGreaterThanOrEqual(66)
      // 每一局都打满 10 张，前一局打完时还没人到上限
      expect([s.trick, s.hands.flat().length]).toEqual([HAND, 0])
      expect(Math.max(...totalsOf({ ...s, rounds: s.rounds.slice(0, -1) }))).toBeLessThan(66)
      // 外壳只给正数标「最高」
      expect(Math.max(...breakdown!.flatMap((r) => r.values))).toBeLessThanOrEqual(0)
    }
  })
  it('同时出牌时 AI 不排队，选行时留出时间', () => {
    const s = setup([[20], [50], [60], [90]], [[3, 1], [95, 2]])
    expect(game.aiDelay(s)).toBe(120)
    expect(game.aiDelay(trick(s, [3, 95]).state)).toBe(650)
  })
})

describe('自对弈', () => {
  /** 桌上、手里、吃掉的牌加起来始终是这一局发出去的那些 */
  const sound = (s: NimmtState) => {
    const pool = poolSize(s.hands.length, s.options.lean), cards = [...s.hands.flat(), ...s.rows.flat(), ...s.queue.map((q) => q.card)]
    if (new Set(cards).size !== cards.length || cards.some((c) => c < 1 || c > pool)) throw new Error('牌重复或越界')
    if (s.rows.some((r) => !r.length || r.length > 5 || r.some((c, i) => i > 0 && c <= r[i - 1]!))) throw new Error(`行不合法 ${JSON.stringify(s.rows)}`)
    if (new Set(s.seen).size !== s.seen.length || s.hands.flat().some((c) => s.seen.includes(c))) throw new Error('公开过的牌记错了')
    const eaten = s.seen.filter((c) => !cards.includes(c))
    if (s.phase !== 'over' && sumHeads(eaten) !== s.rounds.at(-1)!.reduce((a, b) => a + b, 0)) throw new Error('罚分与吃掉的牌对不上')
  }
  for (let n = 2; n <= 10; n++) it(`${n} 人 × 三档难度 × 房规都能打完`, () => {
    for (const difficulty of ['easy', 'normal'] as const) for (const options of [{}, { limit: 33, lean: true }, { limit: 0 }]) playToEnd(engine, n, { seeds: 2, difficulty, options, check: sound })
    playToEnd(engine, n, { seeds: 1, difficulty: 'hard', options: { limit: 0, lean: n % 2 === 0 }, check: sound })
  })

  /** 一名 hero 对一桌 foe，轮换座位，返回胜率（并列平分） */
  function duel(hero: Difficulty, foe: Difficulty, n: number, games: number, options: Partial<NimmtOptions> = {}) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 31 + 7), me = g % n
      let s = engine.init(seats(n), g + 1, { ...engine.defaultOptions, ...options }, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, seat === me ? hero : foe, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(me)) wins += 1 / winners.length
    }
    return wins / games
  }
  it('三档难度强弱分明', () => {
    expect(duel('normal', 'easy', 2, 120)).toBeGreaterThan(0.75)
    expect(duel('normal', 'easy', 4, 120)).toBeGreaterThan(0.42)
    expect(duel('hard', 'easy', 4, 16, { limit: 33 })).toBeGreaterThan(0.5)
    expect(duel('hard', 'normal', 2, 16, { limit: 33 })).toBeGreaterThan(0.75)
  })
  it('大师单步远低于 300 毫秒', () => {
    const s = start(engine, 10, {}, 3).state
    engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(1))
    const t = performance.now()
    engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(1))
    expect(performance.now() - t).toBeLessThan(300)
  })
  it('要选行时，普通档收走牛头最少的一行', () => {
    const paused = trick(setup([[20, 22], [50, 51], [55], [90]], [[3, 1], [95, 2]]), [3, 95]).state
    expect(engine.ai(engine.view!(paused, 0), 0, 'normal', rngFrom(1))).toEqual({ type: 'row', row: 3 })
    const plain = trick(setup([[20, 22], [51], [55], [90, 91]], [[3, 1], [95, 2]]), [3, 95]).state
    expect(engine.ai(engine.view!(plain, 0), 0, 'normal', rngFrom(1))).toEqual({ type: 'row', row: 1 })
  })
})
