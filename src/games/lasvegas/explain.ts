import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { afterPlacement, diceAfter, handLeft, rolled, standing, type LvAction, type LvState } from './rules'
import { casinoName } from './theme'

const who = (s: LvState, party: number) => (party === s.n ? '搅局骰' : `@${party}`)

/** 有大骰子时说「算几颗」，免得和看到的颗数对不上 */
export const same = (s: Pick<LvState, 'big'>) => (s.big ? '都算' : '同为')
/** 押下之后，这座赌场会变成什么样 */
export function outlook(s: LvState, seat: Seat, face: number, nudgeFrom?: number): string {
  const casino = s.casinos[face - 1]!
  const { dice, bills, smallFirst } = afterPlacement(s)[face - 1]!
  const next = diceAfter(s, seat, face, nudgeFrom)
  const was = standing(dice, casino.bills, smallFirst), now = standing(next, bills, smallFirst)
  const mine = next[seat]!
  /** 原本能拿钱、现在被抵消掉的对手 */
  const spoiled = was.takes.flatMap((party, k) => (party !== null && party < s.n && party !== seat && now.tied.includes(party) ? [`${who(s, party)}的 ${casino.bills[k]} 万也落空`] : []))
  if (now.tied.includes(seat)) {
    const rivals = now.tied.filter((i) => i !== seat && next[i] === mine).map((i) => who(s, i)).join('、')
    return [`和${rivals}${same(s)} ${mine} 颗，抵消`, ...spoiled].join('，')
  }
  const k = now.takes.indexOf(seat), spare = s.hands[seat]!.own - rolled(s, face, nudgeFrom).own
  const total = s.casinos[face - 1]!.big?.includes(seat) || rolled(s, face).big ? `连大骰子算 ${mine} 颗` : `共 ${mine} 颗`
  if (smallFirst || casino.swapWith || nudgeFrom) {
    const rank = now.order.indexOf(seat) + 1
    const award = k < 0 ? '暂拿不到钱' : `暂拿 ${bills[k]} 万`
    return [rank ? `你排第 ${rank}，${award}` : '只押搅局骰', ...spoiled].join('，')
  }
  const lead = !mine ? '只放搅局骰，不花自己的骰子' : k < 0 ? `${total}，暂时拿不到钱${spare ? `，留着 ${spare} 颗等机会` : ''}` : `${total}，按现在的局面能拿 ${bills[k]} 万`
  return [lead, ...spoiled].join('，')
}

export function explain(s: LvState, seat: Seat, a: LvAction): Explained {
  if (a.type === 'roll') {
    const left = handLeft(s.hands[seat]!)
    return { text: `掷出手上的 ${left} 颗骰子`, why: left > 1 ? '掷出后选一个点数，整组押下' : '最后一颗，掷到几就押几号', targets: ['.lv .act button'] }
  }
  if (a.type === 'pass') return { text: '花 1 枚筹码跳过，骰子留着下次再掷', why: s.roll ? '这次怎么押都不划算，不如少拿 1 万，换一次重掷' : '等别人先押，自己再出手', targets: ['.lv [data-pass]'] }
  const { own, neutral, big } = rolled(s, a.face, a.nudgeFrom)
  const pack = [own ? `${own} 颗 ${a.face} 点${big ? '（有大骰子，多算 1 颗）' : ''}` : '', neutral ? `${neutral} 颗搅局骰` : ''].filter(Boolean).join('和 ')
  return { text: `${a.nudgeFrom ? `花 1 枚筹码从 ${a.nudgeFrom} 点借一颗，` : ''}把${pack ? ` ${pack}` : '骰子'}押到 ${a.face} 号「${casinoName(a.face)}」`, why: outlook(s, seat, a.face, a.nudgeFrom), targets: [`.lv [data-group="${a.face}"]`, `.lv [data-casino="${a.face}"]`] }
}
