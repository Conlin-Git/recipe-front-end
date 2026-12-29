/**
 * 推理：只用公开记录和自己知道的事，估计每个对手手里那张是什么。
 * 记的是「每张没露面的实体牌」的相对可能性，最后再乘上还剩几张：别人打出的牌越多，剩下的越准。
 */
import type { Seat } from '../core/types'
import { BARON, COPIES, COUNTESS, GUARD, KING, PRIEST, PRINCE, PRINCESS } from './data'
import { type LoveState, mustCountess } from './rules'

/** 对 seat 来说还没露面的牌：全套减去所有弃牌、明弃的牌和自己的手牌。下标是点数。seat 为 null 时只看公开的牌 */
export function unseen(s: Pick<LoveState, 'players' | 'open'>, seat: Seat | null): number[] {
  const left = [...COPIES]
  for (const p of s.players) for (const d of p.pile) left[d.card]!--
  for (const c of s.open) left[c]!--
  if (seat !== null) for (const c of s.players[seat]!.hand) left[c]!--
  return left
}

/** 再去掉 seat 确切知道在别人手里的牌，给界面和提示看；AI 推演手牌仍用 unseen */
export function unlocated(s: Pick<LoveState, 'players' | 'open' | 'known'>, seat: Seat): number[] {
  const left = unseen(s, seat)
  s.known[seat]?.forEach((c, i) => { if (c !== null && i !== seat && !s.players[i]!.out && left[c]! > 0) left[c]!-- })
  return left
}

/** 手里是一小一大两张时打出小的那张的频率，键是「小大」：以「打小留大」的习惯为主，参考大师自对弈的统计修正 */
const LOWER: Record<number, number> = {
  12: 0.55, 13: 0.93, 14: 0.45, 15: 0.75, 16: 0.94, 17: 0.95, 23: 0.88, 24: 0.4, 25: 0.75, 26: 0.92, 27: 0.95,
  34: 0.15, 35: 0.78, 36: 0.92, 37: 0.95, 45: 0.82, 46: 0.93, 47: 0.95, 56: 0.78,
}
/** 手里是 {played, kept} 时，打出 played 的可能性 */
export function wouldPlay(played: number, kept: number): number {
  if (played === kept) return 1
  // 有国王或王子时必须打女伯爵：打了别的说明没拿着女伯爵，打了女伯爵则多半拿着国王或王子
  if (mustCountess([played, kept])) return played === COUNTESS ? 1 : 0
  if (played === PRINCESS) return 0.001
  if (kept === PRINCESS) return 1
  return played < kept ? LOWER[played * 10 + kept]! : 1 - LOWER[kept * 10 + played]!
}

export interface Belief {
  /** odds[座位][点数]：概率，已归一化；自己和出局的人全为 0 */
  odds: number[][]
  /** sees[a][b]：a 看过 b 现在这张牌（按公开记录推断，偏保守） */
  sees: boolean[][]
}

export function infer(s: LoveState, me: Seat): Belief {
  const n = s.players.length, pool = unseen(s, me)
  let like = s.players.map(() => Array<number>(9).fill(1))
  const sees = s.players.map(() => Array<boolean>(n).fill(false))
  const reset = (seat: Seat) => { like[seat] = Array<number>(9).fill(1); for (const row of sees) row[seat] = false }
  for (const m of s.log) {
    if (m.seat !== me) {
      const old = like[m.seat]!
      // 要么原来就拿着留下的这张、摸来打出的；要么反过来
      like[m.seat] = old.map((v, kept) => (kept ? (v + old[m.card]!) * wouldPlay(m.card, kept) : 0))
      const top = Math.max(...like[m.seat]!) || 1
      like[m.seat] = like[m.seat]!.map((v) => v / top)
    }
    for (const row of sees) row[m.seat] = false
    const t = m.target
    if (t === null) continue
    const a = like[m.seat]!, b = like[t]!
    if (m.card === GUARD && !m.hit) { b[m.guess!] = 0; if (m.second) b[m.second] = 0 }
    if (m.card === PRIEST) sees[m.seat]![t] = true
    if (m.card === BARON) {
      if (m.loser === null) {
        const both = a.map((v, c) => v * b[c]!)
        if (m.seat !== me) like[m.seat] = [...both]
        if (t !== me) like[t] = both
        sees[m.seat]![t] = sees[t]![m.seat] = true
      } else {
        const lost = s.players[m.loser]!.pile.at(-1)!.card, winner = m.loser === t ? m.seat : t
        for (let c = 1; c <= lost; c++) like[winner]![c] = 0
      }
    }
    if (m.card === PRINCE) reset(t)
    if (m.card === KING) {
      like = like.map((v, i) => (i === m.seat ? b : i === t ? a : v))
      for (const row of sees) [row[m.seat], row[t]] = [row[t]!, row[m.seat]!]
      sees[m.seat]![t] = sees[t]![m.seat] = true
      if (m.seat === me || t === me) like[m.seat === me ? t : m.seat] = Array<number>(9).fill(1)
    }
  }
  // 已经确切知道的牌不可能再在别人手里
  const free = [...pool]
  s.known[me]!.forEach((c, i) => { if (c !== null && i !== me && !s.players[i]!.out) free[c]!-- })
  const odds = s.players.map((p, i) => {
    if (i === me || p.out) return Array<number>(9).fill(0)
    const sure = s.known[me]![i] ?? null
    if (sure !== null) return Array.from({ length: 9 }, (_, c) => Number(c === sure))
    const weight = (v: number[]) => v.map((x, c) => (c ? x * Math.max(0, free[c]!) : 0))
    let row = weight(like[i]!)
    // 推理把所有可能都排除了（对手的走法出乎意料）：退回按张数平均
    if (row.every((x) => !x)) row = weight(Array<number>(9).fill(1))
    const sum = row.reduce((x, y) => x + y, 0) || 1
    return row.map((x) => x / sum)
  })
  return { odds, sees }
}
