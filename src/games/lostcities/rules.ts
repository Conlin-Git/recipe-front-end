/** 失落的城市规则：牌、计分、出牌与摸牌。改动都直接作用在传入的状态上，由引擎负责先复制。 */
import { shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'

// ---------------- 牌 ----------------
/** 牌编号 0–59：每色 12 张，前 3 张是押注卡，后 9 张是数字 2–10 */
export const RANKS = 12
export const COLORS = [0, 1, 2, 3, 4] as const
export type Color = (typeof COLORS)[number]
export interface Terrain { key: string; name: string; hue: string; tone: string }
export const TERRAINS: readonly Terrain[] = [
  { key: 'desert', name: '沙漠', hue: '黄', tone: '#d99a1c' },
  { key: 'sea', name: '深海', hue: '蓝', tone: '#2470c2' },
  { key: 'forest', name: '雨林', hue: '绿', tone: '#2c8a4c' },
  { key: 'volcano', name: '火山', hue: '红', tone: '#c43c2c' },
  { key: 'snow', name: '雪山', hue: '白', tone: '#dfe9f2' },
]
export const HAND = 8
export const DECK_SIZE = COLORS.length * RANKS
/** 开线成本 */
export const COST = 20
/** 一条线满几张有奖励，奖励多少 */
export const LONG = 8
export const BONUS = 20
/** 剩这么多张以内要提醒 */
export const LOW = 10
/** 连续这么多手都只弃牌、又都从弃牌堆拿牌，下一手必须摸牌堆，保证一局一定会结束 */
export const STALL = 12

export const colorOf = (card: number) => Math.floor(card / RANKS) as Color
/** 牌面数字，押注卡为 0 */
export const valueOf = (card: number) => { const rank = card % RANKS; return rank < 3 ? 0 : rank - 1 }
export const isWager = (card: number) => card % RANKS < 3
/** 颜色和数字换成编号；押注卡用第几张（0–2）区分 */
export const cardAt = (color: number, value: number, copy = 0) => color * RANKS + (value ? value + 1 : copy)
export const terrainOf = (card: number) => TERRAINS[colorOf(card)]!
export const cardName = (card: number) => `${terrainOf(card).name}${isWager(card) ? '押注' : ` ${valueOf(card)}`}`
/** 手牌排序：先颜色，同色押注在前、数字从小到大 */
export const sorted = (cards: readonly number[]) => [...cards].sort((a, b) => a - b)

// ---------------- 状态 ----------------
export interface LostOptions { rounds: 1 | 3; extVersion?: number; xBaseCamp?: number; xSurveyPass?: boolean }
export type Survey = { card: number; shift: number } | null
/** 一局的得分记录 */
export interface RoundScore {
  camps?: number[]
  /** nets[座位][颜色]：每条线的净分，不含满八奖励 */
  nets: number[][]
  /** 各座位拿到的满八奖励合计 */
  bonus: number[]
  scores: number[]
}
/** 最近一手，界面回顾用；都是大家看得见的信息 */
export interface Move {
  seat: Seat
  card: number
  to: 'line' | 'pile'
  /** 从哪儿补的牌，还没摸时为 null */
  from: 'deck' | Color | null
}
export interface LostState {
  camp?: number
  surveys?: Survey[]
  options: LostOptions
  /** 第几局，从 1 开始 */
  round: number
  /** 牌堆，末尾先摸；视图里始终为空，张数看 left */
  deck: number[]
  left: number
  /** 视图里别人的手牌为空数组，张数看 counts */
  hands: number[][]
  counts: number[]
  /** known[座位]：大家看见他从弃牌堆拿走、还没打出来的牌 */
  known: number[][]
  /** lines[座位][颜色]：探险线，按打出的先后 */
  lines: number[][][]
  /** piles[颜色]：弃牌堆，末尾是最上面一张 */
  piles: number[][]
  turn: Seat
  /** 这一局的先手 */
  starter: Seat
  /** 先出一张，再摸一张 */
  step: 'play' | 'draw'
  /** 这一手刚弃到哪个颜色，那一堆这次不能拿 */
  tossed: Color | null
  /** 连续多少手没有推进：只弃牌，又从弃牌堆拿牌 */
  stall: number
  last: Move | null
  /** rest：一局结束，等大家看完结果 */
  phase: 'play' | 'rest' | 'over'
  /** 已经结束的各局 */
  history: RoundScore[]
  /** 真人座位：局间只等他们确认 */
  humans: boolean[]
  ready: boolean[]
  /** 局间最晚等到什么时候；只有一位真人时不限时，为 0 */
  restUntil: number
}
export type LostAction =
  | { type: 'play'; card: number; to: 'line' | 'pile'; shift?: number }
  | { type: 'draw'; from: 'deck' | Color }
  /** 看完上一局的结果了 */
  | { type: 'ready' }
  /** 局间到点，不再等没确认的人 */
  | { type: 'next' }

export const REST_MS = 20_000
const SEATS = 2
type Events = GameEvent[] | null

// ---------------- 计分 ----------------
export interface LineScore {
  count: number
  /** 数字之和 */
  sum: number
  wagers: number
  /** 1 + 押注卡数 */
  times: number
  /** （数字之和 − 20）× 倍数 */
  base: number
  /** 满八奖励，不乘倍数 */
  bonus: number
  net: number
}
export function scoreLine(cards: readonly number[]): LineScore {
  const sum = cards.reduce((n, c) => n + valueOf(c), 0), wagers = cards.filter(isWager).length
  const base = cards.length ? (sum - COST) * (1 + wagers) : 0
  const bonus = cards.length >= LONG ? BONUS : 0
  return { count: cards.length, sum, wagers, times: 1 + wagers, base, bonus, net: base + bonus }
}
/** 某座位这一局桌面上的净分 */
export const tableOf = (s: LostState, seat: Seat) => s.lines[seat]!.reduce((n, line) => n + routeScore(s, seat, line).net, 0)
export const campColor = (s: LostState) => s.camp ? (s.round - 1) % COLORS.length : -1
/** 有效点数只用于计分与比较。手牌、探险线、弃牌堆保留原编号。 */
export function adjusted(s: LostState, seat: Seat, line: number[], shift = 0) {
  const change = s.surveys?.[seat]
  if (!change && !shift) return line
  return line.map((card,i) => card + (card === change?.card ? change.shift : i === line.length - 1 ? shift : 0))
}
export function routeScore(s: LostState, seat: Seat, line: number[], shift = 0) {
  const cards = adjusted(s, seat, line, shift), score = scoreLine(cards)
  const digits = cards.filter(c => !isWager(c)).map(valueOf)
  const camp = s.camp && cards.length && colorOf(cards[0]!) === campColor(s) && digits.some((n,i) => i >= 2 && digits[i-2] === n-2) ? s.camp : 0
  return { ...score, camp, net: score.net + camp, digits }
}
export function routeBlock(s: LostState, seat: Seat, card: number, shift?: number) {
  if (shift !== undefined) {
    if (!s.surveys || s.surveys[seat] || (shift !== 1 && shift !== -1) || isWager(card)) return '每局限勘测一张数字牌，调整一点'
    const value = valueOf(card) + shift
    if (value < 2 || value > 10) return '勘测后数字须在 2 至 10 之间'
  }
  return lineBlock(adjusted(s, seat, s.lines[seat]![colorOf(card)]!), card + (shift ?? 0))
}
/** 整场累计：结束的各局，加上正在打的这一局 */
export const totalOf = (s: LostState, seat: Seat) => s.history.reduce((n, r) => n + r.scores[seat]!, 0) + (s.phase === 'play' ? tableOf(s, seat) : 0)

// ---------------- 能不能放、能不能拿 ----------------
/** 探险线最后一个数字，没有数字时为 0 */
export const topOf = (line: readonly number[]) => (line.length ? valueOf(line.at(-1)!) : 0)
/** 放不进自己这条线的原因，能放返回 null */
export function lineBlock(line: readonly number[], card: number): string | null {
  const top = topOf(line), name = terrainOf(card).name
  if (isWager(card)) return top ? `${name}线已经放过数字，不能再押注` : null
  return valueOf(card) > top ? null : `${name}线已经到 ${top}，只能放更大的数字`
}
/** 某一堆现在不能拿的原因，能拿返回 null */
export function pileBlock(s: Pick<LostState, 'piles' | 'tossed' | 'stall'>, color: number): string | null {
  const name = TERRAINS[color]!.name
  if (!s.piles[color]!.length) return `${name}弃牌堆是空的`
  if (s.tossed === color) return '不能拿刚弃的那张，换一堆或摸牌堆'
  if (s.stall >= STALL) return `已经连着 ${STALL} 手没人推进，这次要从牌堆摸`
  return null
}

// ---------------- 流程 ----------------
export function newMatch(kinds: Array<'human' | 'ai'>, options: LostOptions): LostState {
  const each = <T>(make: () => T) => Array.from({ length: SEATS }, make)
  return {
    options, round: 0, deck: [], left: 0, hands: each(() => []), counts: each(() => 0), known: each(() => []), lines: each(() => COLORS.map(() => [])), piles: COLORS.map(() => []),
    turn: 0, starter: 0, step: 'play', tossed: null, stall: 0, last: null, phase: 'play', history: [],
    humans: each(() => false).map((_, i) => kinds[i] === 'human'), ready: each(() => false), restUntil: 0,
  }
}
export function deal(s: LostState, starter: Seat, rng: () => number, events: Events) {
  const deck = shuffle(rng, Array.from({ length: DECK_SIZE }, (_, i) => i))
  s.round++
  if (s.surveys) s.surveys = [null, null]
  s.hands = s.hands.map(() => deck.splice(-HAND))
  s.counts = s.hands.map((h) => h.length)
  s.known = s.hands.map(() => [])
  s.lines = s.hands.map(() => COLORS.map(() => []))
  s.piles = COLORS.map(() => [])
  s.deck = deck
  s.left = deck.length
  s.turn = s.starter = starter
  s.step = 'play'
  s.tossed = null
  s.stall = 0
  s.last = null
  s.phase = 'play'
  s.ready = s.hands.map(() => false)
  s.restUntil = 0
  events?.push({ type: 'deal', round: s.round, starter })
}
/** 出一张：放上自己的探险线，或弃到中央 */
export function playCard(s: LostState, seat: Seat, card: number, to: 'line' | 'pile', events: Events, shift?: number) {
  const color = colorOf(card), hand = s.hands[seat]!, line = s.lines[seat]![color]!
  hand.splice(hand.indexOf(card), 1)
  s.counts[seat] = hand.length
  s.known[seat] = s.known[seat]!.filter((c) => c !== card)
  s.step = 'draw'
  s.last = { seat, card, to, from: null }
  if (to === 'pile') {
    s.piles[color]!.push(card)
    s.tossed = color
    events?.push({ type: 'play', seat, card, to })
    return
  }
  const before = routeScore(s, seat, line)
  if (shift && s.surveys) s.surveys[seat] = { card, shift }
  line.push(card)
  const after = routeScore(s, seat, line)
  s.tossed = null
  s.stall = 0
  events?.push({ type: 'play', seat, card, to, opened: before.count === 0, turned: before.net < 0 && after.net >= 0, full: after.count === LONG })
}
/** 摸一张：牌堆，或某一堆弃牌的最上面。摸完牌堆最后一张这一局立即结束。now 用于局间计时 */
export function drawCard(s: LostState, seat: Seat, from: 'deck' | Color, now: number, events: Events) {
  const card = from === 'deck' ? s.deck.pop()! : s.piles[from]!.pop()!
  s.hands[seat]!.push(card)
  s.counts[seat] = s.hands[seat]!.length
  s.left = s.deck.length
  if (from !== 'deck') s.known[seat]!.push(card)
  s.stall = from !== 'deck' && s.last?.to === 'pile' ? s.stall + 1 : 0
  if (s.last) s.last = { ...s.last, from }
  events?.push({ type: 'draw', seat, from, card })
  s.tossed = null
  s.step = 'play'
  if (!s.left) { finishRound(s, now, events); return }
  s.turn = 1 - seat
}
function finishRound(s: LostState, now: number, events: Events) {
  const lines = s.lines.map((own, seat) => own.map(line => routeScore(s, seat, line)))
  const score: RoundScore = { nets: lines.map((own) => own.map((l) => l.base)), bonus: lines.map((own) => own.reduce((n, l) => n + l.bonus, 0)), scores: s.lines.map((_, seat) => tableOf(s, seat)) }
  if (s.camp) score.camps = lines.map(own => own[campColor(s)]!.camp)
  s.history.push(score)
  s.phase = s.history.length >= s.options.rounds ? 'over' : 'rest'
  // 只有一位真人时由他自己决定什么时候继续；两个人才限时，免得等掉线的人
  s.restUntil = s.phase === 'rest' && s.humans.every(Boolean) ? now + REST_MS : 0
  events?.push({ type: 'round', round: s.round, scores: score.scores })
}
/** 下一局先手：上一局得分高的人，相同就换另一个人 */
export function nextStarter(s: LostState): Seat {
  const [a, b] = s.history.at(-1)?.scores ?? [0, 0]
  return a === b ? 1 - s.starter : a! > b! ? 0 : 1
}
/** 局间还在等谁：没确认的真人；没有真人时由下一局的先手代为继续 */
export function waitingFor(s: LostState): Seat[] {
  return s.humans.some(Boolean) ? s.humans.flatMap((human, i) => (human && !s.ready[i] ? [i] : [])) : [nextStarter(s)]
}
