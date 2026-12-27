/**
 * 海岛 AI。只看自己座位的视图，别人的手牌只知道张数。
 * - easy：合法动作里近似随机；
 * - normal：按点数选址，能建就建，换一次银行补缺，不主动找人交易；
 * - hard：给每个目标（城市、村庄、发展卡、最长道路）估算价值与凑齐所需的回合数，围绕性价比最高的目标攒牌、换牌、报价和出发展卡。
 * 每回合的银行交易只在能立刻补齐目标时进行，报价次数由引擎限制，因此一回合的步数有上限。
 */
import { pick } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { ANY_PORT, COST, GRID, HAND_LIMIT, KNIGHT, LIMIT, MONOPOLY, PLENTY, ROADS, pips, type Build } from './data'
import { buildReason, buildSpots, built, covers, longestRoad, playReason, points, rate, roadReason, robberSpots, roomy, sum, townReason, type CatanAction, type CatanState } from './engine'

type Rng = () => number
const RES = [0, 1, 2, 3, 4]
const best = <T>(list: readonly T[], value: (x: T) => number): T | null => {
  let top: T | null = null, max = -Infinity
  for (const x of list) { const v = value(x); if (v > max) { max = v; top = x } }
  return top
}

export function chooseAction(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): CatanAction {
  const hand = s.hands[seat]!
  switch (s.phase) {
    case 'setup-town': return { type: 'town', at: openingTown(s, seat, level, rng) }
    case 'setup-road': return { type: 'road', at: openingRoad(s, seat, level, rng) }
    case 'discard': return { type: 'discard', cards: discard(s, seat, level, rng) }
    case 'robber': return { type: 'robber', at: robberSpot(s, seat, level, rng) }
    case 'steal': return { type: 'steal', from: level === 'easy' ? pick(rng, s.victims) : best(s.victims, (v) => (level === 'hard' ? points(s, v) * 3 : 0) + s.count[v]! + rng() * 0.1)! }
    case 'roads': { const e = freeRoad(s, seat, level, rng); return e === null ? { type: 'stop' } : { type: 'road', at: e } }
    case 'trade': return seat === s.turn ? settle(s, seat, level, rng) : { type: 'reply', yes: covers(hand, s.trade!.want) && accept(s, seat, level, rng) }
    case 'roll': return level !== 'easy' && !playReason(s, seat, KNIGHT) && blocked(s, seat) > (level === 'hard' ? 1 : 3) ? { type: 'knight' } : { type: 'roll' }
    default: return level === 'easy' ? easyMain(s, seat, rng) : level === 'normal' ? normalMain(s, seat, rng) : hardMain(s, seat, rng)
  }
}

// ================= 估值 =================

/** 某个顶点每种资源的产出点数（36 次掷骰里的次数） */
function yields(s: CatanState, v: number, robbed = false): number[] {
  const out = [0, 0, 0, 0, 0]
  for (const h of GRID.vertices[v]!.hexes) if (s.lands[h]! >= 0 && (!robbed || h !== s.robber)) out[s.lands[h]!]! += pips(s.numbers[h]!)
  return out
}
function income(s: CatanState, seat: Seat, robbed = true): number[] {
  const out = [0, 0, 0, 0, 0]
  s.owner.forEach((o, v) => { if (o === seat) yields(s, v, robbed).forEach((n, r) => { out[r]! += n * s.level[v]! }) })
  return out
}
/** 强盗压住了我多少点产出 */
const blocked = (s: CatanState, seat: Seat) => sum(income(s, seat, false)) - sum(income(s, seat))

