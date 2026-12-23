/**
 * 推断对手可能拿着什么：给 1326 种底牌各算一个权重。
 * 只用公开信息：他每次行动是什么、下了多少、当时的公共牌，以及他整场的松紧。
 */
import type { Seat } from '../core/types'
import { codeOf, evaluate } from './poker'
import { type HoldemState, type Move } from './rules'

export const COMBOS = 1326
export const FIRST = new Uint8Array(COMBOS), SECOND = new Uint8Array(COMBOS)
/** 翻牌前的强弱名次：0 最强，1 最弱。名次由离线模拟得出，单挑与五人底池的胜率各占一半 */
export const RANK = new Float32Array(COMBOS)
const ORDER = 'AA KK QQ JJ TT 99 AKs AQs AKo 88 AJs KQs ATs AQo KJs AJo KTs 77 KQo A9s QJs ATo QTs KJo A8s JTs K9s A7s 66 KTo A5s QJo A6s A9o A4s Q9s K8s QTo A3s A8o K7s J9s 55 A2s JTo K9o Q8s T9s A7o K6s K5s A5o J8s A6o Q9o Q7s K4s A4o T8s 44 K3s K8o A3o J9o Q6s K7o 98s K2s T9o J7s A2o Q8o Q5s T7s K6o Q4s 33 97s J8o K5o Q3s J6s 87s T8o J5s Q7o K4o Q2s T6s 98o Q6o J4s 96s K3o 86s 22 J7o 76s J3s T5s K2o Q5o T7o J2s 95s 97o Q4o T4s 85s T3s 87o 75s J6o 65s Q3o J5o T2s Q2o T6o 54s 94s 96o J4o 84s 64s 93s 86o 74s J3o 76o 92s T5o 53s J2o 63s 95o 83s 73s T4o 43s 65o 85o 82s 75o T3o 52s T2o 62s 54o 72s 94o 42s 84o 93o 64o 74o 32s 92o 53o 73o 63o 83o 43o 82o 52o 62o 72o 42o 32o'
{
  const FACES = '23456789TJQKA', place = new Map<string, number>()
  let seen = 0
  for (const name of ORDER.split(' ')) {
    const size = name.length === 2 ? 6 : name[2] === 's' ? 4 : 12
    place.set(name, (seen + size / 2) / COMBOS)
    seen += size
  }
  let k = 0
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++, k++) {
    const x = a % 13, y = b % 13, suited = Math.floor(a / 13) === Math.floor(b / 13)
    FIRST[k] = a; SECOND[k] = b
    RANK[k] = place.get(FACES[Math.max(x, y)]! + FACES[Math.min(x, y)]! + (x === y ? '' : suited ? 's' : 'o'))!
  }
}
export const comboOf = (a: number, b: number) => { const [x, y] = a < b ? [a, b] : [b, a]; return x * 50 - (x * (x - 1)) / 2 + y - 1 }
export const rankOf = (cards: string[]) => RANK[comboOf(codeOf(cards[0]!), codeOf(cards[1]!))]!

const hand = new Uint8Array(7)
/** 听牌补偿：还差一张成同花或顺子的牌，现在牌面小但不该当空气 */
function drawing(board: number[], a: number, b: number): number {
  const suit = [0, 0, 0, 0]
  let mask = 0
  for (const c of board) { suit[Math.floor(c / 13)]!++; mask |= 1 << c % 13 }
  const sa = Math.floor(a / 13), sb = Math.floor(b / 13)
  suit[sa]!++; suit[sb]!++
  let bonus = suit[sa] === 4 || suit[sb] === 4 ? 0.46 : 0
  const own = mask | (1 << a % 13) | (1 << b % 13)
  if (runs(own)) return bonus
  let outs = 0
  for (let r = 0; r < 13; r++) if (!(own & (1 << r)) && runs(own | (1 << r)) && !runs(mask | (1 << r))) outs++
  if (outs > 1) bonus = Math.max(bonus, 0.4) + (bonus ? 0.08 : 0)
  else if (outs) bonus += 0.13
  return bonus
}
function runs(mask: number): boolean {
  const m = (mask << 1) | (mask >> 12 & 1)
  return (m & (m >> 1) & (m >> 2) & (m >> 3) & (m >> 4)) !== 0
}

/** 每种底牌在这一轮公共牌上的强弱：1 是最强，0 是最弱，听牌有加成；和公共牌冲突的为 -1 */
export function strengths(board: number[]): Float32Array {
  const out = new Float32Array(COMBOS)
  if (!board.length) { for (let k = 0; k < COMBOS; k++) out[k] = 1 - RANK[k]!; return out }
  const used = new Uint8Array(52), n = board.length, score = new Float64Array(COMBOS), list: number[] = []
  board.forEach((c, i) => { used[c] = 1; hand[i] = c })
  for (let k = 0; k < COMBOS; k++) {
    if (used[FIRST[k]!] || used[SECOND[k]!]) { out[k] = -1; continue }
    hand[n] = FIRST[k]!; hand[n + 1] = SECOND[k]!
    score[k] = evaluate(hand, n + 2)
    list.push(k)
  }
  list.sort((x, y) => score[x]! - score[y]!)
  const worth = n === 3 ? 1 : n === 4 ? 0.55 : 0
  for (let i = 0; i < list.length;) {
    let j = i
    while (j < list.length && score[list[j]!] === score[list[i]!]) j++
    const s = (i + j) / 2 / list.length
    for (; i < j; i++) { const k = list[i]!; out[k] = worth && s < 0.93 ? s + (1 - s) * worth * drawing(board, FIRST[k]!, SECOND[k]!) : s }
  }
  return out
}

