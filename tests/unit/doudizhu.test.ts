import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { decide } from '../../src/games/doudizhu/ai'
import { arrange, beats, type Combo, comboName, follows, type Kind, rankOf, read, readings, sizeOf, sortCards, tally } from '../../src/games/doudizhu/combos'
import { engine } from '../../src/games/doudizhu/engine'
import { explain, summarize } from '../../src/games/doudizhu/explain'
import game from '../../src/games/doudizhu/index'
import { type DdzAction, type DdzOptions, type DdzState, nextOf, outside, REST_MS, robbing, timesOf, totalsOf } from '../../src/games/doudizhu/rules'
import { canBeat, moves, sure } from '../../src/games/doudizhu/sim'
import { comboOf, groupSize, leads, split, take } from '../../src/games/doudizhu/split'
import { deck } from '../../src/games/shared/cards'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1000 }
/** 「3 3 4 T J Q K A 2 x X」写成牌：同点数依次取黑红方梅，x 小王、X 大王；skip 让第二家从后面的花色取起 */
function cards(text: string, taken: string[] = []): string[] {
  const used = new Set(taken)
  return text.split(/\s+/).filter(Boolean).flatMap((w) => (w === 'x' || w === 'X' ? [w] : [...w])).map((c) => {
    const card = c === 'x' ? 'X1' : c === 'X' ? 'X2' : [...'SHDC'].map((s) => s + c).find((id) => !used.has(id))
    if (!card || used.has(card)) throw new Error(`没有这么多张 ${c}`)
    used.add(card)
    return card
  })
}
const kinds = (text: string) => readings(cards(text)).map((c) => `${c.kind}:${c.rank}:${c.len}`)
const combo = (text: string) => readings(cards(text))[0]!
/** 摆一个出牌阶段的局面：hands 按座位给，剩下的牌算已经打出 */
function setup(texts: string[], { landlord = 0, turn = landlord, last, ...extra }: Partial<Omit<DdzState, 'last'>> & { last?: [number, string] } = {}): DdzState {
  const taken: string[] = [], hands = texts.map((t) => { const got = cards(t, taken); taken.push(...got); return sortCards(got) })
  const s = start(engine, 3, {}, 3).state
  let laid: DdzState['last'] = null
  if (last) { const got = cards(last[1], taken); taken.push(...got); laid = { seat: last[0], cards: got, combo: readings(got)[0]! } }
  const gone = deck(true).filter((c) => !taken.includes(c))
  return {
    ...s, phase: 'play', landlord, turn, hands, counts: hands.map((h) => h.length), bottom: gone.slice(0, 3), bid: 1, bids: [{ seat: landlord, value: 1, rob: false }], last: laid, passes: laid ? (turn - laid.seat + 3) % 3 - 1 : 0,
    // 打出的牌随便算在谁头上，每家至少出过两手，免得误判春天
    moves: [0, 1, 2, 0, 1, 2].map((seat, i) => ({ seat, cards: gone.filter((_, k) => k % 6 === i) })).concat(laid ? [{ seat: laid.seat, cards: laid.cards }] : []), ...extra,
  }
}
const reject = (s: DdzState, seat: number, action: unknown, c = ctx) => engine.validate(s, seat, action as DdzAction, c)
function act(s: DdzState, seat: number, action: DdzAction, c = ctx) {
  expect(engine.validate(s, seat, action, c)).toBeNull()
  return engine.reduce(s, seat, action, c)
}
const play = (s: DdzState, text: string) => act(s, s.turn, { type: 'play', cards: pick(s.hands[s.turn]!, text) }).state
const pass = (s: DdzState) => act(s, s.turn, { type: 'pass' }).state
/** 从手牌里挑出 text 写的点数 */
function pick(hand: string[], text: string): string[] {
  const left = [...hand]
  return cards(text).map((c) => { const i = left.findIndex((h) => rankOf(h) === rankOf(c)); if (i < 0) throw new Error(`手里没有 ${c}`); return left.splice(i, 1)[0]! })
}
const think = (s: DdzState, difficulty: Difficulty, seed = 1) => decide(engine.view!(s, s.turn), s.turn, difficulty, rngFrom(seed))
const ranks = (a: DdzAction) => (a.type === 'play' ? a.cards.map(rankOf).sort((x, y) => x - y) : a.type)