const WEIGHT = [1, 1, 0.8, 1.1, 1.05]
/** 选址：产出概率 × 稀缺度，再加资源多样性与港口 */
function siteValue(s: CatanState, v: number, own: number[]): number {
  const supply = [0, 0, 0, 0, 0]
  s.lands.forEach((l, h) => { if (l >= 0) supply[l]! += pips(s.numbers[h]!) })
  const add = yields(s, v)
  let value = 0
  for (const r of RES) {
    if (!add[r]) continue
    value += add[r]! * WEIGHT[r]! * (11.6 / Math.max(6, supply[r]!)) ** 0.5
    // 还没有的资源最值钱，已经很多的递减
    value += own[r]! === 0 ? 2.2 : own[r]! < 4 ? 0.6 : -0.12 * own[r]!
  }
  for (const p of s.ports) {
    const e = GRID.edges[p.edge]!
    if (e.a === v || e.b === v) value += p.kind === ANY_PORT ? 1.3 : 0.35 + (own[p.kind]! + add[p.kind]!) * 0.22
  }
  return value
}
function openingTown(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): number {
  const spots = s.owner.flatMap((_, v) => (townReason(s, seat, v) ? [] : [v]))
  if (level === 'easy') return pick(rng, spots)
  if (level === 'normal') return best(spots, (v) => sum(yields(s, v)) + rng() * 2.5)!
  const own = income(s, seat, false)
  return best(spots, (v) => {
    // 周围还能扩张到多好的位置
    const next = Math.max(0, ...GRID.vertices[v]!.vertices.flatMap((n) => GRID.vertices[n]!.vertices).filter((x) => x !== v && roomy(s, x)).map((x) => sum(yields(s, x))))
    return siteValue(s, v, own) + next * 0.12 + rng() * 0.05
  })!
}
function openingRoad(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): number {
  const options = GRID.vertices[s.lastTown]!.edges.filter((e) => !roadReason(s, seat, e))
  if (level === 'easy') return pick(rng, options)
  const own = income(s, seat, false)
  return best(options, (e) => {
    const edge = GRID.edges[e]!, far = edge.a === s.lastTown ? edge.b : edge.a
    return Math.max(-1, ...GRID.vertices[far]!.vertices.filter((x) => x !== s.lastTown && roomy(s, x)).map((x) => siteValue(s, x, own))) + rng() * 0.1
  })!
}

/** 从现有路网出发，修几条路能到哪些可建村的顶点；edge 为要先修的那一条 */
function reachable(s: CatanState, seat: Seat, depth: number): Array<{ v: number; roads: number; edge: number }> {
  const dist = new Map<number, { roads: number; edge: number }>()
  let layer: number[] = []
  s.roads.forEach((o, e) => {
    if (o !== seat) return
    for (const v of [GRID.edges[e]!.a, GRID.edges[e]!.b]) if (!dist.has(v) && (!s.level[v] || s.owner[v] === seat)) { dist.set(v, { roads: 0, edge: -1 }); layer.push(v) }
  })
  for (let d = 1; d <= depth; d++) {
    const next: number[] = []
    for (const v of layer) for (const e of GRID.vertices[v]!.edges) {
      if (s.roads[e] !== -1) continue
      const edge = GRID.edges[e]!, to = edge.a === v ? edge.b : edge.a
      if (dist.has(to) || (s.level[to] && s.owner[to] !== seat)) continue
      const from = dist.get(v)!
      dist.set(to, { roads: d, edge: from.edge === -1 ? e : from.edge })
      next.push(to)
    }
    layer = next
  }
  return [...dist].filter(([v]) => roomy(s, v)).map(([v, d]) => ({ v, ...d }))
}
/** 再修一条路后最长道路能到多少，取最好的一条 */
function extend(s: CatanState, seat: Seat): { edge: number; len: number } | null {
  const roads = [...s.roads]
  let top: { edge: number; len: number } | null = null
  for (const e of buildSpots(s, seat, 'road')) {
    roads[e] = seat
    const len = longestRoad(roads, s.owner, seat)
    roads[e] = -1
    if (!top || len > top.len) top = { edge: e, len }
  }
  return top
}
/** 估计别人手里某种资源的张数：手牌数 × 该资源在他产出里的占比 */
function guess(s: CatanState, other: Seat, res: number): number {
  const inc = income(s, other, false), total = sum(inc)
  return s.count[other]! * (total ? (inc[res]! + 0.6) / (total + 3) : 0.2)
}

