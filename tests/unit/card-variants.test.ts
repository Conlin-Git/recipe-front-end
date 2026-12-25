/** 手牌类的五条可选房规：72 赏金、炸弹猫快速局、斗地主不洗牌与加倍、牛头王两头接；以及复盘按某人视角解说时不说破别人的秘密。 */
import { describe, expect, it } from 'vitest'
import { randInt, rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { decide as holdemAi } from '../../src/games/holdem/ai'
import { engine as holdem } from '../../src/games/holdem/engine'
import { explain as holdemSays, summarize as holdemSum } from '../../src/games/holdem/explain'
import { engine as kittens } from '../../src/games/kittens/engine'
import { type Kind, idsOf, kindOf } from '../../src/games/kittens/data'
import { explain as kittensSays } from '../../src/games/kittens/explain'
import { aliveSeats, bombOdds, bombsIn, type KittensAction, type KittensState } from '../../src/games/kittens/rules'
import { decide as ddzAi } from '../../src/games/doudizhu/ai'
import { rankOf, sortCards } from '../../src/games/doudizhu/combos'
import { engine as ddz } from '../../src/games/doudizhu/engine'
import { explain as ddzSays, summarize as ddzSum } from '../../src/games/doudizhu/explain'
import { type DdzAction, type DdzOptions, type DdzState, deciding, nextOf, stakeOf, timesOf, totalsOf } from '../../src/games/doudizhu/rules'
import { engine as nimmt } from '../../src/games/nimmt/engine'
import { explain as nimmtSays, summarize as nimmtSum } from '../../src/games/nimmt/explain'
import { forecast, HAND, type NimmtOptions, type NimmtState, spotFor, sumHeads, totalsOf as headsTotal } from '../../src/games/nimmt/rules'
import { engine as love } from '../../src/games/loveletter/engine'
import { explain as loveSays } from '../../src/games/loveletter/explain'
import { nameOfCard } from '../../src/games/loveletter/data'
import { engine as uno } from '../../src/games/uno/engine'
import { explain as unoSays } from '../../src/games/uno/explain'
import { cardName } from '../../src/games/uno/model'
import { openPicks } from '../../src/games/shared/simultaneous'
import { alive, bountyOf, deal, type HoldemAction, type HoldemOptions, type HoldemState, isSevenDeuce, legal, newMatch } from '../../src/games/holdem/rules'
import { deck as fullDeck } from '../../src/games/shared/cards'
import { playToEnd, seats, start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
const ctx = (now = 0, rand = 7) => ({ now, rand })
const total = (list: number[]) => list.reduce((a, b) => a + b, 0)
const J = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
/** 从网上来的房规什么都可能有：除了 true 一律当没开 */
const JUNK = [undefined, null, 0, 1, 'true', 'on', {}, [], NaN]

describe('德州：72 赏金', () => {
  const cards = (text: string) => text.split(' ').filter(Boolean)
  const chips = (s: HoldemState) => total(s.players.map((p) => p.stack + p.put))
  function table({ stacks, button = 0, holes = [], board = '', ...options }: { stacks: number[]; button?: Seat; holes?: string[]; board?: string } & Partial<HoldemOptions>): HoldemState {
    const s = newMatch(stacks.map(() => true), { ...holdem.defaultOptions, bounty: true, ...options }, button)
    s.players.forEach((p, i) => { p.stack = stacks[i]!; p.out = !p.stack })
    deal(s, rngFrom(5), 0, [])
    const fixed = [...holes.flatMap(cards), ...cards(board)], rest = fullDeck().filter((c) => !fixed.includes(c) && c[1] !== '7'), take = () => rest.pop()!
    s.players.forEach((p, i) => { if (p.dealt) p.cards = holes[i] ? cards(holes[i]!) : [take(), take()] })
    const five = cards(board)
    while (five.length < 5) five.push(take())
    const [a, b, c, d, e] = five as [string, string, string, string, string]
    // 从末尾发：烧、翻三张、烧、转牌、烧、河牌
    const burnt = [take(), take(), take()]
    s.deck = [...rest, e, burnt[0]!, d, burnt[1]!, c, b, a, burnt[2]!]
    s.left = s.deck.length
    return s
  }
  function run(s: HoldemState, steps: Array<[Seat, HoldemAction['type'] | number]>) {
    const events: GameEvent[] = []
    for (const [seat, step] of steps) {
      const action = (typeof step === 'number' ? { type: 'raise', to: step } : { type: step }) as HoldemAction
      expect(holdem.validate(s, seat, action, ctx()), `${seat} ${step}`).toBeNull()
      const before = chips(s), out = holdem.reduce(s, seat, action, ctx())
      s = out.state
      events.push(...out.events)
      expect(chips(s), '筹码总额不变').toBe(before)
    }
    return { s, events }
  }

  it('默认关闭；乱传的值当没开，状态和以前一模一样', () => {
    expect(holdem.defaultOptions.bounty).toBe(false)
    const plain = holdem.init(seats(4), 9, { stack: 1000, hands: 10, rising: true, clock: 0 }, 0)
    expect(JSON.stringify(plain)).not.toContain('bounty')
    for (const bounty of JUNK) expect(holdem.init(seats(4), 9, { ...holdem.defaultOptions, bounty: bounty as boolean }, 0)).toEqual(plain)
    // 没开时拿着 72 赢也没有赏金
    const { s, events } = run(table({ stacks: [1000, 1000, 1000], holes: ['S7 H2'], bounty: false }), [[0, 40], [1, 'fold'], [2, 'fold']])
    expect(events.some((e) => e.type === 'bounty' || e.type === 'show')).toBe(false)
    expect(s.players.map((p) => p.stack)).toEqual([1015, 995, 990])
    expect(s.players[0]!.shown).toBe(false)
  })
  it('一张 7 一张 2，花色不管；对 7、对 2 都不是', () => {
    for (const [hand, want] of [['S7 S2', true], ['H2 D7', true], ['S7 H7', false], ['C2 D2', false], ['S7 H3', false], ['ST H2', false]] as const) expect(isSevenDeuce(cards(hand)), hand).toBe(want)
  })
  it('别人都弃牌也算：自动亮出这手牌，这一手发到牌的每人赔一个大盲，出局的不赔', () => {
    const { s, events } = run(table({ stacks: [1000, 1000, 1000, 0, 1000], holes: ['', '', '', '', 'S7 H2'] }), [[4, 40], [0, 'fold'], [1, 'fold'], [2, 'fold']])
    expect(events.map((e) => e.type)).toEqual(['act', 'act', 'act', 'act', 'refund', 'collect', 'win', 'show', 'bounty'])
    expect(events.find((e) => e.type === 'show')).toMatchObject({ seat: 4, cards: ['S7', 'H2'], how: 'bounty' })
    expect(events.at(-1)).toMatchObject({ seat: 4, paid: [10, 10, 10, 0, 0], total: 30 })
    // 底池 25 里自己放了 10
    expect(s.players.map((p) => p.stack)).toEqual([990, 985, 980, 0, 1045])
    expect(s.recap).toMatchObject({ how: 'fold', bounty: { seat: 4, paid: [10, 10, 10, 0, 0] }, net: [-10, -15, -20, 0, 45] })
    // 只亮拿赏金的那手，别人弃掉的牌谁也看不到
    expect(s.players.map((p) => p.shown)).toEqual([false, false, false, false, true])
    const view = holdem.view!(s, null)
    expect(view.players.map((p) => p.cards)).toEqual([[], [], [], [], ['S7', 'H2']])
  })
  it('摊牌独得也算；平分底池不算；输了也不赔', () => {
    const board = 'D7 C7 ST HK S4', steps: Array<[Seat, HoldemAction['type']]> = [[0, 'call'], [1, 'check'], ...[1, 2, 3].flatMap((): Array<[Seat, 'check']> => [[1, 'check'], [0, 'check']])]
    const won = run(table({ stacks: [500, 500], holes: ['S7 H2', 'SA HA'], board }), steps)
    expect(won.events.filter((e) => e.type === 'bounty')).toHaveLength(1)
    expect(won.s.players.map((p) => p.stack)).toEqual([520, 480])
    const split = run(table({ stacks: [500, 500], holes: ['S7 H2', 'H7 S2'], board }), steps)
    expect(split.events.some((e) => e.type === 'bounty')).toBe(false)
    expect(split.s.players.map((p) => p.stack)).toEqual([500, 500])
    const lost = run(table({ stacks: [500, 500], holes: ['S7 H2', 'HT DT'], board }), steps)
    expect(lost.events.some((e) => e.type === 'bounty')).toBe(false)
  })
  it('有边池时要主池、边池全拿才算', () => {
    const board = 'D7 C7 ST HK S4', steps: Array<[Seat, HoldemAction['type']]> = [[0, 'allin'], [1, 'allin'], [2, 'call']]
    const all = run(table({ stacks: [600, 100, 600], holes: ['S7 H2', 'SA HA', 'SQ HQ'], board }), steps)
    expect(all.s.recap!.pots).toHaveLength(2)
    // 另外两家都已经全下输光，没有钱可赔
    expect(all.events.some((e) => e.type === 'bounty')).toBe(false)
    const rich = run(table({ stacks: [400, 100, 600], holes: ['S7 H2', 'SA HA', 'SQ HQ'], board }), steps)
    expect(rich.s.recap!.bounty).toEqual({ seat: 0, paid: [0, 0, 10] })
    expect(rich.s.players.map((p) => p.stack)).toEqual([910, 0, 190])
    // 主池被短码拿走，只赢边池不算
    const side = run(table({ stacks: [400, 100, 600], holes: ['S7 H2', 'SK DK', 'SQ HQ'], board }), steps)
    expect(side.s.recap!.pots.map((p) => p.winners)).toEqual([[1], [0]])
    expect(side.s.recap!.bounty).toBeUndefined()
  })
  it('先分池、再付赏金、最后判出局：赔不起一个大盲的赔光，当场出局；可能直接赢下整场', () => {
    // 1 号下完小盲只剩 3：弃牌以后赔光出局
    const { s, events } = run(table({ stacks: [1000, 8, 1000], holes: ['S7 H2'] }), [[0, 40], [1, 'fold'], [2, 'fold']])
    expect(events.map((e) => e.type).slice(-3)).toEqual(['show', 'bounty', 'bust'])
    expect(s.recap).toMatchObject({ bounty: { seat: 0, paid: [0, 3, 10] }, busted: [1] })
    expect(s.players[1]).toMatchObject({ stack: 0, out: true })
    expect(s.players.map((p) => p.stack)).toEqual([1028, 0, 980])
    const last = run(table({ stacks: [1000, 12], button: 0, holes: ['S7 H2'], hands: 0 }), [[0, 'allin'], [1, 'fold']]).s
    expect(last.phase).toBe('over')
    expect(holdem.result(last)).toMatchObject({ winners: [0], scores: [1012, 0] })
  })
  it('赏金跟着盲注涨', () => {
    const s = table({ stacks: [1000, 1000, 1000], holes: ['S7 H2'] })
    Object.assign(s, { small: 20, big: 40 })
    expect(bountyOf(s, 0)).toBe(80)
    expect(run(s, [[0, 100], [1, 'fold'], [2, 'fold']]).s.recap!.bounty!.paid).toEqual([0, 40, 40])
  })
  it('各人数、三档 AI、几种结束方式都能打完：筹码守恒，明细相加等于总分', () => {
    let paid = 0
    for (const difficulty of LEVELS) for (const players of [2, 3, 5, 8]) for (const options of [{ hands: 10, bounty: true }, { hands: 0, stack: 500, bounty: true }]) {
      if (difficulty === 'hard' && players > 3 && !options.hands) continue
      for (const s of playToEnd(holdem, players, { seeds: difficulty === 'hard' ? 1 : 2, difficulty, options, maxSteps: 9000, check: (x) => {
        expect(chips(x)).toBe(players * x.options.stack)
        expect(x.players.every((p) => p.stack >= 0 && Number.isInteger(p.stack))).toBe(true)
        if (x.recap) expect(total(x.recap.net)).toBe(0)
      } })) {
        const { breakdown } = holdemSum(s), { scores } = holdem.result(s)!
        expect(scores!.map((_, i) => total(breakdown!.filter((r) => !r.plain).map((r) => r.values[i]!)))).toEqual(scores)
        expect(total(s.stats.bounty!)).toBe(0)
        paid += total(s.stats.bounty!.map(Math.abs))
        if (!options.hands) expect(alive(s).length === 1 || s.hand >= 120).toBe(true)
      }
    }
    expect(paid).toBeGreaterThan(0)
  })
  it('AI 拿着 7 和 2 会比平时更想打，不给非法动作；没开时照旧', () => {
    for (const level of LEVELS) {
      const bold = (bounty: boolean) => { let n = 0; for (let i = 0; i < 40; i++) { const s = table({ stacks: [1000, 1000, 1000, 1000], button: 0, holes: ['', '', '', 'S7 H2'], bounty }), a = holdemAi(holdem.view!(s, 3), 3, level, rngFrom(i)); expect(holdem.validate(s, 3, a, ctx())).toBeNull(); if (a.type !== 'fold' && a.type !== 'check') n++ } return n }
      expect(bold(true), level).toBeGreaterThan(bold(false) + 4)
    }
  })
  it('解说只对看得见底牌的人提赏金', () => {
    const s = run(table({ stacks: [1000, 1000, 1000, 1000], holes: ['', '', '', 'S7 H2'] }), []).s, a: HoldemAction = { type: 'raise', to: 30 }
    expect(holdemSays(s, 3, a).why).toContain('赏金')
    expect(JSON.stringify(holdemSays(holdem.view!(s, 0), 3, a))).not.toMatch(/赏金|7 和 2/)
    expect(legal(s, 3).owe).toBe(10)
  })
})

describe('炸弹猫：快速局', () => {
  const quick = (n: number, seed: number) => kittens.init(seats(n), seed, { quick: true }, 0)
  it('默认关闭；乱传的值当没开，开局和以前一样', () => {
    expect(kittens.defaultOptions).toEqual({ quick: false })
    const plain = (kittens.init as any)(seats(3), 5) as KittensState
    expect(plain).not.toHaveProperty('away')
    expect(plain).not.toHaveProperty('missing')
    for (const value of JUNK) expect(kittens.init(seats(3), 5, { quick: value as boolean }, 0)).toEqual(plain)
  })
  // 剩余张数 = 46 张普通牌 − 7×人数 + 放回的拆弹，移走三分之一（向下取整）之后再洗入炸弹
  it.each([[2, 34, 11, 1], [3, 28, 9, 2], [4, 20, 6, 3], [5, 12, 4, 4]])('%i 人：%i 张里移走 %i 张，炸弹还是 %i 张，56 张一张不少', (n, pool, away, bombs) => {
    const seen = new Set<Kind>()
    for (let seed = 1; seed <= 60; seed++) {
      const s = quick(n, seed)
      expect(s.away).toHaveLength(away)
      expect(s.missing).toBe(away)
      expect(s.left).toBe(pool - away + bombs)
      expect(s.deck.filter((c) => kindOf(c) === 'bomb')).toHaveLength(bombs)
      expect(s.away!.some((c) => kindOf(c) === 'bomb')).toBe(false)
      for (const h of s.hands) { expect(h).toHaveLength(8); expect(h.filter((c) => kindOf(c) === 'defuse')).toHaveLength(1) }
      expect([...s.hands.flat(), ...s.deck, ...s.gone, ...s.away!].sort((a, b) => a - b)).toEqual(Array.from({ length: 56 }, (_, i) => i))
      s.away!.forEach((c) => seen.add(kindOf(c)))
    }
    // 什么都可能被移走，包括拆弹
    expect(seen.has('defuse')).toBe(true)
    expect(seen.size).toBe(12)
  })
  it('移走的牌对所有人都看不见：把它们和牌堆里的对调，谁看到的都一样；全明牌复盘看得到', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const n = 2 + (seed % 4), a = quick(n, seed), b = J(a), at = b.deck.findIndex((c) => kindOf(c) !== 'bomb')
      ;[b.deck[at], b.away![0]] = [b.away![0]!, b.deck[at]!]
      for (const who of [...a.hands.keys(), null]) {
        expect(kittens.view!(b, who)).toEqual(kittens.view!(a, who))
        expect(kittens.view!(a, who).away).toEqual([])
        // 公开的「移出游戏」里没有它们
        expect(a.gone.some((c) => a.away!.includes(c))).toBe(false)
      }
      expect(a.away!.length).toBeGreaterThan(0)
    }
  })
  it('炸弹概率仍然准：炸弹数减去已知的，除以牌堆张数', () => {
    for (const n of [2, 3, 5]) {
      const s = quick(n, 3), real = s.deck.filter((c) => kindOf(c) === 'bomb').length
      expect(bombsIn(s)).toBe(real)
      expect(bombOdds(kittens.view!(s, 0), 0)).toBeCloseTo(real / s.deck.length)
    }
  })
  it('各人数、三档 AI 都能打完，牌一张不少，移走的一直没人知道', () => {
    for (const difficulty of LEVELS) for (const n of [2, 3, 4, 5]) for (const s of playToEnd(kittens, n, { seeds: 4, difficulty, options: { quick: true }, check: (x, action) => {
      expect(x.hands.flat().length + x.deck.length + x.pile.length + x.gone.length + x.away!.length + (x.bomb === null ? 0 : 1)).toBe(56)
      expect(x.deck.filter((c) => kindOf(c) === 'bomb')).toHaveLength(bombsIn(x))
      expect([...x.hands.flat(), ...x.deck, ...x.pile, ...x.gone].some((c) => x.away!.includes(c))).toBe(false)
      for (const who of [0, n - 1, null]) { const v = kittens.view!(x, who); expect([v.away, v.deck]).toEqual([[], []]) }
      expect(kittensSays(x, x.turn, action).text).not.toMatch(/undefined|NaN|移走/)
    } })) expect(aliveSeats(s)).toHaveLength(1)
  })
})

