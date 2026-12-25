/** 重策游戏的可选房规：卡坦「友善强盗」、大富翁「开局发两块地」、骰子街「高低点市场」。默认都关着，关着时和原来一样。 */
import { describe, expect, it } from 'vitest'
import catan from '../../src/games/catan'
import { GRID, KNIGHT, POINT } from '../../src/games/catan/data'
import { engine as island, openPoints, points, robberSpots, type CatanAction, type CatanState } from '../../src/games/catan/engine'
import { explain as catanExplain } from '../../src/games/catan/explain'
import type { Difficulty } from '../../src/games/core/types'
import machikoro from '../../src/games/machikoro'
import { CARD, CARDS, type CardId } from '../../src/games/machikoro/cards'
import { engine as street } from '../../src/games/machikoro/engine'
import type { MachiState } from '../../src/games/machikoro/rules'
import monopoly from '../../src/games/monopoly'
import { GROUPS, lotAt, LOTS } from '../../src/games/monopoly/data'
import { engine as city } from '../../src/games/monopoly/engine'
import { netWorth, ownedBy, rentOf, type MonopolyState } from '../../src/games/monopoly/rules'
import { playToEnd, seats, start } from './helpers'

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
const ctx = { rand: 7, now: 1000 }
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
/** 别人的浏览器可能发来任何东西 */
const JUNK = ['true', 1, {}, [], 'on', null, undefined]

