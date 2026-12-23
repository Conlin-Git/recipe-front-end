/** 牌型评估：7 选 5。牌先换成 0–51 的整数（花色 × 13 + 点数），一次评估不建临时数组，蒙特卡洛才跑得动。 */
import { pointOf, SUITS } from '../shared/cards'

export const HIGH = 0, PAIR = 1, TWO_PAIR = 2, TRIPS = 3, STRAIGHT = 4, FLUSH = 5, FULL = 6, QUADS = 7, STRAIGHT_FLUSH = 8
/** 从大到小，牌型说明用；sample 里前 key 张是决定牌型的牌 */
export const KINDS: Array<{ kind: number; name: string; text: string; sample: string[]; key: number }> = [
  { kind: 9, name: '皇家同花顺', text: '同一花色的 10 到 A', sample: ['SA', 'SK', 'SQ', 'SJ', 'ST'], key: 5 },
  { kind: STRAIGHT_FLUSH, name: '同花顺', text: '同一花色，点数相连', sample: ['H9', 'H8', 'H7', 'H6', 'H5'], key: 5 },
  { kind: QUADS, name: '四条', text: '四张同点数', sample: ['SQ', 'HQ', 'DQ', 'CQ', 'S7'], key: 4 },
  { kind: FULL, name: '葫芦', text: '三张同点数，再加一对', sample: ['ST', 'HT', 'DT', 'C4', 'H4'], key: 5 },
  { kind: FLUSH, name: '同花', text: '同一花色，点数不必相连', sample: ['DK', 'DJ', 'D8', 'D6', 'D3'], key: 5 },
  { kind: STRAIGHT, name: '顺子', text: '点数相连，A 可以当 1 用', sample: ['H5', 'S4', 'D3', 'C2', 'SA'], key: 5 },
  { kind: TRIPS, name: '三条', text: '三张同点数', sample: ['S8', 'H8', 'C8', 'DK', 'S5'], key: 3 },
  { kind: TWO_PAIR, name: '两对', text: '两个对子，第五张比大小', sample: ['HJ', 'CJ', 'S6', 'D6', 'HA'], key: 4 },
  { kind: PAIR, name: '一对', text: '两张同点数', sample: ['SA', 'DA', 'H9', 'C7', 'S4'], key: 2 },
  { kind: HIGH, name: '高牌', text: '都没凑成，比最大的单张', sample: ['HA', 'SJ', 'D9', 'C6', 'H3'], key: 1 },
]

export const codeOf = (card: string) => SUITS.indexOf(card[0] as 'S') * 13 + pointOf(card) - 2

/** 13 位点数掩码 → 最大顺子的顶张点数（2–14 制），没有为 0 */
const RUN = new Uint8Array(8192)
for (let mask = 0; mask < 8192; mask++) {
  for (let top = 14; top >= 6 && !RUN[mask]; top--) if (((mask >> (top - 6)) & 31) === 31) RUN[mask] = top
  // A2345：A 当 1 用，顶张是 5
  if (!RUN[mask] && (mask & 0b1000000001111) === 0b1000000001111) RUN[mask] = 5
}
const count = new Uint8Array(13), suits = new Uint16Array(4), size = new Uint8Array(4)

/** 掩码里最大的 n 张依次排成 4 位一组的数；不足 n 张的位置补 0 */
function top(mask: number, n: number): number {
  let out = 0
  for (let r = 12; r >= 0 && n > 0; r--) if (mask & (1 << r)) { out = out * 16 + r + 2; n-- }
  while (n-- > 0) out *= 16
  return out
}
/**
 * 前 n 张牌里最好的 5 张，返回可以直接比大小的分数：牌型 × 16^5 + 五个比较位。
 * 牌不足 5 张也能算（翻牌前看自己手里是不是一对）。
 */
