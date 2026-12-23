/**
 * 同步暗选：所有人同时各选一样，谁也看不到别人的，全部选好后一起亮出来。
 * 状态里放一个 Picks，引擎在 view 里用 seal 脱敏，reduce 里用 submit，revealed 为真时结算。
 */
import type { Seat } from '../core/types'

export interface Picks<T> {
  /** 这一轮要选的座位 */
  who: Seat[]
  /** 按座位：选好了没有。这一项是公开的 */
  done: boolean[]
  /** 按座位：选了什么。没选或不该看到时为 null */
  value: Array<T | null>
}

export const openPicks = <T>(players: number, who: Seat[] = Array.from({ length: players }, (_, i) => i)): Picks<T> => ({ who: [...who], done: Array<boolean>(players).fill(false), value: Array<T | null>(players).fill(null) })
/** 还没选的座位，直接当 engine.active 用 */
export const waiting = (p: Picks<unknown>): Seat[] => p.who.filter((seat) => !p.done[seat])
export const revealed = (p: Picks<unknown>) => waiting(p).length === 0
/** 不能选的原因；能选返回 null */
export function pickProblem(p: Picks<unknown>, seat: Seat): string | null {
  if (!p.who.includes(seat)) return '这一轮你不用选'
  return p.done[seat] ? '你已经选好了，等其他人' : null
}
export function submit<T>(p: Picks<T>, seat: Seat, value: T): Picks<T> {
  return { ...p, done: p.done.map((d, i) => d || i === seat), value: p.value.map((v, i) => (i === seat ? value : v)) }
}
/** 脱敏：只留自己的选择。全部选好后会立即结算并翻开，所以没有「已经亮牌」的中间态需要放行 */
export const seal = <T>(p: Picks<T>, seat: Seat | null): Picks<T> => ({ ...p, value: p.value.map((v, i) => (i === seat ? v : null)) })
