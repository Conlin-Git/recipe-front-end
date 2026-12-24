/**
 * 微音效：全部由 Web Audio 实时合成，不加载任何音频文件。
 *
 * iOS / 微信浏览器禁止自动播放，首次触摸时静默解锁 AudioContext；
 * 解锁前的调用直接忽略，不排队补播。
 */
import { ref, watch } from 'vue'
import { refreshAudioSession, setEffectsAudible, touchAudioSession } from './audioSession'
import { onWeChatReady } from './wechat'

const STORAGE_KEY = 'afu_sound'
export const soundOn = ref(readSetting())

function readSetting() {
  try { return localStorage.getItem(STORAGE_KEY) !== 'off' } catch { return true }
}
watch(soundOn, (on) => {
  try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off') } catch { /* 隐私模式不可写时只在本次生效 */ }
  setEffectsAudible(on && claimed)
})

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
/** 当前这一声往哪儿出：平时是 master，playAt 期间换成带左右声像的节点 */
let output: AudioNode | null = null

const LEVEL = 0.5, DUCKED = 0.18, RELEASE_MS = 350
const talking = new Set<string>()
let release: ReturnType<typeof setTimeout> | undefined
/** 有人说话或在放语音包时把音效压低，全部说完 0.35 秒后再抬回来。key 区分来源，互不打架 */
export function duck(key: string, on: boolean) {
  const before = talking.size
  if (on) talking.add(key); else talking.delete(key)
  if (!!before === !!talking.size) return
  clearTimeout(release)
  const apply = () => { if (ctx && master) master.gain.setTargetAtTime(talking.size ? DUCKED : LEVEL, ctx.currentTime, 0.06) }
  if (talking.size) apply(); else release = setTimeout(apply, RELEASE_MS)
}

/** 有没有向系统声明过「这一页要出声」 */
let claimed = false
/**
 * 供节拍器、白噪音等需要直接编排节点的模块使用；必须在用户手势里首次调用。
 * claim 为 false 时只把上下文备好，不向系统声明：声明会停掉用户正在听的歌，要等他真的碰了页面。
 */
export function audioContext(claim = true): AudioContext {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' })
    const limiter = ctx.createDynamicsCompressor()
    master = ctx.createGain()
    master.gain.value = talking.size ? DUCKED : LEVEL
    master.connect(limiter).connect(ctx.destination)
    ctx.onstatechange = wake
  }
  if (claim && !claimed) { claimed = true; setEffectsAudible(soundOn.value) }
  if (ctx.state !== 'running') void ctx.resume()
  return ctx
}
/** 来电、Siri、切后台会让 iPhone 的声音停在 interrupted，回来后要重新唤醒并声明会话 */
function wake() {
  if (!ctx || document.hidden) return
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  refreshAudioSession()
}

