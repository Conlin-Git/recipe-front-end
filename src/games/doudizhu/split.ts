/**
 * 拆牌：把一手牌分成若干手，手数少、小牌少的拆法好。提示、叫分和 AI 都用它。
 * 从最小的点数往上走，每个点数要么整组留下（单、对、三张、炸弹），要么先拆出一条顺子、连对或飞机；最后把小单张、小对子挂到三张上。
 */
import { BIG, type Combo, isBomb, type Kind, pickCards, SMALL, tally, TWO } from './combos'

/** 一手牌：主体加上带的点数；wings 每项是一份（单带一项一张，对带一项两张） */
export interface Group { kind: Kind; rank: number; len: number; wings: number[] }
export interface Plan { score: number; groups: Group[] }

const EACH: Record<Kind, number> = { single: 1, pair: 2, triple: 3, triple1: 3, triple2: 3, straight: 1, pairs: 2, plane: 3, plane1: 3, plane2: 3, four2: 4, four22: 4, bomb: 4, rocket: 1 }
const WING: Record<Kind, number> = { single: 0, pair: 0, triple: 0, triple1: 1, triple2: 2, straight: 0, pairs: 0, plane: 0, plane1: 1, plane2: 2, four2: 1, four22: 2, bomb: 0, rocket: 0 }
export const groupSize = (g: Group) => (g.kind === 'rocket' ? 2 : EACH[g.kind] * g.len + WING[g.kind] * g.wings.length)
export const comboOf = ({ kind, rank, len }: Group): Combo => ({ kind, rank, len })
/** 从 count 里拿走（sign 为 1）或放回（-1）一手牌 */
export function take(count: number[], g: Group, sign = 1) {
  if (g.kind === 'rocket') { count[SMALL]! -= sign; count[BIG]! -= sign; return }
  const each = EACH[g.kind] * sign
  for (let r = g.rank - g.len + 1; r <= g.rank; r++) count[r]! -= each
  for (const r of g.wings) count[r]! -= WING[g.kind] * sign
}
export function useOf(g: Group): number[] {
  const use = Array<number>(18).fill(0)
  take(use, g, -1)
  return use
}
/** 点数分布的编号，当缓存的键 */
export function keyOf(count: number[]): number {
  let key = 0
  for (let r = 3; r <= BIG; r++) key = key * 5 + count[r]!
  return key
}

/** 每多一手要多抢一次出牌权，折成这么多分 */
const ROUND = 9.5
/** 一手牌的价值：大牌能抢出牌权是正的，小牌要靠别人让是负的 */
function worth(kind: Kind, rank: number, len: number): number {
  switch (kind) {
    case 'single': return rank === BIG ? 8 : rank === SMALL ? 6 : rank - 10
    case 'pair': return rank - 10
    case 'triple': return (rank - 9) * 0.8
    case 'straight': return rank - 9 + (len - 5) * 0.35
    case 'pairs': return rank - 8 + (len - 3) * 1.2
    case 'plane': return (rank - 6) * 0.6 + len
    case 'bomb': return rank * 0.4 + 7
    case 'rocket': return 16
    default: return 0
  }
}

const NODES = 1500
const lone: number[] = [], twins: number[] = [], bodies: Group[] = []
/** 当前拆法，走完一条路径后和最好的比较 */
const path: Group[] = []
let best: Plan = { score: -Infinity, groups: [] }
let nodes = 0

