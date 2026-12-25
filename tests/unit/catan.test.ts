// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive } from 'vue'
import { setLively } from '../../src/design-system/lively'
import { chooseAction } from '../../src/games/catan/ai'
import { CARD_COUNT, COST, GRID, KNIGHT, MONOPOLY, NUMBERS, PLENTY, POINT, PORTS, ROADS } from '../../src/games/catan/data'
import { apply, engine, longestRoad, points, produce, rate, robberSpots, type CatanAction, type CatanState } from '../../src/games/catan/engine'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import View from '../../src/games/catan/View.vue'
import { playToEnd, seats, start } from './helpers'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

const ctx = { rand: 7, now: 1000 }
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x))
/** 空棋盘、轮到座位 0、已掷骰，可直接改写 */
function table(edit: (s: CatanState) => void = () => {}, players = 3): CatanState {
  const s = clone(start(engine, players).state)
  s.phase = 'main'; s.turn = 0; s.first = 0; s.turns = 1; s.rolled = true
  edit(s)
  s.count = s.hands.map((h) => h!.reduce((a, b) => a + b, 0))
  s.cards = s.devs.map((d) => d!.reduce((a, b) => a + b, 0))
  s.bank = [0, 1, 2, 3, 4].map((r) => Math.min(s.bank[r]!, 19 - s.hands.reduce((sum, h) => sum + h![r]!, 0)))
  return s
}
const act = (s: CatanState, seat: Seat, a: CatanAction, c = ctx) => { expect(engine.validate(s, seat, a, c)).toBeNull(); return engine.reduce(s, seat, a, c) }
const why = (s: CatanState, seat: Seat, a: unknown) => engine.validate(s, seat, a as CatanAction, ctx)
/** 沿顶点走出一条不重复的路，返回边与途经顶点 */
function path(from: number, length: number, avoid: number[] = []): { edges: number[]; stops: number[] } {
  const search = (v: number, stops: number[], edges: number[]): { edges: number[]; stops: number[] } | null => {
    if (edges.length === length) return { edges, stops }
    for (const e of GRID.vertices[v]!.edges) {
      const n = GRID.edges[e]!.a === v ? GRID.edges[e]!.b : GRID.edges[e]!.a
      if (stops.includes(n) || avoid.includes(n)) continue
      const found = search(n, [...stops, n], [...edges, e])
      if (found) return found
    }
    return null
  }
  return search(from, [from], [])!
}
const lay = (s: CatanState, seat: Seat, edges: number[]) => edges.forEach((e) => { s.roads[e] = seat })
const put = (s: CatanState, seat: Seat, v: number, level = 1) => { s.owner[v] = seat; s.level[v] = level }
const inner = GRID.vertices.findIndex((v) => v.hexes.length === 3 && v.vertices.every((n) => GRID.vertices[n]!.hexes.length === 3))

