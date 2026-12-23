/** 七种方块：形状、SRS 旋转与踢墙表、7-Bag 发牌顺序。坐标一律 x 向右、y 向上。 */
import { rngFrom, shuffle } from '../core/rng'

/** 编号同时是场地里的格子颜色；8 是垃圾行，0 是空格 */
export const I = 1, O = 2, T = 3, S = 4, Z = 5, J = 6, L = 7, JUNK = 8
export const NAMES = ['', 'I', 'O', 'T', 'S', 'Z', 'J', 'L']
export type Cell = readonly [x: number, y: number]

/** 出生朝向，I 和 O 画在 4×4 的框里，其余在 3×3 的框里 */
const SPAWN: Record<number, Cell[]> = {
  [I]: [[0, 2], [1, 2], [2, 2], [3, 2]],
  [O]: [[1, 1], [2, 1], [1, 2], [2, 2]],
  [T]: [[0, 1], [1, 1], [2, 1], [1, 2]],
  [S]: [[0, 1], [1, 1], [1, 2], [2, 2]],
  [Z]: [[0, 2], [1, 2], [1, 1], [2, 1]],
  [J]: [[0, 2], [0, 1], [1, 1], [2, 1]],
  [L]: [[2, 2], [0, 1], [1, 1], [2, 1]],
}
const turn = (cells: Cell[], size: number): Cell[] => cells.map(([x, y]) => [y, size - 1 - x] as const)
/** SHAPES[方块][朝向]：0 出生，1 右转一次，2 倒置，3 左转一次 */
export const SHAPES: Cell[][][] = Array.from({ length: 8 }, (_, type) => {
  const base = SPAWN[type]
  if (!base) return []
  if (type === O) return [base, base, base, base]
  const out = [base]
  for (let i = 1; i < 4; i++) out.push(turn(out[i - 1]!, type === I ? 4 : 3))
  return out
})

/** 标准 SRS 踢墙表，键为「起始朝向 × 4 + 目标朝向」，依次试五个偏移 */
const JLSTZ: Record<number, Cell[]> = {
  1: [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  4: [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  6: [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  9: [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  11: [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  14: [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  12: [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  3: [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
}
const LONG: Record<number, Cell[]> = {
  1: [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  4: [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  6: [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  9: [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  11: [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  14: [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  12: [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  3: [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
}
const STAY: Cell[] = [[0, 0]]
export const kicksOf = (type: number, from: number, to: number): Cell[] => (type === O ? STAY : (type === I ? LONG : JLSTZ)[from * 4 + to]!)

/** 第 n 袋的七块。每袋只由种子和袋号决定，所以存档、对手回放都不用记录随机数状态 */
export const bagOf = (seed: number, n: number): number[] => shuffle(rngFrom((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0), [I, O, T, S, Z, J, L])
/** 整局的第 k 块，从 0 数起 */
export const pieceAt = (seed: number, k: number): number => bagOf(seed, Math.floor(k / 7))[k % 7]!
