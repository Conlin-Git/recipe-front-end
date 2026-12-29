import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { bridgeSupply, gemsLeft, insiders, pending, percent, relicPrize, risk, ROUNDS, seatsOf, totalOf, type IncanAction, type IncanState } from './rules'

/** 理由只引用公开信息：塌方概率、手上和路上的宝石、同行人数、名次 */
function why(s: IncanState, seat: Seat, go: boolean): string {
  const hand = s.hand[seat] ?? 0, rest = gemsLeft(s.path), prize = relicPrize(s), { chance } = risk(s), odds = `塌方概率 ${percent(chance)}`
  if (!go) {
    const parts = [hand ? `${odds}，先把手上 ${hand} 颗落袋` : `${odds}，见好就收`]
    if (bridgeSupply(s) && insiders(s).length >= 2) parts.push(`本次若恰好两人回营，各得补给 ${bridgeSupply(s)} 颗，路上宝藏原地留下`)
    else if (rest) parts.push(`路上还有 ${rest} 颗残留可以分`)
    if (prize) parts.push(insiders(s).length === 1 ? `还能带走 ${prize} 分的遗物` : `要是只有自己回去，还能带走 ${prize} 分的遗物`)
    return parts.join('；')
  }
  const alone = insiders(s).length === 1
  if (!hand && !rest && !prize) return bridgeSupply(s) && !alone ? `手上和路上都没有宝石，独自回去是空手；恰好两人一起回才各得补给 ${bridgeSupply(s)} 颗` : '手上和路上都没有宝石，回去也是空手'
  if (!chance) return '还没有陷阱能凑成一对，再翻一张不会塌方'
  const behind = Math.max(0, ...seatsOf(s).filter((i) => i !== seat).map((i) => totalOf(s, i))) - totalOf(s, seat) - hand - (alone ? rest + prize : 0)
  if (s.options.openCamp && s.round === ROUNDS && behind > 0) return `最后一轮，现在回去还差第一名 ${behind} 分${!alone && (rest || prize) ? '（没算路上能分到的）' : ''}；${odds}，再搏一张`
  if (alone) return `洞里只剩自己，翻到的宝石全归自己；${odds}`
  return hand ? `${odds}，手上只有 ${hand} 颗，继续走更划算` : `${odds}，手上还没有宝石，没什么可丢的`
}
export function explain(s: IncanState, seat: Seat, action: IncanAction, viewer?: Seat): Explained {
  if (viewer !== undefined) return { text: '暗暗选好了', why: pending(s).length > 1 ? '选的是深入还是回营，全部选好才一起揭晓' : '人都选齐了，马上一起揭晓' }
  if (action.type === 'pouch') return { text: '封袋后继续深入', why: '手中扣 2 颗，1 颗作费用，1 颗先入营，塌方也保留', targets: ['.incan [data-act="pouch"]'] }
  const go = action.type === 'go'
  return { text: go ? '继续深入' : '回营地', why: why(s, seat, go), targets: [`.incan [data-act="${action.type}"]`] }
}
