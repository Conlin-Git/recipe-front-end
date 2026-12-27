import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { nameOfHouse } from './data'
import { midSale, chequesOf, type ForsaleAction, type ForsaleState, halfOf, lotsLeft, seatsOf, topBid } from './rules'

const label = (house: number) => `${house} 号「${nameOfHouse(house)}」`
const BAR = '.forsale .bid-bar .acts button'

/** 理由只引用公开信息和自己的硬币：场上房产的差距、弃权要付多少、支票的差价。viewer 有值时是在用别人的视角复盘，暗选了哪套不能说 */
export function explain(s: ForsaleState, seat: Seat, a: ForsaleAction, viewer?: Seat): Explained {
  if (a.type === 'sell') {
    if (viewer !== undefined) return { text: '暗中选好了要卖的房产' }
    const hand = s.houses[seat] ?? [], low = Math.min(...s.cheques), high = Math.max(...s.cheques), rank = hand.indexOf(a.house)
    const text = `卖出 ${label(a.house)}`, targets = [`.forsale [data-card="${a.house}"]`]
    if (midSale(s)) return { text, why: '中档专场，最接近 15 号的房产先挑，等距时取较大号', targets }
    if (!s.cheques.length || hand.length < 2) return { text, why: hand.length === 1 ? '手里只剩这一套了' : undefined, targets }
    const gap = `这一轮支票从 ${low} 万到 ${high} 万`
    const why = rank === hand.length - 1 ? `${gap}，出手里最好的一套去抢大额支票` : rank === 0 ? `${gap}，出最便宜的一套，把好房产留给差价更大的轮次` : `${gap}，用中间档的房产换，既不浪费好房，也不至于垫底`
    return { text, why, targets }
  }
  const lots = lotsLeft(s), low = lots[0], next = lots[1], high = lots.at(-1), mine = s.bids[seat] ?? 0, top = topBid(s), coins = s.coins[seat] ?? null
  if (low === undefined || high === undefined) return { text: a.type === 'pass' ? '弃权' : `出价 ${a.amount} 枚` }
  if (a.type === 'bid') {
    const later = halfOf(a.amount)
    return { text: `出价 ${a.amount} 枚`, why: `现在弃权只能拿 ${low} 号，最好的是 ${high} 号，值得再争；之后改主意弃权，也只付 ${later} 枚`, targets: [`${BAR}:last-child`] }
  }
  const pay = halfOf(mine) - Number(!!a.voucher), text = `${a.voucher ? '用券' : ''}弃权，${pay ? `付 ${pay} 枚` : '不用付钱'}，拿走 ${label(low)}`
  const why = coins !== null && coins <= top ? `最高价已经是 ${top} 枚，手里的硬币不够再加`
    : next !== undefined && next - low <= 4 ? `再往上一套是 ${next} 号，只好 ${next - low} 档，不值得为它加价`
      : `再加价至少要出 ${top + 1} 枚，把硬币省下来更划算`
  return { text, why, targets: [a.voucher ? '.forsale .voucher' : `${BAR}:first-child`, `.forsale [data-lot="${s.takers.length}"]`] }
}

export function summarize(s: ForsaleState): Summary {
  const seats = seatsOf(s), coins = seats.map((seat) => s.coins[seat] ?? 0)
  return { breakdown: [
    { label: '支票合计', values: seats.map((seat) => chequesOf(s, seat)) },
    { label: '剩余硬币', values: coins },
    { label: '买房花费', values: coins.map((c) => s.start - c), plain: true },
  ] }
}