// ================= hard：目标规划 =================

interface Goal { build: Build; at: number; cost: number[]; value: number; eta: number; score: number }

/** 靠自己的产出和银行兑换，凑齐 cost 大约还要几轮 */
function eta(s: CatanState, hand: number[], cost: readonly number[], inc: number[], rates: number[]): number {
  const n = s.hands.length
  for (let t = 0; t <= 14; t++) {
    let need = 0, spare = 0
    for (const r of RES) {
      const have = hand[r]! + (inc[r]! * n * t) / 36
      if (have < cost[r]!) need += cost[r]! - have
      else spare += (have - cost[r]!) / rates[r]!
    }
    if (need <= 0 || spare >= need) return t
  }
  return 15
}
function goals(s: CatanState, seat: Seat, hand: number[]): Goal[] {
  const inc = income(s, seat), rates = RES.map((r) => rate(s, seat, r))
  const mine = points(s, seat), close = s.target - mine
  // 离胜利越近，直接得分越重要；早期产出更重要
  const vp = 6 + 14 / Math.max(1, close), grow = Math.min(1, close / 6)
  const out: Array<Omit<Goal, 'eta' | 'score'>> = []
  if (built(s, seat, 'city') < LIMIT.city) for (const v of buildSpots(s, seat, 'city')) out.push({ build: 'city', at: v, cost: [...COST.city], value: vp + sum(yields(s, v)) * 0.95 * grow })
  const roadsLeft = LIMIT.road - built(s, seat, 'road')
  if (built(s, seat, 'town') < LIMIT.town) for (const { v, roads, edge } of reachable(s, seat, Math.min(3, roadsLeft))) {
    const cost = COST.town.map((n, r) => n + COST.road[r]! * roads)
    const rivals = GRID.vertices[v]!.edges.some((e) => s.roads[e] !== -1 && s.roads[e] !== seat) ? 1.15 : 1
    out.push({ build: roads ? 'road' : 'town', at: roads ? edge : v, cost, value: (vp + siteValue(s, v, inc) * 0.95 * grow) * rivals * 0.93 ** roads })
  }
  if (s.deckLeft) {
    const lead = s.army === seat ? 0 : (s.army === null ? 3 : s.knights[s.army]! + 1) - s.knights[seat]!
    out.push({ build: 'card', at: -1, cost: [...COST.card], value: vp * 0.36 + (s.army === seat ? 1 : lead <= 1 ? 4.5 : lead === 2 ? 3 : 1.6) + blocked(s, seat) * 0.25 })
  }
  if (s.longest !== seat && roadsLeft) {
    const need = Math.max(5, (s.longest === null ? 4 : s.roadLen[s.longest]!) + 1) - s.roadLen[seat]!
    const step = need <= Math.min(3, roadsLeft) ? extend(s, seat) : null
    if (step && step.len > s.roadLen[seat]!) out.push({ build: 'road', at: step.edge, cost: COST.road.map((n) => n * need), value: vp * 1.7 * 0.92 ** need })
  }
  return out.map((g) => { const t = eta(s, hand, g.cost, inc, rates); return { ...g, eta: t, score: g.value / (1.6 + t) } }).sort((a, b) => b.score - a.score)
}
const goalScore = (s: CatanState, seat: Seat, hand: number[]) => { const g = goals(s, seat, hand); return (g[0]?.score ?? 0) + (g[1]?.score ?? 0) * 0.3 }
const lacking = (hand: number[], cost: readonly number[]) => RES.flatMap((r) => Array<number>(Math.max(0, cost[r]! - hand[r]!)).fill(r))

