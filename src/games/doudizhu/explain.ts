import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { cardName } from '../shared/cards'
import { comboName, follows, isBomb, read, sizeOf, tally } from './combos'
import { allied, bombBudget, type DdzAction, type DdzState, outside, robbing, timesOf } from './rules'
import { canBeat } from './sim'

const card = (id: string) => `.ddz .hand [data-card="${id}"]`
const button = (name: string) => `.ddz [data-act="${name}"]`

/** viewer：复盘选了某人的视角，而这一步是别人走的。加不加倍翻开之前不能说，其余动作本来就是公开的 */
export function explain(s: DdzState, seat: Seat, a: DdzAction, viewer?: Seat): Explained {
  if (a.type === 'extend') return { text: '使用留时牌，追加 ' + s.options.xTimeBank + ' 秒', targets: [button('extend')] }
  if (a.type === 'ready') return { text: '准备好了，开始下一局' }
  if (a.type === 'next') return { text: '时间到，自动开始下一局' }
  if (a.type === 'double') {
    if (viewer !== undefined) return { text: '选好了加不加倍' }
    const lord = seat === s.landlord, reach = lord ? '和两个农民的输赢都翻一倍' : '只翻你和地主之间的输赢'
    return { text: a.on ? '加倍' : '不加倍', why: a.on ? `赢面过半，${reach}` : `没有把握，加倍输得也多；${reach}`, targets: [button(`double-${a.on ? 1 : 0}`)] }
  }
  if (a.type === 'timeout' && s.phase === 'double') return { text: '时间到，没选的算不加倍' }
  if (a.type === 'timeout') return { text: s.phase === 'bid' ? '超时，算不叫' : s.last ? '超时，自动不出' : '超时，自动出最小的单张' }
  if (a.type === 'bid') return bidding(s, a.value)
  const last = s.last, friend = !!last && allied(s, seat, last.seat)
  if (a.type === 'pass') {
    if (!last) return { text: '不出', targets: [button('pass')] }
    const name = comboName(last.combo), hand = s.hands[seat] ?? []
    const why = friend ? `@${last.seat} 是队友，${name} 留给他继续出` : !hand.length ? `没有压 @${last.seat} 的 ${name}` : follows(hand, last.combo).length ? `能压 ${name}，但会拆散手里的牌或浪费大牌，先放过` : `手里没有能压过 ${name} 的牌`
    return { text: '不出', why, targets: [button('pass')] }
  }
  const combo = read(a.cards, last?.combo ?? null)
  if (!combo) return { text: `出 ${a.cards.map(cardName).join('、')}` }
  const left = (s.counts[seat] ?? a.cards.length) - a.cards.length, text = `出 ${comboName(combo)}`, targets = a.cards.map(card)
  return { text, why: reason(), targets }

  function reason(): string {
    if (isBomb(combo!.kind) && bombBudget(s) === 0) return '炸弹翻倍次数已满，这手不再翻倍' + (left <= 0 ? '，一手走完获胜' : '')
    if (left <= 0) return '一手走完，这一局就赢了'
    if (isBomb(combo!.kind)) return `${last ? `压住 @${last.seat} 的 ${comboName(last.combo)}，` : ''}倍数翻到 ${timesOf(s) * 2} 倍，出完还剩 ${left} 张`
    // 对手最坏的情况下压不压得住
    const pool = tally(outside(s, s.hands[seat]?.length ? seat : null)), foes = [0, 1, 2].filter((i) => !allied(s, seat, i))
    const safe = !!s.hands[seat]?.length && foes.every((f) => !canBeat(pool, s.counts[f]!, combo!))
    if (safe) return `对手已经没有能压住它的牌，出完还能接着出，剩 ${left} 张`
    if (last) return friend ? `把队友的 ${comboName(last.combo)} 顶高一点，不让地主轻松过小牌` : `压过 @${last.seat} 的 ${comboName(last.combo)}，还剩 ${left} 张`
    const mate = [0, 1, 2].find((i) => i !== seat && allied(s, seat, i))
    if (mate !== undefined && s.counts[mate]! <= 2 && sizeOf(combo!) === s.counts[mate]) return `@${mate} 只剩 ${s.counts[mate]} 张，送他走`
    return sizeOf(combo!) >= 5 ? `一次走掉 ${sizeOf(combo!)} 张，还剩 ${left} 张` : `先把不好走的小牌出掉，还剩 ${left} 张`
  }
}
function bidding(s: DdzState, value: number): Explained {
  const targets = [button(`bid-${value}`)]
  if (s.options.rob) {
    if (robbing(s)) return value ? { text: '抢地主', why: `倍数从 ${timesOf(s)} 翻到 ${timesOf(s) * 2}，牌力够当地主`, targets } : { text: '不抢', why: '倍数已经翻过，牌力撑不起更高的倍数', targets }
    return value ? { text: '叫地主', why: '大牌和炸弹够多，当地主有赢面', targets } : { text: '不叫', why: '大牌不够，当农民更稳', targets }
  }
  if (value) return { text: `叫 ${value} 分`, why: value === 3 ? '牌力很强，叫 3 分直接当地主' : `有当地主的本钱，先叫 ${value} 分看看别人`, targets }
  return { text: '不叫', why: s.bid ? `前面已经叫到 ${s.bid} 分，牌力不值得叫更高` : '大牌不够，当农民更稳', targets }
}

/** 每局得分相加就是总分；当地主次数和炸弹数只作参考 */
export function summarize(s: DdzState): Summary {
  const count = (of: (r: DdzState['records'][number], seat: Seat) => number) => [0, 1, 2].map((seat) => s.records.reduce((sum, r) => sum + of(r, seat), 0))
  return { breakdown: [
    ...s.records.map((r, i) => ({ label: `第 ${i + 1} 局（${r.times} 倍${r.doubled?.some(Boolean) ? '，有加倍' : ''}）`, values: r.gains })),
    { label: '当地主次数', values: count((r, seat) => (r.landlord === seat ? 1 : 0)), plain: true },
    { label: '打出的炸弹', values: count((r, seat) => r.bombs[seat]!), plain: true },
    ...(s.options.double ? [{ label: '加倍次数', values: count((r, seat) => (r.doubled?.[seat] ? 1 : 0)), plain: true }] : []),
  ] }
}
