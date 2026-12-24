/** 16 步 8-bit 音序器：方波主旋律、三角波低音、底鼓与军鼓。用 AudioContext 时钟提前排程，切换页面也不抖。 */
import { keepAudioAlive } from '../../design-system/audioSession'
import { audioContext } from '../../design-system/sound'
import { beats } from '../desk/deskLife'

export const STEPS = 16
export const ROWS = 8
export type Wave = 'square' | 'triangle' | 'bell'
export type ScaleId = 'happy' | 'night' | 'folk'
/** 五个旋律音，从高到低 */
export const SCALES: Record<ScaleId, { name: string; notes: number[]; bass: number }> = {
  happy: { name: '明亮', notes: [880, 783.99, 659.25, 587.33, 523.25], bass: 130.81 },
  night: { name: '夜色', notes: [783.99, 698.46, 587.33, 523.25, 440], bass: 110 },
  folk: { name: '江南', notes: [987.77, 880, 739.99, 659.25, 587.33], bass: 146.83 },
}
export const WAVES: Array<{ value: Wave; label: string }> = [{ value: 'square', label: '方波' }, { value: 'triangle', label: '三角波' }, { value: 'bell', label: '音乐盒' }]
export const ROW_NAMES = ['旋律 5', '旋律 4', '旋律 3', '旋律 2', '旋律 1', '低音', '军鼓', '底鼓']

/** 每一步用一个字节，第 r 位表示第 r 行 */
export interface Song { grid: number[]; bpm: number; wave: Wave; scale: ScaleId }
export const emptySong = (): Song => ({ grid: Array(STEPS).fill(0), bpm: 112, wave: 'square', scale: 'happy' })

const WAVE_IDS: Wave[] = ['square', 'triangle', 'bell']
const SCALE_IDS: ScaleId[] = ['happy', 'night', 'folk']
export function encode(song: Song): string {
  const hex = song.grid.map((b) => b.toString(16).padStart(2, '0')).join('')
  return `1.${hex}.${song.bpm}.${WAVE_IDS.indexOf(song.wave)}${SCALE_IDS.indexOf(song.scale)}`
}
export function decode(hash: string): Song | null {
  const m = /^#?1\.([0-9a-f]{32})\.(\d{2,3})\.([0-2])([0-2])$/.exec(hash)
  if (!m) return null
  return { grid: m[1]!.match(/../g)!.map((h) => parseInt(h, 16)), bpm: Math.min(200, Math.max(60, Number(m[2]))), wave: WAVE_IDS[Number(m[3])]!, scale: SCALE_IDS[Number(m[4])]! }
}
/** 从高位行到低位行描述一段节奏，方便写预设 */
const pattern = (rows: string[], bpm: number, wave: Wave, scale: ScaleId): Song => ({ grid: Array.from({ length: STEPS }, (_, s) => rows.reduce((b, row, r) => b | (row[s] === 'x' ? 1 << r : 0), 0)), bpm, wave, scale })
export const DEMOS: Array<{ name: string; song: Song }> = [
  { name: '冒险启程', song: pattern(['....x.......x...', '..x.......x...x.', 'x.....x.x.......', '...x.......x....', '.......x.......x', 'x...x...x...x...', '....x.......x..x', 'x..x..x.x..x..x.'], 126, 'square', 'happy') },
  { name: '摇篮曲', song: pattern(['........x.......', '....x.......x...', 'x.....x.......x.', '..x.......x.....', '................', 'x.......x.......', '................', '................'], 84, 'bell', 'happy') },
  { name: '霓虹雨夜', song: pattern(['x.....x.........', '..x.......x..x..', '....x...x.......', '.......x....x...', '...........x...x', 'x..x..x...x..x..', '....x.......x...', 'x...x...x...x...'], 104, 'triangle', 'night') },
]

let bus: GainNode | null = null
let noise: AudioBuffer | null = null
function output(ac: AudioContext) {
  if (!bus) { bus = ac.createGain(); bus.gain.value = 0.4; const c = ac.createDynamicsCompressor(); bus.connect(c).connect(ac.destination) }
  return bus
}
function tone(ac: AudioContext, type: OscillatorType, freq: number, at: number, dur: number, gain: number, slide = 1) {
  const o = ac.createOscillator(), g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, at + dur)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(output(ac))
  o.start(at)
  o.stop(at + dur + 0.02)
}
export function hit(row: number, song: Pick<Song, 'wave' | 'scale'>, at = 0) {
  const ac = audioContext()
  const t = at || ac.currentTime + 0.005
  const scale = SCALES[song.scale]
  if (row < 5) {
    const f = scale.notes[row]!
    if (song.wave === 'bell') { tone(ac, 'sine', f, t, 0.9, 0.3); tone(ac, 'sine', f * 3.01, t, 0.35, 0.08) } else tone(ac, song.wave, f, t, 0.2, song.wave === 'square' ? 0.13 : 0.32)
  } else if (row === 5) tone(ac, 'triangle', scale.bass, t, 0.26, 0.5)
  else if (row === 6) {
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = 1300
    g.gain.setValueAtTime(0.34, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13)
    s.connect(f).connect(g).connect(output(ac)); s.start(t); s.stop(t + 0.15)
    tone(ac, 'triangle', 220, t, 0.07, 0.3, 0.6)
  } else tone(ac, 'sine', 150, t, 0.17, 0.9, 0.3)
}

export class Player {
  private timer: ReturnType<typeof setInterval> | undefined
  private step = 0
  private nextAt = 0
  private readonly queue: Array<{ step: number; at: number }> = []
  private readonly song: () => Song
  constructor(song: () => Song) { this.song = song }
  get running() { return this.timer !== undefined }
  start() {
    const ac = audioContext()
    this.stop()
    keepAudioAlive(this, true)
    this.step = 0
    this.nextAt = ac.currentTime + 0.06
    this.timer = setInterval(() => this.schedule(), 25)
    this.schedule()
  }
  private schedule() {
    const ac = audioContext()
    // 后台标签页定时器会降到每秒一次，提前排够 1.2 秒才不断拍
    const ahead = document.hidden ? 1.3 : 0.12
    if (this.nextAt < ac.currentTime - 0.3) this.nextAt = ac.currentTime + 0.05
    while (this.nextAt < ac.currentTime + ahead) {
      const song = this.song(), bits = song.grid[this.step]!
      for (let r = 0; r < ROWS; r++) if (bits & (1 << r)) hit(r, song, this.nextAt)
      if (bits) beats.value++
      this.queue.push({ step: this.step, at: this.nextAt })
      this.step = (this.step + 1) % STEPS
      this.nextAt += 60 / song.bpm / 4
    }
  }
  /** 画面跟随声音：返回此刻正在响的步 */
  current(): number {
    const now = audioContext().currentTime
    while (this.queue.length > 1 && this.queue[1]!.at <= now) this.queue.shift()
    return this.queue[0] && this.queue[0].at <= now ? this.queue[0].step : -1
  }
  stop() { keepAudioAlive(this, false); clearInterval(this.timer); this.timer = undefined; this.queue.length = 0 }
}
