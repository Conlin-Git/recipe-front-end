/** 状态定义与只读的规则判断：引擎、AI、界面共用。 */
import type { Seat } from '../core/types'
import { BOARD, GROUPS, isLot, lotAt, LOTS, STATION, UTILITY } from './data'

export const START_CASH = 1500, SALARY = 200, BAIL = 50, HOTEL = 5, MIN_RAISE = 10
/** 每回合最多主动发起几次交易 */
export const MAX_OFFERS = 3
/** 选「不限回合」时的兜底，保证对局一定能结束 */
export const HARD_CAP = 300

export type Phase = 'roll' | 'buy' | 'auction' | 'debt' | 'trade' | 'claim' | 'end' | 'over'
export interface PlayerState {
  cash: number
  pos: number
  /** 0 为自由；1–3 为正在狱中的第几个回合 */
  jail: number
  /** 持有的出狱卡来自哪副牌（0 机会、1 命运） */
  pardons: number[]
  out: boolean
  offers: number
  /** 最近被拒绝的提议，AI 用来避免反复打扰 */
  refused: Array<{ to: Seat; want: string; round: number }>
}
export interface Bundle { lots: number[]; cash: number; pardons: number }
export interface Debt { from: Seat; to: Seat | null; amount: number; why: string }
export interface Auction { signed?: Seat; at: number; bid: number; bidder: Seat | null; queue: Seat[] }
export interface Trade { from: Seat; to: Seat; give: Bundle; want: Bundle; back: Phase }
export interface MonopolyState {
  renewal?: { first: number; amount: number; paidRound: number }
  signatures?: boolean[]
  players: PlayerState[]
  owner: Array<Seat | null>
  /** 1–4 为房屋数，5 为酒店 */
  houses: number[]
  mortgaged: boolean[]
  bank: { houses: number; hotels: number }
  start: Seat
  turn: Seat
  round: number
  /** 回合上限，0 为不限 */
  cap: number
  auctions: boolean
  phase: Phase
  dice: [number, number] | null
  doubles: number
  /** 掷出双数，本次结算后还能再掷 */
  again: boolean
  forSale: number | null
  /** 出狱罚款付清后要走的步数 */
  walk: number
  debts: Debt[]
  auction: Auction | null
  trade: Trade | null
  // 下面三项是后加的，更新前开始的对局里没有
  /** 刚接手、还没处理的抵押地：立即赎回，或只付利息 */
  claims?: Array<{ seat: Seat; at: number }>
  /** 欠银行破产后等着逐块拍卖的地 */
  estate?: number[]
  /** 交易后要先处理抵押地时，记下处理完回到哪个阶段 */
  back?: Phase | null
  /** 牌堆顺序，只有房主持有；下发时清空，用 left 表示剩余张数 */
  piles: [number[], number[]]
  left: [number, number]
  /** 文案里的 @n 由界面替换成座位 n 的名字 */
  log: Array<{ seat: Seat | null; text: string }>
  winners: Seat[] | null
  reason: string
}
export type MonopolyAction =
  | { type: 'roll' } | { type: 'bail' } | { type: 'pardon' } | { type: 'buy' } | { type: 'decline' } | { type: 'bid'; amount: number; sign?: boolean } | { type: 'pass' }
  | { type: 'build' | 'sell' | 'mortgage' | 'redeem'; at: number } | { type: 'offer'; to: Seat; give: Bundle; want: Bundle }
  | { type: 'accept' } | { type: 'reject' } | { type: 'hold' } | { type: 'bankrupt' } | { type: 'end' }

