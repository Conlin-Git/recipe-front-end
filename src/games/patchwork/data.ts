/** 33 块布与时间轨的数据。形状、价格、时间、收入都是为本作单独配平的一套，33 个形状互不相同（旋转、翻面后也不同）。 */
import type { Cell } from '../shared/polyomino'

/** 被子边长 */
export const SIZE = 9
export const CELLS = SIZE * SIZE
/** 时间轨终点；起点是 0 */
export const END = 53
/** 走过或停在这些格子时，按被子上的纽扣收入领纽扣 */
export const INCOME_AT: readonly number[] = [5, 11, 17, 23, 29, 35, 41, 47, 53]
/** 第一个走过或停在这些格子的人拿走 1×1 皮补丁 */
export const LEATHER_AT: readonly number[] = [26, 32, 38, 44, 50]
/** 皮补丁在被子上的编号 */
export const LEATHER = 33
export const START_BUTTONS = 5
/** 每个空格扣的分 */
export const HOLE_COST = 2
/** 第一个填满 7×7 的奖励 */
export const SQUARE = 7
export const SQUARE_BONUS = 7

export interface Patch {
  id: number
  cells: Cell[]
  /** 价格：付多少枚纽扣 */
  price: number
  /** 时间代价：在时间轨上走几格 */
  time: number
  /** 每次到收入点领几枚纽扣 */
  income: number
}

/** 形状逐行写，# 是布，. 是空；后面依次是价格、时间、收入 */
const RAW: ReadonlyArray<readonly [shape: string, price: number, time: number, income: number]> = [
  // 2 格：中立指示物开局放在它后面
  ['##', 2, 1, 0],
  // 3 格
  ['###', 1, 2, 0],
  ['## #.', 3, 1, 0],
  // 4 格
  ['####', 4, 3, 1],
  ['#.. ###', 5, 2, 1],
  ['### .#.', 2, 2, 0],
  ['## ##', 6, 5, 2],
  ['.## ##.', 3, 2, 1],
  // 5 格
  ['.## ##. .#.', 4, 3, 1],
  ['#####', 7, 1, 1],
  ['#... ####', 9, 3, 2],
  ['##.. .###', 3, 3, 1],
  ['## ## #.', 3, 2, 0],
  ['### .#. .#.', 5, 5, 2],
  ['#.# ###', 1, 2, 0],
  ['#.. #.. ###', 2, 4, 1],
  ['#.. ##. .##', 10, 4, 3],
  ['.#. ### .#.', 6, 4, 2],
  ['.#.. ####', 3, 4, 1],
  ['##. .#. .##', 7, 6, 3],
  // 6 格
  ['#### ##..', 10, 5, 3],
  ['#### .##.', 7, 4, 2],
  ['.### ###.', 4, 2, 0],
  ['#..# ####', 1, 5, 1],
  ['### ###', 8, 3, 1],
  ['.#.. #### .#..', 0, 3, 1],
  ['##.. .##. ..##', 6, 3, 1],
  ['### .#. .#. .#.', 9, 2, 2],
  ['.#. ### #.#', 3, 6, 2],
  // 7 格
  ['#.# ### #.#', 3, 4, 0],
  ['..#.. ##### ..#..', 1, 4, 1],
  // 8 格
  ['.##. #### .##.', 5, 4, 1],
  ['### ### ##.', 10, 6, 3],
]

export const PATCHES: readonly Patch[] = RAW.map(([shape, price, time, income], id) => ({
  id, price, time, income,
  cells: shape.split(' ').flatMap((line, r) => [...line].flatMap((ch, c): Cell[] => (ch === '#' ? [[r, c]] : []))),
}))
/** 两格小块的编号 */
export const TINY = 0