describe('卡坦：友善强盗', () => {
  /** 空岛，轮到 0 号、已掷骰、正要放强盗 */
  function table(edit: (s: CatanState) => void, friendly = true): CatanState {
    const s = clone(start(island, 4, { friendly }).state)
    Object.assign(s, { phase: 'robber', turn: 0, first: 0, turns: 1, rolled: true })
    edit(s)
    s.count = s.hands.map((h) => h!.reduce((a, b) => a + b, 0))
    s.cards = s.devs.map((d) => d!.reduce((a, b) => a + b, 0))
    return s
  }
  const put = (s: CatanState, seat: number, v: number, level = 1) => { s.owner[v] = seat; s.level[v] = level }
  const why = (s: CatanState, a: unknown) => island.validate(s, 0, a as CatanAction, ctx)
  const desert = (s: CatanState) => s.lands.indexOf(-1)
  /** 离沙漠最远、互不相邻的两块地各取一个只属于它的顶点 */
  const far = (s: CatanState, skip: number[] = []) => s.lands.map((_, h) => h).filter((h) => h !== desert(s) && !skip.includes(h) && !GRID.adjacent[desert(s)]!.includes(h))
  const only = (h: number, others: number[]) => GRID.hexVertices[h]!.find((v) => !GRID.vertices[v]!.hexes.some((x) => others.includes(x)))!

  it('2 分的人旁边不能放，也抢不到；3 分的照旧', () => {
    let poor = -1, rich = -1
    const s = table((s) => {
      poor = far(s)[0]!; rich = far(s, [poor, ...GRID.adjacent[poor]!])[0]!
      put(s, 1, only(poor, [rich])); s.hands[1] = [3, 0, 0, 0, 0]
      put(s, 2, only(rich, [poor]), 2); s.longest = 2; s.hands[2] = [0, 3, 0, 0, 0]
    })
    expect([openPoints(s, 1), openPoints(s, 2)]).toEqual([1, 4])
    expect(robberSpots(s)).not.toContain(poor)
    expect(why(s, { type: 'robber', at: poor })).toMatch(/2 分/)
    expect(why(s, { type: 'robber', at: rich })).toBeNull()
    const after = island.reduce(s, 0, { type: 'robber', at: rich }, ctx).state
    expect([after.count[2], after.count[0], after.phase]).toEqual([2, 1, 'main'])
    // 关着的时候照样能放、能抢
    expect(why({ ...s, friendly: false }, { type: 'robber', at: poor })).toBeNull()
  })

  it('没有别处能放时回沙漠，已经在沙漠就留下；旁边 2 分的人仍不能抢', () => {
    const s = table((s) => {
      // 每块地都挨着 1 号的一栋房子（1 号一共只有 2 分，按张数放是为了占满，分数另算）
      for (let v = 0; v < s.owner.length; v++) s.owner[v] = 1
      put(s, 1, GRID.hexVertices[desert(s)]![0]!); s.hands[1] = [5, 0, 0, 0, 0]
      s.robber = far(s)[0]!
    })
    expect(robberSpots(s)).toEqual([desert(s)])
    expect(why(s, { type: 'robber', at: far(s)[1] })).toMatch(/沙漠/)
    const back = island.reduce(s, 0, { type: 'robber', at: desert(s) }, ctx).state
    expect([back.robber, back.phase, back.count[1], back.count[0]]).toEqual([desert(s), 'main', 5, 0])
    const stay = { ...s, robber: desert(s) }
    expect(robberSpots(stay)).toEqual([desert(s)])
    expect(why(stay, { type: 'robber', at: desert(s) })).toBeNull()
    expect(catanExplain(stay, 0, { type: 'robber', at: desert(s) }).text).toMatch(/留在/)
    for (const level of LEVELS) expect(island.ai(clone(stay), 0, level, Math.random)).toEqual({ type: 'robber', at: desert(s) })
  })

  it('几个人挨着同一块地：抢人名单里没有 2 分的人', () => {
    const s = table((s) => {
      const [a, b, c] = GRID.hexVertices[desert(s)]!.filter((_, i) => i % 2 === 0)
      put(s, 1, a!); put(s, 2, b!, 2); s.army = 2; put(s, 3, c!, 2); s.longest = 3
      // 别处都挨着 1 号，只剩沙漠
      s.owner.forEach((o, v) => { if (o === -1) s.owner[v] = 1 })
      s.hands = [[0, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 0, 0, 0, 0]]
      s.robber = far(s)[0]!
    })
    const after = island.reduce(s, 0, { type: 'robber', at: desert(s) }, ctx).state
    expect([after.phase, [...after.victims].sort()]).toEqual(['steal', [2, 3]])
    expect(island.validate(after, 0, { type: 'steal', from: 1 }, ctx)).toBeTruthy()
  })

  it('只算公开分：别人藏着胜利点卡也按 2 分护着，原因里不提', () => {
    let at = -1
    const s = table((s) => { at = far(s)[0]!; put(s, 1, only(at, [])); put(s, 1, GRID.hexVertices[at]!.find((v) => v !== only(at, []) && !GRID.vertices[only(at, [])]!.vertices.includes(v))!); s.devs[1] = [0, 3, 0, 0, 0] })
    expect([points(s, 1), openPoints(s, 1)]).toEqual([5, 2])
    expect(robberSpots(s)).not.toContain(at)
    // 脱敏后的视图算出来一模一样，AI 和界面不会和引擎对不上
    for (const seat of [0, 2, null]) expect(robberSpots(island.view!(s, seat))).toEqual(robberSpots(s))
    expect(why(s, { type: 'robber', at })).not.toMatch(/胜利点/)
    expect(s.devs[1]![POINT]).toBe(3)
  })

  it('打骑士也一样；手牌超过 7 张照样弃一半', () => {
    const s = table((s) => { s.phase = 'main'; put(s, 1, only(far(s)[0]!, [])); s.devs[0]![KNIGHT] = 1; s.fresh = [0, 0, 0, 0, 0] })
    const after = island.reduce(s, 0, { type: 'knight' }, ctx).state
    expect(after.phase).toBe('robber')
    expect(why(after, { type: 'robber', at: far(s)[0] })).toBeTruthy()
    const rolling = table((s) => { s.phase = 'roll'; s.rolled = false; s.hands[1] = [9, 0, 0, 0, 0]; put(s, 1, 0) })
    for (let rand = 1; ; rand++) {
      const next = island.reduce(rolling, 0, { type: 'roll' }, { rand, now: 0 }).state
      if (next.dice![0]! + next.dice![1]! !== 7) continue
      expect([next.phase, next.owe[1]]).toEqual(['discard', 4])
      break
    }
  })

  it('默认关着，和原来一步不差；乱填的选项当没开；旧存档没有这个字段也当没开', () => {
    expect(island.defaultOptions.friendly).toBe(false)
    for (const v of JUNK) expect(island.init(seats(3), 1, { target: 10, friendly: v as never }, 0).friendly).toBe(false)
    const { friendly: _, ...old } = table((s) => { put(s, 1, only(far(s)[0]!, [])); s.hands[1] = [2, 0, 0, 0, 0] })
    const spots = old.lands.map((_, h) => h).filter((h) => h !== old.robber)
    expect(robberSpots(old as CatanState)).toEqual(spots)
    expect(why(old as CatanState, { type: 'robber', at: old.robber })).toMatch(/换一块/)
    expect(island.reduce(old as CatanState, 0, { type: 'robber', at: far(old as CatanState)[0]! }, ctx).state.count[1]).toBe(1)
  })

  it('残缺动作只给中文原因', () => {
    const s = table((s) => put(s, 1, 0))
    for (const at of [null, -1, 0.5, NaN, '3', {}, 99]) expect(why(s, { type: 'robber', at })).toMatch(/[一-龥]/)
  })

  it.each([3, 4])('%i 人，三档 AI 都能打到底', (n) => {
    for (const difficulty of LEVELS) for (const s of playToEnd(island, n, {
      seeds: difficulty === 'hard' ? 1 : 2, difficulty, options: { friendly: true }, maxSteps: 12000,
      check: (s) => { for (let r = 0; r < 5; r++) if (s.bank[r]! + s.hands.reduce((sum, h) => sum + h![r]!, 0) !== 19) throw new Error('资源张数不守恒') },
    })) {
      const rows = catan.summarize(s).breakdown!
      expect(s.hands.map((_, i) => rows.reduce((sum, r) => sum + r.values[i]!, 0))).toEqual(island.result(s)!.scores)
    }
  }, 60_000)
})