function construct(s: CatanState, seat: Seat, g: Pick<Goal, 'build' | 'at'>): CatanAction | null {
  if (buildReason(s, seat, g.build)) {
    if (g.build === 'road' && s.contracts?.[seat] && !buildReason(s, seat, 'road', true) && !roadReason(s, seat, g.at)) return { type: 'road', at: g.at, contract: true }
    return null
  }
  if (g.build === 'card') return { type: 'card' }
  if (g.build === 'road' ? roadReason(s, seat, g.at) : g.build === 'town' ? townReason(s, seat, g.at) : s.level[g.at] !== 1) return null
  return { type: g.build, at: g.at }
}
/** 只用多余的牌与银行换；能把缺的一次补齐才换，返回第一笔 */
function bankFor(s: CatanState, seat: Seat, hand: number[], cost: readonly number[]): CatanAction | null {
  const need = lacking(hand, cost)
  if (!need.length) return null
  const spare = RES.map((r) => Math.floor(Math.max(0, hand[r]! - cost[r]!) / rate(s, seat, r)))
  if (sum(spare) < need.length || need.some((r) => !s.bank[r])) return null
  const from = best(RES.filter((r) => spare[r]), (r) => hand[r]! - cost[r]! - rate(s, seat, r))!
  return { type: 'bank', give: from, want: need[0]! }
}
function hardMain(s: CatanState, seat: Seat, rng: Rng): CatanAction {
  const hand = s.hands[seat]!
  const list = goals(s, seat, hand), top = list[0]
  const others = s.hands.map((_, i) => i).filter((i) => i !== seat)
  // 发展卡：骑士尽早打（抢牌 + 最大骑士），其余等到能直接促成目标
  if (!playReason(s, seat, KNIGHT) && (blocked(s, seat) > 0 || s.army !== seat || others.some((o) => points(s, o) >= s.target - 3))) return { type: 'knight' }
  if (!playReason(s, seat, MONOPOLY)) {
    const res = best(RES, (r) => sum(others.map((o) => guess(s, o, r))) + (top && lacking(hand, top.cost).includes(r) ? 1.5 : 0))!
    if (sum(others.map((o) => guess(s, o, res))) >= 3.2) return { type: 'monopoly', res }
  }
  if (top && !playReason(s, seat, PLENTY)) {
    const g = list.slice(0, 3).find((x) => { const n = lacking(hand, x.cost).length; return n > 0 && n <= 2 })
    if (g) {
      const need = lacking(hand, g.cost), a = need[0]!, b = need[1] ?? best(RES, (r) => (r === a ? -1 : WEIGHT[r]!))!
      if (s.bank[a]! > (a === b ? 1 : 0) && s.bank[b]) return { type: 'plenty', a, b }
    }
  }
  if (top?.build === 'road' && !playReason(s, seat, ROADS)) return { type: 'roads' }
  if (!top) return { type: 'end' }

  const now = construct(s, seat, top)
  // 目标需要连修几条路时，只要路费够且不耽误村庄就先修
  if (now) return now
  const swap = bankFor(s, seat, hand, top.build === 'road' ? COST.road : top.cost)
  if (swap) return swap
  // 次要目标：不占用首要目标急需的牌时顺手完成
  for (const g of list.slice(1, 5)) {
    const cost = COST[g.build], act = construct(s, seat, g)
    if (!act) continue
    const after = hand.map((n, r) => n - cost[r]!)
    const delay = eta(s, after, top.cost, income(s, seat), RES.map((r) => rate(s, seat, r))) - top.eta
    if (delay * top.score < g.score * 1.2 || sum(hand) > HAND_LIMIT + 1) return act
  }
  const deal = propose(s, seat, hand, top, rng)
  if (deal) return deal
  // 手牌太多容易被 7 点弃掉：换成有用的，或买张卡
  if (sum(hand) > HAND_LIMIT) {
    const card = construct(s, seat, { build: 'card', at: -1 })
    if (card) return card
    const need = lacking(hand, top.cost), from = RES.find((r) => hand[r]! - top.cost[r]! >= rate(s, seat, r))
    if (from !== undefined && need[0] !== undefined && s.bank[need[0]]) return { type: 'bank', give: from, want: need[0] }
  }
  return { type: 'end' }
}
/** 用多余的牌换首要目标缺的牌。每回合只问一次，而且要对方很可能有、换到后明显更快达成目标才开口，避免拖慢节奏。 */
function propose(s: CatanState, seat: Seat, hand: number[], g: Goal, rng: Rng): CatanAction | null {
  if (s.offers || g.eta === 0) return null
  const others = s.hands.map((_, i) => i).filter((i) => i !== seat && points(s, i) < s.target - 1)
  const odds = (r: number) => Math.max(0, ...others.map((o) => guess(s, o, r)))
  const want = best([...new Set(lacking(hand, g.cost))].filter((r) => odds(r) >= 0.8), (r) => odds(r) + rng() * 0.3)
  if (want === null) return null
  const from = best(RES.filter((r) => r !== want && hand[r]! > g.cost[r]!), (r) => hand[r]! - g.cost[r]! + rng() * 0.3)
  if (from === null) return null
  const n = hand[from]! - g.cost[from]! >= 3 ? 2 : 1
  const give = RES.map((r) => (r === from ? n : 0)), ask = RES.map((r) => (r === want ? 1 : 0))
  if (goalScore(s, seat, hand.map((x, r) => x - give[r]! + ask[r]!)) < goalScore(s, seat, hand) * 1.12) return null
  return { type: 'offer', give, want: ask }
}
function accept(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): boolean {
  const t = s.trade!, hand = s.hands[seat]!
  if (level === 'easy') return rng() < 0.4
  const after = hand.map((n, r) => n + t.give[r]! - t.want[r]!)
  if (level === 'normal') return sum(t.give) >= sum(t.want) && RES.every((r) => !t.want[r] || hand[r]! - t.want[r]! >= 1) && RES.some((r) => t.give[r] && hand[r] === 0)
  // 不帮快赢的人；领先者要多付一点才肯换
  const rival = points(s, s.turn)
  if (rival >= s.target - 2) return false
  const before = goalScore(s, seat, hand)
  return goalScore(s, seat, after) > before * (1.04 + Math.max(0, rival - points(s, seat)) * 0.03)
}
/** 发起者从接受者里选一位：优先分数最低的，完全一样时随机 */
function settle(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): CatanAction {
  const yes = s.trade!.replies.flatMap((r, i) => (r === true && i !== seat ? [i] : []))
  if (!yes.length) return { type: 'cancel' }
  return { type: 'deal', with: level === 'easy' ? pick(rng, yes) : best(yes, (o) => -points(s, o) - s.count[o]! * 0.1 + rng() * 0.05)! }
}