describe('牌型识别', () => {
  it.each([
    ['3', 'single:3:1'], ['X', 'single:17:1'], ['22', 'pair:15:1'], ['222', 'triple:15:1'], ['4445', 'triple1:4:1'], ['444x', 'triple1:4:1'], ['44455', 'triple2:4:1'],
    ['34567', 'straight:7:5'], ['TJQKA', 'straight:14:5'], ['3456789TJQKA', 'straight:14:12'], ['334455', 'pairs:5:3'], ['QQKKAA', 'pairs:14:3'],
    ['333444', 'plane:4:2'], ['KKKAAA', 'plane:14:2'], ['33344456', 'plane1:4:2'], ['33344455', 'plane1:4:2'], ['3334445566', 'plane2:4:2'], ['3334445555', 'plane2:4:2'],
    ['444456', 'four2:4:1'], ['444455', 'four2:4:1'], ['4444 x X', 'four2:4:1'], ['44445566', 'four22:4:1'], ['7777', 'bomb:7:1'], ['x X', 'rocket:17:1'],
  ])('%s 是 %s', (text, want) => { expect(kinds(text)).toEqual([want]) })

  it.each([
    ['顺子不够 5 张', '3456'], ['顺子含 2', 'JQKA2'], ['顺子含王', 'QKA2 x'], ['A 不能当 1', 'A2345'], ['中间断开', '34568'], ['顺子里有对子', '345677'], ['连对只有 2 对', '3344'], ['连对含 2', 'KKAA22'], ['连对断开', '334466'],
    ['飞机含 2', 'AAA222'], ['飞机断开', '333555'], ['三带两张不同的单', '33345'], ['三带一对王', '333 x X'], ['飞机带的份数不够', '3334445'], ['飞机带一单一对', '333444566'], ['飞机带对里有单张', '3334445567'], ['四带三张', '4444567'], ['四带一对加两单', '44445567'], ['四带一张', '44445'], ['大王和 2', 'X2'], ['三张加四张', '3334444'],
  ])('%s：不成牌型', (_, text) => { expect(kinds(text)).toEqual([]) })

  it('四张同点只是炸弹，不当成三带一；带的牌不能和主体同点数', () => {
    expect(kinds('3333')).toEqual(['bomb:3:1'])
    expect(kinds('33334445')).toEqual([])
    expect(kinds('3333444455')).toEqual([])
  })
  it('四带二带的可以是一对，和带两单是同一种牌型', () => {
    expect(beats(combo('555566'), combo('444478'))).toBe(true)
    expect(beats(combo('5555 3 7'), combo('444488'))).toBe(true)
  })
  it('有歧义的牌列出全部读法，跟牌按能压过上家的算', () => {
    expect(kinds('333444555666')).toEqual(['plane:6:4', 'plane1:6:3', 'plane1:5:3'])
    const last = combo('333444555 7 8 9')
    expect(last).toEqual({ kind: 'plane1', rank: 5, len: 3 })
    expect(read(cards('333444555666'), last)).toEqual({ kind: 'plane1', rank: 6, len: 3 })
    expect(read(cards('333444555666'), null)).toEqual({ kind: 'plane', rank: 6, len: 4 })
    // 上家是 456 带单时，自己最大也只能读成 456，压不过
    expect(beats(read(cards('333444555666'), combo('444555666 7 8 9'))!, combo('444555666 7 8 9'))).toBe(false)
    expect(kinds('44445555')).toEqual(['four22:5:1', 'four22:4:1'])
    // 不和主体相连的三张可以整组当三张单带走
    expect(kinds('333444555888')).toEqual(['plane1:5:3'])
    // 16 张：五组连着的三张加一张单，主体可以取高的四组
    expect(kinds('333444555666777 9')).toEqual(['plane1:7:4', 'plane1:6:4'])
  })
  it('摆牌时主体在前，张数和牌型对得上', () => {
    expect(arrange(cards('K 333444 5'), combo('333444 K 5')).map(rankOf)).toEqual([4, 4, 4, 3, 3, 3, 13, 5])
    for (const text of ['3', 'x X', '33344456', '3334445566', '444456', '44445566', '3456789', '334455']) expect(sizeOf(combo(text))).toBe(cards(text).length)
    expect(comboName(combo('34567'))).toBe('顺子 3 到 7')
  })
})

describe('比较大小', () => {
  const cmp = (a: string, b: string) => beats(combo(a), combo(b))
  it('单张：大王 > 小王 > 2 > A > K > … > 3', () => {
    const order = [...'3456789TJQKA2', 'x', 'X']
    order.forEach((a, i) => order.forEach((b, j) => expect(cmp(a, b), `${a} 压 ${b}`).toBe(i > j)))
  })
  it('同牌型同张数才能比，带的牌不比', () => {
    expect(cmp('45678', '34567')).toBe(true)
    expect(cmp('456789', '34567')).toBe(false)
    expect(cmp('44', '3')).toBe(false)
    expect(cmp('4443', '333A')).toBe(true)
    expect(cmp('44455', '3336')).toBe(false)
    expect(cmp('444', '3335')).toBe(false)
    expect(cmp('444555', '33344456')).toBe(false)
    expect(cmp('55556677', '444456')).toBe(false)
    expect(cmp('445566', '333444')).toBe(false)
    expect(cmp('444', '444')).toBe(false)
  })
  it('炸弹压一切普通牌型，大压小；王炸最大；四带二不是炸弹', () => {
    for (const text of ['2', 'X', '22', '222', 'TJQKA', '333444', '44445566', '444456']) { expect(cmp('3333', text)).toBe(true); expect(cmp(text, '3333')).toBe(false); expect(cmp('x X', text)).toBe(true) }
    expect(cmp('4444', '3333')).toBe(true)
    expect(cmp('3333', '4444')).toBe(false)
    expect(cmp('x X', '2222')).toBe(true)
    expect(cmp('2222', 'x X')).toBe(false)
    expect(cmp('555566', '3333')).toBe(false)
  })
})

