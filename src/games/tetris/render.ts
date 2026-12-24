/** 场地画布：方块贴图、幽灵落点、垃圾预警条，以及消行、硬降、顶行、结束的动效。只读局面，不改局面。 */
import { cellsOf, VISIBLE, WIDTH, type Active, type Board } from './board'
import { JUNK, type Cell } from './pieces'

/** 固定配色，明暗主题共用：七种水彩色的木块，明度和色相都拉开。场地始终是深胡桃木底，浅色主题下也看得清淡黄和水青 */
export const COLORS = ['', '#83cdc9', '#f6d365', '#c97fae', '#5a9655', '#cf3d22', '#3f78b3', '#e39a48', '#857a6b']
/** 墨线，和全站插画同色；画布里取不到 CSS 变量 */
export const INK = '#211b16'
const FLASH = 150, FALL = 100, TRAIL = 170, SHAKE = 150, RISE = 130, GLOW = 130, GREY_ROW = 26

export interface Scene {
  board: Board
  piece: Active | null
  ghost: number
  /** 锁定倒计时走了多少，0 到 1，方块随之变亮 */
  lock: number
  /** 待接收的垃圾行：总数，以及其中马上会顶上来的 */
  incoming: number; ripe: number
  /** 暂停时把方块盖住，不能停下来慢慢想 */
  hidden?: boolean
}
interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string }

export class Stage {
  /** 关掉震动、残影和粒子（系统设置了减少动态效果） */
  calm = false
  cell = 0
  private dpr = 1
  private readonly ctx: CanvasRenderingContext2D
  private readonly bar: boolean
  private sprites: HTMLCanvasElement[] = []
  private ground: HTMLCanvasElement | null = null
  private sparks: Spark[] = []
  private last = 0
  private cleared: { at: number; rows: number[]; before: Board; origin: number[] } | null = null
  private trail: { at: number; rows: number; cells: Cell[]; color: string } | null = null
  private glow: { at: number; cells: Cell[] } | null = null
  private shake = { at: -1e9, power: 0 }
  private risen = { at: -1e9, lines: 0 }
  private deadAt: number | null = null

  constructor(canvas: HTMLCanvasElement, bar: boolean) {
    this.ctx = canvas.getContext('2d')!
    this.bar = bar
  }
  /** 预警条占的宽度，按格子算 */
  static readonly BAR = 0.55
  private get left() { return this.bar ? Math.round(this.cell * Stage.BAR * this.dpr) / this.dpr : 0 }

