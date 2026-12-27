/** 跳一跳：2.5D 等距投影的自研小引擎，只依赖 Canvas 2D。 */
import { rngFrom } from '../core/rng'
import { inside, JumpChallenge, type JumpOptions, MAX_CHARGE, REACH, spawn, target } from './rules'
import { ambient } from '../../design-system/lively'
import { season, type Season } from '../../design-system/season'
import { chargeTone, play, vibrate } from '../../design-system/sound'
import { paintSouvenir } from './souvenirs'

interface Platform { x: number; z: number; r: number; h: number; round: boolean; tone: Tone; born: number; squash: number
  /** 跳过之后换成当季物件：第几件、从什么时候开始换；贴图按这块台子的大小画一次，look 记着画的时候是哪一季、什么主题 */
  kept: { item: number; at: number; look: string; art: HTMLCanvasElement | null } | null
}
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number; /** 花瓣：扁的、打着转往下落 */ petal?: boolean }
interface Popup { x: number; y: number; text: string; life: number; gold: boolean }
type Phase = 'idle' | 'charge' | 'jump' | 'fall' | 'over'

const COS = Math.cos(Math.PI / 6), SIN = 0.5
const INK = '#211b16'
/** 一块积木的四种颜色：台面、背光侧、受光侧、台面上的描圈 */
type Tone = readonly [top: string, shade: string, side: string, ring: string]
/** 七块水彩积木：朱砂、黄铜、抹茶、水青、晴空、樱粉、原木 */
const TONES: readonly Tone[] = [
  ['#dd5b3b', '#a63218', '#c4421f', '#fbd9c4'],
  ['#f3cc6b', '#a5751f', '#d19a33', '#fff3cf'],
  ['#8fce9f', '#2d7353', '#4b9570', '#e3f4e2'],
  ['#9ad4cd', '#3b7f7a', '#5faaa3', '#e6f6f2'],
  ['#8ab6da', '#2d6699', '#4f88b8', '#e4eff8'],
  ['#f3a9bb', '#b04a68', '#d6748f', '#fdeaee'],
  ['#ebc78f', '#8c6239', '#b98a4f', '#fbeccb'],
]
/** 破纪录时撒的花 */
const PETALS = ['#e66487', '#ffb8ce', '#f6d365', '#d94a2b', '#8fce9f', '#8ab6da']
/** 往黑胡桃木色里掺两成 */
const dim = (hex: string) => `#${[1, 3, 5].map((i, k) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.8 + [23, 20, 18][k]! * 0.2).toString(16).padStart(2, '0')).join('')}`
const NIGHT = new Map(TONES.map((t) => [t, t.map(dim) as unknown as Tone]))
export interface WorldEvents { score: (score: number, combo: number) => void; over: (score: number, jumps: number) => void }

export class JumpWorld {
  private readonly ctx: CanvasRenderingContext2D
  private readonly canvas: HTMLCanvasElement
  private readonly events: WorldEvents
  private raf = 0
  private last = 0
  private time = 0
  private width = 0
  private height = 0
  private zoom = 1
  private dark = false

  private platforms: Platform[] = []
  private particles: Particle[] = []
  private popups: Popup[] = []
  private ripple = { x: 0, z: 0, t: 1, gold: false }
  private me = { x: 0, y: 0, z: 0, spin: 0, squash: 0 }
  private jump = { from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, t: 0, dur: 0.5, peak: 60, axis: 1 }
  private camera = { x: 0, y: 0 }
  private phase: Phase = 'idle'
  private chargeAt = 0
  private tone: ReturnType<typeof chargeTone> | null = null
  private fallTilt = 0
  score = 0
  combo = 0
  jumps = 0
  private seed = 0
  private rng = rngFrom(0)
  private distances: number[] = []
  readonly challenge: JumpChallenge
  private choices: boolean[] = []
  toggleTicket() {
    if (this.phase === 'idle' && this.combo && this.challenge.tickets) this.challenge.chosen = !this.challenge.chosen
  }
  proof(through = this.jumps) {
    const round = { seed: this.seed, distances: this.distances.slice(0, through) }
    return this.challenge.active ? { ...round, options: { extVersion: 1, xRingEvery: this.challenge.every, xComboSave: this.challenge.supply }, used: this.choices.slice() } : round
  }
  /** 以前的最好成绩，由界面填；0 是还不知道 */
  best = 0
  private cheered = false
  /** 这一局换了几件，决定下一件是什么。不用随机数，台子的随机顺序和原来一样 */
  private kept = 0

