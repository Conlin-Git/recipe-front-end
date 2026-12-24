/**
 * 地形块的几何与配景，全部按 100×100、未旋转时的坐标写，界面只负责画。
 * 接缝约定：路都从边的正中间垂直伸出去，城墙都收在角上，草地只有同一种底色，所以任意两块拼起来都连得上。
 * 屋顶、草丛、树的位置由固定种子算出来，每次打开都一样。
 */
import { pick, randInt, rngFrom } from '../core/rng'
import { TYPES, type TileType } from './data'

export type XY = readonly [number, number]
export interface House { x: number; y: number; w: number; h: number; a: number; roof: readonly [light: string, dark: string] }
export interface TileArt {
  /** 每个特征的轮廓：城和草地是面，路是中线，修道院为空 */
  shapes: string[]
  /** 米宝站的位置，也是选位圆点的位置 */
  spots: XY[]
  walls: string[]
  towers: XY[]
  houses: House[]
  /** 城门：路从城里出来的地方 */
  gate: XY | null
  /** 路口的小广场 */
  plaza: boolean
  shield: XY | null
  abbey: boolean
  trees: Array<{ x: number; y: number; s: number; tone: number }>
  tufts: Array<{ x: number; y: number; s: number }>
}

/** 座位颜色：在草地、城区和两套主题的面板上都分得清 */
export const SEAT_COLORS = ['#d94a2b', '#2d6699', '#edb52f', '#8a4f86', '#fffdf7'] as const
export const SEAT_NAMES = ['红', '蓝', '黄', '紫', '白'] as const
const ROOFS: ReadonlyArray<readonly [string, string]> = [['#e07b55', '#bd5836'], ['#cf6243', '#a84630'], ['#e8a05f', '#c4783c'], ['#7aa3ba', '#547d96'], ['#c98a5e', '#a0643e']]

