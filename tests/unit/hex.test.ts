import { expect, it } from 'vitest'
import { buildGrid, coastEdges, corner, distance, edgeKey, fromPixel, hexagon, hexKey, neighbor, neighbors, regions, toPixel, vertexKey } from '../../src/games/core/hex'

const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9

it('大六边形的格子、顶点、边数量符合公式，且编号不重复', () => {
  for (const [radius, cells, vertices, edges] of [[1, 7, 24, 30], [2, 19, 54, 72], [3, 37, 96, 132]] as const) {
    const g = buildGrid(hexagon(radius))
    expect([g.hexes.length, g.vertices.length, g.edges.length]).toEqual([cells, vertices, edges])
    expect(new Set(g.hexes.map(hexKey)).size).toBe(cells)
    expect(new Set(g.vertices.map((v) => `${v.x.toFixed(6)},${v.y.toFixed(6)}`)).size).toBe(vertices)
    expect(new Set(g.edges.map((e) => [e.a, e.b].sort((a, b) => a - b).join())).size).toBe(edges)
  }
})
it('同一个顶点、同一条边从不同格子出发得到相同编号与坐标', () => {
  const h = { q: 1, r: -2 }
  for (let i = 0; i < 6; i++) {
    const a = neighbor(h, i), b = neighbor(h, i + 1)
    // 边 i 是邻居的第 i+3 条边；顶点 i 是两个邻居各自的第 i+2、i+4 个顶点
    expect(edgeKey(h, i)).toBe(edgeKey(a, (i + 3) % 6))
    expect(vertexKey(h, i)).toBe(vertexKey(a, (i + 2) % 6))
    expect(vertexKey(h, i)).toBe(vertexKey(b, (i + 4) % 6))
    expect(near(corner(h, i), corner(a, (i + 2) % 6))).toBe(true)
    expect(near(corner(h, i), corner(b, (i + 4) % 6))).toBe(true)
  }
})
it('相邻关系互相对称：顶点最多 3 格 3 边，边连着 1 或 2 格', () => {
  const g = buildGrid(hexagon(2))
  g.vertices.forEach((v, i) => {
    expect(v.hexes.length).toBeGreaterThanOrEqual(1)
    expect(v.hexes.length).toBeLessThanOrEqual(3)
    expect(v.edges.length).toBe(v.vertices.length)
    expect([2, 3]).toContain(v.edges.length)
    for (const n of v.vertices) expect(g.vertices[n]!.vertices).toContain(i)
    for (const e of v.edges) expect([g.edges[e]!.a, g.edges[e]!.b]).toContain(i)
    for (const h of v.hexes) expect(g.hexVertices[h]).toContain(i)
  })
  g.adjacent.forEach((list, i) => list.forEach((n) => { expect(g.adjacent[n]).toContain(i); expect(distance(g.hexes[i]!, g.hexes[n]!)).toBe(1) }))
  expect(g.edges.filter((e) => e.hexes.length === 1)).toHaveLength(30)
})
it('海岸边首尾相接绕成一圈', () => {
  const g = buildGrid(hexagon(2)), ring = coastEdges(g)
  expect(ring).toHaveLength(30)
  ring.forEach((e, i) => { const a = g.edges[e]!, b = g.edges[ring[(i + 1) % 30]!]!; expect([a.a, a.b].filter((v) => v === b.a || v === b.b)).toHaveLength(1) })
})
it('距离与像素换算', () => {
  expect(distance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3)
  expect(distance({ q: -2, r: 2 }, { q: 2, r: -2 })).toBe(4)
  for (const h of hexagon(4)) {
    const p = toPixel(h, 23)
    expect(fromPixel(p, 23)).toEqual(h)
    // 朝任意顶点方向偏移不到内切圆半径，仍然落在本格
    for (let i = 0; i < 6; i++) expect(fromPixel({ x: p.x + 18 * Math.cos(i + 0.3), y: p.y + 18 * Math.sin(i + 0.3) }, 23)).toEqual(h)
  }
  expect(neighbors({ q: 0, r: 0 }).map((n) => distance({ q: 0, r: 0 }, n))).toEqual([1, 1, 1, 1, 1, 1])
})
it('区域划分只合并相连的同类格子', () => {
  const g = buildGrid(hexagon(1))
  // 一圈交替两种颜色：同色互不相邻；中心单独一种
  const kinds = g.hexes.map((h): string => (h.q === 0 && h.r === 0 ? 'c' : ''))
  const ring = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]].map(([q, r]) => g.index.get(`${q},${r}`)!)
  ring.forEach((i, k) => { kinds[i] = k % 2 ? 'a' : 'b' })
  expect(regions(g, kinds).list).toHaveLength(7)
  ring.slice(0, 3).forEach((i) => { kinds[i] = 'a' })
  expect(regions(g, kinds).list.map((l) => l.length).sort()).toEqual([1, 1, 5])
})
