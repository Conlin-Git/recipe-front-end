import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { bounds, unseen } from '../../src/games/seasalt/ai'
import { CARDS, type Color, COLORS, type Kind, KINDS, kindOf, LADDER, nameOf as cardName, pairKind, SPREAD, TOTAL } from '../../src/games/seasalt/data'
import { engine } from '../../src/games/seasalt/engine'
import { explain, summarize } from '../../src/games/seasalt/explain'
import game from '../../src/games/seasalt/index'
import { blank, canCall, cardsOf, DRAIN_AT, goalOf, pairsOf, pointsOf, preyOf, ROUND_CAP, scoreOf, type SeaAction, type SeaState, sumOf } from '../../src/games/seasalt/rules'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1000 }
/** 按种类取牌：同一种类依次取不同的编号，写成「种类」或「种类:颜色」 */
function cards(...names: string[]): number[] {
  const used = new Set<number>()
  return names.map((name) => {
    const [kind, color] = name.split(':') as [Kind, Color | undefined]
    const id = CARDS.findIndex((c, i) => c.kind === kind && (!color || c.color === color) && !used.has(i))
    if (id < 0) throw new Error(`没有这张牌：${name}`)
    used.add(id)
    return id
  })
}
const card = (name: string) => cards(name)[0]!
const points = (...names: string[]) => scoreOf(cards(...names)).points

interface Setup { hands?: number[][]; table?: number[][][]; piles?: number[][]; deck?: number[]; phase?: SeaState['phase']; turn?: number; drawn?: number[]; totals?: number[]; voids?: number; call?: SeaState['call']; caller?: number | null; queue?: number[] }
/** 摆一个局面。没指定的牌都不在场，deck 末尾是牌堆顶 */
function setup(players: number, x: Setup = {}): SeaState {
  const s = start(engine, players, {}, 3).state, hands = Array.from({ length: players }, (_, i) => x.hands?.[i] ?? []), totals = x.totals ?? Array<number>(players).fill(0), deck = x.deck ?? cards('shell', 'octopus', 'penguin')
  return {
    ...s, hands, counts: hands.map((h) => h.length), table: Array.from({ length: players }, (_, i) => x.table?.[i] ?? []), piles: x.piles ?? [[card('fish:gray')], [card('crab:gray')]], deck, left: deck.length,
    phase: x.phase ?? 'act', turn: x.turn ?? 0, starter: 0, drawn: x.drawn ?? [], totals, tally: totals.map((t) => ({ ...blank(), set: t })), voids: x.voids ?? 0, call: x.call ?? null, caller: x.caller ?? null, queue: x.queue ?? [],
  }
}
const reject = (s: SeaState, seat: number, action: unknown) => engine.validate(s, seat, action as SeaAction, ctx)
function act(s: SeaState, seat: number, action: SeaAction, c = ctx) {
  expect(engine.validate(s, seat, action, c)).toBeNull()
  return engine.reduce(s, seat, action, c)
}
const names = (events: GameEvent[]) => events.map((e) => e.type)
const VIEWS = (n: number) => [...Array.from({ length: n }, (_, i) => i), null]
/** 牌面 7 分整：7 = 贝壳 4 张 6 分 + 螃蟹一对 */
const SEVEN = () => cards('shell', 'shell', 'shell', 'shell', 'crab', 'crab')

describe('58 张牌', () => {
  const KIND_COUNT: Record<Kind, number> = { crab: 9, boat: 8, fish: 7, swimmer: 5, shark: 5, shell: 6, octopus: 5, penguin: 3, sailor: 2, lighthouse: 1, shoal: 1, colony: 1, captain: 1, mermaid: 4 }
  const COLOR_COUNT: Record<Color, number> = { navy: 9, sky: 9, black: 8, yellow: 8, green: 6, purple: 4, gray: 4, peach: 3, pink: 2, orange: 1, white: 4 }
  it('种类张数与颜色张数都对得上', () => {
    expect(TOTAL).toBe(58)
    for (const kind of KINDS) expect(CARDS.filter((c) => c.kind === kind), kind).toHaveLength(KIND_COUNT[kind])
    for (const color of COLORS) expect(CARDS.filter((c) => c.color === color), color).toHaveLength(COLOR_COUNT[color])
    expect(CARDS.every((c) => (c.kind === 'mermaid') === (c.color === 'white'))).toBe(true)
  })
  it('同一种牌里没有两张同色，已经分到最散', () => {
    for (const row of Object.values(SPREAD)) { expect(row).toHaveLength(10); expect(Math.max(...row)).toBe(1) }
  })
  it.each([2, 3, 4])('%i 人开局：翻两张各成一堆，人人没有手牌，58 张一张不少', (n) => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 30; seed++) {
      const { state: s } = start(engine, n, {}, seed)
      expect([...s.deck, ...s.piles.flat()].sort((a, b) => a - b)).toEqual(Array.from({ length: 58 }, (_, i) => i))
      expect(s.piles.map((p) => p.length)).toEqual([1, 1])
      expect(s).toMatchObject({ left: 56, counts: Array(n).fill(0), phase: 'draw', goal: [40, 35, 30][n - 2] })
      first.add(s.turn)
    }
    expect(first.size).toBe(n)
    expect(goalOf(n, true)).toBe([20, 18, 15][n - 2])
  })
})

