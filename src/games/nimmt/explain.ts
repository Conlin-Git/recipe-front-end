import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { endOf, forecast, FULL, headsOf, type NimmtAction, type NimmtState, sumHeads } from './rules'

export function explain(s: NimmtState, _seat: Seat, a: NimmtAction): Explained {
  if (a.type === 'row') {
    const heads = s.rows.map(sumHeads), mine = heads[a.row]!, least = Math.min(...heads), card = s.queue[0]?.card
    return {
      text: `收走第 ${a.row + 1} 行，吃 ${mine} 个牛头${card === undefined ? '' : `，用 ${card} 重新开头`}`,
      why: mine === least ? '四行里这行的牛头最少' : `最少的一行是 ${least} 个，但收走这行对后面几张更有利`,
      targets: [`.nimmt [data-row="${a.row}"]`],
    }
  }
  const { row, nth, heads } = forecast(s.rows, a.card), own = headsOf(a.card), targets = [`.nimmt [data-card="${a.card}"]`]
  const text = `出 ${a.card}（${own} 个牛头）`
  if (row < 0) return { text, why: `比四行末尾都小，要自己收走一行；眼下最轻的一行是 ${heads} 个牛头`, targets }
  targets.push(`.nimmt [data-row="${row}"]`)
  const end = endOf(s.rows[row]!), gap = a.card - end - 1
  if (nth > FULL) return { text, why: `第 ${row + 1} 行已经满 5 张，没人抢在前面就要吃 ${heads} 个牛头；赌有人先接上去`, targets }
  return { text, why: `眼下接在第 ${row + 1} 行的 ${end} 后面，是第 ${nth} 张；${gap ? `中间还隔着 ${gap} 个数字` : '两张紧挨着，没人插得进来'}`, targets }
}

/** 牛头是罚分，用负数列出，外壳不会给负数标「最高」；各局相加等于 result 里的得分 */
export function summarize(s: NimmtState): Summary {
  return { breakdown: s.rounds.map((round, i) => ({ label: `第 ${i + 1} 局`, values: round.map((n) => (n ? -n : 0)) })) }
}
