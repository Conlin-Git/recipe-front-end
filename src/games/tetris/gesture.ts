/** 触屏手势：左右拖动逐格移动，轻点右旋，慢慢下拉是软降，快速下划硬降，上划暂存。只做识别，不碰 DOM。 */
import type { Key } from './sim'

export type Command = { key: Key; down?: boolean }
const TAP_MS = 260, FLICK_MS = 280, SLOP = 10

export class Gesture {
  /** 手指走多远算一格 */
  unit = 24
  private from: { x: number; y: number; t: number } | null = null
  private x = 0
  private axis: '' | 'x' | 'y' = ''
  private soft = false

  start(x: number, y: number, t: number) { this.from = { x, y, t }; this.x = x; this.axis = ''; this.soft = false }
  move(x: number, y: number, t: number): Command[] {
    const from = this.from, out: Command[] = []
    if (!from) return out
    const dx = x - from.x, dy = y - from.y
    if (!this.axis && Math.max(Math.abs(dx), Math.abs(dy)) > SLOP) this.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
    if (this.axis === 'x') {
      while (Math.abs(x - this.x) >= this.unit) { const dir = Math.sign(x - this.x); this.x += dir * this.unit; out.push({ key: dir < 0 ? 'left' : 'right' }) }
    } else if (this.axis === 'y' && !this.soft && dy > this.unit && t - from.t > FLICK_MS) { this.soft = true; out.push({ key: 'soft', down: true }) }
    return out
  }
  end(x: number, y: number, t: number): Command[] {
    const from = this.from, out = this.cancel()
    if (!from) return out
    const dy = y - from.y, quick = t - from.t <= FLICK_MS
    if (!this.axis && t - from.t <= TAP_MS && Math.abs(x - from.x) <= SLOP) out.push({ key: 'cw' })
    else if (this.axis === 'y' && quick && dy > this.unit * 1.5) out.push({ key: 'hard' })
    else if (this.axis === 'y' && dy < -this.unit * 1.5) out.push({ key: 'hold' })
    return out
  }
  /** 手指被系统收走：只松开软降 */
  cancel(): Command[] { const soft = this.soft; this.from = null; this.soft = false; return soft ? [{ key: 'soft', down: false }] : [] }
}
