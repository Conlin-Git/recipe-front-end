/** 房产拍卖引擎：先轮流竞价买房，弃权的人拿走最便宜的一套；再同时暗选房产，按高低换支票。 */
import { rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, GameResult, Seat } from '../core/types'
import { openPicks, revealed, seal, submit, waiting } from '../shared/simultaneous'
import { think } from './ai'
import { canRedeem, midSale, ascending, biddersOf, buildDeck, CHEQUES, chequesOf, coinsFor, type ForsaleAction, type ForsaleOptions, type ForsaleState, halfOf, HOUSES, type Limit, lotsLeft, revealMs, seatsOf, SETTLE_MS, settleSale, topBid, totalOf } from './rules'

export type { ForsaleAction, ForsaleOptions, ForsaleState } from './rules'

const zeros = (n: number) => Array<number>(n).fill(0)
const patch = <T>(list: readonly T[], at: number, value: T): T[] => list.map((x, i) => (i === at ? value : x))

/** 从 seat 往后数，下一个还在 rest 里的座位 */
function following(seat: Seat, rest: readonly Seat[], n: number): Seat {
  let turn = (seat + 1) % n
  while (!rest.includes(turn)) turn = (turn + 1) % n
  return turn
}
/** 翻出下一轮的房产，由 first 先出价 */
function openLots(s: ForsaleState, round: number, first: Seat, events: GameEvent[]): ForsaleState {
  const n = s.houses.length, lots = ascending(s.houseDeck.slice(-n)), left = s.housesLeft - n
  events.push({ type: 'lots', round, lots, first })
  return { ...s, round, lots, houseDeck: s.houseDeck.slice(0, -n), housesLeft: left, takers: [], first, turn: first, bids: zeros(n), paid: zeros(n) }
}
/** 翻出下一轮的支票，全员开始暗选。wait 是限时之外多留的动画时间 */
function openCheques(s: ForsaleState, round: number, now: number, wait: number, events: GameEvent[]): ForsaleState {
  const n = s.houses.length, cheques = ascending(s.chequeDeck.slice(-n)), { limit } = s.options
  events.push({ type: 'cheques', round, cheques })
  return { ...s, round, cheques, chequeDeck: s.chequeDeck.slice(0, -n), chequesLeft: s.chequesLeft - n, picks: openPicks<number>(n), dueAt: limit ? now + limit * 1000 + wait : null }
}
/** seat 付 paid 枚，拿走场上最便宜的一套 */
function take(s: ForsaleState, seat: Seat, paid: number): ForsaleState {
  return {
    ...s, takers: [...s.takers, seat], bids: patch(s.bids, seat, 0), paid: patch(s.paid, seat, paid),
    coins: patch(s.coins, seat, s.coins[seat]! - paid), houses: patch(s.houses, seat, ascending([...s.houses[seat]!, lotsLeft(s)[0]!])),
  }
}
function pass(s: ForsaleState, seat: Seat, now: number, events: GameEvent[], voucher = false): ForsaleState {
  const bid = s.bids[seat]!, paid = Math.max(0, halfOf(bid) - Number(voucher)), n = s.houses.length
  events.push({ type: 'pass', seat, at: s.takers.length, house: lotsLeft(s)[0]!, bid, paid, back: bid - paid, ...(voucher ? { voucher } : {}) })
  let next = take(s, seat, paid)
  if (voucher) next.vouchers = patch(s.vouchers!, seat, false)
  const rest = biddersOf(next)
  if (rest.length > 1) return { ...next, turn: following(seat, rest, n) }
  // 只剩一人：付全额，拿走最好的一套，下一轮由他先手
  const winner = rest[0]!, full = next.bids[winner]!
  events.push({ type: 'win', seat: winner, at: next.takers.length, house: lotsLeft(next)[0]!, paid: full })
  next = take(next, winner, full)
  next = { ...next, last: { lots: next.lots, takers: next.takers, paid: next.paid } }
  if (next.housesLeft) return openLots(next, s.round + 1, winner, events)
  events.push({ type: 'stage' })
  return openCheques({ ...next, phase: 'sell', lots: [], takers: [], bids: zeros(n), paid: zeros(n), first: winner, turn: winner }, 1, now, SETTLE_MS + 2600, events)
}
/** 全员选好：齐翻、配对、发支票 */
function settle(s: ForsaleState, now: number, events: GameEvent[]): ForsaleState {
  const n = s.houses.length, rows = settleSale(s.picks.value as number[], s.cheques, midSale(s))
  events.push({ type: 'reveal', round: s.round, rows })
  const next: ForsaleState = {
    ...s, cheques: [], picks: openPicks<number>(n), dueAt: null,
    houses: s.houses.map((list, seat) => list.filter((house) => house !== s.picks.value[seat])),
    sales: s.sales.map((list, seat) => { const { house, cheque } = rows.find((row) => row.seat === seat)!; return [...list, { house, cheque }] }),
  }
  if (next.chequesLeft) return openCheques(next, s.round + 1, now, revealMs(n), events)
  events.push({ type: 'over' })
  return { ...next, phase: 'over' }
}

