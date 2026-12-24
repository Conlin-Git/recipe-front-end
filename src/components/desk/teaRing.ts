/** 热茶印：刚放下时又湿又深，十分钟慢慢风干，最后留一圈很淡的木渍。只管数和画，什么时候出现由 TeaRingLayer.vue 决定。 */
import { rngFrom } from '../../games/core/rng'
import { isRecord, readBox, within, writeBox } from '../../utils/localBox'

export const DRY_MS = 600_000
/** 在厨房或书房坐满这么久，桌上就多一杯茶 */
export const STAY_MS = 180_000
export const MAX = 8
/** 风干后剩多深、刚放下时有多深 */
export const DRY = 0.12, WET = 0.5
/** 画布边长（CSS 像素），指针离圆心多近算在擦 */
export const SIZE = 112, REACH = 44
/** 四大空间正文的最大宽度，两侧剩下的就是看得见的桌面 */
const COLUMN = 1020, ASIDE = 110

export interface Ring { id: number; /** 放下的时刻 */ at: number; /** 还剩多少墨色，擦一次少一点 */ ink: number; seed: number; r: number; /** 落在两侧留白里的位置；窄屏没有留白，用 u、v */ margin: number; u: number; v: number }

export const wetness = (ring: Pick<Ring, 'at'>, now: number) => Math.min(1, Math.max(0, 1 - (now - ring.at) / DRY_MS))
export const depth = (ring: Ring, now: number) => ring.ink * (DRY + (WET - DRY) * wetness(ring, now))
/** 圆心在屏幕上的位置。留白够宽就一直待在留白里，窗口怎么拉都不会跑到字上 */
export function centerOf(ring: Ring, w: number, h: number) {
  const side = (w - COLUMN) / 2
  if (side < ASIDE) return { x: ring.u * w, y: ring.v * h }
  const x = ring.margin * side * 2
  return { x: x < side ? Math.min(side - 50, Math.max(50, x)) : w - side * 2 + Math.max(side + 50, Math.min(side * 2 - 50, x)), y: ring.v * h }
}
/** 试几个地方，挑最空的那个：bare 返回这一点有多空，0–1 */
export function pickSpot(w: number, h: number, bare: (x: number, y: number) => number, random = Math.random) {
  let best = { margin: random(), u: 0.5, v: 0.5 }, score = -1
  for (let i = 0; i < 24; i++) {
    // 沿着屏幕边找，中间留给正文
    const edge = random(), spot = { margin: random(), u: random() < 0.5 ? 0.03 + edge * 0.17 : 0.97 - edge * 0.17, v: 0.16 + random() * 0.64 }, at = centerOf({ ...spot } as Ring, w, h), value = bare(at.x, at.y)
    if (value > score) { best = spot; score = value }
    if (score >= 1) break
  }
  return best
}

const KEY = 'fz_tea_rings'
export const loadRings = (): Ring[] => readBox(KEY, (v) => (Array.isArray(v) ? v : []).flatMap((o): Ring[] => (isRecord(o) && typeof o.at === 'number' && o.at <= Date.now() + 60_000 && typeof o.seed === 'number'
  ? [{ id: o.at + o.seed / 2 ** 33, at: o.at, seed: o.seed, ink: within(o.ink, 0, 1, 1), r: within(o.r, 24, 46, 36), margin: within(o.margin, 0, 1, 0.1), u: within(o.u, 0, 1, 0.1), v: within(o.v, 0, 1, 0.5) }] : [])).slice(-MAX))
export const saveRings = (rings: Ring[]) => writeBox(KEY, rings.slice(-MAX).map(({ id: _, ...ring }) => ring))
/** 新的一圈放在最后；多出来的旧痕从前面淡掉 */
export const addRing = (rings: Ring[], ring: Ring) => [...rings, ring].slice(-MAX)

const STEPS = 36
/** 外圈深、内圈浅的一圈水膜：边缘圆润，带一点点不匀；杯底没压实的一侧更淡。每圈一笔画完，接头处不会叠出深点 */
export function paintRing(g: CanvasRenderingContext2D, ring: Pick<Ring, 'seed' | 'r'>, dark: boolean) {
  const random = rngFrom(ring.seed), a = random() * 6.28, b = random() * 6.28, gap = random() * 6.28, color = dark ? '206,150,92' : '122,72,30'
  const wobble = (t: number) => Math.sin(t * 5 + a) * 0.5 + Math.cos(t * 3 - b) * 0.55 + Math.sin(t * 2 + b) * 0.4
  /** 点之间用曲线接起来，看不出是一段一段的 */
  const loop = (inset: number) => {
    const points = Array.from({ length: STEPS }, (_, i) => { const t = (i / STEPS) * Math.PI * 2, r = ring.r - inset + wobble(t); return { x: Math.cos(t) * r, y: Math.sin(t) * r } }), mid = (i: number) => { const p = points[i % STEPS]!, q = points[(i + 1) % STEPS]!; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } }
    const from = mid(STEPS - 1)
    g.beginPath()
    g.moveTo(from.x, from.y)
    points.forEach((p, i) => { const to = mid(i); g.quadraticCurveTo(p.x, p.y, to.x, to.y) })
    g.closePath()
  }
  /** 一圈里的浓淡；老浏览器没有锥形渐变，就用匀的一色 */
  const shade = (alpha: number) => {
    if (!g.createConicGradient) return `rgba(${color},${(alpha * 0.75).toFixed(3)})`
    const sweep = g.createConicGradient(0, 0, 0)
    for (let i = 0; i <= 12; i++) sweep.addColorStop(i / 12, `rgba(${color},${(alpha * (0.68 + 0.32 * Math.cos((i / 12) * Math.PI * 2 - gap))).toFixed(3)})`)
    return sweep
  }
  // 杯底的一层薄薄的水色
  g.fillStyle = `rgba(${color},.09)`
  loop(4)
  g.fill()
  for (const [inset, width, alpha] of [[4.5, 7, 0.26], [0, 3.2, 0.95], [-2.2, 1.1, 0.4]] as const) {
    g.strokeStyle = shade(alpha)
    g.lineWidth = width
    loop(inset)
    g.stroke()
  }
}