const step = (x: number, at: number, soft: number) => 1 / (1 + Math.exp((at - x) / soft))
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
/** 不同人数时，一般人愿意入池的比例 */
export const usual = (players: number) => (players <= 2 ? 0.72 : players === 3 ? 0.5 : players <= 5 ? 0.38 : 0.3)

export interface Read {
  /** 比一般人松多少倍、凶多少倍；样本少时靠近 1 */
  loose: number
  bold: number
  /** 面对下注时继续的倾向，1 为一般 */
  sticky: number
}
export function readOf(s: HoldemState, seat: Seat): Read {
  const h = s.habits[seat]!, base = usual(s.players.filter((p) => p.dealt).length)
  return {
    loose: clamp((h.enter + base * 8) / (h.hands + 8) / base, 0.6, 1.8),
    bold: clamp((h.aggressive + 4) / (h.passive + 4), 0.45, 1.8),
    sticky: clamp((1 - (h.folded + 2.1) / (h.faced + 6)) / 0.65, 0.6, 1.4),
  }
}
export const NEUTRAL: Read = { loose: 1, bold: 1, sticky: 1 }

/** 短码推全下时大概用多少手牌 */
const shoveRange = (blinds: number) => clamp(1.4 / (blinds + 0.5) ** 0.6, 0.05, 0.9)

/** 某个对手的底牌权重。boards[k] 是第 k 轮的强弱表；blur 越大越接近「什么都有可能」 */
export function rangeOf(s: HoldemState, seat: Seat, tables: Float32Array[], read: Read, blur: number): Float32Array {
  const w = new Float32Array(COMBOS).fill(1), players = s.players.filter((p) => p.dealt).length, base = usual(players)
  let raises = 0
  const mine: Array<{ m: Move; raises: number }> = []
  for (const m of s.log) {
    if (m.street === 0 && (m.kind === 'raise' || m.kind === 'bet')) raises++
    if (m.seat === seat) mine.push({ m, raises })
  }
  for (const { m, raises: level } of mine) {
    const table = tables[m.street]
    if (!table) continue
    if (m.street === 0) {
      if (m.kind === 'raise') {
        const wide = level === 1 ? base * 0.72 : level === 2 ? 0.13 : 0.05
        const size = m.to / s.big, top = clamp((m.allin ? Math.max(shoveRange(s.players[seat]!.from / s.big) * (level > 1 ? 0.6 : 1), 0.04) : wide * (size > 5 && level === 1 ? 0.7 : 1)) * Math.sqrt(read.loose * read.bold), 0.025, 0.95)
        for (let k = 0; k < COMBOS; k++) w[k]! *= 0.03 + 0.97 * step(top, RANK[k]!, 0.03 + top * 0.12)
      } else if (m.kind === 'call') {
        const top = clamp((level === 0 ? base * 1.35 : level === 1 ? base * 0.95 : 0.14) * read.loose, 0.05, 0.98)
        // 最好的牌多半会加注，平跟时出现得少
        for (let k = 0; k < COMBOS; k++) w[k]! *= (0.04 + 0.96 * step(top, RANK[k]!, 0.05 + top * 0.12)) * (RANK[k]! < 0.05 ? 0.4 : 1)
      } else if (m.kind === 'check') for (let k = 0; k < COMBOS; k++) if (RANK[k]! < 0.12) w[k]! *= 0.4
      continue
    }
    const size = m.paid / Math.max(1, m.pot)
    if (m.kind === 'bet' || m.kind === 'raise') {
      const at = m.kind === 'raise' ? 0.82 : size < 0.4 ? 0.52 : size < 0.85 ? 0.63 : 0.73, bluff = clamp((m.kind === 'raise' ? 0.1 : 0.2) * read.bold, 0.03, 0.4)
      for (let k = 0; k < COMBOS; k++) w[k]! *= bluff + (1 - bluff) * step(table[k]!, at, 0.06)
    } else if (m.kind === 'call') {
      const at = clamp((size < 0.2 ? 0.4 : size < 0.36 ? 0.52 : 0.62) / Math.sqrt(read.sticky), 0.2, 0.8)
      for (let k = 0; k < COMBOS; k++) w[k]! *= (0.05 + 0.95 * step(table[k]!, at, 0.07)) * (table[k]! > 0.95 ? 0.6 : 1)
    } else if (m.kind === 'check') for (let k = 0; k < COMBOS; k++) w[k]! *= 1 - 0.5 * step(table[k]!, 0.76, 0.06)
  }
  if (blur) for (let k = 0; k < COMBOS; k++) w[k] = blur + (1 - blur) * w[k]!
  return w
}
