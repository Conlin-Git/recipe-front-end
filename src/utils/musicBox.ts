/**
 * 八音盒的发条：按时间点把纸带上的孔交出去，声音走全站共用的音频上下文。
 *
 * 只有一个定时器，对着下一个孔设，放完就停；声音关着时照样走纸带，一个声音节点都不建。
 */
import { watch } from 'vue'
import { keepAudioAlive } from '../design-system/audioSession'
import { audioContext, soundOn } from '../design-system/sound'
import { PITCHES, type Hole } from './tape'

/** 提前这么多毫秒把孔排好，定时器晚几毫秒也不会错拍 */
const AHEAD = 140
const LEVEL = 0.42

export class MusicBox {
  private timer: ReturnType<typeof setTimeout> | undefined
  private bus: GainNode | null = null
  private unwatch: (() => void) | null = null
  private began = 0
  private next = 0
  private readonly holes: Hole[]
  private readonly total: number
  private readonly onHole: (index: number, delay: number) => void
  private readonly onEnd: () => void
  /** onHole 会提前一点点调用，delay 是离真正响还有多少毫秒 */
  constructor(holes: Hole[], total: number, onHole: (index: number, delay: number) => void, onEnd: () => void) {
    this.holes = holes
    this.total = total
    this.onHole = onHole
    this.onEnd = onEnd
  }
  start() {
    this.stop()
    this.began = performance.now()
    this.next = 0
    this.open()
    // 放到一半开关声音：马上跟着变，纸带不停
    this.unwatch = watch(soundOn, (on) => { if (on) this.open(); else this.mute() })
    document.addEventListener('visibilitychange', this.hidden)
    this.pump()
  }
  stop() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.unwatch?.()
    this.unwatch = null
    document.removeEventListener('visibilitychange', this.hidden)
    this.mute()
  }
  private readonly hidden = () => { if (document.hidden) { this.stop(); this.onEnd() } }
  private open() {
    if (!soundOn.value || this.bus) return
    try {
      const ac = audioContext()
      this.bus = ac.createGain()
      this.bus.gain.value = LEVEL
      this.bus.connect(ac.destination)
      keepAudioAlive(this, true)
    } catch { this.bus = null /* 这台设备放不出声音：只走纸带 */ }
  }
  private mute() {
    const bus = this.bus
    if (!bus) return
    this.bus = null
    keepAudioAlive(this, false)
    bus.gain.setTargetAtTime(0, bus.context.currentTime, 0.03)
    setTimeout(() => bus.disconnect(), 250)
  }
  private pump() {
    const now = performance.now() - this.began
    for (; this.next < this.holes.length; this.next++) {
      const hole = this.holes[this.next]!, delay = hole.at * 1000 - now
      if (delay > AHEAD) break
      this.onHole(this.next, Math.max(0, delay))
      this.ring(hole, Math.max(0, delay) / 1000)
    }
    const due = this.next < this.holes.length ? this.holes[this.next]!.at * 1000 - AHEAD / 2 : this.total * 1000
    this.timer = setTimeout(() => { if (this.next < this.holes.length) this.pump(); else { this.stop(); this.onEnd() } }, Math.max(0, due - now))
  }
  /** 一片簧片：基音加一点泛音，敲一下慢慢散掉 */
  private ring(hole: Hole, wait: number) {
    const bus = this.bus
    // 系统还没放行声音时时钟是停的，这时排进去的音会在放行那一刻挤成一团
    if (!bus || bus.context.state !== 'running') return
    const ac = bus.context, at = ac.currentTime + wait + 0.005, soft = hole.rows.length > 1 ? 0.62 : 1
    for (const [k, row] of hole.rows.entries()) for (const [ratio, gain, dur] of [[1, 0.26, 1.1], [3.01, 0.06, 0.32]] as const) {
      const osc = ac.createOscillator(), env = ac.createGain(), t = at + k * 0.012
      osc.frequency.value = PITCHES[row]! * ratio
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(gain * soft, t + 0.004)
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(env).connect(bus)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    }
  }
}