describe('计分', () => {
  it('贝壳、章鱼、企鹅、水手按张数查表', () => {
    const table = { shell: [0, 2, 4, 6, 8, 10], octopus: [0, 3, 6, 9, 12], penguin: [1, 3, 5], sailor: [0, 5] }
    for (const [kind, list] of Object.entries(table)) list.forEach((want, i) => expect(points(...Array<string>(i + 1).fill(kind)), `${kind} ${i + 1} 张`).toBe(want))
    for (const [kind, list] of Object.entries(LADDER)) expect(list).toHaveLength(CARDS.filter((c) => c.kind === kind).length + 1)
  })
  it('倍数牌：灯塔看船、鱼群看鱼、企鹅群看企鹅、船长看水手', () => {
    expect(points('lighthouse')).toBe(0)
    expect(points('lighthouse', 'boat', 'boat', 'boat')).toBe(1 + 3)
    expect(points('shoal', 'fish', 'fish', 'fish', 'fish')).toBe(2 + 4)
    expect(points('colony', 'penguin', 'penguin')).toBe(3 + 4)
    expect(points('captain', 'sailor')).toBe(3)
    expect(points('captain', 'sailor', 'sailor')).toBe(5 + 6)
  })
  it('手里没打出的对子和桌面上的一样计分，倍数牌也数桌面上的', () => {
    const [a, b, c, d, tower] = cards('boat', 'boat', 'boat', 'boat', 'lighthouse') as [number, number, number, number, number]
    expect(pointsOf(setup(2, { hands: [[a, b, c, d, tower]] }), 0)).toBe(2 + 4)
    expect(pointsOf(setup(2, { hands: [[c, d, tower]], table: [[[a, b]]] }), 0)).toBe(2 + 4)
    expect(pointsOf(setup(2, { hands: [[tower]], table: [[[a, b], [c, d]]] }), 0)).toBe(2 + 4)
  })
  it('一张牌不能同时算进两个对子', () => {
    expect(points('crab', 'crab', 'crab')).toBe(1)
    expect(points('swimmer', 'swimmer', 'shark')).toBe(1)
    expect(points('swimmer', 'swimmer', 'shark', 'shark')).toBe(2)
    expect(points('swimmer', 'swimmer')).toBe(0)
    expect(points('crab', 'boat', 'fish', 'swimmer')).toBe(0)
  })
  it('美人鱼依次按最多、第二多的颜色计分，自己算白色牌', () => {
    expect(points('mermaid')).toBe(1)
    expect(points('mermaid', 'mermaid', 'mermaid')).toBe(3)
    const three = ['crab:navy', 'boat:navy', 'fish:navy'], two = ['shell:sky', 'octopus:sky']
    expect(points('mermaid', ...three, ...two)).toBe(3)
    expect(points('mermaid', 'mermaid', ...three, ...two)).toBe(3 + 2)
    expect(points('mermaid', 'mermaid', 'mermaid', ...three, ...two)).toBe(3 + 3 + 2)
    // 同一种颜色只能用一次：白色 2 张、深蓝 1 张
    expect(points('mermaid', 'mermaid', 'swimmer:navy')).toBe(2 + 1)
    expect(scoreOf(cards('mermaid', 'mermaid', 'swimmer:navy')).lines.map((l) => l.detail)).toEqual(['白 2 张', '深蓝 1 张'])
  })
  it('花色奖励是最多的那种颜色的张数，白色也算；构成明细加起来等于牌面分', () => {
    expect(scoreOf(cards('mermaid', 'mermaid', 'mermaid', 'crab:navy', 'boat:navy'))).toMatchObject({ bonus: 3, bonusColor: '白' })
    expect(scoreOf(cards('mermaid', 'crab:navy', 'boat:navy'))).toMatchObject({ bonus: 2, bonusColor: '深蓝' })
    expect(scoreOf([]).bonus).toBe(0)
    const rng = rngFrom(5)
    for (let i = 0; i < 200; i++) {
      const hand = Array.from({ length: 58 }, (_, id) => id).filter(() => rng() < 0.25), s = scoreOf(hand)
      expect(s.lines.reduce((sum, l) => sum + l.points, 0)).toBe(s.points)
      expect(s.parts.pair + s.parts.set + s.parts.mult + s.parts.mermaid).toBe(s.points)
    }
  })
})

describe('拿牌', () => {
  it('摸 2 留 1：另一张放到弃牌堆；两堆都有牌时任选', () => {
    const [a, b] = cards('shell', 'octopus') as [number, number], s = setup(2, { phase: 'draw', deck: [...cards('crab'), a, b] })
    const drawn = act(s, 0, { type: 'draw' }).state
    expect(drawn).toMatchObject({ phase: 'choose', left: 1, counts: [0, 0] })
    expect([...drawn.drawn].sort()).toEqual([a, b].sort())
    expect(reject(drawn, 0, { type: 'take', pile: 0 })).toContain('留 1 张')
    for (const pile of [0, 1]) {
      const next = act(drawn, 0, { type: 'keep', card: a, pile }).state
      expect(next).toMatchObject({ phase: 'act', drawn: [], turn: 0 })
      expect(next.hands[0]).toEqual([a])
      expect(next.piles[pile]!.at(-1)).toBe(b)
    }
  })
  it('有空弃牌堆时必须先放空堆；两堆都空时任选', () => {
    const drawn = cards('shell', 'octopus'), base = { phase: 'choose' as const, drawn }
    const one = setup(2, { ...base, piles: [cards('crab'), []] })
    expect(reject(one, 0, { type: 'keep', card: drawn[0], pile: 0 })).toContain('空堆')
    expect(reject(one, 0, { type: 'keep', card: drawn[0], pile: 1 })).toBeNull()
    const both = setup(2, { ...base, piles: [[], []] })
    for (const pile of [0, 1]) expect(reject(both, 0, { type: 'keep', card: drawn[0], pile })).toBeNull()
  })
  it('拿弃牌堆顶：只能拿顶上那张，空堆不能拿，一个回合只拿一次', () => {
    const pile = cards('crab', 'boat', 'fish'), s = setup(2, { phase: 'draw', piles: [pile, []] })
    expect(reject(s, 0, { type: 'take', pile: 1 })).toContain('空')
    const next = act(s, 0, { type: 'take', pile: 0 }).state
    expect(next.hands[0]).toEqual([pile[2]])
    expect(next.piles[0]).toEqual(pile.slice(0, 2))
    expect(reject(next, 0, { type: 'draw' })).toContain('已经拿过')
    expect(reject(next, 0, { type: 'take', pile: 0 })).toContain('已经拿过')
    expect(reject(next, 1, { type: 'end' })).toBe('还没轮到你')
  })
  it('牌堆只剩 1 张：直接留下；空了只能拿弃牌；都空了直接进入打对子', () => {
    const last = card('shell'), s = act(setup(2, { phase: 'draw', deck: [last] }), 0, { type: 'draw' }).state
    expect(s).toMatchObject({ phase: 'act', left: 0, drawn: [] })
    expect(s.hands[0]).toEqual([last])
    expect(reject(setup(2, { phase: 'draw', deck: [] }), 0, { type: 'draw' })).toContain('空')
    const boats = cards('boat', 'boat'), none = act(setup(2, { hands: [boats], deck: [], piles: [[], []] }), 0, { type: 'pair', cards: boats }).state
    expect(none).toMatchObject({ phase: 'act', turn: 0 })
  })
})

