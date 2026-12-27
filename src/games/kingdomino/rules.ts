/** 多米诺王国的规则：状态、落点校验与计分。纯函数，引擎、AI 和界面共用。王国坐标以城堡为原点 (0, 0)。 */
import type { Seat } from '../core/types'
import { moveTo, neighbors, orient, placements, regions, type Cell, type Shape } from '../shared/polyomino'
import { CASTLE, dominoOf, TERRAINS, type Terrain } from './data'

export interface KdOptions { middle: boolean; harmony: boolean; grand: boolean; quests: boolean; extVersion?: number; xTradeGate?: number; xRoyalPost?: boolean }
/** 地块的放法：row / col 是占地左上角，turn 是顺时针转了几个 90°（0 时第一格在左、第二格在右） */
export interface Spot { row: number; col: number; turn: number }
export interface Laid extends Spot { id: number }
export interface Kingdom { tiles: Laid[]; dropped: number[]; post?: number }
/** 一列里的一块；seat 是站在上面的国王，null 表示还没人选 */
export interface Slot { id: number; seat: Seat | null }
export interface KdState {
  trade?: number
  royal?: boolean
  /** 王国边长：5，双人大王国为 7 */
  size: number
  middle: boolean
  harmony: boolean
  /** 王国考题房规抽到的两条，没开就是空的。更新前开的局没有这个字段 */
  quests?: Quest[]
  /** 牌堆，脱敏后是空数组；剩余张数看 deckLeft */
  deck: number[]
  deckLeft: number
  /** 一共翻几列、已经翻开第几列 */
  rounds: number
  round: number
  /** 第一轮放国王的顺序 */
  opening: Seat[]
  /** 本轮：上一次选好的一列，按编号从小到大依次拼；第一轮为空 */
  row: Slot[]
  /** 下一轮：正在挑的一列；最后一轮为空 */
  next: Slot[]
  /** 轮到这一列里的第几个国王 */
  step: number
  stage: 'pick' | 'place' | 'over'
  kingdoms: Kingdom[]
}
export type KdAction = { type: 'pick'; id: number; post?: boolean } | ({ type: 'place' } & Spot) | { type: 'drop' }
export const mayPost = (s: KdState, seat: Seat, id: number) => !!s.royal && s.stage === 'pick' && s.next[0]?.id === id && s.next[0].seat === null && !s.kingdoms[seat]!.post

/** 2 人各两个国王，其余各一个 */
export const kingsOf = (players: number) => (players === 2 ? 4 : players)
/** 用多少块：四人与双人大王国用满 48 块 */
export const tilesFor = (players: number, grand: boolean) => (players === 4 || (players === 2 && grand) ? 48 : players * 12)
export const seatOf = (s: KdState): Seat | null => (s.stage === 'over' ? null : (s.row.length ? s.row[s.step]!.seat : s.opening[s.step]!))
/** 正要拼的地块；不在拼放阶段为 null */
export const inHand = (s: KdState) => (s.stage === 'place' ? s.row[s.step]!.id : null)

// ---------------- 棋盘 ----------------

export const SHAPE: Shape = [[0, 0], [0, 1]]
const ORIENTED = [0, 1, 2, 3].map((turn) => orient(SHAPE, { turn, flipped: false }))
/** 占的两格，顺序与地块的两半一一对应 */
export const cellsOf = ({ row, col, turn }: Spot): Cell[] => moveTo(ORIENTED[turn]!, row, col)

