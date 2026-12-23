/** 场地：纯函数，不改入参。board[0] 是最底一行；可见 20 行，上面还有 20 行缓冲，垃圾行再多也顶不出数组。 */
import { JUNK, SHAPES, type Cell } from './pieces'

export const WIDTH = 10, VISIBLE = 20, HEIGHT = 40
export type Board = number[][]
export interface Active { type: number; rot: number; x: number; y: number }

const blank = (): number[] => new Array<number>(WIDTH).fill(0)
export const emptyBoard = (): Board => Array.from({ length: HEIGHT }, blank)
export const cellsOf = (p: Active): Cell[] => SHAPES[p.type]![p.rot]!.map(([x, y]) => [x + p.x, y + p.y] as const)
export const solid = (board: Board, x: number, y: number) => x < 0 || x >= WIDTH || y < 0 || (y < HEIGHT && board[y]![x] !== 0)
export const fits = (board: Board, p: Active) => SHAPES[p.type]![p.rot]!.every(([x, y]) => !solid(board, x + p.x, y + p.y))
/** 直落能到的最低位置 */
export function dropY(board: Board, p: Active): number {
  let y = p.y
  while (fits(board, { ...p, y: y - 1 })) y--
  return y
}
export function place(board: Board, p: Active): Board {
  const next = board.map((row) => [...row])
  for (const [x, y] of cellsOf(p)) if (y >= 0 && y < HEIGHT) next[y]![x] = p.type
  return next
}
export const fullRows = (board: Board): number[] => board.flatMap((row, y) => (row.every(Boolean) ? [y] : []))
export function removeRows(board: Board, rows: number[]): Board {
  const kept = board.filter((_, y) => !rows.includes(y)).map((row) => [...row])
  while (kept.length < HEIGHT) kept.push(blank())
  return kept
}
/** 从底部顶上来 n 行垃圾，hole 是缺口所在列 */
export function raise(board: Board, n: number, hole: number): Board {
  const junk = Array.from({ length: n }, () => Array.from({ length: WIDTH }, (_, x) => (x === hole ? 0 : JUNK)))
  return [...junk, ...board.map((row) => [...row])].slice(0, HEIGHT)
}
export const isEmpty = (board: Board) => board.every((row) => row.every((c) => !c))
/** 最高一块所在的行数，空场为 0 */
export function stackHeight(board: Board): number {
  for (let y = HEIGHT - 1; y >= 0; y--) if (board[y]!.some(Boolean)) return y + 1
  return 0
}

/** 场地压成一串数字：自下而上每行 10 位，顶部的空行省掉。满场也只有 200 多字节 */
export const encodeBoard = (board: Board): string => board.slice(0, stackHeight(board)).map((row) => row.join('')).join('')
/** 内容来自别人的浏览器，格式不对就返回 null */
export function decodeBoard(text: unknown): Board | null {
  if (typeof text !== 'string' || text.length % WIDTH || text.length > WIDTH * HEIGHT || !/^[0-8]*$/.test(text)) return null
  const board = emptyBoard()
  for (let i = 0; i < text.length; i++) board[Math.floor(i / WIDTH)]![i % WIDTH] = text.charCodeAt(i) - 48
  return board
}