  constructor(canvas: HTMLCanvasElement, events: WorldEvents, options?: JumpOptions) {
    this.challenge = new JumpChallenge(options)
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.events = events
    this.reset()
    this.raf = requestAnimationFrame(this.frame)
  }

  setDark(value: boolean) { this.dark = value }
  resize(width: number, height: number) {
    const ratio = Math.min(devicePixelRatio || 1, 2)
    this.width = width
    this.height = height
    this.canvas.width = Math.round(width * ratio)
    this.canvas.height = Math.round(height * ratio)
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.zoom = Math.min(1.7, Math.max(0.85, Math.min(width / 380, height / 560)))
  }

  reset() {
    this.seed = Math.floor(Math.random() * 0x100000000)
    this.rng = rngFrom(this.seed)
    this.distances = []
    this.challenge.reset()
    this.choices = []
    this.platforms = [this.make(0, 0, 62), this.make(0, -150, 58)]
    this.particles = []
    this.popups = []
    this.me = { x: 0, y: 0, z: 0, spin: 0, squash: 0 }
    this.score = this.combo = this.jumps = this.kept = 0
    this.cheered = false
    this.fallTilt = 0
    this.phase = 'idle'
    const c = this.focus()
    this.camera = { ...c }
    this.events.score(0, 0)
  }
  private make(x: number, z: number, r: number): Platform {
    return { x, z, r, h: 46, round: this.rng() < 0.35, tone: TONES[Math.floor(Math.random() * 7)]!, born: this.time, squash: 0, kept: null }
  }
  private get current() { return this.platforms[this.platforms.length - 2]! }
  private get next() { return this.platforms[this.platforms.length - 1]! }
  private focus() {
    const a = this.project(this.current.x, 0, this.current.z), b = this.project(this.next.x, 0, this.next.z)
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  private project(x: number, y: number, z: number) { return { x: (x - z) * COS, y: (x + z) * SIN - y } }

  press() {
    if (this.phase !== 'idle') return
    this.phase = 'charge'
    this.chargeAt = performance.now()
    this.tone = chargeTone()
  }
  cancel() {
    if (this.phase === 'charge') {
      this.phase = 'idle'
      this.tone?.stop()
      this.tone = null
    }
    this.last = 0
  }
  release() {
    if (this.phase !== 'charge') return
    const held = Math.min(MAX_CHARGE, performance.now() - this.chargeAt)
    this.tone?.stop()
    this.tone = null
    const distance = held * REACH
    this.distances.push(distance)
    if (this.challenge.active) this.choices.push(this.challenge.chosen)
    this.jump = { from: { x: this.me.x, z: this.me.z }, to: target(this.me, this.next, distance), t: 0, dur: 0.32 + distance / 900, peak: 46 + distance * 0.32, axis: this.next.x < this.current.x ? -1 : 1 }
    this.phase = 'jump'
    this.jumps++
    vibrate(6)
  }

  private land() {
    const { x, z } = this.jump.to
    this.me = { x, z, y: 0, spin: 0, squash: 1 }
    if (inside(this.next, x, z)) {
      const off = Math.hypot(x - this.next.x, z - this.next.z)
      const { perfect, combo, gain } = this.challenge.land(off, this.next.r, this.combo)
      this.combo = combo
      this.score += gain
      this.next.squash = 1
      this.ripple = { x, z, t: 0, gold: perfect }
      if (perfect) { play('combo', this.combo - 1); vibrate([8, 30, 8]); this.burst(x, z, 16 + this.combo * 2, this.dark ? '#f6d365' : '#d99a35') } else { play('wood'); this.burst(x, z, 7, this.dark ? '#a99e90' : '#c9b48f') }
      const p = this.project(x, 74, z)
      this.popups.push({ ...p, text: perfect ? `Perfect ×${this.combo}  +${gain}` : `+${gain}`, life: 1, gold: perfect })
      this.spawn()
      // 刚离开的那块已经用不上了，碰撞只看脚下和下一块
      const left = this.platforms[this.platforms.length - 3]
      if (left) left.kept = { item: this.kept++, at: ambient() ? this.time : -1, look: '', art: null }
      if (this.best && !this.cheered && this.score > this.best) this.cheer()
      this.phase = 'idle'
      this.events.score(this.score, this.combo)
    } else if (inside(this.current, x, z)) {
      this.phase = 'idle'
      play('step')
    } else {
      this.phase = 'fall'
      this.fallTilt = inside(this.next, x, z, 14) || inside(this.current, x, z, 14) ? 1 : 0
      play('lose')
      vibrate(60)
    }
  }
  private spawn() {
    const { x, z, r } = spawn(this.next, this.score, this.rng)
    this.platforms.push(this.make(x, z, r))
    if (this.platforms.length > 7) this.platforms.shift()
  }
  private burst(x: number, z: number, count: number, color: string) {
    const p = this.project(x, 2, z)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 110
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 60, life: 1, color, size: 1.5 + Math.random() * 2.5 })
    }
  }

  /** 超过自己以前的最好成绩：跳过的台子一起撒花，一局一次 */
  private cheer() {
    this.cheered = true
    if (!ambient()) return
    play('sparkle')
    this.platforms.slice(0, -2).forEach((p, i) => {
      const o = this.project(p.x, 4, p.z)
      for (let k = 0; k < 12; k++) {
        // 用两组无理数错开，看着散，又不动用随机数
        const a = (k * 0.7549 + i * 0.31) % 1, b = (k * 0.5698 + i * 0.47) % 1
        this.particles.push({ x: o.x, y: o.y, vx: (a - 0.5) * 170, vy: -130 - b * 150, life: 1.9 + b * 0.4, color: PETALS[(k + i) % PETALS.length]!, size: 2.6 + a * 1.6, petal: true })
      }
    })
  }

  private readonly frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.04, (now - (this.last || now)) / 1000)
    this.last = now
    this.time += dt
    this.update(dt)
    this.draw()
  }
  private update(dt: number) {
    if (this.phase === 'charge') {
      const p = Math.min(1, (performance.now() - this.chargeAt) / MAX_CHARGE)
      this.tone?.set(p)
      this.me.squash = p * 0.5
      this.current.squash = p * 0.55
      if (Math.random() < 0.3 + p * 0.6) {
        // 能量粒子向棋子聚拢
        const c = this.project(this.me.x, 18, this.me.z), a = Math.random() * Math.PI * 2, d = 46
        this.particles.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.7, vx: -Math.cos(a) * 92, vy: -Math.sin(a) * 64, life: 0.5, color: `hsl(${40 - p * 28} 78% 58%)`, size: 1.6 + p * 1.6 })
      }
    } else {
      this.me.squash *= Math.exp(-dt * 14)
      for (const p of this.platforms) p.squash *= Math.exp(-dt * 10)
    }
    if (this.phase === 'jump') {
      const j = this.jump
      j.t = Math.min(1, j.t + dt / j.dur)
      this.me.x = j.from.x + (j.to.x - j.from.x) * j.t
      this.me.z = j.from.z + (j.to.z - j.from.z) * j.t
      this.me.y = 4 * j.peak * j.t * (1 - j.t)
      this.me.spin = j.t * Math.PI * 2 * j.axis
      if (j.t >= 1) this.land()
    } else if (this.phase === 'fall') {
      this.me.y -= dt * 190
      this.me.spin += dt * 5 * this.fallTilt * this.jump.axis
      if (this.me.y < -120) { this.phase = 'over'; this.events.over(this.score, this.jumps) }
    }
    const f = this.focus(), k = 1 - Math.exp(-dt * 6)
    this.camera.x += (f.x - this.camera.x) * k
    this.camera.y += (f.y - this.camera.y) * k
    this.ripple.t = Math.min(1, this.ripple.t + dt * 1.9)
    this.particles = this.particles.filter((p) => { p.life -= dt * 1.7; if (p.petal) p.vy += dt * 300; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0 })
    this.popups = this.popups.filter((p) => { p.life -= dt * 1.1; p.y -= dt * 38; return p.life > 0 })
  }

  private draw() {
    const { ctx: c, width: w, height: h, dark } = this
    c.clearRect(0, 0, w, h)
    c.save()
    c.translate(w / 2, h * 0.56)
    c.scale(this.zoom, this.zoom)
    c.translate(-this.camera.x, -this.camera.y)
    const order = [...this.platforms].sort((a, b) => a.x + a.z - (b.x + b.z))
    const depth = this.me.x + this.me.z
    let drawn = false
    for (const p of order) {
      // 坠落时棋子可能被前面的平台遮住，按深度插入
      if (!drawn && this.phase === 'fall' && p.x + p.z > depth) { this.drawMe(); drawn = true }
      if (p.kept && season.value) this.drawKept(p, season.value); else this.drawPlatform(p)
      if (p === this.next || p === this.current) this.drawRipple(p)
    }
    if (!drawn && this.phase !== 'over') this.drawMe()
    for (const p of this.particles) { c.globalAlpha = Math.min(1, p.life * 1.4); c.fillStyle = p.color; c.beginPath(); if (p.petal) c.ellipse(p.x, p.y, p.size * 1.5, p.size * 0.8, p.life * 5, 0, 7); else c.arc(p.x, p.y, p.size, 0, 7); c.fill() }
    c.globalAlpha = 1
    c.textAlign = 'center'
    for (const p of this.popups) {
      c.globalAlpha = Math.min(1, p.life * 2)
      c.font = `${p.gold ? 800 : 700} ${p.gold ? 19 : 17}px -apple-system, "PingFang SC", sans-serif`
      c.lineWidth = 4
      c.strokeStyle = dark ? '#171412' : '#fffdf7'
      c.strokeText(p.text, p.x, p.y)
      c.fillStyle = p.gold ? (dark ? '#f6d365' : '#b06f0c') : dark ? '#f7f1e6' : INK
      c.fillText(p.text, p.x, p.y)
    }
    c.restore()
  }
  /** 跳过的台子换成当季物件，占地和原来那块差不多；季节、主题、画布大小变了才重画贴图 */
  private drawKept(p: Platform, now: Season) {
    const c = this.ctx, kept = p.kept!, size = p.r * 2.5, scale = this.zoom * Math.min(devicePixelRatio || 1, 2), look = `${now}${this.dark}${scale}`
    if (kept.look !== look) { kept.look = look; kept.art = paintSouvenir(now, kept.item, size * scale, this.dark) }
    const g = this.project(p.x, -p.h, p.z), t = kept.at < 0 ? 1 : Math.min(1, (this.time - kept.at) / 0.34), k = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2
    c.fillStyle = this.dark ? 'rgba(8,6,4,.42)' : 'rgba(92,62,28,.17)'
    c.beginPath(); c.ellipse(g.x + 8, g.y + 4, p.r * 1.12, p.r * 0.5, 0, 0, 7); c.fill()
    c.drawImage(kept.art!, g.x - (size * k) / 2, g.y - size * k * 0.8, size * k, size * k)
  }
  private drawPlatform(p: Platform) {
    const c = this.ctx
    const age = Math.min(1, (this.time - p.born) / 0.5)
    // 新平台从高处弹落
    const drop = age < 1 ? (1 - age) ** 2 * 120 * Math.cos(age * 7) : 0
    const height = p.h * (1 - p.squash * 0.28), top = drop - p.h + height
    // 夜里整块压暗，颜色关系不变
    const [topColor, shade, side, ring] = this.dark ? NIGHT.get(p.tone)! : p.tone
    c.lineJoin = c.lineCap = 'round'
    const at = (x: number, y: number, z: number) => this.project(p.x + x, y, p.z + z)
    // 地面投影
    c.fillStyle = this.dark ? 'rgba(8,6,4,.42)' : 'rgba(92,62,28,.17)'
    const s = this.project(p.x + 14, -p.h, p.z - 4)
    c.beginPath(); c.ellipse(s.x, s.y + 6, p.r * 1.32, p.r * 0.76, 0, 0, 7); c.fill()
    if (p.round) {
      const o = at(0, top, 0), rx = p.r * COS * 1.2247, ry = rx * 0.577
      c.fillStyle = shade
      c.beginPath(); c.ellipse(o.x, o.y + height, rx, ry, 0, 0, Math.PI); c.lineTo(o.x - rx, o.y); c.ellipse(o.x, o.y, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill()
      c.fillStyle = side
      c.beginPath(); c.moveTo(o.x, o.y + ry); c.lineTo(o.x, o.y + height + ry); c.ellipse(o.x, o.y + height, rx, ry, 0, Math.PI / 2, 0, true); c.lineTo(o.x + rx, o.y); c.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI / 2); c.fill()
      c.strokeStyle = INK; c.lineWidth = 2
      c.beginPath(); c.moveTo(o.x - rx, o.y); c.lineTo(o.x - rx, o.y + height); c.ellipse(o.x, o.y + height, rx, ry, 0, Math.PI, 0, true); c.lineTo(o.x + rx, o.y); c.stroke()
      c.fillStyle = topColor
      c.beginPath(); c.ellipse(o.x, o.y, rx, ry, 0, 0, 7); c.fill(); c.stroke()
      c.strokeStyle = ring; c.lineWidth = 1.6
      c.beginPath(); c.ellipse(o.x, o.y, rx * 0.72, ry * 0.72, 0, 0, 7); c.stroke()
    } else {
      const r = p.r
      const quad = (points: Array<{ x: number; y: number }>, color: string) => { c.fillStyle = color; c.beginPath(); points.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke() }
      const A = at(-r, top, r), B = at(r, top, r), C = at(r, top, -r), D = at(-r, top, -r), down = (q: { x: number; y: number }) => ({ x: q.x, y: q.y + height })
      quad([A, B, down(B), down(A)], shade)
      quad([B, C, down(C), down(B)], side)
      quad([A, B, C, D], topColor)
      const q = r * 0.62
      c.strokeStyle = ring; c.lineWidth = 1.6
      c.beginPath(); [at(-q, top, q), at(q, top, q), at(q, top, -q), at(-q, top, -q)].forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y))); c.closePath(); c.stroke()
    }
    if (p === this.next) {
      const o = at(0, top, 0)
      if (this.challenge.ring) {
        c.strokeStyle = INK
        c.lineWidth = 2
        for (const scale of [.5, .75]) {
          const rx = p.r * COS * 1.2247 * scale
          c.beginPath(); c.ellipse(o.x, o.y, rx, rx * .577, 0, 0, Math.PI * 2); c.stroke()
        }
        return
      }
      c.fillStyle = '#fffdf7'; c.strokeStyle = INK; c.lineWidth = 1.2; c.globalAlpha = 0.9
      c.beginPath(); c.ellipse(o.x, o.y, 4.4, 2.5, 0, 0, 7); c.fill(); c.stroke(); c.globalAlpha = 1
    }
  }
  private drawRipple(p: Platform) {
    const { t, x, z, gold } = this.ripple
    if (t >= 1 || !inside(p, x, z)) return
    const c = this.ctx, o = this.project(x, 0, z)
    c.strokeStyle = gold ? '#f6d365' : '#fffdf7'
    for (const delay of gold ? [0, 0.16, 0.32] : [0]) {
      const k = Math.min(1, Math.max(0, (t - delay) / (1 - delay)))
      if (!k || k >= 1) continue
      c.globalAlpha = 1 - k; c.lineWidth = 3 * (1 - k) + 0.6
      c.beginPath(); c.ellipse(o.x, o.y, k * (gold ? 58 : 34), k * (gold ? 33 : 20), 0, 0, 7); c.stroke()
    }
    c.globalAlpha = 1
  }
  private drawMe() {
    const c = this.ctx
    const stand = this.phase === 'charge' ? -this.current.squash * 0.28 * this.current.h : 0
    if (this.phase !== 'fall') {
      const g = this.project(this.me.x, stand, this.me.z), k = Math.max(0.35, 1 - this.me.y / 160)
      c.fillStyle = 'rgba(38,24,12,.26)'; c.beginPath(); c.ellipse(g.x + 3, g.y + 1, 13 * k, 7 * k, 0, 0, 7); c.fill()
    }
    const o = this.project(this.me.x, this.me.y + stand, this.me.z)
    const squash = this.me.squash, sy = 1 - squash * 0.62, sx = 1 + squash * 0.42
    c.save()
    c.translate(o.x, o.y)
    c.translate(0, -24); c.rotate(this.me.spin); c.translate(0, 24)
    c.scale(sx, sy)
    // 小木偶：晴空蓝的褂子、朱砂围巾、原木脑袋，轮廓和落点与原来的棋子完全一样
    c.strokeStyle = INK; c.lineWidth = 2; c.lineJoin = c.lineCap = 'round'
    const body = c.createLinearGradient(-11, 0, 11, 0)
    body.addColorStop(0, '#4f88b8'); body.addColorStop(0.45, '#2d6699'); body.addColorStop(1, '#1f486e')
    c.fillStyle = body
    c.beginPath(); c.moveTo(-11, -3); c.quadraticCurveTo(-8, -26, -5, -32); c.lineTo(5, -32); c.quadraticCurveTo(8, -26, 11, -3); c.ellipse(0, -3, 11, 5.5, 0, 0, Math.PI); c.closePath(); c.fill(); c.stroke()
    c.fillStyle = '#f6d365'
    c.beginPath(); c.arc(0, -17, 1.5, 0, 7); c.arc(0, -9.5, 1.5, 0, 7); c.fill()
    c.fillStyle = '#d94a2b'; c.lineWidth = 1.6
    c.beginPath(); c.ellipse(0, -30.5, 6.6, 3, 0, 0, 7); c.fill(); c.stroke()
    const head = c.createRadialGradient(-3, -45, 1, 0, -41, 10)
    head.addColorStop(0, '#fff0d4'); head.addColorStop(0.6, '#f3d9a8'); head.addColorStop(1, '#dcb372')
    c.fillStyle = head; c.lineWidth = 2
    c.beginPath(); c.arc(0, -41, 9.5, 0, 7); c.fill(); c.stroke()
    c.fillStyle = INK
    c.beginPath(); c.arc(-3.4, -41, 1.35, 0, 7); c.arc(3.4, -41, 1.35, 0, 7); c.fill()
    c.fillStyle = 'rgba(230,100,135,.55)'
    c.beginPath(); c.ellipse(-5.6, -38, 1.7, 1.1, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(5.6, -38, 1.7, 1.1, 0, 0, 7); c.fill()
    c.restore()
  }
  get state() { return this.phase }
  destroy() { cancelAnimationFrame(this.raf); this.tone?.stop() }
}