describe('大富翁：开局发两块地', () => {
  const deal = (n: number, seed: number, extra: object = {}) => start(city, n, { deal: true, ...extra }, seed).state

  it.each([2, 3, 4, 5, 6])('%i 人：各两块、不重复，按标价付钱，日志一行写清', (n) => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = deal(n, seed)
      expect(LOTS.filter((at) => s.owner[at] !== null)).toHaveLength(n * 2)
      for (let seat = 0; seat < n; seat++) {
        const lots = ownedBy(s, seat)
        expect(lots).toHaveLength(2)
        expect(s.players[seat]!.cash).toBe(1500 - lots.reduce((sum, at) => sum + lotAt(at).price, 0))
        expect(netWorth(s, seat)).toBe(1500)
        for (const at of lots) expect(s.log[0]!.text).toContain(lotAt(at).name)
      }
      expect(s.log).toHaveLength(1)
      expect([s.phase, s.round, s.houses.some(Boolean), s.mortgaged.some(Boolean)]).toEqual(['roll', 1, false, false])
    }
  })

  it('同一副牌堆：开不开只差发出去的地和付掉的钱', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const on = deal(4, seed), off = start(city, 4, {}, seed).state
      expect({ ...on, owner: off.owner, players: off.players, log: [] }).toEqual(off)
      expect(off.owner.every((o) => o === null)).toBe(true)
    }
    expect(city.defaultOptions.deal).toBe(false)
    for (const v of JUNK) expect(city.init(seats(3), 1, { rounds: 30, auctions: true, deal: v as never }, 0)).toEqual(start(city, 3).state)
  })

  it('发到手就集齐一种颜色：空地租金立刻翻倍；只有一块的不翻', () => {
    let found: MonopolyState | null = null
    for (let seed = 1; seed < 4000 && !found; seed++) { const s = deal(6, seed); if ([0, 7].some((g) => s.owner[GROUPS[g]![0]!] !== null && GROUPS[g]!.every((at) => s.owner[at] === s.owner[GROUPS[g]![0]!]))) found = s }
    expect(found).not.toBeNull()
    for (const at of LOTS.filter((x) => found!.owner[x] !== null && lotAt(x).kind === 'lot')) {
      const set = GROUPS[lotAt(at).group]!.every((x) => found!.owner[x] === found!.owner[at])
      expect(rentOf(found!, at, 7)).toBe(lotAt(at).rent[0]! * (set ? 2 : 1))
    }
  })

  it.each([2, 4, 6])('%i 人：和拍卖、回合上限一起开，三档 AI 都能打到底', (n) => {
    for (const difficulty of LEVELS) for (const auctions of [true, false]) for (const s of playToEnd(city, n, {
      seeds: 1, seedFrom: n, difficulty, options: { deal: true, auctions, rounds: 15 }, maxSteps: 20000,
      check: (s) => { if (s.bank.houses + s.houses.filter((x) => x < 5).reduce((a, b) => a + b, 0) !== 32) throw new Error('房子不守恒') },
    })) {
      const rows = monopoly.summarize(s).breakdown!
      expect(s.players.map((_, i) => rows.reduce((sum, r) => sum + r.values[i]!, 0))).toEqual(city.result(s)!.scores)
      expect(s.round).toBeLessThanOrEqual(15)
    }
  }, 60_000)
})

