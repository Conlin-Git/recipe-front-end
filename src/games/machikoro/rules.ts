/** 规则里的纯计算：状态类型、单张收入、整轮结算。引擎、AI 与界面预告共用。 */
import type { Seat } from '../core/types'
import { CARD, CARDS, marksFor, type CardId, type MarkId } from './cards'

export interface Town { coins: number; cards: Partial<Record<CardId, number>>; marks: MarkId[] }
export interface Pile { card: CardId; left: number }
/** roll 掷骰；rolled 决定是否重掷 / 加点；tv 选收钱对象；trade 换建筑；buy 购买 */
export type Phase = 'roll' | 'rolled' | 'tv' | 'trade' | 'buy' | 'over'
/** 一笔收入。from 为 null 表示银行 */
export interface Income { seat: Seat; card: CardId; amount: number; from: Seat | null }
export interface MachiState {
  lastShop?: boolean
  localTrain?: boolean
  harbor: boolean
  towns: Town[]
  turn: Seat
  /** 已完成的回合数，用于兜底结束 */
  turns: number
  phase: Phase
  dice: number[]
  /** 港口加的点数 */
  plus: number
  rerolled: boolean
  /** 本回合两骰相同且有游乐场：结束后再来一回合 */
  again: boolean
  piles: Pile[]
  /** 港口扩展的可变供应牌堆；视图里清空，只看 deckLeft */
  deck: CardId[]
  deckLeft: number
  winner: Seat | null
  /** 房规「高低点市场」，只在港口扩展里有。旧存档里没有这一项，当作没开 */
  highlow?: boolean
}
export type MachiAction =
  | { type: 'roll'; dice: 1 | 2 }
  | { type: 'reroll' }
  | { type: 'keep'; plus: boolean }
  | { type: 'tv'; target: Seat }
  | { type: 'trade'; target: Seat; give: CardId; take: CardId }
  | { type: 'notrade' }
  | { type: 'buy'; card: CardId }
  | { type: 'build'; mark: MarkId }
  | { type: 'pass' }
export interface MachiOptions { extVersion?: 1; xLastShop?: boolean; xLocalTrain?: boolean; harbor: boolean; /** 高低点市场 */ highlow: boolean }

export function priceOf(s: MachiState | undefined, card: CardId) {
  const { color, cost } = CARD[card]
  const reduce = s?.localTrain && s.phase === 'buy' && s.dice.length === 1 && s.dice[0]! <= 2 && has(s.towns[s.turn]!, 'station') && (color === 'blue' || color === 'green')
  return reduce ? Math.max(1, cost - 1) : cost
}
export const refundOf = (s: MachiState | undefined, card: CardId) => s?.lastShop && CARD[card].color !== 'purple' && s.piles.some(p => p.card === card && p.left === 1) ? 1 : 0
export const count = (t: Town, id: CardId) => t.cards[id] ?? 0
export const has = (t: Town, id: MarkId) => t.marks.includes(id)
export const total = (s: Pick<MachiState, 'dice' | 'plus'>) => s.dice.reduce((a, b) => a + b, 0) + s.plus
const icons = (t: Town, ...list: string[]) => CARDS.reduce((sum, c) => sum + (list.includes(c.icon) ? count(t, c.id) : 0), 0)
export const canPlus = (s: MachiState) => s.dice.length === 2 && total(s) >= 10 && has(s.towns[s.turn]!, 'harbor')
export const canReroll = (s: MachiState) => !s.rerolled && has(s.towns[s.turn]!, 'radio')
export const goal = (s: Pick<MachiState, 'harbor'>) => marksFor(s.harbor)

/** 单张建筑一次能拿多少（不考虑对方付不付得起）。电视台、商业中心、体育场等紫卡在 settle 里处理。 */
export function yieldOf(town: Town, id: CardId, tuna = 7): number {
  const mall = has(town, 'mall') ? 1 : 0
  switch (id) {
    case 'wheat': case 'ranch': case 'garden': case 'forest': return 1
    case 'bakery': return 1 + mall
    case 'store': return 3 + mall
    case 'cafe': case 'pizza': case 'burger': return 1 + mall
    case 'family': return 2 + mall
    case 'sushi': return has(town, 'harbor') ? 3 + mall : 0
    // 有购物中心时每座花园按 2 块算
    case 'florist': return count(town, 'garden') * (1 + mall)
    case 'cheese': return icons(town, 'cow') * 3
    case 'furniture': return icons(town, 'gear') * 3
    case 'market': return icons(town, 'wheat') * 2
    case 'warehouse': return icons(town, 'cup') * 2
    case 'mine': return 5
    case 'orchard': return 3
    case 'mackerel': return has(town, 'harbor') ? 3 : 0
    case 'tuna': return has(town, 'harbor') ? tuna : 0
    default: return 0
  }
}

/** 按红 → 蓝 → 绿 → 紫结算（不含需要选目标的电视台、商业中心）。纯计算，界面预告与 AI 也用它。 */
export function settle(towns: Town[], turn: Seat, sum: number, tuna = 7): { coins: number[]; steps: Income[] } {
  const n = towns.length
  const coins = towns.map((t) => t.coins)
  const steps: Income[] = []
  const hits = (color: string) => CARDS.filter((c) => c.color === color && sum >= c.lo && sum <= c.hi)
  const give = (seat: Seat, card: CardId, want: number, from: Seat | null) => {
    const amount = from === null ? want : Math.min(want, coins[from]!)
    if (amount <= 0) return
    coins[seat]! += amount
    if (from !== null) coins[from]! -= amount
    steps.push({ seat, card, amount, from })
  }
  // 红：从掷骰者的上家开始逆时针收，钱不够时后面的人就收不到
  for (let k = 1; k < n; k++) {
    const seat = (turn - k + n) % n
    for (const c of hits('red')) give(seat, c.id, count(towns[seat]!, c.id) * yieldOf(towns[seat]!, c.id), turn)
  }
  for (const c of hits('blue')) for (let k = 0; k < n; k++) { const seat = (turn + k) % n; give(seat, c.id, count(towns[seat]!, c.id) * yieldOf(towns[seat]!, c.id, tuna), null) }
  const me = towns[turn]!
  for (const c of hits('green')) give(turn, c.id, count(me, c.id) * yieldOf(me, c.id), null)
  for (const c of hits('purple')) {
    if (!count(me, c.id)) continue
    for (let k = 1; k < n; k++) {
      const seat = (turn + k) % n
      if (c.id === 'stadium') give(turn, c.id, 2, seat)
      if (c.id === 'publisher') give(turn, c.id, icons(towns[seat]!, 'cup', 'bread'), seat)
      if (c.id === 'tax' && coins[seat]! >= 10) give(turn, c.id, Math.floor(coins[seat]! / 2), seat)
    }
  }
  return { coins, steps }
}

export const minor = (id: CardId) => CARD[id].color !== 'purple'