describe('对子效果', () => {
  it('只有合法的两张能凑对，打出后放到桌面且分数不变', () => {
    expect(pairKind(...(cards('crab', 'crab') as [number, number]))).toBe('crab')
    expect(pairKind(...(cards('shark', 'swimmer') as [number, number]))).toBe('hunt')
    for (const [a, b] of [['swimmer', 'swimmer'], ['shark', 'shark'], ['shell', 'shell'], ['crab', 'boat'], ['mermaid', 'mermaid']] as const) expect(pairKind(...(cards(a, b) as [number, number]))).toBeNull()
    const hand = cards('fish', 'fish', 'fish', 'shell'), s = setup(2, { hands: [hand] })
    expect(reject(s, 0, { type: 'pair', cards: [hand[0], hand[3]] })).toContain('凑不成')
    expect(reject(s, 0, { type: 'pair', cards: [hand[0], hand[0]] })).toContain('凑不成')
    expect(reject(s, 0, { type: 'pair', cards: cards('crab', 'crab') })).toContain('手里')
    expect(reject(s, 0, { type: 'pair', cards: hand.slice(0, 2), target: 1 })).toContain('不需要')
    const next = act(s, 0, { type: 'pair', cards: hand.slice(0, 2) }).state
    expect(next.table[0]).toEqual([hand.slice(0, 2)])
    expect(next.phase).toBe('act')
  })
  it('一个回合能打出多个对子', () => {
    const hand = cards('fish', 'fish', 'fish', 'fish'), deck = cards('shell', 'octopus', 'penguin')
    let s = setup(2, { hands: [hand], deck })
    expect(pairsOf(hand)).toHaveLength(1)
    s = act(s, 0, { type: 'pair', cards: hand.slice(0, 2) }).state
    s = act(s, 0, { type: 'pair', cards: hand.slice(2) }).state
    expect(s.table[0]).toHaveLength(2)
    expect(s).toMatchObject({ left: 1, turn: 0, phase: 'act' })
  })
  it('螃蟹对：从任一弃牌堆挑任意一张；两堆都空时没有效果', () => {
    const crabs = cards('crab', 'crab'), piles = [cards('shell', 'octopus', 'penguin'), cards('sailor')], s = setup(2, { hands: [crabs], piles })
    const digging = act(s, 0, { type: 'pair', cards: crabs }).state
    expect(digging.phase).toBe('dig')
    expect(reject(digging, 0, { type: 'end' })).toContain('挑 1 张')
    expect(reject(digging, 0, { type: 'dig', card: card('lighthouse') })).toContain('没有这张')
    const deep = act(digging, 0, { type: 'dig', card: piles[0]![0]! }).state
    expect(deep.hands[0]).toEqual([piles[0]![0]])
    expect(deep.piles).toEqual([piles[0]!.slice(1), piles[1]])
    expect(act(digging, 0, { type: 'dig', card: piles[1]![0]! }).state.piles[1]).toEqual([])
    const idle = act(setup(2, { hands: [crabs], piles: [[], []] }), 0, { type: 'pair', cards: crabs })
    expect(idle.state).toMatchObject({ phase: 'act', turn: 0 })
    expect(names(idle.events)).toContain('fizzle')
  })
  it('船对：同一个人马上再走一个回合，可以连着来', () => {
    const boats = cards('boat', 'boat', 'boat', 'boat')
    let s = act(setup(3, { hands: [boats] }), 0, { type: 'pair', cards: boats.slice(0, 2) }).state
    expect(s).toMatchObject({ turn: 0, phase: 'draw' })
    expect(reject(s, 0, { type: 'end' })).toBe('先拿一张牌')
    s = act(s, 0, { type: 'take', pile: 0 }).state
    s = act(s, 0, { type: 'pair', cards: boats.slice(2) }).state
    expect(s).toMatchObject({ turn: 0, phase: 'draw' })
    s = act(act(s, 0, { type: 'take', pile: 1 }).state, 0, { type: 'end' }).state
    expect(s).toMatchObject({ turn: 1, phase: 'draw' })
  })
  it('鱼对：牌堆剩 1 张时摸走它，剩 0 张没有效果', () => {
    const fish = cards('fish', 'fish'), last = card('shell')
    const one = act(setup(2, { hands: [fish], deck: [last] }), 0, { type: 'pair', cards: fish }).state
    expect(one).toMatchObject({ left: 0, phase: 'act' })
    expect(one.hands[0]).toEqual([last])
    const none = act(setup(2, { hands: [fish], deck: [] }), 0, { type: 'pair', cards: fish })
    expect(none.state.hands[0]).toEqual([])
    expect(names(none.events)).toContain('fizzle')
  })
  it('泳者 + 鲨鱼：从指定对手手里随机偷 1 张，每张都可能', () => {
    const hunt = cards('swimmer', 'shark'), foe = cards('shell', 'octopus', 'penguin'), s = setup(3, { hands: [hunt, foe, []] }), got = new Set<number>()
    expect(reject(s, 0, { type: 'pair', cards: hunt })).toContain('选一名')
    expect(reject(s, 0, { type: 'pair', cards: hunt, target: 2 })).toContain('没有牌')
    expect(reject(s, 0, { type: 'pair', cards: hunt, target: 0 })).toContain('自己')
    for (let rand = 1; rand < 40; rand++) {
      const next = act(s, 0, { type: 'pair', cards: hunt, target: 1 }, { rand, now: 0 }).state
      expect(next.counts).toEqual([1, 2, 0])
      expect([...next.hands[0]!, ...next.hands[1]!].sort()).toEqual([...foe].sort())
      got.add(next.hands[0]![0]!)
    }
    expect(got.size).toBe(3)
  })
  it('所有对手都没手牌：可以打出，没有效果', () => {
    const hunt = cards('swimmer', 'shark'), s = setup(3, { hands: [hunt] })
    expect(reject(s, 0, { type: 'pair', cards: hunt, target: 1 })).toContain('没有能偷的')
    const next = act(s, 0, { type: 'pair', cards: hunt })
    expect(next.state.table[0]).toEqual([hunt])
    expect(names(next.events)).toContain('fizzle')
  })
})

