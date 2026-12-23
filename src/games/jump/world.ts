/** 跳一跳：2.5D 等距投影的自研小引擎，只依赖 Canvas 2D。 */
import { chargeTone, play, vibrate } from '../../design-system/sound'

interface Platform { x: number; z: number; r: number; h: number; round: boolean; hue: number; born: number; squash: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }
interface Popup { x: number; y: number; text: string; life: number; gold: boolean }
type Phase = 'idle' | 'charge' | 'jump' | 'fall' | 'over'

const COS = Math.cos(Math.PI / 6), SIN = 0.5
const MAX_CHARGE = 1500
/** 蓄力毫秒 → 水平距离 */
const REACH = 0.235
const PERFECT = 7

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

  constructor(canvas: HTMLCanvasElement, events: WorldEvents) {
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
    this.platforms = [this.make(0, 0, 62), this.make(0, -150, 58)]
    this.particles = []
    this.popups = []
    this.me = { x: 0, y: 0, z: 0, spin: 0, squash: 0 }
    this.score = this.combo = this.jumps = 0
    this.fallTilt = 0
    this.phase = 'idle'
    const c = this.focus()
    this.camera = { ...c }
    this.events.score(0, 0)
  }
  private make(x: number, z: number, r: number): Platform {
    return { x, z, r, h: 46, round: Math.random() < 0.35, hue: [24, 42, 158, 190, 215, 243, 270][Math.floor(Math.random() * 7)]!, born: this.time, squash: 0 }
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
  release() {
    if (this.phase !== 'charge') return
    const held = Math.min(MAX_CHARGE, performance.now() - this.chargeAt)
    this.tone?.stop()
    this.tone = null
    const dx = this.next.x - this.me.x, dz = this.next.z - this.me.z
    const len = Math.hypot(dx, dz) || 1
    const distance = held * REACH
    this.jump = { from: { x: this.me.x, z: this.me.z }, to: { x: this.me.x + (dx / len) * distance, z: this.me.z + (dz / len) * distance }, t: 0, dur: 0.32 + distance / 900, peak: 46 + distance * 0.32, axis: this.next.x < this.current.x ? -1 : 1 }
    this.phase = 'jump'
    this.jumps++
    vibrate(6)
  }

  private inside(p: Platform, x: number, z: number, margin = 0) {
    const dx = Math.abs(x - p.x), dz = Math.abs(z - p.z)
    return p.round ? Math.hypot(dx, dz) <= p.r + margin : dx <= p.r + margin && dz <= p.r + margin
  }
  private land() {
    const { x, z } = this.jump.to
    this.me = { x, z, y: 0, spin: 0, squash: 1 }
    if (this.inside(this.next, x, z)) {
      const off = Math.hypot(x - this.next.x, z - this.next.z)
      const perfect = off < PERFECT
      this.combo = perfect ? this.combo + 1 : 0
      const gain = perfect ? this.combo * 2 : 1
      this.score += gain
      this.next.squash = 1
      this.ripple = { x, z, t: 0, gold: perfect }
      if (perfect) { play('combo', this.combo - 1); vibrate([8, 30, 8]); this.burst(x, z, 16 + this.combo * 2, '#f5b82e') } else { play('wood'); this.burst(x, z, 7, this.dark ? '#8b90a0' : '#b8b6ac') }
      const p = this.project(x, 74, z)
      this.popups.push({ ...p, text: perfect ? `Perfect ×${this.combo}  +${gain}` : `+${gain}`, life: 1, gold: perfect })
      this.spawn()
      this.phase = 'idle'
      this.events.score(this.score, this.combo)
    } else if (this.inside(this.current, x, z)) {
      this.phase = 'idle'
      play('step')
    } else {
      this.phase = 'fall'
      this.fallTilt = this.inside(this.next, x, z, 14) || this.inside(this.current, x, z, 14) ? 1 : 0
      play('lose')
      vibrate(60)
    }
  }
  private spawn() {
    const from = this.next
    const level = Math.min(1, this.score / 120)
    const gap = 105 + Math.random() * (110 + level * 60)
    const r = Math.max(24, 60 - level * 26 - Math.random() * 14)
    const left = Math.random() < 0.5
    this.platforms.push(this.make(from.x - (left ? gap : 0), from.z - (left ? 0 : gap), r))
    if (this.platforms.length > 7) this.platforms.shift()
  }
  private burst(x: number, z: number, count: number, color: string) {
    const p = this.project(x, 2, z)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 110
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5 - 60, life: 1, color, size: 1.5 + Math.random() * 2.5 })
    }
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
        this.particles.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.7, vx: -Math.cos(a) * 92, vy: -Math.sin(a) * 64, life: 0.5, color: `hsl(${40 - p * 30} 95% 60%)`, size: 1.6 + p * 1.6 })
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
    this.particles = this.particles.filter((p) => { p.life -= dt * 1.7; p.x += p.vx * dt; p.y += p.vy * dt; return p.life > 0 })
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
      this.drawPlatform(p)
      if (p === this.next || p === this.current) this.drawRipple(p)
    }
    if (!drawn && this.phase !== 'over') this.drawMe()
    for (const p of this.particles) { c.globalAlpha = Math.min(1, p.life * 1.4); c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size, 0, 7); c.fill() }
    c.globalAlpha = 1
    c.textAlign = 'center'
    for (const p of this.popups) {
      c.globalAlpha = Math.min(1, p.life * 2)
      c.font = `${p.gold ? 800 : 700} ${p.gold ? 19 : 17}px -apple-system, "PingFang SC", sans-serif`
      c.lineWidth = 4
      c.strokeStyle = dark ? '#090d16' : '#f8fafc'
      c.strokeText(p.text, p.x, p.y)
      c.fillStyle = p.gold ? '#e09a00' : dark ? '#f8fafc' : '#0f172a'
      c.fillText(p.text, p.x, p.y)
    }
    c.restore()
  }
  private drawPlatform(p: Platform) {
    const c = this.ctx
    const age = Math.min(1, (this.time - p.born) / 0.5)
    // 新平台从高处弹落
    const drop = age < 1 ? (1 - age) ** 2 * 120 * Math.cos(age * 7) : 0
    const height = p.h * (1 - p.squash * 0.28), top = drop - p.h + height
    const light = this.dark ? 54 : 66, sat = this.dark ? 46 : 58
    const face = (l: number) => `hsl(${p.hue} ${sat}% ${l}%)`
    const at = (x: number, y: number, z: number) => this.project(p.x + x, y, p.z + z)
    // 地面投影
    c.fillStyle = this.dark ? '#0006' : '#0000001a'
    const s = this.project(p.x + 14, -p.h, p.z - 4)
    c.beginPath(); c.ellipse(s.x, s.y + 6, p.r * 1.32, p.r * 0.76, 0, 0, 7); c.fill()
    if (p.round) {
      const o = at(0, top, 0), rx = p.r * COS * 1.2247, ry = rx * 0.577
      c.fillStyle = face(light - 22)
      c.beginPath(); c.ellipse(o.x, o.y + height, rx, ry, 0, 0, Math.PI); c.lineTo(o.x - rx, o.y); c.ellipse(o.x, o.y, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill()
      c.fillStyle = face(light - 12)
      c.beginPath(); c.moveTo(o.x, o.y + ry); c.lineTo(o.x, o.y + height + ry); c.ellipse(o.x, o.y + height, rx, ry, 0, Math.PI / 2, 0, true); c.lineTo(o.x + rx, o.y); c.ellipse(o.x, o.y, rx, ry, 0, 0, Math.PI / 2); c.fill()
      c.fillStyle = face(light + 8)
      c.beginPath(); c.ellipse(o.x, o.y, rx, ry, 0, 0, 7); c.fill()
      c.strokeStyle = face(light + 20); c.lineWidth = 1.5
      c.beginPath(); c.ellipse(o.x, o.y, rx * 0.72, ry * 0.72, 0, 0, 7); c.stroke()
    } else {
      const r = p.r
      const quad = (points: Array<{ x: number; y: number }>, color: string) => { c.fillStyle = color; c.beginPath(); points.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); c.fill() }
      const A = at(-r, top, r), B = at(r, top, r), C = at(r, top, -r), D = at(-r, top, -r), down = (q: { x: number; y: number }) => ({ x: q.x, y: q.y + height })
      quad([A, B, down(B), down(A)], face(light - 24))
      quad([B, C, down(C), down(B)], face(light - 12))
      quad([A, B, C, D], face(light + 8))
      const q = r * 0.62
      c.strokeStyle = face(light + 20); c.lineWidth = 1.5
      c.beginPath(); [at(-q, top, q), at(q, top, q), at(q, top, -q), at(-q, top, -q)].forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y))); c.closePath(); c.stroke()
    }
    if (p === this.next) {
      const o = at(0, top, 0)
      c.fillStyle = '#fff'; c.globalAlpha = 0.85
      c.beginPath(); c.ellipse(o.x, o.y, 4.4, 2.5, 0, 0, 7); c.fill(); c.globalAlpha = 1
    }
  }
  private drawRipple(p: Platform) {
    const { t, x, z, gold } = this.ripple
    if (t >= 1 || !this.inside(p, x, z)) return
    const c = this.ctx, o = this.project(x, 0, z)
    c.strokeStyle = gold ? '#f5b82e' : this.dark ? '#ffffff' : '#ffffff'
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
      c.fillStyle = '#0000003a'; c.beginPath(); c.ellipse(g.x + 3, g.y + 1, 13 * k, 7 * k, 0, 0, 7); c.fill()
    }
    const o = this.project(this.me.x, this.me.y + stand, this.me.z)
    const squash = this.me.squash, sy = 1 - squash * 0.62, sx = 1 + squash * 0.42
    c.save()
    c.translate(o.x, o.y)
    c.translate(0, -24); c.rotate(this.me.spin); c.translate(0, 24)
    c.scale(sx, sy)
    const body = c.createLinearGradient(-11, 0, 11, 0)
    body.addColorStop(0, '#818cf8'); body.addColorStop(0.35, '#4f46e5'); body.addColorStop(1, '#312e81')
    c.fillStyle = body
    c.beginPath(); c.moveTo(-11, -3); c.quadraticCurveTo(-8, -26, -5, -32); c.lineTo(5, -32); c.quadraticCurveTo(8, -26, 11, -3); c.ellipse(0, -3, 11, 5.5, 0, 0, Math.PI); c.fill()
    const head = c.createRadialGradient(-3, -45, 1, 0, -41, 10)
    head.addColorStop(0, '#a5b4fc'); head.addColorStop(0.5, '#6366f1'); head.addColorStop(1, '#3730a3')
    c.fillStyle = head
    c.beginPath(); c.arc(0, -41, 9.5, 0, 7); c.fill()
    c.restore()
  }
  get state() { return this.phase }
  destroy() { cancelAnimationFrame(this.raf); this.tone?.stop() }
}
