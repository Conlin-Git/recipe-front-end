import { randInt } from '../core/rng'
import { start, range, move, next, round, finish, type Round, type Rng } from './round'

export interface Parcel extends Round {
  map: number[][]
  stock: number[]
  round: number
}
export const place = (board: number[], i: number, x: number) => board.map((v, k) => (k === i ? x : v))
export function parcel<X extends object = object>(
  width: number,
  count: number,
  tile: (rng: Rng) => number,
  points: (board: number[]) => number,
  solo: number,
  extra?: {
    setup: (n: number, options: Record<string, unknown>) => X
    bonus: (s: Parcel & X, seat: number, board: number[]) => number
    placed?: (s: Parcel & X, seat: number, at: number) => void
    project?: (s: Parcel & X, seat: number, at: number, after: number[]) => Parcel & X
    goal?: (s: Parcel & X) => number
  },
) {
  const size = width * width
  const score = (s: Parcel & X, p: number, board: number[]) => points(board) + (extra?.bonus(s, p, board) ?? 0)
  return round<Parcel & X>({
    setup(n, rng, options) {
      const stock = range(count).map(() => tile(rng))
      return { ...start(n, '挑选一张，再选空地安放'), round: 1, stock, map: range(n).map(() => range(size).fill(-1)), ...extra?.setup(n, options) } as Parcel & X
    },
    moves(s, p) {
      return s.stock.flatMap((_, k) => s.map[p]!.flatMap((v, i) => (v < 0 ? [move('place', k * size + i)] : [])))
    },
    apply(s, p, a, rng) {
      const k = Math.floor(a.at / size),
        i = a.at % size
      s.map[p]![i] = s.stock[k]!
      extra?.placed?.(s, p, i)
      const pts = score(s, p, s.map[p]!)
      s.news =
        p +
        1 +
        ' 号在第 ' +
        (Math.floor(i / width) + 1) +
        ' 行第 ' +
        ((i % width) + 1) +
        ' 列落子，得 ' +
        (pts - s.scores[p]!) +
        ' 分'
      s.scores[p] = pts
      s.stock[k] = tile(rng)
      next(s)
      if (s.turn) return
      if (s.round < size) {
        s.round++
        // 换轮时轮换一格货架，避免无人选取的牌常驻。
        s.stock[randInt(rng, count)] = tile(rng)
      } else if (s.scores.length === 1) {
        const target = extra?.goal?.(s) ?? solo
        const win = pts >= target
        finish(s, (win ? '达成目标' : '未达目标') + ' · ' + pts + ' / ' + target + ' 分', win ? [0] : [])
      } else finish(s, '全部铺满，最高 ' + Math.max(...s.scores) + ' 分')
    },
    rate(s, p, a, d) {
      const k = Math.floor(a.at / size),
        i = a.at % size
      const after = place(s.map[p]!, i, s.stock[k]!)
      const now = score(s, p, after)
      if (d !== 'hard' || s.round === size) return now
      const projected = extra?.project?.(s, p, i, after) ?? s
      const future = s.stock
        .filter((_, j) => j !== k)
        .map((x) => Math.max(...after.flatMap((v, j) => (v < 0 ? [score(projected, p, place(after, j, x))] : []))))
      return now + 0.5 * (Math.max(...future) - now)
    },
  })
}