/** 摊平的棋盘：边长 2 × size + 1，城堡在正中，最外一圈永远用不到，查相邻格时不用判断越界 */
export interface Grid { n: number; size: number; kind: number[]; crowns: number[]; top: number; bottom: number; left: number; right: number }
const EMPTY = -1
export const at = (g: Grid, row: number, col: number) => (row + g.size) * g.n + col + g.size
export function gridOf(k: Kingdom, size: number): Grid {
  const n = size * 2 + 1
  const g: Grid = { n, size, kind: Array<number>(n * n).fill(EMPTY), crowns: Array<number>(n * n).fill(0), top: 0, bottom: 0, left: 0, right: 0 }
  g.kind[at(g, 0, 0)] = CASTLE
  for (const t of k.tiles) put(g, t.id, cellsOf(t))
  return g
}
/** 直接写进这张棋盘，只用在自己刚建好的副本上 */
export function put(g: Grid, id: number, cells: readonly Cell[]) {
  cells.forEach(([r, c], i) => {
    const { kind, crowns } = dominoOf(id).halves[i]!
    g.kind[at(g, r, c)] = kind
    g.crowns[at(g, r, c)] = crowns
    g.top = Math.min(g.top, r); g.bottom = Math.max(g.bottom, r); g.left = Math.min(g.left, c); g.right = Math.max(g.right, c)
  })
}
/** 放在这一格之后，整体宽高仍不超过上限 */
const within = (g: Grid, r: number, c: number) => Math.max(g.bottom, r) - Math.min(g.top, r) < g.size && Math.max(g.right, c) - Math.min(g.left, c) < g.size
const isFree = (g: Grid, r: number, c: number) => within(g, r, c) && g.kind[at(g, r, c)] === EMPTY
/** 至少一格挨着同样的地形或城堡 */
const touches = (g: Grid, id: number, cells: readonly Cell[]) => cells.some((cell, i) => {
  const { kind } = dominoOf(id).halves[i]!
  return neighbors(cell).some(([r, c]) => { const k = g.kind[at(g, r, c)]; return k === kind || k === CASTLE })
})
/** 不能放的中文原因，能放返回 null */
export function spotProblem(g: Grid, id: number, spot: Spot): string | null {
  const cells = cellsOf(spot)
  // 单独一格不超，两格合起来也可能超：先看整体范围
  const rows = cells.map((c) => c[0]), cols = cells.map((c) => c[1])
  if (Math.max(g.bottom, ...rows) - Math.min(g.top, ...rows) >= g.size || Math.max(g.right, ...cols) - Math.min(g.left, ...cols) >= g.size) return `王国最大 ${g.size}×${g.size}，放这里会超出边界`
  if (cells.some(([r, c]) => g.kind[at(g, r, c)] !== EMPTY)) return '这里已经有地块了'
  return touches(g, id, cells) ? null : '至少一格要挨着同样的地形，或者挨着城堡'
}
/** 这块地在王国里的全部合法放法。两半一模一样时，转 180° 不算新放法 */
export function spotsFor(g: Grid, id: number): Array<Spot & { cells: Cell[] }> {
  const [a, b] = dominoOf(id).halves, same = a.kind === b.kind && a.crowns === b.crowns, { size, n } = g
  // 单格的边界先在 free 里筛掉，两格合起来的边界由 spotProblem 再把一次关
  return placements(SHAPE, n, n, (r, c) => isFree(g, r - size, c - size), { mirror: false, ordered: !same })
    .map(({ turn, row, col }) => ({ turn, row: row - size, col: col - size, cells: cellsOf({ turn, row: row - size, col: col - size }) }))
    .filter((spot) => !spotProblem(g, id, spot))
}
export const canPlace = (g: Grid, id: number) => spotsFor(g, id).length > 0
/** 放上去之后的王国（副本） */
export const withTile = (k: Kingdom, id: number, { row, col, turn }: Spot): Kingdom => ({ ...k, tiles: [...k.tiles, { id, row, col, turn }] })

export const matches = (g: Grid, id: number, spot: Spot) => cellsOf(spot).map((cell, i) =>
  neighbors(cell).some(([r,c]) => g.kind[at(g,r,c)] === dominoOf(id).halves[i]!.kind))

/** 截断到驿站落地前，之后补上的邻格不能补发奖励。 */
function postPoints(k: Kingdom, size: number) {
  if (!k.post) return 0
  const index = k.tiles.findIndex(t => t.id === k.post)
  if (index < 0) return 0
  const before = gridOf({ ...k, tiles: k.tiles.slice(0, index) }, size)
  return matches(before, k.post, k.tiles[index]!).every(Boolean) ? 6 : 0
}

// ---------------- 计分 ----------------

