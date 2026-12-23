/**
 * 微音效：全部由 Web Audio 实时合成，不加载任何音频文件。
 *
 * iOS / 微信浏览器禁止自动播放，首次触摸时静默解锁 AudioContext；
 * 解锁前的调用直接忽略，不排队补播。
 */
import { ref, watch } from 'vue'

const STORAGE_KEY = 'afu_sound'
export const soundOn = ref(readSetting())

function readSetting() {
  try { return localStorage.getItem(STORAGE_KEY) !== 'off' } catch { return true }
}
watch(soundOn, (on) => {
  try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off') } catch { /* 隐私模式不可写时只在本次生效 */ }
})

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null

/** 供节拍器、白噪音等需要直接编排节点的模块使用；必须在用户手势里首次调用。 */
export function audioContext(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const limiter = ctx.createDynamicsCompressor()
    master = ctx.createGain()
    master.gain.value = 0.5
    master.connect(limiter).connect(ctx.destination)
  }
  if (ctx.state !== 'running') void ctx.resume()
  return ctx
}

export function installSoundUnlock() {
  const unlock = () => { audioContext() }
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(type, unlock, { once: true, passive: true, capture: true })
  }
  // 切回前台时系统可能已挂起音频
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && ctx.state !== 'running') void ctx.resume()
  })
}

function noise(ac: AudioContext) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const source = ac.createBufferSource()
  source.buffer = noiseBuffer
  source.loop = true
  return source
}

interface ToneOptions { type?: OscillatorType; to?: number; at?: number; dur?: number; gain?: number; attack?: number }

function tone(freq: number, { type = 'sine', to, at = 0, dur = 0.12, gain = 0.2, attack = 0.003 }: ToneOptions = {}) {
  if (!ctx || !master) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(gain, t + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(env).connect(master)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

interface HitOptions { type?: BiquadFilterType; q?: number; at?: number; dur?: number; gain?: number; to?: number }

function hit(freq: number, { type = 'bandpass', q = 1, at = 0, dur = 0.05, gain = 0.3, to }: HitOptions = {}) {
  if (!ctx || !master) return
  const t = ctx.currentTime + at
  const source = noise(ctx)
  const filter = ctx.createBiquadFilter()
  const env = ctx.createGain()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur)
  env.gain.setValueAtTime(gain, t)
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  source.connect(filter).connect(env).connect(master)
  source.start(t, Math.random() * 0.5)
  source.stop(t + dur + 0.02)
}

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760]

const sounds = {
  tap: () => { tone(1900, { to: 1200, dur: 0.035, gain: 0.05 }); hit(3200, { dur: 0.012, gain: 0.05 }) },
  slide: () => hit(1800, { dur: 0.09, gain: 0.05, q: 0.8, to: 3600 }),
  toggle: (on = true) => tone(on ? 620 : 480, { to: on ? 930 : 320, dur: 0.09, gain: 0.09 }),
  pop: () => tone(360, { to: 880, dur: 0.08, gain: 0.14 }),
  wood: () => { tone(210, { type: 'triangle', to: 150, dur: 0.09, gain: 0.34 }); hit(1100, { dur: 0.03, gain: 0.3, q: 1.6 }) },
  ceramic: (i = 0) => { tone(2100 + i * 160, { dur: 0.16, gain: 0.08 }); tone(3350 + i * 210, { dur: 0.1, gain: 0.05 }); hit(5200, { dur: 0.02, gain: 0.12 }) },
  gem: (i = 0) => { const f = PENTATONIC[(i + 5) % PENTATONIC.length]!; tone(f, { type: 'triangle', dur: 0.32, gain: 0.12 }); tone(f * 2.76, { dur: 0.18, gain: 0.05 }) },
  coin: () => { tone(988, { type: 'square', dur: 0.07, gain: 0.05 }); tone(1319, { type: 'square', at: 0.065, dur: 0.24, gain: 0.05 }) },
  card: () => hit(2600, { dur: 0.07, gain: 0.16, q: 0.7, to: 900 }),
  dice: () => { for (let i = 0; i < 7; i++) hit(900 + Math.random() * 1500, { at: i * 0.06 + Math.random() * 0.03, dur: 0.035, gain: 0.26 - i * 0.025, q: 2.4 }) },
  step: (i = 0) => tone(300 + (i % 6) * 34, { type: 'triangle', dur: 0.06, gain: 0.16 }),
  stamp: () => { tone(120, { to: 58, dur: 0.16, gain: 0.45 }); hit(500, { dur: 0.05, gain: 0.25 }) },
  tick: () => hit(4200, { dur: 0.012, gain: 0.16, q: 4 }),
  key: () => { hit(2300 + Math.random() * 700, { dur: 0.022, gain: 0.2, q: 1.8 }); tone(170, { type: 'triangle', dur: 0.03, gain: 0.08 }) },
  combo: (i = 0) => tone(PENTATONIC[Math.min(i, PENTATONIC.length - 1)]!, { type: 'triangle', dur: 0.24, gain: 0.2 }),
  success: () => [0, 2, 4].forEach((n, i) => tone(PENTATONIC[n]!, { type: 'triangle', at: i * 0.07, dur: 0.22, gain: 0.13 })),
  win: () => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.1, dur: 0.6, gain: 0.15 })); [1318.5, 1568].forEach((f) => tone(f, { at: 0.42, dur: 0.9, gain: 0.07 })) },
  lose: () => [392, 349.2, 293.7].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.16, dur: 0.34, gain: 0.14 })),
  error: () => { tone(190, { type: 'square', dur: 0.08, gain: 0.05 }); tone(150, { type: 'square', at: 0.09, dur: 0.12, gain: 0.05 }) },
  alarm: () => { for (let i = 0; i < 3; i++) tone(180, { type: 'sawtooth', to: 90, at: i * 0.22, dur: 0.2, gain: 0.16 }) },
  notify: () => { tone(784, { dur: 0.14, gain: 0.1 }); tone(1175, { at: 0.09, dur: 0.22, gain: 0.1 }) },
}

export type SoundName = keyof typeof sounds

export function play<N extends SoundName>(name: N, ...args: Parameters<(typeof sounds)[N]>) {
  if (!soundOn.value || !ctx || ctx.state !== 'running') return
  ;(sounds[name] as (...a: unknown[]) => void)(...args)
}

/** 蓄力音：音高随进度上升，返回停止函数。 */
export function chargeTone(): { set: (progress: number) => void; stop: () => void } {
  if (!soundOn.value || !ctx || !master || ctx.state !== 'running') return { set() {}, stop() {} }
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  const ac = ctx
  osc.type = 'triangle'
  osc.frequency.value = 180
  env.gain.setValueAtTime(0, ac.currentTime)
  env.gain.linearRampToValueAtTime(0.09, ac.currentTime + 0.05)
  osc.connect(env).connect(master)
  osc.start()
  return {
    set: (p) => osc.frequency.setTargetAtTime(180 + p * 620, ac.currentTime, 0.02),
    stop: () => { env.gain.setTargetAtTime(0, ac.currentTime, 0.02); osc.stop(ac.currentTime + 0.12) },
  }
}

export function vibrate(pattern: number | number[]) {
  // 用户还没触摸过页面时浏览器会拒绝并报错
  if (soundOn.value && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern)
}