export function evaluate(cards: ArrayLike<number>, n = cards.length): number {
  count.fill(0); suits.fill(0); size.fill(0)
  let mask = 0
  for (let i = 0; i < n; i++) {
    const c = cards[i]!, s = (c / 13) | 0, r = c - s * 13
    count[r]!++; suits[s]! |= 1 << r; size[s]!++; mask |= 1 << r
  }
  let flush = -1
  for (let s = 0; s < 4; s++) if (size[s]! >= 5) flush = s
  if (flush >= 0) { const run = RUN[suits[flush]!]!; if (run) return STRAIGHT_FLUSH * 1048576 + run * 65536 }
  let four = -1, three = -1, high = -1, low = -1
  for (let r = 12; r >= 0; r--) {
    const k = count[r]!
    if (k < 2) continue
    if (k === 4) { if (four < 0) four = r }
    // 两副三条时，小的那副当对子用
    else if (k === 3 && three < 0) three = r
    else if (high < 0) high = r
    else if (low < 0) low = r
  }
  if (four >= 0) return QUADS * 1048576 + (four + 2) * 65536 + top(mask & ~(1 << four), 1) * 4096
  if (three >= 0 && high >= 0) return FULL * 1048576 + (three + 2) * 65536 + (high + 2) * 4096
  if (flush >= 0) return FLUSH * 1048576 + top(suits[flush]!, 5)
  if (RUN[mask]) return STRAIGHT * 1048576 + RUN[mask]! * 65536
  if (three >= 0) return TRIPS * 1048576 + (three + 2) * 65536 + top(mask & ~(1 << three), 2) * 256
  if (low >= 0) return TWO_PAIR * 1048576 + (high + 2) * 65536 + (low + 2) * 4096 + top(mask & ~(1 << high) & ~(1 << low), 1) * 256
  if (high >= 0) return PAIR * 1048576 + (high + 2) * 65536 + top(mask & ~(1 << high), 3) * 16
  return top(mask, 5)
}
export const kindOf = (score: number) => Math.floor(score / 1048576)
const digit = (score: number, i: number) => Math.floor(score / 16 ** (4 - i)) % 16
const face = (point: number) => 'AKQJT98765432'[14 - point]!.replace('T', '10')

/** 牌型的中文说法，例如「两对 K 和 9」 */
export function nameOf(score: number): string {
  const a = face(Math.max(2, digit(score, 0))), b = face(Math.max(2, digit(score, 1)))
  switch (kindOf(score)) {
    case STRAIGHT_FLUSH: return digit(score, 0) === 14 ? '皇家同花顺' : `同花顺，最大 ${a}`
    case QUADS: return `四条 ${a}`
    case FULL: return `葫芦，三张 ${a} 带一对 ${b}`
    case FLUSH: return `同花，最大 ${a}`
    case STRAIGHT: return `顺子，最大 ${a}`
    case TRIPS: return `三条 ${a}`
    case TWO_PAIR: return `两对 ${a} 和 ${b}`
    case PAIR: return `一对 ${a}`
    default: return `高牌 ${a}`
  }
}
/** 只说牌型，位置窄的地方用 */
export const shortName = (score: number) => (kindOf(score) === STRAIGHT_FLUSH && digit(score, 0) === 14 ? '皇家同花顺' : KINDS.find((k) => k.kind === kindOf(score))!.name)
/** 在牌型说明里对应哪一行 */
export const rowOf = (score: number) => (kindOf(score) === STRAIGHT_FLUSH && digit(score, 0) === 14 ? 9 : kindOf(score))

/** 组成最佳牌型的那几张（最多 5 张），按重要程度排列，界面据此高亮。 */
export function bestOf(cards: string[]): { score: number; cards: string[]; name: string } | null {
  if (!cards.length) return null
  const score = evaluate(cards.map(codeOf)), kind = kindOf(score), out: string[] = []
  const take = (point: number, n = 1, suit?: string) => { for (const c of cards) if (n > 0 && !out.includes(c) && pointOf(c) === point && (!suit || c[0] === suit)) { out.push(c); n-- } }
  const flush = SUITS.find((s) => cards.filter((c) => c[0] === s).length >= 5)
  const a = digit(score, 0), b = digit(score, 1)
  if (kind === STRAIGHT || kind === STRAIGHT_FLUSH) for (let i = 0; i < 5; i++) take(a - i === 1 ? 14 : a - i, 1, kind === STRAIGHT ? undefined : flush)
  else if (kind === FLUSH) for (let i = 0; i < 5; i++) take(digit(score, i), 1, flush)
  else if (kind === QUADS) { take(a, 4); take(b) }
  else if (kind === FULL) { take(a, 3); take(b, 2) }
  else if (kind === TRIPS) { take(a, 3); take(b); take(digit(score, 2)) }
  else if (kind === TWO_PAIR) { take(a, 2); take(b, 2); take(digit(score, 2)) }
  else if (kind === PAIR) { take(a, 2); for (let i = 1; i < 4; i++) take(digit(score, i)) }
  else for (let i = 0; i < 5; i++) take(digit(score, i))
  return { score, cards: out, name: nameOf(score) }
}
