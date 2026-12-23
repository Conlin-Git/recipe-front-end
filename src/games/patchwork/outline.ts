/** 拼块轮廓：沿外边描一圈，可以整体内缩并磨圆转角。用来画布的边缘和缝线。 */
import type { Cell } from '../shared/polyomino'

/** 一格在 SVG 里的边长 */
export const U = 20
type Point = [x: number, y: number]
const round = (n: number) => Math.round(n * 100) / 100

export function outline(cells: readonly Cell[], inset: number, radius: number): string {
  const on = new Set(cells.map(([r, c]) => `${r},${c}`)), has = (r: number, c: number) => on.has(`${r},${c}`)
  /** 顺时针的外边，按起点归类；布始终在前进方向的右手边 */
  const from = new Map<string, Point[]>()
  const edge = (a: Point, b: Point) => { const key = a.join(); from.set(key, [...(from.get(key) ?? []), b]) }
  for (const [r, c] of cells) {
    if (!has(r - 1, c)) edge([c, r], [c + 1, r])
    if (!has(r, c + 1)) edge([c + 1, r], [c + 1, r + 1])
    if (!has(r + 1, c)) edge([c + 1, r + 1], [c, r + 1])
    if (!has(r, c - 1)) edge([c, r + 1], [c, r])
  }
  const loops: Point[][] = []
  while (from.size) {
    const start = [...from.keys()][0]!, loop: Point[] = []
    let key = start
    let way: Point = [0, 0]
    do {
      const at = key.split(',').map(Number) as Point, exits = from.get(key)!
      // 两块布只在一个角相碰时有两条出路，先右转，保证各走各的
      const pick = Math.max(0, exits.findIndex((b) => b[0] - at[0] === -way[1] && b[1] - at[1] === way[0]))
      const [next] = exits.splice(pick, 1)
      if (!exits.length) from.delete(key)
      const dir: Point = [next![0] - at[0], next![1] - at[1]]
      if (dir[0] !== way[0] || dir[1] !== way[1]) loop.push(at)
      way = dir
      key = next!.join()
    } while (key !== start)
    // 起点可能落在直边中间
    const [a, b, z] = [loop[0]!, loop[1]!, loop.at(-1)!]
    if ((a[0] === b[0] && a[0] === z[0]) || (a[1] === b[1] && a[1] === z[1])) loop.shift()
    loops.push(loop)
  }
  return loops.map((loop) => {
    const n = loop.length, sign = (a: Point, b: Point): Point => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
    return loop.map((p, i) => {
      const before = sign(loop[(i - 1 + n) % n]!, p), after = sign(p, loop[(i + 1) % n]!)
      const x = p[0] * U + inset * (-before[1] - after[1]), y = p[1] * U + inset * (before[0] + after[0])
      const enter = `${round(x - before[0] * radius)} ${round(y - before[1] * radius)}`, leave = `${round(x + after[0] * radius)} ${round(y + after[1] * radius)}`
      return `${i ? 'L' : 'M'}${enter}Q${round(x)} ${round(y)} ${leave}`
    }).join('') + 'Z'
  }).join('')
}
