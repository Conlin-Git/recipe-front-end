/** 状态、动作与纯计算：引擎、AI、界面共用。 */
import type { Seat } from '../core/types'
import { type Card, cardOf, GOLD, NOBLE_POINTS } from './cards'

export const HAND_LIMIT = 10
export const RESERVE_LIMIT = 3
export const GOAL = 15

export interface Reserved {
  /** 他人从牌堆顶暗保留的牌在视图里为 null */
  id: string | null
  level: number
  /** 从牌堆顶保留，只有本人知道内容 */
  secret: boolean
}
export interface SplendorPlayer {
  commission?: number
  selfBought?: number
  /** 五色筹码 + 黄金 */
  gems: number[]
  cards: string[]
  reserved: Reserved[]
  nobles: string[]
}
export interface SplendorState {
  showcase?: boolean
  players: SplendorPlayer[]
  bank: number[]
  /** 三级牌堆，末尾为堆顶；视图里始终为空数组，张数看 left */
  decks: string[][]
  left: number[]
  table: Array<Array<string | null>>
  nobles: string[]
  start: Seat
  turn: Seat
  round: number
  phase: 'main' | 'discard' | 'noble'
  /** 同时满足多位贵族时可选的几位 */
  choice: string[]
  /** 已有人到 15 分，打完本轮结束 */
  final: boolean
  over: boolean
  /** 距离上次买卡的回合数 */
  idle: number
  passes: number
}
export type SplendorAction =
  | { type: 'take'; colors: number[] }
  | { type: 'reserve'; card: string }
  | { type: 'reserve'; level: number }
  | { type: 'buy'; card: string; showcase?: boolean }
  | { type: 'discard'; gems: number[] }
  | { type: 'noble'; id: string }
  | { type: 'pass' }

export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
/** 五色折扣 */
export function bonusOf(p: Pick<SplendorPlayer, 'cards'>): number[] {
  const out = [0, 0, 0, 0, 0]
  for (const id of p.cards) out[cardOf(id).color]!++
  return out
}
export const showcaseSlot = (s: SplendorState) => s.showcase ? (s.round - 1) % 4 : -1
export const inShowcase = (s: SplendorState, card: string) => !!s.showcase && s.table.some(row => row[showcaseSlot(s)] === card)
export const commissionPoint = (p: Pick<SplendorPlayer, 'commission' | 'selfBought'>) => p.commission && (p.selfBought ?? 0) >= p.commission ? 1 : 0
export const pointsOf = (p: Pick<SplendorPlayer, 'cards' | 'nobles' | 'commission' | 'selfBought'>) => commissionPoint(p) + sum(p.cards.map((id) => cardOf(id).points)) + p.nobles.length * NOBLE_POINTS

export interface Quote {
  ok: boolean
  /** 实际支付，黄金只补不足，所以天然最省黄金 */
  pay: number[]
  /** 用完同色筹码后每色还差几颗（未计黄金） */
  short: number[]
  /** 计入黄金后总共还差几颗 */
  gap: number
}
export function quote(gems: readonly number[], bonus: readonly number[], card: Card): Quote {
  const pay = [0, 0, 0, 0, 0, 0], short = [0, 0, 0, 0, 0]
  for (let c = 0; c < 5; c++) {
    const need = Math.max(0, card.cost[c]! - bonus[c]!)
    pay[c] = Math.min(need, gems[c]!)
    short[c] = need - pay[c]!
  }
  const missing = sum(short)
  pay[GOLD] = Math.min(missing, gems[GOLD]!)
  return { ok: missing <= gems[GOLD]!, pay, short, gap: Math.max(0, missing - gems[GOLD]!) }
}
/** 实付宝石先回银行，所以缺货时也可能购后有货。 */
export function canClaim(s: SplendorState, seat: Seat, id: string): boolean {
  if (!inShowcase(s, id)) return false
  const card = cardOf(id), p = s.players[seat]!, bill = quote(p.gems, bonusOf(p), card)
  return bill.ok && s.bank[card.color]! + bill.pay[card.color]! > 0
}
/** 本回合应拿几种不同颜色：平时 3，银行不够时有几种拿几种 */
export const takeCount = (bank: readonly number[]) => Math.min(3, bank.slice(0, 5).filter(Boolean).length)