const three = [0, 1, 2]
describe('斗地主：不洗牌', () => {
  const bombs = (hand: string[]) => { const m = new Map<number, number>(); for (const c of hand) m.set(rankOf(c), (m.get(rankOf(c)) ?? 0) + 1); return [...m.values()].some((n) => n === 4) || (hand.includes('X1') && hand.includes('X2')) }
  /** 打完整场，返回每局刚发完的牌 */
  function match(options: Partial<DdzOptions>, seed: number) {
    const rng = rngFrom(seed * 97), hands: string[][] = [], views: DdzState[] = []
    let s = ddz.init(seats(3), seed, { ...ddz.defaultOptions, ...options }, 0), round = 0
    while (!ddz.result(s)) {
      if (s.round !== round) { round = s.round; hands.push(...J(s.hands)); views.push(s); expect([...s.hands.flat(), ...s.bottom].sort()).toEqual(fullDeck(true).sort()); expect(s.counts).toEqual([17, 17, 17]); expect(s.bottom).toHaveLength(3) }
      const seat = ddz.active(s)[0]!
      s = ddz.reduce(s, seat, ddzAi(ddz.view!(s, seat), seat, 'normal', rng), { rand: randInt(rng, 2 ** 32), now: 0 }).state
    }
    return { hands, views, end: s }
  }
  it('默认关闭；乱传的值当没开，发的牌和以前一样', () => {
    expect(ddz.defaultOptions).toMatchObject({ lazy: false, double: false })
    const plain = ddz.init(seats(3), 8, { rounds: 3, rob: false, limit: 0 }, 0)
    expect(plain.options).toEqual({ rounds: 3, rob: false, limit: 0 })
    expect(plain).not.toHaveProperty('stakes')
    for (const v of JUNK) expect(ddz.init(seats(3), 8, { ...ddz.defaultOptions, lazy: v as boolean, double: v as boolean }, 0)).toEqual(plain)
  })
  it('炸弹明显变多：单手有炸弹从不到两成到接近一半', () => {
    const rate = (options: Partial<DdzOptions>) => { const all = Array.from({ length: 60 }, (_, i) => match({ rounds: 6, ...options }, i + 1).hands).flat(); return all.filter(bombs).length / all.length }
    expect(rate({})).toBeLessThan(0.25)
    const lazy = rate({ lazy: true })
    expect(lazy).toBeGreaterThan(0.4)
    expect(lazy).toBeLessThan(0.6)
  })
  it('流局重发照常洗匀；上一局没打完整的旧局面也能发出 54 张', () => {
    let s = ddz.init(seats(3), 4, { ...ddz.defaultOptions, lazy: true }, 0), odd = 0
    for (let i = 0; i < 3; i++) s = ddz.reduce(s, s.turn, { type: 'bid', value: 0 }, ctx(0, 11 + i)).state
    expect(s).toMatchObject({ round: 1, fails: 1 })
    // 普通洗牌的那条路：同一个随机数，关着房规发出来的也一样
    const off = { ...s, options: { rounds: 3, rob: false, limit: 0 } } as DdzState
    let a = s, b = off
    for (let i = 0; i < 3; i++) { a = ddz.reduce(a, a.turn, { type: 'bid', value: 0 }, ctx(0, 77 + i)).state; b = ddz.reduce(b, b.turn, { type: 'bid', value: 0 }, ctx(0, 77 + i)).state }
    expect(a.hands).toEqual(b.hands)
    for (let k = 0; k < 20; k++) {
      const rest = { ...s, phase: 'rest', moves: [], hands: [[], [], ['S3']], ready: [false, false, false], restUntil: 0 } as DdzState, next = ddz.reduce(rest, 0, { type: 'next' }, ctx(0, k)).state
      expect([...next.hands.flat(), ...next.bottom].sort()).toEqual(fullDeck(true).sort())
      if (next.hands.some(bombs)) odd++
    }
    expect(odd).toBeGreaterThan(5)
  })
  it('牌序不在状态里，谁也看不到：别人的牌换一种摆法，视图完全一样', () => {
    for (let seed = 1; seed <= 8; seed++) for (const s of match({ lazy: true }, seed).views) {
      expect(s.hands).toEqual(s.hands.map((h) => sortCards(h)))
      expect(s.bottom).toEqual(sortCards(s.bottom))
      const b = { ...s, hands: [s.hands[0]!, s.hands[2]!, s.hands[1]!] }
      expect(ddz.view!(b, 0)).toEqual(ddz.view!(s, 0))
      const seen = JSON.stringify(ddz.view!(s, null))
      for (const card of fullDeck(true)) expect(seen).not.toContain(`"${card}"`)
    }
  })
})

