import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { cardOf, GEM_NAMES, NOBLE_POINTS, nobleOf } from './cards'
import { commissionPoint, bonusOf, quote, sum, type SplendorAction, type SplendorState } from './model'

const list = (gems: readonly number[]) => gems.flatMap((n, c) => (n ? [`${n} 颗${GEM_NAMES[c]}`] : [])).join('、')
const title = (id: string) => { const c = cardOf(id); return ` ${c.level} 级${GEM_NAMES[c.color]}卡` }

export function explain(s: SplendorState, seat: Seat, a: SplendorAction): Explained {
  const p = s.players[seat]!, bonus = bonusOf(p)
  switch (a.type) {
    case 'take': {
      const gems = [...p.gems]
      for (const c of a.colors) gems[c]!++
      const near = [...s.table.flat(), ...p.reserved.map((r) => r.id)].flatMap((id) => {
        if (!id) return []
        const before = quote(p.gems, bonus, cardOf(id)).gap, gap = quote(gems, bonus, cardOf(id)).gap
        return gap < before ? [{ id, gap }] : []
      }).sort((x, y) => x.gap - y.gap || cardOf(y.id).points - cardOf(x.id).points)[0]
      const counts = [0, 1, 2, 3, 4].map((c) => a.colors.filter((x) => x === c).length)
      const targets = [...new Set(a.colors)].map((c) => `[data-bank="${c}"]`)
      return { text: `拿 ${list(counts)}`, why: near ? (near.gap ? `离${title(near.id)}只差 ${near.gap} 颗` : `凑齐后就能买${title(near.id)}`) : '补齐手里缺的颜色', targets: near ? [...targets, `[data-card="${near.id}"]`] : targets }
    }
    case 'reserve': return 'card' in a
      ? { text: `保留${title(a.card)}`, why: `先占住${cardOf(a.card).points ? `这 ${cardOf(a.card).points} 分` : '它'}，不让别人买走${s.bank[5] ? '，还能得 1 枚黄金' : ''}`, targets: [`[data-card="${a.card}"]`] }
      : { text: `暗中保留 ${a.level + 1} 级牌堆顶的一张`, why: s.bank[5] ? '换 1 枚黄金，当任意颜色用' : undefined, targets: [`[data-deck="${a.level}"]`] }
    case 'buy': {
      const c = cardOf(a.card), q = quote(p.gems, bonus, c)
      return { text: `买下${title(a.card)}${sum(q.pay) ? `，付 ${list(q.pay)}` : '，折扣全抵'}${a.showcase ? `，领 1 颗${GEM_NAMES[c.color]}` : p.commission && (p.selfBought ?? 0) + 1 === p.commission && p.reserved.some(r => r.id === a.card) ? '，完成委托 +1 声望' : ''}`, why: `${c.points ? `得 ${c.points} 分，` : ''}以后每次买卡少付 1 颗${GEM_NAMES[c.color]}`, targets: [`[data-card="${a.card}"]`] }
    }
    case 'discard': return { text: `放回 ${list(a.gems)}`, why: '宝石最多留 10 个，放回用处最小的', targets: a.gems.flatMap((n, c) => (n ? [`[data-gem="${seat}-${c}"]`] : [])) }
    case 'noble': return { text: '邀请一位贵族', why: `得 ${NOBLE_POINTS} 分；条件是 ${nobleOf(a.id).cost.flatMap((n, c) => (n ? [`${n} 张${GEM_NAMES[c]}卡`] : [])).join('、')}`, targets: [`[data-noble="${a.id}"]`] }
    case 'pass': return { text: '这回合跳过' }
  }
}
export const summarize = (s: SplendorState): Summary => ({ breakdown: [
  { label: '发展卡声望', values: s.players.map((p) => sum(p.cards.map((id) => cardOf(id).points))) },
  { label: '贵族来访', values: s.players.map((p) => p.nobles.length * NOBLE_POINTS) },
  ...(s.players[0]?.commission ? [{ label: '熟客委托', values: s.players.map(commissionPoint) }] : []),
  { label: '已购卡数（同分时少者胜）', values: s.players.map((p) => p.cards.length), plain: true },
] })