describe('喊停', () => {
  it('不足 7 分不能喊，满 7 分才行；手里和桌面一起算', () => {
    const hand = SEVEN(), six = hand.slice(0, 5)
    for (const type of ['stop', 'last'] as const) {
      expect(reject(setup(2, { hands: [six] }), 0, { type })).toBe('现在 6 分，满 7 分才能喊')
      expect(reject(setup(2, { hands: [hand] }), 0, { type })).toBeNull()
      expect(reject(setup(2, { hands: [hand], phase: 'draw' }), 0, { type })).toBe('先拿一张牌')
    }
    expect(canCall(setup(2, { hands: [hand.slice(0, 4)], table: [[hand.slice(4)]] }), 0)).toBe(true)
  })
  it('立刻停：所有人都得牌面分，没有花色奖励', () => {
    const s = act(setup(3, { hands: [SEVEN(), cards('penguin', 'penguin'), cards('swimmer')] }), 0, { type: 'stop' }).state
    expect(s).toMatchObject({ phase: 'rest', totals: [7, 3, 0], recap: { how: 'stop', caller: 0 } })
    expect(s.tally.every((t) => t.bonus === 0)).toBe(true)
  })
  /** 0 号喊最后机会，其他人拿一张弃牌就结束 */
  function lastRound(foeHands: number[][]) {
    const n = foeHands.length + 1
    let s = act(setup(n, { hands: [SEVEN(), ...foeHands], piles: [cards('swimmer', 'swimmer', 'swimmer'), []] }), 0, { type: 'last' }).state
    expect(s).toMatchObject({ call: 'last', caller: 0, turn: 1, phase: 'draw', queue: Array.from({ length: n - 1 }, (_, i) => i + 1) })
    for (let seat = 1; seat < n; seat++) {
      expect(s.turn).toBe(seat)
      s = act(s, seat, { type: 'take', pile: 0 }).state
      s = act(s, seat, { type: 'end' }).state
    }
    return s
  }
  const bonus = (s: SeaState, seat: number) => scoreOf(cardsOf(s, seat)).bonus
  it('最后机会成功：喊的人得牌面分加花色奖励，其他人只得花色奖励', () => {
    const s = lastRound([cards('penguin', 'penguin'), cards('octopus:navy', 'octopus:sky')])
    expect(s.recap).toMatchObject({ how: 'last', caller: 0, success: true })
    expect(s.totals).toEqual([7 + bonus(s, 0), bonus(s, 1), bonus(s, 2)])
    expect(bonus(s, 0)).toBeGreaterThan(0)
  })
  it('最后机会失败：喊的人只得花色奖励，其他人得牌面分', () => {
    const s = lastRound([cards('octopus', 'octopus', 'octopus', 'octopus'), cards('penguin')])
    expect(s.recap).toMatchObject({ how: 'last', success: false })
    expect(s.totals).toEqual([bonus(s, 0), 9, 1])
  })
  it('打平也算喊的人成功', () => {
    const s = lastRound([[...cards('octopus', 'octopus', 'octopus'), card('penguin')]])
    expect(pointsOf(s, 1)).toBe(7)
    expect(s.recap!.success).toBe(true)
    expect(s.totals).toEqual([7 + bonus(s, 0), bonus(s, 1)])
  })
  it('最后机会里不能再喊；船对能多走一个回合；走完一圈才结算', () => {
    const boats = cards('boat', 'boat')
    let s = act(setup(3, { hands: [SEVEN(), [...boats, ...cards('octopus', 'octopus', 'octopus', 'octopus')], []] }), 0, { type: 'last' }).state
    s = act(s, 1, { type: 'take', pile: 0 }).state
    expect(reject(s, 1, { type: 'stop' })).toContain('已经有人喊了')
    expect(reject(s, 1, { type: 'last' })).toContain('已经有人喊了')
    s = act(s, 1, { type: 'pair', cards: boats }).state
    expect(s).toMatchObject({ turn: 1, phase: 'draw', queue: [1, 2] })
    s = act(act(s, 1, { type: 'take', pile: 1 }).state, 1, { type: 'end' }).state
    expect(s).toMatchObject({ turn: 2, queue: [2], recap: null })
  })
  it('喊过最后机会的人不能被偷，手牌对所有人亮出', () => {
    const hunt = cards('swimmer', 'shark'), hand = SEVEN()
    let s = act(setup(3, { hands: [hand, hunt, cards('penguin')] }), 0, { type: 'last' }).state
    for (const seat of [1, 2, null]) expect(engine.view!(s, seat).hands[0]).toEqual(hand)
    s = act(s, 1, { type: 'take', pile: 0 }).state
    expect(reject(s, 1, { type: 'pair', cards: hunt, target: 0 })).toContain('不能再被偷')
    expect(reject(s, 1, { type: 'pair', cards: hunt, target: 2 })).toBeNull()
    // 两人局里只剩喊的人可偷：打出没有效果
    let duo = act(setup(2, { hands: [hand, hunt] }), 0, { type: 'last' }).state
    duo = act(duo, 1, { type: 'take', pile: 0 }).state
    expect(names(act(duo, 1, { type: 'pair', cards: hunt }).events)).toContain('fizzle')
  })
  it('走完最后一回合的人亮出手牌、不能再被偷；船对多走的那个回合走完才算', () => {
    const hunt = cards('swimmer', 'shark'), boats = cards('boat', 'boat'), rest = cards('penguin', 'octopus')
    let s = act(setup(4, { hands: [SEVEN(), [...boats, ...rest], hunt, cards('shell')], piles: [cards('fish', 'fish', 'fish', 'fish'), []] }), 0, { type: 'last' }).state
    s = act(s, 1, { type: 'take', pile: 0 }).state
    s = act(s, 1, { type: 'pair', cards: boats }).state
    // 船对又得了一个回合：还没走完，手牌照样盖着
    for (const v of [0, 2, 3, null]) expect(engine.view!(s, v).hands[1]).toEqual([])
    s = act(s, 1, { type: 'take', pile: 0 }).state
    const ended = act(s, 1, { type: 'end' })
    s = ended.state
    const open = [...rest, ...cards('fish', 'fish', 'fish', 'fish').slice(2)].sort()
    for (const v of [0, 1, 2, 3, null]) {
      expect([...engine.view!(s, v).hands[1]!].sort()).toEqual(open)
      expect([...engine.viewEvents!(ended.events, v, s).find((e) => e.type === 'end')!.cards].sort()).toEqual(open)
      if (v !== 2) expect(engine.view!(s, v).hands[2]).toEqual([])
    }
    s = act(s, 2, { type: 'take', pile: 0 }).state
    expect(preyOf(s, 2)).toEqual([3])
    expect(reject(s, 2, { type: 'pair', cards: hunt, target: 1 })).toContain('走完')
    expect(reject(s, 2, { type: 'pair', cards: hunt, target: 0 })).toContain('喊了最后机会')
    expect(reject(s, 2, { type: 'pair', cards: hunt, target: 3 })).toBeNull()
    for (const level of ['easy', 'normal', 'hard'] as const) for (let seed = 1; seed < 6; seed++) {
      const a = engine.ai(engine.view!(s, 2), 2, level, rngFrom(seed))
      if (a.type === 'pair') expect(a.target).toBe(3)
    }
    // 最后走的人没有能偷的对象：打得出去，但没有效果
    s = act(s, 2, { type: 'end' }).state
    const late = { ...s, hands: s.hands.map((h, i) => (i === 3 ? hunt : i === 2 ? cards('shell') : h)), counts: [6, 4, 1, 2], phase: 'act' as const }
    expect(preyOf(late, 3)).toEqual([])
    expect(names(act(late, 3, { type: 'pair', cards: hunt }).events)).toContain('fizzle')
  })
  it('平常结束回合不亮牌', () => {
    const s = act(setup(3, { hands: [cards('penguin'), cards('shell'), []] }), 0, { type: 'end' })
    expect(s.events.find((e) => e.type === 'end')).toEqual({ type: 'end', seat: 0 })
    expect(engine.view!(s.state, 1).hands[0]).toEqual([])
  })
  it('牌堆摸空之后最后机会照样走完，不会作废', () => {
    let s = act(setup(2, { hands: [SEVEN()], deck: [], piles: [[], []] }), 0, { type: 'last' }).state
    expect(s).toMatchObject({ turn: 1, phase: 'act' })
    s = act(s, 1, { type: 'end' }).state
    expect(s.recap).toMatchObject({ how: 'last', success: true })
  })
})