describe('骰子街：高低点市场', () => {
  const both = { harbor: true, highlow: true }
  const kind = (id: CardId) => (CARD[id].color === 'purple' ? 'purple' : CARD[id].hi <= 6 ? 'low' : 'high')
  const kinds = (s: MachiState) => (['low', 'high', 'purple'] as const).map((k) => s.piles.filter((p) => kind(p.card) === k).length)
  const cards = (s: MachiState) => {
    const n = {} as Record<CardId, number>
    for (const c of CARDS) n[c.id] = s.deck.filter((x) => x === c.id).length + (s.piles.find((p) => p.card === c.id)?.left ?? 0) + s.towns.reduce((sum, t) => sum + (t.cards[c.id] ?? 0), 0)
    return n
  }

  it('每种牌不是低点就是高点，没有跨着 6 和 7 的', () => {
    for (const c of CARDS.filter((x) => x.color !== 'purple')) expect(c.hi <= 6 || c.lo >= 7, c.name).toBe(true)
  })

  it('开局就是低 5、高 5、紫 2，不重样；张数一张不少', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = start(street, 4, both, seed).state
      expect(kinds(s)).toEqual([5, 5, 2])
      expect(new Set(s.piles.map((p) => p.card)).size).toBe(12)
      expect(s.deckLeft).toBe(s.deck.length)
      expect(cards(s)).toEqual(cards(start(street, 4, { harbor: true }, seed).state))
    }
  })

  it('买空一摞，补的是同一类；这一类抽完就不再补，别的照补', () => {
    const s = structuredClone(start(street, 2, both, 3).state), low = s.piles.find((p) => kind(p.card) === 'low')!
    Object.assign(s, { phase: 'buy' }); s.towns[s.turn]!.coins = 50; low.left = 1
    const next = street.reduce(s, s.turn, { type: 'buy', card: low.card }, ctx).state
    expect(kinds(next)).toEqual([5, 5, 2])
    expect(next.deckLeft).toBeLessThan(s.deckLeft)
    const dry = { ...s, deck: s.deck.filter((id) => kind(id) !== 'low') }
    expect(kinds(street.reduce(dry, dry.turn, { type: 'buy', card: low.card }, ctx).state)).toEqual([4, 5, 2])
  })

  it('只在港口扩展里生效；乱填当没开；没有这个字段的旧存档照旧是 10 摞', () => {
    expect(street.defaultOptions.highlow).toBe(false)
    expect(start(street, 3, { highlow: true }).state).toEqual(start(street, 3).state)
    for (const v of JUNK) expect(street.init(seats(3), 1, { harbor: true, highlow: v as never }, 0)).toEqual(start(street, 3, { harbor: true }).state)
    const { highlow: _, ...old } = structuredClone(start(street, 2, { harbor: true }, 5).state) as MachiState
    expect(old.piles).toHaveLength(10)
    Object.assign(old, { phase: 'buy' }); old.towns[old.turn]!.coins = 50
    const thin = old.piles.find((p) => p.left === 1) ?? Object.assign(old.piles[0]!, { left: 1 })
    expect(street.reduce(old as MachiState, old.turn, { type: 'buy', card: thin.card }, ctx).state.piles).toHaveLength(10)
  })

  it('牌堆里还有什么、什么顺序都不下发，只给剩余张数', () => {
    const s = start(street, 3, both).state
    for (const seat of [0, 1, null]) {
      const v = street.view!(s, seat)
      expect([v.deck, v.deckLeft]).toEqual([[], s.deck.length])
      expect(Object.keys(v).sort()).toEqual(Object.keys(start(street, 3).state).sort())
    }
  })

  it.each([2, 3, 4])('%i 人，三档 AI 都能打到底，始终是低 5、高 5、紫 2', (n) => {
    for (const difficulty of LEVELS) for (const s of playToEnd(street, n, {
      seeds: difficulty === 'hard' ? 1 : 2, difficulty, options: both,
      check: (s) => kinds(s).forEach((have, i) => {
        const want = [5, 5, 2][i]!, k = (['low', 'high', 'purple'] as const)[i]!
        if (have > want || (have < want && s.deck.some((id) => kind(id) === k))) throw new Error(`市场不对：${kinds(s)}`)
      }),
    })) expect(cards(s)).toEqual(cards(start(street, n, both).state))
    expect(machikoro.options.map((o) => o.key)).toContain('highlow')
  }, 60_000)
})
