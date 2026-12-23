/**
 * 推理：在「牌列从小到大、同色不重复、已知牌、猜错记录」的联合约束下，精确算出每块暗牌是每个数字的概率。
 *
 * 做法是按大小顺序逐块安排还没露面的牌：每块要么在没抽的牌堆里，要么正好填进某位玩家从左往右的下一个空格。
 * 因为牌列有序，只要记住每个人填到第几格就够了，前后各扫一遍即得到所有一致摆法的计数，不用逐个枚举。
 * 状态数是各家暗牌数加一的乘积，另有上限保护，超过时改为逐家单独推理。
 */
import type { Seat } from '../core/types'
import { boundsAt, JOKER, type Color, type DavinciState } from './rules'

/** p[n] 是这块牌为 n 的概率，12 是百搭 */
export interface Slot { seat: Seat; at: number; k: number; c: Color; p: number[] }
interface Cell { at: number; k: number; c: Color; weight: number[]; wild: number }
interface Rack { seat: Seat; cells: Cell[] }
interface Settings {
  /** 别人猜过某个数字，他自己还拿着同一块牌的可能性打几折；1 表示不参考 */
  trust?: number
  /** 只推这几家 */
  only?: readonly Seat[]
}
const LIMIT = 60_000
const key = (c: Color, n: number) => c * 13 + n

export function infer(s: DavinciState, me: Seat | null, { trust = 1, only }: Settings = {}): Slot[] {
  const seen = new Set<number>()
  s.rows.forEach((row, seat) => { for (const t of row) if (t.n !== null && (t.up || seat === me)) seen.add(key(t.c, t.n)) })
  if (s.drawn && s.drawn.n !== null && (s.drawn.up || s.turn === me)) seen.add(key(s.drawn.c, s.drawn.n))
  const racks = s.rows.flatMap((row, seat): Rack[] => {
    if (seat === me || (only && !only.includes(seat))) return []
    const cells = row.flatMap((t, at) => (t.up ? [] : [cellOf(s, seat, at, trust)]))
    return cells.length ? [{ seat, cells }] : []
  })
  const states = racks.reduce((size, rack) => size * (rack.cells.length + 1), 4)
  return states > LIMIT ? racks.flatMap((rack) => solve(s, [rack], seen)) : solve(s, racks, seen)
}

function cellOf(s: DavinciState, seat: Seat, at: number, trust: number): Cell {
  const row = s.rows[seat]!, { k, c } = row[at]!
  const [low, high] = boundsAt(row, at)
  const weight = Array.from({ length: 12 }, (_, n) => (n * 2 + c > low && n * 2 + c < high ? 1 : 0))
  // 百搭放哪里是拿到的人自己挑的，平摊到整列，不然会高估百搭
  let wild = 1 / row.length
  for (const g of s.log) {
    if (g.ok || g.c !== c) continue
    const factor = g.k === k ? 0 : g.seat === seat && k < g.dealt ? trust : 1
    if (g.n === JOKER) wild *= factor
    else weight[g.n]! *= factor
  }
  return { at, k, c, weight, wild }
}

