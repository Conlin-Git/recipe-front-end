/** 推演用的牌局：只记点数分布，不分花色，跑得快。规则与 rules.ts 一致。 */
import type { Seat } from '../core/types'
import { bodies, bodyOf, type Combo, isBomb, type Kind, SMALL, TWO, wingCount, wingOf } from './combos'
import { comboOf, type Group, groupSize, keyOf, type Memo, type Plan, split, take } from './split'

export interface World {
  /** 三家手牌的点数分布与张数 */
  c: number[][]
  n: number[]
  landlord: Seat
  turn: Seat
  last: Combo | null
  /** last 是谁出的 */
  by: Seat
  passes: number
  /** 从现在起能计入翻倍的炸弹数及其上限 */
  bombs: number
  cap?: number
  /** 各家出过几手，判断春天 */
  hands: number[]
}

/** count 里有没有能压过 last 的牌；n 是这一家最多有几张。count 可以是全部没露面的牌，这时就是最坏打算 */
export function canBeat(count: number[], n: number, last: Combo): boolean {
  if (last.kind === 'rocket') return false
  if (n >= 2 && count[SMALL] && count[SMALL + 1]) return true
  if (n >= 4) for (let r = last.kind === 'bomb' ? last.rank + 1 : 3; r <= TWO; r++) if (count[r] === 4) return true
  if (last.kind === 'bomb') return false
  const { kind, rank, len } = last, each = bodyOf(kind), wing = wingOf(kind), extra = wing * wingCount(last)
  if (n < each * len + extra) return false
  const top = len > 1 ? 14 : each === 1 ? 17 : TWO
  for (let end = rank + 1; end <= top; end++) {
    let ok = true
    for (let r = end - len + 1; r <= end && ok; r++) ok = count[r]! >= each
    if (!ok) continue
    if (!wing) return true
    let spare = 0
    for (let r = 3; r <= 17; r++) if (r > end || r <= end - len) spare += Math.floor(count[r]! / wing)
    if (spare * wing >= extra) return true
  }
  return false
}
export function after(count: number[], g: Group, memo: Memo): Plan {
  take(count, g)
  const plan = split(count, memo)
  take(count, g, -1)
  return plan
}

/** 挑带的牌：先拿拆牌后落单的小牌，不够再拆别的；炸弹和 2 以上尽量不动 */
function wingsFor(count: number[], kind: Kind, rank: number, len: number, memo: Memo): number[] | null {
  const each = wingOf(kind), need = wingCount({ kind, rank, len }), rest = [...count]
  if (!each) return []
  for (let r = rank - len + 1; r <= rank; r++) rest[r] = 0
  const natural = new Set(split(rest, memo).groups.filter((g) => g.kind === (each === 1 ? 'single' : 'pair')).map((g) => g.rank))
  const list: Array<{ r: number; cost: number }> = []
  for (let r = 3; r <= 17; r++) for (let k = 1; k * each <= rest[r]!; k++) list.push({ r, cost: r + (natural.has(r) ? 0 : 14) + (r >= TWO ? 16 : 0) + (rest[r] === 4 ? 40 : 0) + k })
  if (list.length < need) return null
  return list.sort((a, b) => a.cost - b.cost).slice(0, need).map((x) => x.r).sort((a, b) => a - b)
}
const SHAPES: Array<[Kind, number, number]> = [['single', 1, 1], ['pair', 1, 1], ['triple', 1, 1], ['triple1', 1, 1], ['triple2', 1, 1], ['straight', 5, 12], ['pairs', 3, 10], ['plane', 2, 6], ['plane1', 2, 5], ['plane2', 2, 4], ['four2', 1, 1], ['four22', 1, 1]]
/** 可走的出法，带牌只取最划算的一种；last 为 null 是任意出 */
export function moves(count: number[], last: Combo | null, memo: Memo): Group[] {
  const out: Group[] = []
  const add = (kind: Kind, len: number, floor: number) => { for (const rank of bodies(count, kind, len, floor)) { const wings = wingsFor(count, kind, rank, len, memo); if (wings) out.push({ kind, rank, len, wings }) } }
  if (!last) for (const [kind, from, to] of SHAPES) for (let len = from; len <= to; len++) add(kind, len, 0)
  else if (!isBomb(last.kind)) add(last.kind, last.len, last.rank)
  if (last?.kind !== 'rocket') { add('bomb', 1, last?.kind === 'bomb' ? last.rank : 0); add('rocket', 1, 0) }
  return out
}

