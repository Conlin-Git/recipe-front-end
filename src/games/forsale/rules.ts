/** 房产拍卖的规则与公开信息推算：纯函数，引擎、AI、界面、解说共用。 */
import { shuffle } from '../core/rng'
import type { Seat } from '../core/types'
import type { Picks } from '../shared/simultaneous'

export const HOUSES: readonly number[] = Array.from({ length: 30 }, (_, i) => i + 1)
/** 0、2、3……15 万，各两张 */
export const CHEQUES: readonly number[] = [0, ...Array.from({ length: 14 }, (_, i) => i + 2)].flatMap((v) => [v, v])
/** 房产和支票各随机移除几张 */
export const removedOf = (players: number) => (players === 3 ? 6 : players === 4 ? 2 : 0)
export const coinsFor = (players: number) => (players <= 4 ? 18 : 14)
/** 买房、卖房各打几轮 */
export const roundsOf = (players: number) => (HOUSES.length - removedOf(players)) / players
/** 弃权要付出当前出价的一半，向上取整；没出过价就是 0 */
export const halfOf = (bid: number) => Math.ceil(bid / 2)

export type Limit = 0 | 30 | 60
export interface ForsaleOptions { limit: Limit; extVersion?: 1; xExitVoucher?: boolean; xMidSale?: 0 | 2 | 3 }
/** round 写明是第几轮选的：网络慢时，上一轮改选的请求不会被当成下一轮的选择 */
export type ForsaleAction = { type: 'bid'; amount: number } | { type: 'pass'; voucher?: boolean } | { type: 'sell'; house: number; round: number }
export interface Sale { house: number; cheque: number }

export interface ForsaleState {
  vouchers?: boolean[]
  options: ForsaleOptions
  phase: 'buy' | 'sell' | 'over'
  /** 本阶段第几轮，从 1 开始 */
  round: number
  /** 每人起始硬币 */
  start: number
  /** 按座位：还剩多少硬币，桌上没付出去的出价也算在内。别人的为 null，终局公开 */
  coins: Array<number | null>
  /** 按座位：手里的房产，从小到大，公开 */
  houses: number[][]
  /** 按座位：卖掉的房产和换到的支票，按轮次排列，公开 */
  sales: Sale[][]
  /** 还没翻开的房产和支票；脱敏后为空，只看剩余张数 */
  houseDeck: number[]
  housesLeft: number
  chequeDeck: number[]
  chequesLeft: number

  // ---- 买房 ----
  /** 本轮翻出的房产，从小到大。前 takers.length 套已经被拿走 */
  lots: number[]
  /** 依次弃权拿走房产的座位 */
  takers: Seat[]
  first: Seat
  turn: Seat
  /** 按座位：桌上的出价，弃权后归零 */
  bids: number[]
  /** 按座位：本轮已经付掉的硬币 */
  paid: number[]
  /** 上一轮买房的结果 */
  last: { lots: number[]; takers: Seat[]; paid: number[] } | null

  // ---- 卖房 ----
  /** 本轮支票，从小到大 */
  cheques: number[]
  picks: Picks<number>
  /** 限时局：这一轮最晚什么时候选好；不限时为 null */
  dueAt: number | null
}

export const seatsOf = (s: ForsaleState): Seat[] => s.houses.map((_, seat) => seat)
export const ascending = (list: readonly number[]) => [...list].sort((a, b) => a - b)
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
/** 还没翻开的牌：洗好后随机抽掉不用的 */
export const buildDeck = (rng: () => number, cards: readonly number[], players: number) => shuffle(rng, cards).slice(removedOf(players))

/** 还在竞价的座位 */
export const biddersOf = (s: ForsaleState): Seat[] => seatsOf(s).filter((seat) => !s.takers.includes(seat))
export const topBid = (s: ForsaleState) => Math.max(...s.bids)
/** 出价最高的人；还没人出价时为 null */
export const leaderOf = (s: ForsaleState): Seat | null => { const top = topBid(s); return top ? s.bids.indexOf(top) : null }
/** 场上还没被拿走的房产，从小到大 */
export const lotsLeft = (s: ForsaleState) => s.lots.slice(s.takers.length)
export const chequesOf = (s: ForsaleState, seat: Seat) => sum(s.sales[seat]!.map((sale) => sale.cheque))
export const totalOf = (s: ForsaleState, seat: Seat) => chequesOf(s, seat) + (s.coins[seat] ?? 0)
export const canRedeem = (s: ForsaleState, seat: Seat) => !!s.vouchers?.[seat] && s.phase === 'buy' && s.takers.length === 0 && s.bids[seat]! > 0
export const midSale = (s: ForsaleState, round = s.round) => !!s.options.xMidSale && round % s.options.xMidSale === 0
export function closest(list: readonly number[]): number {
  return list.reduce((a, b) => Math.abs(b - 15) < Math.abs(a - 15) || (Math.abs(b - 15) === Math.abs(a - 15) && b > a) ? b : a)
}
function orderRows<T extends { house: number }>(rows: T[], mid: boolean): T[] {
  const best = mid && rows.length ? closest(rows.map(r => r.house)) : -1
  return rows.sort((a, b) => Number(b.house === best) - Number(a.house === best) || b.house - a.house)
}
/** 上一轮卖房的结果，从高到低；刚进入卖房阶段时为空 */
export function lastSales(s: ForsaleState): Array<Sale & { seat: Seat }> {
  const round = Math.min(...s.sales.map((list) => list.length))
  return round ? orderRows(s.sales.map((list, seat) => ({ seat, ...list[round - 1]! })), midSale(s, round)) : []
}
/** 房产从高到低，依次领走从高到低的支票 */
export function settleSale(houses: readonly number[], cheques: readonly number[], mid = false): Array<Sale & { seat: Seat }> {
  const pay = ascending(cheques).reverse()
  return orderRows(houses.map((house, seat) => ({ seat, house })), mid).map((row, i) => ({ ...row, cheque: pay[i]! }))
}
/** 还没露过面的支票：全部支票减去已经兑走的和场上的。被移除的也混在里面，谁都分不出来 */
export function unseenCheques(s: ForsaleState): number[] {
  const rest = [...CHEQUES]
  for (const v of [...s.sales.flat().map((sale) => sale.cheque), ...s.cheques]) rest.splice(rest.indexOf(v), 1)
  return rest
}

/** 揭晓动画的大致时长：限时要等它放完才开始数，AI 也等它放完再出手 */
export const revealMs = (players: number) => 2700 + players * 510
/** 一轮买房收尾（最后一人弃权、赢家拿房）的动画时长 */
export const SETTLE_MS = 2500
