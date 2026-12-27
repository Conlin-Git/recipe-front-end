import { range } from '../shared/round'
// 平顶六边形，奇数列下移半格。A 面 23 格，B 面 25 格。
export const paint = ['#8bcadd', '#98c778', '#f8d364', '#b78b61', '#a2adb4', '#eb8863']
export const names = ['水', '树', '田', '木', '山', '屋']
export type Cell = { stack: number[]; cube: boolean }
export const surface = (cell: Cell) => cell.stack.at(-1) ?? -1
export const shape = (islands: boolean) => range(islands ? 7 : 5).map((q) => (islands ? 4 : 5) - (q % 2))
function geometry(side: boolean) {
  const pos = shape(side).flatMap((n, x) => range(n).map((row) => ({ x, y: 2 * row + (x % 2) })))
  const neighbours = pos.map(({ x, y }) =>
    [
      [0, -2],
      [1, -1],
      [1, 1],
      [0, 2],
      [-1, 1],
      [-1, -1],
    ].map(([a, b]) => pos.findIndex((c) => c.x === x + a! && c.y === y + b!)),
  )
  const edges = neighbours.map((row) => row.filter((i) => i >= 0))
  return { pos, neighbours, edges }
}
export const boards = [geometry(false), geometry(true)]
export const board = (field: Cell[]) => boards[Number(field.length === 25)]!
export function legal(c: Cell, t: number) {
  if (c.cube) return false
  const h = c.stack.length,
    base = surface(c)
  if (!h) return true
  if (t === 1) return base === 3 && h <= 2
  if (t === 4) return base === 4 && h < 3
  if (t === 3) return base === 3 && h === 1
  return t === 5 && h === 1 && [3, 4, 5].includes(base)
}
export const blank = (side: boolean) => boards[+side]!.pos.map((): Cell => ({ stack: [], cube: false }))
export function groups(field: Cell[], match: (c: Cell) => boolean) {
  const edges = board(field).edges,
    seen = new Set<number>(),
    sizes: number[] = []
  field.forEach((c, i) => {
    if (!match(c) || seen.has(i)) return
    const q = [i]
    seen.add(i)
    for (const v of q)
      for (const j of edges[v]!)
        if (!seen.has(j) && match(field[j]!)) {
          seen.add(j)
          q.push(j)
        }
    sizes.push(q.length)
  })
  return sizes
}
// 河流取连通水域各对端点间的最短路中最长的一条，不能绕环刷分。
export function river(field: Cell[]) {
  const edges = board(field).edges
  let longest = 0
  field.forEach((c, i) => {
    if (surface(c) !== 0) return
    const q = [i],
      dist = new Map([[i, 1]])
    for (const v of q) {
      const len = dist.get(v)!
      longest = Math.max(longest, len)
      for (const u of edges[v]!)
        if (!dist.has(u) && surface(field[u]!) === 0) {
          dist.set(u, len + 1)
          q.push(u)
        }
    }
  })
  return longest > 6 ? 15 + 4 * (longest - 6) : [0, 0, 2, 5, 8, 11, 15][longest]!
}
export function landscape(field: Cell[]) {
  const edges = board(field).edges
  let trees = 0,
    mountains = 0,
    houses = 0
  field.forEach((c, i) => {
    const top = surface(c),
      h = c.stack.length
    if (top === 1) trees += [0, 1, 3, 7][h]!
    if (top === 4 && edges[i]!.some((j) => surface(field[j]!) === 4)) mountains += [0, 1, 3, 7][h]!
    if (top === 5 && h === 2 && new Set(edges[i]!.map((j) => surface(field[j]!)).filter((t) => t >= 0)).size >= 3)
      houses += 5
  })
  const fields = groups(field, (c) => surface(c) === 2).filter((n) => n >= 2).length * 5
  const water = field.length === 25 ? 5 * Math.max(1, groups(field, (c) => surface(c) !== 0).length) : river(field)
  return [trees, mountains, fields, houses, water]
}
