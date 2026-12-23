/** 布块的图形数据：外形、缝线、收入纽扣缝在哪几格，以及摆成指定朝向时的 SVG 变换。每块布只算一次。 */
import { orient, sizeOf, type Cell, type Pose } from '../shared/polyomino'
import { PATCHES } from './data'
import { outline, U } from './outline'
import { cellsOf } from './rules'

interface Art { body: string; seam: string; buttons: Cell[]; w: number; h: number }
const arts = new Map<number, Art>()
export function artOf(id: number): Art {
  const known = arts.get(id)
  if (known) return known
  const cells = cellsOf(id), { h, w } = sizeOf(cells)
  const far = ([r, c]: Cell) => (r + 0.5 - h / 2) ** 2 + (c + 0.5 - w / 2) ** 2
  const art = { body: outline(cells, 0.5, 2.6), seam: outline(cells, 3, 2), buttons: [...cells].sort((a, b) => far(a) - far(b)).slice(0, PATCHES[id]?.income ?? 0), w, h }
  arts.set(id, art)
  return art
}
/** 原始朝向的图先绕自己的中心翻面、旋转，再把左上角对齐到 (row, col) */
export function poseTransform(id: number, pose: Pose, row = 0, col = 0): string {
  const { h, w } = sizeOf(orient(cellsOf(id), pose)), base = artOf(id)
  return `translate(${(col + w / 2) * U} ${(row + h / 2) * U}) rotate(${pose.turn * 90}) scale(${pose.flipped ? -1 : 1} 1) translate(${(-base.w / 2) * U} ${(-base.h / 2) * U})`
}
