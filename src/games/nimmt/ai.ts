/**
 * 牛头王 AI，只看自己座位的视图。
 * easy：多数时候随手出一张；
 * normal：按没见过的牌和其他人数，估算每张牌正好成为第 6 张的概率 × 那一行的牛头，再加上剩余手牌的风险，出期望罚分最低的；
 * hard：反复假设别人的手牌，每张候选都把这一局推演到底，选自己吃得少、别人吃得多的。
 */
import { pick, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { cheapest, FULL, headsOf, type NimmtAction, type NimmtState, playersOf, poolSize, sumHeads } from './rules'

/** 推演用的行：末尾、张数、牛头 */
interface Line { end: number; size: number; heads: number }
const linesOf = (rows: number[][]): Line[] => rows.map((row) => ({ end: row[row.length - 1]!, size: row.length, heads: sumHeads(row) }))
function target(lines: Line[], card: number) {
  let best = -1
  for (let i = 0; i < lines.length; i++) if (lines[i]!.end < card && (best < 0 || lines[i]!.end > lines[best]!.end)) best = i
  return best
}
function lightest(lines: Line[]) {
  let best = 0
  for (let i = 1; i < lines.length; i++) if (lines[i]!.heads < lines[best]!.heads || (lines[i]!.heads === lines[best]!.heads && lines[i]!.size > lines[best]!.size)) best = i
  return best
}

/** 没见过的牌：哪些、以及不大于 x 的有几张 */
function unknown(s: NimmtState, seat: Seat) {
  const known = new Set([...s.seen, ...s.hands[seat]!]), cards: number[] = [], below = [0]
  for (let card = 1, top = poolSize(playersOf(s), s.options.lean); card <= top; card++) { if (!known.has(card)) cards.push(card); below.push(cards.length) }
  return { cards, below }
}
type Unknown = ReturnType<typeof unknown>

/** 概率按 1/STEPS 取整查表：odds[k][p] 是 rivals 个人里恰好 k 个（或再多 5 个，整行又满了一轮）落进某个区间的概率 */
const STEPS = 128
function oddsFor(rivals: number): Float64Array[] {
  const choose = [1]
  for (let k = 1; k <= rivals; k++) choose.push((choose[k - 1]! * (rivals - k + 1)) / k)
  const exact = (k: number, p: number) => (k > rivals ? 0 : choose[k]! * p ** k * (1 - p) ** (rivals - k))
  return Array.from({ length: FULL }, (_, k) => Float64Array.from({ length: STEPS + 1 }, (_, i) => exact(k, i / STEPS) + exact(k + FULL, i / STEPS)))
}
/** 一张牌平均多少牛头：171 / 104 */
const AVERAGE = 1.64
/** 出这张牌的期望罚分 */
function risk(lines: Line[], card: number, odds: Float64Array[], { cards, below }: Unknown): number {
  const r = target(lines, card), total = Math.max(1, cards.length)
  // 比四行都小：别人出了更小的就轮不到我收行，否则吃最轻的一行
  if (r < 0) return lines[lightest(lines)]!.heads * odds[0]![Math.round((below[card - 1]! / total) * STEPS)]!
  const line = lines[r]!, free = FULL - line.size
  return (line.heads + free * AVERAGE) * odds[free]![Math.round(((below[card - 1]! - below[line.end]!) / total) * STEPS)]!
}

/** 把一轮亮出的牌（已从小到大）接完，罚分记进 pain。choice：第一张比四行都小时收走的行，不给就收最轻的 */
function settle(lines: Line[], plays: Array<{ seat: Seat; card: number }>, pain: number[], choice = -1) {
  for (const { seat, card } of plays) {
    let r = target(lines, card)
    const low = r < 0
    if (low) r = choice >= 0 ? choice : lightest(lines)
    const line = lines[r]!
    if (low || line.size >= FULL) { pain[seat]! += line.heads; line.size = 1; line.heads = headsOf(card) } else { line.size++; line.heads += headsOf(card) }
    line.end = card
  }
}
/** 推演里别人偶尔也会随手出一张，免得把对手想得太整齐 */
const CARELESS = 0.15
function choose(lines: Line[], hand: number[], odds: Float64Array[], u: Unknown, rng: () => number): number {
  if (rng() < CARELESS) return Math.floor(rng() * hand.length)
  let best = 0, least = Infinity
  for (let i = 0; i < hand.length; i++) { const v = risk(lines, hand[i]!, odds, u); if (v < least) { least = v; best = i } }
  return best
}
/** 从新一轮开始打到这一局结束 */
function playOut(lines: Line[], hands: number[][], pain: number[], odds: Float64Array[], u: Unknown, rng: () => number) {
  while (hands[0]!.length) {
    const plays = hands.map((hand, seat) => { const i = choose(lines, hand, odds, u, rng), card = hand[i]!; hand[i] = hand[hand.length - 1]!; hand.pop(); return { seat, card } })
    settle(lines, plays.sort((a, b) => a.card - b.card), pain)
  }
}

/** 推演总量封顶：人多牌多时少推几局，保证单步远低于 300 毫秒 */
const BUDGET = 160_000
/** 别人多吃一个牛头，相当于自己少吃这么多 */
const SPITE = 0.35
function ponder(s: NimmtState, me: Seat, rng: () => number): NimmtAction {
  const n = playersOf(s), hand = s.hands[me]!, u = unknown(s, me), odds = oddsFor(n - 1), start = linesOf(s.rows)
  const rowing = s.phase === 'row', options = rowing ? s.rows.map((_, i) => i) : hand
  const work = options.length * n * (1 + (hand.length * (hand.length + 1)) / 2)
  const games = Math.max(24, Math.min(400, Math.round(BUDGET / work)))
  const total = options.map(() => 0)
  for (let g = 0; g < games; g++) {
    const mixed = shuffle(rng, u.cards)
    const dealt = Array.from({ length: n }, (_, seat) => (seat === me ? hand : mixed.slice((seat < me ? seat : seat - 1) * hand.length, (seat < me ? seat + 1 : seat) * hand.length)))
    // 同一副假设的手牌里比较所有候选，别人的第一张也都一样，差别只来自我的选择
    const first = rowing ? [] : dealt.map((h, seat) => (seat === me ? -1 : choose(start, h, odds, u, rng)))
    options.forEach((option, k) => {
      const lines = start.map((l) => ({ ...l })), pain = Array<number>(n).fill(0)
      const hands = dealt.map((h, seat) => (rowing ? [...h] : h.filter((card, i) => (seat === me ? card !== option : i !== first[seat]))))
      const plays = rowing ? s.queue : dealt.map((h, seat) => ({ seat, card: seat === me ? option : h[first[seat]!]! })).sort((a, b) => a.card - b.card)
      settle(lines, plays, pain, rowing ? option : -1)
      playOut(lines, hands, pain, odds, u, rng)
      total[k]! += pain[me]! - (SPITE * (pain.reduce((a, b) => a + b, 0) - pain[me]!)) / (n - 1)
    })
  }
  const best = options[total.indexOf(Math.min(...total))]!
  return rowing ? { type: 'row', row: best } : { type: 'play', card: best }
}

/** 出完这张后，剩下的牌平均还有多大风险，按这个比重算进来：只顾眼前会把难出的牌都攒到最后 */
const LATER = 0.5
export function think(s: NimmtState, seat: Seat, difficulty: Difficulty, rng: () => number): NimmtAction {
  const hand = s.hands[seat]!
  if (difficulty === 'hard' && (s.phase === 'row' || hand.length > 1)) return ponder(s, seat, rng)
  if (s.phase === 'row') return { type: 'row', row: difficulty === 'easy' && rng() < 0.3 ? Math.floor(rng() * s.rows.length) : cheapest(s.rows) }
  if (difficulty === 'easy' && rng() < 0.6) return { type: 'play', card: pick(rng, hand) }
  const lines = linesOf(s.rows), odds = oddsFor(playersOf(s) - 1), u = unknown(s, seat)
  const scored = hand.map((card) => {
    const after = lines.map((l) => ({ ...l })), rest = hand.filter((x) => x !== card)
    settle(after, [{ seat, card }], s.hands.map(() => 0))
    const later = rest.reduce((sum, x) => sum + risk(after, x, odds, u), 0) / Math.max(1, rest.length)
    return { card, v: risk(lines, card, odds, u) + LATER * later }
  })
  return { type: 'play', card: scored.sort((a, b) => a.v - b.v || b.card - a.card)[0]!.card }
}
