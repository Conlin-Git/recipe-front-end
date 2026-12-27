/** 解说、预放时的得失说明、终局明细。完整局面和脱敏局面都能用。 */
import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { EDGE_NAMES, KIND_NAMES, TURNED, TYPES, type FeatKind } from './data'
import { infill, boardOf, claimable, closed, closedPoints, closings, finalPoints, freeMen, menIn, type CcAction, type CcState, type Settled, type Spot } from './rules'

export const sizeText = (kind: FeatKind, tiles: number, shields = 0) => (kind === 'cloister' ? '修道院' : `${tiles} 块的${KIND_NAMES[kind]}${shields ? `（${shields} 面盾）` : ''}`)

export interface Outlook {
  /** 放下就闭合、已经有人占的：马上得分 */
  scoring: Settled[]
  /** 放下就闭合、还没人占的：派米宝上去就能得分 */
  vacant: Settled[]
}
/** 手上这块放到这里，会不会立即得分 */
export function outlookOf(s: CcState, seat: Seat, spot: Spot): Outlook {
  const done = closings([...s.tiles, { t: s.hand!, x: spot.x, y: spot.y, r: spot.r, seat }], s.men)
  return { scoring: done.filter((d) => d.winners.length), vacant: done.filter((d) => !d.winners.length) }
}
/** 一句话说清预放的结果。name 把座位换成称呼，解说里用 @n 交给外壳替换 */
export function outlookText({ scoring, vacant }: Outlook, free: number, name: (seat: Seat) => string): string {
  if (scoring.length) return scoring.map((d) => `闭合 ${sizeText(d.group.kind, d.group.tiles.length, d.group.shields)}，${d.winners.map(name).join('、')}得 ${d.points} 分`).join('；')
  if (vacant.length) return `闭合 ${vacant.map((d) => sizeText(d.group.kind, d.group.tiles.length, d.group.shields)).join('和')}，${free ? `派米宝上去得 ${Math.max(...vacant.map((d) => d.points))} 分` : '可惜手上没有米宝'}`
  return ''
}
/** 这个朝向四条边是什么 */
export const facing = (t: number, r: number) => ['上', '右', '下', '左'].map((d, s) => `${d}${EDGE_NAMES[TURNED[t]![r]!.edges[s]!]}`).join(' ')

function placeText(s: CcState, seat: Seat, a: Spot): Explained {
  const t = s.hand!, look = outlookOf(s, seat, a)
  const tiles = [...s.tiles, { t, x: a.x, y: a.y, r: a.r, seat }], board = boardOf(tiles), last = tiles.length - 1
  // 没有闭合时，说清它给谁的城或路添了一块
  const joined = [...new Set(board.of[last]!)].map((id) => board.groups[id]!).filter((g) => !closed(g) && g.kind !== 'field' && menIn(board, s.men, g.id).length)
  const grows = joined.map((g) => `${KIND_NAMES[g.kind]}扩大到 ${g.tiles.length} 块（${[...new Set(menIn(board, s.men, g.id).map((m) => `@${m.seat}`))].join('、')}占着）`)
  const result = outlookText(look, freeMen(s, seat), (n) => `@${n}`)
  return {
    text: `放下「${TYPES[t]!.name}」${result ? `，${result}` : ''}`,
    why: `朝向：${facing(t, a.r)}${grows.length ? `；${grows.join('，')}` : ''}`,
    targets: [`[data-cell="${a.x},${a.y}"]`],
  }
}
const ROLE: Record<FeatKind, string> = { city: '城里', road: '路上', cloister: '修道院里', field: '草地上当农夫' }

export function explain(s: CcState, seat: Seat, a: CcAction): Explained {
  if (a.type === 'place') return s.hand === null ? { text: '放下一块地形' } : placeText(s, seat, a)
  const board = boardOf(s.tiles), last = s.tiles.length - 1
  if (a.type === 'recall') return { text:'召回一枚米宝', why:'放弃原占领权，留待以后派遣', targets:['[data-man="' + a.tile + '-' + a.feat + '"]'] }
  if (a.type === 'skip') {
    if (infill(s)) return { text:'不派米宝，得补缺奖 ' + infill(s) + ' 分', targets:['[data-skip]'] }
    const free = freeMen(s, seat)
    return { text: '这回合不放米宝', why: free <= 2 ? `手上只剩 ${free} 个，留着等更好的位置` : claimable(s, seat).length ? '能占的地方不划算，先把米宝留在手上' : '没有能占的地方', targets: ['[data-skip]'] }
  }
  const group = board.groups[board.of[last]![a.feat]!]!, { kind } = group
  const why = closed(group) ? `已经闭合，马上得 ${closedPoints(group)} 分并收回米宝`
    : kind === 'field' ? `眼下挨着 ${group.cities.length} 座城，其中 ${group.cities.filter((c) => closed(board.groups[c]!)).length} 座已闭合；终局每座 3 分，农夫不会收回`
      : kind === 'cloister' ? `周围已有 ${9 - group.open - 1} 块，九格补满得 9 分`
        : `现在 ${group.tiles.length} 块，还有 ${group.open} 处没接上；${kind === 'city' ? '闭合后每块和每面盾各 2 分' : '每块 1 分'}`
  return { text: `把米宝派到${ROLE[kind]}`, why, targets: [`[data-feat="${a.feat}"]`] }
}

export const PARTS: Array<{ kind: FeatKind; label: string }> = [{ kind: 'city', label: '城堡' }, { kind: 'road', label: '道路' }, { kind: 'cloister', label: '修道院' }, { kind: 'field', label: '草地' }]
export function summarize(s: CcState): Summary {
  return { breakdown: [
    ...(s.fill ? [{ label:'补缺奖', values:s.points.map(p => p.fill ?? 0) }] : []),
    ...PARTS.map(({ kind, label }) => ({ label, values: s.points.map((p) => p[kind]) })),
    { label: '终局还在外面的米宝', values: s.points.map((_, seat) => s.men.filter((m) => m.seat === seat).length), plain: true },
  ] }
}
/** 选米宝位置时，每个圆点下面的小字 */
export function spotNote(s: CcState, feat: number, name: (seat: Seat) => string): { open: boolean; note: string; tip: string } {
  const board = boardOf(s.tiles), last = s.tiles.length - 1, group = board.groups[board.of[last]![feat]!]!, { kind } = group
  const there = [...new Set(menIn(board, s.men, group.id).map((m) => m.seat))]
  if (there.length) return { open: false, note: `${there.length > 1 ? `${there.length} 家` : name(there[0]!)}占`, tip: `和它相连的${KIND_NAMES[kind]}上已经有${there.map(name).join('、')}的米宝，不能再放` }
  if (kind === 'field' && s.noFarmers) return { open: false, note: '不放', tip: '这一局的房规是不放农夫' }
  if (closed(group)) return { open: true, note: `得 ${closedPoints(group)} 分`, tip: '已经闭合，放上去马上得分，米宝随即收回' }
  const now = finalPoints(board, group)
  return { open: true, note: '空着', tip: kind === 'field' ? `没人占。农夫要躺到终局，眼下这片草地值 ${now} 分` : `没人占。眼下值 ${now} 分，闭合后米宝会回来` }
}