describe('提示', () => {
  /** 暴力枚举：手牌的每个子集按点数去重 */
  function brute(hand: string[], last: Combo): Set<string> {
    const out = new Set<string>()
    for (let mask = 1; mask < 1 << hand.length; mask++) {
      const part = hand.filter((_, i) => mask & (1 << i))
      if (part.length !== sizeOf(last) && part.length !== 4 && part.length !== 2) continue
      if (readings(part).some((c) => beats(c, last))) out.add(part.map(rankOf).sort((a, b) => a - b).join())
    }
    return out
  }
  const LASTS = ['3', '9', 'K', '2', '33', 'QQ', '333', '3334', '33355', '34567', '456789', '334455', '333444', '33344456', '3334445566', '333345', '33335566', '3333', 'x X']
  it('列表完整、全部合法、不重复，主体从小到大，炸弹在最后', () => {
    const rng = rngFrom(5)
    const fixed = ['333344445555 6', '66677788899 x X', '4555666777889', '3344556677889', '4444 5555 66 77 8', '222 x X AAA KKK 3 3']
    const hands = [...fixed.map((t) => sortCards(cards(t))), ...Array.from({ length: 10 }, () => { const all = deck(true); return sortCards(Array.from({ length: 13 }, () => all.splice(Math.floor(rng() * all.length), 1)[0]!)) })]
    let total = 0
    for (const hand of hands) for (const text of LASTS) {
      const last = combo(text), list = follows(hand, last)
      const keys = list.map((c) => c.map(rankOf).sort((a, b) => a - b).join())
      expect(new Set(keys).size).toBe(keys.length)
      expect(new Set(keys), `${hand.join(' ')} 压 ${text}`).toEqual(brute(hand, last))
      const read1 = list.map((c) => readings(c).find((x) => beats(x, last))!)
      list.forEach((c) => c.forEach((x) => expect(hand).toContain(x)))
      const weight = read1.map((c) => (c.kind === 'rocket' ? 200 : c.kind === 'bomb' ? 100 + c.rank : c.rank))
      if (last.kind !== 'bomb') expect(weight).toEqual([...weight].sort((a, b) => a - b))
      total += list.length
    }
    expect(total).toBeGreaterThan(300)
  })
  it('自己先出时：按拆好的牌给，全部合法，正好用完手牌', () => {
    const s = setup(['3 4 5 6 7 7 7 9 9 K 2 X', '3', '4'])
    const list = leads(s.hands[0]!)
    expect(list.flat().sort()).toEqual([...s.hands[0]!].sort())
    for (const c of list) expect(reject(s, 0, { type: 'play', cards: c })).toBeNull()
  })
})

describe('拆牌', () => {
  it('手数最少，拆出来的每一手都是合法牌型，合起来正好是原来的牌', () => {
    expect(split(tally(cards('34567'))).groups).toHaveLength(1)
    expect(split(tally(cards('333444 5 6'))).groups).toHaveLength(1)
    expect(split(tally(cards('3 4 5 6 7 8 8 8 9 9'))).groups).toHaveLength(2)
    expect(split(tally(cards('x X 3333'))).groups.map((g) => g.kind).sort()).toEqual(['bomb', 'rocket'])
    const rng = rngFrom(11)
    for (let i = 0; i < 300; i++) {
      const all = deck(true), hand = Array.from({ length: 1 + Math.floor(rng() * 20) }, () => all.splice(Math.floor(rng() * all.length), 1)[0]!)
      const count = tally(hand), before = [...count], { groups } = split(count)
      expect(count).toEqual(before)
      expect(groups.reduce((sum, g) => sum + groupSize(g), 0)).toBe(hand.length)
      for (const g of groups) { take(count, g); expect(Math.min(...count)).toBeGreaterThanOrEqual(0) }
      for (const list of leads(hand)) expect(readings(list).length).toBeGreaterThan(0)
    }
  })
  it('推演用的「压不压得住」和正式规则一致', () => {
    const rng = rngFrom(23)
    for (let i = 0; i < 400; i++) {
      const all = deck(true), draw = (n: number) => Array.from({ length: n }, () => all.splice(Math.floor(rng() * all.length), 1)[0]!)
      const a = tally(draw(12)), hand = draw(12), b = tally(hand)
      const options = moves(a, null, new Map()), g = options[Math.floor(rng() * options.length)]!
      expect(canBeat(b, 12, comboOf(g))).toBe(follows(hand, comboOf(g)).length > 0)
      expect(moves(b, comboOf(g), new Map()).length > 0).toBe(follows(hand, comboOf(g)).length > 0)
    }
  })
})

