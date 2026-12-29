/** 对一块地能做的操作：资产列表与地契卡共用。problem 非空时按钮置灰并说明原因。 */
import type { Seat } from '../core/types'
import { lotAt } from './data'
import { buildProblem, canManage, canRaise, canRedeem, hasSet, levelAfterSale, mortgageProblem, mortgageValue, redeemCost, redeemProblem, sellProblem, type MonopolyState } from './rules'

export interface Op { type: 'build' | 'sell' | 'mortgage' | 'redeem'; label: string; amount: number; problem: string | null }
export function lotOps(s: MonopolyState, me: Seat | null, can: boolean, at: number): Op[] {
  if (me === null || s.owner[at] !== me || s.phase === 'over') return []
  const { house } = lotAt(at), level = s.houses[at]!, list: Op[] = []
  const off = !can ? '还没轮到你' : null
  if (hasSet(s, at) && house && level < 5 && !s.mortgaged[at]) list.push({ type: 'build', label: level === 4 ? '升酒店' : '盖房', amount: -house, problem: off ?? (canManage(s, me) ? buildProblem(s, me, at) : '现在不能盖房') })
  if (level) list.push({ type: 'sell', label: '拆', amount: ((level - levelAfterSale(s, at)) * house) / 2, problem: off ?? (canRaise(s, me) ? sellProblem(s, me, at) : '现在不能拆房') })
  else if (s.mortgaged[at]) list.push({ type: 'redeem', label: '赎回', amount: -redeemCost(at), problem: off ?? (canRedeem(s, me, at) ? redeemProblem(s, me, at) : '现在不能赎回') })
  else list.push({ type: 'mortgage', label: '抵押', amount: mortgageValue(at), problem: off ?? (canRaise(s, me) ? mortgageProblem(s, me, at) : '现在不能抵押') })
  return list
}
