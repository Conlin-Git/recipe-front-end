/**
 * 对战的临时消息：场地快照与攻击。都走 conn.relay，不进房间状态，所以要自己扛住丢失、重复和乱序。
 * 攻击带递增序号；快照里顺带「发了几次、累计几行」，少收到的靠它补齐。
 */
import { randInt, rngFrom } from '../core/rng'
import { decodeBoard, encodeBoard, WIDTH, type Active, type Board } from './board'
import { SHAPES } from './pieces'
import type { Tetris } from './sim'

export const CHANNEL = 'tetris'

export interface Frame {
  /** 递增的发送时刻，旧的不覆盖新的 */
  at: number
  /** 对方那一局已经进行的毫秒数 */
  ms: number
  board: Board; piece: Active | null; hold: number; next: number[]
  combo: number; incoming: number; score: number; lines: number; level: number
  seq: number; sent: number; dead: boolean
}
export type Message = { k: 'f'; g: number; frame: Frame } | { k: 'a'; g: number; seq: number; lines: number }

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max

/** g 是这一局的种子，上一局迟到的消息据此丢掉 */
export const packFrame = (g: number, at: number, s: Tetris) => ({
  k: 'f', g, i: at, t: s.time, b: encodeBoard(s.board), p: s.piece ? [s.piece.type, s.piece.rot, s.piece.x, s.piece.y] : 0,
  h: s.hold, n: s.next.join(''), c: s.combo, w: s.incoming, s: s.score, l: s.lines, v: s.level, a: [s.attacks, s.sent], x: s.dead ? 1 : 0,
})
export const packAttack = (g: number, seq: number, lines: number) => ({ k: 'a', g, q: seq, n: lines })

/** 解析别人发来的内容，任何一处不对都整条丢弃 */
export function readMessage(data: unknown): Message | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = data as any
  if (!d || typeof d !== 'object' || !int(d.g, 0, 2 ** 32)) return null
  if (d.k === 'a') return int(d.q, 1, 1e6) && int(d.n, 1, 40) ? { k: 'a', g: d.g, seq: d.q, lines: d.n } : null
  if (d.k !== 'f') return null
  const board = decodeBoard(d.b)
  let piece: Active | null = null
  if (Array.isArray(d.p)) {
    const [type, rot, x, y] = d.p
    if (!int(type, 1, 7) || !int(rot, 0, 3) || !int(x, -3, WIDTH) || !int(y, -3, 40) || !SHAPES[type]) return null
    piece = { type, rot, x, y }
  }
  if (!board || !int(d.i, 0, 1e15) || !int(d.t, 0, 1e9) || !int(d.h, 0, 7) || typeof d.n !== 'string' || !/^[1-7]{0,5}$/.test(d.n)) return null
  if (!int(d.c, -1, 1e6) || !int(d.w, 0, 1e6) || !int(d.s, 0, 1e10) || !int(d.l, 0, 1e6) || !int(d.v, 1, 1e6)) return null
  if (!Array.isArray(d.a) || !int(d.a[0], 0, 1e6) || !int(d.a[1], 0, 1e7)) return null
  return { k: 'f', g: d.g, frame: { at: d.i, ms: d.t, board, piece, hold: d.h, next: [...d.n].map(Number), combo: d.c, incoming: d.w, score: d.s, lines: d.l, level: d.v, seq: d.a[0], sent: d.a[1], dead: d.x === 1 } }
}

/** 收攻击：重复的忽略，丢的靠快照里的累计量补上。每次返回这一下要新增的行数 */
export class Inbox {
  /** 序号不大于 floor 的都已结清，合计 base 行 */
  floor = 0
  base = 0
  private readonly early = new Map<number, number>()

  attack(seq: number, lines: number): number {
    if (seq <= this.floor || this.early.has(seq)) return 0
    this.early.set(seq, lines)
    this.settle()
    return lines
  }
  /** 对方说到第 seq 次为止一共发了 total 行 */
  sync(seq: number, total: number): number {
    if (seq <= this.floor) return 0
    let known = this.base
    for (const [s, lines] of this.early) if (s <= seq) { known += lines; this.early.delete(s) }
    const missing = Math.max(0, total - known)
    this.floor = seq
    this.base = known + missing
    this.settle()
    return missing
  }
  /** 把紧接着的几次并进已结清的部分 */
  private settle() {
    for (let lines; (lines = this.early.get(this.floor + 1)) !== undefined;) { this.floor++; this.base += lines; this.early.delete(this.floor) }
  }
  save() { return { floor: this.floor, base: this.base, early: [...this.early] } }
  static load(d: ReturnType<Inbox['save']>): Inbox {
    const box = new Inbox()
    box.floor = d.floor
    box.base = d.base
    for (const [seq, lines] of d.early) box.early.set(seq, lines)
    return box
  }
}

/** 发给 seat 的第 seq 批垃圾行的缺口列：同批同列，和上一批一定不同列。只由种子决定，双方算出来一样 */
export function holeOf(seed: number, seat: number, seq: number): number {
  const rng = rngFrom((seed ^ Math.imul(seat + 1, 0x5bd1e995)) >>> 0)
  let hole = randInt(rng, WIDTH)
  for (let i = 1; i < seq; i++) hole = (hole + 1 + randInt(rng, WIDTH - 1)) % WIDTH
  return hole
}

/** 对手多久没有动静。自己断线、自己的页面被冻住的那段时间不算在对手头上 */
export class Silence {
  private last: number
  private checked: number
  constructor(now: number) { this.last = this.checked = now }
  heard(now: number) { this.last = now }
  check(now: number, online: boolean): number {
    if (!online || now - this.checked > 2500) this.last = now
    this.checked = now
    return Math.max(0, now - this.last)
  }
}