describe('叫分', () => {
  /** 找一个指定先叫人的开局 */
  const opening = (options: Partial<DdzOptions> = {}, seed = 1) => start(engine, 3, options, seed).state
  const call = (s: DdzState, value: number, c = ctx) => act(s, s.turn, { type: 'bid', value }, c)

  it('54 张发完：每人 17 张，底牌 3 张，先叫的人是随机的', () => {
    const first = new Set<number>()
    for (let seed = 1; seed <= 30; seed++) {
      const s = opening({}, seed)
      expect([...s.hands.flat(), ...s.bottom].sort()).toEqual(deck(true).sort())
      expect(s.counts).toEqual([17, 17, 17])
      expect(s.bottom).toHaveLength(3)
      expect(s).toMatchObject({ phase: 'bid', round: 1, turn: s.first })
      first.add(s.first)
    }
    expect(first.size).toBe(3)
  })
  it('必须比前面高；叫 3 分立刻当地主，拿走底牌先出', () => {
    let s = opening()
    const a = s.turn
    s = call(s, 2).state
    expect(s.turn).toBe(nextOf(a))
    expect(reject(s, s.turn, { type: 'bid', value: 1 })).toContain('更高')
    expect(reject(s, s.turn, { type: 'bid', value: 2 })).toContain('更高')
    expect(reject(s, a, { type: 'bid', value: 3 })).toBe('还没轮到你')
    const bottom = s.bottom, done = call(s, 3).state, lord = nextOf(a)
    expect(done).toMatchObject({ phase: 'play', landlord: lord, turn: lord, bid: 3, last: null })
    expect(done.counts[lord]).toBe(20)
    expect(done.hands[lord]).toEqual(expect.arrayContaining(bottom))
    expect(reject(done, lord, { type: 'pass' })).toContain('不能不出')
  })
  it('每人只叫一次，叫得最高的人当地主', () => {
    let s = opening()
    const a = s.turn
    s = call(s, 1).state
    s = call(s, 2).state
    s = call(s, 0).state
    expect(s).toMatchObject({ phase: 'play', landlord: nextOf(a), bid: 2 })
  })
  it('都不叫就重新发牌；连续 3 次后，第 4 次最先叫牌的人直接当 1 分地主', () => {
    let s = opening()
    const seen = [s.hands[0]!.join()]
    for (let fail = 1; fail <= 3; fail++) {
      let events: GameEvent[] = []
      for (let i = 0; i < 3; i++) { const r = call(s, 0, { rand: fail * 100 + i, now: 0 }); s = r.state; events = r.events }
      expect(events.map((e) => e.type)).toEqual(fail < 3 ? ['bid', 'void', 'deal'] : ['bid', 'void', 'deal', 'landlord'])
      expect(s).toMatchObject({ round: 1, fails: fail, records: [] })
      seen.push(s.hands[0]!.join())
      if (fail < 3) expect(s).toMatchObject({ phase: 'bid', bids: [], landlord: null })
    }
    expect(new Set(seen).size).toBe(4)
    expect(s).toMatchObject({ phase: 'play', forced: true, landlord: s.first, turn: s.first, bid: 1 })
    expect(s.counts[s.first]).toBe(20)
  })
  it('畸形的叫分都挡住', () => {
    const s = opening()
    for (const value of [-1, 4, 1.5, '2', null, undefined, NaN, [1]]) expect(reject(s, s.turn, { type: 'bid', value })).toContain('只能叫')
    expect(reject(s, s.turn, { type: 'play', cards: [s.hands[s.turn]![0]] })).toContain('先决定')
  })

  describe('抢地主', () => {
    const rob = (values: number[]) => { let s = opening({ rob: true }); const a = s.turn; for (const v of values) s = call(s, v).state; return { s, seat: (i: number) => (a + i) % 3 } }
    it('叫了没人抢：1 倍', () => { const { s, seat } = rob([1, 0, 0]); expect(s).toMatchObject({ phase: 'play', landlord: seat(0), bid: 1, robs: 0 }); expect(timesOf(s)).toBe(1) })
    it('每抢一次翻倍，最后抢的人当地主；最先叫的人能再抢一次', () => {
      const wait = rob([1, 1, 1])
      expect(wait.s).toMatchObject({ phase: 'bid', turn: wait.seat(0), robs: 2 })
      expect(robbing(wait.s)).toBe(true)
      const back = rob([1, 1, 1, 1])
      expect(back.s).toMatchObject({ phase: 'play', landlord: back.seat(0), robs: 3 })
      expect(timesOf(back.s)).toBe(8)
      const keep = rob([1, 1, 1, 0])
      expect(keep.s).toMatchObject({ phase: 'play', landlord: keep.seat(2), robs: 2 })
      const one = rob([1, 1, 0, 0])
      expect(one.s).toMatchObject({ phase: 'play', landlord: one.seat(1), robs: 1 })
    })
    it('选了不叫的人不能再抢；最后一个人叫就直接当地主', () => {
      const mid = rob([0, 1, 1])
      expect(mid.s).toMatchObject({ phase: 'bid', turn: mid.seat(1) })
      const end = rob([0, 1, 1, 0])
      expect(end.s).toMatchObject({ phase: 'play', landlord: end.seat(2), robs: 1 })
      const last = rob([0, 0, 1])
      expect(last.s).toMatchObject({ phase: 'play', landlord: last.seat(2), robs: 0 })
    })
    it('都不叫也按流局处理；只收 0 和 1', () => {
      const { s } = rob([0, 0, 0])
      expect(s).toMatchObject({ phase: 'bid', fails: 1, bids: [] })
      expect(reject(s, s.turn, { type: 'bid', value: 2 })).toContain('叫')
    })
  })
})

