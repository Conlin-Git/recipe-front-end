/**
 * 六边形棋盘引擎（尖顶朝上，轴向坐标 q / r，屏幕 y 轴向下）。
 *
 * 顶点是三块六边形的交汇处，边是两块六边形的交界处。把参与交汇的坐标相加，
 * 得到的整数对与从哪一块出发无关，天然就是唯一编号，不需要浮点比较。
 */
export interface Hex { q: number; r: number }
export interface Point { x: number; y: number }

const SQRT3 = Math.sqrt(3)
/** 顺时针：右、右下、左下、左、左上、右上。第 i 条边朝向 DIRS[i]，第 i 个顶点夹在边 i 与边 i+1 之间。 */
export const DIRS: readonly Hex[] = [{ q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 }, { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 }]
const dir = (i: number) => DIRS[((i % 6) + 6) % 6]!

export const hexKey = (h: Hex) => `${h.q},${h.r}`
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r })
export const neighbor = (h: Hex, i: number): Hex => add(h, dir(i))
export const neighbors = (h: Hex): Hex[] => DIRS.map((d) => add(h, d))
export const distance = (a: Hex, b: Hex) => {
  const q = a.q - b.q, r = a.r - b.r
  return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2
}
/** 半径为 radius 的大六边形，按从上到下、从左到右排列；半径 2 有 19 格，半径 3 有 37 格。 */
export function hexagon(radius: number): Hex[] {
  const out: Hex[] = []
  for (let r = -radius; r <= radius; r++) for (let q = Math.max(-radius, -radius - r); q <= Math.min(radius, radius - r); q++) out.push({ q, r })
  return out
}

/** 中心点像素坐标；size 为中心到顶点的距离 */
export const toPixel = (h: Hex, size = 1): Point => ({ x: size * SQRT3 * (h.q + h.r / 2), y: size * 1.5 * h.r })
export function fromPixel(p: Point, size = 1): Hex {
  const r = p.y / (1.5 * size), q = p.x / (SQRT3 * size) - r / 2, s = -q - r
  let rq = Math.round(q), rr = Math.round(r)
  const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s)
  // 三轴之和必须为 0：误差最大的那一轴由另外两轴反推
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return { q: rq + 0, r: rr + 0 }
}
/** 第 i 个顶点，角度 30° + 60°·i */
export function corner(h: Hex, i: number, size = 1): Point {
  const c = toPixel(h, size), a = (Math.PI / 180) * (30 + 60 * i)
  return { x: c.x + size * Math.cos(a), y: c.y + size * Math.sin(a) }
}
/** SVG polygon 的 points；inset 向内收缩，用来留出缝隙 */
export function hexPoints(center: Point, size: number, inset = 0): string {
  return Array.from({ length: 6 }, (_, i) => corner({ q: 0, r: 0 }, i, size - inset)).map((p) => `${(center.x + p.x).toFixed(2)},${(center.y + p.y).toFixed(2)}`).join(' ')
}
export const vertexKey = (h: Hex, i: number) => { const a = dir(i), b = dir(i + 1); return `${3 * h.q + a.q + b.q},${3 * h.r + a.r + b.r}` }
export const edgeKey = (h: Hex, i: number) => { const d = dir(i); return `${2 * h.q + d.q},${2 * h.r + d.r}` }

export interface GridVertex extends Point { hexes: number[]; edges: number[]; vertices: number[] }
export interface GridEdge extends Point { a: number; b: number; hexes: number[] }
export interface HexGrid {
  hexes: Hex[]
  index: Map<string, number>
  /** 每格相邻的格子编号（只含棋盘内） */
  adjacent: number[][]
  vertices: GridVertex[]
  edges: GridEdge[]
  hexVertices: number[][]
  hexEdges: number[][]
}
/** 给一组格子建立顶点、边的连续编号与相邻关系；坐标为 size = 1 时的像素位置。 */
export function buildGrid(hexes: Hex[]): HexGrid {
  const index = new Map(hexes.map((h, i) => [hexKey(h), i]))
  const vertexId = new Map<string, number>(), edgeId = new Map<string, number>()
  const vertices: GridVertex[] = [], edges: GridEdge[] = []
  const hexVertices = hexes.map((h, hi) => DIRS.map((_, i) => {
    const key = vertexKey(h, i)
    let id = vertexId.get(key)
    if (id === undefined) { id = vertices.length; vertexId.set(key, id); vertices.push({ ...corner(h, i), hexes: [], edges: [], vertices: [] }) }
    vertices[id]!.hexes.push(hi)
    return id
  }))
  const hexEdges = hexes.map((h, hi) => DIRS.map((_, i) => {
    const key = edgeKey(h, i)
    let id = edgeId.get(key)
    if (id === undefined) {
      id = edges.length
      edgeId.set(key, id)
      const a = hexVertices[hi]![(i + 5) % 6]!, b = hexVertices[hi]![i]!
      const va = vertices[a]!, vb = vertices[b]!
      edges.push({ a, b, x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, hexes: [] })
      va.edges.push(id); vb.edges.push(id)
      va.vertices.push(b); vb.vertices.push(a)
    }
    edges[id]!.hexes.push(hi)
    return id
  }))
  const adjacent = hexes.map((h) => neighbors(h).map((n) => index.get(hexKey(n))).filter((i) => i !== undefined))
  return { hexes, index, adjacent, vertices, edges, hexVertices, hexEdges }
}
/** 外围的边，按顺时针环绕排列（港口沿海岸均匀分布时使用） */
export function coastEdges(grid: HexGrid): number[] {
  return grid.edges.map((e, i) => ({ i, e })).filter(({ e }) => e.hexes.length === 1)
    .sort((a, b) => Math.atan2(a.e.y, a.e.x) - Math.atan2(b.e.y, b.e.x)).map(({ i }) => i)
}
/** 把同类且相连的格子划成区域，返回每格所属区域编号与各区域的格子列表 */
export function regions<T>(grid: Pick<HexGrid, 'adjacent'>, kinds: readonly T[]): { of: number[]; list: number[][] } {
  const of = kinds.map(() => -1)
  const list: number[][] = []
  for (let i = 0; i < kinds.length; i++) {
    if (of[i] !== -1) continue
    const cells = [i]
    of[i] = list.length
    for (let k = 0; k < cells.length; k++) for (const n of grid.adjacent[cells[k]!]!) if (of[n] === -1 && kinds[n] === kinds[i]) { of[n] = list.length; cells.push(n) }
    list.push(cells)
  }
  return { of, list }
}
