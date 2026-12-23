/**
 * 小型开局库：常见的首着和应对，让每局开头有变化。
 * 坐标用通行的字母数字记法：列 a–i 从红方左手起，行 0–9 从红方底线起，h2e2 就是炮二平五。
 */
import { pack } from './rules'

const LINES = [
  // 中炮对屏风马
  'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 c3c4 g6g5 h0h6 h7i7 h6g6 i7i8',
  'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 g3g4 c6c5 b0c2 c9e7',
  // 中炮对反宫马
  'h2e2 b9c7 h0g2 h7f7 i0h0 h9g7 c3c4 c6c5',
  // 顺炮
  'h2e2 h7e7 h0g2 h9g7 i0h0 i9i8',
  'h2e2 h7e7 h0g2 h9g7 i0i1 i9h9',
  // 仙人指路
  'c3c4 b7c7 h2e2 c9e7 h0g2 b9a7',
  'c3c4 g6g5 b0c2 h9g7 h0g2 b9c7',
  'c3c4 h9g7 b0c2 g6g5',
  // 飞相局
  'g0e2 h7d7 h0g2 h9g7 i0h0 i9h9',
  'g0e2 g6g5 h0g2 h9g7',
  // 起马局
  'h0g2 g6g5 c3c4 h9g7 b0c2 b9c7',
  // 过宫炮与士角炮
  'h2d2 h9g7 h0g2 i9h9 i0h0',
  'h2d2 h7e7 h0g2 h9g7',
  'h2f2 h9g7 h0g2 g6g5',
]
const cell = (file: string, rank: string) => (9 - Number(rank)) * 9 + file.charCodeAt(0) - 97
const parse = (line: string) => line.split(' ').map((m) => pack(cell(m[0]!, m[1]!), cell(m[2]!, m[3]!)))
/** 左右镜像 */
const flip = (at: number) => at - (at % 9) + 8 - (at % 9)
const mirror = (line: number[]) => line.map((m) => pack(flip(Math.floor(m / 90)), flip(m % 90)))

export const BOOK: number[][] = LINES.map(parse).flatMap((line) => [line, mirror(line)])

/** 已走的着法还在谱里时，列出谱上的下一着（常见的会出现多次，被选中的机会更大） */
export function bookMoves(played: number[]): number[] {
  return BOOK.flatMap((line) => (line.length > played.length && played.every((m, i) => m === line[i]) ? [line[played.length]!] : []))
}