describe('出牌', () => {
  it('压不过、牌型不同、张数不同都说明原因', () => {
    const s = setup(['3 4 4 5 5 5 9', '6 6', 'K K'], { last: [2, '7'], turn: 0 })
    const no = (text: string) => reject(s, 0, { type: 'play', cards: pick(s.hands[0]!, text) })
    expect(no('3')).toContain('压不过')
    expect(no('44')).toContain('张数不一样')
    expect(no('345')).toContain('凑不成')
    expect(no('9')).toBeNull()
    expect(reject(setup(['3 4 5 6 7', '6', 'K'], { last: [2, '88877'], turn: 0 }), 0, { type: 'play', cards: pick(cards('34567'), '34567') })).toContain('牌型不一样')
  })
  it('不是自己的牌、重复的牌、畸形动作都挡住，不抛错', () => {
    const s = setup(['3 4', '6 6', 'K K']), mine = s.hands[0]![0]!, junk: unknown[] = [null, undefined, 1, 'play', [], {}, { type: 'x' }, { type: 'play' }, { type: 'play', cards: null }, { type: 'play', cards: 'S3' }, { type: 'play', cards: {} }, { type: 'play', cards: [] },
      { type: 'play', cards: [null] }, { type: 'play', cards: [1.5] }, { type: 'play', cards: [mine, mine] }, { type: 'play', cards: [s.hands[1]![0]] }, { type: 'play', cards: ['ZZ'] }, { type: 'play', cards: Array(99).fill(mine) }, { type: 'bid', value: 1 }, { type: 'pass' }, { type: 'timeout' }, { type: 'next' }, { type: 'ready' }]
    const rest = play(setup(['3', '6 6', 'K K']), '3'), over = { ...s, phase: 'over' as const }
    for (const state of [s, over, start(engine, 3).state]) for (const action of junk) if (state !== s || (action as { type?: string } | null)?.type !== 'bid') expect(reject(state, state.turn, action) ?? '', JSON.stringify(action)).toMatch(state.phase === 'bid' && (action as { type?: string } | null)?.type === 'bid' ? /^$/ : /[\u4e00-\u9fa5]/)
    for (const action of junk.filter((a) => (a as { type?: string } | null)?.type !== 'ready')) expect(reject(rest, 0, action)).toMatch(/[\u4e00-\u9fa5]/)
    for (const seat of [-1, 3, 0.5, NaN]) expect(reject(s, seat, { type: 'play', cards: [mine] })).toBe('座位不对')
    expect(reject(s, 1, { type: 'play', cards: [s.hands[1]![0]] })).toBe('还没轮到你')
  })
  it('连续两家不出，最后出牌的人重新任意出', () => {
    let s = setup(['5 8 8', '6 6 9', '7 7 T'])
    s = play(s, '5')
    s = play(s, '9')
    s = pass(s)
    expect(s).toMatchObject({ turn: 0, passes: 1 })
    expect(s.last!.seat).toBe(1)
    s = pass(s)
    expect(s).toMatchObject({ turn: 1, last: null, passes: 0, table: [null, null, null] })
    expect(reject(s, 1, { type: 'pass' })).toContain('不能不出')
    expect(play(s, '66').records).toHaveLength(1)
  })
  it('一家不出后又有人压，不出次数重新算', () => {
    let s = setup(['5 A 3', '6 6 9', '7 7 T'])
    s = play(s, '5')
    s = pass(s)
    s = play(s, 'T')
    expect(s).toMatchObject({ turn: 0, passes: 0 })
    s = play(s, 'A')
    expect(s.last).toMatchObject({ seat: 0, combo: { kind: 'single', rank: 14 } })
  })
  it('记牌器：54 张减去自己的手牌和打出的牌', () => {
    let s = setup(['5 A 3', '6 6 9', '7 7 T'])
    expect(outside(engine.view!(s, 0), 0).sort()).toEqual([...s.hands[1]!, ...s.hands[2]!].sort())
    s = play(s, '5')
    expect(outside(engine.view!(s, null), null).sort()).toEqual(s.hands.flat().sort())
    expect(outside(engine.view!(s, 2), 2)).toHaveLength(s.counts[0]! + s.counts[1]!)
  })
})

describe('结算', () => {
  /** 从头打：moves 只写有人出过几手 */
  const history = (counts: number[]) => counts.flatMap((n, seat) => Array.from({ length: n }, () => ({ seat, cards: ['S3'] })))
  it('地主赢 +2 倍数，农民各 −1 倍数；农民赢相反', () => {
    const win = play(setup(['3', '6 6', 'K K'], { bid: 3 }), '3')
    expect(win.records[0]).toMatchObject({ landlord: 0, bid: 3, spring: null, times: 3, out: 0, gains: [6, -3, -3] })
    const lose = play(setup(['3 4', '6', 'K K'], { bid: 2, landlord: 0, turn: 1 }), '6')
    expect(lose.records[0]).toMatchObject({ times: 2, out: 1, gains: [-4, 2, 2] })
  })
  it('每个炸弹和王炸翻一倍，出在最后一手也算', () => {
    let s = setup(['3333 4', 'x X 5 6 7', '8888'], { bid: 2 })
    s = play(s, '3333')
    expect(timesOf(s)).toBe(4)
    s = play(s, 'x X')
    expect(timesOf(s)).toBe(8)
    s = play(pass(pass(s)), '5')
    s = play(s, '8888')
    expect(s.records[0]).toMatchObject({ bombs: [1, 1, 1], times: 16, out: 2, gains: [-32, 16, 16] })
    // 四带二不算炸弹
    expect(play(setup(['444456', '7 8', '9 T']), '444456').records[0]).toMatchObject({ bombs: [0, 0, 0], times: 1 })
  })
  it('春天：地主赢且两个农民一张没出；有一个出过就不算', () => {
    const spring = play(setup(['3', '6 6', 'K K'], { bid: 1, moves: history([4, 0, 0]) }), '3')
    expect(spring.records[0]).toMatchObject({ spring: 'spring', times: 2, gains: [4, -2, -2] })
    expect(play(setup(['3', '6 6', 'K K'], { moves: history([4, 1, 0]) }), '3').records[0]!.spring).toBeNull()
    // 只是不出，不算出过牌
    const passes = [{ seat: 1, cards: [] }, { seat: 2, cards: [] }]
    expect(play(setup(['3', '6 6', 'K K'], { moves: [...history([4, 0, 0]), ...passes] }), '3').records[0]!.spring).toBe('spring')
  })
  it('反春天：农民赢且地主只出过一手', () => {
    const anti = play(setup(['3 4', '6', 'K K'], { turn: 1, bid: 3, moves: history([1, 5, 2]) }), '6')
    expect(anti.records[0]).toMatchObject({ spring: 'anti', times: 6, gains: [-12, 6, 6] })
    expect(play(setup(['3 4', '6', 'K K'], { turn: 1, moves: history([2, 5, 2]) }), '6').records[0]!.spring).toBeNull()
  })
  it('抢地主的倍数一起乘进去', () => { expect(play(setup(['3', '6 6', 'K K'], { bid: 1, robs: 2, bombs: [0, 1, 0] }), '3').records[0]).toMatchObject({ times: 8, gains: [16, -8, -8] }) })
  it('多局累计：打满才结束，总分是各局之和，最高的赢，一样高并列', () => {
    let s = play(setup(['3', '6 6', 'K K'], { bid: 1 }), '3')
    expect(s).toMatchObject({ phase: 'rest', round: 1 })
    expect(engine.result(s)).toBeNull()
    for (const seat of [0, 1, 2]) s = act(s, seat, { type: 'ready' }).state
    expect(s).toMatchObject({ phase: 'bid', round: 2, moves: [], bombs: [0, 0, 0], bid: 0 })
    const again = { ...setup(['3', '6 6', 'K K'], { bid: 1, landlord: 1, turn: 0 }), round: 3, records: [{ ...s.records[0]!, gains: [2, -1, -1] }, { ...s.records[0]!, landlord: 1, gains: [-2, 4, -2] }] }
    const end = play(again, '3')
    expect(end).toMatchObject({ phase: 'over', round: 3 })
    expect(totalsOf(end)).toEqual([1, 1, -2])
    expect(engine.result(end)).toMatchObject({ winners: [0, 1], scores: [1, 1, -2] })
    expect(engine.active(end)).toEqual([])
    expect(engine.deadline!(end)).toBeNull()
    expect(reject(end, 0, { type: 'ready' })).toContain('结束')
  })
})

