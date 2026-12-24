/** 一局一曲：把一局的每一步排成八音盒纸带上的孔。排法只看 Tape 本身，同一条纸带每次放出来都一样。 */
import type { Tape } from './keepsakes'

/** 从低到高十行孔，全是五声音阶，怎么叠都不刺耳（C5 起，八音盒的音区） */
export const PITCHES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760] as const
/** 按座位取色，和器物颜料同一套 */
export const SEAT_INKS = ['#d94a2b', '#2d7353', '#2d6699', '#c4821a', '#8a5a7c', '#4a9a94', '#e66487', '#6b4e38', '#8c6239', '#211b16'] as const
export const inkOf = (seat: number) => SEAT_INKS[seat % SEAT_INKS.length]!

/** 整条纸带放完要多久（秒） */
export const SHORTEST = 10, LONGEST = 25
/** 开头空一小段，结尾留着余音 */
const LEAD = 0.5, TAIL = 1.3
/** 一步平均占多久；步数太多或太少时整条再等比缩放 */
const PACE = 0.16

export interface Hole { /** 第几秒响 */ at: number; seat: number; /** 打在哪几行，关键一步是三个孔的和弦 */ rows: number[]; key: boolean }

/** 孔距：想得越久离得越远，但一分钟的长考最多也只有随手一步的三倍，不会留一大段空白 */
const spread = (ms: number) => 1 + 2 * Math.min(1, Math.log1p(Math.max(0, ms) / 1000) / Math.log1p(60))

export function punch(tape: Pick<Tape, 'notes' | 'names'>): { holes: Hole[]; total: number } {
  const { notes } = tape
  if (!notes.length) return { holes: [], total: 0 }
  const gaps = notes.map(([, ms], i) => (i ? spread(ms - notes[i - 1]![1]) : 0))
  const units = gaps.reduce((a, b) => a + b, 0)
  const total = Math.min(LONGEST, Math.max(SHORTEST, LEAD + TAIL + units * PACE))
  const unit = units ? (total - LEAD - TAIL) / units : 0
  const seats = notes.reduce((n, [seat]) => Math.max(n, seat + 1), tape.names.length)
  // 两三个人时音区往中间收，不让一高一低隔着八度
  const room = PITCHES.length - 3, span = Math.min(room, (seats - 1) * 2.5)
  let at = LEAD
  const holes = notes.map(([seat, ms, key], i): Hole => {
    at += gaps[i]! * unit
    // 座位决定音区，区里再上下走三个音，听起来才像曲子
    const base = Math.round((room - span) / 2 + (seats > 1 ? (seat / (seats - 1)) * span : 0))
    const row = base + ((i * 5 + Math.floor(ms / 250)) % 3)
    const step = row + 4 < PITCHES.length ? 2 : -2
    return { at, seat, rows: key ? [row, row + step, row + step * 2] : [row], key: !!key }
  })
  return { holes, total }
}