// ================= 强盗、弃牌、修路 =================

function robberSpot(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): number {
  const spots = robberSpots(s)
  if (level === 'easy') return pick(rng, spots)
  const top = Math.max(...s.hands.map((_, i) => (i === seat ? 0 : points(s, i))))
  return best(spots, (h) => {
    let v = rng() * 0.5, loot = 0
    for (const x of GRID.hexVertices[h]!) {
      const o = s.owner[x]!
      if (o === -1) continue
      const hit = pips(s.numbers[h]!) * s.level[x]!
      if (o === seat) { v -= hit * 3; continue }
      const threat = level === 'hard' ? 1 + Math.max(0, points(s, o) - 2) * 0.22 + (points(s, o) === top ? 0.6 : 0) : 1
      v += hit * threat
      if (s.count[o]) loot = Math.max(loot, level === 'hard' ? 1.5 * threat : 1.5)
    }
    return v + loot
  })!
}
function discard(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): number[] {
  const hand = [...s.hands[seat]!], out = [0, 0, 0, 0, 0]
  const keep = level === 'hard' ? goals(s, seat, hand)[0]?.cost ?? out : out
  for (let i = 0; i < s.owe[seat]!; i++) {
    const own = RES.filter((r) => hand[r])
    const r = level === 'easy' ? pick(rng, own) : best(own, (x) => hand[x]! - keep[x]! * 2 - WEIGHT[x]! * 0.2)!
    hand[r]!--
    out[r]!++
  }
  return out
}
function freeRoad(s: CatanState, seat: Seat, level: Difficulty, rng: Rng): number | null {
  const spots = buildSpots(s, seat, 'road')
  if (!spots.length) return null
  if (level === 'easy') return pick(rng, spots)
  return roadTarget(s, seat, level) ?? pick(rng, spots)
}
/** 下一条路修哪里：通往最好的空地，或者延长最长道路 */
function roadTarget(s: CatanState, seat: Seat, level: Difficulty): number | null {
  if (level === 'hard') { const g = goals(s, seat, [9, 9, 9, 9, 9]).find((x) => x.build === 'road'); if (g) return g.at }
  const own = income(s, seat, false)
  const site = best(reachable(s, seat, 3).filter((x) => x.roads > 0), (x) => siteValue(s, x.v, own) - x.roads * 2)
  return site?.edge ?? extend(s, seat)?.edge ?? null
}