describe('局间与限时', () => {
  const init = (list: Array<'human' | 'ai'>, options: Partial<DdzOptions> = {}) => engine.init(list.map((kind, seat) => ({ seat, name: `P${seat}`, kind })), 5, { ...engine.defaultOptions, ...options }, 0)
  const finished = (list: Array<'human' | 'ai'>) => play({ ...setup(['3', '6 6', 'K K']), humans: init(list).humans }, '3')
  it('真人都确认就继续；没人点也会到时自动继续，不等掉线的人', () => {
    const s = finished(['human', 'human', 'ai'])
    expect(engine.active(s)).toEqual([0, 1])
    const one = act(s, 0, { type: 'ready' }).state
    expect(one.phase).toBe('rest')
    expect(reject(one, 0, { type: 'ready' })).toContain('等其他人')
    const due = engine.deadline!(one)!
    expect(due).toEqual({ at: ctx.now + REST_MS, seat: 1, action: { type: 'next' } })
    expect(reject(one, due.seat, due.action, { rand: 1, now: ctx.now + 3000 })).not.toBeNull()
    expect(act(one, due.seat, due.action, { rand: 1, now: due.at }).state).toMatchObject({ phase: 'bid', round: 2 })
    expect(act(one, 1, { type: 'ready' }).state.round).toBe(2)
  })
  it('全是 AI 也能继续', () => { const s = finished(['ai', 'ai', 'ai']); const seat = engine.active(s)[0]!; expect(act(s, seat, think({ ...s, turn: seat }, 'easy')).state.round).toBe(2) })
  it('不限时没有截止时间；限时到了：叫牌算不叫，能不出就不出，必须出时出最小的单张', () => {
    expect(engine.deadline!(init(['human', 'human', 'human']))).toBeNull()
    const s = init(['human', 'human', 'human'], { limit: 20 }), due = engine.deadline!(s)!
    expect(due).toMatchObject({ seat: s.turn, action: { type: 'timeout' } })
    expect(due.at).toBeGreaterThanOrEqual(20_000)
    expect(reject(s, s.turn, { type: 'timeout' }, { rand: 1, now: due.at - 5000 })).toBe('时间还没到')
    expect(act(s, s.turn, { type: 'timeout' }, { rand: 1, now: due.at }).state.bids).toEqual([{ seat: s.turn, value: 0, rob: false }])

    const limit = { rounds: 3, rob: false, limit: 30 }
    const table = { ...setup(['4 3 3 9', '6 6', 'K K']), options: limit, turnUntil: 50_000 }
    const lead = act(table, 0, { type: 'timeout' }, { rand: 1, now: 50_000 }).state
    expect(lead.last!.cards.map(rankOf)).toEqual([3])
    expect(lead.turnUntil).toBe(80_000)
    const follow = act(lead, 1, { type: 'timeout' }, { rand: 1, now: 80_000 }).state
    expect(follow.moves.at(-1)).toEqual({ seat: 1, cards: [] })
    expect(follow.turn).toBe(2)
  })
  it('全程超时也能打完', () => {
    let s = init(['human', 'human', 'human'], { limit: 20 }), steps = 0
    while (!engine.result(s)) { const due = engine.deadline!(s)!; s = act(s, due.seat, due.action, { rand: ++steps, now: due.at }).state; expect(steps).toBeLessThan(900) }
    expect(s.records).toHaveLength(3)
  })
})

