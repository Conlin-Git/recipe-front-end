/** AI 点名对手时不能总盯着座位号最小的人：单机里玩家固定坐 0 号位，一偏就成了全桌围攻玩家 */
import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEngine } from '../../src/games/core/types'
import { engine as catan } from '../../src/games/catan/engine'
import { idsOf } from '../../src/games/kittens/data'
import { engine as kittens } from '../../src/games/kittens/engine'
import { engine as loveletter } from '../../src/games/loveletter/engine'
import { engine as machikoro } from '../../src/games/machikoro/engine'
import { CARDS as SEA } from '../../src/games/seasalt/data'
import { engine as seasalt } from '../../src/games/seasalt/engine'
import { engine as uno } from '../../src/games/uno/engine'
import { start } from './helpers'

const ME = 2
/* eslint-disable @typescript-eslint/no-explicit-any */
/** 同一个局面换不同种子各想一次，数每个对手被点名几次；foes 里的人条件一样，机会也该差不多 */
function even(engine: GameEngine<any, any, any>, state: object, level: Difficulty, key: string, foes = [0, 1, 3], times = 300) {
  const hits = new Map(foes.map((i) => [i, 0]))
  let named = 0
  for (let seed = 1; seed <= times; seed++) {
    const action = engine.ai(engine.view ? engine.view(state, ME) : state, ME, level, rngFrom(seed * 7919))
    expect(engine.validate(state, ME, action, { rand: 1, now: 0 })).toBeNull()
    const to = action[key]
    if (typeof to !== 'number') continue
    named++
    expect(foes, `点了不该点的 ${to}`).toContain(to)
    hits.set(to, hits.get(to)! + 1)
  }
  expect(named).toBeGreaterThan(times * 0.5)
  for (const [seat, n] of hits) expect(n / named, `座位 ${seat} 被点了 ${n} / ${named} 次`).toBeGreaterThan(0.6 / foes.length)
  for (const [seat, n] of hits) expect(n / named, `座位 ${seat} 被点了 ${n} / ${named} 次`).toBeLessThan(1.4 / foes.length)
}
const table = (engine: GameEngine<any, any, any>, players = 4, options = {}): any => structuredClone(start(engine, players, options, 3).state)

