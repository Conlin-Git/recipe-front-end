/**
 * 白噪音引擎：六条音轨全部由噪声、滤波器与调度器实时合成，不下载任何音频。
 * 与界面音效共用同一个 AudioContext，但走独立的总线，不受音效开关影响。
 */
import { reactive, watch } from 'vue'
import { keepAudioAlive } from '../../design-system/audioSession'
import type { Season } from '../../design-system/season'
import { audioContext } from '../../design-system/sound'
import { raining } from '../desk/deskLife'

export const TRACKS = [
  { id: 'rain', name: '雨声' }, { id: 'fire', name: '壁炉' }, { id: 'cafe', name: '咖啡馆' },
  { id: 'wave', name: '海浪' }, { id: 'keys', name: '键盘' }, { id: 'wind', name: '林间风' }, { id: 'cicada', name: '蝉鸣风铃' },
] as const
export type TrackId = (typeof TRACKS)[number]['id']
export type Mix = Record<TrackId, number>
export const SILENT: Mix = { rain: 0, fire: 0, cafe: 0, wave: 0, keys: 0, wind: 0, cicada: 0 }
export const PRESETS: Array<{ name: string; mix: Partial<Mix> }> = [
  { name: '雨夜读书', mix: { rain: 0.7, fire: 0.35 } },
  { name: '咖啡馆赶稿', mix: { cafe: 0.6, keys: 0.35, rain: 0.2 } },
  { name: '海边午睡', mix: { wave: 0.75, wind: 0.25 } },
  { name: '露营', mix: { fire: 0.65, wind: 0.45 } },
  { name: '深夜写代码', mix: { keys: 0.5, rain: 0.35, wind: 0.15 } },
]
/** 黑胶唱机按季节推荐的一张碟 */
export const SEASON_DISC: Record<Season, { name: string; mix: Partial<Mix> }> = {
  spring: { name: '微风鸟鸣', mix: { wind: 0.7 } }, summer: { name: '蝉鸣风铃', mix: { cicada: 0.65, wave: 0.2 } },
  autumn: { name: '落叶细雨', mix: { rain: 0.5, wind: 0.35 } }, winter: { name: '壁炉柴火', mix: { fire: 0.75 } },
}

interface Voice { gain: GainNode; stop: () => void }
type Builder = (ac: AudioContext, out: GainNode) => () => void

let noises: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer } | null = null
function buffers(ac: AudioContext) {
  if (noises) return noises
  const make = (fill: (data: Float32Array) => void) => { const b = ac.createBuffer(2, ac.sampleRate * 6, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); fill(d); seam(d, ac.sampleRate) } return b }
  /** 首尾交叉淡化，循环处听不出接缝 */
  const seam = (d: Float32Array, rate: number) => { const n = Math.floor(rate * 0.25); for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i]! * Math.sqrt(k) + d[d.length - n + i]! * Math.sqrt(1 - k) } }
  noises = {
    white: make((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }),
    pink: make((d) => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; d[i] = (a + b + c + w * 0.1848) * 0.16 } }),
    brown: make((d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02; d[i] = v * 3.2 } }),
  }
  return noises
}
function loop(ac: AudioContext, buffer: AudioBuffer) { const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopEnd = buffer.duration - 0.25; s.start(0, Math.random() * 5); return s }
function filter(ac: AudioContext, type: BiquadFilterType, frequency: number, q = 0.7) { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; return f }
function level(ac: AudioContext, value: number) { const g = ac.createGain(); g.gain.value = value; return g }
/** 慢速起伏：把低频振荡器接到参数上 */
function sway(ac: AudioContext, param: AudioParam, hz: number, depth: number) { const o = ac.createOscillator(), g = level(ac, depth); o.frequency.value = hz; o.connect(g).connect(param); o.start(); return () => o.stop() }
/** 随机间隔反复触发短促的声音 */
function scatter(next: () => number, fire: () => void) { let timer = 0; const tick = () => { fire(); timer = window.setTimeout(tick, next()) }; timer = window.setTimeout(tick, next()); return () => clearTimeout(timer) }
function burst(ac: AudioContext, out: AudioNode, o: { buffer: AudioBuffer; type: BiquadFilterType; freq: number; q: number; gain: number; dur: number }) {
  const s = ac.createBufferSource(), f = filter(ac, o.type, o.freq, o.q), g = level(ac, 0), p = ac.createStereoPanner()
  const t = ac.currentTime
  s.buffer = o.buffer
  p.pan.value = Math.random() * 1.2 - 0.6
  g.gain.setValueAtTime(o.gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur)
  s.connect(f).connect(g).connect(p).connect(out)
  s.start(t, Math.random() * 5, o.dur + 0.02)
}