// ---------------- 轮廓 ----------------
/** 城墙的折点，从一个角走到另一个角 */
const WALL = {
  cap: [[0, 0], [20, 16], [40, 28], [60, 28], [80, 16], [100, 0]],
  corner: [[100, 0], [82, 19], [62, 38], [38, 62], [19, 82], [0, 100]],
  band: [[0, 0], [20, 15], [40, 22], [60, 22], [80, 15], [100, 0]],
  wide: [[0, 100], [20, 85], [40, 75], [60, 75], [80, 85], [100, 100]],
} satisfies Record<string, XY[]>
const spin = (p: XY, r: number): XY => { let [x, y] = p; for (let i = 0; i < r; i++) [x, y] = [100 - y, x]; return [x, y] }
export { spin as turnPoint }
const line = (pts: readonly XY[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')

/** 路的中线。拐弯和直路都带一点自然的弧度，两端始终垂直于边 */
const ROAD_LINES: Record<string, string> = {
  '0,2': 'M50 0C47 32 54 66 50 100', '1,3': 'M100 50C66 53 32 47 0 50',
  '1,2': 'M100 50C72 50 50 72 50 100', '2,3': 'M50 100C50 72 28 50 0 50',
}
const STUB = ['M50 50V0', 'M50 50H100', 'M50 50V100', 'M50 50H0']

function cityShape(sides: readonly number[]): { area: string; walls: XY[][] } {
  if (sides.length === 4) return { area: 'M0 0H100V100H0Z', walls: [] }
  if (sides.length === 3) return { area: `${line(WALL.wide)}L100 0L0 0Z`, walls: [WALL.wide] }
  if (sides.length === 1) { const w = WALL.cap.map((p) => spin(p, sides[0]!)); return { area: `${line(w)}Z`, walls: [w] } }
  if (sides[0] === 1) { const low = WALL.band.map((p) => spin(p, 2)); return { area: `${line(WALL.band)}${line(low).replace('M', 'L')}Z`, walls: [WALL.band, low] } }
  return { area: `${line(WALL.corner)}L0 0Z`, walls: [WALL.corner] }
}
/** 草地的面积只要盖到路和城的下面就行：路和城画在它上面 */
function fieldShape(t: TileType, halves: readonly number[]): string {
  const roads = t.feats.filter((f) => f.kind === 'road').flatMap((f) => f.sides)
  if (halves.length === 8 || !roads.length) {
    if (t.edges[1] === 0 && t.edges[3] === 0 && t.edges[2] !== 0) return halves.includes(0) ? 'M0 0H100V50H0Z' : 'M0 50H100V100H0Z'
    return 'M0 0H100V100H0Z'
  }
  const has = (...h: number[]) => h.every((x) => halves.includes(x))
  const bend = t.feats.find((f) => f.kind === 'road' && f.sides.length === 2 && f.sides.join() !== '0,2' && f.sides.join() !== '1,3')
  if (bend) {
    const right = bend.sides[0] === 1, curve = ROAD_LINES[bend.sides.join()]!
    const inner = right ? has(3, 4) : has(5, 6)
    if (inner) return `${curve}L${right ? 100 : 0} 100Z`
    return right ? `${curve}H0V0H100Z` : `${curve}V0H100V100Z`
  }
  if (has(3, 4, 5, 6)) return 'M0 50H100V100H0Z'
  if (has(2, 7)) return 'M0 0H100V50H0Z'
  if (has(1, 2, 3, 4)) return 'M50 0H100V100H50Z'
  if (has(0, 5, 6, 7)) return 'M0 0H50V100H0Z'
  if (halves.length > 2) return 'M0 0H100V50H0Z'
  const at = halves.includes(3) ? [50, 50] : halves.includes(5) ? [0, 50] : halves.includes(1) ? [50, 0] : halves.includes(4) ? [50, 50] : [0, 0]
  return `M${at[0]} ${at[1]}h50v50h-50Z`
}

/** 米宝和圆点的位置：特征之间至少隔开 20，放大后手指点得准 */
const SPOTS: Record<string, XY[]> = {
  A: [[50, 42], [50, 86], [17, 20]], B: [[50, 47], [17, 84]], C: [[50, 58]],
  D: [[50, 13], [66, 51], [14, 32], [30, 80]], E: [[50, 13], [50, 66]],
  F: [[50, 50], [50, 8], [50, 92]], G: [[50, 50], [50, 8], [50, 92]],
  H: [[50, 12], [50, 88], [50, 50]], I: [[48, 13], [88, 52], [34, 66]],
  J: [[50, 13], [62, 63], [24, 60], [84, 84]], K: [[50, 13], [38, 63], [76, 60], [16, 84]],
  L: [[50, 12], [84, 50], [50, 86], [16, 50], [12, 27], [80, 80], [20, 80]],
  M: [[28, 28], [70, 70]], N: [[28, 28], [70, 70]],
  O: [[26, 26], [66, 62], [86, 32], [86, 86]], P: [[26, 26], [66, 62], [86, 32], [86, 86]],
  Q: [[50, 38], [50, 90]], R: [[50, 38], [50, 90]],
  S: [[50, 38], [50, 88], [76, 93], [24, 93]], T: [[50, 38], [50, 88], [76, 93], [24, 93]],
  U: [[50, 50], [80, 50], [20, 50]], V: [[38, 62], [68, 34], [14, 86]],
  W: [[86, 50], [50, 86], [14, 50], [50, 20], [82, 82], [18, 82]],
  X: [[50, 13], [87, 50], [50, 87], [13, 50], [18, 18], [82, 18], [82, 82], [18, 82]],
}
const SHIELDS: Record<string, XY> = { C: [22, 24], F: [22, 50], M: [16, 60], O: [16, 60], Q: [19, 24], S: [19, 24] }

// ---------------- 配景 ----------------
function inside([x, y]: XY, poly: readonly XY[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i]!, [bx, by] = poly[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}
function toLine([x, y]: XY, pts: readonly XY[]) {
  let best = Infinity
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!, [bx, by] = pts[i]!, dx = bx - ax, dy = by - ay
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    best = Math.min(best, Math.hypot(x - ax - k * dx, y - ay - k * dy))
  }
  return best
}
/** 把路的中线采样成折线，用来避让 */
function trace(d: string): XY[] {
  const n = d.match(/-?[\d.]+/g)!.map(Number)
  if (!d.includes('C')) { const v = d.includes('V'); return [[50, 50], v ? [50, n[2]!] : [n[2]!, 50]] }
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return [b.reduce((s, k, j) => s + k * n[j * 2]!, 0), b.reduce((s, k, j) => s + k * n[j * 2 + 1]!, 0)] as XY
  })
}

