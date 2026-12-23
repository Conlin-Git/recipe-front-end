/** 时间轨的走法：把 54 格（起点加 53 格）排成蛇形或螺旋，返回每一格的行列。 */
import type { Cell } from '../shared/polyomino'
import { END } from './data'

/** 逐行折返，窄屏用 */
export function snake(cols: number): Cell[] {
  return Array.from({ length: END + 1 }, (_, i): Cell => { const row = Math.floor(i / cols), at = i % cols; return [row, row % 2 ? cols - 1 - at : at] })
}
/** 从左下角沿外圈往里绕，终点落在中间 */
export function spiral(cols: number, rows: number): Cell[] {
  const out: Cell[] = [], used = new Set<string>(), turns: Cell[] = [[0, 1], [-1, 0], [0, -1], [1, 0]]
  let [r, c] = [rows - 1, 0], way = 0
  while (out.length <= END) {
    out.push([r, c]); used.add(`${r},${c}`)
    const free = () => { const [nr, nc] = [r + turns[way]![0], c + turns[way]![1]]; return nr >= 0 && nc >= 0 && nr < rows && nc < cols && !used.has(`${nr},${nc}`) }
    if (!free()) { way = (way + 1) % 4; if (!free()) break }
    r += turns[way]![0]; c += turns[way]![1]
  }
  return out
}
