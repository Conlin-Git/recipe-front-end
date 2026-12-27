/**
 * 花砖物语 AI。
 * easy：大多随机；normal：对自己棋盘贪心估值；hard：对候选走法把本轮剩余拿砖推演到底，
 * 从而看到最后会被迫掉多少地板、能不能把一大堆砖留给对手。
 */
import type { Difficulty, Seat } from '../core/types'
import { CENTER, COLORS, FLOOR, type AzulAction, type AzulState } from './rules'

import { bandCol, cleanFloor } from './rules'
interface Side { wall: Uint8Array; color: Int8Array; count: Int8Array; floor: number; score: number; band: number; reward: number; clean: boolean }
interface Sim {
  /** 每个来源五种颜色的数量，最后一组是中央 */
  tiles: Int8Array
  sources: number
  marker: boolean
  sides: Side[]
  turn: number
  left: number
}
interface Move { src: number; color: number; row: number; value: number }

const PENALTY = [0]
for (const v of FLOOR) PENALTY.push(PENALTY.at(-1)! + v)
/** 竖列、同色、横行凑到 k 块时对终局加分的期望价值 */
const COL = [0, 0.3, 0.9, 2.2, 4.2, 7], COLOR = [0, 0.3, 1, 2.6, 5.6, 10], ROW = [0, 0, 0.2, 0.5, 1, 2]
/** 半满的样式行带到下一轮的价值折扣 */
const CARRY = 0.62

function toSim(s: AzulState): Sim {
  const n = s.factories.length
  const tiles = new Int8Array((n + 1) * COLORS)
  s.factories.forEach((f, i) => { for (const c of f) tiles[i * COLORS + c]!++ })
  for (const c of s.center) tiles[n * COLORS + c]!++
  return {
    tiles, sources: n + 1, marker: s.marker, turn: s.turn, left: tiles.reduce((a, b) => a + b, 0),
    sides: s.boards.map((b) => ({ wall: Uint8Array.from(b.wall), color: Int8Array.from(b.lines, (l) => l.color), count: Int8Array.from(b.lines, (l) => l.count), floor: b.floor.length, score: b.score,
      band: bandCol(s), reward: s.band ?? 0, clean: !!s.clean && cleanFloor(b) })),
  }
}
const cloneSim = (s: Sim): Sim => ({ ...s, tiles: s.tiles.slice(), sides: s.sides.map((p) => ({ ...p, wall: p.wall, color: p.color.slice(), count: p.count.slice() })) })

function points(w: Uint8Array, r: number, c: number): number {
  let h = 1, v = 1
  for (let i = c - 1; i >= 0 && w[r * 5 + i]; i--) h++
  for (let i = c + 1; i < 5 && w[r * 5 + i]; i++) h++
  for (let i = r - 1; i >= 0 && w[i * 5 + c]; i--) v++
  for (let i = r + 1; i < 5 && w[i * 5 + c]; i++) v++
  return h === 1 && v === 1 ? 1 : (h > 1 ? h : 0) + (v > 1 ? v : 0)
}
const wall = new Uint8Array(25)
/** 上一次 evaluate 的板子铺墙后是否有完整横行（会触发终局） */
let ended = false
/** 假设现在就铺墙，这块板子值多少分（含加分潜力）；final 时只算已经到手的加分 */
function evaluate(p: Side, final = false): number {
  wall.set(p.wall)
  let v = p.score, ends = false, count = 0
  for (let r = 0; r < 5; r++) {
    if (p.count[r]! <= r) continue
    const c = (p.color[r]! + r) % 5
    wall[r * 5 + c] = 1
    count++
    v += points(wall, r, c) + (c === p.band ? p.reward : 0)
    if (wall[r * 5]! + wall[r * 5 + 1]! + wall[r * 5 + 2]! + wall[r * 5 + 3]! + wall[r * 5 + 4]! === 5) ends = true
  }
  if (p.clean && count >= 2) v += 2
  v = Math.max(0, v + PENALTY[Math.min(7, p.floor)]!)
  for (let i = 0; i < 5; i++) {
    let row = 0, col = 0, color = 0
    for (let j = 0; j < 5; j++) { row += wall[i * 5 + j]!; col += wall[j * 5 + i]!; color += wall[j * 5 + ((i + j) % 5)]! }
    const keep = final ? 0 : ends ? 0.7 : 1
    v += (row === 5 ? 2 : ROW[row]! * keep) + (col === 5 ? 7 : COL[col]! * keep) + (color === 5 ? 10 : COLOR[color]! * keep)
  }
  ended = ends
  if (ends || final) return v
  for (let r = 0; r < 5; r++) {
    const n = p.count[r]!
    if (!n || n > r) continue
    const c = (p.color[r]! + r) % 5
    const fill = n / (r + 1)
    v += (points(wall, r, c) + 0.8) * fill * fill * CARRY + 0.1
  }
  return v
}

