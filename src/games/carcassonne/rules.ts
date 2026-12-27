/** 规则：由放置记录推出相连的城、路、草地，判断能不能放、谁占着、闭合得多少分。全部纯函数。 */
import type { Seat } from '../core/types'
import { KIND_NAMES, MAX_FEATS, MEN, STEP, TURNED, TYPES, type FeatKind } from './data'

export interface Placed { t: number; x: number; y: number; r: number; /** 起始块没有主人 */ seat: Seat | null }
export interface Man { seat: Seat; tile: number; feat: number }
export type Points = Record<FeatKind, number> & { fill?: number }
export interface CcOptions { noFarmers: boolean; quick: boolean; extVersion?: number; xInfill?: number; xRecall?: number }
export interface CcState extends CcOptions {
  fill?: number
  recalls?: number[]
  players: number
  /** 按放下的先后排列，序号就是编号；第 0 块是起始块 */
  tiles: Placed[]
  men: Man[]
  points: Points[]
  /** 剩下的牌，对外只给张数 */
  deck: number[]
  left: number
  /** 因为没地方放而弃掉的牌，所有人都看得见 */
  dropped: number[]
  /** 手上这张；放下以后是 null */
  hand: number | null
  turn: Seat
  stage: 'tile' | 'man' | 'over'
}
export interface Spot { x: number; y: number; r: number }
export type CcAction = ({ type: 'place' } & Spot) | { type: 'claim'; feat: number } | { type: 'skip' } | { type:'recall'; tile:number; feat:number }

/** 一座城、一条路、一片草地，或一座修道院 */
export interface Group {
  id: number
  kind: FeatKind
  nodes: Array<readonly [tile: number, feat: number]>
  /** 去重后的地形块编号 */
  tiles: number[]
  shields: number
  /** 城、路：还没接上的边数；修道院：周围还缺几块；草地恒为 0，看 kind 判断 */
  open: number
  /** 草地接触到的城（组号，去重） */
  cities: number[]
}
export interface Board { at: Map<number, number>; of: number[][]; groups: Group[] }

export const cellKey = (x: number, y: number) => (x + 500) * 1001 + y + 500
export const closed = (g: Group) => g.kind !== 'field' && g.open === 0

const cache = new WeakMap<Placed[], Board>()
export function boardOf(tiles: Placed[]): Board {
  const old = cache.get(tiles)
  if (old) return old
  const at = new Map<number, number>()
  tiles.forEach((p, i) => at.set(cellKey(p.x, p.y), i))
  const parent = Array.from({ length: tiles.length * MAX_FEATS }, (_, i) => i)
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]!]!; a = parent[a]! } return a }
  const link = (i: number, f: number, j: number, g: number) => { if (f >= 0 && g >= 0) parent[find(i * MAX_FEATS + f)] = find(j * MAX_FEATS + g) }
  tiles.forEach((p, i) => {
    const a = TURNED[p.t]![p.r]!
    // 只看右边和下边，每条接缝处理一次
    for (const s of [1, 2]) {
      const j = at.get(cellKey(p.x + STEP[s]![0], p.y + STEP[s]![1]))
      if (j === undefined) continue
      const b = TURNED[tiles[j]!.t]![tiles[j]!.r]!, o = s + 2 & 3
      link(i, a.side[s]!, j, b.side[o]!)
      // 两块的半边是镜像：这边先遇到的，贴着那边后遇到的
      link(i, a.half[2 * s]!, j, b.half[2 * o + 1]!)
      link(i, a.half[2 * s + 1]!, j, b.half[2 * o]!)
    }
  })
  const groups: Group[] = [], idOf = new Map<number, number>()
  const of = tiles.map((p, i) => TYPES[p.t]!.feats.map((f, k) => {
    const root = find(i * MAX_FEATS + k)
    let id = idOf.get(root)
    if (id === undefined) { id = groups.length; idOf.set(root, id); groups.push({ id, kind: f.kind, nodes: [], tiles: [], shields: 0, open: 0, cities: [] }) }
    const g = groups[id]!
    g.nodes.push([i, k])
    if (g.tiles[g.tiles.length - 1] !== i) g.tiles.push(i)
    if (f.shield) g.shields++
    for (const s of f.sides) { const d = STEP[(s + p.r) % 4]!; if (!at.has(cellKey(p.x + d[0], p.y + d[1]))) g.open++ }
    if (f.kind === 'cloister') g.open = 9 - around(at, p.x, p.y).length
    return id
  }))
  for (const g of groups) if (g.kind === 'field') g.cities = [...new Set(g.nodes.flatMap(([i, k]) => TYPES[tiles[i]!.t]!.feats[k]!.cities.map((c) => of[i]![c]!)))]
  const board = { at, of, groups }
  cache.set(tiles, board)
  return board
}
/** 终局升旗的地方：每座闭合的城挑一处；一座都没有时，就升在起始块那座城上 */
export function castles(tiles: Placed[]): Array<readonly [tile: number, feat: number]> {
  const done = boardOf(tiles).groups.filter((g) => g.kind === 'city' && closed(g)).map((g) => g.nodes[Math.floor((g.nodes.length - 1) / 2)]!)
  return done.length ? done : [[0, TYPES[tiles[0]!.t]!.feats.findIndex((f) => f.kind === 'city')]]
}
/** 以某格为中心的九格里已有的块，含中心自己 */
export function around(at: Map<number, number>, x: number, y: number): number[] {
  const out: number[] = []
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const i = at.get(cellKey(x + dx, y + dy)); if (i !== undefined) out.push(i) }
  return out
}