function finish(s: ForsaleState): GameResult | null {
  if (s.phase !== 'over') return null
  const scores = seatsOf(s).map((seat) => totalOf(s, seat)), top = Math.max(...scores)
  const tied = seatsOf(s).filter((seat) => scores[seat] === top), most = Math.max(...tied.map((seat) => s.coins[seat]!))
  const winners = tied.filter((seat) => s.coins[seat] === most)
  const reason = tied.length === 1 ? `支票加硬币共 ${top} 万，总资产最高` : winners.length === 1 ? `同为 ${top} 万，剩余硬币更多` : `同为 ${top} 万，剩余硬币也一样多，并列获胜`
  return { winners, scores, reason }
}

export const engine: GameEngine<ForsaleState, ForsaleAction, ForsaleOptions> = {
  defaultOptions: { limit: 0 },
  init(players, seed, options) {
    const n = players.length, rng = rngFrom(seed), limit = Number(options?.limit), start = coinsFor(n)
    const houseDeck = buildDeck(rng, HOUSES, n), chequeDeck = buildDeck(rng, CHEQUES, n)
    const blank: ForsaleState = {
      ...(options?.extVersion === 1 && options.xExitVoucher === true ? { vouchers: players.map(() => true) } : {}),
      options: { limit: limit === 30 || limit === 60 ? limit as Limit : 0,
        ...(options?.extVersion === 1 && (options.xMidSale === 2 || options.xMidSale === 3) ? { xMidSale: options.xMidSale } : {}) }, phase: 'buy', round: 1, start,
      coins: Array<number>(n).fill(start), houses: players.map(() => []), sales: players.map(() => []),
      houseDeck, housesLeft: houseDeck.length, chequeDeck, chequesLeft: chequeDeck.length,
      lots: [], takers: [], first: 0, turn: 0, bids: zeros(n), paid: zeros(n), last: null, cheques: [], picks: openPicks<number>(n, []), dueAt: null,
    }
    // 第一轮由谁先手也由种子决定，座位没有固定优势
    return openLots(blank, 1, Math.floor(rng() * n), [])
  },
  active: (s) => (s.phase === 'buy' ? [s.turn] : s.phase === 'sell' ? waiting(s.picks) : []),
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.houses.length) return '你不在这局里'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (action.type === 'bid' || action.type === 'pass') {
      if (s.phase !== 'buy') return '房产已经卖完，现在选一套换支票'
      if (s.takers.includes(seat)) return '你这一轮已经拿到房产，等下一轮'
      if (s.turn !== seat) return '还没轮到你'
      if (action.type === 'pass') {
        if (action.voucher !== undefined && typeof action.voucher !== 'boolean') return '请选择是否使用早退券'
        return action.voucher && !canRedeem(s, seat) ? '出过价且首位弃权才能使用早退券，每人一次' : null
      }
      const top = topBid(s), mine = s.coins[seat] ?? 0
      if (!Number.isInteger(action.amount)) return '出价要是整数枚硬币'
      if (action.amount <= top) return top ? `出价要高于 ${top} 枚` : '出价至少 1 枚'
      return action.amount > mine ? `你只有 ${mine} 枚硬币` : null
    }
    if (action.type === 'sell') {
      if (s.phase !== 'sell') return '房产还没买完，不能换支票'
      if (action.round !== s.round) return '那一轮已经揭晓，请重新选'
      if (!s.houses[seat]!.includes(action.house)) return '这套房产不在你手里'
      // 全员选好之前可以换；选好的人不在 active 里，但仍然可以提交
      return s.picks.value[seat] === action.house ? '已经选了这一套' : null
    }
    return '没有这个动作'
  },
  reduce(s, seat, action, ctx) {
    const events: GameEvent[] = []
    if (action.type === 'pass') return { state: pass(s, seat, ctx.now, events, action.voucher), events }
    if (action.type === 'bid') {
      events.push({ type: 'bid', seat, amount: action.amount, from: s.bids[seat]! })
      return { state: { ...s, bids: patch(s.bids, seat, action.amount), turn: following(seat, biddersOf(s), s.houses.length) }, events }
    }
    // 只说谁选好了、是不是改选，不说选了哪套
    events.push({ type: 'pick', seat, again: s.picks.done[seat]! })
    const next: ForsaleState = { ...s, picks: submit(s.picks, seat, action.house) }
    return { state: revealed(next.picks) ? settle(next, ctx.now, events) : next, events }
  },
  result: finish,
  ai: think,
  // 事件里只有已经公开的出价、付款和亮出来的牌，不需要 viewEvents
  view: (s, seat) => ({ ...s, coins: s.phase === 'over' ? s.coins : s.coins.map((c, i) => (i === seat ? c : null)), houseDeck: [], chequeDeck: [], picks: seal(s.picks, seat) }),
  // 硬币保密，对局中只显示公开的支票合计，终局再加上硬币
  score: (s, seat) => (s.phase === 'over' ? totalOf(s, seat) : chequesOf(s, seat)),
  deadline(s) {
    const seat = s.phase === 'sell' ? waiting(s.picks)[0] : undefined
    return s.dueAt === null || seat === undefined ? null : { at: s.dueAt, seat, action: { type: 'sell', house: s.houses[seat]![0]!, round: s.round } }
  },
}
