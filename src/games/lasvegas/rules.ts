/** 拉斯维加斯：常量、状态类型与结算规则。金额单位一律是「万」。 */
import type { Seat } from '../core/types'

export const ROUNDS = 4
export const CASINOS = 6
/** 每人每轮的专属骰子 */
export const DICE = 8
/** 每座赌场开局翻到不少于这个数为止 */
export const MIN_POT = 5
/** [面额, 张数]，合计 54 张 */
export const BILLS: ReadonlyArray<readonly [number, number]> = [[1, 6], [2, 8], [3, 8], [4, 6], [5, 6], [6, 5], [7, 5], [8, 5], [9, 5]]
export const BILL_COUNT = 54
/** 筹码跳过（皇家版规则）：开局每人几枚，终局每枚折几万 */
export const CHIPS = 2
export const CHIP_VALUE = 1

/** 大骰子押下去、比数量时顶几颗 */
export const BIG_WORTH = 2

export type LvOptions = { neutral: boolean; chips: boolean; big: boolean }
export type LvAction = { type: 'roll' } | { type: 'place'; face: number } | { type: 'pass' }

export interface CasinoState {
  /** 面额从大到小 */
  bills: number[]
  /** 各方押在这里的骰子数，下标 0…n-1 是座位，最后一位是中立方。大骰子算 2 颗 */
  dice: number[]
  /** 大骰子押在这里的座位；没开这条房规时没有这一项 */
  big?: Seat[]
}
/** own 按实际颗数算，已经包含大骰子；big 是大骰子在不在里面，没开这条房规时没有这一项 */
export interface Hand { own: number; neutral: number; big?: boolean }
export interface Payout { party: number; bill: number }
export interface CasinoResult extends CasinoState {
  /** 同数抵消出局的各方 */
  tied: number[]
  /** 按面额从大到小，谁拿走哪张 */
  pays: Payout[]
  /** 没人拿、放回牌堆底的 */
  back: number[]
}
export interface LvState {
  n: number
  /** 每人每轮领到的搅局骰，0 表示这局不用 */
  neutral: number
  /** 1…4 */
  round: number
  first: Seat
  turn: Seat
  phase: 'roll' | 'place' | 'over'
  /** 下标 0 是牌堆顶；下发给玩家的视图里是空数组 */
  deck: number[]
  deckLeft: number
  /** 中立方赢走后弃掉的钞票 */
  discard: number[]
  casinos: CasinoState[]
  hands: Hand[]
  /** big 是大骰子掷出的点数，它也在 own 里，排第一个 */
  roll: { own: number[]; neutral: number[]; big?: number } | null
  wallets: number[][]
  /** 每人剩余的筹码；没开这条房规时是空数组 */
  chips: number[]
  /** 大骰子房规；更新前开的局没有这个字段 */
  big?: boolean
  /** 上一次有人押骰子之后，连续跳过了几次 */
  passStreak: number
  /** income[轮][座位] */
  income: number[][]
  /** 最近一次结算，终局画面与解说用 */
  last: { round: number; casinos: CasinoResult[] } | null
}

export const neutralEach = (n: number, on: boolean) => (!on || n > 4 ? 0 : n === 2 ? 4 : 2)
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
/** 更新前就开着的对局里没有筹码这一项，按没有算 */
export const chipsOf = (s: LvState, seat: Seat) => s.chips?.[seat] ?? 0
/** 总现金：钞票加上剩余筹码折的钱 */
export const cash = (s: LvState, seat: Seat) => sum(s.wallets[seat]!) + chipsOf(s, seat) * CHIP_VALUE
/** 实际有几颗骰子 */
export const handLeft = (h: Hand) => h.own + h.neutral
/** 自己的骰子押下去顶几颗 */
export const force = (h: Hand) => h.own + (h.big ? BIG_WORTH - 1 : 0)
/** 现在为什么不能花筹码跳过，能跳就返回 null。其他人都跳过一圈后必须有人押，免得一直空转 */
export function passBlock(s: LvState, seat: Seat): string | null {
  if (!s.chips?.length) return '这局没有开启筹码跳过'
  if (!chipsOf(s, seat)) return '筹码已经用完了'
  const alive = s.hands.filter((h) => handLeft(h) > 0).length
  if (alive < 2) return '只剩你手上还有骰子，不能跳过'
  return s.passStreak >= alive - 1 ? '其他人刚刚都跳过了，这次必须押下' : null
}
/** 掷出的骰子里有几颗是这个点数，大骰子在不在里面 */
export function rolled(s: LvState, face: number): Hand {
  const count = (list: number[]) => list.filter((v) => v === face).length
  return s.roll ? { own: count(s.roll.own), neutral: count(s.roll.neutral), ...(s.roll.big === face ? { big: true } : {}) } : { own: 0, neutral: 0 }
}
/** 把这个点数的骰子押下去之后，那座赌场各方算几颗 */
export function diceAfter(s: LvState, seat: Seat, face: number): number[] {
  const put = rolled(s, face), { neutral } = put
  return s.casinos[face - 1]!.dice.map((d, i) => d + (i === seat ? force(put) : 0) + (i === s.n ? neutral : 0))
}

/** 按当前骰子数的名次：数量相同的全部出局，其余从多到少各拿一张。takes[k] 是第 k 大的钞票归谁，没人拿为 null */
export function standing(dice: readonly number[], bills: readonly number[]): { tied: number[]; order: number[]; takes: Array<number | null> } {
  const inside = dice.map((_, i) => i).filter((i) => dice[i]! > 0)
  const tied = inside.filter((i) => inside.some((j) => j !== i && dice[j] === dice[i]))
  const order = inside.filter((i) => !tied.includes(i)).sort((a, b) => dice[b]! - dice[a]!)
  return { tied, order, takes: bills.map((_, k) => order[k] ?? null) }
}
export function settleCasino({ bills, dice, big }: CasinoState): CasinoResult {
  const { tied, takes } = standing(dice, bills)
  return {
    bills: [...bills], dice: [...dice], ...(big ? { big: [...big] } : {}), tied,
    pays: takes.flatMap((party, k) => (party === null ? [] : [{ party, bill: bills[k]! }])),
    back: bills.filter((_, k) => takes[k] === null),
  }
}
