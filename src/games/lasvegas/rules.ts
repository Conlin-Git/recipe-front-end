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

export type LvOptions = { neutral: boolean }
export type LvAction = { type: 'roll' } | { type: 'place'; face: number }

export interface CasinoState {
  /** 面额从大到小 */
  bills: number[]
  /** 各方押在这里的骰子数，下标 0…n-1 是座位，最后一位是中立方 */
  dice: number[]
}
export interface Hand { own: number; neutral: number }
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
  roll: { own: number[]; neutral: number[] } | null
  wallets: number[][]
  /** income[轮][座位] */
  income: number[][]
  /** 最近一次结算，终局画面与解说用 */
  last: { round: number; casinos: CasinoResult[] } | null
}

export const neutralEach = (n: number, on: boolean) => (!on || n > 4 ? 0 : n === 2 ? 4 : 2)
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const cash = (s: LvState, seat: Seat) => sum(s.wallets[seat]!)
export const handLeft = (h: Hand) => h.own + h.neutral
/** 掷出的骰子里有几颗是这个点数 */
export function rolled(s: LvState, face: number): Hand {
  const count = (list: number[]) => list.filter((v) => v === face).length
  return s.roll ? { own: count(s.roll.own), neutral: count(s.roll.neutral) } : { own: 0, neutral: 0 }
}
/** 把这个点数的骰子押下去之后，那座赌场各方的骰子数 */
export function diceAfter(s: LvState, seat: Seat, face: number): number[] {
  const { own, neutral } = rolled(s, face)
  return s.casinos[face - 1]!.dice.map((d, i) => d + (i === seat ? own : 0) + (i === s.n ? neutral : 0))
}

/** 按当前骰子数的名次：数量相同的全部出局，其余从多到少各拿一张。takes[k] 是第 k 大的钞票归谁，没人拿为 null */
export function standing(dice: readonly number[], bills: readonly number[]): { tied: number[]; order: number[]; takes: Array<number | null> } {
  const inside = dice.map((_, i) => i).filter((i) => dice[i]! > 0)
  const tied = inside.filter((i) => inside.some((j) => j !== i && dice[j] === dice[i]))
  const order = inside.filter((i) => !tied.includes(i)).sort((a, b) => dice[b]! - dice[a]!)
  return { tied, order, takes: bills.map((_, k) => order[k] ?? null) }
}
export function settleCasino({ bills, dice }: CasinoState): CasinoResult {
  const { tied, takes } = standing(dice, bills)
  return {
    bills: [...bills], dice: [...dice], tied,
    pays: takes.flatMap((party, k) => (party === null ? [] : [{ party, bill: bills[k]! }])),
    back: bills.filter((_, k) => takes[k] === null),
  }
}