// ---------------- 放地形块 ----------------

export function spotProblem(tiles: Placed[], t: number, { x, y, r }: Spot): string | null {
  const { at } = boardOf(tiles)
  if (at.has(cellKey(x, y))) return '这里已经有地形块了'
  const edges = TURNED[t]![r]!.edges
  let touch = 0
  for (let s = 0; s < 4; s++) {
    const j = at.get(cellKey(x + STEP[s]![0], y + STEP[s]![1]))
    if (j === undefined) continue
    touch++
    if (TURNED[tiles[j]!.t]![tiles[j]!.r]!.edges[s + 2 & 3] !== edges[s]) return '边对不上：城要接城，路要接路，草要接草'
  }
  return touch ? null : '要挨着已经放下的地形块'
}
/** 挨着已有块的空格 */
export function rim(tiles: Placed[]): Array<{ x: number; y: number }> {
  const { at } = boardOf(tiles), seen = new Set<number>(), out: Array<{ x: number; y: number }> = []
  for (const p of tiles) for (const [dx, dy] of STEP) {
    const x = p.x + dx, y = p.y + dy, k = cellKey(x, y)
    if (!at.has(k) && !seen.has(k)) { seen.add(k); out.push({ x, y }) }
  }
  return out
}
/** 所有放法；转过去看起来一样的方向只算一种 */
export function spotsFor(tiles: Placed[], t: number): Spot[] {
  const out: Spot[] = []
  for (const c of rim(tiles)) for (let r = 0; r < TYPES[t]!.turns; r++) if (!spotProblem(tiles, t, { ...c, r })) out.push({ ...c, r })
  return out
}
export const canPlace = (tiles: Placed[], t: number) => rim(tiles).some((c) => [0, 1, 2, 3].some((r) => r < TYPES[t]!.turns && !spotProblem(tiles, t, { ...c, r })))

// ---------------- 米宝 ----------------

export const freeMen = (s: Pick<CcState, 'men'>, seat: Seat) => MEN - s.men.filter((m) => m.seat === seat).length
export const menIn = (board: Board, men: Man[], group: number) => men.filter((m) => board.of[m.tile]![m.feat] === group)
/** 米宝最多的座位，并列都算；没人占是空数组 */
export function leaders(men: Man[]): Seat[] {
  const count = new Map<Seat, number>()
  for (const m of men) count.set(m.seat, (count.get(m.seat) ?? 0) + 1)
  const top = Math.max(0, ...count.values())
  return [...count].filter(([, n]) => n === top).map(([seat]) => seat).sort((a, b) => a - b)
}
export function claimProblem(s: CcState, seat: Seat, feat: number, graph?: Board): string | null {
  const last = s.tiles.length - 1, f = TYPES[s.tiles[last]!.t]!.feats[feat]
  if (!f) return '这一块上没有这个地方'
  if (f.kind === 'field' && s.noFarmers) return '这一局不放农夫，草地不能占'
  if (!freeMen(s, seat)) return '手上没有米宝了，等闭合后收回来再放'
  const board = graph ?? boardOf(s.tiles), there = menIn(board, s.men, board.of[last]![feat]!)
  if (there.length) return f.kind === 'cloister' ? '修道院里已经有米宝了' : `和它相连的${KIND_NAMES[f.kind]}上已经有米宝了`
  return null
}
/** 刚放下的这块上还能占哪些地方 */
export function claimable(s: CcState, seat: Seat) {
  if (!freeMen(s, seat)) return []
  const board = boardOf(s.tiles)
  return TYPES[s.tiles[s.tiles.length - 1]!.t]!.feats.map((_, i) => i).filter(i => !claimProblem(s, seat, i, board))
}