describe('四张美人鱼', () => {
  const all = cards('mermaid', 'mermaid', 'mermaid', 'mermaid'), three = all.slice(0, 3), last = all[3]!
  function wins(s: SeaState, seat: number) {
    expect(s).toMatchObject({ phase: 'over', winners: [seat], recap: { how: 'mermaid' } })
    expect(engine.result(s)).toMatchObject({ winners: [seat] })
    expect(engine.active(s)).toEqual([])
  }
  it('摸 2 选 1 留下', () => wins(act(setup(2, { hands: [three], phase: 'choose', drawn: [last, card('crab')], totals: [0, 30] }), 0, { type: 'keep', card: last, pile: 0 }).state, 0))
  it('摸到牌堆最后一张', () => wins(act(setup(2, { hands: [three], phase: 'draw', deck: [last] }), 0, { type: 'draw' }).state, 0))
  it('鱼对摸到', () => { const fish = cards('fish', 'fish'); wins(act(setup(2, { hands: [[...three, ...fish]], deck: [last] }), 0, { type: 'pair', cards: fish }).state, 0) })
  it('偷到', () => { const hunt = cards('swimmer', 'shark'); wins(act(setup(2, { hands: [[...three, ...hunt], [last]] }), 0, { type: 'pair', cards: hunt, target: 1 }).state, 0) })
  it('从弃牌堆顶拿到', () => wins(act(setup(2, { hands: [[], three], phase: 'draw', turn: 1, piles: [[last], []] }), 1, { type: 'take', pile: 0 }).state, 1))
  it('用螃蟹对从弃牌堆翻到', () => {
    const crabs = cards('crab', 'crab'), s = act(setup(2, { hands: [[...three, ...crabs]], piles: [[last, card('shell')], []] }), 0, { type: 'pair', cards: crabs }).state
    wins(act(s, 0, { type: 'dig', card: last }).state, 0)
  })
  it('最后机会里集齐也马上获胜；弃掉第四张不算', () => {
    let s = act(setup(2, { hands: [SEVEN(), three], piles: [[last], []] }), 0, { type: 'last' }).state
    s = act(s, 1, { type: 'take', pile: 0 }).state
    wins(s, 1)
    const other = card('crab')
    expect(act(setup(2, { hands: [three], phase: 'choose', drawn: [last, other] }), 0, { type: 'keep', card: other, pile: 0 }).state.phase).toBe('act')
  })
})