export function installSoundUnlock() {
  const unlock = () => { audioContext() }
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(type, unlock, { once: true, passive: true, capture: true })
  }
  // 微信里桥一就绪就能备好音频，不必等第一次触摸；关了音效就不碰
  onWeChatReady(() => { if (soundOn.value) audioContext(false) })
  // 切回前台时系统可能已挂起音频；有些打断结束后要等下一次触摸才允许恢复
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pointerdown', wake, { passive: true, capture: true })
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
  osc.connect(env).connect(output ?? master)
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
  source.connect(filter).connect(env).connect(output ?? master)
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
  /** 给了音高就是棘轮音：一格一格往上走，扇形卡带、底栏切换、转轴用 */
  tick: (pitch?: number) => (pitch === undefined ? hit(4200, { dur: 0.012, gain: 0.16, q: 4 }) : tone(640 + pitch * 34, { type: 'triangle', to: 220, dur: 0.03, gain: 0.2 })),
  /** 桌灵方糖：软软地往上扬一下 */
  meow: () => { tone(620, { to: 980, dur: 0.09, gain: 0.17 }); tone(980, { to: 740, at: 0.075, dur: 0.12, gain: 0.15 }) },
  /** 实体小铜铃：两次敲击，泛音慢慢散开 */
  bell: () => { for (const at of [0, 0.16]) for (const [f, g, d] of [[1244.5, 0.12, 0.9], [2489, 0.07, 0.6], [3735, 0.04, 0.4], [5587, 0.02, 0.25]] as const) tone(f, { at, dur: d, gain: g }) },
  /** 唱针落盘：一声闷响，接着几下黑胶底噪 */
  needle: () => { tone(90, { to: 52, dur: 0.12, gain: 0.3 }); hit(700, { type: 'lowpass', dur: 0.1, gain: 0.2 }); for (let k = 0; k < 16; k++) hit(1800 + Math.random() * 3400, { at: 0.12 + Math.random() * 1.9, dur: 0.008, gain: 0.03 + Math.random() * 0.07, q: 2 }) },
  /** 玻璃风铃 */
  chime: () => [7, 9, 5, 8].forEach((n, i) => tone(PENTATONIC[n]! * 1.25, { at: i * 0.09, dur: 0.7, gain: 0.06 })),
  key: () => { hit(2300 + Math.random() * 700, { dur: 0.022, gain: 0.2, q: 1.8 }); tone(170, { type: 'triangle', dur: 0.03, gain: 0.08 }) },
  combo: (i = 0) => tone(PENTATONIC[Math.min(i, PENTATONIC.length - 1)]!, { type: 'triangle', dur: 0.24, gain: 0.2 }),
  success: () => [0, 2, 4].forEach((n, i) => tone(PENTATONIC[n]!, { type: 'triangle', at: i * 0.07, dur: 0.22, gain: 0.13 })),
  win: () => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.1, dur: 0.6, gain: 0.15 })); [1318.5, 1568].forEach((f) => tone(f, { at: 0.42, dur: 0.9, gain: 0.07 })) },
  lose: () => [392, 349.2, 293.7].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.16, dur: 0.34, gain: 0.14 })),
  error: () => { tone(190, { type: 'square', dur: 0.08, gain: 0.05 }); tone(150, { type: 'square', at: 0.09, dur: 0.12, gain: 0.05 }) },
  alarm: () => { for (let i = 0; i < 3; i++) tone(180, { type: 'sawtooth', to: 90, at: i * 0.22, dur: 0.2, gain: 0.16 }) },
  // ---- 互动道具命中：i 是连击数，越连音越高 ----
  splat: (i = 0) => { hit(700 + i * 90, { type: 'lowpass', dur: 0.22, gain: 0.5, q: 2, to: 180 }); hit(2400 + i * 200, { at: 0.02, dur: 0.12, gain: 0.16, to: 600 }); tone(170 + i * 24, { to: 70, dur: 0.14, gain: 0.26 }) },
  crack: (i = 0) => { for (let k = 0; k < 4; k++) hit(3600 + i * 220 + k * 500, { at: k * 0.018, dur: 0.02, gain: 0.3, q: 5 }); hit(620, { type: 'lowpass', at: 0.07, dur: 0.18, gain: 0.32, to: 200 }) },
  slap: (i = 0) => { hit(1500 + i * 130, { dur: 0.05, gain: 0.55, q: 0.7 }); tone(230 + i * 26, { type: 'triangle', to: 120, dur: 0.1, gain: 0.3 }) },
  frost: (i = 0) => { hit(5200, { type: 'highpass', dur: 0.16, gain: 0.16 }); hit(900 + i * 80, { type: 'lowpass', dur: 0.12, gain: 0.34, to: 300 }); tone(1900 + i * 120, { at: 0.05, dur: 0.2, gain: 0.05 }) },
  zap: (i = 0) => { for (let k = 0; k < 5; k++) tone(900 + Math.random() * 1600 + i * 80, { type: 'sawtooth', to: 90, at: k * 0.05, dur: 0.05, gain: 0.09 }); hit(300, { type: 'lowpass', at: 0.12, dur: 0.5, gain: 0.4, to: 60 }) },
  sparkle: (i = 0) => [0, 2, 4, 7].forEach((n, k) => tone(PENTATONIC[Math.min(n + i, PENTATONIC.length - 1)]! * 1.5, { at: k * 0.055, dur: 0.3, gain: 0.07 })),
  clink: (i = 0) => { for (const f of [2350, 3520, 5270]) tone(f + i * 90, { dur: 0.5, gain: 0.07 }); hit(4200, { dur: 0.02, gain: 0.2 }); hit(6500, { type: 'highpass', at: 0.1, dur: 0.5, gain: 0.04 }) },
  blast: (i = 0) => { hit(1400, { dur: 0.12, gain: 0.2, to: 4200 }); tone(110, { to: 40, at: 0.1, dur: 0.4, gain: 0.5 }); hit(900, { type: 'lowpass', at: 0.1, dur: 0.5, gain: 0.5, to: 90 }); for (let k = 0; k < 6; k++) hit(3200 + i * 150 + Math.random() * 2400, { at: 0.24 + k * 0.05, dur: 0.03, gain: 0.12, q: 5 }) },
  whoosh: () => hit(700, { dur: 0.3, gain: 0.07, q: 0.8, to: 2600 }),
  // ---- 纸、木头和小器物 ----
  /** 朱砂印压在纸上的一声闷响，power 是蓄力多少，0–1。和到处在用的 stamp 分开，不改原来那些操作的听感 */
  seal: (power = 0.9) => { const g = 0.4 + power * 0.6; tone(95, { to: 42, dur: 0.11, gain: 0.5 * g }); hit(240, { type: 'lowpass', dur: 0.035, gain: 0.6 * g }); hit(520, { dur: 0.04, gain: 0.22 * g }) },
  /** 刮箔、擦桌子的沙沙声：speed 0–1，手越快越响 */
  scratch: (speed = 0.5) => hit(2200 + Math.random() * 2600, { dur: 0.028, gain: 0.04 + speed * 0.12, q: 1.2 }),
  /** 折一下纸角 */
  fold: () => { hit(1600, { type: 'highpass', dur: 0.045, gain: 0.15 }); tone(800, { type: 'triangle', dur: 0.018, gain: 0.06 }) },
  /** 剪刀合一下：两片刃先后擦过 */
  snip: () => { for (const at of [0, 0.022]) hit(3200, { at, dur: 0.02, gain: 0.32, q: 6 }) },
  /** 指节敲木桌：笃笃 */
  knock: () => { for (const at of [0, 0.13]) { hit(180, { at, dur: 0.065, gain: 0.95, q: 5 }); hit(340, { at, dur: 0.05, gain: 0.5, q: 6 }); tone(196, { type: 'triangle', to: 118, at, dur: 0.065, gain: 0.2 }) } },
  /** 铅笔划过宣纸：pitch 是音高倍数，每一笔再随机偏一点 */
  pencil: (pitch = 1) => hit((1900 + Math.random() * 1700) * pitch * (0.85 + Math.random() * 0.3), { dur: 0.022, gain: 0.07, q: 1.5 }),
  /** 撕胶带：拖得越快越尖，拖着的时候接连放 */
  tapeRip: (speed = 0.4) => { for (let k = 0; k < 6; k++) hit(1100 + speed * 2400 + k * 60, { at: k * 0.02, dur: 0.018, gain: 0.13, q: 1.4 }) },
  /** 翻手账纸页：柔和的纸面起落沙沙声 */
  pageFlip: () => { hit(820, { type: 'lowpass', dur: 0.19, gain: 0.22, to: 2100 }); hit(540, { type: 'lowpass', at: 0.09, dur: 0.13, gain: 0.14, to: 380 }) },
  /** 轻柔提示不可操作（如不能给自己点赞） */
  nope: () => { tone(175, { to: 135, dur: 0.09, gain: 0.12 }) },
  /** 小木鱼：空腔里圆圆的一声 */
  woodfish: () => { tone(520, { to: 440, dur: 0.14, gain: 0.34 }); tone(1040, { to: 900, dur: 0.07, gain: 0.08 }); hit(900, { dur: 0.012, gain: 0.16, q: 2 }) },
  notify: () => { tone(784, { dur: 0.14, gain: 0.1 }); tone(1175, { at: 0.09, dur: 0.22, gain: 0.1 }) },
}

export type SoundName = keyof typeof sounds

export function play<N extends SoundName>(name: N, ...args: Parameters<(typeof sounds)[N]>) {
  if (!soundOn.value || !ctx || ctx.state !== 'running') return
  touchAudioSession()
  ;(sounds[name] as (...a: unknown[]) => void)(...args)
}

/** 从屏幕上的某个位置发声：pan 为 -1（最左）到 1（最右） */
export function playAt<N extends SoundName>(pan: number, name: N, ...args: Parameters<(typeof sounds)[N]>) {
  if (!soundOn.value || !ctx || !master || ctx.state !== 'running') return
  // 老版本 Safari 没有 StereoPannerNode，退回正中
  if (!ctx.createStereoPanner) return play(name, ...args)
  const node = ctx.createStereoPanner()
  node.pan.value = Math.min(1, Math.max(-1, pan)) * 0.8
  node.connect(master)
  output = node
  try { play(name, ...args) } finally { output = null }
  setTimeout(() => node.disconnect(), 3000)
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