describe('条件一样的对手，AI 随机挑一个', () => {
  it.each(['normal', 'hard'] as const)('炸弹猫 %s：两张偷牌、三张点名、索取', (level) => {
    const defuse = idsOf('defuse')[0]!, cats = idsOf('cat-1')
    for (const hand of [[defuse, ...cats.slice(0, 2), idsOf('skip')[0]!], [defuse, ...cats.slice(0, 3)], [defuse, idsOf('favor')[0]!, idsOf('skip')[0]!]]) {
      const s = table(kittens), hands = s.hands.map((h: number[], i: number) => (i === ME ? hand : h.slice(0, hand.length)))
      // 普通难度有一半多的时候直接摸牌，多试几次
      const state = { ...s, turn: ME, hands, counts: hands.map((h: number[]) => h.length) }
      if (level === 'hard') even(kittens, state, level, 'target')
      else { const views = Array.from({ length: 900 }, (_, i) => kittens.ai(kittens.view!(state, ME), ME, level, rngFrom(i * 7919))).flatMap((a) => (a.type === 'play' && typeof a.target === 'number' ? [a.target] : [])); for (const foe of [0, 1, 3]) expect(views.filter((t) => t === foe).length / views.length).toBeGreaterThan(0.2) }
    }
  })
  it('情书：徽章并列最多的几个人机会均等，知道好几家底牌时也不挑座位', () => {
    const s = table(loveletter), players = [[4], [4], [2, 7], [4]].map((hand) => ({ hand, count: hand.length, out: false, safe: false, pile: [] }))
    even(loveletter, { ...s, turn: ME, players, badges: [1, 1, 0, 0], known: s.known.map((row: unknown[]) => row.map(() => null)) }, 'normal', 'target', [0, 1])
    const guard = players.map((p, i) => (i === ME ? { ...p, hand: [1, 7] } : p))
    even(loveletter, { ...s, turn: ME, players: guard, badges: [0, 0, 0, 0], known: s.known.map((row: unknown[], i: number) => row.map((_, j) => (i === ME && j !== ME ? 4 : null))) }, 'normal', 'target')
  })
  it('UNO 7-0 换牌：剩牌一样多时', () => {
    const s = table(uno, 4, { swap: true }), hands = [['b1a', 'b2a'], ['b3a', 'b4a'], ['r7a', 'g1a', 'g2a', 'g3a'], ['b5a', 'b6a']]
    const state = { ...s, turn: ME, hands, counts: hands.map((h) => h.length), pile: ['r5a'], color: 'r', phase: 'play', pending: 0, drawn: null, open: null, four: null }
    even(uno, state, 'normal', 'target')
    even(uno, state, 'hard', 'target', [0, 1, 3], 120)
  })
  it('海盐与纸：总分和手牌都一样时偷谁', () => {
    const s = table(seasalt), of = (kind: string, n = 0) => SEA.flatMap((c, i) => (c.kind === kind ? [i] : []))[n]!
    const hands = [[of('shell')], [of('octopus')], [of('swimmer'), of('shark')], [of('penguin')]]
    const deck = [of('shell', 1), of('octopus', 1), of('penguin', 1)]
    const state = { ...s, hands, counts: hands.map((h) => h.length), deck, left: deck.length, piles: [[of('fish')], [of('crab')]], phase: 'act', turn: ME, drawn: [] }
    even(seasalt, state, 'normal', 'target')
    even(seasalt, state, 'hard', 'target')
  })
  it.each(['normal', 'hard'] as const)('骰子街 %s：电视台收钱、商业中心换楼', (level) => {
    const s = table(machikoro), towns = s.towns.map((_: unknown, i: number) => ({ coins: 5, cards: i === ME ? { bakery: 3, tv: 1, business: 1 } : { wheat: 1, forest: 2 }, marks: [] }))
    even(machikoro, { ...s, towns, turn: ME, phase: 'tv', dice: [6] }, level, 'target')
    even(machikoro, { ...s, towns, turn: ME, phase: 'trade', dice: [6] }, level, 'target')
  })
  it.each(['normal', 'hard'] as const)('卡坦岛 %s：几家都接受报价时和谁成交', (level) => {
    const s = table(catan), hands = s.hands.map((_: unknown, i: number) => (i === ME ? [2, 0, 0, 0, 0] : [0, 1, 0, 0, 0]))
    const state = { ...s, hands, count: hands.map((h: number[]) => h.reduce((a, b) => a + b, 0)), phase: 'trade', turn: ME, first: 0, turns: 1, rolled: true, trade: { give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0], replies: [true, true, false, true], until: 99_999 } }
    even(catan, state, level, 'with')
  })
})

describe('条件不一样时，照样挑最值得的那个', () => {
  it('炸弹猫大师先向没用过拆弹的人点名要拆弹', () => {
    const s = table(kittens), hand = idsOf('cat-1').slice(0, 3), hands = s.hands.map((h: number[], i: number) => (i === ME ? hand : h.slice(0, 4)))
    const state = { ...s, turn: ME, hands, counts: hands.map((h: number[]) => h.length), stats: { ...s.stats, defused: [1, 1, 0, 0] } }
    for (let i = 0; i < 40; i++) expect(kittens.ai(kittens.view!(state, ME), ME, 'hard', rngFrom(i))).toMatchObject({ type: 'play', target: 3, want: 'defuse' })
  })
  it('卡坦岛成交时同分仍然优先手牌少的', () => {
    const s = table(catan), hands = s.hands.map((_: unknown, i: number) => (i === ME ? [2, 0, 0, 0, 0] : [0, i === 1 ? 1 : 2, 0, 0, 0]))
    const state = { ...s, hands, count: hands.map((h: number[]) => h.reduce((a, b) => a + b, 0)), phase: 'trade', turn: ME, first: 0, turns: 1, rolled: true, trade: { give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0], replies: [true, true, false, true], until: 99_999 } }
    for (let i = 0; i < 40; i++) expect(catan.ai(catan.view!(state, ME), ME, 'hard', rngFrom(i))).toEqual({ type: 'deal', with: 1 })
  })
})