describe('一局与一场的结束', () => {
  it('下一局由结束上一局的人的下家先手：喊停的按喊的人算，作废按最后行动的人算', () => {
    const next = (s: SeaState) => { let now = s; for (const seat of [0, 1, 2]) now = act(now, seat, { type: 'ready' }).state; return now }
    // 这一局是 0 号先手，1 号喊停：下一局 2 号先手
    const stop = act(setup(3, { hands: [[], SEVEN()], turn: 1 }), 1, { type: 'stop' }).state
    expect(next(stop)).toMatchObject({ starter: 2, turn: 2 })
    expect(act(stop, 0, { type: 'next' }, { rand: 5, now: 1e9 }).state.starter).toBe(2)
    // 2 号喊最后机会，最后走完的是 1 号：仍按喊的人算，0 号先手
    let last = act(setup(3, { hands: [[], [], SEVEN()], turn: 2, deck: [], piles: [[], []] }), 2, { type: 'last' }).state
    last = act(act(last, 0, { type: 'end' }).state, 1, { type: 'end' }).state
    expect(last.recap!.how).toBe('last')
    expect(next(last)).toMatchObject({ starter: 0, turn: 0 })
    // 摸空作废：最后行动的是 2 号
    expect(next(act(setup(3, { turn: 2, deck: [] }), 2, { type: 'end' }).state)).toMatchObject({ starter: 0, turn: 0 })
    expect(next(act(setup(3, { turn: 1, deck: [], voids: DRAIN_AT - 1 }), 1, { type: 'end' }).state)).toMatchObject({ starter: 2, turn: 2 })
    // 一桌 AI：由下一局的先手代为继续
    expect(engine.active({ ...stop, humans: [false, false, false] })).toEqual([2])
    expect(engine.active({ ...last, humans: [false, false, false] })).toEqual([0])
  })
  it('牌堆摸空没人喊停：作废，谁都不得分', () => {
    const s = act(setup(3, { hands: [SEVEN()], deck: [], totals: [10, 5, 3] }), 0, { type: 'end' }).state
    expect(s).toMatchObject({ phase: 'rest', voids: 1, totals: [10, 5, 3], recap: { how: 'void' } })
    let next = s
    for (const seat of [0, 1, 2]) next = act(next, seat, { type: 'ready' }).state
    expect(next).toMatchObject({ phase: 'draw', starter: 1, turn: 1, round: s.round + 1, left: 56, counts: [0, 0, 0], voids: 1 })
  })
  it('摸空的那个回合里仍然可以喊停', () => {
    expect(act(setup(2, { hands: [SEVEN()], deck: [] }), 0, { type: 'stop' }).state.recap!.how).toBe('stop')
  })
  it(`连续作废到第 ${DRAIN_AT} 次改按牌面分结算，之后重新计数`, () => {
    const s = act(setup(2, { hands: [SEVEN(), cards('penguin')], deck: [], voids: DRAIN_AT - 1 }), 0, { type: 'end' }).state
    expect(s).toMatchObject({ phase: 'rest', voids: 0, totals: [7, 1], recap: { how: 'drain' } })
  })
  it('局数上限：到顶后累计分最高的人获胜', () => {
    const s = act({ ...setup(2, { hands: [SEVEN()], deck: [], totals: [3, 8] }), round: ROUND_CAP }, 0, { type: 'end' }).state
    expect(s).toMatchObject({ phase: 'over', winners: [1] })
    expect(engine.result(s)!.reason).toContain(String(ROUND_CAP))
  })
  it('同一局多人过线取最高，同分比最后一局，仍相同才并列', () => {
    const hands = [SEVEN(), cards('octopus', 'octopus', 'octopus', 'octopus')]
    expect(engine.result(act(setup(2, { hands, totals: [35, 32] }), 0, { type: 'stop' }).state)).toMatchObject({ winners: [0], scores: [42, 41] })
    expect(engine.result(act(setup(2, { hands, totals: [35, 34] }), 0, { type: 'stop' }).state)).toMatchObject({ winners: [1], scores: [42, 43] })
    // 同为 42 分：1 号最后一局得 9 分，多过 0 号的 7 分
    const tie = act(setup(2, { hands, totals: [35, 33] }), 0, { type: 'stop' }).state
    expect(engine.result(tie)).toMatchObject({ winners: [1], scores: [42, 42], reason: expect.stringContaining('同为 42 分，最后一局得分更高') })
    // 总分和最后一局都一样，才并列
    const even = [SEVEN(), [...cards('octopus:navy', 'octopus:sky', 'octopus:black'), card('penguin')]]
    expect(engine.result(act(setup(2, { hands: even, totals: [35, 35] }), 0, { type: 'stop' }).state)).toMatchObject({ winners: [0, 1], scores: [42, 42], reason: expect.stringContaining('同时以 42 分') })
    // 最后一局得分最高、但累计不是最高的人不算
    expect(engine.result(act(setup(3, { hands: [SEVEN(), even[1]!, hands[1]!], totals: [35, 35, 20] }), 0, { type: 'stop' }).state)).toMatchObject({ winners: [0, 1] })
    expect(engine.result(act(setup(2, { hands, totals: [32, 30] }), 0, { type: 'stop' }).state)).toBeNull()
  })
  it('局间：真人都确认才开下一局；到点可以自动继续', () => {
    const s = act(setup(2, { hands: [SEVEN()] }), 0, { type: 'stop' }).state
    expect(engine.active(s)).toEqual([0, 1])
    const one = act(s, 1, { type: 'ready' }).state
    expect(engine.active(one)).toEqual([0])
    expect(reject(one, 1, { type: 'ready' })).toContain('已经准备好')
    expect(reject(one, 0, { type: 'next' })).toContain('时间')
    const due = engine.deadline!(one)!
    expect(due).toMatchObject({ seat: 0, action: { type: 'next' } })
    expect(act(one, 0, { type: 'next' }, { rand: 5, now: due.at }).state).toMatchObject({ phase: 'draw', round: s.round + 1 })
    // 只有一位真人时不限时
    const solo = engine.init(seats(3).map((p) => ({ ...p, kind: p.seat ? 'ai' : 'human' })), 1, engine.defaultOptions, 0)
    const rest = act({ ...solo, hands: [SEVEN(), [], []], counts: [6, 0, 0], phase: 'act', turn: 0 }, 0, { type: 'stop' }).state
    expect(engine.active(rest)).toEqual([0])
    expect(engine.deadline!(rest)).toBeNull()
  })
})

