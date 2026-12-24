import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { CARDS, cardOf, NOBLES } from '../../src/games/splendor/cards'
import { engine } from '../../src/games/splendor/engine'
import { bonusOf, pointsOf, quote, type SplendorAction, type SplendorPlayer, type SplendorState, sum } from '../../src/games/splendor/model'
import { tierArt } from '../../src/games/splendor/tiers'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 1, now: 0 }
const reject = (s: SplendorState, seat: number, action: unknown) => engine.validate(s, seat, action as SplendorAction, ctx)
function act(s: SplendorState, seat: number, action: SplendorAction) {
  expect(reject(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
/** 座位 0 先手的开局，可覆盖玩家与局面字段 */
function setup(n: number, players: Array<Partial<SplendorPlayer>> = [], extra: Partial<SplendorState> = {}): SplendorState {
  const { state } = start(engine, n)
  return { ...state, start: 0, turn: 0, ...extra, players: state.players.map((p, i) => ({ ...p, ...players[i] })) }
}
const owned = (color: number, n: number, points = 0) => CARDS.filter((c) => c.color === color && c.points === points).slice(0, n).map((c) => c.id)

describe('牌面', () => {
  const arts = [1, 2, 3].flatMap((lv) => [0, 1, 2, 3, 4].map((c) => tierArt(lv, c)))
  it('十五张各画各的：去掉颜色以后仍然互不相同', () => {
    const shapes = arts.map((art) => art.replace(/#[0-9a-f]{3,8}/gi, ''))
    expect(new Set(shapes).size).toBe(15)
    for (const art of shapes) expect(art.length).toBeGreaterThan(1500)
  })
  it('不靠 id 引用，也没有算坏的坐标：同一张图在页面里会出现好几次', () => {
    for (const art of arts) expect(art).not.toMatch(/\bid=|url\(|href=|NaN|undefined/)
  })
})

describe('卡表', () => {
  const level = (n: number) => CARDS.filter((c) => c.level === n)
  const spread = (n: number) => level(n).reduce<Record<number, number>>((m, c) => ({ ...m, [c.points]: (m[c.points] ?? 0) + 1 }), {})
  it('张数：每级 40 / 30 / 20，每级每色 8 / 6 / 4', () => {
    expect(CARDS).toHaveLength(90)
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(90)
    for (const [n, each] of [[1, 8], [2, 6], [3, 4]] as const) for (let color = 0; color < 5; color++) expect(level(n).filter((c) => c.color === color)).toHaveLength(each)
  })
  it('分值分布与官方一致，每张成本非零', () => {
    expect(spread(1)).toEqual({ 0: 35, 1: 5 })
    expect(spread(2)).toEqual({ 1: 10, 2: 15, 3: 5 })
    expect(spread(3)).toEqual({ 3: 5, 4: 10, 5: 5 })
    for (const c of CARDS) { expect(c.cost).toHaveLength(5); expect(sum(c.cost)).toBeGreaterThanOrEqual(3); expect(Math.max(...c.cost)).toBeLessThanOrEqual(7) }
  })
  it('同级同色内成本不重复，五种颜色的总成本相同', () => {
    expect(new Set(CARDS.map((c) => `${c.color}${c.cost}`)).size).toBe(90)
    for (const n of [1, 2, 3]) {
      const byPayment = [0, 1, 2, 3, 4].map((i) => sum(level(n).map((c) => c.cost[i]!)))
      const byBonus = [0, 1, 2, 3, 4].map((i) => sum(level(n).filter((c) => c.color === i).map((c) => sum(c.cost))))
      expect(new Set(byPayment).size, `${n} 级各色需求 ${byPayment}`).toBe(1)
      expect(new Set(byBonus).size, `${n} 级各色成本 ${byBonus}`).toBe(1)
    }
  })
  it('贵族 10 位：五位 4+4、五位 3+3+3，每种颜色出现次数相同', () => {
    expect(NOBLES).toHaveLength(10)
    expect(NOBLES.filter((n) => sum(n.cost) === 8 && Math.max(...n.cost) === 4)).toHaveLength(5)
    expect(NOBLES.filter((n) => sum(n.cost) === 9 && Math.max(...n.cost) === 3)).toHaveLength(5)
    for (let c = 0; c < 5; c++) expect(sum(NOBLES.map((n) => n.cost[c]!))).toBe(17)
    expect(new Set(NOBLES.map((n) => String(n.cost))).size).toBe(10)
  })
})

describe('拿筹码', () => {
  it('2 / 3 / 4 人每色 4 / 5 / 7，黄金 5，贵族比人数多一位', () => {
    for (const [n, each] of [[2, 4], [3, 5], [4, 7]] as const) {
      const s = start(engine, n).state
      expect(s.bank).toEqual([each, each, each, each, each, 5])
      expect(s.nobles).toHaveLength(n + 1)
      expect(s.left).toEqual([36, 26, 16])
    }
  })
  it('三颗不同色，或同色两颗（该色至少 4 颗）', () => {
    const s = setup(2)
    const next = act(s, 0, { type: 'take', colors: [0, 2, 4] }).state
    expect(next.players[0]!.gems).toEqual([1, 0, 1, 0, 1, 0])
    expect(next.bank).toEqual([3, 4, 3, 4, 3, 5])
    expect(next.turn).toBe(1)
    expect(act(s, 0, { type: 'take', colors: [1, 1] }).state.bank[1]).toBe(2)
    expect(reject(next, 1, { type: 'take', colors: [0, 0] })).toContain('至少还有 4 颗')
    expect(reject(s, 0, { type: 'take', colors: [0, 1] })).toContain('3 颗')
    expect(reject(s, 0, { type: 'take', colors: [0, 0, 1] })).not.toBeNull()
    expect(reject(s, 0, { type: 'take', colors: [5] })).not.toBeNull()
    expect(reject(s, 1, { type: 'take', colors: [0, 1, 2] })).toBe('还没轮到你')
  })
  it('银行不足三种颜色时可以少拿', () => {
    const s = setup(2, [], { bank: [1, 0, 2, 0, 0, 5] })
    expect(reject(s, 0, { type: 'take', colors: [0, 1, 2] })).toContain('拿完')
    expect(act(s, 0, { type: 'take', colors: [0, 2] }).state.bank).toEqual([0, 0, 1, 0, 0, 5])
  })
  it('超过 10 个进入弃牌阶段，必须正好弃到 10 个', () => {
    const s = act(setup(2, [{ gems: [2, 2, 2, 2, 0, 1] }], { bank: [2, 2, 2, 2, 4, 4] }), 0, { type: 'take', colors: [0, 1, 4] }).state
    expect(s).toMatchObject({ phase: 'discard', turn: 0 })
    expect(reject(s, 0, { type: 'take', colors: [0, 1, 2] })).toContain('放回')
    expect(reject(s, 0, { type: 'discard', gems: [1, 0, 0, 0, 0, 0] })).toContain('2 个')
    expect(reject(s, 0, { type: 'discard', gems: [0, 0, 0, 0, 2, 0] })).toContain('比你手里的还多')
    expect(reject(s, 0, { type: 'discard', gems: [3, -1, 0, 0, 0, 0] })).not.toBeNull()
    const next = act(s, 0, { type: 'discard', gems: [1, 0, 0, 0, 1, 0] }).state
    expect(sum(next.players[0]!.gems)).toBe(10)
    expect(next).toMatchObject({ phase: 'main', turn: 1 })
  })
})

describe('保留与购买', () => {
  it('保留明牌得一枚黄金并补牌；最多三张；黄金拿完也能保留', () => {
    const s = setup(2)
    const id = s.table[1]![2]!
    const next = act(s, 0, { type: 'reserve', card: id }).state
    expect(next.players[0]!.reserved).toEqual([{ id, level: 2, secret: false }])
    expect(next.players[0]!.gems[5]).toBe(1)
    expect(next.table[1]![2]).toBe(s.decks[1]!.at(-1))
    expect(next.left[1]).toBe(25)
    const full = setup(2, [{ reserved: ['1W0', '1W1', '1W2'].map((x) => ({ id: x, level: 1, secret: false })) }])
    expect(reject(full, 0, { type: 'reserve', level: 0 })).toContain('最多')
    const dry = act(setup(2, [], { bank: [4, 4, 4, 4, 4, 0] }), 0, { type: 'reserve', level: 2 }).state
    expect(dry.players[0]!.gems[5]).toBe(0)
    expect(dry.players[0]!.reserved[0]).toMatchObject({ level: 3, secret: true })
  })
  it('自动用最省黄金的方案支付，折扣生效，筹码回银行', () => {
    const card = cardOf('2K3') // 白 0 蓝 1 绿 4 红 2，2 分
    expect(card.cost).toEqual([0, 1, 4, 2, 0])
    expect(quote([0, 0, 2, 3, 0, 2], [0, 1, 1, 0, 0], card)).toEqual({ ok: true, pay: [0, 0, 2, 2, 0, 1], short: [0, 0, 1, 0, 0], gap: 0 })
    expect(quote([0, 0, 1, 0, 0, 1], [0, 0, 0, 0, 0], card)).toMatchObject({ ok: false, short: [0, 1, 3, 2, 0], gap: 5 })
    const s = setup(2, [{ gems: [0, 0, 2, 3, 0, 2], cards: ['1U0', '1G0'], reserved: [{ id: '2K3', level: 2, secret: true }] }])
    const { state, events } = act(s, 0, { type: 'buy', card: '2K3' })
    expect(state.players[0]).toMatchObject({ gems: [0, 0, 0, 1, 0, 1], reserved: [], cards: ['1U0', '1G0', '2K3'] })
    expect(state.bank).toEqual([4, 4, 6, 6, 4, 6])
    expect(events[0]).toMatchObject({ type: 'buy', pay: [0, 0, 2, 2, 0, 1] })
    expect(engine.score!(state, 0)).toBe(2)
  })
  it('买不起、买别人保留的牌都会被拒绝', () => {
    const s = setup(2, [{}, { reserved: [{ id: '3K1', level: 3, secret: false }] }])
    expect(reject(s, 0, { type: 'buy', card: s.table[2]![0]! })).toMatch(/还差 \d+ 颗/)
    expect(reject(s, 0, { type: 'buy', card: '3K1' })).toContain('买不了')
  })
  it('只有完全无事可做才能跳过，全员跳过即终局', () => {
    const reserved = ['3W1', '3U2', '3G1'].map((id) => ({ id, level: 3, secret: false }))
    const table = [['3W0', '3U0', '3G0', '3R0'], [null, null, null, null], [null, null, null, null]]
    let s = setup(2, [{ reserved }, { reserved }], { bank: [0, 0, 0, 0, 0, 5], table, left: [0, 0, 0], decks: [[], [], []] })
    expect(reject(setup(2), 0, { type: 'pass' })).toContain('不能跳过')
    s = act(s, 0, { type: 'pass' }).state
    expect(s.over).toBe(false)
    s = act(s, 1, { type: 'pass' }).state
    expect(engine.result(s)).toMatchObject({ winners: [0, 1] })
  })
})

describe('贵族与终局', () => {
  it('条件满足自动来访；同时满足多位时由玩家选一位', () => {
    const cards = [...owned(0, 4), ...owned(1, 3)]
    // 1U2 成本：蓝 1（折扣已抵）绿 3 红 1；买下后蓝色折扣到 4，满足 N0（白 4 蓝 4）
    const before = setup(2, [{ gems: [0, 0, 3, 1, 0, 0], cards }], { nobles: ['N0', 'N2'], table: [['1U2', null, null, null], [], []] })
    const got = act(before, 0, { type: 'buy', card: '1U2' })
    expect(got.state.players[0]!.nobles).toEqual(['N0'])
    expect(got.events.some((e) => e.type === 'noble')).toBe(true)
    expect(pointsOf(got.state.players[0]!)).toBe(3)
    const two = { ...before, nobles: ['N0', 'N5', 'N2'], players: before.players.map((p, i) => (i ? p : { ...p, cards: [...cards, ...owned(2, 3)] })) }
    const wait = act(two, 0, { type: 'buy', card: '1U2' }).state
    expect(wait).toMatchObject({ phase: 'noble', choice: ['N0', 'N5'], turn: 0 })
    expect(reject(wait, 0, { type: 'noble', id: 'N2' })).not.toBeNull()
    const chosen = act(wait, 0, { type: 'noble', id: 'N5' }).state
    expect(chosen.players[0]!.nobles).toEqual(['N5'])
    expect(chosen.nobles).toEqual(['N0', 'N2'])
    expect(chosen.turn).toBe(1)
  })
  it('有人到 15 分后打完当前轮才结束', () => {
    const rich = { cards: ['3W3', '3U3', '3G3'] }
    const first = act(setup(3, [rich]), 0, { type: 'take', colors: [0, 1, 2] }).state
    expect(first).toMatchObject({ final: true, over: false })
    const second = act(first, 1, { type: 'take', colors: [0, 1, 2] }).state
    expect(engine.result(second)).toBeNull()
    const third = act(second, 2, { type: 'take', colors: [0, 1, 2] }).state
    expect(engine.result(third)).toMatchObject({ winners: [0], scores: [15, 0, 0] })
    // 末位先到 15 分则立即结束
    expect(act(setup(3, [{}, {}, rich], { turn: 2 }), 2, { type: 'take', colors: [0, 1, 2] }).state.over).toBe(true)
  })
  it('同分时发展卡少者胜，仍相同则并列', () => {
    const over = { over: true, final: true }
    expect(engine.result(setup(2, [{ cards: ['3W3', '3U3', '3G3'] }, { cards: ['3R3', '3K3', '3W1', '1W7'] }], over))).toMatchObject({ winners: [0], scores: [15, 15] })
    expect(engine.result(setup(2, [{ cards: ['3W3', '3U3', '3G3'] }, { cards: ['3R3', '3K3', '3U1', '1W0'] }], over))).toMatchObject({ winners: [0], scores: [15, 14] })
    expect(engine.result(setup(2, [{ cards: ['3W3', '3U3', '3G3'] }, { cards: ['3R3', '3K3', '3W1'], nobles: ['N0'] }], over))).toMatchObject({ winners: [1], scores: [15, 17] })
    expect(engine.result(setup(2, [{ cards: ['3W3'] }, { cards: ['3R3'] }], over))).toMatchObject({ winners: [0, 1] })
  })
})

it('格式错误的动作一律拒绝，不抛异常', () => {
  const bad = [null, undefined, 3, [], {}, { type: 'x' }, { type: 'take' }, { type: 'take', colors: 'abc' }, { type: 'take', colors: [0, 1, '2'] }, { type: 'take', colors: [0, 1, 2, 3] }, { type: 'take', colors: [] }, { type: 'reserve' }, { type: 'reserve', level: 3 }, { type: 'reserve', level: -1 }, { type: 'reserve', card: null }, { type: 'buy' }, { type: 'buy', card: {} }, { type: 'buy', card: null }, { type: 'discard', gems: [] }, { type: 'noble' }]
  for (const action of bad) expect(reject(setup(2), 0, action), JSON.stringify(action)).toEqual(expect.any(String))
  for (const action of [...bad, { type: 'discard', gems: [NaN, 0, 0, 0, 0, 0] }, { type: 'discard' }]) expect(reject(setup(2, [{ gems: [3, 3, 3, 3, 0, 0] }], { phase: 'discard' }), 0, action)).toEqual(expect.any(String))
})

it('视图里搜不到牌堆与他人的暗保留', () => {
  playToEnd(engine, 3, { seeds: 2, difficulty: 'easy', check: (s) => {
    for (const seat of [0, 1, 2, null]) {
      const text = JSON.stringify(engine.view!(s, seat))
      const hidden = [...s.decks.flat(), ...s.players.flatMap((p, i) => (i === seat ? [] : p.reserved.filter((r) => r.secret).map((r) => r.id!)))]
      for (const id of hidden) if (text.includes(id)) throw new Error(`座位 ${seat} 的视图泄露了 ${id}`)
    }
  } })
  const { state, events } = act(setup(2), 0, { type: 'reserve', level: 0 })
  const id = state.players[0]!.reserved[0]!.id!
  expect(JSON.stringify(engine.viewEvents!(events, 0, state))).toContain(id)
  expect(JSON.stringify(engine.viewEvents!(events, 1, state))).not.toContain(id)
  expect(engine.view!(state, 1).players[0]!.reserved).toEqual([{ id: null, level: 1, secret: true }])
  expect(engine.view!(state, 0).players[0]!.reserved[0]!.id).toBe(id)
})

describe('自对弈', () => {
  const every = CARDS.map((c) => c.id).sort().join()
  for (const [n, each] of [[2, 4], [3, 5], [4, 7]] as const) it(`${n} 人 × 三档难度都能打完，筹码与牌守恒`, () => {
    const bank = [each, each, each, each, each, 5].join()
    const check = (s: SplendorState) => {
      const chips = s.bank.map((v, i) => v + sum(s.players.map((p) => p.gems[i]!)))
      const cards = [...s.decks.flat(), ...s.table.flat().filter(Boolean), ...s.players.flatMap((p) => [...p.cards, ...p.reserved.map((r) => r.id)])].sort()
      if (chips.join() !== bank || Math.min(...s.bank, ...s.players.flatMap((p) => p.gems)) < 0) throw new Error(`筹码不守恒：${chips}`)
      if (cards.join() !== every) throw new Error('牌张不守恒')
      if (s.phase === 'main' && s.players.some((p) => sum(p.gems) > 10 || p.reserved.length > 3)) throw new Error('超过持有上限')
      if (s.left.join() !== s.decks.map((d) => d.length).join()) throw new Error('牌堆张数不一致')
    }
    playToEnd(engine, n, { seeds: 12, difficulty: 'easy', check })
    playToEnd(engine, n, { seeds: 12, difficulty: 'normal', check })
    for (const s of playToEnd(engine, n, { seeds: 4, difficulty: 'hard', check })) expect(s.final, '大师对局不应卡死').toBe(true)
  })

  function duel(hero: Difficulty, foe: Difficulty, n: number, games: number) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 31 + 7), me = g % n
      let s = engine.init(seats(n), g + 1, {}, 0)
      while (!engine.result(s)) s = engine.reduce(s, s.turn, engine.ai(engine.view!(s, s.turn), s.turn, s.turn === me ? hero : foe, rng), ctx).state
      if (engine.result(s)!.winners.includes(me)) wins++
    }
    return wins / games
  }
  it('三档难度强弱分明', () => {
    expect(duel('hard', 'easy', 2, 30)).toBeGreaterThan(0.85)
    expect(duel('hard', 'easy', 4, 20)).toBeGreaterThan(0.8)
    expect(duel('hard', 'normal', 2, 30)).toBeGreaterThan(0.7)
    expect(duel('normal', 'easy', 2, 60)).toBeGreaterThan(0.7)
  }, 15_000)
  it('hard 会拦下对手的制胜牌', () => {
    // 对手 11 分且买得起 3W1（7 黑，4 分），自己买不起：应当保留它
    const s = setup(2, [{ gems: [1, 1, 0, 0, 0, 0] }, { cards: ['3U3', '3G3', '1G7'], gems: [0, 0, 0, 0, 7, 0] }], { bank: [3, 3, 4, 4, 0, 5], nobles: [], table: [['1W0', '1U1', '1G2', '1R3'], ['2W5', '2U5', '2G5', '2R5'], ['3W1', '3R1', '3K1', '3U0']] })
    expect(engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(3))).toEqual({ type: 'reserve', card: '3W1' })
  })
  it('折扣统计按卡色', () => expect(bonusOf({ cards: ['1W0', '1W1', '3K3'] })).toEqual([2, 0, 0, 0, 1]))
})