function apply(s: Sim, m: { src: number; color: number; row: number }): void {
  const p = s.sides[s.turn]!, base = m.src * COLORS, mid = (s.sources - 1) * COLORS
  const n = s.tiles[base + m.color]!
  s.tiles[base + m.color] = 0
  s.left -= n
  if (base === mid) { if (s.marker) { s.marker = false; p.floor++ } } else for (let c = 0; c < COLORS; c++) { s.tiles[mid + c]! += s.tiles[base + c]!; s.tiles[base + c] = 0 }
  let put = 0
  if (m.row >= 0) { put = Math.min(n, m.row + 1 - p.count[m.row]!); p.color[m.row] = m.color; p.count[m.row]! += put }
  p.floor += n - put
  if (n > put) p.clean = false
  s.turn = (s.turn + 1) % s.sides.length
}
const fits = (p: Side, row: number, color: number) => (p.count[row] ? p.color[row] === color && p.count[row]! <= row : true) && !p.wall[row * 5 + ((color + row) % 5)]

/** 当前行动者的全部走法，按只看自己的贪心估值打分 */
function moves(s: Sim, only?: (m: Move) => void): Move[] {
  const p = s.sides[s.turn]!, mid = s.sources - 1, list: Move[] = []
  for (let src = 0; src < s.sources; src++) for (let color = 0; color < COLORS; color++) {
    const n = s.tiles[src * COLORS + color]!
    if (!n) continue
    // 完全相同的工厂只算一次
    let twin = false
    for (let k = 0; k < src && src < mid && !twin; k++) { twin = true; for (let c = 0; c < COLORS; c++) if (s.tiles[k * COLORS + c] !== s.tiles[src * COLORS + c]) { twin = false; break } }
    if (twin) continue
    const floor = p.floor, clean = p.clean
    // 先拿起始标记扣 1 分，但下轮先手也有价值
    const start = src === mid && s.marker ? 1 : 0
    for (let row = -1; row < 5; row++) {
      if (row >= 0 && !fits(p, row, color)) continue
      const oldColor = row >= 0 ? p.color[row]! : -1, oldCount = row >= 0 ? p.count[row]! : 0
      const put = row >= 0 ? Math.min(n, row + 1 - oldCount) : 0
      if (row >= 0) { p.color[row] = color; p.count[row] = oldCount + put }
      p.floor = floor + start + n - put
      p.clean = clean && n === put
      const m: Move = { src, color, row, value: evaluate(p) + start * 0.7 - Math.max(0, p.floor - 7) * 0.05 }
      if (row >= 0) { p.color[row] = oldColor; p.count[row] = oldCount }
      p.floor = floor
      p.clean = clean
      if (only) only(m); else list.push(m)
    }
  }
  return list
}
function greedy(s: Sim): Move {
  let best: Move | null = null
  moves(s, (m) => { if (!best || m.value > best.value) best = m })
  return best!
}
/** 本轮剩下的都按贪心走完，返回 seat 相对对手的分差；会终局时按真实输赢算 */
function playout(s: Sim, seat: Seat): number {
  while (s.left > 0) apply(s, greedy(s))
  let final = false
  const values = s.sides.map((p) => { const v = evaluate(p); if (ended) final = true; return v })
  if (final) s.sides.forEach((p, i) => { values[i] = evaluate(p, true) })
  const rivals = values.filter((_, i) => i !== seat), best = Math.max(...rivals)
  const lead = values[seat]! - best
  if (final) return lead + (lead > 0 ? 40 : -40)
  return values[seat]! - (best * 0.6 + (rivals.reduce((a, b) => a + b, 0) / rivals.length) * 0.4) * (rivals.length > 1 ? 0.6 : 0.85)
}

export function chooseAction(state: AzulState, seat: Seat, difficulty: Difficulty, rng: () => number): AzulAction {
  const s = toSim(state)
  s.turn = seat
  const act = (m: Move): AzulAction => ({ type: 'take', from: m.src === s.sources - 1 ? CENTER : m.src, color: m.color, row: m.row })
  const list = moves(s)
  if (difficulty === 'easy') {
    // 随手拿：多数时候至少会放进某一行
    const rows = list.filter((m) => m.row >= 0)
    const pool = rows.length && rng() < 0.93 ? rows : list
    return act(pool[Math.floor(rng() * pool.length)]!)
  }
  list.sort((a, b) => b.value - a.value)
  if (difficulty === 'normal' || list.length === 1) return act(list[0]!)
  let best = list[0]!, score = -Infinity
  for (const m of list.slice(0, 14)) {
    const sim = cloneSim(s)
    apply(sim, m)
    const v = playout(sim, seat) + m.value * 0.05
    if (v > score) { score = v; best = m }
  }
  return act(best)
}
