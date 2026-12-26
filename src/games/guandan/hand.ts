import { beats, patterns, rank, sorted, suit, wild, type Pattern } from './cards'

/** 理牌只改变本地显示顺序。两副同花同点的牌按原牌号区分。 */
export function arranged(hand: number[], level: number, bySuit: boolean) {
  if (!bySuit) return sorted(hand, level)
  const group = (c: number) => rank(c) > 12 ? -2 : wild(c, level) ? -1 : suit(c)
  return hand.slice().sort((a, b) => group(a) - group(b) || rank(b) - rank(a) || a - b)
}

/** 只传本人手牌和公开牌型。优先一手走完，平时尽量保留炸弹和配牌。 */
export function suggestions(hand: number[], level: number, last: Pattern | null) {
  const candidates = new Map<string, Pattern>()
  for (const p of patterns(hand, level)) {
    if (!beats(p, last)) continue
    // 配牌可能拼出多个起点，同一手牌按引擎识别顺序取最强的牌型。
    const key = p.cards.slice().sort((a, b) => a - b).join(',')
    const old = candidates.get(key)
    if (!old || p.bomb > old.bomb || (p.bomb === old.bomb && p.value > old.value)) candidates.set(key, p)
  }
  const copies = Array<number>(15).fill(0)
  for (const c of hand) if (!wild(c, level)) copies[rank(c)]!++
  const cost = (p: Pattern) => {
    if (p.cards.length === hand.length) return -1000
    const split = !p.bomb && p.cards.some(c => copies[rank(c)]! >= 4)
    return (p.bomb ? 100 + p.bomb : 0) + (split ? 40 : 0) + p.cards.filter(c => wild(c, level)).length * 12 - p.cards.length
  }
  const ordered = [...candidates.values()].map(p => ({ p, cost: cost(p) })).sort((a, b) => a.cost - b.cost || a.p.value - b.p.value)
  return {
    hints: ordered.map(({ p }) => p.cards),
    flushes: ordered.filter(({ p }) => p.kind === '同花顺').map(({ p }) => p.cards),
  }
}