const BUILD: Record<TrackId, Builder> = {
  rain: (ac, out) => {
    const n = buffers(ac)
    const a = loop(ac, n.pink), b = loop(ac, n.white)
    a.connect(filter(ac, 'lowpass', 2600)).connect(level(ac, 0.9)).connect(out)
    b.connect(filter(ac, 'highpass', 5200)).connect(level(ac, 0.07)).connect(out)
    const drops = scatter(() => 30 + Math.random() * 120, () => burst(ac, out, { buffer: n.white, type: 'bandpass', freq: 1800 + Math.random() * 3800, q: 9, gain: 0.05 + Math.random() * 0.13, dur: 0.03 }))
    return () => { a.stop(); b.stop(); drops() }
  },
  fire: (ac, out) => {
    const n = buffers(ac), a = loop(ac, n.brown), body = level(ac, 0.75)
    a.connect(filter(ac, 'lowpass', 520)).connect(body).connect(out)
    const flicker = sway(ac, body.gain, 0.35, 0.22)
    const crackle = scatter(() => (Math.random() < 0.3 ? 25 : 90 + Math.random() * 480), () => burst(ac, out, { buffer: n.white, type: 'bandpass', freq: 900 + Math.random() * 3200, q: 3, gain: 0.15 + Math.random() * 0.5, dur: 0.012 + Math.random() * 0.03 }))
    return () => { a.stop(); flicker(); crackle() }
  },
  cafe: (ac, out) => {
    const n = buffers(ac)
    // 人声的嗡嗡感来自几个随语速起伏的共振峰
    const offs = [[260, 0.21], [480, 0.33], [760, 0.27], [1250, 0.47]].map(([f, hz], i) => {
      const s = loop(ac, n.pink), g = level(ac, 0.5 / (1 + i * 0.5))
      s.connect(filter(ac, 'bandpass', f!, 2.2)).connect(g).connect(out)
      const slow = sway(ac, g.gain, hz!, 0.16 / (1 + i * 0.4)), fast = sway(ac, g.gain, 2.7 + i * 0.6, 0.11 / (1 + i * 0.4))
      return () => { s.stop(); slow(); fast() }
    })
    const cups = scatter(() => 1800 + Math.random() * 5200, () => {
      const t = ac.currentTime, base = 2300 + Math.random() * 1600
      for (const k of [1, 1.51, 2.32]) { const o = ac.createOscillator(), g = level(ac, 0); o.frequency.value = base * k; g.gain.setValueAtTime(0.045 / k, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35 / k); o.connect(g).connect(out); o.start(t); o.stop(t + 0.4) }
    })
    return () => { offs.forEach((f) => f()); cups() }
  },
  wave: (ac, out) => {
    const n = buffers(ac), a = loop(ac, n.pink), low = filter(ac, 'lowpass', 900), body = level(ac, 0.55), b = loop(ac, n.brown)
    a.connect(low).connect(body).connect(out)
    b.connect(level(ac, 0.35)).connect(out)
    const offs = [sway(ac, body.gain, 0.11, 0.42), sway(ac, low.frequency, 0.11, 620), sway(ac, body.gain, 0.067, 0.12)]
    return () => { a.stop(); b.stop(); offs.forEach((f) => f()) }
  },
  keys: (ac, out) => {
    const n = buffers(ac)
    let left = 0
    return scatter(() => (left > 0 ? 65 + Math.random() * 110 : 500 + Math.random() * 1700), () => {
      left = left > 0 ? left - 1 : 3 + Math.floor(Math.random() * 14)
      const space = Math.random() < 0.14
      burst(ac, out, { buffer: n.white, type: 'bandpass', freq: space ? 900 : 2100 + Math.random() * 900, q: 1.6, gain: space ? 0.6 : 0.42, dur: 0.028 })
      burst(ac, out, { buffer: n.brown, type: 'lowpass', freq: 300, q: 1, gain: 0.6, dur: 0.04 })
    })
  },
  wind: (ac, out) => {
    const n = buffers(ac), a = loop(ac, n.pink), band = filter(ac, 'bandpass', 520, 1.1), body = level(ac, 0.8), leaves = loop(ac, n.white), rustle = level(ac, 0.035)
    a.connect(band).connect(body).connect(out)
    leaves.connect(filter(ac, 'bandpass', 4600, 0.8)).connect(rustle).connect(out)
    const offs = [sway(ac, band.frequency, 0.09, 260), sway(ac, body.gain, 0.13, 0.35), sway(ac, rustle.gain, 0.17, 0.026)]
    const birds = scatter(() => 4200 + Math.random() * 9000, () => {
      const t = ac.currentTime, count = 2 + Math.floor(Math.random() * 3), base = 2800 + Math.random() * 1300
      for (let i = 0; i < count; i++) { const o = ac.createOscillator(), g = level(ac, 0), at = t + i * 0.13; o.frequency.setValueAtTime(base, at); o.frequency.exponentialRampToValueAtTime(base * 1.35, at + 0.05); o.frequency.exponentialRampToValueAtTime(base * 0.95, at + 0.1); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.05, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.11); o.connect(g).connect(out); o.start(at); o.stop(at + 0.13) }
    })
    return () => { a.stop(); leaves.stop(); offs.forEach((f) => f()); birds() }
  },
  cicada: (ac, out) => {
    // 一群蝉：窄带高频噪声，一阵响一阵歇；偶尔被风吹响一下风铃
    const n = buffers(ac), offs = [[4300, 0.09], [5100, 0.13]].map(([f, hz], i) => {
      const s = loop(ac, n.white), pulse = level(ac, 0.5), body = level(ac, 0.14 / (i + 1))
      s.connect(filter(ac, 'bandpass', f!, 14)).connect(pulse).connect(body).connect(out)
      const buzz = sway(ac, pulse.gain, 46 + i * 9, 0.5), swell = sway(ac, body.gain, hz!, 0.12 / (i + 1))
      return () => { s.stop(); buzz(); swell() }
    })
    const bells = scatter(() => 2600 + Math.random() * 6000, () => {
      const t = ac.currentTime
      for (let i = 0; i < 1 + Math.random() * 3; i++) { const o = ac.createOscillator(), g = level(ac, 0), at = t + i * 0.16; o.frequency.value = [1568, 1760, 2093, 2349][Math.floor(Math.random() * 4)]!; g.gain.setValueAtTime(0.05, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4); o.connect(g).connect(out); o.start(at); o.stop(at + 1.5) }
    })
    return () => { offs.forEach((f) => f()); bells() }
  },
}

