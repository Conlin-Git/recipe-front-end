import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { threshold, OPEN_POINTS, changedSets, colorOf, isJoker, nameOfSet, nameOfTile, numOf, openingPoints, playedTiles, type RummiAction, type RummiState } from './rules'

const MAX_TILES = 6, MAX_SETS = 4
const brief = (list: string[], max: number, unit: string) => (list.length > max ? `${list.slice(0, max).join('、')} 等 ${list.length} ${unit}` : list.join('、'))

const order = (t: number) => (isJoker(t) ? 999 : colorOf(t) * 13 + numOf(t))

/** state 可能是完整局面，也可能是某位玩家看到的局面，所以只用桌面和公开信息 */
export function explain(s: RummiState, seat: Seat, a: RummiAction): Explained {
  switch (a.type) {
    case 'play': {
      // 牌按颜色、数字报；牌组先报放了手牌进去的
      const kept = new Set(s.table.flat()), fresh = (i: number) => a.table[i]!.filter((t) => !kept.has(t)).length
      const tiles = playedTiles(s.table, a.table).sort((x, y) => order(x) - order(y)), changed = changedSets(s.table, a.table).sort((x, y) => fresh(y) - fresh(x) || x - y)
      const made = brief(changed.map((i) => `「${nameOfSet(a.table[i]!)}」`), MAX_SETS, '组'), opening = !s.opened[seat]
      // 原来的组里，成员被分到不同地方的才算拆开；只在两端接牌不算
      const now = new Map(a.table.flatMap((set, i) => set.map((t) => [t, i] as const)))
      const broken = s.table.filter((set) => new Set(set.map((t) => now.get(t))).size > 1).length
      const names = brief(tiles.map(nameOfTile), MAX_TILES, '张')
      return {
        text: (opening ? `破冰，放下${made}，共 ${openingPoints(s.table, a.table)} 分` : `打出${names}，摆成${made}`) + (a.reserve !== undefined ? `，留组「${nameOfSet(a.table[a.reserve]!)}」` : ''),
        why: tiles.length === s.counts[seat] ? '这样正好把手牌全部出完' : opening && openingPoints(s.table, a.table) < OPEN_POINTS ? '试摆破冰，下回合仍只能用手牌新建组' : opening ? '破冰之后就能动桌面上的牌了' : broken ? `拆开桌面上 ${broken} 组重新拼，一次能出 ${tiles.length} 张` : changed.some((i) => a.table[i]!.some((t) => kept.has(t))) ? '接在桌面现成的牌组上，不用拆别的组' : '手里现成就有，直接摆上桌',
        targets: [...tiles.map((t) => `.rk [data-tile="${t}"]`), ...changed.filter((i) => s.table[i]).slice(0, MAX_SETS).map((i) => `.rk [data-set="${i}"]`)],
      }
    }
    case 'draw': return { text: '从牌池摸 1 张', why: s.opened[seat] ? '没有合适的组合要出，先摸一张' : `手里的牌还凑不满 ${threshold(s, seat)} 分，不能破冰`, targets: ['.rk [data-act="draw"]'] }
    case 'pass': return { text: '这回合不出牌', why: '牌池空了，也没有合适的组合要出', targets: ['.rk [data-act="draw"]'] }
    case 'timeout': return { text: s.left ? '时间到，自动摸 1 张' : '时间到，自动过' }
    case 'ready': return { text: '看完结果，准备下一局', targets: ['.rk [data-act="ready"]'] }
    case 'next': return { text: '等待时间到，开始下一局' }
  }
}

/** 各局得分相加就是总分；剩牌点数只作参考 */
export function summarize(s: RummiState): Summary {
  const one = s.rounds.length === 1
  return { breakdown: s.rounds.flatMap((r, i) => [
    { label: one ? '本局得分' : `第 ${i + 1} 局得分`, values: r.scores },
    { label: one ? '手里剩的点数' : `第 ${i + 1} 局剩牌点数`, values: r.pips, plain: true },
  ]) }
}
