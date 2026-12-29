import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { bandCol } from './rules'
import { bonuses, CENTER, COLOR_NAMES, colOf, FLOOR, floorPenalty, placeScore, spill, type AzulAction, type AzulState } from './rules'

export function explain(s: AzulState, seat: Seat, a: AzulAction): Explained {
  const b = s.boards[seat]!, n = (a.from === CENTER ? s.center : s.factories[a.from]!).filter((c) => c === a.color).length
  const from = a.from === CENTER ? '中央' : `工厂 ${a.from + 1} `
  const targets = [`[data-src="${a.from}"][data-color="${a.color}"]`]
  if (a.row < 0) {
    const had = b.floor.length, add = Math.min(FLOOR.length - had, n + Number(a.from === CENTER && s.marker))
    return { text: `从${from}拿 ${n} 块${COLOR_NAMES[a.color]}，放进地板线`, why: add ? `地板多占 ${add} 格，轮末多扣 ${floorPenalty(had) - floorPenalty(had + add)} 分` : '地板已经满了，不会再多扣分', targets }
  }
  const line = b.lines[a.row]!, lack = a.row + 1 - line.count - n, drop = spill(b, a.row, n)
  const col = colOf(a.row, a.color), wall = [...b.wall]
  wall[a.row * 5 + col] = 1
  const why = [
    lack <= 0 ? `正好填满第 ${a.row + 1} 行，轮末上墙约得 ${placeScore(wall, a.row, col).points + (col === bandCol(s) ? s.band! : 0)} 分` : `第 ${a.row + 1} 行还差 ${lack} 块就满`,
    drop ? `会有 ${drop} 块掉到地板` : '', a.from === CENTER && s.marker ? '同时拿到起始标记，有下一轮就由你先手' : '',
  ].filter(Boolean).join('；')
  return { text: `从${from}拿 ${n} 块${COLOR_NAMES[a.color]}，放第 ${a.row + 1} 行`, why, targets: [...targets, `[data-board="${seat}"] [data-cell="l${a.row}-0"]`] }
}
export function summarize(s: AzulState): Summary {
  const by = (kind: 'row' | 'col' | 'color') => s.boards.map((b) => bonuses(b.wall).filter((x) => x.kind === kind).reduce((sum, x) => sum + x.points, 0))
  const row = by('row'), col = by('col'), color = by('color'), lost = s.boards.map((b) => b.lost ?? 0)
  return { breakdown: [
    { label: '墙面落砖', values: s.boards.map((b, i) => b.score - row[i]! - col[i]! - color[i]! + lost[i]! - (b.extra ?? 0)) },
    ...(s.clean || s.band ? [{ label: '扩展奖励', values: s.boards.map(b => b.extra ?? 0) }] : []),
    { label: '完整横行', values: row }, { label: '完整竖列', values: col }, { label: '同色铺满', values: color },
    { label: '地板扣分', values: lost.map((n) => (n ? -n : 0)) },
  ] }
}