function draw(t: TileType, index: number): TileArt {
  const rng = rngFrom(index * 7717 + 41), cities = t.feats.filter((f) => f.kind === 'city').map((f) => cityShape(f.sides))
  const roads = t.feats.filter((f) => f.kind === 'road').map((f) => (f.sides.length === 2 ? ROAD_LINES[f.sides.join()]! : t.id === 'S' || t.id === 'T' ? 'M50 77V100' : t.id === 'A' ? 'M50 56V100' : STUB[f.sides[0]!]!))
  let c = 0, w = 0
  const shapes = t.feats.map((f) => (f.kind === 'city' ? cities[c++]!.area : f.kind === 'road' ? roads[w++]! : f.kind === 'field' ? fieldShape(t, f.halves) : ''))
  const polys = cities.map(({ area }) => area.slice(1, -1).split(/L|H|V/).map((p) => p.trim().split(' ').map(Number) as unknown as XY))
  if (t.id === 'C') polys[0] = [[0, 0], [100, 0], [100, 100], [0, 100]]
  const walls = cities.flatMap((x) => x.walls), traces = roads.map(trace)
  const shield = SHIELDS[t.id] ?? null, abbey = t.feats.some((f) => f.kind === 'cloister'), plaza = t.feats.filter((f) => f.kind === 'road').length > 1
  const wallGap = (p: XY) => Math.min(Infinity, ...walls.map((x) => toLine(p, x)))
  const inCity = (p: XY) => polys.some((x) => inside(p, x))
  const roadGap = (p: XY) => Math.min(Infinity, ...traces.map((x) => toLine(p, x)))

  const houses: House[] = []
  for (let i = 0; i < 900 && houses.length < 26; i++) {
    const big = i < 260, h = big ? 11 + rng() * 3 : 7.5 + rng() * 2, wide = h * (1.15 + rng() * 0.3), p: XY = [6 + rng() * 88, 6 + rng() * 88], reach = wide * 0.56
    if (!inCity(p) || wallGap(p) < reach + 3.5) continue
    if (Math.min(p[0], p[1], 100 - p[0], 100 - p[1]) < reach + 0.5) continue
    if (shield && Math.hypot(p[0] - shield[0], p[1] - shield[1]) < reach + 11) continue
    if (t.id === 'C' && Math.hypot(p[0] - 50, p[1] - 50) < reach + 9) continue
    if (houses.some((o) => Math.hypot(p[0] - o.x, p[1] - o.y) < reach + o.w * 0.56 + 0.6)) continue
    houses.push({ x: p[0], y: p[1], w: wide, h, a: randInt(rng, 8) * 22.5, roof: pick(rng, ROOFS) })
  }
  const open = (p: XY, gap: number) => !inCity(p) && wallGap(p) > gap && roadGap(p) > gap + 3 && (!abbey || Math.hypot(p[0] - 50, p[1] - 45) > 27 + gap) && (!plaza || Math.hypot(p[0] - 50, p[1] - 50) > 13 + gap)
  const trees: TileArt['trees'] = []
  const wood = abbey ? 6 : t.id === 'E' ? 5 : 3 + randInt(rng, 3)
  for (let i = 0; i < 300 && trees.length < wood; i++) {
    const s = 3.4 + rng() * 2.2
    // 树喜欢成堆：后几棵挨着前一棵长
    const near = trees.length && rng() < 0.6 ? trees[trees.length - 1]! : null
    const p: XY = near ? [near.x + (rng() - 0.5) * 16, near.y + (rng() - 0.5) * 14] : [8 + rng() * 84, 8 + rng() * 84]
    if (Math.min(p[0], p[1], 100 - p[0], 100 - p[1]) < s + 1.5 || !open(p, s + 1.5) || trees.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < (o.s + s) * 0.78)) continue
    trees.push({ x: p[0], y: p[1], s, tone: randInt(rng, 3) })
  }
  const tufts: TileArt['tufts'] = []
  for (let i = 0; i < 400 && tufts.length < 34; i++) {
    const p: XY = [3 + rng() * 94, 4 + rng() * 92]
    if (open(p, 3) && !trees.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < o.s + 2.5) && !tufts.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < 7)) tufts.push({ x: p[0], y: p[1], s: 0.8 + rng() * 0.5 })
  }
  return { shapes, spots: SPOTS[t.id]!, walls: walls.map(line), towers: walls.flatMap((x) => [x[1]!, x[4]!]), houses, gate: t.id === 'S' || t.id === 'T' ? [50, 75] : null, plaza, shield, abbey, trees, tufts }
}
export const ART: readonly TileArt[] = TYPES.map(draw)

const round = (p: XY): XY => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]
/** 某个特征在转 r 下之后的位置，单位是格宽的百分比 */
export const spotOf = (t: number, feat: number, r: number): XY => round(spin(ART[t]!.spots[feat]!, r))
