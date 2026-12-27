import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { CARD, MARK, rangeText } from './cards'
import { priceOf, refundOf, goal, total, type MachiAction, type MachiState } from './rules'

export function explain(s: MachiState, seat: Seat, a: MachiAction): Explained {
  const me = s.towns[seat]!, button = ['.mk .btns']
  switch (a.type) {
    case 'roll': return { text: `掷 ${a.dice} 颗骰子`, why: a.dice === 2 ? '你的建筑集中在大点数' : '你的建筑集中在 1–6 点', targets: button }
    case 'reroll': return { text: '重掷一次', why: `${total(s)} 点收益不高，换一次机会`, targets: button }
    case 'keep': return a.plus ? { text: `点数加 2，按 ${total(s) + 2} 点结算`, why: '加 2 之后收益更高', targets: button } : { text: `就用 ${total(s)} 点`, targets: button }
    case 'tv': return { text: `用电视台向 @${a.target} 收钱`, why: `他手里有 ${s.towns[a.target]!.coins} 块`, targets: button }
    case 'trade': return { text: `用${CARD[a.give].name}换 @${a.target} 的${CARD[a.take].name}`, why: CARD[a.take].text }
    case 'notrade': return { text: '不交换建筑', targets: button }
    case 'buy': return { text: `买下${CARD[a.card].name}${s.lastShop || s.localTrain ? `，付 ${priceOf(s, a.card)} 块${refundOf(s, a.card) ? '，买后返 1 块' : ''}` : ''}`, why: `${rangeText(CARD[a.card])} 点触发：${CARD[a.card].text}`, targets: [`[data-pile="${a.card}"]`] }
    case 'build': return { text: `建成${MARK[a.mark].name}`, why: `${MARK[a.mark].text}。建成后还差 ${goal(s).length - me.marks.length - 1} 座地标`, targets: [`[data-mark="${a.mark}"]`] }
    case 'pass': return { text: '这回合不买', why: '先攒钱，留给更贵的建筑或地标', targets: button }
  }
}