describe('AI', () => {
  const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
  it('两手能走完的必须走完：先出压不住的，再出剩下的', () => {
    // 大王没人压得住，先出大王再出 3；先出 3 会被压
    for (const level of ['normal', 'hard'] as const) for (let seed = 1; seed <= 6; seed++) {
      let s = setup(['3 X', '9 K', '8 8'])
      expect(ranks(think(s, level, seed))).toEqual([17])
      s = pass(pass(play(s, 'X')))
      expect(ranks(think(s, level, seed))).toEqual([3])
      // 跟牌也一样：用 2 压住（王已经出完），再出对子
      expect(ranks(think(setup(['2 4 4', '9 K Q', '8 8 J'], { last: [2, 'T'], turn: 0 }), level, seed))).toEqual([15])
      // 炸弹开路
      expect(ranks(think(setup(['5555 3 4 5 6 7'.replace('5555 ', '9999 '), 'K K K Q', '8 8 J J'], { last: [2, 'A'], turn: 0 }), level, seed))).toEqual([9, 9, 9, 9])
    }
  })
  it('一手能走完就走完，三档都一样', () => {
    for (const level of LEVELS) for (let seed = 1; seed <= 10; seed++) expect(ranks(think(setup(['3 6 6', '9 9', 'K K 4'], { landlord: 2, turn: 1, last: [2, '5 5'] }), level, seed))).toEqual([9, 9])
  })
  it('农民不压队友的必胜牌，也不压地主已经放过的牌', () => {
    for (const level of ['normal', 'hard'] as const) for (let seed = 1; seed <= 8; seed++) {
      // 队友出大王、只剩一张，自己有炸弹也不动
      expect(think(setup(['K Q J 9', '4', '7777 5 6 8'], { landlord: 0, turn: 2, last: [1, 'X'] }), level, seed)).toEqual({ type: 'pass' })
      // 队友出 9，地主没要，轮到自己：留给队友
      expect(think(setup(['K Q J 9', '4 8 8 T', 'A 5 6 8 3'], { landlord: 0, turn: 1, last: [2, '9'], passes: 1 }), level, seed)).toEqual({ type: 'pass' })
    }
  })
  it('对手只剩一张时不从小单张出起', () => {
    for (const level of ['normal', 'hard'] as const) for (let seed = 1; seed <= 5; seed++) expect(ranks(think(setup(['3 5 5 8 8', '9', 'K Q J 7']), level, seed)).length).toBe(2)
  })
  it('队友只剩一张：农民先出小单张送他走', () => {
    for (let seed = 1; seed <= 5; seed++) for (const level of ['normal', 'hard'] as const) expect(ranks(think(setup(['A A K K Q', '3 7 7 8 8 T', '9'], { landlord: 0, turn: 1 }), level, seed))).toEqual([3])
  })
  it('必胜搜索：压不住的都先出，最后一手留大的；没有必胜时返回 null', () => {
    const count = tally(cards('X 2 2 4')), none = tally(cards('3 4 5'))
    const pool = tally(['SK', 'HK', 'SQ', 'S9', 'S5']), risky = (c: Combo) => canBeat(pool, 5, c)
    const g = sure(count, null, risky, new Map())!
    expect(g.rank).toBeGreaterThanOrEqual(15)
    expect(sure(none, null, risky, new Map())).toBeNull()
  })
  it('三档都能把每种房规打完，逐步合法，分数为零和', () => {
    const check = (s: DdzState) => { for (const r of s.records) { expect(r.gains.reduce((a, b) => a + b, 0)).toBe(0); expect(Math.abs(r.gains[r.landlord]!)).toBe(2 * r.times) } }
    for (const [difficulty, seedsOf] of [['easy', 8], ['normal', 8]] as const) for (const options of [{}, { rob: true }, { rounds: 6 }, { rounds: 9, limit: 20 }]) {
      for (const s of playToEnd(engine, 3, { seeds: seedsOf, difficulty, options })) { expect(s.records).toHaveLength((options as DdzOptions).rounds ?? 3); check(s) }
    }
    playToEnd(engine, 3, { seeds: 1, difficulty: 'hard', options: { rob: true } }).forEach(check)
  })

  /** 一人当地主打完一局，返回地主赢没赢；大师只抽 24 个样本，不会碰到时间上限，结果与机器快慢无关 */
  function duel(seed: number, landlord: number, level: (seat: number) => Difficulty): number {
    const rng = rngFrom(seed * 131 + 7), base = start(engine, 3, {}, seed).state
    let s: DdzState = { ...base, phase: 'play', landlord, turn: landlord, bid: 1, hands: base.hands.map((h, i) => (i === landlord ? sortCards([...h, ...base.bottom]) : h)), counts: base.counts.map((n, i) => (i === landlord ? 20 : n)) }
    while (!s.records.length) s = act(s, s.turn, decide(engine.view!(s, s.turn), s.turn, level(s.turn), rng, 24)).state
    return s.records[0]!.gains[landlord]! > 0 ? 1 : 0
  }
  const rate = (n: number, lord: Difficulty, farmer: Difficulty, from = 1) => { let won = 0; for (let i = 0; i < n; i++) won += duel(from + i, i % 3, (seat) => (seat === i % 3 ? lord : farmer)); return won / n }
  it('普通明显强于轻松：当地主赢得多，当农民输得少', () => {
    const even = rate(400, 'easy', 'easy')
    expect(rate(400, 'normal', 'easy')).toBeGreaterThan(even + 0.15)
    expect(rate(400, 'easy', 'normal')).toBeLessThan(even - 0.15)
  })
  it('大师明显强于轻松：同一副牌换着当地主和农民', () => {
    let sum = 0
    const n = 16
    for (let i = 0; i < n; i++) {
      const lord = i % 3
      sum += duel(900 + i, lord, (seat) => (seat === lord ? 'hard' : 'easy')) - duel(900 + i, lord, (seat) => (seat === lord ? 'easy' : 'hard'))
    }
    expect(sum / n).toBeGreaterThan(0.35)
  })
  it('大师一步不超过 300ms', () => {
    const times: number[] = []
    for (let seed = 1; seed <= 4; seed++) {
      let s = start(engine, 3, {}, seed).state
      for (let i = 0; i < 9; i++) { const t = performance.now(), a = think(s, 'hard'); times.push(performance.now() - t); s = act(s, s.turn, a).state }
    }
    expect(Math.max(...times)).toBeLessThan(300)
  })
})

