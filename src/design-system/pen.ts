/**
 * 手绘的边：每种笔只画一小张九宫格（四个角加四条边），由 border-image 沿边铺开，组件多大都不用重画，也没有运行开销。
 * 和对局桌布的花边（seasonCloth.ts）是同一个办法。哪一季用哪支笔在 skins.ts 里定。
 */
export type Nib = 'wash' | 'glass' | 'crayon' | 'stitch' | 'gold' | 'ink'

/** 按 3 倍画，手机上才不发虚。样式里 border-image 的切片数就是圆角乘它 */
export const DPR = 3
/** 竖边只画这么高：控件本来就矮 */
const SHORT = 16
/** 横边画多长、怎么铺：线条类拉伸，抖动不会一段段重复；有颗粒和针脚的按整数块重复，不会被拉花 */
const EDGE: Record<Nib, { long: number; repeat: 'stretch' | 'round' }> = {
  wash: { long: 48, repeat: 'stretch' }, glass: { long: 48, repeat: 'stretch' }, ink: { long: 48, repeat: 'stretch' },
  crayon: { long: 96, repeat: 'round' }, gold: { long: 96, repeat: 'round' }, stitch: { long: SHORT, repeat: 'round' },
}
export const repeatOf = (nib: Nib) => EDGE[nib].repeat

/** 边上的一点：位置、朝外的方向，seg 是第几段（四边四角，顺时针），t / len 是走到这一段的哪里 */
interface Dot { x: number; y: number; nx: number; ny: number; seg: number; t: number; len: number }
const TAU = Math.PI * 2

/**
 * 沿圆角矩形走一圈，每步半个像素。抖动在每一段的两头都是 0，九宫格接起来才没有缝。
 * plain：竖边不抖。按块重复的笔，16px 高的一块重复起来，抖动会变成锯齿。
 */
export function walk(radius: number, long: number, inset: number, wobble: number, plain = false): Dot[] {
  const w = radius * 2 + long, h = radius * 2 + SHORT, r = radius - inset, dots: Dot[] = []
  const side = (x: number, y: number, dx: number, dy: number, nx: number, ny: number, len: number, seg: number, turn: number) => {
    const amp = plain && len === SHORT ? 0 : wobble
    for (let t = 0; t < len; t += 0.5) {
      const d = amp * (Math.sin((TAU * t) / len + turn) * 0.7 + Math.sin((TAU * 2 * t) / len) * 0.4)
      dots.push({ x: x + dx * t + nx * d, y: y + dy * t + ny * d, nx, ny, seg, t, len })
    }
  }
  const bend = (cx: number, cy: number, from: number, seg: number, lean: number) => {
    const len = (r * Math.PI) / 2
    for (let t = 0; t < len; t += 0.5) {
      const a = from + t / r, nx = Math.cos(a), ny = Math.sin(a), d = r + wobble * lean * Math.sin((Math.PI * t) / len)
      dots.push({ x: cx + nx * d, y: cy + ny * d, nx, ny, seg, t, len })
    }
  }
  side(radius, inset, 1, 0, 0, -1, long, 0, 0); bend(w - radius, radius, -Math.PI / 2, 1, -0.9)
  side(w - inset, radius, 0, 1, 1, 0, SHORT, 2, Math.PI); bend(w - radius, h - radius, 0, 3, 0.7)
  side(w - radius, h - inset, -1, 0, 0, 1, long, 4, Math.PI); bend(radius, h - radius, Math.PI / 2, 5, -0.8)
  side(inset, h - radius, 0, -1, -1, 0, SHORT, 6, 0); bend(radius, radius, Math.PI, 7, 0.8)
  return dots
}

/** 固定种子：每次画出来的颗粒都在同一个位置 */
function seeded(seed: number) {
  let x = seed >>> 0
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296 }
}
type Pen = CanvasRenderingContext2D
function trace(g: Pen, dots: Dot[]) { g.beginPath(); for (const p of dots) g.lineTo(p.x, p.y); g.closePath() }
/** 一小段一小段地描，粗细由 width 定 */
function vary(g: Pen, dots: Dot[], width: (p: Dot) => number, each?: (p: Dot) => void) {
  dots.forEach((p, i) => {
    const q = dots[(i + 1) % dots.length]!
    g.lineWidth = width(p)
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke()
    each?.(p)
  })
}

