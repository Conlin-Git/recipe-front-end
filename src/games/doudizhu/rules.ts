/** 斗地主流程：发牌、叫地主、加倍、出牌、结算、多局。函数都直接改传入的状态，由引擎负责先复制。 */
import { randInt, shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { deck } from '../shared/cards'
import { openPicks, type Picks, revealed, submit, waiting } from '../shared/simultaneous'
import { arrange, beats, type Combo, comboName, isBomb, read, sizeOf, sortCards } from './combos'

export const SEATS = 3
/** 局间最多停多久，到时自动发下一局 */
export const REST_MS = 15_000
/** 到点推进时允许的时钟误差 */
export const SLACK = 1500
/** 连续流局这么多次后，下一次最先叫牌的人直接当地主 */
const MAX_FAILS = 3

export interface DdzOptions {
  extVersion?: number
  xBombCap?: number
  xTimeBank?: number
  rounds: number
  /** 抢地主 */
  rob: boolean
  /** 出牌限时秒数，0 不限 */
  limit: number
  /** 不洗牌：沿用上一局打出来的牌序，炸弹多。没开就没有这一项，下同 */
  lazy?: boolean
  /** 加倍：定下地主后三人暗选 */
  double?: boolean
}
export interface Bid {
  seat: Seat
  /** 叫分制是 0–3；抢地主是 0 / 1。0 都表示不叫、不抢 */
  value: number
  /** 抢地主里的「抢」，不是最先的「叫」 */
  rob: boolean
}
/** 桌上某人这一圈的牌；cards 为空是「不出」 */
export interface Laid { cards: string[]; combo: Combo | null }
export interface RoundRecord {
  /** 实际参与翻倍的炸弹数，仅限倍局记录。 */
  countedBombs?: number
  landlord: Seat
  /** 叫分；抢地主固定是 1 */
  bid: number
  robs: number
  /** 按座位：打出几个炸弹（含王炸） */
  bombs: number[]
  /** spring 春天；anti 反春天 */
  spring: 'spring' | 'anti' | null
  /** 三家共用的倍数，不含各人的加倍 */
  times: number
  /** 最先出完的人 */
  out: Seat
  gains: number[]
  /** 按座位：加倍了没有。没开加倍就没有这一项 */
  doubled?: boolean[]
}
export interface DdzState {
  options: DdzOptions
  /** 真人座位：局间只等他们确认 */
  humans: boolean[]
  /** 第几局，从 1 开始 */
  round: number
  phase: 'bid' | 'double' | 'play' | 'rest' | 'over'
  turn: Seat
  /** 视图里别人的手牌为空数组，张数看 counts；一局结束后全部亮出 */
  hands: string[][]
  counts: number[]
  /** 底牌；定下地主之前，视图里为空数组 */
  bottom: string[]
  /** 这次最先叫牌的人 */
  first: Seat
  bids: Bid[]
  /** 本局已经连续流局几次 */
  fails: number
  /** 连续流局后强制当的地主 */
  forced: boolean
  landlord: Seat | null
  bid: number
  robs: number
  bombs: number[]
  /** 要压过的牌；null 表示轮到的人可以任意出 */
  last: { seat: Seat; cards: string[]; combo: Combo } | null
  /** 每个座位在这一圈里最近一次的动作，新的一圈清空 */
  table: Array<Laid | null>
  passes: number
  /** 本局公开的出牌记录，空数组是不出 */
  moves: Array<{ seat: Seat; cards: string[] }>
  records: RoundRecord[]
  ready: boolean[]
  restUntil: number
  /** 当前这一步最晚什么时候走；不限时为 0 */
  turnUntil: number
  /** 本小局尚未使用留时牌的座位 */
  bank?: boolean[]
  /** 加不加倍的暗选：没定地主时是 null，选完以后三家的都公开。没开加倍就没有这一项 */
  stakes?: Picks<boolean> | null
}
export type DdzAction =
  | { type: 'extend'; until: number }
  | { type: 'bid'; value: number }
  | { type: 'double'; on: boolean }
  | { type: 'play'; cards: string[] }
  | { type: 'pass' }
  /** 限时到了，由系统代走 */
  | { type: 'timeout' }
  | { type: 'ready' }
  /** 局间到时自动继续 */
  | { type: 'next' }
type Events = GameEvent[]

export const nextOf = (seat: Seat) => (seat + 1) % SEATS
export const totalsOf = (s: DdzState): number[] => s.records.reduce((sum, r) => sum.map((n, i) => n + r.gains[i]!), Array<number>(SEATS).fill(0))
export const bombCount = (s: DdzState) => s.bombs.reduce((a, b) => a + b, 0)
export const countedBombs = (s: DdzState) => Math.min(bombCount(s), s.options.xBombCap || Infinity)
export const bombBudget = (s: DdzState) => s.options.xBombCap ? Math.max(0, s.options.xBombCap - bombCount(s)) : undefined
export const timesOf = (s: DdzState) => Math.max(1, s.bid) * 2 ** (s.robs + countedBombs(s))
/** 选加不加倍时还没选的人 */
export const deciding = (s: DdzState): Seat[] => (s.phase === 'double' && s.stakes ? waiting(s.stakes) : [])
/** 这个农民和地主之间的倍数：地主加倍、他自己加倍，各翻一次 */
export const stakeOf = (landlord: Seat, farmer: Seat, doubled: ReadonlyArray<boolean | null> | undefined) => (doubled?.[landlord] ? 2 : 1) * (doubled?.[farmer] ? 2 : 1)
/** a、b 是不是一边的；没定地主时谁和谁都不是 */
export const allied = (s: DdzState, a: Seat, b: Seat) => a === b || (s.landlord !== null && a !== s.landlord && b !== s.landlord)
export const waitingFor = (s: DdzState): Seat[] => {
  const humans = s.humans.flatMap((h, i) => (h ? [i] : []))
  return humans.length ? humans.filter((i) => !s.ready[i]) : [s.first]
}
const playedOf = (s: DdzState) => s.moves.flatMap((m) => m.cards)
/** 记牌器：除了自己手里的和已经打出的，外面还剩哪些。只用公开信息和 seat 自己的手牌；观战者只减去打出的 */
export function outside(s: DdzState, seat: Seat | null): string[] {
  const gone = new Set([...playedOf(s), ...(seat === null ? [] : s.hands[seat]!)])
  return deck(true).filter((card) => !gone.has(card))
}

// ---------------- 发牌与叫地主 ----------------

export function newMatch(humans: boolean[], options: DdzOptions): DdzState {
  const zero = () => Array<number>(SEATS).fill(0)
  return {
    options, humans, round: 0, phase: 'bid', turn: 0, hands: [[], [], []], counts: zero(), bottom: [], first: 0, bids: [], fails: 0, forced: false, landlord: null, bid: 0, robs: 0, bombs: zero(),
    last: null, table: [null, null, null], passes: 0, moves: [], records: [], ready: [false, false, false], restUntil: 0, turnUntil: 0,
  }
}
function arm(s: DdzState, now: number, extra = 0) { s.turnUntil = s.options.limit && (s.phase === 'bid' || s.phase === 'double' || s.phase === 'play') ? now + s.options.limit * 1000 + extra : 0 }

/** 不洗牌：打出的牌按顺序、再加剩下的手牌收成一摞，交错洗一次、切一次。第一局从理好的牌开始 */
function regather(s: DdzState, rng: () => number): string[] {
  const used = [...playedOf(s), ...s.hands.flat()], pile = new Set(used).size === 54 ? used : sortCards(deck(true))
  const half = pile.reduce((n) => n + (rng() < 0.5 ? 1 : 0), 0), a = pile.slice(0, half), b = pile.slice(half), mixed: string[] = []
  while (a.length || b.length) mixed.push((rng() * (a.length + b.length) < a.length ? a : b).shift()!)
  const at = 1 + randInt(rng, mixed.length - 1)
  return [...mixed.slice(at), ...mixed.slice(0, at)]
}
/** 一次几张地发三轮，同点数的牌才聚得到一起 */
const BATCHES = [6, 6, 5]
/** 洗牌发牌。fresh 为真是新的一局，否则是流局重发；不洗牌只管新的一局，流局照常洗匀 */
export function deal(s: DdzState, fresh: boolean, rng: () => number, now: number, events: Events) {
  const lazy = fresh && !!s.options.lazy, cards = lazy ? regather(s, rng) : shuffle(rng, deck(true)), first = randInt(rng, SEATS)
  let at = 0
  const batched: string[][] = [[], [], []]
  if (lazy) for (const n of BATCHES) for (let k = 0; k < SEATS; k++) batched[(first + k) % SEATS]!.push(...cards.slice(at, (at += n)))
  s.hands = [0, 1, 2].map((i) => sortCards(lazy ? batched[i]! : cards.slice(i * 17, i * 17 + 17)))
  s.counts = [17, 17, 17]
  s.bottom = sortCards(cards.slice(51))
  if (fresh) { s.round++; s.fails = 0 }
  if (s.options.xTimeBank && fresh) s.bank = [...s.humans]
  s.first = s.turn = first
  Object.assign(s, { phase: 'bid', bids: [], forced: false, landlord: null, bid: 0, robs: 0, bombs: [0, 0, 0], last: null, table: [null, null, null], passes: 0, moves: [], ready: [false, false, false], restUntil: 0, ...(s.options.double ? { stakes: null } : {}) } satisfies Partial<DdzState>)
  events.push({ type: 'deal', round: s.round, first: s.first, again: !fresh, fails: s.fails })
  if (s.fails >= MAX_FAILS) { s.forced = true; s.bid = 1; crown(s, s.first, now, events) }
  // 开局要看发牌动画，多给几秒
  else arm(s, now, 4000)
}
function crown(s: DdzState, seat: Seat, now: number, events: Events) {
  s.landlord = s.turn = seat
  s.phase = s.options.double ? 'double' : 'play'
  if (s.options.double) s.stakes = openPicks<boolean>(SEATS)
  s.hands[seat] = sortCards([...s.hands[seat]!, ...s.bottom])
  s.counts[seat] = 20
  events.push({ type: 'landlord', seat, bottom: s.bottom, bid: s.bid, times: timesOf(s), forced: s.forced })
  arm(s, now, s.forced ? 6000 : 3000)
}
/** 选加不加倍；三家都选好了一起翻开，地主开始出牌 */
export function double(s: DdzState, seat: Seat, on: boolean, now: number, events: Events) {
  s.stakes = submit(s.stakes!, seat, on)
  events.push({ type: 'stake', seat })
  if (!revealed(s.stakes)) return
  s.phase = 'play'
  events.push({ type: 'stakes', doubled: [...s.stakes.value] })
  arm(s, now, 2000)
}
/** 现在是在「抢」还是在「叫」 */
export const robbing = (s: DdzState) => s.options.rob && s.bids.some((b) => b.value > 0)
/** 叫牌阶段下一个表态的人；没有人要表态了返回 null */
function nextBidder(s: DdzState): Seat | null {
  if (!robbing(s)) return s.bids.length < SEATS && !s.bids.some((b) => b.value === 3) ? (s.first + s.bids.length) % SEATS : null
  const caller = s.bids.find((b) => b.value > 0)!.seat
  // 叫过之后，后面还没表态的人依次决定抢不抢；有人抢了，最先叫的人还能再抢一次
  if (s.bids.length < SEATS) return (s.first + s.bids.length) % SEATS
  return s.bids.length === SEATS && s.bids.some((b) => b.rob && b.value) ? caller : null
}
export function bid(s: DdzState, seat: Seat, value: number, now: number, rng: () => number, events: Events) {
  const rob = robbing(s)
  s.bids.push({ seat, value, rob })
  if (value) { if (rob) s.robs++; else s.bid = value }
  events.push({ type: 'bid', seat, value, rob, times: timesOf(s) })
  const next = nextBidder(s)
  if (next !== null) { s.turn = next; arm(s, now); return }
  const best = s.bids.filter((b) => b.value > 0).at(-1)
  if (best) { crown(s, best.seat, now, events); return }
  s.fails++
  events.push({ type: 'void', fails: s.fails })
  deal(s, false, rng, now, events)
}

// ---------------- 出牌 ----------------

/** 不能这样出的原因；能出返回 null */
export function playProblem(s: DdzState, seat: Seat, cards: readonly string[]): string | null {
  if (!cards.length) return '先选要出的牌'
  const last = s.last?.combo ?? null, combo = read(cards, last)
  if (!combo) return '这几张凑不成牌型'
  if (!s.last || s.last.seat === seat || beats(combo, s.last.combo)) return null
  const target = comboName(s.last.combo)
  if (s.last.combo.kind === 'rocket') return '王炸最大，压不过'
  if (combo.kind !== s.last.combo.kind || combo.len !== s.last.combo.len) return sizeOf(combo) !== sizeOf(s.last.combo) ? `要压 ${target}，张数不一样` : `要压 ${target}，牌型不一样`
  return `${comboName(combo)}压不过 ${target}`
}
export function play(s: DdzState, seat: Seat, cards: readonly string[], now: number, events: Events) {
  const combo = read(cards, s.last?.combo ?? null)!, laid = arrange(cards, combo)
  s.hands[seat] = s.hands[seat]!.filter((card) => !cards.includes(card))
  s.counts[seat] = s.hands[seat]!.length
  s.moves.push({ seat, cards: laid })
  if (!s.last) s.table = [null, null, null]
  s.table[seat] = { cards: laid, combo }
  s.last = { seat, cards: laid, combo }
  s.passes = 0
  if (isBomb(combo.kind)) s.bombs[seat]!++
  events.push({ type: 'play', seat, cards: laid, combo, left: s.counts[seat], times: timesOf(s) })
  if (!s.counts[seat]) { finish(s, seat, now, events); return }
  s.turn = nextOf(seat)
  arm(s, now, isBomb(combo.kind) ? 1500 : 0)
}
export function pass(s: DdzState, seat: Seat, now: number, events: Events) {
  s.moves.push({ seat, cards: [] })
  s.table[seat] = { cards: [], combo: null }
  events.push({ type: 'pass', seat })
  s.turn = nextOf(seat)
  if (++s.passes === SEATS - 1) {
    s.last = null
    s.passes = 0
    s.table = [null, null, null]
    events.push({ type: 'lead', seat: s.turn })
  }
  arm(s, now)
}
/** 到时自动走：叫牌算不叫，没选加不加倍的都算不加，能不出就不出，必须出时出最小的单张 */
export function timeout(s: DdzState, now: number, rng: () => number, events: Events) {
  if (s.phase === 'double') {
    events.push({ type: 'timeout', seat: null })
    for (const seat of deciding(s)) double(s, seat, false, now, events)
    return
  }
  const seat = s.turn
  events.push({ type: 'timeout', seat })
  if (s.phase === 'bid') bid(s, seat, 0, now, rng, events)
  else if (s.last) pass(s, seat, now, events)
  else play(s, seat, [sortCards(s.hands[seat]!).at(-1)!], now, events)
}

function finish(s: DdzState, out: Seat, now: number, events: Events) {
  const landlord = s.landlord!, won = out === landlord
  const hands = [0, 1, 2].map((i) => s.moves.filter((m) => m.seat === i && m.cards.length).length)
  const spring = won ? (hands.every((n, i) => i === landlord || !n) ? 'spring' : null) : hands[landlord] === 1 ? 'anti' : null
  const times = timesOf(s) * (spring ? 2 : 1), sign = won ? 1 : -1
  const doubled = s.stakes?.value.map((v) => v === true)
  // 两个农民分别和地主算，地主拿的是两份的合计，三家加起来总是 0
  const gains = [0, 1, 2].map((i) => (i === landlord ? 0 : -sign * times * stakeOf(landlord, i, doubled)))
  gains[landlord] = -gains.reduce((a, b) => a + b, 0)
  s.records.push({ landlord, bid: s.bid, robs: s.robs, bombs: [...s.bombs], spring, times, out, gains,
    ...(s.options.xBombCap ? { countedBombs: countedBombs(s) } : {}), ...(doubled ? { doubled } : {}) })
  s.phase = s.round >= s.options.rounds ? 'over' : 'rest'
  s.turnUntil = 0
  s.restUntil = s.phase === 'rest' ? now + REST_MS : 0
  if (spring) events.push({ type: 'spring', kind: spring, times })
  events.push({ type: 'round', out, won, gains, over: s.phase === 'over' })
}