export const alive = (s: MonopolyState) => s.players.flatMap((p, seat) => (p.out ? [] : [seat]))
export const ownedBy = (s: MonopolyState, seat: Seat) => LOTS.filter((at) => s.owner[at] === seat)
export const groupOf = (at: number) => GROUPS[lotAt(at).group]!
export const hasSet = (s: MonopolyState, at: number) => { const seat = s.owner[at]; return seat !== null && groupOf(at).every((i) => s.owner[i] === seat) }
export const mortgageValue = (at: number) => lotAt(at).price / 2
/** 抵押额的 10%，向上取整 */
export const interestOf = (at: number) => Math.ceil(mortgageValue(at) / 10)
export const redeemCost = (at: number) => mortgageValue(at) + interestOf(at)
/** 接手这些地要立刻付给银行的利息，没抵押的不算 */
export const takeoverFee = (s: MonopolyState, lots: number[]) => lots.reduce((sum, at) => sum + (s.mortgaged[at] ? interestOf(at) : 0), 0)
/** 该玩家接手后还没处理的抵押地 */
export const claimsOf = (s: MonopolyState, seat: Seat) => (s.claims ?? []).flatMap((c) => (c.seat === seat ? [c.at] : []))
export const claimant = (s: MonopolyState) => (s.phase === 'claim' ? s.claims![0]!.seat : null)

/** boost：抽牌移动到车站 / 公用事业时的特殊租金 */
export function rentOf(s: MonopolyState, at: number, dice: number, boost = false): number {
  const lot = lotAt(at), seat = s.owner[at]
  if (seat === null || seat === undefined || s.mortgaged[at]) return 0
  const count = groupOf(at).filter((i) => s.owner[i] === seat).length
  if (lot.group === STATION) return lot.rent[count - 1]! * (boost ? 2 : 1)
  if (lot.group === UTILITY) return dice * (boost ? 10 : lot.rent[count - 1]!)
  const level = s.houses[at]!
  return level ? lot.rent[level]! : lot.rent[0]! * (hasSet(s, at) ? 2 : 1)
}
/** 总资产：现金 + 地价（抵押中按一半）+ 建筑造价 */
export function netWorth(s: MonopolyState, seat: Seat): number {
  return ownedBy(s, seat).reduce((sum, at) => sum + (s.mortgaged[at] ? mortgageValue(at) : lotAt(at).price) + s.houses[at]! * lotAt(at).house, s.players[seat]!.cash)
}
/** 变卖全部建筑并抵押全部地产后最多能拿出的现金 */
export function liquid(s: MonopolyState, seat: Seat): number {
  return ownedBy(s, seat).reduce((sum, at) => sum + (s.mortgaged[at] ? 0 : mortgageValue(at)) + (s.houses[at]! * lotAt(at).house) / 2, s.players[seat]!.cash)
}
/** 酒店拆掉后剩几栋房。银行房子不够时直接拆到够为止 */
export const levelAfterSale = (s: MonopolyState, at: number) => (s.houses[at] === HOTEL ? Math.min(4, s.bank.houses) : s.houses[at]! - 1)
export const debtor = (s: MonopolyState) => (s.phase === 'debt' ? s.debts[0]!.from : null)
export const renewalGroup = (s: MonopolyState) => s.renewal ? (s.renewal.first + s.round - 1) % STATION : -1
export const renewalRefund = (s: MonopolyState, at: number) => s.renewal && s.renewal.paidRound !== s.round && lotAt(at).group === renewalGroup(s) && s.houses[at]! < HOTEL - 1 ? s.renewal.amount : 0
export const canSign = (s: MonopolyState, seat: Seat) => !!s.signatures?.[seat] && s.phase === 'auction' && s.auction?.bidder === null && s.auction.queue[0] === seat
export const signRefund = (bid: number) => Math.min(40, Math.floor(bid / 4))
export const minBid = (a: Auction) => a.bid + MIN_RAISE