describe('隐藏信息', () => {
  it('摸到的两张、留下的那张只有本人知道', () => {
    const s = start(engine, 3, {}, 9).state, seat = s.turn, { state: drawn, events } = act(s, seat, { type: 'draw' })
    for (const v of VIEWS(3)) {
      expect(engine.view!(drawn, v).drawn).toEqual(v === seat ? drawn.drawn : [])
      expect(engine.viewEvents!(events, v, drawn).find((e) => e.type === 'draw')!.cards).toEqual(v === seat ? drawn.drawn : null)
    }
    const keep = act(drawn, seat, { type: 'keep', card: drawn.drawn[0]!, pile: 0 })
    for (const v of VIEWS(3)) {
      expect(engine.view!(keep.state, v).hands[seat]).toEqual(v === seat ? [drawn.drawn[0]] : [])
      expect(engine.viewEvents!(keep.events, v, keep.state)[0]).toMatchObject({ drop: drawn.drawn[1], card: v === seat ? drawn.drawn[0] : null })
    }
  })
  it('被偷的牌只有两名当事人知道；旁观者原先记得的不再算数', () => {
    const hunt = cards('swimmer', 'shark'), foe = cards('shell', 'octopus'), s = setup(4, { hands: [hunt, foe, [], []] })
    s.known = s.known.map((row, i) => row.map((list, j) => (j === 1 && i !== 1 ? [foe[0]!] : list)))
    const { state, events } = act(s, 0, { type: 'pair', cards: hunt, target: 1 }), stolen = state.hands[0]![0]!
    for (const v of VIEWS(4)) expect(engine.viewEvents!(events, v, state).find((e) => e.type === 'steal')!.card).toBe(v === 0 || v === 1 ? stolen : null)
    expect(engine.view!(state, 1).known[1]![0]).toEqual([stolen])
    for (const v of [2, 3]) { expect(engine.view!(state, v).known[v]![1]).toEqual([]); expect(engine.view!(state, v).known[v]![0]).toEqual([]) }
    expect(engine.view!(state, 0).known.slice(1).flat(2)).toEqual([])
  })
  it('自对弈全程：视图与事件里没有不该看到的牌', () => {
    for (const n of [2, 3, 4]) {
      const rng = rngFrom(n * 31)
      let s = engine.init(seats(n), n, engine.defaultOptions, 0)
      for (let i = 0; i < 500 && !engine.result(s); i++) {
        const seat = engine.active(s)[0]!, { state, events } = act(s, seat, engine.ai(engine.view!(s, seat), seat, 'normal', rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 })
        for (const v of VIEWS(n)) {
          const view = engine.view!(state, v), text = JSON.stringify(view)
          expect(view.deck).toEqual([])
          expect(view.left).toBe(state.deck.length)
          expect(text).not.toMatch(/undefined|NaN/)
          view.hands.forEach((hand, j) => {
            const open = j === v || (state.call === 'last' && !state.queue.includes(j)) || (!!state.recap && state.recap.how !== 'void' && (state.recap.how !== 'mermaid' || state.winners.includes(j)))
            expect(hand).toEqual(open ? state.hands[j] : [])
            // 记得的牌必须真的在他手里，而且来路公开
            if (v !== null && j !== v) for (const c of view.known[v]![j]!) expect(state.hands[j]).toContain(c)
          })
          view.known.forEach((row, j) => { if (j !== v) expect(row.flat()).toEqual([]) })
          for (const e of engine.viewEvents!(events, v, state)) {
            if (['keep', 'gain'].includes(e.type) && e.seat !== v) expect(e.card).toBeNull()
            if (e.type === 'draw' && e.seat !== v) expect(e.cards).toBeNull()
          }
        }
        s = state
      }
    }
  })
  it('AI 只用自己看得到的牌推算：没露面的牌包含对手的暗牌，上下界合理', () => {
    const foe = cards('shell', 'shell', 'penguin'), table = [[], [cards('crab', 'crab')]], s = setup(2, { hands: [cards('octopus'), foe], table, piles: [[], []] }), view = engine.view!(s, 0)
    for (const c of foe) expect(unseen(view, 0)).toContain(c)
    const b = bounds(view, 0, 1, rngFrom(3))
    expect(b.low).toBe(1)
    expect(b.mean).toBeGreaterThanOrEqual(b.low)
    expect(b.high).toBeGreaterThanOrEqual(b.mean - 1)
  })
})