describe('斗地主：加倍', () => {
  const act = (s: DdzState, seat: Seat, action: DdzAction, c = ctx()) => { expect(ddz.validate(s, seat, action, c)).toBeNull(); return ddz.reduce(s, seat, action, c) }
  const crowned = (options: Partial<DdzOptions> = {}, seed = 6) => { const s = ddz.init(seats(3), seed, { ...ddz.defaultOptions, double: true, ...options }, 0); return act(s, s.turn, { type: 'bid', value: options.rob ? 1 : 3 }).state }
  /** 选完加倍，直接摆成只差最后一手的样子；out 出完 */
  function settle(doubled: boolean[], { landlord = 0, out = 0, bombs = [0, 0, 0], bid = 1, robs = 0, moves = 'plain' as 'plain' | 'spring' | 'anti' } = {}) {
    const base = J(crowned()), hands = [['S3'], ['S5', 'H5'], ['SK', 'HK']]
    ;[hands[0], hands[out]] = [hands[out]!, hands[0]!]
    const played = { plain: [0, 1, 2, 0, 1, 2], spring: [landlord], anti: [landlord, ...three.filter((i) => i !== landlord)] }[moves]
    const s: DdzState = { ...base, phase: 'play', landlord, turn: out, hands, counts: hands.map((h) => h.length), bid, robs, bombs, last: null, passes: 0, table: [null, null, null], stakes: { ...openPicks<boolean>(3), done: [true, true, true], value: doubled }, moves: played.map((seat, i) => ({ seat, cards: [`D${'46789T'[i]}`] })) }
    return act(s, out, { type: 'play', cards: hands[out]! }).state.records[0]!
  }
  it('定下地主、亮出底牌后三人同时选：谁先选都行，选完才翻开，再由地主先出', () => {
    const s = crowned(), lord = s.landlord!, [a, b] = [nextOf(lord), nextOf(nextOf(lord))]
    expect(s).toMatchObject({ phase: 'double', turn: lord, counts: three.map((i) => (i === lord ? 20 : 17)) })
    expect(ddz.view!(s, null).bottom).toHaveLength(3)
    expect([...ddz.active(s)].sort()).toEqual(three)
    expect(ddz.validate(s, lord, { type: 'play', cards: [s.hands[lord]![0]!] }, ctx())).toContain('加不加倍')
    const one = act(s, b, { type: 'double', on: true })
    expect(one.events).toEqual([{ type: 'stake', seat: b }])
    expect(deciding(one.state)).toEqual(three.filter((i) => i !== b))
    expect(ddz.validate(one.state, b, { type: 'double', on: false }, ctx())).toContain('已经选好')
    const two = act(one.state, lord, { type: 'double', on: false }), all = act(two.state, a, { type: 'double', on: true })
    expect(all.events).toEqual([{ type: 'stake', seat: a }, { type: 'stakes', doubled: three.map((i) => i !== lord) }])
    expect(all.state).toMatchObject({ phase: 'play', turn: lord, last: null })
    expect(ddz.active(all.state)).toEqual([lord])
  })
  it('没翻开前只看得到自己选的，别人只知道选好了没有；AI 也一样', () => {
    const s = crowned(), lord = s.landlord!, other = nextOf(lord)
    const yes = act(s, other, { type: 'double', on: true }), no = act(s, other, { type: 'double', on: false })
    expect(yes.events).toEqual(no.events)
    for (const who of [...three, null]) {
      const view = ddz.view!(yes.state, who)
      expect(view.stakes!.done[other]).toBe(true)
      expect(view.stakes!.value).toEqual(three.map((i) => (i === other && who === other ? true : null)))
      if (who !== other) expect(view).toEqual(ddz.view!(no.state, who))
      expect(ddz.viewEvents!(yes.events, who, yes.state)).toEqual(yes.events)
    }
  })
  it('每个农民分别和地主算，合计为零', () => {
    expect(stakeOf(0, 1, undefined)).toBe(1)
    // 叫 3 分、一个炸弹：平时 6 倍。地主和 1 号加倍，2 号没加
    expect(settle([true, true, false], { bid: 3, bombs: [0, 1, 0] })).toMatchObject({ times: 6, doubled: [true, true, false], gains: [36, -24, -12] })
    expect(settle([true, true, false], { bid: 3, bombs: [0, 1, 0], out: 1 }).gains).toEqual([-36, 24, 12])
    expect(settle([false, false, false], { bid: 3 }).gains).toEqual([6, -3, -3])
    expect(settle([false, true, false]).gains).toEqual([3, -2, -1])
    // 只有别的农民加倍，和我无关
    expect(settle([false, false, true], { out: 2 }).gains).toEqual([-3, 1, 2])
  })
  it('和抢地主、春天、反春天一起乘', () => {
    expect(settle([true, false, true], { robs: 2, moves: 'spring' })).toMatchObject({ spring: 'spring', times: 8, gains: [48, -16, -32] })
    expect(settle([true, false, true], { robs: 1, out: 2, moves: 'anti' })).toMatchObject({ spring: 'anti', times: 4, gains: [-24, 8, 16] })
    // 叫、抢、不抢、不抢：第二个人当地主，现在 2 倍
    let s = crowned({ rob: true })
    const second = s.turn
    for (const value of [1, 0, 0]) { expect(s.phase).toBe('bid'); s = act(s, s.turn, { type: 'bid', value }).state }
    expect(s).toMatchObject({ phase: 'double', robs: 1, landlord: second })
    expect(timesOf(s)).toBe(2)
  })
  it('限时：到点没选的都算不加倍，已经选了的照算；从头到尾只有一个截止时间', () => {
    const s = crowned({ limit: 20 }), due = ddz.deadline!(s)!
    expect(due.action).toEqual({ type: 'timeout' })
    expect(deciding(s)).toContain(due.seat)
    const one = act(s, s.landlord!, { type: 'double', on: true }).state
    expect(ddz.deadline!(one)!.at).toBe(due.at)
    expect(ddz.validate(one, ddz.deadline!(one)!.seat, { type: 'timeout' }, ctx(100))).toContain('时间')
    const { state, events } = act(one, ddz.deadline!(one)!.seat, { type: 'timeout' }, ctx(due.at))
    expect(state).toMatchObject({ phase: 'play', turn: s.landlord })
    expect(state.stakes!.value).toEqual(three.map((i) => i === s.landlord))
    expect(events.map((e) => e.type)).toEqual(['timeout', 'stake', 'stake', 'stakes'])
    expect(ddz.deadline!(state)!.at).toBeGreaterThan(due.at + 20_000)
    expect(ddz.deadline!(crowned())).toBeNull()
  })
  it('连续流局后直接当地主的，也要先选加不加倍', () => {
    let s = ddz.init(seats(3), 2, { ...ddz.defaultOptions, double: true }, 0)
    for (let i = 0; i < 9; i++) { expect(s.stakes).toBeNull(); s = act(s, s.turn, { type: 'bid', value: 0 }, ctx(0, i)).state }
    expect(s).toMatchObject({ phase: 'double', forced: true, bid: 1 })
  })
  it('残缺的动作都挡住，说中文原因', () => {
    const s = crowned()
    for (const bad of [null, 1, 'double', [], {}, { type: 'double' }, ...JUNK.map((on) => ({ type: 'double', on })), { type: 'double', on: 'false' }, { type: 'bid', value: 1 }, { type: 'pass' }, { type: 'ready' }, { type: 'next' }, { type: 'timeout' }]) for (const seat of [...three, -1, 3, 0.5]) expect(ddz.validate(s, seat, bad as DdzAction, ctx()), JSON.stringify(bad)).toMatch(/[一-龥]/)
    const plain = ddz.init(seats(3), 6, ddz.defaultOptions, 0)
    expect(ddz.validate(plain, plain.turn, { type: 'double', on: true }, ctx())).toMatch(/[一-龥]/)
  })
  it('三档 AI 配上各种房规都能打完，每局零和，明细相加等于总分，小结写得出每个人的倍数', () => {
    const chosen = new Set<string>()
    for (const [difficulty, seeds] of [['easy', 6], ['normal', 6], ['hard', 1]] as const) for (const extra of difficulty === 'hard' ? [{ rob: true, lazy: true }] : [{}, { rob: true, lazy: true }, { rounds: 6, limit: 20 }]) for (const s of playToEnd(ddz, 3, { seeds, difficulty, options: { double: true, ...extra } })) {
      for (const r of s.records) {
        expect(total(r.gains)).toBe(0)
        const farmers = three.filter((i) => i !== r.landlord), sign = r.out === r.landlord ? -1 : 1
        for (const i of farmers) expect(r.gains[i]).toBe(sign * r.times * stakeOf(r.landlord, i, r.doubled))
        chosen.add(`${difficulty} ${r.doubled!.some(Boolean)}`)
      }
      const rows = ddzSum(s).breakdown!.filter((r) => !r.plain)
      expect(three.map((i) => total(rows.map((r) => r.values[i]!)))).toEqual(ddz.result(s)!.scores)
      expect(totalsOf(s)).toEqual(ddz.result(s)!.scores)
    }
    // 有时加、有时不加，不是写死的
    for (const level of ['easy', 'normal']) expect([...chosen].filter((x) => x.startsWith(level))).toHaveLength(2)
  }, 20_000)
  it('AI 看牌加倍：地主拿着大牌就加，农民拿着烂牌不加；单步很快', () => {
    const s = J(crowned()), strong = ['X1', 'X2', 'S2', 'H2', 'D2', 'C2', 'SA', 'HA', 'DA', 'SK', 'HK', 'DK', 'SQ', 'HQ', 'SJ', 'HJ', 'ST', 'HT', 'S9', 'H9'], rest = fullDeck(true).filter((c) => !strong.includes(c))
    Object.assign(s, { landlord: 0, turn: 0, hands: [sortCards(strong), sortCards(rest.slice(0, 17)), sortCards(rest.slice(17))], bottom: ['S9', 'H9', 'HT'] })
    for (const level of LEVELS) for (let i = 0; i < 5; i++) {
      const t = performance.now()
      expect(ddzAi(ddz.view!(s, 0), 0, level, rngFrom(i))).toEqual({ type: 'double', on: true })
      if (level !== 'easy') expect(ddzAi(ddz.view!(s, 1), 1, level, rngFrom(i))).toEqual({ type: 'double', on: false })
      expect(performance.now() - t).toBeLessThan(1500)
    }
  })
})

