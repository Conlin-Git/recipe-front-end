/**
 * 领地游戏 AI。
 * - easy：在合法动作里近似随机，只是更愿意拿和放板块；
 * - normal：只看下一步，按固定价目表贪心；
 * - hard：把本回合剩下的动作（两颗骰子、黑市、连锁）连起来做束搜索，用区域阶段分、链式收益、工人效率评估回合末的局面。
 */
import { pick } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import {
  ADJ_BUILDING, ADJ_CROWN, ADJ_RIVER, ADJ_TAKE, AREA, BANK, BUY_ANY, CARPENTER, CHURCH, CITY_HALL, END_ANIMALS, END_BONUS, END_BUILDING, END_SOLD, END_SOLD_TYPES, GRID,
  HERD_PLUS, INN, KINDS, LANDS, MARKET, MINE_WORKER, PHASE_BONUS, SELL_SILVER, SELL_WORKER, SHIP_TWO, TILES, TOWER, TWIN, WAREHOUSE, WORKER_TWO, WORK_FOUR, WORK_SILVER,
} from './data'
import { apply, cloisterScore, draft, fitReason, has, legalActions, roundNo, seatOf, sellRate, shipLoad, type BurgundyAction, type BurgundyState, type Pending, type Player } from './engine'

export function chooseAction(s: BurgundyState, seat: Seat, difficulty: Difficulty, rng: () => number): BurgundyAction {
  const list = legalActions(s, seat)
  if (list.length === 1) return list[0]!
  if (difficulty === 'easy') {
    const busy = list.filter((a) => a.type !== 'end' && a.type !== 'skip')
    const main = busy.filter((a) => a.type !== 'workers' && a.type !== 'buy')
    return main.length && rng() < 0.8 ? pick(rng, main) : busy.length && s.players[seat]!.used.some((u) => !u) ? pick(rng, busy) : pick(rng, list)
  }
  return difficulty === 'normal' ? greedy(s, seat, list, rng) : plan(s, seat, rng)
}

// ================= normal =================

function greedy(s: BurgundyState, seat: Seat, list: BurgundyAction[], rng: () => number): BurgundyAction {
  const p = s.players[seat]!
  let best = list[0]!, top = -Infinity
  for (const a of list) {
    const n = step(s, seat, a)
    const q = n.players[seat]!
    let v = q.vp - p.vp + (q.silver - p.silver) * 0.8 + (q.workers - p.workers) * 0.55 + rng() * 0.6
    if (a.type === 'place') v += 4 + (TILES[p.store[a.slot]!]!.kind === 'castle' ? 2 : 0)
    if (a.type === 'take' || a.type === 'buy') v += storable(p, a.tile) ? 2.4 + (a.drop === null ? 0 : -2.5) : -1
    if (a.type === 'ship') v += (sum(q.goods) - sum(p.goods)) * 1.2
    if (a.type === 'end') v -= 0.4
    if (v > top) { top = v; best = a }
  }
  return best
}
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
/** 领地里还有没有能放这块板块的空格（不考虑相邻） */
function storable(p: Player, tile: number): boolean {
  const kind = TILES[tile]!.kind, same = p.store.filter((t) => t !== -1 && TILES[t]!.kind === kind).length
  return LANDS[p.land]!.byKind[kind].filter((c) => p.cells[c] === -1).length > same
}

// ================= hard =================

function step(s: BurgundyState, seat: Seat, a: BurgundyAction): BurgundyState {
  const n = draft(s)
  apply(n, seat, a, 1, [])
  return n
}
const WIDTH = 7, MAX_DEPTH = 9

