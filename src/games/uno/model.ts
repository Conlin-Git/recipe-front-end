/** UNO 的牌、状态与动作：引擎、AI、界面共用。 */
import type { Seat } from '../core/types'

export const COLORS = ['r', 'y', 'g', 'b'] as const
export type Color = (typeof COLORS)[number]
export const COLOR_NAMES: Record<Color, string> = { r: '红', y: '黄', g: '绿', b: '蓝' }
export const isColor = (v: unknown): v is Color => COLORS.includes(v as Color)

/**
 * 牌面编码三个字符：颜色 + 牌面 + 副本序号，例如 r5a、yS b、wF0。
 * 牌面：0–9；S 跳过；R 反转；D +2；W 变色；F 变色 +4（后两种颜色位为 w）。
 */
export const colorOf = (id: string) => id[0] as Color | 'w'
export const faceOf = (id: string) => id[1]!
export const isWild = (id: string) => id[0] === 'w'
export const FACE_NAMES: Record<string, string> = { S: '跳过', R: '反转', D: '+2', W: '变色', F: '变色 +4' }
export const cardName = (id: string) => (isWild(id) ? FACE_NAMES[faceOf(id)]! : `${COLOR_NAMES[colorOf(id) as Color]}${FACE_NAMES[faceOf(id)] ?? faceOf(id)}`)
/** 官方计分：数字按面值，功能牌 20，变色牌 50 */
export const pointsOf = (id: string) => (isWild(id) ? 50 : faceOf(id) >= '0' && faceOf(id) <= '9' ? Number(faceOf(id)) : 20)

/** 标准 108 张 */
export const DECK: string[] = [
  ...COLORS.flatMap((c) => [`${c}0a`, ...'123456789SRD'.split('').flatMap((f) => [`${c}${f}a`, `${c}${f}b`])]),
  ...'abcd'.split('').flatMap((copy) => [`wW${copy}`, `wF${copy}`]),
]

export interface UnoOptions {
  extVersion?: number
  xColorGate?: number
  xDrawChoice?: number
  /** 叠加：+2 可叠 +2 和 +4，+4 只能叠 +4 */
  stack: boolean
  /** 7 指定换牌、0 全体传牌 */
  swap: boolean
  /** 摸到能出的牌可以立即打出 */
  playDrawn: boolean
  /** 没牌可出时一直摸到能出为止 */
  drawUntil: boolean
  /** 变色 +4 可被质疑 */
  challenge: boolean
}
export interface UnoState {
  gate?: number
  choices?: number[]
  preview?: string[]
  options: UnoOptions
  /** 视图里别人的手牌为空数组，张数看 counts */
  hands: string[][]
  counts: number[]
  /** 摸牌堆，末尾为堆顶；视图里始终为空数组 */
  deck: string[]
  left: number
  /** 弃牌堆，末尾为顶牌 */
  pile: string[]
  /** 当前有效颜色；首张是变色牌、尚未选色时为 null */
  color: Color | null
  turn: Seat
  dir: 1 | -1
  /** color：首张是变色牌，由先手选色；drawn：刚摸到能出的牌，决定出不出 */
  phase: 'play' | 'color' | 'drawn' | 'choice'
  /** 累计罚摸张数，0 表示没有 */
  pending: number
  /** 刚摸到的那张，只有本人可见 */
  drawn: string | null
  /** 剩 1 张却还没喊 UNO 的座位，下一位行动后关闭 */
  open: Seat | null
  /** AI 在喊牌窗口里的停顿次数，给真人留出按键时间 */
  waits: number
  /** 可被质疑的变色 +4：谁打的、当时手里有没有同色可出（只有本人知道） */
  four: { by: Seat; guilty: boolean | null } | null
  /** 每位玩家最近一次接不上的颜色，公开信息，供 AI 参考 */
  lacks: Array<Color | null>
  turns: number
  /** 连续无牌可摸也无牌可出的次数，转满一圈即卡死 */
  stuck: number
  winner: Seat | null
  /** 卡死或超时，按手牌点数结算 */
  halted: boolean
  haltReason?: 'turnLimit' | 'blocked'
  scores: number[]
}
export type UnoAction =
  /** color：变色牌必填；target：开启 7-0 时打 7 必填；uno：打完剩 1 张时顺便喊出 */
  | { type: 'play'; card: string; color?: Color; target?: Seat; uno?: boolean }
  /** 摸牌；有累计罚张时表示认罚 */
  | { type: 'draw' }
  | { type: 'chooseDraw' }
  | { type: 'keep'; index: number }
  /** 刚摸到的牌不出 */
  | { type: 'pass' }
  | { type: 'color'; color: Color }
  | { type: 'challenge' }
  | { type: 'uno' }
  | { type: 'catch' }
  | { type: 'wait' }

export const canChoose = (s: UnoState, seat: Seat) => !!s.choices?.[seat] && s.phase === 'play' && !s.pending && s.left >= 2 && !s.options.drawUntil
export const canRecolor = (s: UnoState, card: string) => !!s.gate && faceOf(card) === String(s.gate) && s.counts[s.turn]! > 1

export const topOf = (s: UnoState) => s.pile.at(-1)!
/** 只看牌面规则：这张牌现在能不能接上 */
export function playable(s: Pick<UnoState, 'pile' | 'color' | 'pending' | 'options'>, card: string): boolean {
  const top = s.pile.at(-1)!
  if (s.pending) {
    if (!s.options.stack) return false
    return faceOf(card) === 'F' || (faceOf(card) === 'D' && faceOf(top) === 'D')
  }
  return isWild(card) || s.color === null || colorOf(card) === s.color || (!isWild(top) && faceOf(card) === faceOf(top))
}
// 只限制普通摸牌，罚摸和质疑的结算不受影响。left 在分席快照与牌堆中一致。
export const mustPlay = (s: UnoState, seat: Seat) =>
  !s.pending && !s.left && s.pile.length <= 1 && s.hands[seat]!.some(card => playable(s, card))
export const nextSeat = (s: Pick<UnoState, 'dir' | 'counts'>, from: Seat, steps = 1) => {
  const n = s.counts.length
  return (((from + s.dir * steps) % n) + n) % n
}