function solve(s: DavinciState, racks: Rack[], seen: Set<number>): Slot[] {
  if (!racks.length) return []
  const tiles: Array<{ c: Color; n: number }> = []
  for (let n = 0; n < 12; n++) for (const c of [0, 1] as const) if (!seen.has(key(c, n))) tiles.push({ c, n })
  // 编号 = 各家填到第几格的混合进制 × 4 + 百搭占用标记
  const stride: number[] = []
  let size = 4
  for (const rack of racks) { stride.push(size); size *= rack.cells.length + 1 }
  const used = ([0, 1] as const).reduce<number>((mask, c) => (s.options.joker && !seen.has(key(c, JOKER)) ? mask : mask | (1 << c)), 0)
  /** 填到第 p 格时，这一格以及后面几格可以就是百搭，直接跳过。只在刚走到时决定，每种摆法恰好数一次 */
  const land = (j: number, p: number, mask: number): Array<[jump: number, weight: number]> => {
    const cell = racks[j]!.cells[p], out: Array<[number, number]> = [[p * stride[j]! + mask, 1]]
    if (cell && cell.wild > 0 && !(mask & (1 << cell.c))) for (const [jump, weight] of land(j, p + 1, mask | (1 << cell.c))) out.push([jump, weight * cell.wild])
    return out
  }
  const landing = racks.map((rack, j) => Array.from({ length: rack.cells.length + 1 }, (_, p) => [0, 1, 2, 3].map((mask) => land(j, p, mask))))
  const digit = (state: number, j: number) => Math.floor(state / stride[j]!) % (racks[j]!.cells.length + 1)

  const front = Array.from({ length: tiles.length + 1 }, () => new Float64Array(size))
  const back = Array.from({ length: tiles.length + 1 }, () => new Float64Array(size))
  let starts: Array<[number, number]> = [[used, 1]]
  racks.forEach((_, j) => { starts = starts.flatMap(([state, w]) => land(j, 0, state & 3).map(([jump, v]): [number, number] => [(state & ~3) + jump, w * v])) })
  for (const [state, weight] of starts) front[0]![state]! += weight
  for (let mask = 0; mask < 4; mask++) back[tiles.length]![size - 4 + mask] = 1

  /** 第 t 块牌从 state 出发、放进第 j 家的所有去向 */
  const moves = (t: number, state: number, visit: (j: number, p: number, next: number, weight: number) => void) => {
    const { c, n } = tiles[t]!
    for (let j = 0; j < racks.length; j++) {
      const p = digit(state, j), cell = racks[j]!.cells[p]
      if (!cell || cell.c !== c || !cell.weight[n]) continue
      const base = state - p * stride[j]! - (state & 3)
      for (const [jump, weight] of landing[j]![p + 1]![state & 3]!) visit(j, p, base + jump, weight * cell.weight[n]!)
    }
  }
  for (let t = 0; t < tiles.length; t++) {
    const now = front[t]!, next = front[t + 1]!
    for (let state = 0; state < size; state++) {
      const ways = now[state]!
      if (!ways) continue
      next[state]! += ways
      moves(t, state, (_j, _p, to, weight) => { next[to]! += ways * weight })
    }
  }
  const slots = racks.map((rack) => rack.cells.map((cell): Slot => ({ seat: rack.seat, at: cell.at, k: cell.k, c: cell.c, p: Array<number>(13).fill(0) })))
  for (let t = tiles.length - 1; t >= 0; t--) {
    const now = back[t]!, next = back[t + 1]!, ways = front[t]!
    for (let state = 0; state < size; state++) {
      let sum = next[state]!
      moves(t, state, (j, p, to, weight) => {
        const rest = weight * next[to]!
        sum += rest
        slots[j]![p]!.p[tiles[t]!.n]! += ways[state]! * rest
      })
      now[state] = sum
    }
  }
  const total = starts.reduce((sum, [state, weight]) => sum + weight * back[0]![state]!, 0)
  for (const slot of slots.flat()) {
    slot.p = slot.p.map((w) => (total > 0 ? w / total : 0))
    const rest = 1 - slot.p.reduce((a, b) => a + b, 0)
    if (!(used & (1 << slot.c)) && rest > 1e-9) slot.p[JOKER] = rest
  }
  return slots.flat()
}

/** 只凭公开信息，别人猜 seat 这一列时每块牌的概率。用来衡量自己暴露了多少 */
export function exposed(s: DavinciState, seat: Seat): Slot[] {
  const rows = s.rows.map((row, i) => (i === seat ? row.map((t) => (t.up ? t : { ...t, n: null })) : row))
  return infer({ ...s, rows, drawn: s.drawn?.up ? s.drawn : null }, null, { only: [seat] })
}