export const MIDDLE_BONUS = 10
export const HARMONY_BONUS = 5
export const QUEST_IDS = ['near', 'corners', 'corner', 'middle', 'full', 'bleak'] as const
export type QuestId = (typeof QUEST_IDS)[number]
/** 一条考题；terrain 只有近郊和四角才有 */
export interface Quest { id: QuestId; terrain: Terrain | null }
/** 每合格一处加几分 */
export const QUEST_POINTS: Record<QuestId, number> = { near: 5, corners: 5, corner: 20, middle: MIDDLE_BONUS, full: HARMONY_BONUS, bleak: 10 }
/** 荒芜之王：一片领地至少要有几格 */
export const BLEAK_SIZE = 5
/** 城堡四周那一圈 */
export const AROUND: readonly Cell[] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
export const questName = ({ id, terrain }: Quest) => {
  switch (id) {
    case 'near': return `近郊${TERRAINS[terrain!]}`
    case 'corners': return `四角${TERRAINS[terrain!]}`
    case 'corner': return '偏安一角'
    case 'middle': return '居中'
    case 'full': return '圆满'
    case 'bleak': return '荒芜之王'
  }
}
/** 题目的完整说法 */
export const questText = ({ id, terrain }: Quest, size: number) => {
  const whole = `王国铺到 ${size}×${size} 时`
  switch (id) {
    case 'near': return `城堡周围一圈 8 格里，每有一格${TERRAINS[terrain!]}加 5 分`
    case 'corners': return `${whole}，四个角每有一角是${TERRAINS[terrain!]}加 5 分`
    case 'corner': return `${whole}，城堡正好在一个角上，加 20 分`
    case 'middle': return `${whole}，城堡正好在正中间，加 10 分`
    case 'full': return '格子全部填满、没有弃过地块，加 5 分'
    case 'bleak': return `麦田、森林、湖泊、草地里，每有一片连着 ${BLEAK_SIZE} 格以上、一个皇冠都没有的领地，加 10 分`
  }
}
/** 一片连通的领地 */
export interface Realm { kind: Terrain; cells: Cell[]; crowns: number; points: number }
export interface Tally {
  trade?: number
  post?: number
  realms: Realm[]
  /** 六种地形各得多少分 */
  terrain: number[]
  middle: number
  harmony: number
  /** 每条考题得几分、是哪几格挣来的 */
  quests: Array<{ points: number; cells: Cell[] }>
  total: number
  /** 平分时依次比较：最大一片的格数、皇冠总数 */
  largest: number
  crowns: number
}
export function realmsOf(g: Grid): Realm[] {
  const { n, size } = g
  return regions(n, n, (r, c) => { const k = g.kind[r * n + c]!; return k < 0 || k === CASTLE ? null : k as Terrain }).map(({ kind, cells }) => {
    const crowns = cells.reduce((sum, i) => sum + g.crowns[i]!, 0)
    return { kind, cells: cells.map((i): Cell => [Math.floor(i / n) - size, (i % n) - size]), crowns, points: cells.length * crowns }
  })
}
/** 城堡到四边一样远，且宽高都铺到了上限；中间有空格也算 */
export const isMiddle = (g: Grid) => { const reach = (g.size - 1) / 2; return -g.top === reach && g.bottom === reach && -g.left === reach && g.right === reach }
export const isFull = (k: Kingdom, size: number) => k.tiles.length * 2 + 1 === size * size
/** 宽和高都铺到了上限：四个角从此定下来，不会再变 */
export const isWide = (g: Grid) => g.bottom - g.top === g.size - 1 && g.right - g.left === g.size - 1
function answer({ id, terrain }: Quest, g: Grid, k: Kingdom, realms: readonly Realm[]): { points: number; cells: Cell[] } {
  const same = (cells: readonly Cell[]) => cells.filter(([r, c]) => g.kind[at(g, r, c)] === terrain), castle: Cell[] = [[0, 0]]
  const each = (cells: Cell[], times = cells.length) => ({ points: times * QUEST_POINTS[id], cells })
  switch (id) {
    case 'near': return each(same(AROUND))
    case 'corners': return each(isWide(g) ? same([[g.top, g.left], [g.top, g.right], [g.bottom, g.left], [g.bottom, g.right]]) : [])
    case 'corner': return each(isWide(g) && (!g.top || !g.bottom) && (!g.left || !g.right) ? castle : [])
    case 'middle': return each(isMiddle(g) ? castle : [])
    case 'full': return isFull(k, g.size) ? each([...castle, ...k.tiles.flatMap((t) => cellsOf(t))], 1) : each([])
    case 'bleak': { const wild = realms.filter((r) => r.kind < 4 && !r.crowns && r.cells.length >= BLEAK_SIZE); return each(wild.flatMap((r) => r.cells), wild.length) }
  }
}
export function distinctNeighbors(g: Grid, realm: Realm) {
  const seen = new Set<number>()
  for (const cell of realm.cells) for (const [r,c] of neighbors(cell)) {
    const kind = g.kind[at(g,r,c)]!
    if (kind >= 0 && kind !== CASTLE && kind !== realm.kind) seen.add(kind)
  }
  return seen.size
}
export const gates = (g: Grid, realms = realmsOf(g)) => realms.filter(r => distinctNeighbors(g, r) >= 3).slice(0, 2)
export function tally(k: Kingdom, rules: Pick<KdState, 'size' | 'middle' | 'harmony' | 'quests' | 'trade' | 'royal'>): Tally {
  const g = gridOf(k, rules.size), realms = realmsOf(g), terrain = Array<number>(6).fill(0)
  for (const realm of realms) terrain[realm.kind]! += realm.points
  const middle = rules.middle && isMiddle(g) ? MIDDLE_BONUS : 0, harmony = rules.harmony && isFull(k, rules.size) ? HARMONY_BONUS : 0
  const quests = (rules.quests ?? []).map((q) => answer(q, g, k, realms))
  const trade = rules.trade ? gates(g, realms).length * rules.trade : 0
  const post = rules.royal ? postPoints(k, rules.size) : 0
  return {
    realms, terrain, middle, harmony, quests,
    ...(rules.royal ? { post } : {}), ...(rules.trade ? { trade } : {}),
    total: terrain.reduce((a, b) => a + b, middle + harmony + trade + post) + quests.reduce((sum, q) => sum + q.points, 0),
    largest: Math.max(0, ...realms.map((r) => r.cells.length)),
    crowns: realms.reduce((sum, r) => sum + r.crowns, 0),
  }
}
/** 当前每个座位的计分；界面、玩家条与结算都从这里取 */
export const tallies = (s: KdState) => s.kingdoms.map((k) => tally(k, s))
