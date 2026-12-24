/**
 * 水彩换季：季节色从点按处像水彩一样晕开，铺过来的那一刻换掉底下的季节色，再慢慢干透。
 *
 * 颜料是几张小画布，边缘用正弦叠出不规则的水痕，放大后天然发虚；动的只有 transform 和 opacity，放完整层移除。
 * 连着点时上一滩很快收掉，任何时候最多两层。
 */
import type { Point } from './comicPop'

const SIZE = 200
/** 铺到大半个屏幕的时刻，这时换底色看不出跳变 */
const COVER_MS = 260
const DRY_MS = 1150
/** 每滩颜料：相对触点往屏幕里偏多少（屏宽、屏高的比例）、占多大、晚多久、多浓 */
const DROPS: Array<[dx: number, dy: number, size: number, delay: number, alpha: number]> = [[0, 0, 1, 0, 0.36], [0.34, 0.2, 0.42, 110, 0.3], [0.12, 0.52, 0.46, 170, 0.26], [0.62, 0.6, 0.4, 230, 0.26]]

/** 一滩颜料：三层不重合的薄涂，最外圈一道深一点的水痕 */
function blot(color: string, seed: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const g = canvas.getContext('2d')
  if (!g) return canvas
  g.fillStyle = g.strokeStyle = color
  const outline = (r: number, turn: number) => {
    g.beginPath()
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2, wave = Math.sin(a * 3 + seed + turn) * 0.05 + Math.sin(a * 7 + seed * 2.3 - turn) * 0.035 + Math.sin(a * 13 + seed * 4.1) * 0.018
      g.lineTo(SIZE / 2 + Math.cos(a) * r * (1 + wave), SIZE / 2 + Math.sin(a) * r * (1 + wave))
    }
    g.closePath()
  }
  for (const [r, turn, alpha] of [[88, 0, 0.42], [80, 1.7, 0.36], [66, 3.1, 0.3]] as const) { g.globalAlpha = alpha; outline(r, turn); g.fill() }
  g.globalAlpha = 0.5
  g.lineWidth = 2.5
  outline(87, 0)
  g.stroke()
  return canvas
}

let sheet: HTMLElement | null = null
let fading: HTMLElement | null = null
let pending: ReturnType<typeof setTimeout> | undefined

/** 从 at 晕开 color；swap 在颜色铺过来时执行一次，负责换掉真正的季节色 */
export function bloom(at: Point, color: string, swap: () => void) {
  clearTimeout(pending)
  fading?.remove()
  const old = (fading = sheet)
  if (old) old.animate([{ opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.catch(() => {}).then(() => { old.remove(); if (fading === old) fading = null })

  const own = (sheet = document.createElement('div'))
  own.className = 'season-bloom'
  own.setAttribute('aria-hidden', 'true')
  Object.assign(own.style, { position: 'fixed', inset: '0', zIndex: '90', overflow: 'hidden', pointerEvents: 'none' })
  // 往离触点远的那边铺；最大一滩要够到最远的角
  const w = innerWidth, h = innerHeight, sx = at.x > w / 2 ? -1 : 1, sy = at.y > h / 2 ? -1 : 1
  const reach = Math.hypot(Math.max(at.x, w - at.x), Math.max(at.y, h - at.y)) / (SIZE * 0.4)
  const runs = DROPS.map(([dx, dy, size, delay, alpha], i) => {
    const drop = blot(color, at.x + at.y + i * 2.7)
    Object.assign(drop.style, { position: 'absolute', left: `${at.x + sx * dx * w - SIZE / 2}px`, top: `${at.y + sy * dy * h - SIZE / 2}px`, maxWidth: 'none', opacity: '0', willChange: 'transform, opacity' })
    own.append(drop)
    const big = reach * size, turn = i % 2 ? -1 : 1
    return drop.animate([
      { opacity: 0, transform: `rotate(${turn * 14}deg) scale(${big * 0.04})`, easing: 'cubic-bezier(.16,.8,.3,1)' },
      { opacity: alpha, offset: 0.2 },
      { opacity: alpha * 0.86, transform: `rotate(0deg) scale(${big * 0.94})`, offset: 0.46, easing: 'ease-out' },
      { opacity: 0, transform: `rotate(${turn * -5}deg) scale(${big})` },
    ], { duration: DRY_MS - delay, delay, fill: 'both' }).finished
  })
  document.body.append(own)
  pending = setTimeout(swap, COVER_MS)
  void Promise.allSettled(runs).then(() => { own.remove(); if (sheet === own) sheet = null })
}