describe('不泄露', () => {
  it('自对弈每一步：别人的手牌和没公开的底牌不出现在视图和事件里', () => {
    for (const options of [{}, { rob: true }]) for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed * 31)
      let s = start(engine, 3, options, seed).state
      for (let i = 0; !engine.result(s); i++) {
        const seat = engine.active(s)[0]!
        const { state, events } = act(s, seat, decide(engine.view!(s, seat), seat, seed % 2 ? 'easy' : 'normal', rng), { rand: Math.floor(rng() * 2 ** 32), now: i })
        for (const who of [0, 1, 2, null]) {
          const view = engine.view!(state, who), text = JSON.stringify(view), seen = JSON.stringify(engine.viewEvents!(events, who, state))
          expect(view.counts).toEqual(state.hands.map((h) => h.length))
          if (state.phase === 'rest' || state.phase === 'over') continue
          // 地主手里的底牌是公开的
          const hidden = [...state.hands.flatMap((h, x) => (x === who ? [] : h)), ...(state.phase === 'bid' ? state.bottom : [])].filter((c) => state.phase === 'bid' || !state.bottom.includes(c))
          for (const card of hidden) { expect(text).not.toContain(`"${card}"`); expect(seen).not.toContain(`"${card}"`) }
        }
        s = state
      }
    }
  })
  it('叫分时底牌对所有人不可见，定下地主后公开；一局结束后手牌全亮', () => {
    const s = start(engine, 3).state
    for (const who of [0, 1, 2, null]) expect(engine.view!(s, who).bottom).toEqual([])
    const lord = act(s, s.turn, { type: 'bid', value: 3 }).state
    for (const who of [0, 1, 2, null]) expect(engine.view!(lord, who).bottom).toEqual(s.bottom)
    const end = play(setup(['3', '6 6', 'K K']), '3')
    expect(engine.view!(end, 0).hands).toEqual(end.hands)
  })
  it('暗牌换一种摆法，AI 看到的完全一样', () => {
    const a = setup(['3 4 5', '6 6 9', 'K K T']), b = { ...a, hands: [a.hands[0]!, a.hands[2]!, a.hands[1]!] }
    expect(engine.view!(b, 0)).toEqual(engine.view!(a, 0))
  })
})

describe('解说与终局明细', () => {
  it('每个动作都有完整文案，拿脱敏状态也不出错', () => {
    const texts = new Set<string>()
    const look = (s: DdzState, seat: number, a: DdzAction) => {
      for (const state of [s, engine.view!(s, seat), engine.view!(s, nextOf(seat)), engine.view!(s, null)]) {
        const e = explain(state, seat, a), all = `${e.text}${e.why ?? ''}${JSON.stringify(e.targets ?? [])}`
        expect(all).not.toMatch(/undefined|NaN|null|\[object/)
        expect(e.text.length).toBeGreaterThan(1)
        texts.add(e.text)
      }
    }
    for (const [difficulty, options] of [['easy', {}], ['normal', { rob: true }], ['easy', { limit: 20 }]] as const) for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed)
      let s = start(engine, 3, options, seed).state
      for (let i = 1; !engine.result(s); i++) {
        const seat = engine.active(s)[0]!, a = decide(engine.view!(s, seat), seat, difficulty, rng)
        look(s, seat, a)
        s = act(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: i }).state
      }
      const rows = summarize(s).breakdown!, scored = rows.filter((r) => !r.plain)
      expect(scored).toHaveLength(3)
      expect([0, 1, 2].map((x) => scored.reduce((sum, r) => sum + r.values[x]!, 0))).toEqual(engine.result(s)!.scores)
      const lord = rows.find((r) => r.label === '当地主次数')!
      expect(lord.plain).toBe(true)
      expect(lord.values.reduce((a, b) => a + b, 0)).toBe(3)
    }
    const s = start(engine, 3).state
    for (const type of ['timeout', 'ready', 'next'] as const) { look(s, 0, { type }); look(setup(['3', '4', '5']), 0, { type }) }
    expect(texts.size).toBeGreaterThan(30)
  })
  it('模块信息齐全', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true, soloSeats: [3] })
    expect(game.guide.flow).toHaveLength(3)
    expect(game.guide.tour).toHaveLength(3)
    expect(game.rules.length).toBeGreaterThan(8)
    expect(seats(3)).toHaveLength(3)
    const s = start(engine, 3).state
    expect(game.aiDelay(s)).toBeGreaterThan(500)
  })
})