// ================= normal / easy =================

function normalMain(s: CatanState, seat: Seat, rng: Rng): CatanAction {
  const hand = s.hands[seat]!
  if (!playReason(s, seat, KNIGHT) && (blocked(s, seat) > 0 || rng() < 0.5)) return { type: 'knight' }
  if (!playReason(s, seat, ROADS)) return { type: 'roads' }
  if (!playReason(s, seat, PLENTY)) { const need = [...lacking(hand, COST.city), 4, 3]; if (s.bank[need[0]!]! > 1 && s.bank[need[1]!]! > 1) return { type: 'plenty', a: need[0]!, b: need[1]! } }
  if (!playReason(s, seat, MONOPOLY)) return { type: 'monopoly', res: best(RES, (r) => -hand[r]! + rng())! }
  const cities = buildSpots(s, seat, 'city'), towns = buildSpots(s, seat, 'town')
  const city = cities.length && built(s, seat, 'city') < LIMIT.city ? best(cities, (v) => sum(yields(s, v)))! : null
  const town = towns.length && built(s, seat, 'town') < LIMIT.town ? best(towns, (v) => sum(yields(s, v)))! : null
  const own = (city !== null && construct(s, seat, { build: 'city', at: city })) || (town !== null && construct(s, seat, { build: 'town', at: town }))
  if (own) return own
  if (town === null && covers(hand, COST.road) && built(s, seat, 'road') < LIMIT.road) { const e = roadTarget(s, seat, 'normal'); if (e !== null && !buildReason(s, seat, 'road')) return { type: 'road', at: e } }
  const swap = (city !== null && bankFor(s, seat, hand, COST.city)) || (town !== null && bankFor(s, seat, hand, COST.town))
  if (swap) return swap
  if (sum(hand) >= 6 || rng() < 0.35) { const card = construct(s, seat, { build: 'card', at: -1 }); if (card) return card }
  return { type: 'end' }
}
function easyMain(s: CatanState, seat: Seat, rng: Rng): CatanAction {
  const out: CatanAction[] = []
  for (const kind of ['road', 'town', 'city'] as const) if (!buildReason(s, seat, kind)) out.push({ type: kind, at: pick(rng, buildSpots(s, seat, kind)) })
  if (!buildReason(s, seat, 'card')) out.push({ type: 'card' })
  if (!playReason(s, seat, KNIGHT)) out.push({ type: 'knight' })
  if (!playReason(s, seat, ROADS)) out.push({ type: 'roads' })
  if (!playReason(s, seat, MONOPOLY)) out.push({ type: 'monopoly', res: pick(rng, RES) })
  const stocked = RES.filter((r) => s.bank[r])
  if (!playReason(s, seat, PLENTY) && stocked.length > 1) out.push({ type: 'plenty', a: stocked[0]!, b: stocked[1]! })
  const rich = RES.filter((r) => s.hands[seat]![r]! >= rate(s, seat, r))
  const lack = stocked.filter((r) => !s.hands[seat]![r])
  if (rich.length && lack.length) out.push({ type: 'bank', give: pick(rng, rich), want: pick(rng, lack) })
  return out.length && rng() < 0.75 ? pick(rng, out) : { type: 'end' }
}