/** 必胜的走法：除了最后一手，每一手对手都压不住。只在手数不多时找；能多丢炸弹就多丢，倍数更高 */
export function sure(count: number[], last: Combo | null, risky: (combo: Combo) => boolean, memo: Memo, depth = 6): Group | null {
  const plan = split(count, memo)
  if (!plan.groups.length || depth <= 0 || plan.groups.length > depth + 1) return null
  const total = count.reduce((a, b) => a + b, 0), list = moves(count, last, memo).sort((a, b) => Number(isBomb(b.kind)) - Number(isBomb(a.kind)))
  let finish: Group | null = null
  for (const g of list) {
    if (groupSize(g) === total) { finish = g; continue }
    if (risky(comboOf(g))) continue
    take(count, g)
    const next = sure(count, null, risky, memo, depth - 1)
    take(count, g, -1)
    if (next) return g
  }
  return finish
}

/** 走一步：g 为 null 是不出 */
export function advance(w: World, g: Group | null) {
  const seat = w.turn
  if (g) {
    take(w.c[seat]!, g)
    w.n[seat]! -= groupSize(g)
    w.last = comboOf(g)
    w.by = seat
    w.passes = 0
    w.hands[seat]!++
    if (isBomb(g.kind) && (w.cap === undefined || w.bombs < w.cap)) w.bombs++
  } else if (++w.passes === 2) { w.last = null; w.passes = 0 }
  w.turn = (seat + 1) % 3
}
/** 打完时好坏多少：地主赢为正。翻倍只按次数加一点，不按实际倍数，免得少数几个样本的炸弹盖过输赢 */
const worthOf = (won: boolean, doubles: number) => (won ? 1 : -1) * (1 + doubles * 0.3)
function settle(w: World, out: Seat): number {
  const won = out === w.landlord
  const spring = won ? w.hands.every((n, i) => i === w.landlord || !n) : w.hands[w.landlord] === 1
  return worthOf(won, w.bombs + (spring ? 1 : 0))
}

/** 三家都按 policy 走到底 */
export function rollout(w: World, memo: Memo, policy: (w: World, memo: Memo) => Group | null): number {
  for (let i = 0; i < 200; i++) {
    const seat = (w.turn + 2) % 3
    if (!w.n[seat]) return settle(w, seat)
    advance(w, policy(w, memo))
  }
  return 0
}

/** 明牌算到底：两边都走最好的，返回以地主为准的得分；超过节点上限返回 null */
export function solve(w: World, limit: number, memo: Memo): number | null {
  const seen = new Map<string, boolean>(), hands = w.c.map((c) => [...c]), sizes = [...w.n]
  let nodes = 0
  /** 轮到的人这边能不能赢 */
  const win = (c: number[][], n: number[], turn: Seat, last: Combo | null, by: Seat, passes: number): boolean => {
    if (++nodes > limit) throw new Error('limit')
    const key = `${keyOf(c[0]!)},${keyOf(c[1]!)},${keyOf(c[2]!)},${turn}${passes}${last ? `${last.kind}${last.rank}.${last.len}${by}` : ''}`
    const known = seen.get(key)
    if (known !== undefined) return known
    const next = ((turn + 1) % 3) as Seat, same = (turn === w.landlord) === (next === w.landlord)
    let good = false
    const list = moves(c[turn]!, last, memo).sort((a, b) => groupSize(b) - groupSize(a))
    for (const g of list) if (groupSize(g) === n[turn]) { good = true; break }
    if (!good && last) {
      const free = passes === 1
      good = win(c, n, next, free ? null : last, by, free ? 0 : 1) === same
    }
    for (let i = 0; i < list.length && !good; i++) {
      const g = list[i]!
      take(c[turn]!, g)
      n[turn]! -= groupSize(g)
      good = win(c, n, next, comboOf(g), turn, 0) === same
      take(c[turn]!, g, -1)
      n[turn]! += groupSize(g)
    }
    seen.set(key, good)
    return good
  }
  const before = (w.turn + 2) % 3
  if (!w.n[before]) return settle(w, before)
  try {
    const good = win(hands, sizes, w.turn, w.last, w.by, w.passes)
    return worthOf((w.turn === w.landlord) === good, w.bombs)
  } catch { return null }
}
