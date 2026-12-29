import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { lotAt, STATION, UTILITY } from './data'
import { renewalRefund, signRefund, BAIL, claimsOf, groupOf, levelAfterSale, mortgageValue, ownedBy, redeemCost, takeoverFee, type MonopolyAction, type MonopolyState } from './rules'
import { bundleText, money } from './ui'

export function explain(s: MonopolyState, seat: Seat, a: MonopolyAction): Explained {
  const acts = ['.console .acts'], at = (n: number) => [`[data-at="${n}"]`, ...acts]
  const progress = (n: number) => {
    const g = groupOf(n), have = g.filter((x) => s.owner[x] === seat).length + 1, { group, rent } = lotAt(n)
    if (group === UTILITY && have > 1) return `买下就有 ${have} 家公用事业，租金变成点数的 ${rent[have - 1]} 倍`
    if (group === STATION && have > 1) return `买下就有 ${have} 座车站，每座租金 ${money(rent[have - 1]!)}`
    return have === g.length ? g.some((x) => s.mortgaged[x]) ? '买下就集齐同色，租金翻倍；赎回抵押的地才能盖房' : '买下就集齐同色，租金翻倍还能盖房' : have > 1 ? `同色已有 ${have - 1} 块，离集齐更近` : '早期多占地，后面才有租金和谈判筹码'
  }
  switch (a.type) {
    case 'roll': return { text: '掷骰子', targets: acts }
    case 'bail': return { text: `付 ${money(BAIL)} 出狱`, why: '前期待在狱里会错过买地', targets: acts }
    case 'pardon': return { text: '用出狱卡离开监狱', targets: acts }
    case 'buy': return { text: `买下${lotAt(s.forSale!).name}`, why: progress(s.forSale!), targets: at(s.forSale!) }
    case 'decline': return { text: s.auctions ? `不买${lotAt(s.forSale!).name}，拿去拍卖` : `不买${lotAt(s.forSale!).name}`, why: '留住现金，避免付不起租', targets: acts }
    case 'bid': return { text: `${a.sign ? '用首拍签' : ''}出价 ${money(a.amount)}${a.sign || s.auction?.signed === seat ? `，此价拍得返 ${money(signRefund(a.amount))}` : ''}`, why: `${lotAt(s.auction!.at).name}标价 ${money(lotAt(s.auction!.at).price)}`, targets: acts }
    case 'pass': return { text: '放弃竞价', why: '再加价就不划算了', targets: acts }
    case 'build': return { text: `在${lotAt(a.at).name}${s.houses[a.at] === 4 ? '升级酒店' : '盖房'}`, why: `花 ${money(lotAt(a.at).house)}${renewalRefund(s, a.at) ? `，翻修返 ${money(renewalRefund(s, a.at))}` : ''}，租金涨到 ${money(lotAt(a.at).rent[s.houses[a.at]! + 1]!)}`, targets: at(a.at) }
    case 'sell': {
      const level = s.houses[a.at]!, after = levelAfterSale(s, a.at), name = lotAt(a.at).name
      return { text: level - after > 1 ? `拆掉${name}的酒店，${after ? `只剩 ${after} 栋房` : '房子全部拆完'}` : `拆掉${name}的一级建筑`, why: `换回 ${money(((level - after) * lotAt(a.at).house) / 2)}`, targets: at(a.at) }
    }
    case 'mortgage': return { text: `抵押${lotAt(a.at).name}`, why: `换 ${money(mortgageValue(a.at))} 应急`, targets: at(a.at) }
    case 'redeem': return { text: `赎回${lotAt(a.at).name}`, why: `付 ${money(redeemCost(a.at))}，恢复收租`, targets: at(a.at) }
    case 'offer': return { text: `向 @${a.to} 提议：给 ${bundleText(a.give)}，换 ${bundleText(a.want)}`, why: '换到手的更有用', targets: acts }
    case 'accept': return { text: '接受交易', targets: acts }
    case 'reject': return { text: '拒绝交易', why: '对方得到的更多', targets: acts }
    case 'hold': return { text: `接手的抵押地先只付利息 ${money(takeoverFee(s, claimsOf(s, seat)))}`, why: '留住现金，以后在自己回合再赎回', targets: acts }
    case 'bankrupt': return { text: '宣布破产', targets: acts }
    case 'end': return { text: '结束回合', targets: acts }
  }
}
export function summarize(s: MonopolyState): Summary {
  const of = (pick: (at: number) => number) => s.players.map((p, seat) => (p.out ? 0 : ownedBy(s, seat).reduce((n, at) => n + pick(at), 0)))
  return { breakdown: [
    { label: '现金', values: s.players.map((p) => (p.out ? 0 : p.cash)) },
    { label: '地产（抵押按一半）', values: of((at) => (s.mortgaged[at] ? mortgageValue(at) : lotAt(at).price)) },
    { label: '房屋与酒店', values: of((at) => s.houses[at]! * lotAt(at).house) },
  ] }
}