describe('健壮性', () => {
  it('畸形动作都给出原因，不抛错', () => {
    const junk = [null, undefined, 1, 'draw', [], {}, { type: null }, { type: {} }, { type: 'nope' }, { type: 'take' }, { type: 'take', pile: 0.5 }, { type: 'take', pile: '0' }, { type: 'take', pile: 2 }, { type: 'keep' }, { type: 'keep', card: 1.5, pile: 0 }, { type: 'keep', card: 999, pile: 0 }, { type: 'keep', card: null, pile: null },
      { type: 'pair' }, { type: 'pair', cards: null }, { type: 'pair', cards: 'ab' }, { type: 'pair', cards: [1] }, { type: 'pair', cards: [1, 2, 3] }, { type: 'pair', cards: [-1, 99] }, { type: 'pair', cards: [{}, []] }, { type: 'dig' }, { type: 'dig', card: -1 }, { type: 'dig', card: [] }]
    const hunt = cards('swimmer', 'shark')
    const states = [setup(2, { phase: 'draw', piles: [[], []] }), setup(2, { phase: 'choose', drawn: cards('crab', 'boat') }), setup(2, { phase: 'dig' }), setup(2, { hands: [hunt, cards('shell')] }), act(setup(2, { hands: [SEVEN()] }), 0, { type: 'stop' }).state]
    for (const s of states) for (const a of junk) { const reason = reject(s, 0, a); expect(typeof reason, JSON.stringify(a)).toBe('string'); expect(reason!.length).toBeGreaterThan(3) }
    for (const target of ['1', 1.5, -1, 9, {}, [1]]) expect(typeof reject(states[3]!, 0, { type: 'pair', cards: hunt, target })).toBe('string')
    for (const seat of [-1, 5, 0.5, NaN]) expect(typeof reject(states[0]!, seat, { type: 'draw' })).toBe('string')
  })
  it('解说覆盖每种动作，完整状态和脱敏状态都不报错；明细相加等于总分', () => {
    const seen = new Set<string>()
    for (const n of [2, 3, 4]) {
      const rng = rngFrom(n * 101)
      let s = engine.init(seats(n), n + 40, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, rng() < 0.5 ? 'normal' : 'easy', rng)
        seen.add(a.type)
        for (const v of [s, ...VIEWS(n).map((x) => engine.view!(s, x))]) {
          const e = explain(v, seat, a)
          expect(e.text.length).toBeGreaterThan(3)
          expect(JSON.stringify(e)).not.toMatch(/undefined|NaN|null/)
        }
        s = act(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
        s.totals.forEach((t, i) => expect(sumOf(s.tally[i]!)).toBe(t))
      }
      const { breakdown } = summarize(s)
      expect(breakdown!.map((r) => r.label)).toEqual(['对子', '收集', '倍数', '美人鱼', '花色奖励'])
      expect(engine.result(s)!.scores).toEqual(s.totals.map((_, i) => breakdown!.reduce((sum, r) => sum + r.values[i]!, 0)))
    }
    expect([...seen].sort()).toEqual(['dig', 'draw', 'end', 'keep', 'last', 'pair', 'ready', 'stop', 'take'])
    expect(explain(setup(2), 0, { type: 'next' }).text).toContain('下一局')
  })
  it('复盘选了别人的视角：解说不说出他留下的是哪张，也不泄露他的分数', () => {
    const rng = rngFrom(17)
    let s = engine.init(seats(3), 5, engine.defaultOptions, 0), kept = 0, called = 0
    while (!engine.result(s) && s.round < 6) {
      const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, 'normal', rng), viewer = (seat + 1) % 3, e = explain(engine.view!(s, viewer), seat, a)
      if (a.type === 'keep') {
        kept++
        expect(JSON.stringify(e)).not.toContain(cardName(a.card))
        expect(JSON.stringify(e)).not.toMatch(/data-drawn|牌面分/)
      }
      if (a.type === 'stop' || a.type === 'last') { if (s.counts[seat]) { called++; expect(e.why).not.toMatch(/\d/) } }
      if (a.type === 'take' || a.type === 'dig') { expect(e.text).toMatch(/弃牌堆/); if (s.counts[seat]) expect(e.why).toBeUndefined() }
      s = act(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
    }
    expect(kept).toBeGreaterThan(5)
    expect(called).toBeGreaterThan(0)
  })
  it('任何时候 58 张牌一张不多一张不少', () => {
    playToEnd(engine, 4, { seeds: 2, difficulty: 'easy', check: (s) => {
      expect([...s.deck, ...s.drawn, ...s.piles.flat(), ...s.hands.flat(), ...s.table.flat(2)].sort((a, b) => a - b)).toEqual(CARDS.map((_, i) => i))
      expect(s.counts).toEqual(s.hands.map((h) => h.length))
      expect(s.table.flat().every((p) => pairKind(p[0]!, p[1]!) !== null)).toBe(true)
      if (s.phase !== 'over') expect(s.hands.every((h) => h.filter((c) => kindOf(c) === 'mermaid').length < 4)).toBe(true)
    } })
  })
  it('模块定义齐全', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true })
    expect(game.guide.tour).toHaveLength(3)
    expect(game.guide.flow).toHaveLength(3)
    expect(game.rules.length).toBeGreaterThan(5)
  })
})

describe('自对弈', () => {
  it.each([[2, 'easy'], [3, 'easy'], [4, 'easy'], [2, 'normal'], [3, 'normal'], [4, 'normal'], [2, 'hard'], [3, 'hard'], [4, 'hard']] as Array<[number, Difficulty]>)('%i 人 %s 档能打到结束', (n, difficulty) => {
    for (const s of playToEnd(engine, n, { seeds: difficulty === 'hard' ? 1 : 4, seedFrom: 50, difficulty })) {
      const top = Math.max(...s.totals)
      if (s.recap!.how === 'mermaid') continue
      const lead = s.totals.flatMap((t, i) => (t === top ? [i] : [])), late = lead.map((i) => sumOf(s.recap!.gains[i]!))
      expect(s.winners).toEqual(lead.filter((_, k) => late[k] === Math.max(...late)))
    }
  })
  it('快速局更早结束', () => {
    const rounds = (quick: boolean) => playToEnd(engine, 2, { seeds: 6, options: { quick } }).reduce((sum, s) => sum + s.round, 0)
    expect(rounds(true)).toBeLessThan(rounds(false))
  })
  /** 两人对局，强的一方轮流坐 0、1 号位；返回强方胜率 */
  function match(strong: Difficulty, weak: Difficulty, games: number) {
    let wins = 0, slowest = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 7919 + 13), hero = g % 2
      let s = engine.init(seats(2), g + 1, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, view = engine.view!(s, seat), began = performance.now(), a = engine.ai(view, seat, seat === hero ? strong : weak, rng)
        if (seat === hero) slowest = Math.max(slowest, performance.now() - began)
        s = engine.reduce(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(hero)) wins += 1 / winners.length
    }
    return { rate: wins / games, slowest }
  }
  it('大师明显强于普通和轻松，单步够快', () => {
    const easy = match('hard', 'easy', 10), normal = match('hard', 'normal', 12)
    expect(easy.rate).toBeGreaterThanOrEqual(0.8)
    expect(normal.rate).toBeGreaterThanOrEqual(0.65)
    expect(Math.max(easy.slowest, normal.slowest)).toBeLessThan(300)
  })
  it('普通强于轻松', () => expect(match('normal', 'easy', 80).rate).toBeGreaterThanOrEqual(0.62))
})
