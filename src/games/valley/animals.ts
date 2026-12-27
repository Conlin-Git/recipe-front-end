import { range } from '../shared/round'
import { board, groups, surface, names, type Cell } from './land'

// 规则书不含整副卡表。方桌栖息地图案：第一格是落点，其余按邻接方向旋转匹配。
export interface Pattern {
  name: string
  tiles: number[]
  angle: number
  track: number[]
}
export interface Card {
  id: number
  count: number
}
const species = [
  '白鹭',
  '水獭',
  '河狸',
  '翠鸟',
  '松鼠',
  '山雀',
  '飞狐',
  '啄木鸟',
  '草兔',
  '田鼠',
  '云雀',
  '麋鹿',
  '岩羊',
  '雪豹',
  '旱獭',
  '山鹰',
  '家燕',
  '花猫',
  '壁虎',
  '麻雀',
  '鲤鱼',
  '海狸',
  '水牛',
  '青蛙',
  '红狐',
  '浣熊',
  '画眉',
  '山猫',
  '野马',
  '驯鹿',
  '刺猬',
  '野雉',
]
// 个位是地形编号，十位是额外高度。0、1、2、4、5 分别是水、小树、田、矮山、建筑。
const habitat = [
  [0, 2],
  [0, 4],
  [0, 11],
  [0, 1, 2],
  [1, 2],
  [1, 4],
  [11, 0],
  [21, 4],
  [2, 1],
  [2, 0],
  [2, 4],
  [2, 11, 0],
  [4, 2],
  [14, 4],
  [4, 1],
  [24, 0],
  [5, 0],
  [5, 2],
  [5, 4],
  [5, 1, 2],
  [0, 0, 4],
  [0, 11, 1],
  [0, 2, 2],
  [0, 5, 1],
  [1, 1, 4],
  [11, 0, 2],
  [1, 2, 4],
  [11, 14],
  [2, 0, 4],
  [2, 14, 1],
  [2, 5, 0],
  [2, 2, 1],
]
export const patterns: Pattern[] = habitat.map((tiles, i) => ({
  name: species[i]!,
  tiles,
  angle: 1 + (i % 3),
  track: i === 0 || i === 8 ? [3, 7, 12] : tiles.length > 2 || tiles.some((t) => t > 10) ? [6, 15] : [4, 10],
}))
patterns.push({ name: '山灵', tiles: [14, 4], angle: 1, track: [0] }, { name: '田灵', tiles: [2, 2], angle: 1, track: [0] })
export const full = (c: Card) => c.count === patterns[c.id]!.track.length
export const brief = (id: number) => {
  const p = patterns[id]!
  return (
    p.tiles.map((t) => names[t % 10]! + ([1, 4].includes(t % 10) ? Math.floor(t / 10) + 1 : '')).join('·') +
    (p.tiles.length === 3 ? ['', ' △', ' 角', ' 直'][p.angle] : '')
  )
}
function fits(c: Cell, code: number) {
  const t = code % 10
  return surface(c) === t && (t === 5 ? c.stack.length === 2 : c.stack.length === 1 + Math.floor(code / 10))
}
export function allowed(field: Cell[], id: number, i: number) {
  const p = patterns[id]!,
    c = field[i]!
  if (c.cube || !fits(c, p.tiles[0]!)) return false
  const around = board(field).neighbours[i]!
  return range(6).some((k) =>
    p.tiles.slice(1).every((v, j) => {
      const at = around[(k + j * p.angle) % 6]!
      return at >= 0 && fits(field[at]!, v)
    }),
  )
}
export function value(c: Card, field: Cell[]) {
  if (!c.count) return 0
  if (c.id === 32) return field.filter((x) => surface(x) === 4 && x.stack.length >= 2).length * 4
  if (c.id === 33) return groups(field, (x) => surface(x) === 2).reduce((v, n) => v + (n >= 3 ? 10 : 2), 0)
  return patterns[c.id]!.track[c.count - 1]!
}
