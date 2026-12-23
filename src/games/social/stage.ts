/** 互动动效画布：抛物线飞行、拖尾、汁液与粒子。没有东西在演时完全不占帧；数量有上限，低端机也不会越积越多。 */
import type { HitKind, PropDef } from './props'

export interface Point { x: number; y: number }
/** 每一帧画自己；返回 false 表示演完了 */
type Actor = (c: CanvasRenderingContext2D, now: number, dt: number) => boolean
const MAX_ACTORS = 420, WINDUP = 100
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const pickOf = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!

/** 飞行时间随距离变化，近的不拖沓、远的不突兀 */
export const flightTime = (a: Point, b: Point) => Math.round(Math.min(620, Math.max(380, 300 + Math.hypot(b.x - a.x, b.y - a.y) * 0.42)))
/** 二阶贝塞尔抛物线：越远抛得越高 */
export function arcPoint(a: Point, b: Point, t: number): Point {
  const lift = Math.min(260, 60 + Math.hypot(b.x - a.x, b.y - a.y) * 0.35), c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - lift }
  const u = 1 - t
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}

export class Stage {
  private readonly canvas: HTMLCanvasElement
  private readonly c: CanvasRenderingContext2D | null
  private actors: Actor[] = []
  private frame = 0
  private last = 0
  private width = 0
  private height = 0
  /** 窗口变过，或有动效中途出错：下一帧重设画布 */
  private stale = true
  /** 滚动或窗口变化的次数：飞行中的道具据此重新量落点，不用每帧都量 */
  private moves = 0
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.c = canvas.getContext('2d')
    window.addEventListener('resize', this.onResize)
    // 滚动事件不冒泡，用捕获才收得到内部滚动容器的
    window.addEventListener('scroll', this.onScroll, { capture: true, passive: true })
  }
  private readonly onResize = () => { this.stale = true; this.moves++ }
  private readonly onScroll = () => { this.moves++ }

  private resize() {
    if (!this.stale) return
    this.stale = false
    this.width = innerWidth; this.height = innerHeight
    const k = Math.min(2, devicePixelRatio || 1)
    // 尺寸没变也重新赋值：画布会恢复初始状态，出错的动效漏还的 save 一并清掉
    this.canvas.width = Math.round(this.width * k); this.canvas.height = Math.round(this.height * k)
    this.c!.setTransform(k, 0, 0, k, 0, 0)
  }
  private add(...actors: Actor[]) {
    if (!this.c) return
    this.actors.push(...actors.slice(0, Math.max(0, MAX_ACTORS - this.actors.length)))
    if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(this.tick) }
  }
  private readonly tick = (now: number) => {
    const c = this.c!, dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.resize()
    c.clearRect(0, 0, this.width, this.height)
    // 道具落地会当场加入汁液、粒子：先腾空再合并，免得新加的被这一帧的结果覆盖
    const acting = this.actors
    this.actors = []
    const alive = acting.filter((actor) => {
      c.save()
      // 一个画坏了只丢掉它自己，不能连累整块画布停住
      try { return actor(c, now, dt) } catch (error) {
        console.warn('[stage] 有一个动效画不出来，已跳过', error)
        this.stale = true
        return false
      } finally { c.restore() }
    })
    this.actors = [...alive, ...this.actors]
    if (this.actors.length) this.frame = requestAnimationFrame(this.tick)
    else { this.frame = 0; c.clearRect(0, 0, this.width, this.height) }
  }

  /** 蓄力 → 抛物线飞行；落点在起飞、滚动、窗口变化和落地时各量一次，头像挪了位置也追得上。落地时调用 onHit */
  fly(def: PropDef, image: HTMLImageElement, from: Point, to: () => Point, size: number, onHit: (at: Point) => void) {
    let target = to(), seen = this.moves
    const born = performance.now(), span = flightTime(from, target), turn = def.spin * Math.PI * 2 * (target.x < from.x ? -1 : 1)
    this.add((c, now) => {
      const age = now - born
      if (age < WINDUP) {
        const t = Math.max(0, age / WINDUP)
        c.translate(from.x, from.y); c.scale(0.4 + t * 0.8, 0.4 + t * 0.8); c.globalAlpha = t
        c.drawImage(image, -size / 2, -size / 2, size, size)
        return true
      }
      const t = (age - WINDUP) / span
      if (t >= 1) { onHit(to()); return false }
      if (seen !== this.moves) { seen = this.moves; target = to() }
      const draw = (k: number, alpha: number) => {
        const p = arcPoint(from, target, k), next = arcPoint(from, target, Math.min(1, k + 0.02))
        c.save(); c.globalAlpha = alpha; c.translate(p.x, p.y)
        // 火箭这类不转圈的，让头朝着飞行方向（图里朝右上）
        c.rotate(def.spin ? turn * k : def.hit === 'blast' ? Math.atan2(next.y - p.y, next.x - p.x) + Math.PI / 4 : 0)
        const s = size * (1.15 - 0.2 * k)
        c.drawImage(image, -s / 2, -s / 2, s, s); c.restore()
      }
      for (let i = 4; i > 0; i--) if (t - i * 0.035 > 0) draw(t - i * 0.035, 0.05 + (4 - i) * 0.05)
      draw(t, 1)
      return true
    })
  }

  hit(kind: HitKind, at: Point, colors: readonly string[], size: number, power = 1) {
    const n = (count: number) => Math.round(count * power)
    if (kind === 'splat') { this.splat(at, colors, size); this.drops(at, colors, n(16), size) }
    if (kind === 'petals') { this.petals(at, colors, n(20), size); this.sparks(at, ['#ffd84a', '#fff3c4'], n(10), size, 'star') }
    if (kind === 'bonk') this.sparks(at, colors, n(9), size, 'star')
    if (kind === 'fizz') this.bubbles(at, colors, n(24), size)
    if (kind === 'blast') { this.ring(at, colors[0]!, size); this.sparks(at, colors, n(34), size * 1.5, 'dot') }
    if (kind === 'zap') { this.bolts(at, colors, size); this.sparks(at, colors, n(14), size, 'dot') }
    if (kind === 'frost') { this.ring(at, colors[1]!, size * 0.7); this.sparks(at, colors, n(22), size, 'dot'); this.petals(at, colors, n(8), size) }
  }
  /** 弹飞的拖鞋：撞上后翻滚着掉下去 */
  bounce(image: HTMLImageElement, at: Point, size: number) {
    const born = performance.now(), vx = rand(-1, 1) < 0 ? -150 : 150
    this.add((c, now) => {
      const t = (now - born) / 1000
      if (t > 0.9) return false
      c.globalAlpha = Math.min(1, (0.9 - t) * 3); c.translate(at.x + vx * t, at.y - 260 * t + 900 * t * t); c.rotate(t * 11)
      c.drawImage(image, -size * 0.4, -size * 0.4, size * 0.8, size * 0.8)
      return true
    })
  }

  /** 糊在脸上的汁液：不规则一摊，往下淌几道，再慢慢淡掉 */
  private splat(at: Point, colors: readonly string[], size: number) {
    const born = performance.now(), R = size * 0.62, count = 13
    const edge = Array.from({ length: count }, (_, i) => ({ a: (i / count) * Math.PI * 2, r: R * (i % 2 ? rand(0.95, 1.35) : rand(0.55, 0.75)) }))
    const drips = Array.from({ length: 4 }, () => ({ x: rand(-0.6, 0.6) * R, w: rand(0.07, 0.14) * size, len: rand(0.5, 1.1) * size, late: rand(0, 0.35) }))
    /** 汁液和淌下来的几道画成一条路径，半透明时不会叠出暗块；都按顺时针画，重叠处才不会镂空 */
    const trace = (c: CanvasRenderingContext2D, t: number, dy: number) => {
      c.beginPath()
      for (let i = 0; i <= count; i++) {
        const p = edge[i % count]!, q = edge[(i + 1) % count]!, x = Math.cos(p.a) * p.r, y = Math.sin(p.a) * p.r + dy, x2 = Math.cos(q.a) * q.r, y2 = Math.sin(q.a) * q.r + dy
        if (!i) c.moveTo((x + x2) / 2, (y + y2) / 2); else c.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2)
      }
      for (const d of drips) {
        // 两头都是圆的；不用 roundRect，旧版 iPhone 没有
        const r = d.w / 2, end = R * 0.6 + d.len * Math.min(1, Math.max(0, (t - 0.2 - d.late) / 1.1)) - r + dy
        c.moveTo(d.x - r, dy + r); c.arc(d.x, dy + r, r, Math.PI, 0); c.lineTo(d.x + r, end); c.arc(d.x, end, r, 0, Math.PI); c.closePath()
      }
    }
    let shade: CanvasGradient | null = null
    this.add((c, now) => {
      const t = (now - born) / 1000
      if (t > 1.9) return false
      const grow = 1 - (1 - Math.min(1, t / 0.13)) ** 3
      c.globalAlpha = 0.9 * Math.min(1, (1.9 - t) / 0.7); c.translate(at.x, at.y + Math.max(0, t - 0.5) * size * 0.16); c.scale(grow, grow)
      if (!shade) {
        shade = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.5)
        shade.addColorStop(0, colors[2]!); shade.addColorStop(0.45, colors[0]!); shade.addColorStop(1, colors[0]!)
      }
      // 厚度用往下错开的一层深色表现：模糊阴影每帧都要重算，手机上连击时会掉帧
      c.fillStyle = '#3a120626'; trace(c, t, 2); c.fill()
      c.fillStyle = shade; trace(c, t, 0); c.fill()
      c.fillStyle = colors[1]!; c.beginPath(); c.ellipse(-R * 0.08, R * 0.05, R * 0.4, R * 0.34, 0.3, 0, 7); c.fill()
      c.globalAlpha *= 0.55; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-R * 0.3, -R * 0.3, R * 0.16, R * 0.09, -0.6, 0, 7); c.fill()
      return true
    })
  }
  private drops(at: Point, colors: readonly string[], count: number, size: number) {
    for (let i = 0; i < count; i++) this.spark(at, pickOf(colors), rand(0.05, 0.13) * size, rand(0, Math.PI * 2), rand(1.6, 5) * size, rand(0.5, 0.95), 1500, 'dot')
  }
  private sparks(at: Point, colors: readonly string[], count: number, size: number, shape: 'dot' | 'star') {
    for (let i = 0; i < count; i++) this.spark(at, pickOf(colors), rand(shape === 'star' ? 0.1 : 0.04, shape === 'star' ? 0.2 : 0.1) * size, (i / count) * Math.PI * 2 + rand(-0.3, 0.3), rand(2.4, 5.5) * size, rand(0.5, 1), 520, shape)
  }
  private spark(at: Point, color: string, r: number, angle: number, speed: number, life: number, gravity: number, shape: 'dot' | 'star') {
    const p = { x: at.x, y: at.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - speed * 0.25 }, born = performance.now(), turn = rand(-6, 6)
    this.add((c, now, dt) => {
      const t = (now - born) / 1000 / life
      if (t >= 1) return false
      p.vx *= 1 - 2.2 * dt; p.vy = p.vy * (1 - 1.6 * dt) + gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt
      c.globalAlpha = Math.min(1, (1 - t) * 2); c.fillStyle = color; c.translate(p.x, p.y); c.rotate(turn * t)
      c.beginPath()
      if (shape === 'dot') c.arc(0, 0, r * (1 - t * 0.5), 0, 7)
      else for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d) }
      c.fill()
      return true
    })
  }
  private petals(at: Point, colors: readonly string[], count: number, size: number) {
    for (let i = 0; i < count; i++) {
      const born = performance.now(), color = pickOf(colors), r = rand(0.09, 0.17) * size, vx = rand(-1.7, 1.7) * size, up = rand(1.2, 3.2) * size, sway = rand(0, 6), life = rand(1.1, 1.9)
      this.add((c, now) => {
        const s = (now - born) / 1000
        if (s >= life) return false
        c.globalAlpha = Math.min(1, (life - s) * 2.2); c.translate(at.x + vx * (1 - Math.exp(-2.2 * s)) + Math.sin(s * 4 + sway) * size * 0.12, at.y - up * s * Math.exp(-1.5 * s) + 0.9 * size * s * s); c.rotate(s * 3 + sway)
        c.fillStyle = color; c.beginPath(); c.ellipse(0, 0, r, r * 0.55 * Math.abs(Math.cos(s * 3 + sway)) + r * 0.12, 0, 0, 7); c.fill()
        return true
      })
    }
  }
  private bubbles(at: Point, colors: readonly string[], count: number, size: number) {
    for (let i = 0; i < count; i++) {
      const born = performance.now() + rand(0, 160), color = pickOf(colors), r = rand(0.04, 0.12) * size, a = rand(-Math.PI, 0), v = rand(1.2, 3) * size, life = rand(0.7, 1.3)
      this.add((c, now) => {
        const s = (now - born) / 1000
        if (s < 0) return true
        if (s >= life) return false
        c.globalAlpha = Math.min(0.95, (life - s) * 2); c.fillStyle = color; c.beginPath(); c.arc(at.x + Math.cos(a) * v * s, at.y + Math.sin(a) * v * s + 1.5 * size * s * s, r, 0, 7); c.fill()
        return true
      })
    }
  }
  private ring(at: Point, color: string, size: number) {
    const born = performance.now()
    this.add((c, now) => {
      const t = (now - born) / 420
      if (t >= 1) return false
      c.globalAlpha = 1 - t; c.strokeStyle = color; c.lineWidth = 8 * (1 - t) + 1; c.beginPath(); c.arc(at.x, at.y, size * (0.3 + 1.3 * (1 - (1 - t) ** 3)), 0, 7); c.stroke()
      return true
    })
  }
  private bolts(at: Point, colors: readonly string[], size: number) {
    const born = performance.now()
    let path: Point[] = [], drawn = -1
    this.add((c, now) => {
      const t = now - born
      if (t > 380) return false
      // 每 60 毫秒换一道，看起来在噼啪作响
      const step = Math.floor(t / 60)
      if (step !== drawn) { drawn = step; path = Array.from({ length: 9 }, (_, i) => ({ x: at.x + (i === 8 ? 0 : rand(-0.45, 0.45) * size), y: at.y - size * 3.2 * (1 - i / 8) })) }
      c.globalAlpha = step % 2 ? 0.55 : 1; c.lineJoin = 'round'
      for (const [color, width] of [[colors[2] ?? '#8ab4ff', 9], [colors[0]!, 5], ['#fff', 2]] as const) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke() }
      return true
    })
  }
  clear() { this.actors = []; cancelAnimationFrame(this.frame); this.frame = 0; this.c?.clearRect(0, 0, this.canvas.width, this.canvas.height) }
  /** 不再使用：清空并取消监听 */
  dispose() { this.clear(); window.removeEventListener('resize', this.onResize); window.removeEventListener('scroll', this.onScroll, { capture: true }) }
}
