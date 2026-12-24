/** 哪些金箔已经刮开过：刮开就一直开着，刷新、换页都不用再刮一遍。 */
import { readBox, writeBox } from './localBox'

const KEY = 'fz_scratched', MAX = 30
const read = () => readBox(KEY, (v) => (Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : []))
export const wasScratched = (key: string) => read().includes(key)
export const markScratched = (key: string) => writeBox(KEY, [key, ...read().filter((k) => k !== key)].slice(0, MAX))

/** 刮开多少：每 8 像素一格，笔刷盖住的格子算刮开。不用回读画布，手机上也不卡 */
export const CELL = 8, BRUSH = 17, REVEAL = 0.45
export class Coverage {
  private readonly cols: number
  private readonly rows: number
  private readonly open: Uint8Array
  private count = 0
  constructor(w: number, h: number) { this.cols = Math.max(1, Math.ceil(w / CELL)); this.rows = Math.max(1, Math.ceil(h / CELL)); this.open = new Uint8Array(this.cols * this.rows) }
  rub(x: number, y: number, r = BRUSH) {
    for (let row = Math.max(0, Math.floor((y - r) / CELL)); row <= Math.min(this.rows - 1, Math.floor((y + r) / CELL)); row++) for (let col = Math.max(0, Math.floor((x - r) / CELL)); col <= Math.min(this.cols - 1, Math.floor((x + r) / CELL)); col++) {
      const i = row * this.cols + col
      if (this.open[i] || Math.hypot((col + 0.5) * CELL - x, (row + 0.5) * CELL - y) > r) continue
      this.open[i] = 1
      this.count++
    }
  }
  get ratio() { return this.count / this.open.length }
}