const NIBS: Record<Nib, (g: Pen, radius: number, long: number) => void> = {
  /** 墨线：粗细不匀 */
  ink(g, radius, long) { vary(g, walk(radius, long, 2, 0.55), (p) => 1.45 + 0.4 * Math.sin((TAU * p.t) / p.len + p.seg)) },
  /** 水彩：外沿一道深的水痕，颜色往里化开 */
  wash(g, radius, long) {
    const dots = walk(radius, long, 1.6, 0.6)
    g.save(); trace(g, dots); g.clip()
    for (const [w, a] of [[15, 0.06], [10, 0.08], [5.5, 0.13]] as const) { g.globalAlpha = a; g.lineWidth = w; trace(g, dots); g.stroke() }
    g.restore()
    g.globalAlpha = 0.82; g.lineWidth = 1.35; trace(g, dots); g.stroke()
  },
  /** 玻璃笔：细线，两个拐角积一点墨，里面还有一道淡淡的反光 */
  glass(g, radius, long) {
    vary(g, walk(radius, long, 1.8, 0.35), (p) => 1.15 + (p.seg === 1 || p.seg === 5 ? Math.sin((Math.PI * p.t) / p.len) * 1.5 : 0))
    g.globalAlpha = 0.34; g.lineWidth = 0.8; trace(g, walk(radius, long, 4.6, 0.3)); g.stroke()
  },
  /** 蜡笔：一道粗线，纸面的颗粒露出来 */
  crayon(g, radius, long) {
    const rand = seeded(20261001 + radius)
    for (const p of walk(radius, long, 2.5, 0.3, true)) for (let k = 0; k < 5; k++) {
      const off = (rand() + rand() - 1) * 1.75
      g.globalAlpha = 0.3 + rand() * 0.6
      g.beginPath(); g.arc(p.x + p.nx * off + rand() * 0.5, p.y + p.ny * off + rand() * 0.5, 0.22 + rand() * 0.42, 0, TAU); g.fill()
    }
  },
  /** 平针：一针一针缝过去，底下有一道浅浅的线沟 */
  stitch(g, radius, long) {
    const dots = walk(radius, long, 3, 0)
    g.globalAlpha = 0.17; g.lineWidth = 3.2; trace(g, dots); g.stroke()
    g.globalAlpha = 1; g.lineWidth = 1.75
    for (let seg = 0; seg < 8; seg++) {
      const own = dots.filter((p) => p.seg === seg), len = own[0]!.len, count = Math.max(1, Math.round(len / 8)), each = len / count
      for (let i = 0; i < count; i++) {
        const thread = own.filter((p) => p.t >= (i + 0.2) * each && p.t <= (i + 0.8) * each)
        g.beginPath()
        thread.forEach((p, j) => { const tilt = (j / Math.max(1, thread.length - 1) - 0.5) * 0.9; g.lineTo(p.x + p.nx * tilt, p.y + p.ny * tilt) })
        g.stroke()
      }
    }
  },
  /** 洒金：一道金线，边上落着金屑 */
  gold(g, radius, long) {
    const rand = seeded(20270205 + radius)
    vary(g, walk(radius, long, 2.2, 0.3, true), (p) => 1.6 + (p.len === SHORT ? 0 : 0.45 * Math.sin((TAU * p.t) / p.len)), (p) => {
      if (rand() < 0.92) return
      const d = 2 + rand() * 4.5, size = 0.4 + rand() * 0.75
      g.globalAlpha = 0.55 + rand() * 0.4; g.fillRect(p.x - p.nx * d, p.y - p.ny * d, size * 1.5, size); g.globalAlpha = 1
    })
  },
}

/** 画一张，返回能写进 CSS 变量的图；浏览器给不出画布时返回 none，组件就用自己原来的描边 */
export function tile(nib: Nib, radius: number, color: string): string {
  const { long } = EDGE[nib], canvas = document.createElement('canvas'), g = canvas.getContext('2d')
  if (!g) return 'none'
  canvas.width = (radius * 2 + long) * DPR
  canvas.height = (radius * 2 + SHORT) * DPR
  g.scale(DPR, DPR)
  g.strokeStyle = g.fillStyle = color
  g.lineCap = g.lineJoin = 'round'
  NIBS[nib](g, radius, long)
  return `url(${canvas.toDataURL('image/png')})`
}
