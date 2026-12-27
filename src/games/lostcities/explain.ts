import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { signed } from './art'
import { cardName, colorOf, COST, isWager, lineBlock, LONG, type LostAction, type LostState, pileBlock, routeScore, adjusted, sorted, tableOf, TERRAINS, topOf, valueOf } from './rules'

export function explain(s: LostState, seat: Seat, a: LostAction): Explained {
  switch (a.type) {
    case 'ready': return { text: '开始下一局', targets: ['.lostcities .recap footer button'] }
    case 'next': return { text: '时间到，开始下一局' }
    case 'draw': {
      if (a.from === 'deck') {
        const lead = tableOf(s, seat) - tableOf(s, 1 - seat)
        const why = s.left === 1 ? '摸走最后一张，这一局立即结束' : !s.piles.some((_, c) => pileBlock(s, c) === null) ? '弃牌堆里没有能拿的牌' : s.left <= 10 && lead > 0 ? '现在领先，尽快把牌堆摸完' : '弃牌堆顶没有更想要的牌'
        return { text: '从牌堆摸一张', why, targets: ['.lostcities [data-deck]'] }
      }
      const card = s.piles[a.from]!.at(-1), name = TERRAINS[a.from]!.name
      const mine = adjusted(s, seat, s.lines[seat]![a.from]!), theirs = adjusted(s, 1 - seat, s.lines[1 - seat]![a.from]!)
      const why = card === undefined ? undefined : mine.length && !lineBlock(mine, card) ? `能接在你的${name}线上` : theirs.length && !lineBlock(theirs, card) ? '对手的线正缺这张，先拿走' : s.left <= 10 ? '不动牌堆，多争取一手' : `留着，${name}线可能用得上`
      return { text: card === undefined ? `从${name}弃牌堆拿一张` : `从弃牌堆拿走${cardName(card)}`, why, targets: [`.lostcities [data-pile="${a.from}"]`] }
    }
    case 'play': {
      const c = colorOf(a.card), name = TERRAINS[c]!.name, card = cardName(a.card) + (a.shift ? '→' + (valueOf(a.card) + a.shift) : '')
      const raw = s.lines[seat]![c]!, line = adjusted(s, seat, raw), theirs = adjusted(s, 1 - seat, s.lines[1 - seat]![c]!)
      const hold = `.lostcities [data-hold="${a.card}"]`
      if (a.to === 'pile') {
        const useless = !theirs.length || lineBlock(theirs, a.card) !== null
        const why = line.length && lineBlock(line, a.card) ? (isWager(a.card) ? `${name}线已经放过数字，不能再押注` : `${name}线已经到 ${topOf(line)}，这张放不上去了`) : line.length ? '现在放上去会跳过太多数字' : `${name}线还没开，手里的牌撑不起 ${COST} 分成本`
        return { text: `弃掉${card}`, why: useless ? `${why}${theirs.length ? '，对手也用不上' : ''}` : why, targets: [hold, `.lostcities [data-pile="${c}"]`] }
      }
      const targets = [hold, `.lostcities [data-line="${seat}-${c}"]`]
      const before = routeScore(s, seat, raw), after = routeScore(s, seat, [...raw, a.card], a.shift)
      // 观战与对手视角里没有手牌，理由只说桌面上看得见的
      const next = sorted(s.hands[seat] ?? []).filter((x) => x !== a.card && colorOf(x) === c && valueOf(x) > valueOf(a.card) + (a.shift ?? 0)).map(valueOf)
      const follow = next.length ? `手里还有${name} ${next.join('、')} 能接着放` : ''
      if (isWager(a.card)) return { text: `在${name}线押注`, why: `这条线的得失改为乘 ${after.times}${follow ? `，${follow}` : ''}`, targets }
      if (!before.count) return { text: `用${card} 开启${name}线`, why: follow || `先欠 ${COST} 分，之后用${name}数字补回来`, targets }
      const gain = `净分 ${signed(before.net)} 变 ${signed(after.net)}`
      return { text: `把${card} 放上探险线`, why: after.count === LONG ? `正好满 ${LONG} 张，${gain}` : before.net < 0 && after.net >= 0 ? `这条线回本了，${gain}` : gain, targets }
    }
  }
}

/** 各行相加等于总分：五条线（不含奖励）各一行，满八奖励一行；多局时按局再列一遍，只作参考 */
export function summarize(s: LostState): Summary {
  const row = (label: string, pick: (seat: Seat) => number, plain = false) => ({ label, values: s.hands.map((_, seat) => pick(seat)), ...(plain ? { plain } : {}) })
  const add = (pick: (r: LostState['history'][number]) => number) => s.history.reduce((n, r) => n + pick(r), 0)
  return { breakdown: [
    ...TERRAINS.map((t, c) => row(`${t.name}线`, (seat) => add((r) => r.nets[seat]![c]!))),
    ...(s.camp ? [row('补给驿路', seat => add(r => r.camps?.[seat] ?? 0))] : []),
    row('满八奖励', (seat) => add((r) => r.bonus[seat]!)),
    ...(s.history.length > 1 ? s.history.map((r, i) => row(`第 ${i + 1} 局得分`, (seat) => r.scores[seat]!, true)) : []),
  ] }
}