  /** 能放下整个场地的最大格子；对齐到物理像素，边缘不发虚 */
  static fit(width: number, height: number, bar: boolean, max = 38): number {
    const dpr = Math.min(3, devicePixelRatio || 1)
    return Math.max(3, Math.min(max, Math.floor(Math.min(height / VISIBLE, width / (WIDTH + (bar ? Stage.BAR : 0))) * dpr) / dpr))
  }
  resize(cell: number) {
    const dpr = Math.min(3, devicePixelRatio || 1)
    if (cell === this.cell && dpr === this.dpr) return
    this.cell = cell
    this.dpr = dpr
    const { canvas } = this.ctx, w = this.left + cell * WIDTH, h = cell * VISIBLE
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`
    this.sprites = COLORS.map((color) => tile(Math.round(cell * dpr), color))
    this.ground = well(Math.round(cell * dpr))
  }
  reset() { this.sparks = []; this.cleared = this.trail = this.glow = this.deadAt = null; this.shake.at = this.risen.at = -1e9 }
  /** 还有动画没放完，需要继续逐帧画 */
  busy(now: number) {
    return this.sparks.length > 0 || !!this.cleared || !!this.trail || !!this.glow || now - this.shake.at < SHAKE || now - this.risen.at < RISE || (this.deadAt !== null && now - this.deadAt < GREY_ROW * (VISIBLE + 2))
  }

  // ---------------- 动效触发 ----------------
  /** 又落下一块：上一次消行的动画没放完就直接收掉，否则新方块会被旧画面盖住 */
  lock(cells: Cell[], now: number) { this.glow = { at: now, cells }; this.cleared = null }
  drop(cells: Cell[], rows: number, color: number, now: number) {
    if (this.calm || !rows) return
    this.trail = { at: now, rows, cells, color: COLORS[color]! }
    this.shake = { at: now, power: Math.min(0.16, 0.05 + rows * 0.008) }
  }
  clear(rows: number[], before: Board, now: number) {
    if (!rows.length) return
    const origin = before.map((_, y) => y).filter((y) => !rows.includes(y))
    this.cleared = { at: now, rows, before, origin }
    this.glow = null
    if (this.calm) return
    if (rows.length === 4) this.shake = { at: now, power: 0.26 }
    for (const y of rows) for (let x = 0; x < WIDTH; x++) for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2, speed = 3 + Math.random() * 9
      this.sparks.push({ x: x + 0.5, y: VISIBLE - y - 0.5, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 4, born: now + Math.abs(x - 4.5) * 9, life: 320 + Math.random() * 320, size: 0.1 + Math.random() * 0.16, color: COLORS[before[y]![x]!]! })
    }
  }
  rise(lines: number, now: number) { this.risen = { at: now, lines }; this.cleared = null; if (!this.calm) this.shake = { at: now, power: 0.14 } }
  die(now: number) { this.deadAt = this.calm ? now - 1e4 : now; this.cleared = null }

  // ---------------- 绘制 ----------------
  paint(now: number, scene: Scene) {
    const { ctx, cell, dpr } = this
    if (!cell) return
    const w = cell * WIDTH, h = cell * VISIBLE
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w + this.left, h)
    if (this.bar) this.warn(scene)
    ctx.save()
    ctx.beginPath(); ctx.rect(this.left, 0, w, h); ctx.clip()
    ctx.translate(this.left, 0)
    ctx.drawImage(this.ground!, 0, 0, w, h)
    if (!scene.hidden) {
      const s = (now - this.shake.at) / SHAKE
      if (s >= 0 && s < 1) ctx.translate(0, Math.sin(s * Math.PI * 2.5) * (1 - s) * this.shake.power * cell)
      this.stack(now, scene)
      if (this.deadAt === null) this.active(scene)
      this.effects(now)
    }
    ctx.restore()
    this.last = now
  }
  private put(x: number, y: number, color: number, alpha = 1) {
    if (y >= VISIBLE + 1) return
    const { ctx, cell } = this
    ctx.globalAlpha = alpha
    ctx.drawImage(this.sprites[color]!, x * cell, (VISIBLE - 1 - y) * cell, cell, cell)
    ctx.globalAlpha = 1
  }
  private stack(now: number, scene: Scene) {
    const { ctx, cell } = this, fx = this.cleared
    if (fx) {
      const t = now - fx.at
      if (t >= FLASH + FALL || t < 0) this.cleared = null
      else if (t < FLASH) return this.flash(t / FLASH, fx.before, fx.rows)
    }
    const drop = this.cleared ? 1 - ease((now - this.cleared.at - FLASH) / FALL) : 0
    const up = now - this.risen.at < RISE ? this.risen.lines * (1 - ease((now - this.risen.at) / RISE)) : 0
    const grey = this.deadAt === null ? -1 : (now - this.deadAt) / GREY_ROW
    for (let y = 0; y <= VISIBLE; y++) {
      const from = this.cleared ? (this.cleared.origin[y] ?? y) - y : 0
      const row = scene.board[y]!
      for (let x = 0; x < WIDTH; x++) if (row[x]) this.put(x, y + from * drop - up, y < grey ? JUNK : row[x]!)
    }
    if (this.glow) {
      const t = (now - this.glow.at) / GLOW
      if (t >= 1 || t < 0) this.glow = null
      else { ctx.fillStyle = `rgba(255,250,235,${0.5 * (1 - t)})`; for (const [x, y] of this.glow.cells) ctx.fillRect(x * cell, (VISIBLE - 1 - y) * cell, cell, cell) }
    }
  }
  /** 满行像关抽屉：先亮一下，再整行推进右边的柜子里，后面跟着一块带铜钮的面板。减少动态效果时只亮不推 */
  private flash(t: number, before: Board, rows: number[]) {
    const { ctx, cell } = this, push = this.calm ? 0 : Math.max(0, (t - 0.22) / 0.78) ** 1.7 * (WIDTH + 1), light = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.8
    for (let y = 0; y <= VISIBLE; y++) {
      const full = rows.includes(y)
      for (let x = 0; x < WIDTH; x++) if (before[y]![x] && !(full && x + push >= WIDTH)) this.put(full ? x + push : x, y, before[y]![x]!)
      if (!full) continue
      const top = (VISIBLE - 1 - y) * cell, left = push * cell
      if (light > 0) { ctx.fillStyle = `rgba(255,250,235,${light})`; ctx.fillRect(left, top, WIDTH * cell - left, cell) }
      if (!push) continue
      ctx.fillStyle = INK; ctx.fillRect(left - cell * 0.62, top, cell * 0.62, cell)
      ctx.fillStyle = '#c98f4c'; ctx.fillRect(left - cell * 0.55, top + cell * 0.07, cell * 0.48, cell * 0.86)
      ctx.fillStyle = '#f6d365'; ctx.fillRect(left - cell * 0.39, top + cell * 0.36, cell * 0.17, cell * 0.28)
    }
  }
  private active(scene: Scene) {
    const { ctx, cell } = this, p = scene.piece
    if (!p) return
    // 消行动画期间堆叠还没落下来，这时画落点会和旧画面对不上
    if (!this.cleared && scene.ghost < p.y) {
      const color = COLORS[p.type]!, line = Math.max(1, cell * 0.07)
      ctx.strokeStyle = color; ctx.lineWidth = line
      for (const [x, y] of cellsOf({ ...p, y: scene.ghost })) {
        const px = x * cell, py = (VISIBLE - 1 - y) * cell
        ctx.globalAlpha = 0.16; ctx.fillStyle = color; ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2)
        ctx.globalAlpha = 0.75; ctx.strokeRect(px + line, py + line, cell - line * 2, cell - line * 2)
      }
      ctx.globalAlpha = 1
    }
    for (const [x, y] of cellsOf(p)) {
      this.put(x, y, p.type)
      if (scene.lock > 0) { ctx.fillStyle = `rgba(255,250,235,${scene.lock * 0.32})`; ctx.fillRect(x * cell, (VISIBLE - 1 - y) * cell, cell, cell) }
    }
  }
  private effects(now: number) {
    const { ctx, cell, trail } = this
    if (trail) {
      const t = (now - trail.at) / TRAIL
      if (t >= 1 || t < 0) this.trail = null
      else {
        const tops = new Map<number, number>()
        for (const [x, y] of trail.cells) tops.set(x, Math.max(tops.get(x) ?? -1, y))
        for (const [x, y] of tops) {
          const bottom = (VISIBLE - 1 - y) * cell, top = Math.max(0, bottom - trail.rows * cell)
          const shade = ctx.createLinearGradient(0, top, 0, bottom)
          shade.addColorStop(0, `${trail.color}00`); shade.addColorStop(1, trail.color)
          ctx.globalAlpha = 0.42 * (1 - t); ctx.fillStyle = shade
          ctx.fillRect((x + 0.08 + t * 0.2) * cell, top, cell * (0.84 - t * 0.4), bottom - top)
        }
        ctx.globalAlpha = 1
      }
    }
    if (!this.sparks.length) return
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.sparks = this.sparks.filter((s) => now - s.born < s.life)
    for (const s of this.sparks) {
      if (now < s.born) continue
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 26 * dt
      const left = 1 - (now - s.born) / s.life, size = s.size * cell * (0.5 + left)
      ctx.globalAlpha = Math.min(1, left * 1.6)
      ctx.fillStyle = s.color
      ctx.fillRect(s.x * cell - size / 2, s.y * cell - size / 2, size, size)
    }
    ctx.globalAlpha = 1
  }
  /** 左侧预警条，和场地连成一体：一格代表一行，亮朱砂的下次锁定就会顶上来 */
  private warn(scene: Scene) {
    const { ctx, cell } = this, w = this.left - Math.max(2, cell * 0.16), h = VISIBLE * cell
    ctx.fillStyle = '#1c1611'
    ctx.fillRect(0, 0, this.left, h)
    ctx.fillStyle = 'rgba(255,242,222,.24)'
    ctx.fillRect(this.left - 1, 0, 1, h)
    for (let i = 0; i < Math.min(VISIBLE, scene.incoming); i++) {
      ctx.fillStyle = i < scene.ripe ? '#ef6a46' : '#9c3f28'
      ctx.fillRect(0, h - (i + 1) * cell + 1, w, cell - 1.5)
    }
  }
}
const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3

function sheet(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
/** 一格方块：上了水彩的小木块，一圈墨线、下沿压暗当厚度、左上角一笔暖白。格子太小时只留色块和细线，免得糊成一团 */
function tile(s: number, color: string): HTMLCanvasElement {
  const canvas = sheet(s, s), ctx = canvas.getContext('2d')!
  if (!color) return canvas
  const line = s < 8 ? 0 : Math.max(1, s * 0.075), half = line / 2, r = s * 0.18
  const body = () => { ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(half, half, s - line, s - line, r); else ctx.rect(half, half, s - line, s - line) }
  ctx.save()
  body(); ctx.clip()
  ctx.fillStyle = color
  ctx.fillRect(0, 0, s, s)
  ctx.fillStyle = 'rgba(33,27,22,.24)'
  ctx.fillRect(0, s * 0.8, s, s * 0.2)
  ctx.restore()
  if (!line) return canvas
  ctx.strokeStyle = INK; ctx.lineWidth = line
  body(); ctx.stroke()
  if (s < 14) return canvas
  ctx.strokeStyle = 'rgba(255,253,247,.68)'; ctx.lineWidth = s * 0.09; ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath(); ctx.moveTo(s * 0.25, s * 0.56); ctx.lineTo(s * 0.25, s * 0.25); ctx.lineTo(s * 0.56, s * 0.25); ctx.stroke()
  return canvas
}
/** 空场地：深胡桃木底，几道竖木纹，加细网格 */
function well(s: number): HTMLCanvasElement {
  const canvas = sheet(s * WIDTH, s * VISIBLE), ctx = canvas.getContext('2d')!
  const fill = ctx.createLinearGradient(0, 0, 0, canvas.height)
  fill.addColorStop(0, '#372b21'); fill.addColorStop(1, '#271e17')
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(20,14,9,.16)'
  for (const [x, w] of [[0.9, 0.5], [2.7, 0.25], [4.2, 0.7], [6.35, 0.3], [7.6, 0.55], [9.2, 0.3]] as const) ctx.fillRect(x * s, 0, w * s, canvas.height)
  ctx.fillStyle = 'rgba(255,242,222,.085)'
  const line = Math.max(1, Math.round(s / 28))
  for (let x = 1; x < WIDTH; x++) ctx.fillRect(x * s, 0, line, canvas.height)
  for (let y = 1; y < VISIBLE; y++) ctx.fillRect(0, y * s, canvas.width, line)
  return canvas
}
