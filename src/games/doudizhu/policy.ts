/** 普通水平的走法：比较每种出法之后剩下的牌好不好打，再按敌友和局势调整。大师推演时也用它替三家走牌。 */
import type { Seat } from '../core/types'
import { type Combo, isBomb } from './combos'
import { after, canBeat, moves, sure, type World } from './sim'
import { comboOf, type Group, groupSize, type Memo, split } from './split'

export interface Table {
  capped?: boolean
  seat: Seat
  landlord: Seat
  count: number[]
  last: Combo | null
  /** 最后出牌的人是不是队友 */
  mate: boolean
  /** 队友出牌后，地主还没表态 */
  landlordNext: boolean
  n: number[]
  /** 没露面的牌，按点数 */
  pool: number[]
  foes: Seat[]
  memo: Memo
}
/** 按没露面的牌最坏打算，这手牌会不会被对手压住 */
const risky = (t: Table) => (combo: Combo) => t.foes.some((f) => canBeat(t.pool, t.n[f]!, combo))

/** 每种出法打多少分：出完之后剩下的牌越好打越高，再按局势调整 */
function rate(t: Table, g: Group): number {
  const rest = after(t.count, g, t.memo), combo = comboOf(g), left = t.n[t.seat]! - groupSize(g)
  if (!left) return 1000
  const least = Math.min(...t.foes.map((f) => t.n[f]!))
  let score = rest.score
  if (isBomb(g.kind)) score -= rest.groups.length <= 2 ? 0 : least <= 5 ? 3 : 9
  if (!t.last) {
    // 先手：能让对手接不住的牌多留一次出牌权
    if (!risky(t)(combo)) score += isBomb(g.kind) ? 0 : 5
    if (groupSize(g) > least) score += 2
    if (least === 1 && g.kind === 'single') score -= 24 - g.rank
    if (least === 2 && g.kind === 'pair') score -= 14 - g.rank * 0.5
    // 队友只剩一两张：送小牌
    if (t.seat !== t.landlord) {
      const mate = t.n[3 - t.seat - t.landlord]!
      if (mate === 1 && g.kind === 'single') score += 20 - g.rank * 1.5
      if (mate === 2 && g.kind === 'pair') score += 15.5 - g.rank
    }
    return score
  }
  // 跟牌：对手快走完时更要拦住，越大越稳
  if (!t.mate && least <= 5) score += (6 - least) * 3 + (g.kind === 'single' || g.kind === 'pair' ? g.rank * 0.4 : 0)
  return score
}
/** 一定要留给队友：地主已经放过、压不住，或者队友快走完了 */
export const SPARE = 500
/** 不出的分数 */
function rateHold(t: Table): number {
  const { score } = split(t.count, t.memo)
  if (!t.mate) return score
  const { rank, kind } = t.last!, mate = t.n[3 - t.seat - t.landlord]!
  // 队友出的牌：地主已经放过，或者地主压不住，就留给他
  if (!t.landlordNext || !risky(t)(t.last!) || mate <= 2) return SPARE
  return score + (rank >= 11 || (kind !== 'single' && kind !== 'pair') ? 40 : 6)
}

export interface Choice { g: Group | null; score: number }
/** 所有走法从好到坏；能必胜时只剩那一种。light 是推演时的省事版：先出只考虑拆好的那几手，必胜也只看最后三四手 */
export function rank(t: Table, light = false): Choice[] {
  const options = light && !t.last ? plain(t) : moves(t.count, t.last, t.memo)
  if (!options.length) return [{ g: null, score: 0 }]
  const win = (t.capped && options.find(g => groupSize(g) === t.n[t.seat])) || sure(t.count, t.last, risky(t), t.memo, light ? 3 : 6)
  if (win) return [{ g: win, score: 1000 }]
  const list: Choice[] = options.map((g) => ({ g, score: rate(t, g) }))
  if (t.last) list.push({ g: null, score: rateHold(t) })
  return list.sort((a, b) => b.score - a.score)
}
/** 拆好的每一手，再加上最小的单张和对子：队友快走完时要拆开来送 */
function plain(t: Table): Group[] {
  const { groups } = split(t.count, t.memo), out = groups.filter((g, i) => !groups.slice(0, i).some((x) => x.kind === g.kind && x.rank === g.rank && x.len === g.len))
  if (t.n.some((n, i) => i !== t.seat && n <= 2)) {
    const low = t.count.findIndex((n) => n > 0), twin = t.count.findIndex((n) => n > 1)
    if (!out.some((g) => g.kind === 'single' && g.rank === low)) out.push({ kind: 'single', rank: low, len: 1, wings: [] })
    if (twin > 0 && !out.some((g) => g.kind === 'pair' && g.rank === twin)) out.push({ kind: 'pair', rank: twin, len: 1, wings: [] })
  }
  return out
}
/** 推演里轮到的人：只看自己的手牌和没露面的牌总数，不偷看另外两家 */
function seatOf(w: World, memo: Memo): Table {
  const seat = w.turn, a = w.c[(seat + 1) % 3]!, b = w.c[(seat + 2) % 3]!
  return { seat, capped: w.bombs === w.cap, landlord: w.landlord, count: w.c[seat]!, last: w.last, mate: !!w.last && w.by !== w.landlord && seat !== w.landlord, landlordNext: (seat + 1) % 3 === w.landlord, n: w.n, pool: a.map((n, i) => n + b[i]!), foes: seat === w.landlord ? [(seat + 1) % 3, (seat + 2) % 3] : [w.landlord], memo }
}
export const steady = (w: World, memo: Memo) => rank(seatOf(w, memo), true)[0]!.g