describe('棋盘', () => {
  it('地形、数字、港口数量正确，6 与 8 不相邻，港口不共用顶点', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { state: s } = start(engine, 4, {}, seed)
      expect([-1, 0, 1, 2, 3, 4].map((r) => s.lands.filter((l) => l === r).length)).toEqual([1, 3, 4, 4, 4, 3])
      expect(s.numbers.filter(Boolean).sort((a, b) => a - b)).toEqual([...NUMBERS])
      expect(s.numbers[s.lands.indexOf(-1)]).toBe(0)
      expect(s.robber).toBe(s.lands.indexOf(-1))
      s.numbers.forEach((n, i) => { if (n === 6 || n === 8) for (const j of GRID.adjacent[i]!) expect([6, 8]).not.toContain(s.numbers[j]) })
      expect(s.ports.map((p) => p.kind).sort()).toEqual([...PORTS].sort())
      const ends = s.ports.flatMap((p) => [GRID.edges[p.edge]!.a, GRID.edges[p.edge]!.b])
      expect(new Set(ends).size).toBe(18)
      expect(CARD_COUNT.map((_, k) => s.deck.filter((c) => c === k).length)).toEqual([14, 5, 2, 2, 2])
    }
  })
  it('蛇形开局，第二个村庄得到起始资源', () => {
    let s = start(engine, 4).state
    const order: number[] = []
    while (s.phase.startsWith('setup')) { const seat = s.turn; if (s.phase === 'setup-town') order.push(seat); s = act(s, seat, chooseAction(s, seat, 'normal', rngFrom(3))).state }
    expect(order).toEqual([...order.slice(0, 4), ...order.slice(0, 4).reverse()])
    expect(new Set(order.slice(0, 4)).size).toBe(4)
    for (let i = 0; i < 4; i++) { expect(s.owner.filter((o) => o === i)).toHaveLength(2); expect(s.count[i]).toBeGreaterThan(0); expect(s.count[i]).toBeLessThanOrEqual(3) }
    expect([s.phase, s.turn]).toEqual(['roll', order[0]])
  })
})
describe('建造', () => {
  it('距离规则：相邻顶点不能建，且要挨着自己的路', () => {
    const { edges, stops } = path(inner, 2)
    const s = table((t) => { put(t, 1, inner); lay(t, 0, edges); t.hands[0] = [2, 2, 2, 2, 0] })
    expect(why(s, 0, { type: 'town', at: inner })).toMatch('已经有房子')
    expect(why(s, 0, { type: 'town', at: stops[1]! })).toMatch('太近')
    const lonely = GRID.vertices.findIndex((v, i) => !stops.includes(i) && !v.vertices.some((n) => stops.includes(n)))
    expect(why(s, 0, { type: 'town', at: lonely })).toMatch('路旁边')
    const next = act(s, 0, { type: 'town', at: stops[2]! }).state
    expect([next.level[stops[2]!], next.hands[0], next.bank]).toEqual([1, [1, 1, 1, 1, 0], [18, 18, 18, 18, 19]])
  })
  it('路不能穿过别人的房子', () => {
    const { edges, stops } = path(inner, 2)
    const s = table((t) => { lay(t, 0, [edges[0]!]); put(t, 1, stops[1]!); t.hands[0] = [1, 1, 0, 0, 0] })
    expect(why(s, 0, { type: 'road', at: edges[1]! })).toMatch('穿过')
    const free = table((t) => { lay(t, 0, [edges[0]!]); t.hands[0] = [1, 1, 0, 0, 0] })
    expect(why(free, 0, { type: 'road', at: edges[1]! })).toBeNull()
  })
  it('棋子有上限，城市只能由自己的村庄升级', () => {
    const s = table((t) => { put(t, 0, inner); t.hands[0] = [0, 0, 0, 2, 3] })
    expect(why(s, 0, { type: 'city', at: inner + 1 })).toMatch('自己的村庄')
    const next = act(s, 0, { type: 'city', at: inner }).state
    expect([next.level[inner], points(next, 0), next.hands[0]]).toEqual([2, 2, [0, 0, 0, 0, 0]])
    const full = table((t) => { GRID.vertices.slice(0, 40).filter((_, i) => i % 10 === 0).forEach((_, i) => put(t, 0, i * 10, 2)); put(t, 0, 45); t.hands[0] = [0, 0, 0, 2, 3]; t.target = 99 })
    expect(why(full, 0, { type: 'city', at: 45 })).toMatch('用完')
  })
})
describe('最长道路', () => {
  it('分叉只算最长的一支，绕圈时每条边算一次', () => {
    const s = table(), ring = GRID.hexEdges[9]!, corner = GRID.hexVertices[9]![0]!
    const out = GRID.vertices[corner]!.edges.find((e) => !ring.includes(e))!
    lay(s, 0, ring)
    expect(longestRoad(s.roads, s.owner, 0)).toBe(6)
    lay(s, 0, [out])
    expect(longestRoad(s.roads, s.owner, 0)).toBe(7)
    // 从同一点伸出 3、2、1 三支：最长是 3 + 2
    const t = table(), a = path(inner, 3), b = path(inner, 2, a.stops.slice(1)), c = GRID.vertices[inner]!.edges.find((e) => e !== a.edges[0] && e !== b.edges[0])!
    lay(t, 0, [...a.edges, ...b.edges, c])
    expect(longestRoad(t.roads, t.owner, 0)).toBe(5)
  })
  it('被别人的房子截断后重新归属；并列保持原主，截断后多人并列则收回', () => {
    const all = GRID.vertices.map((_, i) => i), attempt = (v: number, n: number, avoid: number[]) => { try { return avoid.includes(v) ? null : path(v, n, avoid) } catch { return null } }
    const grow = (stops: number[]) => [...new Set(stops.flatMap((v) => [v, ...GRID.vertices[v]!.vertices]))]
    // 我的 6 段路，中点是三岔口，方便别人从旁边插进来
    const mine = all.map((v) => attempt(v, 6, [])).find((p) => p && GRID.vertices[p.stops[3]!]!.edges.length === 3)!, cut = mine.stops[3]!
    const spur = GRID.vertices[cut]!.edges.find((e) => !mine.edges.includes(e))!
    const rival = all.map((v) => attempt(v, 5, grow(mine.stops))).find((x) => x)!
    const third = all.map((v) => attempt(v, 5, [...grow(mine.stops), ...rival.stops])).find((x) => x)!
    const base = (rivals: Array<{ edges: number[] }>) => table((t) => {
      lay(t, 0, mine.edges); t.longest = 0; t.roadLen = [6, 0, 0, 0]
      rivals.forEach((r, i) => lay(t, i + 1, r.edges))
      lay(t, 3, [spur]); t.turn = 3; t.hands[3] = [1, 1, 1, 1, 0]
    }, 4)
    const alone = act(base([]), 3, { type: 'town', at: cut }).state
    expect([alone.longest, alone.roadLen[0]]).toEqual([null, 3])
    const passed = act(base([rival]), 3, { type: 'town', at: cut }).state
    expect([passed.longest, points(passed, 1)]).toEqual([1, 2])
    const even2 = act(base([rival, third]), 3, { type: 'town', at: cut }).state
    expect([even2.roadLen.slice(0, 3), even2.longest]).toEqual([[3, 5, 5], null])
    // 并列：别人追平时不易主
    const tie = table((t) => { lay(t, 0, mine.edges.slice(0, 5)); t.longest = 0; lay(t, 1, rival.edges.slice(0, 4)); t.turn = 1; t.hands[1] = [1, 1, 0, 0, 0] })
    const even = act(tie, 1, { type: 'road', at: rival.edges[4]! }).state
    expect([even.roadLen[0], even.roadLen[1], even.longest]).toEqual([5, 5, 0])
  })
})
describe('产出与强盗', () => {
  /** 找一块有产出的地，把它的一个角给 0 号，对角给 1 号 */
  const field = (s: CatanState) => { const h = s.lands.findIndex((l, i) => l >= 0 && i !== s.robber && s.numbers.filter((n) => n === s.numbers[i]).length === 1); return h === -1 ? s.lands.findIndex((l) => l >= 0) : h }
  it('村庄 1 张、城市 2 张，强盗所在地块不产出', () => {
    const s = table(), h = field(s), r = s.lands[h]!
    put(s, 0, GRID.hexVertices[h]![0]!, 1); put(s, 1, GRID.hexVertices[h]![3]!, 2)
    const only = (t: CatanState) => { t.numbers = t.numbers.map((n, i) => (i === h ? n : 0)); return t }
    const t = only(clone(s)); produce(t, s.numbers[h]!, [])
    expect([t.hands[0]![r], t.hands[1]![r], t.bank[r]]).toEqual([1, 2, 16])
    const u = only(clone(s)); u.robber = h; produce(u, s.numbers[h]!, [])
    expect(u.count).toEqual([0, 0, 0])
  })
  it('银行不足：多人受影响时谁都不发，只涉及一人时发完剩下的', () => {
    const s = table(), h = field(s), r = s.lands[h]!
    s.numbers = s.numbers.map((n, i) => (i === h ? n : 0))
    put(s, 0, GRID.hexVertices[h]![0]!, 2)
    s.bank[r] = 1
    const one = clone(s); produce(one, s.numbers[h]!, [])
    expect([one.hands[0]![r], one.bank[r]]).toEqual([1, 0])
    const two = clone(s); put(two, 1, GRID.hexVertices[h]![3]!); two.bank[r] = 2; produce(two, s.numbers[h]!, [])
    expect([two.hands[0]![r], two.hands[1]![r], two.bank[r]]).toEqual([0, 0, 2])
  })
  it('掷出 7：超过 7 张的人同时弃一半，之后移动强盗并抢牌', () => {
    const seven = Array.from({ length: 500 }, (_, i) => i).find((rand) => { const s = table((t) => { t.phase = 'roll' }); const d = engine.reduce(s, 0, { type: 'roll' }, { rand, now: 0 }).state.dice!; return d[0]! + d[1]! === 7 })!
    const s = table((t) => { t.phase = 'roll'; t.hands = [[3, 3, 3, 0, 0], [2, 2, 2, 1, 0], [0, 0, 0, 4, 4]] })
    let n = act(s, 0, { type: 'roll' }, { rand: seven, now: 0 }).state
    expect([n.phase, n.owe, engine.active(n)]).toEqual(['discard', [4, 0, 4], [0, 2]])
    expect(why(n, 1, { type: 'discard', cards: [1, 0, 0, 0, 0] })).toBeTruthy()
    expect(why(n, 2, { type: 'discard', cards: [0, 0, 0, 1, 1] })).toMatch('4')
    expect(why(n, 2, { type: 'discard', cards: [4, 0, 0, 0, 0] })).toMatch('没有')
    n = act(n, 2, { type: 'discard', cards: [0, 0, 0, 2, 2] }).state
    expect(n.phase).toBe('discard')
    n = act(n, 0, { type: 'discard', cards: [2, 1, 1, 0, 0] }).state
    expect([n.phase, n.count, engine.active(n)]).toEqual(['robber', [5, 7, 4], [0]])
    expect(why(n, 0, { type: 'robber', at: n.robber })).toMatch('换一块')
    const h = n.lands.findIndex((_, i) => i !== n.robber), t = clone(n)
    put(t, 1, GRID.hexVertices[h]![0]!); put(t, 2, GRID.hexVertices[h]![3]!)
    const both = act(t, 0, { type: 'robber', at: h }).state
    expect([both.phase, both.victims.sort()]).toEqual(['steal', [1, 2]])
    const done = act(both, 0, { type: 'steal', from: 1 }).state
    expect([done.phase, done.count]).toEqual(['main', [6, 6, 4]])
  })
})
describe('交易', () => {
  it('银行 4:1，港口 3:1 与 2:1', () => {
    const s = table((t) => { t.hands[0] = [4, 3, 2, 0, 0] })
    expect([rate(s, 0, 0), why(s, 0, { type: 'bank', give: 0, want: 4 }), why(s, 0, { type: 'bank', give: 1, want: 4 })]).toEqual([4, null, '要 4 张才能换 1 张'])
    const any = s.ports.find((p) => p.kind === 5)!, wool = s.ports.find((p) => p.kind === 2)!
    const p = clone(s); put(p, 0, GRID.edges[any.edge]!.a); put(p, 0, GRID.edges[wool.edge]!.b)
    expect([0, 1, 2, 3, 4].map((r) => rate(p, 0, r))).toEqual([3, 3, 2, 3, 3])
    expect(rate(p, 1, 2)).toBe(4)
    const n = act(p, 0, { type: 'bank', give: 2, want: 4 }).state
    expect([n.hands[0], n.bank]).toEqual([[4, 3, 0, 0, 1], [15, 16, 19, 19, 18]])
  })
  it('报价：同时回应，发起者挑一位成交；次数有限；全拒绝自动作废', () => {
    const s = table((t) => { t.hands = [[2, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 1, 1, 0, 0]] })
    const offer: CatanAction = { type: 'offer', give: [1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }
    expect(why(s, 0, { ...offer, want: [1, 0, 0, 0, 0] })).toMatch('同一种')
    expect(why(s, 0, { ...offer, want: [0, 0, 0, 0, 0] })).toMatch('双方')
    let n = act(s, 0, offer).state
    expect([n.phase, engine.active(n), engine.deadline!(n)?.at]).toEqual(['trade', [1, 2], 31_000])
    expect(why(n, 0, { type: 'end' })).toBeTruthy()
    expect(why(n, 0, { type: 'deal', with: 1 })).toMatch('没有接受')
    n = act(n, 2, { type: 'reply', yes: true }).state
    // 有人接受后不必等其他人
    const quick = act(n, 0, { type: 'deal', with: 2 }).state
    expect([quick.hands, quick.phase, quick.trade]).toEqual([[[1, 1, 0, 0, 0], [0, 1, 0, 0, 0], [1, 0, 1, 0, 0]], 'main', null])
    n = act(n, 1, { type: 'reply', yes: false }).state
    expect(engine.active(n)).toEqual([0])
    let r = s
    for (let i = 0; i < 3; i++) { r = act(r, 0, offer).state; r = act(r, 1, { type: 'reply', yes: false }).state; r = act(r, 2, { type: 'reply', yes: false }).state; expect(r.phase).toBe('main') }
    expect(why(r, 0, offer)).toMatch('最多报价')
    const poor = table((t) => { t.hands = [[2, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]] })
    const asked = act(poor, 0, offer).state
    expect([engine.active(asked), why(asked, 1, { type: 'reply', yes: true })]).toEqual([[1], '你的资源不够'])
  })
})
describe('发展卡', () => {
  it('当回合买的不能用，每回合一张，骑士可在掷骰前用', () => {
    const s = table((t) => { t.hands[0] = [...COST.card]; t.deck = [...t.deck.filter((c) => c !== KNIGHT), KNIGHT] ; t.deckLeft = t.deck.length })
    const n = act(s, 0, { type: 'card' }).state
    expect(why(n, 0, { type: 'knight' })).toMatch('刚买')
    const later = table((t) => { t.phase = 'roll'; t.rolled = false; t.devs[0] = [1, 0, 1, 1, 1] })
    expect(why(later, 0, { type: 'monopoly', res: 1 })).toMatch('先掷骰')
    let k = act(later, 0, { type: 'knight' }).state
    expect([k.phase, k.knights[0]]).toEqual(['robber', 1])
    k = act(k, 0, { type: 'robber', at: (k.robber + 1) % 19 }).state
    expect(k.phase).toBe('roll')
    const main = clone(k); main.phase = 'main'
    expect(why(main, 0, { type: 'roads' })).toMatch('只能用一张')
  })
  it('垄断、丰收、修路', () => {
    const { edges } = path(inner, 3)
    const s = table((t) => { t.devs[0] = [0, 0, 1, 1, 1]; t.hands = [[0, 0, 0, 0, 0], [0, 3, 0, 1, 0], [0, 2, 0, 0, 0]]; lay(t, 0, [edges[0]!]) })
    const m = act(s, 0, { type: 'monopoly', res: 1 }).state
    expect([m.hands[0], m.count, m.devs[0]![MONOPOLY]]).toEqual([[0, 5, 0, 0, 0], [5, 1, 0], 0])
    const p = act(s, 0, { type: 'plenty', a: 4, b: 4 }).state
    expect([p.hands[0], p.devs[0]![PLENTY]]).toEqual([[0, 0, 0, 0, 2], 0])
    let r = act(s, 0, { type: 'roads' }).state
    expect([r.phase, r.freeRoads, r.devs[0]![ROADS]]).toEqual(['roads', 2, 0])
    r = act(r, 0, { type: 'road', at: edges[1]! }).state
    r = act(r, 0, { type: 'road', at: edges[2]! }).state
    expect([r.phase, r.count[0], r.roadLen[0]]).toEqual(['main', 0, 3])
  })
  it('最大骑士：满 3 张才有，追平不易主，超过才易主', () => {
    const play = (knights: number[], army: Seat | null) => act(table((t) => { t.knights = knights; t.army = army; t.devs[0] = [1, 0, 0, 0, 0] }), 0, { type: 'knight' }).state.army
    expect([play([1, 0, 0], null), play([2, 0, 0], null), play([2, 3, 0], 1), play([3, 3, 0], 1)]).toEqual([null, 0, 1, 0])
  })
  it('自己回合达到目标分立即获胜，胜利点卡计入', () => {
    const s = table((t) => { put(t, 0, inner); t.devs[0] = [0, 5, 0, 0, 0]; t.army = 0; t.knights = [3, 0, 0]; t.hands[0] = [0, 0, 0, 2, 3]; t.target = 9 })
    expect([points(s, 0), points(engine.view!(s, 1), 0)]).toEqual([8, 3])
    const n = act(s, 0, { type: 'city', at: inner }).state
    expect([engine.result(n)!.winners, engine.active(n)]).toEqual([[0], []])
    expect(engine.result(n)!.scores![0]).toBe(9)
  })
})
describe('隐藏信息与健壮性', () => {
  it('视图与事件不泄露别人的手牌、发展卡和牌堆', () => {
    const s = table((t) => { t.hands = [[1, 2, 0, 0, 0], [0, 3, 1, 0, 0], [0, 0, 0, 5, 0]]; t.devs = [[0, 1, 0, 0, 0], [2, 1, 0, 0, 0], [0, 0, 1, 0, 0]]; t.fresh = [0, 1, 0, 0, 0] })
    for (const seat of [0, 1, 2, null]) {
      const v = engine.view!(s, seat)
      expect(v.hands).toEqual(s.hands.map((h, i) => (i === seat ? h : null)))
      expect(v.devs).toEqual(s.devs.map((d, i) => (i === seat ? d : null)))
      expect([v.deck, v.deckLeft, v.count, v.cards, v.fresh]).toEqual([[], 25, [3, 4, 5], [1, 3, 1], seat === 0 ? s.fresh : null])
    }
    const secret = (e: GameEvent) => (e.type === 'steal' ? e.res : e.type === 'card' ? e.kind : e.cards)
    const events: GameEvent[] = [{ type: 'steal', from: 0, to: 1, res: 3 }, { type: 'card', seat: 1, kind: POINT }, { type: 'discard', seat: 2, n: 2, cards: [2, 0, 0, 0, 0] }]
    expect(engine.viewEvents!(events, 1, s).map(secret)).toEqual([3, POINT, null])
    expect(engine.viewEvents!(events, null, s).map(secret)).toEqual([null, null, null])
    expect(engine.viewEvents!(events, 0, s)[0]!.res).toBe(3)
  })
  it('挡住格式错误的动作', () => {
    const s = table((t) => { t.hands[0] = [5, 5, 5, 5, 5]; t.devs[0] = [1, 1, 1, 1, 1] })
    for (const a of [null, {}, { type: 'x' }, { type: 'town', at: 'a' }, { type: 'town', at: 54 }, { type: 'road', at: -1 }, { type: 'city', at: 1.5 }, { type: 'bank', give: 0, want: 0 }, { type: 'bank', give: 9, want: 0 }, { type: 'offer', give: [1], want: [0, 1, 0, 0, 0] }, { type: 'offer', give: [-1, 0, 0, 0, 0], want: [0, 1, 0, 0, 0] }, { type: 'plenty', a: 1 }, { type: 'monopoly', res: 7 }, { type: 'deal', with: 1 }, { type: 'reply', yes: true }, { type: 'discard', cards: null }, { type: 'steal', from: 1 }, { type: 'stop' }, { type: 'roll' }]) expect(why(s, 0, a), JSON.stringify(a)).toBeTruthy()
    expect(why(s, 1, { type: 'end' })).toMatch('没轮到')
  })
  it('到达回合上限时按分数结算', () => {
    const s = table((t) => { t.turns = 600; put(t, 1, inner, 2) })
    const events: GameEvent[] = []
    apply(s, 0, { type: 'end' }, () => 0, 0, events)
    expect([s.phase, engine.result(s)!.winners]).toEqual(['over', [1]])
  })
})
describe('AI', () => {
  it('每种人数 × 三档难度自对弈都能结束，资源始终守恒', () => {
    for (const n of [3, 4]) for (const difficulty of ['easy', 'normal', 'hard'] as const) playToEnd(engine, n, {
      seeds: 4, seedFrom: n * 10, difficulty, maxSteps: 6000, options: { target: difficulty === 'easy' ? 8 : 10 },
      check: (s) => {
        for (let r = 0; r < 5; r++) expect(s.bank[r]! + s.hands.reduce((sum, h) => sum + h![r]!, 0)).toBe(19)
        expect(s.hands.map((h) => h!.reduce((a, b) => a + b, 0))).toEqual(s.count)
        expect(s.devs.map((d) => d!.reduce((a, b) => a + b, 0))).toEqual(s.cards)
        expect(Math.min(...s.hands.flatMap((h) => h!))).toBeGreaterThanOrEqual(0)
      },
    })
  })
  it('难度分明：一名高手对两名对手，胜率远高于平均的三分之一', () => {
    const lead = (a: Difficulty, b: Difficulty, games: number) => {
      let wins = 0
      for (let seed = 1; seed <= games; seed++) {
        const rng = rngFrom(seed * 131), hero = seed % 3
        let s = engine.init(seats(3), seed, engine.defaultOptions, 0)
        while (!engine.result(s)) { const seat = engine.active(s)[0]!; s = engine.reduce(s, seat, chooseAction(engine.view!(s, seat), seat, seat === hero ? a : b, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
        if (engine.result(s)!.winners.includes(hero)) wins++
      }
      return wins / games
    }
    expect(lead('hard', 'easy', 20)).toBeGreaterThanOrEqual(0.85)
    expect(lead('normal', 'easy', 20)).toBeGreaterThanOrEqual(0.7)
    expect(lead('hard', 'normal', 60)).toBeGreaterThanOrEqual(0.5)
  })
})

/** 把界面摆出来，正等着别人走；改 s 就换成别的时候 */
function bench(state: CatanState, over: object = {}) {
  const s = shallowReactive({ mode: 'local', state, players: state.count.map((_, seat) => ({ seat, id: `p${seat}`, name: `P${seat}`, kind: seat ? 'ai' : 'human', connected: true, avatar: null })), mySeat: 0, active: [1], isMyTurn: false, busy: false, result: null as object | null, dispatch() {}, onEvents: () => () => {}, ...over })
  const app = createApp({ render: () => h(View, { session: s as never, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  return { s, count: async (selector: string) => { await nextTick(); return document.querySelectorAll(selector).length }, close: () => { app.unmount(); document.body.replaceChildren() } }
}
describe('等别人走的时候', () => {
  it('羊低头吃草，最多两只，强盗站着的那格不吃；轮到自己、结束、复盘、安静档都停在原位', async () => {
    const state = table(), sheep = state.lands.flatMap((land, i) => (land === 2 ? [i] : []))
    expect(sheep.length).toBeGreaterThan(2)
    const t = bench(state)
    expect(await t.count('.graze')).toBe(2)
    for (const [name, on, off] of [
      ['轮到自己', () => { t.s.isMyTurn = true }, () => { t.s.isMyTurn = false }],
      ['对局结束', () => { t.s.result = { winners: [0] } }, () => { t.s.result = null }],
      ['复盘', () => { t.s.mode = 'replay' }, () => { t.s.mode = 'local' }],
      ['安静档', () => setLively('quiet'), () => setLively('normal')],
    ] as const) {
      on(); expect(await t.count('.graze'), name).toBe(0)
      off(); expect(await t.count('.graze'), `${name}之后`).toBe(2)
    }
    t.close()
    const one = bench({ ...state, lands: state.lands.map((land, i) => (land === 2 && i !== sheep[0] && i !== sheep[1] ? 0 : land)), robber: sheep[0]! })
    expect(await one.count('.graze')).toBe(1)
    one.close()
  })
})

describe('友善强盗的界面', () => {
  it('只亮出能放的地块；哪儿都放不了时亮沙漠，提示说清楚', async () => {
    const mine = { isMyTurn: true, active: [0] }
    const robbing = (edit: (s: CatanState) => void) => table((s) => { s.phase = 'robber'; s.friendly = true; edit(s) })
    const some = robbing((s) => put(s, 1, inner)), t = bench(some, mine)
    expect(robberSpots(some).length).toBeLessThan(18)
    expect(await t.count('.spot-h')).toBe(robberSpots(some).length)
    expect(document.querySelector('.cat')!.textContent).toContain('不碰只有 2 分的人')
    t.close()
    const none = robbing((s) => { s.owner = s.owner.map(() => 1) }), u = bench(none, mine)
    expect(await u.count('.spot-h')).toBe(1)
    expect(document.querySelector('.cat')!.textContent).toContain('点沙漠让强盗留下')
    u.close()
    const off = bench({ ...some, friendly: false }, mine)
    expect(await off.count('.spot-h')).toBe(18)
    expect(document.querySelector('.cat')!.textContent).toContain('把强盗移到另一块地')
    off.close()
  })
})
