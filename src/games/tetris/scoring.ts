/** 计分、攻击、重力与 T 旋判定。全部是纯函数，数值见规则说明。 */
import { solid, type Active, type Board } from './board'
import { T } from './pieces'

/** 0 不是 T 旋，1 小 T 旋（Mini），2 完整 T 旋 */
export type Spin = 0 | 1 | 2

const LINES = [0, 100, 300, 500, 800], TWIST = [400, 800, 1200, 1600], MINI = [100, 200, 400]
const PERFECT = [0, 800, 1200, 1800, 2000]
const SEND = [0, 0, 1, 2, 4], SEND_TWIST = [0, 2, 4, 6], SEND_MINI = [0, 0, 1]
const SEND_COMBO = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5]
export const comboLines = (combo: number) => (combo < 0 ? 0 : SEND_COMBO[Math.min(combo, SEND_COMBO.length - 1)]!)

export interface Verdict {
  /** 消行与旋转分、连击分、全清分 */
  clear: number; combo: number; perfect: number
  /** 抵消之前要送出去的垃圾行 */
  attack: number
  /** 结算后的连击数与背靠背数，-1 表示断了 */
  nextCombo: number; nextB2b: number
  /** 这一下吃到了背靠背加成 */
  back: boolean
}
/** 锁定一块之后结算。combo、b2b 传锁定之前的值。 */
export function judge(lines: number, spin: Spin, perfect: boolean, combo: number, b2b: number, level: number): Verdict {
  const hard = lines === 4 || (spin > 0 && lines > 0)
  const back = hard && b2b >= 0
  const base = spin === 2 ? TWIST[lines]! : spin === 1 ? MINI[Math.min(lines, 2)]! : LINES[lines]!
  const nextCombo = lines ? combo + 1 : -1
  // 没消行的 T 旋不续也不断背靠背；普通消行会断
  const nextB2b = !lines ? b2b : hard ? b2b + 1 : -1
  const sent = !lines ? 0 : (spin === 2 ? SEND_TWIST[lines]! : spin === 1 ? SEND_MINI[Math.min(lines, 2)]! : SEND[lines]!) + (back ? 1 : 0) + comboLines(nextCombo) + (perfect ? 10 : 0)
  return { clear: base * level * (back ? 1.5 : 1), combo: Math.max(0, nextCombo) * 50 * level, perfect: perfect ? PERFECT[lines]! * level : 0, attack: sent, nextCombo, nextB2b, back }
}

/**
 * 三角判定：T 的最后一个动作是旋转，且中心四个斜角至少占了三个。
 * 朝向那一侧的两个角都占住才算完整；否则是小 T 旋，除非用的是最后一种踢墙（T 旋三消那一踢）。
 */
export function spinOf(board: Board, p: Active, kick: number): Spin {
  if (p.type !== T) return 0
  const at = (dx: number, dy: number) => solid(board, p.x + 1 + dx, p.y + 1 + dy)
  const corners = [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)] // 左上起顺时针
  if (corners.filter(Boolean).length < 3) return 0
  return (corners[p.rot] && corners[(p.rot + 1) % 4]) || kick === 4 ? 2 : 1
}

/** 重力封顶在 20 级，那时方块一出现就贴到底，靠锁定延迟来操作 */
export const TOP_LEVEL = 20
export const fallSeconds = (level: number) => { const n = Math.min(level, TOP_LEVEL) - 1; return (0.8 - n * 0.007) ** n }
/** 对战不看行数，每 30 秒加速一级 */
export const VERSUS_STEP = 30_000
export const versusLevel = (ms: number) => Math.min(TOP_LEVEL, 1 + Math.floor(Math.max(0, ms) / VERSUS_STEP))
export const soloLevel = (lines: number) => 1 + Math.floor(lines / 10)