describe('牛头王：两头接', () => {
  function setup(rows: number[][], hands: number[][], extra: Partial<NimmtState> = {}, options: Partial<NimmtOptions> = { both: true }): NimmtState {
    return { ...start(nimmt, hands.length, options).state, rows, hands, seen: rows.flat(), picks: openPicks<number>(hands.length), rounds: [hands.map(() => 0)], ...extra }
  }
  function trick(s: NimmtState, cards: number[]) {
    let step: { state: NimmtState; events: GameEvent[] } = { state: s, events: [] }
    cards.forEach((card, seat) => { expect(nimmt.validate(step.state, seat, { type: 'play', card }, ctx())).toBeNull(); step = nimmt.reduce(step.state, seat, { type: 'play', card }, ctx()) })
    return step
  }
  it('默认关闭；乱传的值当没开', () => {
    expect(nimmt.defaultOptions.both).toBe(false)
    const plain = nimmt.init(seats(3), 4, { limit: 66, lean: false }, 0)
    expect(plain.options).toEqual({ limit: 66, lean: false })
    for (const v of JUNK) expect(nimmt.init(seats(3), 4, { limit: 66, lean: false, both: v as boolean }, 0)).toEqual(plain)
    // 没开时比四行都小照旧要自己收一行
    expect(trick(setup([[20], [50], [60], [90]], [[3, 1], [95, 2]], {}, {}), [3, 95]).state.phase).toBe('row')
  })
  it('接到差得最少的那一头，一样多时右边优先', () => {
    const rows = [[12, 20], [33], [50, 58], [71]]
    expect(spotFor(rows, 30, true)).toEqual({ row: 1, left: true })
    expect(spotFor(rows, 24, true)).toEqual({ row: 0, left: false })
    // 26 离 20 有 6，离 33 有 7；放一行 32 就一样远了
    expect(spotFor([[12, 20], [32], [50, 58], [71]], 26, true)).toEqual({ row: 0, left: false })
    expect(spotFor(rows, 3, true)).toEqual({ row: 0, left: true })
    expect(spotFor(rows, 104, true)).toEqual({ row: 3, left: false })
    // 夹在 50 和 58 中间：去接 71 的左边
    expect(spotFor(rows, 55, true)).toEqual({ row: 3, left: true })
    // 每一行都把它夹在中间
    expect(spotFor([[1, 100], [2, 99], [3, 98], [4, 97]], 50, true)).toEqual({ row: -1, left: false })
    expect(forecast(rows, 30, true)).toEqual({ row: 1, nth: 2, heads: 0, left: true })
    expect(forecast(rows, 30)).toEqual({ row: 0, nth: 3, heads: 0 })
  })
  it('接在左边排在最前面，后面的牌按新的行首找位置', () => {
    const { state, events } = trick(setup([[20], [50], [60], [90]], [[3, 1], [18, 2], [47, 4]]), [3, 18, 47])
    // 3 先接到 20 左边，18 就夹在 3 和 20 中间，只能去接 50 的左边；47 又夹在 18 和 50 中间，去接 60 的左边
    expect(state.rows).toEqual([[3, 20], [18, 50], [47, 60], [90]])
    expect(events.filter((e) => e.type === 'place')).toEqual([{ type: 'place', seat: 0, card: 3, row: 0, nth: 2, left: true }, { type: 'place', seat: 1, card: 18, row: 1, nth: 2, left: true }, { type: 'place', seat: 2, card: 47, row: 2, nth: 2, left: true }])
    expect(state.last.every((p) => p.left)).toBe(true)
  })
  it('哪一头接成第 6 张都吃掉原来 5 张，自己的牌重开一行', () => {
    const line = [40, 41, 42, 43, 44]
    for (const [card, left] of [[38, true], [45, false]] as const) {
      const { state, events } = trick(setup([line, [70], [80], [90]], [[card, 1], [91, 2]]), [card, 91])
      expect(state.rows[0]).toEqual([card])
      expect(headsTotal(state)).toEqual([sumHeads(line), 0])
      expect(events.find((e) => e.type === 'take')).toEqual({ type: 'take', seat: 0, card, row: 0, cards: line, heads: sumHeads(line), why: 'sixth', ...(left ? { left } : {}) })
    }
    // 第 5 张不吃
    expect(trick(setup([line.slice(1), [70], [80], [90]], [[38, 1], [91, 2]]), [38, 91]).state.rows[0]).toEqual([38, 41, 42, 43, 44])
  })
  it('两头都接不上就自己选一行，选完其余的继续接', () => {
    const paused = trick(setup([[1, 100], [2, 99], [3, 98], [4, 97]], [[50, 7], [101, 8]]), [50, 101])
    expect(paused.state).toMatchObject({ phase: 'row', queue: [{ seat: 0, card: 50 }, { seat: 1, card: 101 }] })
    expect(nimmt.active(paused.state)).toEqual([0])
    const { state, events } = nimmt.reduce(paused.state, 0, { type: 'row', row: 1 }, ctx())
    expect(state.rows).toEqual([[1, 100, 101], [50], [3, 98], [4, 97]])
    expect(events[0]).toMatchObject({ type: 'take', why: 'low', heads: sumHeads([2, 99]) })
  })
  it('每行始终从小到大，牌不多不少；各人数三档 AI 都能打完，解说和预告跟引擎一致', () => {
    let left = 0
    for (const difficulty of LEVELS) for (const n of difficulty === 'hard' ? [2, 5] : [2, 4, 7, 10]) {
      let last: NimmtState | null = null
      for (const s of playToEnd(nimmt, n, { seeds: difficulty === 'hard' ? 1 : 2, difficulty, options: { both: true, limit: 33 }, check: (x, action) => {
        for (const row of x.rows) { expect(row).toEqual([...row].sort((a, b) => a - b)); expect(row.length).toBeLessThanOrEqual(5); expect(row.length).toBeGreaterThan(0) }
        left += x.last.filter((p) => p.left).length
        if (last && action.type === 'play') for (const seat of nimmt.active(last)) expect(nimmtSays(last, seat, { type: 'play', card: last.hands[seat]![0]! }).why ?? '').not.toMatch(/undefined|NaN/)
        last = x
      } })) {
        const rows = nimmtSum(s).breakdown!
        expect(s.hands.map((_, i) => total(rows.map((r) => r.values[i]!)))).toEqual(nimmt.result(s)!.scores)
        expect(s.trick).toBe(HAND)
      }
    }
    expect(left).toBeGreaterThan(100)
  }, 20_000)
  it('AI 知道能接左边：不会为躲小牌白吃一行，也会避开左边已经满了的行', () => {
    // 7 的旁边 8、9、10 开头的行有 5 张：接左边就是第 6 张；60 接 58 后面很安全
    const s = setup([[8, 9, 10, 20, 30], [58], [70, 80], [90]], [[7, 59], [1, 2], [3, 4]])
    for (const level of ['normal', 'hard'] as const) for (let i = 0; i < 5; i++) expect(nimmt.ai(nimmt.view!(s, 0), 0, level, rngFrom(i))).toEqual({ type: 'play', card: 59 })
    // 没开时 1 要收走一行；两头接时 19 紧挨着 20，是最安全的
    const free = setup([[20], [50, 51, 52, 53, 54], [70, 71, 72, 73, 74], [90, 91, 92, 93, 94]], [[19, 55], [30, 31], [40, 41]])
    for (const level of ['normal', 'hard'] as const) expect(nimmt.ai(nimmt.view!(free, 0), 0, level, rngFrom(3))).toEqual({ type: 'play', card: 19 })
  })
  it('别人扣下的牌照样看不到', () => {
    const s = setup([[20], [50], [60], [90]], [[3, 1], [18, 2], [47, 4]]), one = nimmt.reduce(s, 1, { type: 'play', card: 18 }, ctx()).state
    expect(nimmt.view!(one, 0).picks.value).toEqual([null, null, null])
    expect(nimmt.view!(one, null).hands).toEqual([[], [], []])
  })
})
/** 复盘选了某人的视角时，外壳就是这样要解说的：局面按他脱敏，动作还是原样，再告诉模块是谁在看 */
describe('复盘按某人的视角解说', () => {
  const card = (kind: Kind, i = 0) => idsOf(kind)[i]!
  const table = (extra: Partial<KittensState> = {}): KittensState => ({ ...kittens.init(seats(3), 3, { quick: true }, 0), hands: [[card('nope'), card('cat-1')], [card('nope', 1), card('cat-2')], [card('defuse'), card('cat-3')]], counts: [2, 2, 2], turn: 0, ...extra })
  const says = (s: KittensState, seat: Seat, a: KittensAction, viewer: Seat) => kittensSays(kittens.view!(s, viewer), seat, a, viewer).text

  it('炸弹猫：不说塞在第几张；不否决和慢了一步的否决说成一样，不暴露谁手里有否决', () => {
    const bury = table({ phase: 'bury', bomb: card('bomb') })
    for (const at of [0, 3, bury.left]) expect(says(bury, 0, { type: 'bury', at }, 1)).toBe('把炸弹猫偷偷塞回牌堆，没人知道塞在哪里')
    expect(kittensSays(bury, 0, { type: 'bury', at: 3 }).text).toContain('第 4 张')
    const { state } = kittens.reduce(table({ hands: [[card('skip'), card('cat-1')], [card('nope', 1), card('cat-2')], [card('nope'), card('cat-3')]] }), 0, { type: 'play', cards: [card('skip')] }, ctx())
    const once = kittens.reduce(state, 1, { type: 'nope', card: card('nope', 1), on: 0 }, ctx()).state
    const late = says(once, 2, { type: 'nope', card: card('nope'), on: 0 }, 0), pass = says(once, 2, { type: 'pass', on: 1 }, 0)
    expect(late).toBe(pass)
    expect(late).not.toMatch(/抢先|牌还在手里/)
    // 真打出来的否决是公开的，照说
    expect(says(once, 2, { type: 'nope', card: card('nope'), on: 1 }, 0)).toContain('否决')
    expect(says(table({ phase: 'give', ask: { seat: 1, target: 0, until: null } }), 0, { type: 'give', card: card('cat-1') }, 2)).toBe('交给 @1 一张牌')
    expect(says(table(), 0, { type: 'draw' }, 1)).toBe('摸一张牌，结束这个回合')
  })
  it('牛头王：扣下的牌不报数字；收走哪一行照说', () => {
    const s: NimmtState = { ...start(nimmt, 3, {}).state, rows: [[20], [50], [60], [90]], hands: [[3, 1], [18, 2], [47, 4]] }
    expect(nimmtSays(nimmt.view!(s, 1), 0, { type: 'play', card: 3 }, 1).text).toBe('扣下一张牌，等大家一起翻开')
    expect(nimmtSays(s, 0, { type: 'play', card: 3 }).text).toContain('3')
    const paused = [3, 18, 47].reduce((x, c, seat) => nimmt.reduce(x, seat, { type: 'play', card: c }, ctx()).state, s)
    expect(nimmtSays(nimmt.view!(paused, 1), 0, { type: 'row', row: 1 }, 1).text).toContain('收走第 2 行')
  })
  it('斗地主：加没加倍翻开前不说；叫牌出牌照说', () => {
    const s = ddz.init(seats(3), 6, { ...ddz.defaultOptions, double: true }, 0), up = ddz.reduce(s, s.turn, { type: 'bid', value: 3 }, ctx()).state, lord = up.landlord!, viewer = nextOf(lord)
    const [yes, no] = [true, false].map((on) => ddzSays(ddz.view!(up, viewer), lord, { type: 'double', on }, viewer))
    expect(yes).toEqual(no)
    expect(ddzSays(up, lord, { type: 'double', on: true }).text).toBe('加倍')
    expect(ddzSays(ddz.view!(s, viewer), s.turn, { type: 'bid', value: 3 }, viewer).text).toBe('叫 3 分')
  })
  it('UNO：理由里不说他手里有什么；出的牌、换给谁照说', () => {
    const s = { ...uno.init(seats(3), 4, { ...uno.defaultOptions, swap: true }, 0), turn: 0 }, look = uno.view!(s, 1)
    for (const a of [{ type: 'draw' }, { type: 'pass' }, { type: 'color', color: 'r' }, { type: 'play', card: 'wWa', color: 'r' }, { type: 'play', card: 'r7a', target: 2 }] as const) {
      const said = unoSays(look, 0, a, 1)
      expect(said.why).toBeUndefined()
      expect(said.text).toBe(unoSays(s, 0, a).text)
    }
    expect(unoSays(look, 0, { type: 'play', card: 'r7a', target: 2 }, 1).text).toBe(`出${cardName('r7a')}，和 @2 换手牌`)
  })
  it('德州、情书：动作本来就公开，脱敏以后说不出别人的底牌和手牌', () => {
    let steps = 0
    for (let seed = 1; seed <= 4; seed++) {
      const rng = rngFrom(seed)
      let h = holdem.init(seats(4), seed, { ...holdem.defaultOptions, bounty: true }, 0), l = love.init(seats(3), seed, { fast: true }, 0)
      for (let i = 0; i < 60 && !holdem.result(h); i++) {
        const seat = holdem.active(h)[0]!, a = holdem.ai(holdem.view!(h, seat), seat, 'easy', rng), viewer = (seat + 1) % 4
        const b = J(h), hidden = b.players[seat]!
        // 换一手底牌，看的人听到的一字不差
        if (h.phase === 'bet' && !hidden.shown) { hidden.cards = ['S7', 'H2']; expect(holdemSays(holdem.view!(b, viewer), seat, a)).toEqual(holdemSays(holdem.view!(h, viewer), seat, a)); steps++ }
        h = holdem.reduce(h, seat, a, ctx(0, randInt(rng, 2 ** 32))).state
      }
      for (let i = 0; i < 60 && !love.result(l); i++) {
        const seat = love.active(l)[0]!, a = love.ai(love.view!(l, seat), seat, 'normal', rng), viewer = (seat + 1) % 3
        if (a.type === 'play') {
          const said = JSON.stringify(loveSays(love.view!(l, viewer), seat, a).text), kept = l.players[seat]!.hand.filter((c) => c !== a.card)
          for (const c of kept) if (c !== a.guess) expect(said).not.toContain(nameOfCard(c))
          steps++
        }
        l = love.reduce(l, seat, a, ctx(0, randInt(rng, 2 ** 32))).state
      }
    }
    expect(steps).toBeGreaterThan(100)
  })
  it('各款打一整场，换谁看都不报错', () => {
    const run = (engine: any, say: any, n: number, options: object) => {
      const rng = rngFrom(n * 13)
      let s = engine.init(seats(n), n, { ...engine.defaultOptions, ...options }, 0), i = 0
      while (!engine.result(s) && i++ < 400) {
        const act = engine.active(s) as Seat[], seat = act[randInt(rng, act.length)]!, a = engine.ai(J(engine.view(s, seat)), seat, 'normal', rng)
        for (let viewer = 0; viewer < n; viewer++) if (viewer !== seat) expect(say(engine.view(s, viewer), seat, a, viewer).text).toMatch(/^(?!.*(undefined|NaN|null)).+$/)
        s = engine.reduce(s, seat, a, ctx(i * 1000, randInt(rng, 2 ** 32))).state
      }
    }
    run(kittens, kittensSays, 4, { quick: true })
    run(nimmt, nimmtSays, 4, { both: true, limit: 0 })
    run(ddz, ddzSays, 3, { double: true, lazy: true })
    run(uno, unoSays, 3, { swap: true, challenge: true })
    run(holdem, holdemSays, 3, { bounty: true })
    run(love, loveSays, 4, {})
  })
})