const KEY = 'afu_ambience'
function restore(): Mix { try { const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return Object.fromEntries(TRACKS.map((t) => [t.id, Math.min(1, Math.max(0, Number(saved[t.id]) || 0))])) as Mix } catch { return { ...SILENT } } }

/** 单例：离开页面继续播放，回来时状态还在。 */
export const ambience = reactive({ mix: restore(), playing: false, master: 0.8 })
// 放着雨声时，窗影里也下雨
watch(() => ambience.playing && ambience.mix.rain > 0, (on) => { raining.value = on })
const voices = new Map<TrackId, Voice>()
let bus: GainNode | null = null
let controls = false

function output(ac: AudioContext) {
  if (bus) return bus
  bus = level(ac, ambience.master)
  bus.connect(ac.destination)
  return bus
}
function apply(id: TrackId) {
  const ac = audioContext()
  const want = ambience.playing ? ambience.mix[id] : 0
  let voice = voices.get(id)
  if (want > 0 && !voice) {
    const gain = level(ac, 0)
    gain.connect(output(ac))
    voice = { gain, stop: BUILD[id](ac, gain) }
    voices.set(id, voice)
  }
  if (!voice) return
  // 人耳对响度近似对数感知，用平方曲线让滑块更均匀
  voice.gain.gain.setTargetAtTime(want ** 2 * 0.9, ac.currentTime, 0.18)
  if (want === 0) {
    const dying = voice
    voices.delete(id)
    setTimeout(() => { dying.stop(); dying.gain.disconnect() }, 900)
  }
}
export function setTrack(id: TrackId, value: number) {
  ambience.mix[id] = value
  // 从暂停状态推起一条音轨：之前留着音量的其他音轨也要一起响，否则显示在播却没有声音
  if (value > 0 && !ambience.playing) setPlaying(true)
  else apply(id)
  clearTimeout(mixTimer)
  mixTimer = setTimeout(flushMix, 200)
}
export function setMaster(value: number) { ambience.master = value; if (bus) bus.gain.setTargetAtTime(value, audioContext().currentTime, 0.05) }
export function setPlaying(on: boolean) { ambience.playing = on; TRACKS.forEach((t) => apply(t.id)); session(on) }
export function usePreset(mix: Partial<Mix>) { ambience.mix = { ...SILENT, ...mix }; ambience.playing = true; TRACKS.forEach((t) => apply(t.id)); session(true); save() }
let mixTimer: ReturnType<typeof setTimeout> | undefined
export function flushMix() { if (mixTimer !== undefined) save() }
function save() {
  clearTimeout(mixTimer)
  mixTimer = undefined
  try { localStorage.setItem(KEY, JSON.stringify(ambience.mix)) } catch { /* 仅本次生效 */ } }
/** 锁屏和系统媒体键也能暂停 */
function session(on: boolean) {
  keepAudioAlive('ambience', on)
  if (!('mediaSession' in navigator)) return
  navigator.mediaSession.playbackState = on ? 'playing' : 'paused'
  if (controls) return
  controls = true
  navigator.mediaSession.metadata = new MediaMetadata({ title: '白噪音', artist: '方桌' })
  navigator.mediaSession.setActionHandler('play', () => setPlaying(true))
  navigator.mediaSession.setActionHandler('pause', () => setPlaying(false))
}
