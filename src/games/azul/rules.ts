/** 规则里的纯计算：状态类型、墙面位置、铺墙计分、可放行判断。引擎、AI 与界面预告共用。 */
import type { Seat } from '../core/types'

export const COLORS = 5
/** 地板线里的起始标记 */
export const MARKER = 5
export const COLOR_NAMES = ['蓝砖', '黄砖', '红砖', '白砖', '绿砖']
export const FLOOR = [-1, -1, -2, -2, -2, -3, -3]
export const CENTER = -1
export const FACTORIES = [0, 0, 5, 7, 9]
export const BONUS = { row: 2, col: 7, color: 10 } as const

export interface Line { color: number; count: number }
export interface Board {
  extra?: number
  score: number
  /** 25 格墙面，1 表示已铺 */
  wall: number[]
  /** 样式行 0–4，第 r 行容量 r + 1；空行 color 为 -1 */
  lines: Line[]
  floor: number[]
  /** 地板线累计实际扣掉的分，终局明细用；更新前开始的对局没有这一项 */
  lost?: number
}
export interface AzulState {
  band?: number
  clean?: boolean
  boards: Board[]
  factories: number[][]
  center: number[]
  /** 起始标记还在中央 */
  marker: boolean
  turn: Seat
  first: Seat
  round: number
  /** 袋中、弃砖盒里各色数量；视图里清空，只看 *Left */
  bag: number[]
  bagLeft: number
  lid: number[]
  lidLeft: number
  over: boolean
}
/** from：工厂序号或 CENTER；row：样式行 0–4，-1 表示全部放进地板线 */
export interface AzulAction { type: 'take'; from: number; color: number; row: number }

export const colOf = (row: number, color: number) => (color + row) % COLORS
export const bandCol = (s: AzulState) => s.band ? (s.round - 1) % COLORS : -1
export const cleanFloor = (b: Board) => b.floor.every(c => c === MARKER)
export const cleanReady = (b: Board) => b.lines.filter((l, r) => l.count > r).length
export const colorAt = (row: number, col: number) => (col - row + COLORS) % COLORS
export const floorPenalty = (n: number) => FLOOR.slice(0, n).reduce((a, b) => a + b, 0)

/** 铺下一块砖的得分：横竖连续长度之和，孤立得 1。返回参与计分的格子数。 */
export function placeScore(wall: ArrayLike<number>, row: number, col: number): { points: number; across: number; down: number } {
  let across = 1, down = 1
  for (let c = col - 1; c >= 0 && wall[row * 5 + c]; c--) across++
  for (let c = col + 1; c < 5 && wall[row * 5 + c]; c++) across++
  for (let r = row - 1; r >= 0 && wall[r * 5 + col]; r--) down++
  for (let r = row + 1; r < 5 && wall[r * 5 + col]; r++) down++
  return { across, down, points: (across > 1 ? across : 0) + (down > 1 ? down : 0) || 1 }
}

/** 某色能不能放进某行；能放返回 null，否则返回原因。 */
export function rowReason(b: Board, row: number, color: number): string | null {
  const line = b.lines[row]!
  if (line.count && line.color !== color) return '这一行已经有别的颜色'
  if (line.count > row) return '这一行已经满了'
  return b.wall[row * 5 + colOf(row, color)] ? '墙面这一行已经有这个颜色' : null
}
/** 放进某行后会有几块掉到地板 */
export const spill = (b: Board, row: number, n: number) => (row < 0 ? n : Math.max(0, n - (row + 1 - b.lines[row]!.count)))

/** 终局加分明细 */
export function bonuses(wall: ArrayLike<number>): Array<{ kind: 'row' | 'col' | 'color'; index: number; points: number }> {
  const list: Array<{ kind: 'row' | 'col' | 'color'; index: number; points: number }> = []
  const five = [0, 1, 2, 3, 4]
  for (const i of five) if (five.every((c) => wall[i * 5 + c])) list.push({ kind: 'row', index: i, points: BONUS.row })
  for (const i of five) if (five.every((r) => wall[r * 5 + i])) list.push({ kind: 'col', index: i, points: BONUS.col })
  for (const i of five) if (five.every((r) => wall[r * 5 + colOf(r, i)])) list.push({ kind: 'color', index: i, points: BONUS.color })
  return list
}
export const fullRows = (wall: ArrayLike<number>) => bonuses(wall).filter((b) => b.kind === 'row').length
