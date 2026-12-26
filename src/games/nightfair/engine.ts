import { randInt } from '../core/rng'
import { neighbours, range } from '../shared/round'
import { parcel } from '../shared/parcel'
export type { Parcel as State } from '../shared/parcel'

export const faces = ['茶铺', '面馆', '糖铺', '花铺', '灯铺']
export function points(board: number[]) {
  let score = 0
  for (const [i, x] of board.entries()) {
    if (x < 0) continue
    score++
    if (x === 4) score += neighbours(i, 3).filter((j) => board[j]! >= 0 && board[j] !== 4).length
  }
  for (const i of range(3)) {
    const row = board.slice(3 * i, 3 * i + 3),
      col = [board[i]!, board[i + 3]!, board[i + 6]!]
    if (!row.includes(-1)) score += new Set(row).size === 3 ? 5 : 0
    if (!col.includes(-1)) score += [0, 9, 4, 0][new Set(col).size]!
  }
  return score
}
export const engine = parcel(3, 3, (rng) => randInt(rng, 5), points, 0)
