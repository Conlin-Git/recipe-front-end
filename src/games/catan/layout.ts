/** 岛屿的画面几何：棋盘绘制和「提示一步」的高亮共用。 */
import { hexPoints, toPixel, type Point } from '../core/hex'
import { GRID } from './data'

export const S = 62, W = 680, H = 628
export const at = (p: Point, k = S) => ({ x: W / 2 + p.x * k, y: H / 2 + p.y * k })
export const centers = GRID.hexes.map((h) => at(toPixel(h)))
export const verts = GRID.vertices.map((v) => at(v))
export const mids = GRID.edges.map((e) => at(e))
export { hexPoints }