function plan(s: BurgundyState, seat: Seat, rng: () => number): BurgundyAction {
  interface Node { s: BurgundyState; first: BurgundyAction; v: number }
  let frontier: Node[] = []
  let best: Node | null = null
  const consider = (from: BurgundyState, first: BurgundyAction | null, into: Node[]) => {
    for (const a of prune(from, seat, legalActions(from, seat))) {
      const next = step(from, seat, a)
      const node = { s: next, first: first ?? a, v: evaluate(next, seat) + rng() * 0.01 }
      const mine = next.step === 'act' && seatOf(next) === seat && roundNo(next) === roundNo(s)
      if (!mine) { if (!best || node.v > best.v) best = node } else into.push(node)
    }
  }
  consider(s, null, frontier)
  for (let depth = 0; depth < MAX_DEPTH && frontier.length; depth++) {
    frontier = frontier.sort((a, b) => b.v - a.v).slice(0, depth ? WIDTH : WIDTH + 4)
    const next: Node[] = []
    for (const node of frontier) consider(node.s, node.first, next)
    frontier = next
  }
  return best ? (best as Node).first : legalActions(s, seat)[0]!
}
/** 同一仓库里完全相同的板块只算一次；要丢弃时只考虑丢掉最没用的那块 */
function prune(s: BurgundyState, seat: Seat, list: BurgundyAction[]): BurgundyAction[] {
  const seen = new Set<string>(), p = s.players[seat]!
  let worst = -1
  if (list.some((a) => (a.type === 'take' || a.type === 'buy') && a.drop !== null)) {
    const value = p.store.map((t) => holdValue(s, p, t))
    worst = value.indexOf(Math.min(...value))
  }
  return list.filter((a) => {
    if (a.type === 'end') return p.used.every(Boolean)
    if (a.type !== 'take' && a.type !== 'buy') return true
    if (a.drop !== null && a.drop !== worst) return false
    const t = TILES[a.tile]!, key = `${a.type}${'die' in a ? a.die : ''}:${t.kind}${t.sub}/${t.n}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** 还剩几轮（含当前轮） */
const left = (s: BurgundyState) => (s.step === 'over' ? 0 : 25 - roundNo(s))

/** 填满区域的期望价值：已填比例越高越值钱，预计完成得越早阶段分越高 */
function regionValue(s: BurgundyState, size: number, filled: number, waiting: number): number {
  if (!filled && !waiting) return 0
  const need = size - filled
  if (need <= 0) return 0
  const eta = roundNo(s) + Math.max(0, need - waiting) * 1.25 + waiting * 0.6
  if (eta >= 25.5) return AREA[Math.min(8, filled)]! * 0.05
  const progress = Math.min(1, (filled + waiting * 0.45) / size)
  return (AREA[size]! + PHASE_BONUS[Math.min(4, Math.floor(eta / 5))]!) * progress ** 1.35 * 0.8
}
/** 放下这块板块立刻带来的好处（不含区域分） */
function effectValue(s: BurgundyState, p: Player, tile: number): number {
  const t = TILES[tile]!, phases = 5 - s.phase
  switch (t.kind) {
    case 'castle': return 3.6
    case 'mine': return phases * (1.1 + (has(p, MINE_WORKER) ? 0.6 : 0))
    case 'ship': return 1.2 + Math.max(...s.depots.map((_, d) => sum(shipLoad(s, p, d)))) * sellRate(s) * 0.55
    case 'pasture': {
      const land = LANDS[p.land]!
      let herd = 0
      for (const cells of land.regions) {
        if (land.kinds[cells[0]!] !== 'pasture' || cells.every((c) => p.cells[c] !== -1)) continue
        herd = Math.max(herd, sum(cells.filter((c) => p.cells[c] !== -1 && TILES[p.cells[c]!]!.sub === t.sub).map((c) => TILES[p.cells[c]!]!.n)))
      }
      return t.n + herd + (has(p, HERD_PLUS) ? 1 : 0)
    }
    case 'building': {
      const book = has(p, END_BUILDING + t.sub) ? 4 : 0
      if (t.sub === WAREHOUSE) return book + Math.max(0, ...p.goods) * sellRate(s) * 0.45 + 0.8
      if (t.sub === CARPENTER || t.sub === CHURCH || t.sub === MARKET) return book + 2.6
      if (t.sub === INN) return book + 2.6
      if (t.sub === BANK) return book + 2.4
      if (t.sub === CITY_HALL) return book + 2.8
      if (t.sub === TOWER) return book + 4
      return book
    }
    case 'cloister': return cloisterValue(s, p, t.sub)
  }
}
/** 修道院能力在剩余轮数里的期望价值；终局类按现有进度加未来预期 */
function cloisterValue(s: BurgundyState, p: Player, k: number): number {
  const r = left(s) / 25, phases = 5 - s.phase
  const mines = p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'mine').length
  const kinds = new Set(p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'pasture').map((c) => TILES[c]!.sub)).size
  const table: Record<number, number> = {
    [TWIN]: 4 * r, [MINE_WORKER]: phases * mines * 0.6, [SELL_SILVER]: 6 * r, [SELL_WORKER]: 4 * r, [SHIP_TWO]: 5 * r, [BUY_ANY]: 5 * r, [HERD_PLUS]: 7 * r, [WORKER_TWO]: 5 * r,
    [ADJ_BUILDING]: 6 * r, [ADJ_RIVER]: 5 * r, [ADJ_CROWN]: 5 * r, [ADJ_TAKE]: 9 * r, [WORK_SILVER]: 5 * r, [WORK_FOUR]: 6 * r,
    [END_SOLD_TYPES]: 3 * Math.min(6, p.sold.filter(Boolean).length + 3 * r), [END_SOLD]: sum(p.sold) + 8 * r, [END_BONUS]: 2 * (p.bonus.length + 1.6 * r), [END_ANIMALS]: 4 * Math.min(4, kinds + 2.4 * r),
  }
  return table[k] ?? 4 * (p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'building' && TILES[c]!.sub === k - END_BUILDING).length + 1.1 * r)
}
/** 暂存一块板块的价值：能马上放、放得近的更值钱；没有空格可放则毫无价值 */
function holdValue(s: BurgundyState, p: Player, tile: number): number {
  if (tile === -1) return 0
  const land = LANDS[p.land]!, kind = TILES[tile]!.kind
  let near = 0, open = 0
  for (const c of land.byKind[kind]) if (p.cells[c] === -1) { open++; if (!fitReason(p, tile, c)) near++ }
  if (!open || left(s) < 1) return 0
  const reach = near ? 0.62 + Math.min(3, near) * 0.05 : 0.34
  return (effectValue(s, p, tile) + 1.4) * reach * Math.min(1, left(s) / 2.5)
}
const PENDING_VALUE: Record<Pending['type'], number> = { castle: 3.4, take: 2.2, sell: 2.5, place: 3.4, ship: 2 }

export function evaluate(s: BurgundyState, seat: Seat): number {
  const p = s.players[seat]!
  if (s.step === 'over') return p.vp
  const land = LANDS[p.land]!, r = left(s)
  let v = p.vp + cloisterScore(p)
  v += p.silver * (r > 1 ? 1.15 : 1) + Math.min(p.workers, 6) * (r > 1 ? 0.78 : 0.5) + Math.max(0, p.workers - 6) * 0.5
  // 货物：存得越多越值得专门花一颗骰子去卖
  for (const n of p.goods) if (n) v += n * (r > 1 ? sellRate(s) * 0.62 : 0.4) + (n - 1) * 0.35
  for (const t of p.store) v += holdValue(s, p, t)
  const waiting = Object.fromEntries(KINDS.map((k) => [k, p.store.filter((t) => t !== -1 && TILES[t]!.kind === k).length])) as Record<(typeof KINDS)[number], number>
  for (const cells of land.regions) {
    const filled = cells.filter((c) => p.cells[c] !== -1).length
    v += regionValue(s, cells.length, filled, filled ? Math.min(waiting[land.kinds[cells[0]!]!], cells.length - filled) : 0)
  }
  for (const k of KINDS) {
    const cells = land.byKind[k], filled = cells.filter((c) => p.cells[c] !== -1).length
    if (filled < cells.length && s.finished[k].length < 2) v += (s.finished[k].length ? s.players.length : s.players.length + 3) * (filled / cells.length) ** 3 * Math.min(1, r / 6)
  }
  // 能力与矿场：按剩余时间折现
  for (const k of p.know) if (k < END_SOLD_TYPES) v += cloisterValue(s, p, k)
  else v += Math.max(0, cloisterValue(s, p, k) - cloisterScore({ ...p, know: [k] }))
  v += p.cells.filter((c) => c !== -1 && TILES[c]!.kind === 'mine').length * (5 - s.phase) * 1.05
  // 前沿越宽、点数越杂，下回合越容易落子
  const front = new Set<string>()
  for (let c = 0; c < 37; c++) if (p.cells[c] === -1 && GRID.adjacent[c]!.some((n) => p.cells[n] !== -1)) front.add(`${land.kinds[c]}${land.dice[c]}`)
  v += Math.min(14, front.size) * 0.12 * Math.min(1, r / 5)
  v += p.pos * 0.35 * Math.min(1, r / 5)
  for (const e of s.pending) v += PENDING_VALUE[e.type]
  return v
}