/** 把小单张、小对子挂到三张上：每挂一份就少一手 */
function settle(base: number) {
  let score = base
  const groups = [...path]
  lone.length = twins.length = bodies.length = 0
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]!
    if (g.kind === 'single' && g.rank < TWO) lone.push(g.rank)
    else if (g.kind === 'pair' && g.rank < TWO) twins.push(g.rank)
    else if (g.kind === 'triple' || g.kind === 'plane') bodies.push(g)
  }
  if (bodies.length && lone.length + twins.length) {
    bodies.sort((a, b) => b.len - a.len)
    const used: Array<[Kind, number]> = []
    for (const g of bodies) {
      const need = g.len
      /** 挂走的收益：少一手，并且甩掉一张小牌 */
      const gain = (kind: Kind, r: number) => ROUND - worth(kind, r, 1)
      // 带的牌不能和主体同点数
      const apart = (r: number) => r > g.rank || r <= g.rank - need
      const singles = lone.filter(apart).slice(0, need), pairs = twins.filter(apart).slice(0, need)
      // 单张不够时拿一对当两张单
      const filler = singles.length < need && need - singles.length === 2 ? pairs[0] ?? 0 : 0
      const byOne = singles.length === need || filler ? singles.reduce((sum, r) => sum + gain('single', r), 0) + (filler ? gain('pair', filler) : 0) : -1
      const byTwo = pairs.length === need ? pairs.reduce((sum, r) => sum + gain('pair', r), 0) : -1
      if (byOne < 0 && byTwo < 0) continue
      const single = byOne >= byTwo, wings = single ? [...singles, ...(filler ? [filler, filler] : [])] : pairs
      score += single ? byOne : byTwo
      groups[groups.indexOf(g)] = { kind: `${need > 1 ? 'plane' : 'triple'}${single ? 1 : 2}` as Kind, rank: g.rank, len: g.len, wings }
      const drop = (kind: 'single' | 'pair', r: number) => { const list = kind === 'single' ? lone : twins; list.splice(list.indexOf(r), 1); used.push([kind, r]) }
      if (single) { for (const r of singles) drop('single', r); if (filler) drop('pair', filler) } else for (const r of pairs) drop('pair', r)
    }
    for (const [kind, r] of used) groups.splice(groups.findIndex((g) => g.kind === kind && g.rank === r), 1)
  }
  if (score > best.score) best = { score, groups }
}
function walk(count: number[], from: number, base: number) {
  let r = from
  while (r <= BIG && !count[r]) r++
  if (r > BIG) { settle(base); return }
  if (r >= SMALL) {
    const both = r === SMALL && count[BIG], kind: Kind = both ? 'rocket' : 'single', rank = both ? BIG : r
    path.push({ kind, rank, len: 1, wings: [] })
    if (both) settle(base + worth('rocket', BIG, 1) - ROUND)
    else walk(count, r + 1, base + worth('single', r, 1) - ROUND)
    path.pop()
    return
  }
  nodes++
  const c = count[r]!
  // 拆出从 r 开始的顺子、连对、飞机；先试长的
  if (r <= 13 && nodes < NODES) {
    for (let each = 1; each <= Math.min(3, c); each++) {
      let end = r
      while (end < 14 && count[end + 1]! >= each) end++
      const least = each === 1 ? 5 : each === 2 ? 3 : 2, kind: Kind = each === 1 ? 'straight' : each === 2 ? 'pairs' : 'plane'
      for (let len = end - r + 1; len >= least; len--) {
        for (let k = r; k < r + len; k++) count[k]! -= each
        path.push({ kind, rank: r + len - 1, len, wings: [] })
        walk(count, r, base + worth(kind, r + len - 1, len) - ROUND)
        path.pop()
        for (let k = r; k < r + len; k++) count[k]! += each
      }
    }
  }
  const kind = (['single', 'pair', 'triple', 'bomb'] as const)[c - 1]!
  path.push({ kind, rank: r, len: 1, wings: [] })
  walk(count, r + 1, base + worth(kind, r, 1) - ROUND)
  path.pop()
}

export type Memo = Map<number, Plan>
/** 最好的拆法。count 用完会还原；memo 在同一次思考里复用 */
export function split(count: number[], memo?: Memo): Plan {
  const key = memo ? keyOf(count) : 0, known = memo?.get(key)
  if (known) return known
  best = { score: -Infinity, groups: [] }
  nodes = 0
  path.length = 0
  walk(count, 3, 0)
  const plan = best.score === -Infinity ? { score: 0, groups: [] } : best
  if (memo && memo.size < 60_000) memo.set(key, plan)
  return plan
}
/** 自己先出时「提示」给的方案：按拆好的牌从小到大，炸弹最后；合起来正好是整手牌 */
export function leads(cards: readonly string[]): string[][] {
  let rest = [...cards]
  return [...split(tally(cards)).groups].sort((a, b) => Number(isBomb(a.kind)) - Number(isBomb(b.kind)) || a.rank - b.rank || groupSize(b) - groupSize(a)).map((g) => {
    const list = pickCards(rest, useOf(g))
    rest = rest.filter((card) => !list.includes(card))
    return list
  })
}
