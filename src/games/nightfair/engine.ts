import { randInt } from '../core/rng'
import { neighbours, range } from '../shared/round'
import { parcel, type Parcel } from '../shared/parcel'
type Extras = { pairBonus?: number; tours?: number[][] }
export type State = Parcel & Extras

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
const stall = (x: number) => x >= 0 && x < 4
export const pairs = (b: number[]) => [0, 2].filter(i =>
  stall(b[4]!) && stall(b[i]!) && b[i] === b[8 - i] && b[i] !== b[4])
export const tourRow = (round: number) => Math.floor((round - 1) / 3)
const tour = (row: number, earned: number[], b: number[], i: number) =>
  b[i] === 4 && Math.floor(i / 3) === row && !earned.some(j => Math.floor(j / 3) === row) &&
  neighbours(i, 3).filter(j => stall(b[j]!)).length >= 2
export function marketBonus(s: State, p: number, board: number[]) {
  const bonus = s.pairBonus ? pairs(board).length * s.pairBonus : 0
  if (!s.tours) return bonus
  // 实盘只认落子当下的记录。预览和 AI 仅试计本次新放的灯，后补邻居不能补发。
  const earned = s.tours[p]!
  const hit = board.some((x, i) => x === 4 && s.map[p]![i] === -1 && tour(tourRow(s.round), earned, board, i))
  return bonus + 2 * (earned.length + Number(hit))
}
export const engine = parcel<Extras>(3, 3, (rng) => randInt(rng, 5), points, 0, {
  setup: (n, o) => o.extVersion !== 1 ? {} : ({
    ...(o.xStreetPair === 2 || o.xStreetPair === 3 ? { pairBonus: o.xStreetPair } : {}),
    ...(o.xLampTour === true ? { tours: range(n).map(() => []) } : {}),
  }),
  placed(s, p, i) {
    if (s.tours && tour(tourRow(s.round), s.tours[p]!, s.map[p]!, i)) s.tours[p]!.push(i)
  },
  project(s, p, i, after) {
    if (!s.tours) return s
    // 下一轮不能回头为本轮灯铺补奖，跨三轮时切换目标排。
    const tours = s.tours.map((earned, seat) => seat === p && tour(tourRow(s.round), earned, after, i) ? [...earned, i] : earned)
    return { ...s, tours, round:s.round + 1, map:s.map.map((b, seat) => seat === p ? after : b) }
  },
  bonus: marketBonus,
})