const own = (s: MonopolyState, seat: Seat, at: number) => Number.isInteger(at) && isLot(BOARD[at]) && s.owner[at] === seat
export function buildProblem(s: MonopolyState, seat: Seat, at: number): string | null {
  if (!own(s, seat, at)) return '这不是你的地'
  const lot = lotAt(at), group = groupOf(at)
  if (lot.kind !== 'lot') return '车站和公用事业不能盖房'
  if (!hasSet(s, at)) return '集齐同色地块才能盖房'
  if (group.some((i) => s.mortgaged[i])) return '同色地块里有抵押中的，先赎回'
  if (s.houses[at] === HOTEL) return '已经是酒店了'
  if (group.some((i) => s.houses[i]! < s.houses[at]!)) return '要均衡盖房，先盖同色里更矮的'
  if (s.houses[at] === 4 ? !s.bank.hotels : !s.bank.houses) return s.houses[at] === 4 ? '银行没有酒店了' : '银行没有房子了'
  return s.players[seat]!.cash < lot.house ? '现金不够' : null
}
export function sellProblem(s: MonopolyState, seat: Seat, at: number): string | null {
  if (!own(s, seat, at)) return '这不是你的地'
  if (!s.houses[at]) return '这里没有房子'
  return groupOf(at).some((i) => s.houses[i]! > s.houses[at]!) ? '要均衡拆房，先拆同色里更高的' : null
}
export function mortgageProblem(s: MonopolyState, seat: Seat, at: number): string | null {
  if (!own(s, seat, at)) return '这不是你的地'
  if (s.mortgaged[at]) return '已经抵押了'
  return groupOf(at).some((i) => s.houses[i]) ? '同色地块上还有房子，先拆掉' : null
}
export function redeemProblem(s: MonopolyState, seat: Seat, at: number): string | null {
  if (!own(s, seat, at)) return '这不是你的地'
  if (!s.mortgaged[at]) return '没有抵押'
  return s.players[seat]!.cash < redeemCost(at) ? '现金不够' : null
}
/** 能不能拿出来交易：整组都没有房子才行 */
export const tradable = (s: MonopolyState, seat: Seat, at: number) => own(s, seat, at) && groupOf(at).every((i) => !s.houses[i])

function bundleProblem(s: MonopolyState, seat: Seat, b: Bundle): string | null {
  const p = s.players[seat]!
  if (!b || typeof b !== 'object' || !Array.isArray(b.lots) || !Number.isInteger(b.cash) || !Number.isInteger(b.pardons) || b.cash < 0 || b.pardons < 0) return '交易内容格式不对'
  if (new Set(b.lots).size !== b.lots.length || b.lots.some((at) => !own(s, seat, at))) return '交易里有不属于对应玩家的地'
  if (b.lots.some((at) => !tradable(s, seat, at))) return '同色地块上有房子时不能交易'
  if (b.cash > p.cash) return '现金不够'
  if (b.pardons > p.pardons.length) return '出狱卡不够'
  return b.lots.length || b.cash || b.pardons ? null : '双方都要拿出东西'
}
export function tradeProblem(s: MonopolyState, from: Seat, to: Seat, give: Bundle, want: Bundle): string | null {
  if (!Number.isInteger(to) || !s.players[to] || s.players[to]!.out || to === from) return '选一位还在场的玩家'
  const problem = bundleProblem(s, from, give) ?? bundleProblem(s, to, want)
  if (problem) return problem
  if (give.cash && want.cash) return '现金只需要一方出'
  const mine = takeoverFee(s, want.lots), theirs = takeoverFee(s, give.lots)
  if (s.players[from]!.cash - give.cash + want.cash < mine) return `你的现金不够付接手抵押地的利息 ${mine} 元`
  return s.players[to]!.cash - want.cash + give.cash < theirs ? `对方现金不够付接手抵押地的利息 ${theirs} 元` : null
}
export const canManage = (s: MonopolyState, seat: Seat) => seat === s.turn && (s.phase === 'roll' || s.phase === 'end')
/** 变卖与抵押在需要筹钱时也能做 */
export const canRaise = (s: MonopolyState, seat: Seat) => canManage(s, seat) || (seat === s.turn && s.phase === 'buy') || debtor(s) === seat || claimant(s) === seat
/** 处理接手的抵押地时，只能赎回刚接手的那几块 */
export const canRedeem = (s: MonopolyState, seat: Seat, at: number) => canManage(s, seat) || (claimant(s) === seat && claimsOf(s, seat).includes(at))
export const canOffer = (s: MonopolyState, seat: Seat) => seat === s.turn && (canManage(s, seat) || debtor(s) === seat) && s.players[seat]!.offers < MAX_OFFERS
