export interface PracticeOptions { extVersion?: number; xPracticeMin?: number; xSplits?: boolean }
export const stopwatch = (ms: number) => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')

/** 只累计前台的实际游玩时间，与仿真帧数、倍速和卡带状态无关。 */
export class PracticeClock {
  readonly duration: number
  readonly splits: boolean
  private previous: number | null = null
  elapsed = 0
  loaded = false
  laps: { at: number; delta: number; loaded: boolean }[] = []
  constructor(options: PracticeOptions = {}) {
    const min = options.xPracticeMin
    this.duration = options.extVersion === 1 && (min === 3 || min === 5) ? min * 60000 : 0
    this.splits = !!this.duration && options.xSplits === true
  }
  get remaining() { return Math.max(0, this.duration - this.elapsed) }
  get label() { return this.remaining ? stopwatch(this.remaining) : '到点' }
  reset() { this.previous = null; this.loaded = false; this.elapsed = 0; this.laps = [] }
  tick(now: number, playing: boolean): boolean {
    if (!this.duration) return false
    const left = this.remaining
    if (this.previous !== null) this.elapsed += Math.max(0, now - this.previous)
    this.previous = playing ? now : null
    return !!left && !this.remaining
  }
  split() {
    if (!this.splits || this.laps.length >= 5) return
    this.laps.push({ at: this.elapsed, delta: this.elapsed - (this.laps.at(-1)?.at ?? 0), loaded: this.loaded })
    this.loaded = false
  }
  get records() {
    return this.laps.map((lap,i) => (i + 1) + ' · ' + stopwatch(lap.at) + '  +' + stopwatch(lap.delta) + (lap.loaded ? ' · 读档' : ''))
  }
}
