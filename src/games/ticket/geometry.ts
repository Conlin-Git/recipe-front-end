/** 地图几何：每条线路的曲线、车厢槽位、城市名位置。只算一次，界面直接用。 */
import { CITIES, TRACKS } from './data'

export interface Slot { x: number; y: number; angle: number; w: number }
export interface Shape { d: string; slots: Slot[]; mid: { x: number; y: number }; points: Array<{ x: number; y: number }> }
/** 站点半径；线路两端各让出这么多 */
export const DOT = 11
const EDGE = 17
/** 双轨各自往两边偏多少 */
const LANE = 9.6
/** 槽位最长这么多，再长的线路中间露出铁轨 */
const MAX_SLOT = 52
const STEPS = 60

function shape(id: number): Shape {
  const t = TRACKS[id]!, A = CITIES[t.a]!, B = CITIES[t.b]!
  const dx = B.x - A.x, dy = B.y - A.y, far = Math.hypot(dx, dy), nx = -dy / far, ny = dx / far
  const cx = (A.x + B.x) / 2 + nx * t.bend * 2, cy = (A.y + B.y) / 2 + ny * t.bend * 2
  const line = Array.from({ length: STEPS + 1 }, (_, i) => {
    const k = i / STEPS, u = 1 - k
    const x = u * u * A.x + 2 * k * u * cx + k * k * B.x, y = u * u * A.y + 2 * k * u * cy + k * k * B.y
    const gx = u * (cx - A.x) + k * (B.x - cx), gy = u * (cy - A.y) + k * (B.y - cy), g = Math.hypot(gx, gy)
    return { x: x - (gy / g) * LANE * t.lane, y: y + (gx / g) * LANE * t.lane, a: Math.atan2(gy, gx) }
  })
  const along = [0]
  for (let i = 1; i <= STEPS; i++) along.push(along[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y))
  const total = along[STEPS]!, pitch = (total - EDGE * 2) / t.len
  const at = (s: number) => {
    let i = 1
    while (i < STEPS && along[i]! < s) i++
    const p = line[i - 1]!, q = line[i]!, k = (s - along[i - 1]!) / (along[i]! - along[i - 1]!)
    return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: p.a + (q.a - p.a) * k }
  }
  const round = (n: number) => Math.round(n * 10) / 10
  const slots = Array.from({ length: t.len }, (_, i) => { const p = at(EDGE + pitch * (i + 0.5)); return { x: round(p.x), y: round(p.y), angle: round((p.a * 180) / Math.PI), w: round(Math.min(MAX_SLOT, pitch - 4)) } })
  const inner = [at(EDGE - 5), ...line.filter((_, i) => along[i]! > EDGE - 5 && along[i]! < total - EDGE + 5), at(total - EDGE + 5)]
  const middle = at(total / 2)
  return { d: `M${inner.map((p) => `${round(p.x)} ${round(p.y)}`).join('L')}`, slots, mid: { x: middle.x, y: middle.y }, points: inner.map(({ x, y }) => ({ x, y })) }
}
export const SHAPES: Shape[] = TRACKS.map((t) => shape(t.id))

/** 离某个位置最近的线路；reach 以外不算点中 */
export function nearest(x: number, y: number, reach: number): number | null {
  let best: number | null = null, least = reach
  SHAPES.forEach(({ points }, id) => {
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1]!, q = points[i]!, dx = q.x - p.x, dy = q.y - p.y
      const k = Math.min(1, Math.max(0, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1)))
      const d = Math.hypot(x - p.x - dx * k, y - p.y - dy * k)
      if (d < least) { least = d; best = id }
    }
  })
  return best
}

/** 城市名怎么写：full 全名摆在站点旁边；pair 两个字、one 一个字，都直接压在站点上，再小也不会互相碰到 */
export type LabelMode = 'full' | 'pair' | 'one'
export const labelText = (c: number, mode: LabelMode) => (mode === 'full' ? CITIES[c]!.name : mode === 'pair' ? CITIES[c]!.name.slice(0, 2) : CITIES[c]!.short)
/** 城市名中心点：字越大离站点越远，始终贴着站点的同一侧 */
export function labelAt(c: number, font: number, mode: LabelMode) {
  const { name, x, y, sx, sy } = CITIES[c]!
  if (mode !== 'full') return { x, y }
  const w = (name.length * font) / 2 + 2, h = font * 0.56
  return { x: x + sx * (w + DOT + 3), y: y + sy * (h + DOT + 3) }
}
/** 屏幕上至少 11 像素的字：按缩放反算画布里的字号，放不下全名就换短的写法 */
export function labelSize(scale: number): { font: number; mode: LabelMode } {
  const need = 11.2 / Math.max(scale, 0.05)
  return need <= 36 ? { font: Math.max(20, need), mode: 'full' } : need <= 54 ? { font: need, mode: 'pair' } : { font: Math.min(90, need), mode: 'one' }
}
