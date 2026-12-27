/** 牌局流程：发牌、盲注、四轮下注、边池、比牌、换手。所有写操作只作用在传入的草稿状态上，由 engine.ts 负责拷贝。 */
import { shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { deck as fullDeck } from '../shared/cards'
import { bestOf, codeOf, evaluate, nameOf } from './poker'

export interface HoldemOptions {
  /** 起始筹码 */
  stack: number
  /** 打几手；0 表示打到只剩一人 */
  hands: number
  /** 每 5 手盲注翻倍 */
  rising: boolean
  /** 每次行动的秒数，0 不限 */
  clock: number
  /** 72 赏金：拿着一张 7 一张 2 独得全部底池，其他人各赔一个大盲。没开就没有这一项 */
  bounty?: boolean
  extVersion?: number
  xOpenEvery?: number
  xBetClock?: number
}
export const STACKS = [500, 1000, 2000], HANDS = [10, 20, 0], CLOCKS = [0, 20, 40]
export const SMALL = 5, LEVEL_HANDS = 5
/** 打到只剩一人时的兜底手数：盲注早已盖过全场筹码，正常远远到不了 */
export const MAX_HANDS = 120
export const STREETS = ['翻牌前', '翻牌', '转牌', '河牌']
/** 到点提交允许的时钟误差；单人局超过它就不再代打，悔棋回到早已过点的局面时不会立刻被弃牌 */
export const SLACK_MS = 1500

export type HoldemAction =
  | { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number } | { type: 'allin' }
  /** 限时到点，由房主或会话层代为提交 */
  | { type: 'timeout' } | { type: 'borrow' }
  /** 两手之间：看完了 / 亮出自己的牌 / 到点继续 */
  | { type: 'ready' } | { type: 'show' } | { type: 'next' }

/** 一次下注决定。kind：bet 是本轮第一个下注，raise 是在别人之上加 */
export type Kind = 'fold' | 'check' | 'call' | 'bet' | 'raise'
export interface Move {
  seat: Seat
  street: number
  kind: Kind
  /** 这次新投入的数额 */
  paid: number
  /** 投入后本轮的总数 */
  to: number
  /** 行动前底池总数（含所有人本轮已下的） */
  pot: number
  allin: boolean
  late: boolean
}
export interface Player {
  stack: number
  /** 本轮已下、还摆在面前的筹码 */
  bet: number
  /** 这一手总共投入 */
  put: number
  /** 这一手开始时的筹码 */
  from: number
  cards: string[]
  /** 这一手有没有发到牌 */
  dealt: boolean
  openCard?: string
  folded: boolean
  /** 本轮已经行动过 */
  acted: boolean
  /** 底牌已经亮给所有人 */
  shown: boolean
  /** 整场已经出局 */
  out: boolean
}
/** 一个池：谁分到、各分多少 */
export interface Pot { amount: number; seats: Seat[]; winners: Seat[]; gains: number[] }
export interface Recap {
  hand: number
  how: 'fold' | 'showdown'
  pots: Pot[]
  /** 每个座位从池里拿到的数额 */
  won: number[]
  /** 每个座位这一手的净增减 */
  net: number[]
  /** 亮了牌的人的牌型 */
  names: Array<string | null>
  refund: { seat: Seat; amount: number } | null
  busted: Seat[]
  /** 72 赏金：谁拿、每个座位付了多少；这一手没有就没有这一项 */
  bounty?: { seat: Seat; paid: number[] }
}
/** 公开的打法统计，AI 用来判断对手松紧 */
export interface Habit { hands: number; enter: number; aggressive: number; passive: number; faced: number; folded: number }

export interface HoldemState {
  options: HoldemOptions
  phase: 'bet' | 'rest' | 'over'
  /** 第几手，从 1 开始 */
  hand: number
  button: Seat
  sb: Seat
  bb: Seat
  small: number
  big: number
  street: number
  /** 牌堆，从末尾发牌；下发给玩家时清空，只留 left */
  deck: string[]
  left: number
  /** 烧掉的牌，下发时清空 */
  burnt: string[]
  board: string[]
  players: Player[]
  turn: Seat
  /** 本轮要跟到的数额 */
  high: number
  /** 最小加注增量 */
  step: number
  /** 本轮最后主动下注的人，摊牌时先亮 */
  bettor: Seat | null
  log: Move[]
  /** 行动截止时间，不限时为 null */
  dueAt: number | null
  bank?: { left: number[]; debt: boolean[]; repaying: boolean }
  humans: boolean[]
  ready: boolean[]
  /** 两手之间自动继续的时间 */
  restUntil: number
  recap: Recap | null
  habits: Habit[]
  /** 整场统计：参与手数、赢下手数、单手赢到的最大一池；bounty 是赏金的净得失，开了才有 */
  stats: { played: number[]; won: number[]; top: number[]; bounty?: number[] }
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
export const live = (p: Player) => p.dealt && !p.folded
export const totalPot = (s: HoldemState) => sum(s.players.map((p) => p.put))
export const alive = (s: HoldemState) => s.players.flatMap((p, i) => (p.out ? [] : [i]))
/** 从 seat 的下家开始绕一圈（最后才到 seat 自己） */
export const around = (s: HoldemState, seat: Seat) => s.players.map((_, i) => (seat + 1 + i) % s.players.length)
const next = (s: HoldemState, seat: Seat, ok: (p: Player, i: Seat) => boolean) => around(s, seat).find((i) => ok(s.players[i]!, i)) ?? -1

/** 第 n 手的盲注。翻到盖过全场筹码就不再翻，那时人人都得全下 */
export function blindsOf(options: HoldemOptions, hand: number, total: number): { small: number; big: number } {
  let small = SMALL
  if (options.rising) for (let i = Math.floor((hand - 1) / LEVEL_HANDS); i > 0 && small * 2 < total; i--) small *= 2
  return { small, big: small * 2 }
}

// ---------------- 下注规则 ----------------

export interface Legal {
  /** 还要补多少才能留在这一手里；0 表示可以过牌 */
  owe: number
  /** 跟注后本轮的总数 */
  target: number
  canRaise: boolean
  /** 最少、最多加注到多少；筹码不够最小加注时两者相同，只能全下 */
  min: number
  max: number
  /** 不能加注的原因 */
  why: string
}
export function legal(s: HoldemState, seat: Seat): Legal {
  const p = s.players[seat]!, rivals = s.players.filter((q, i) => i !== seat && live(q))
  // 大盲不够一个大盲时，别人最多只需要跟到场上真能对上的数
  const reach = Math.max(0, ...rivals.map((q) => q.bet + q.stack))
  const target = Math.max(p.bet, Math.min(s.high, reach))
  const owe = Math.min(p.stack, target - p.bet), max = p.bet + p.stack, min = Math.min(max, s.high + s.step)
  const why = p.stack <= owe ? '筹码只够跟注，不能再加'
    : !rivals.some((q) => q.stack > 0 && q.bet + q.stack > s.high) ? '其他人都已经全下，再加也没有人能跟'
    // 我行动过之后，别人的加注累计不到一个最小加注，就不能再加
    : p.acted && s.high - p.bet < s.step ? '前面的全下不足一次最小加注，你只能跟注或弃牌'
    : ''
  return { owe, target: p.bet + owe, canRaise: !why, min, max, why }
}
/** 我补上这次的钱后最多能赢到多少：别人投得比我多的部分和我无关 */
export function prizeOf(s: HoldemState, seat: Seat): number {
  const mine = s.players[seat]!.put + legal(s, seat).owe
  return s.players.reduce((total, p, i) => total + (i === seat ? mine : Math.min(p.put, mine)), 0)
}
function mustAct(s: HoldemState, seat: Seat): boolean {
  const p = s.players[seat]!
  if (!live(p) || !p.stack) return false
  if (legal(s, seat).owe > 0) return true
  // 没有别人还能下注时不必再问；否则没行动过的人都有一次机会（大盲的最后行动权也在这里）
  return !p.acted && s.players.some((q, i) => i !== seat && live(q) && q.stack > 0)
}

// ---------------- 边池 ----------------

/** 按未弃牌者的投入额分层。弃牌者的钱留在对应层里，但他不在 seats 里。 */
export function splitPots(put: number[], inHand: boolean[]): Array<{ amount: number; seats: Seat[] }> {
  const levels = [...new Set(put.filter((_, i) => inHand[i]))].filter((v) => v > 0).sort((a, b) => a - b)
  const pots: Array<{ amount: number; seats: Seat[] }> = []
  let from = 0
  levels.forEach((level, k) => {
    // 弃牌者投得比最高一层还多时，多出来的并进最后一层，一分都不丢
    const cap = k === levels.length - 1 ? Infinity : level
    pots.push({ amount: sum(put.map((v) => Math.max(0, Math.min(v, cap) - from))), seats: put.flatMap((v, i) => (inHand[i] && v >= level ? [i] : [])) })
    from = level
  })
  return pots
}
/** 桌面中央已经收拢的各个池（不含面前还没收的筹码） */
export const potsOf = (s: HoldemState) => splitPots(s.players.map((p) => p.put - p.bet), s.players.map(live))
/** 平分；零头从按钮位左手第一位开始每人多得 1 */
export function shareOut(amount: number, winners: Seat[], order: Seat[]): Array<{ seat: Seat; gain: number }> {
  const list = order.filter((i) => winners.includes(i)), each = Math.floor(amount / list.length), odd = amount % list.length
  return list.map((seat, i) => ({ seat, gain: each + (i < odd ? 1 : 0) }))
}

// ---------------- 一手牌 ----------------

export function newMatch(humans: boolean[], options: HoldemOptions, button: Seat): HoldemState {
  const each = <T>(make: () => T) => humans.map(make)
  return {
    ...(options.xBetClock ? { bank: { left: each(() => options.xBetClock!), debt: each(() => false), repaying: false } } : {}),
    options, phase: 'bet', hand: 0, button, sb: -1, bb: -1, small: SMALL, big: SMALL * 2, street: 0, deck: [], left: 0, burnt: [], board: [],
    players: each(() => ({ stack: options.stack, bet: 0, put: 0, from: options.stack, cards: [], dealt: false, folded: false, acted: false, shown: false, out: false })),
    turn: -1, high: 0, step: SMALL * 2, bettor: null, log: [], dueAt: null, humans, ready: each(() => false), restUntil: 0, recap: null,
    habits: each(() => ({ hands: 0, enter: 0, aggressive: 0, passive: 0, faced: 0, folded: 0 })), stats: { played: each(() => 0), won: each(() => 0), top: each(() => 0), ...(options.bounty ? { bounty: each(() => 0) } : {}) },
  }
}
/**
 * 定按钮和盲注。第一手从按钮往后排；之后大盲往下轮一位，小盲和按钮从大盲往回数：
 * 中间有人出局也没人能躲过大盲，更不会连着下两次，按钮偶尔会原地多停一手。
 */
function seatBlinds(s: HoldemState) {
  const n = s.players.length, before = (seat: Seat) => s.players.map((_, i) => (seat - 1 - i + n) % n).find((i) => !s.players[i]!.out)!
  if (s.hand && Number.isInteger(s.bb) && s.bb >= 0) {
    s.bb = next(s, s.bb, (p) => !p.out)
    s.sb = before(s.bb)
    s.button = alive(s).length === 2 ? s.sb : before(s.sb)
    return
  }
  // 第一手，或者旧局面里没留下上一手的大盲
  if (s.hand) s.button = next(s, s.button, (p) => !p.out)
  s.sb = alive(s).length === 2 ? s.button : next(s, s.button, (p) => !p.out)
  s.bb = next(s, s.sb, (p) => !p.out)
}
/** 开新的一手 */
export function deal(s: HoldemState, rng: () => number, now: number, events: GameEvent[]) {
  seatBlinds(s)
  s.hand++
  Object.assign(s, blindsOf(s.options, s.hand, sum(s.players.map((p) => p.stack))))
  Object.assign(s, { phase: 'bet', street: 0, burnt: [], board: [], high: s.big, step: s.big, bettor: null, log: [], ready: s.players.map(() => false), restUntil: 0, recap: null })
  s.players.forEach((p, i) => {
    Object.assign(p, { bet: 0, put: 0, from: p.stack, cards: [], dealt: !p.out, folded: false, acted: false, shown: false })
    delete p.openCard
    if (!p.out) { s.stats.played[i]!++; s.habits[i]!.hands++ }
  })
  s.deck = shuffle(rng, fullDeck())
  const order = around(s, s.button).filter((i) => s.players[i]!.dealt)
  for (let round = 0; round < 2; round++) for (const i of order) s.players[i]!.cards.push(s.deck.pop()!)
  if (s.options.xOpenEvery && !(s.hand % s.options.xOpenEvery)) {
    for (const i of order) s.players[i]!.openCard = s.players[i]!.cards[0]!
  }
  s.left = s.deck.length
  events.push({ type: 'hand', hand: s.hand, order, small: s.small, big: s.big, raised: s.hand > 1 && s.small !== blindsOf(s.options, s.hand - 1, sum(s.players.map((p) => p.stack))).small })
  for (const [seat, amount] of [[s.sb, s.small], [s.bb, s.big]] as const) events.push({ type: 'blind', seat, amount: pay(s, seat, amount), big: seat === s.bb, allin: !s.players[seat]!.stack })
  // 翻牌前从大盲左手开始；两人局自然轮到按钮位
  pass(s, s.bb, now, true, events)
}
function pay(s: HoldemState, seat: Seat, amount: number): number {
  const p = s.players[seat]!, paid = Math.min(amount, p.stack)
  p.stack -= paid; p.bet += paid; p.put += paid
  return paid
}

export function act(s: HoldemState, seat: Seat, action: HoldemAction, now: number, events: GameEvent[]) {
  const p = s.players[seat]!, { owe, target, max } = legal(s, seat), pot = totalPot(s), late = action.type === 'timeout'
  const type = late ? (owe ? 'fold' : 'check') : action.type, habit = s.habits[seat]!
  // 全下可能只是跟注，也可能是加注，由数额决定
  const to = type === 'raise' && action.type === 'raise' ? action.to : type === 'allin' && max > target ? max : null
  let kind: Kind, paid = 0
  if (to !== null) {
    kind = s.high ? 'raise' : 'bet'
    paid = pay(s, seat, to - p.bet)
    // 不足最小加注的全下不改变下一次的最小增量
    if (to - s.high >= s.step) s.step = to - s.high
    s.high = to
    s.bettor = seat
    habit.aggressive++
  } else if (type === 'fold') { kind = 'fold'; p.folded = true }
  else if (owe) { kind = 'call'; paid = pay(s, seat, owe); habit.passive++ }
  else kind = 'check'
  if (owe) { habit.faced++; if (kind === 'fold') habit.folded++ }
  // 第一次自愿投钱算「入池」
  if (!s.street && paid && !s.log.some((m) => m.seat === seat && m.paid)) habit.enter++
  p.acted = true
  const move: Move = { seat, street: s.street, kind, paid, to: p.bet, pot, allin: !p.stack && paid > 0, late }
  s.log.push(move)
  events.push({ ...move, type: 'act' })
  pass(s, seat, now, false, events)
}

/** 找下一个要行动的人；没有就收这一轮，继续发公共牌或结算 */
function pass(s: HoldemState, from: Seat, now: number, fresh: boolean, events: GameEvent[]) {
  s.turn = -1
  s.dueAt = null
  if (s.players.filter(live).length > 1) {
    const turn = next(s, from, (_, i) => mustAct(s, i))
    if (turn >= 0) {
      s.turn = turn
      // 刚发完牌时多给几秒，发牌动画不占思考时间
      if (s.bank) {
        s.bank.repaying = !!s.bank.debt[turn]
        s.bank.debt[turn] = false
      }
      s.dueAt = s.options.clock ? now + (s.options.clock - (s.bank?.repaying ? 10 : 0)) * 1000 + (fresh ? 2500 : 600) : null
      return
    }
  }
  collect(s, events)
  const left = s.players.filter(live)
  if (left.length === 1) return finish(s, 'fold', now, events)
  if (s.street === 3) return finish(s, 'showdown', now, events)
  // 只剩一人还有筹码：后面没有下注了，先亮牌再把公共牌发完
  if (left.filter((p) => p.stack).length < 2) {
    reveal(s, events, 'runout')
    while (s.street < 3) street(s, events)
    return finish(s, 'showdown', now, events)
  }
  street(s, events)
  pass(s, s.button, now, true, events)
}
/** 收拢本轮筹码；最高的那份没人对上的部分先退回 */
function collect(s: HoldemState, events: GameEvent[]) {
  const [top, second] = s.players.map((p, seat) => ({ seat, put: p.put })).sort((a, b) => b.put - a.put) as [{ seat: Seat; put: number }, { seat: Seat; put: number }]
  const extra = top.put - second.put
  if (extra > 0) {
    const p = s.players[top.seat]!
    p.stack += extra; p.put -= extra; p.bet -= extra
    events.push({ type: 'refund', seat: top.seat, amount: extra })
  }
  if (s.players.some((p) => p.bet)) events.push({ type: 'collect', bets: s.players.map((p) => p.bet) })
  for (const p of s.players) { p.bet = 0; p.acted = false }
  s.high = 0
  s.step = s.big
}
function street(s: HoldemState, events: GameEvent[]) {
  s.street++
  s.bettor = null
  s.burnt.push(s.deck.pop()!)
  const cards = Array.from({ length: s.street === 1 ? 3 : 1 }, () => s.deck.pop()!)
  s.board.push(...cards)
  s.left = s.deck.length
  events.push({ type: 'street', street: s.street, cards })
}

const scoreOf = (s: HoldemState, seat: Seat) => evaluate([...s.players[seat]!.cards, ...s.board].map(codeOf))
/** 亮牌。runout：全下后直接全部亮出；showdown：最后主动下注的人先亮，之后比不过的自动盖牌 */
function reveal(s: HoldemState, events: GameEvent[], how: 'runout' | 'showdown') {
  const order = around(s, s.button).filter((i) => live(s.players[i]!))
  const first = how === 'showdown' && s.bettor !== null ? order.indexOf(s.bettor) : 0, open = how === 'runout' || order.some((i) => !s.players[i]!.stack)
  let best = -1
  for (const i of [...order.slice(first), ...order.slice(0, first)]) {
    const p = s.players[i]!
    if (p.shown) continue
    const score = s.board.length === 5 ? scoreOf(s, i) : 0
    // 有人全下时按惯例全部亮牌，边池才说得清
    if (!open && score < best) { events.push({ type: 'muck', seat: i }); continue }
    best = Math.max(best, score)
    p.shown = true
    events.push({ type: 'show', seat: i, cards: p.cards, name: s.board.length === 5 ? nameOf(score) : null, how })
  }
}

/** 界面演完这一串事件大约要多久（毫秒）：几个人全下时要逐个亮牌、连翻公共牌、逐池分筹码，得多等一会儿 */
function showTime(events: GameEvent[]): number {
  const runout = events.some((e) => e.how === 'runout'), cost: Record<string, number> = { collect: 500, refund: 450, street: runout ? 1550 : 850, show: 620, muck: 380, bust: 640, bounty: 1900 }
  return sum(events.map((e) => (e.type === 'act' ? (e.allin ? 1250 : 650) : e.type === 'win' ? (e.how === 'showdown' ? 2300 : 1400) : cost[e.type] ?? 0)))
}
// ---------------- 72 赏金 ----------------

/** 正好一张 7 一张 2，花色不管 */
export const isSevenDeuce = (cards: readonly string[]) => cards.length === 2 && cards.some((c) => c[1] === '7') && cards.some((c) => c[1] === '2')
/** 除了 seat，这一手发到牌的人各要付多少：一个大盲，不够就付全部 */
const dueOf = (s: HoldemState, seat: Seat) => s.players.map((p, i) => (i === seat || !p.dealt ? 0 : Math.min(s.big, p.stack)))
/** 我这手牌独得底池的话能多收多少赏金；没开房规、不是 72 都是 0 */
export const bountyOf = (s: HoldemState, seat: Seat) => (s.options.bounty && isSevenDeuce(s.players[seat]!.cards) ? sum(dueOf(s, seat)) : 0)
/** 池分完以后付赏金。别人都弃牌赢的也要亮出这手牌，不然没人知道凭什么收钱 */
function payBounty(s: HoldemState, pots: Pot[], events: GameEvent[]): Recap['bounty'] | null {
  const seat = pots[0]!.winners[0]!, p = s.players[seat]!
  if (pots.some((x) => x.winners.length > 1 || x.winners[0] !== seat) || !bountyOf(s, seat)) return null
  const paid = dueOf(s, seat), total = sum(paid)
  if (!p.shown) { p.shown = true; events.push({ type: 'show', seat, cards: p.cards, name: null, how: 'bounty' }) }
  s.players.forEach((q, i) => { q.stack += i === seat ? total : -paid[i]! })
  if (s.stats.bounty) s.stats.bounty = s.stats.bounty.map((v, i) => v + (i === seat ? total : -paid[i]!))
  events.push({ type: 'bounty', seat, paid, total, big: s.big })
  return { seat, paid }
}

/** 结算一手：分池、付赏金、记统计、判断出局与整场是否结束 */
function finish(s: HoldemState, how: Recap['how'], now: number, events: GameEvent[]) {
  if (how === 'showdown') reveal(s, events, 'showdown')
  const order = around(s, s.button), scores = s.players.map((p, i) => (how === 'showdown' && live(p) ? scoreOf(s, i) : 0)), won = s.players.map(() => 0)
  const pots = splitPots(s.players.map((p) => p.put), s.players.map(live)).map(({ amount, seats }): Pot => {
    const best = Math.max(...seats.map((i) => scores[i]!)), shares = shareOut(amount, seats.filter((i) => scores[i] === best), order)
    for (const { seat, gain } of shares) { won[seat]! += gain; s.players[seat]!.stack += gain }
    return { amount, seats, winners: shares.map((x) => x.seat), gains: shares.map((x) => x.gain) }
  })
  // 从最后的边池开始分，主池压轴
  for (let i = pots.length - 1; i >= 0; i--) events.push({ type: 'win', pot: i, pots: pots.length, how, ...pots[i]! })
  const back = events.find((e) => e.type === 'refund' && e.seat !== undefined), busted: Seat[] = [], bounty = payBounty(s, pots, events)
  s.players.forEach((p, i) => {
    p.put = p.bet = 0
    if (won[i]) { s.stats.won[i]!++; s.stats.top[i] = Math.max(s.stats.top[i]!, won[i]!) }
    if (!p.out && !p.stack) { p.out = true; busted.push(i); events.push({ type: 'bust', seat: i }) }
  })
  s.recap = {
    hand: s.hand, how, pots, won, net: s.players.map((p) => (p.dealt ? p.stack - p.from : 0)),
    names: s.players.map((p, i) => (p.shown && how === 'showdown' ? nameOf(scores[i]!) : null)), refund: back ? { seat: back.seat, amount: back.amount } : null, busted, ...(bounty ? { bounty } : {}),
  }
  s.turn = -1
  const last = alive(s).length === 1 || s.hand >= (s.options.hands || MAX_HANDS)
  if (s.bank) {
    s.bank.repaying = false
    for (const [i, p] of s.players.entries()) if (p.out || last) {
      s.bank.left[i] = 0
      s.bank.debt[i] = false
    }
  }
  s.phase = last ? 'over' : 'rest'
  s.restUntil = last ? 0 : now + showTime(events) + (how === 'fold' ? 3500 : 4500)
}

/** 两手之间还没点继续的真人；出局的人和 AI 不用等。没有真人在场时由第一个还在场的座位推进 */
export function waitingFor(s: HoldemState): Seat[] {
  const humans = alive(s).filter((i) => s.humans[i])
  return humans.length ? humans.filter((i) => !s.ready[i]) : [alive(s)[0]!]
}
/** 我（或亮了牌的人）眼下最好的牌型 */
export const handOf = (s: HoldemState, seat: Seat) => (s.players[seat]?.cards.length ? bestOf([...s.players[seat]!.cards, ...s.board]) : null)