export function adjacencies(tiles: Placed[], spot: Pick<Spot, 'x' | 'y'>) {
  const board = boardOf(tiles)
  return STEP.filter(([dx,dy]) => board.at.has(cellKey(spot.x + dx, spot.y + dy))).length
}
export const infill = (s: CcState) => s.fill && adjacencies(s.tiles, s.tiles.at(-1)!) >= 3 ? s.fill : 0

export function recallable(s: CcState, seat: Seat) {
  if (!s.recalls?.[seat] || s.stage !== 'man') return []
  const board = boardOf(s.tiles)
  return s.men.filter(m => {
    const g = board.groups[board.of[m.tile]![m.feat]!]!
    return m.seat === seat && !closed(g) && (g.kind === 'city' || g.kind === 'road')
  })
}

// ---------------- 算分 ----------------

/** 闭合时的分 */
export function closedPoints(g: Group): number {
  return g.kind === 'city' ? 2 * (g.tiles.length + g.shields) : g.kind === 'road' ? g.tiles.length : g.kind === 'cloister' ? 9 : 0
}
/** 对局结束时没闭合的分；草地按接触到的闭合城算 */
export function finalPoints(board: Board, g: Group): number {
  if (g.kind === 'field') return 3 * g.cities.filter((c) => closed(board.groups[c]!)).length
  if (closed(g)) return closedPoints(g)
  return g.kind === 'cloister' ? 9 - g.open : g.tiles.length + g.shields
}
export interface Settled { group: Group; points: number; winners: Seat[]; men: Man[] }
/** 最后放下的一块让哪些城、路、修道院闭合了，不管有没有人占 */
export function closings(tiles: Placed[], men: Man[]): Settled[] {
  const board = boardOf(tiles), last = tiles[tiles.length - 1]!
  const ids = new Set(board.of[tiles.length - 1]!)
  for (const i of around(board.at, last.x, last.y)) TYPES[tiles[i]!.t]!.feats.forEach((f, k) => { if (f.kind === 'cloister') ids.add(board.of[i]![k]!) })
  return [...ids].map((id) => board.groups[id]!).filter(closed).map((group) => {
    const there = menIn(board, men, group.id)
    return { group, points: closedPoints(group), winners: leaders(there), men: there }
  })
}
/** 终局时还有米宝的每一处，按 路、城、修道院、草地 排好 */
export function finals(s: Pick<CcState, 'tiles' | 'men'>): Settled[] {
  const board = boardOf(s.tiles), ids = [...new Set(s.men.map((m) => board.of[m.tile]![m.feat]!))]
  const order: FeatKind[] = ['road', 'city', 'cloister', 'field']
  return ids.map((id) => {
    const group = board.groups[id]!, there = menIn(board, s.men, id)
    return { group, points: finalPoints(board, group), winners: leaders(there), men: there }
  }).sort((a, b) => order.indexOf(a.group.kind) - order.indexOf(b.group.kind) || a.points - b.points || a.group.id - b.group.id)
}
export const totalOf = (p: Points) => p.city + p.road + p.cloister + p.field + (p.fill ?? 0)
export function award(points: Points[], settled: Settled[]): Points[] {
  const out = points.map((p) => ({ ...p }))
  for (const { group, points: n, winners } of settled) for (const seat of winners) out[seat]![group.kind] += n
  return out
}
