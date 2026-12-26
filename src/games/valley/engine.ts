import { randInt } from '../core/rng'
import { neighbours } from '../shared/round'
import { parcel } from '../shared/parcel'
export type { Parcel as State } from '../shared/parcel'

export const faces = ['溪流', '松林', '草地', '水鹿', '山雀', '白兔']
export function points(board: number[]) {
  return board.reduce((score, x, i) => {
    if (x < 0) return score
    const near = neighbours(i, 4).map((j) => board[j]!)
    if (x === 0) return score + 1 + near.filter((y) => y === 0).length
    if (x < 3) return score + 1 + (near.includes(0) ? 2 : 0)
    const needs = [
      [0, 2],
      [0, 1],
      [1, 2],
    ][x - 3]!
    const found = needs.filter((y) => near.includes(y)).length
    return score + [0, 2, 7][found]!
  }, 0)
}
export const engine = parcel(4, 4, (rng) => randInt(rng, 6), points, 48)
