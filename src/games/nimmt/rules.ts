/** 谁是牛头王：牌、行与状态的定义，纯数据与纯函数。 */
import { shuffle } from '../core/rng'
import type { Seat } from '../core/types'
import { openPicks, type Picks } from '../shared/simultaneous'

export const TOP = 104
export const HAND = 10
export const ROWS = 4
/** 一行最多放 5 张，接上第 6 张就要吃掉前 5 张 */
export const FULL = 5

export interface NimmtOptions {
  /** 一局打完时，有人累计到这么多牛头就整场结束；0 表示只打一局 */
  limit: number
  /** 精简牌库：只用 1 到 人数 × 10 + 4 */
  lean: boolean
  /** 两头接：比行首小的牌也能接在左边。没开就没有这一项 */
  both?: boolean
  extVersion?: 1
  xNarrowRow?: boolean
  xMarketTrick?: 0 | 3 | 5
}
export interface Shown { seat: Seat; card: number }
export interface Placed extends Shown { row: number; heads: number; /** 接在左边 */ left?: boolean }
export interface NimmtState {
  options: NimmtOptions
  /** pick：全员暗选；row：queue 第一位的牌比四行都小，等他选行；over：整场结束 */
  phase: 'pick' | 'row' | 'over'
  round: number
  /** 本局第几张，1 到 10 */
  trick: number
  rows: number[][]
  hands: number[][]
  picks: Picks<number>
  /** 已经亮出、还没接上的牌，从小到大 */
  queue: Shown[]
  /** 本局公开出现过的牌：开局翻的 4 张加上所有亮过的 */
  seen: number[]
  /** 每局每人吃到的牛头，最后一项是正在打的这局 */
  rounds: number[][]
  /** 最近一轮的接牌结果 */
  last: Placed[]
}
export type NimmtAction = { type: 'play'; card: number } | { type: 'row'; row: number }

export const headsOf = (card: number) => (card === 55 ? 7 : card % 11 === 0 ? 5 : card % 10 === 0 ? 3 : card % 5 === 0 ? 2 : 1)
export const sumHeads = (cards: readonly number[]) => cards.reduce((sum, card) => sum + headsOf(card), 0)
export const endOf = (row: readonly number[]) => row[row.length - 1]!
export const poolSize = (players: number, lean: boolean) => (lean ? players * HAND + ROWS : TOP)
export const playersOf = (s: NimmtState) => s.hands.length

/** 接到末尾比它小、又最接近的那一行；比四行末尾都小时返回 -1 */
export function rowFor(rows: readonly (readonly number[])[], card: number): number {
  let best = -1
  rows.forEach((row, i) => { if (endOf(row) < card && (best < 0 || endOf(row) > endOf(rows[best]!))) best = i })
  return best
}
/** 接到哪一行、哪一头。两头接时比行尾大接右边、比行首小接左边，取差得最少的，一样时右边优先；哪头都接不上时 row 为 -1 */
export function spotFor(rows: readonly (readonly number[])[], card: number, both = false): { row: number; left: boolean } {
  const row = rowFor(rows, card)
  if (!both) return { row, left: false }
  let best = { row, left: false }, gap = row < 0 ? Infinity : card - endOf(rows[row]!)
  rows.forEach((line, i) => { const d = line[0]! - card; if (d > 0 && d < gap) { gap = d; best = { row: i, left: true } } })
  return best
}
/** 现在就接的话会怎样：接到哪行、是第几张、要吃几个牛头；left 是接在左边。row 为 -1 时要自己选一行 */
export const narrowRow = (s: NimmtState) => s.options.xNarrowRow ? (s.round - 1) % ROWS : -1
export const capacity = (s: NimmtState, i: number) => narrowRow(s) === i ? FULL - 1 : FULL
export const reverseTrick = (s: NimmtState, trick = s.trick) => !!s.options.xMarketTrick && trick % s.options.xMarketTrick === 0
export function forecast(rows: readonly (readonly number[])[], card: number, both = false, narrow = -1): { row: number; nth: number; heads: number; left?: boolean } {
  const { row, left } = spotFor(rows, card, both), side = left ? { left } : {}
  if (row < 0) return { row, nth: 1, heads: Math.min(...rows.map(sumHeads)) }
  const nth = rows[row]!.length + 1
  return { row, nth, heads: nth > (row === narrow ? FULL - 1 : FULL) ? sumHeads(rows[row]!) : 0, ...side }
}
/** 牛头最少的行；一样少时取张数多的，把长行清掉 */
export function cheapest(rows: readonly (readonly number[])[]): number {
  return rows.map((row, i) => ({ i, heads: sumHeads(row), size: row.length })).sort((a, b) => a.heads - b.heads || b.size - a.size || a.i - b.i)[0]!.i
}
export const totalsOf = (s: Pick<NimmtState, 'rounds' | 'hands'>): number[] => s.hands.map((_, seat) => s.rounds.reduce((sum, round) => sum + round[seat]!, 0))
/** 本局没有发出来、谁也看不到的牌数 */
export const asideOf = (s: NimmtState) => poolSize(playersOf(s), s.options.lean) - playersOf(s) * HAND - ROWS

const ascending = (a: number, b: number) => a - b
/** 发一局：每人 10 张，四行各翻一张。四行按数字从小到大摆，方便找 */
export function deal(players: number, lean: boolean, rng: () => number): Pick<NimmtState, 'hands' | 'rows' | 'seen' | 'picks' | 'queue' | 'last' | 'phase' | 'trick'> {
  const deck = shuffle(rng, Array.from({ length: poolSize(players, lean) }, (_, i) => i + 1))
  const hands = Array.from({ length: players }, (_, seat) => deck.slice(seat * HAND, (seat + 1) * HAND).sort(ascending))
  const open = deck.slice(players * HAND, players * HAND + ROWS).sort(ascending)
  return { hands, rows: open.map((card) => [card]), seen: open, picks: openPicks<number>(players), queue: [], last: [], phase: 'pick', trick: 1 }
}
