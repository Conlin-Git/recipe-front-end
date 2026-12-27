/**
 * AI：只看脱敏后的局面。
 * 轻松：选块随性，落点从几个里挑眼前分高的；普通：只看眼前得分；
 * 大师：估算每片领地还能长多大、皇冠还能来几个、有没有留下填不上的空格，选块时推演后面的国王会拿走什么。
 */
import { pick as choose } from '../core/rng'
import { gates, matches, mayPost } from './rules'
import type { Difficulty, Seat } from '../core/types'
import { CASTLE, DOMINOES, dominoOf } from './data'
import { AROUND, at, BLEAK_SIZE, gridOf, HARMONY_BONUS, inHand, isWide, MIDDLE_BONUS, put, QUEST_POINTS, spotsFor, type Grid, type KdAction, type KdState, type Quest, type Spot } from './rules'
import type { Cell } from '../shared/polyomino'

/** 自对弈调出来的权重。quest 是还没做成的考题按几成把握算 */
export const WEIGHTS = { grow: 0.6, seek: 0.55, reach: 1.7, hole: 2.2, order: 4, deny: 0.7, middle: 0.9, harmony: 0.75, quest: 0.9 }
export type Weights = typeof WEIGHTS

/** 还没露面的地块里，每种地形占多少格、平均每格几个皇冠 */
interface Outlook { share: number[]; crown: number[] }
function outlook(s: KdState): Outlook {
  const seen = new Set<number>([...s.row, ...s.next].map((x) => x.id))
  for (const k of s.kingdoms) { k.tiles.forEach((t) => seen.add(t.id)); k.dropped.forEach((id) => seen.add(id)) }
  // 正在选的这一列还没进谁的王国，算进「还会来的」
  for (const x of s.next) seen.delete(x.id)
  const cells = Array<number>(6).fill(0), crowns = Array<number>(6).fill(0)
  for (const d of DOMINOES) if (!seen.has(d.id)) for (const h of d.halves) { cells[h.kind]!++; crowns[h.kind]! += h.crowns }
  const all = Math.max(1, cells.reduce((a, b) => a + b, 0))
  return { share: cells.map((n) => n / all), crown: cells.map((n, i) => (n ? crowns[i]! / n : 0)) }
}

const clone = (g: Grid): Grid => ({ ...g, kind: g.kind.slice(), crowns: g.crowns.slice() })
const placed = (g: Grid, id: number, cells: readonly Cell[]) => { const next = clone(g); put(next, id, cells); return next }

/** 一次估值要洪泛两遍，用打戳的共享数组省掉反复分配 */
let marks = new Int32Array(0), stamp = 0
const stack: number[] = []

export interface Judge { rules: Pick<KdState, 'middle' | 'harmony' | 'quests' | 'trade'>; look: Outlook; w: Weights }
/** 一片没有皇冠的领地能不能算荒芜之王：已经够大就全算，不够大按还能等来几格折算 */
const wild = (size: number, come: number, w: Weights) => QUEST_POINTS.bleak * (size >= BLEAK_SIZE ? 1 : w.quest * Math.min(0.6, (come / (BLEAK_SIZE - size)) * 0.4))
/** 近郊、四角这类数格子的考题：已经铺对的全算，还空着的按这种地形有多常见折算 */
function spotValue(g: Grid, cells: readonly Cell[], { terrain }: Quest, { look, w }: Judge): number {
  let value = 0
  for (const [r, c] of cells) { const k = g.kind[at(g, r, c)]; if (k === terrain) value++; else if (k === -1) value += w.quest * Math.min(0.6, look.share[terrain!]! * 2) }
  return value * 5
}
/** 王国估值：已到手的分 + 领地的成长空间 + 居中与圆满的把握 − 填不上的空格。left 是之后还要拼几块 */
export function evaluate(g: Grid, left: number, intact: boolean, judge: Judge): number {
  const { rules, look, w } = judge, { n, size, kind } = g, reach = (size - 1) / 2
  // 考题里的居中、圆满和同名开关是一回事，两边不会同时开
  let central = rules.middle, whole = rules.harmony, corner = false, bleak = false
  if (rules.quests) for (const q of rules.quests) { if (q.id === 'middle') central = true; else if (q.id === 'full') whole = true; else if (q.id === 'corner') corner = (!g.top || !g.bottom) && (!g.left || !g.right); else if (q.id === 'bleak') bleak = true }
  const centred = -g.top <= reach && g.bottom <= reach && -g.left <= reach && g.right <= reach
  // 打算铺满的范围：城堡还能留在角上就往那一边铺，还能居中就只盯着正中的方框，否则是边界允许的最大范围
  const plan = central && centred && !corner
  let top = plan ? -reach : g.bottom - size + 1, bottom = plan ? reach : g.top + size - 1, west = plan ? -reach : g.right - size + 1, east = plan ? reach : g.left + size - 1
  if (corner) {
    if (g.top) { top = 1 - size; bottom = 0 } else if (g.bottom) { top = 0; bottom = size - 1 }
    if (g.left) { west = 1 - size; east = 0 } else if (g.right) { west = 0; east = size - 1 }
  }
  if (marks.length < n * n) { marks = new Int32Array(n * n); stamp = 0 }
  const steps = [-n, 1, n, -1]
  const base = (stamp += 2)
  let value = 0, holes = 0, odd = 0
  const open: Array<{ kind: number; size: number; crowns: number; room: number }> = [], rivals = [0, 0, 0, 0, 0, 0]
  const inside = (i: number) => { const r = Math.floor(i / n) - size, c = (i % n) - size; return r >= top && r <= bottom && c >= west && c <= east }
  for (let r = g.top; r <= g.bottom; r++) for (let c = g.left; c <= g.right; c++) {
    const from = at(g, r, c), k = kind[from]!
    if (k < 0 || k === CASTLE || marks[from]! >= base) continue
    let cells = 0, crowns = 0, room = 0
    const edge = (stamp += 1)
    marks[from] = edge
    stack.push(from)
    while (stack.length) {
      const i = stack.pop()!
      cells++; crowns += g.crowns[i]!
      for (const d of steps) {
        const j = i + d
        if (marks[j] === edge) continue
        if (kind[j] === k) { marks[j] = edge; stack.push(j) } else if (kind[j] === -1 && inside(j)) { marks[j] = edge; room++ }
      }
    }
    value += cells * crowns
    if (bleak && !crowns && k < 4) value += wild(cells, Math.min(left * 2 * look.share[k]!, room * w.reach), w)
    if (room) { open.push({ kind: k, size: cells, crowns, room }); rivals[k]! += crowns + 0.4 }
  }
  for (const a of open) {
    // 同一种地形有几片时，新地块多半接到皇冠多的那片
    const come = left * 2 * look.share[a.kind]! * ((a.crowns + 0.4) / rivals[a.kind]!)
    const grow = Math.min(come, a.room * w.reach)
    value += w.grow * grow * a.crowns + w.seek * (a.size + grow / 2) * grow * look.crown[a.kind]!
  }
  // 空格：单独一格谁也填不上；连成一片但总数是奇数，也注定剩一格
  const blank = (stamp += 1)
  for (let r = top; r <= bottom; r++) for (let c = west; c <= east; c++) {
    const from = at(g, r, c)
    if (kind[from] !== -1 || marks[from] === blank) continue
    let cells = 0
    marks[from] = blank
    stack.push(from)
    while (stack.length) {
      const i = stack.pop()!
      cells++
      for (const d of steps) { const j = i + d; if (kind[j] === -1 && marks[j] !== blank && inside(j)) { marks[j] = blank; stack.push(j) } }
    }
    if (cells === 1) holes++
    if (cells % 2) odd++
  }
  value -= w.hole * holes
  const span = (bottom - top + 1) * (east - west + 1), progress = 1 - left / Math.max(1, (size * size - 1) / 2)
  if (central && centred) {
    const missing = Number(-g.top < reach) + Number(g.bottom < reach) + Number(-g.left < reach) + Number(g.right < reach)
    value += MIDDLE_BONUS * (missing ? Math.min(w.middle, left / (missing * 1.1)) : 1)
  }
  if (rules.quests?.length) for (const q of rules.quests) {
    if (q.id === 'near') value += spotValue(g, AROUND, q, judge)
    // 四个角要等宽高都铺满才定得下来
    else if (q.id === 'corners' && isWide(g)) value += spotValue(g, [[g.top, g.left], [g.top, g.right], [g.bottom, g.left], [g.bottom, g.right]], q, judge)
    else if (q.id === 'corner' && corner) { const missing = Number(g.bottom - g.top < size - 1) + Number(g.right - g.left < size - 1); value += QUEST_POINTS.corner * (missing ? Math.min(w.quest, left / (missing * 1.6)) : 1) }
  }
  if (whole && intact && (span > size * size || !odd)) value += HARMONY_BONUS * w.harmony * (0.35 + 0.65 * progress)
  if (rules.trade) value += gates(g).length * rules.trade
  return value
}

interface Seen { grid: Grid; value: number; intact: boolean }
/** 把这块地放到估值最高的位置；放不下就弃掉 */
function settle(from: Omit<Seen, 'value'>, id: number, left: number, judge: Judge): Seen {
  let best: Seen | null = null
  for (const { cells } of spotsFor(from.grid, id)) {
    const grid = placed(from.grid, id, cells), value = evaluate(grid, left, from.intact, judge)
    if (!best || value > best.value) best = { grid, value, intact: from.intact }
  }
  return best ?? { grid: from.grid, value: evaluate(from.grid, left, false, judge), intact: false }
}

/** 只算地形分与居中，轻松和普通用；与正式计分同一套口径 */
const NAIVE: Weights = { grow: 0, seek: 0, reach: 0, hole: 0, order: 0, deny: 0, middle: 0, harmony: 0, quest: 0 }
/** 开了考题：普通也会惦记还没做成的题，只是没大师算得细 */
const KEEN: Weights = { ...NAIVE, middle: 0.4, harmony: 0.4, quest: 0.4 }

export function chooseAction(s: KdState, seat: Seat, difficulty: Difficulty, rng: () => number, w: Weights = WEIGHTS): KdAction {
  const judge: Judge = { rules: s, look: outlook(s), w: difficulty === 'hard' ? w : difficulty === 'normal' && s.quests?.length ? KEEN : NAIVE }
  if (s.stage === 'place') return placeTile(s, seat, difficulty, rng, judge)
  const action = pickTile(s, seat, difficulty, rng, judge)
  if (action.type === 'pick' && mayPost(s, seat, action.id)) {
    const g = gridOf(s.kingdoms[seat]!, s.size)
    if (spotsFor(g, action.id).some(spot => matches(g, action.id, spot).every(Boolean))) return { ...action, post: true }
  }
  return action
}
/** 这个座位眼下的王国；left 是手里和以后一共还要拼几块（含已经选好的） */
function standing(s: KdState, seat: Seat) {
  const k = s.kingdoms[seat]!, total = (s.size * s.size - 1) / 2
  return { grid: gridOf(k, s.size), intact: !k.dropped.length, left: total - k.tiles.length - k.dropped.length }
}
/** 已经选好、还没拼的地块，按要拼的先后；skip 为真时不算正在拼的这块 */
const pending = (s: KdState, seat: Seat, skip = false) => [
  ...s.row.filter((x, i) => x.seat === seat && (i > s.step || (i === s.step && s.stage === 'place' && !skip))),
  ...s.next.filter((x) => x.seat === seat),
].map((x) => x.id)

function placeTile(s: KdState, seat: Seat, difficulty: Difficulty, rng: () => number, judge: Judge): KdAction {
  const id = inHand(s)!, { grid, intact, left } = standing(s, seat), spots = spotsFor(grid, id)
  if (!spots.length) return { type: 'drop' }
  const act = ({ row, col, turn }: Spot): KdAction => ({ type: 'place', row, col, turn })
  const rated = spots.map(spot => {
    const next = placed(grid, id, spot.cells)
    const extra = s.kingdoms[seat]!.post === id && matches(grid, id, spot).every(Boolean) ? 6 : 0
    return { spot, next, extra, value: evaluate(next, left - 1, intact, judge) + extra + rng() * 0.01 }
  })
  if (difficulty === 'easy') {
    // 随手看几个位置，挑其中眼前分最高的
    const some = [0, 1, 2].map(() => choose(rng, rated))
    return act(some.reduce((a, b) => (b.value > a.value ? b : a)).spot)
  }
  rated.sort((a, b) => b.value - a.value)
  if (difficulty === 'normal') return act(rated[0]!.spot)
  // 大师再往后看一步：后面已知要拼的，以及马上能挑的那一列，放得顺不顺
  const known = pending(s, seat, true), free = s.next.filter((x) => x.seat === null).map((x) => x.id)
  if (!known.length && !free.length) return act(rated[0]!.spot)
  let best = rated[0]!, top = -Infinity
  for (const option of rated.slice(0, 7)) {
    let now: Seen = { grid: option.next, value: option.value, intact }, rest = left - 1
    for (const t of known) now = settle(now, t, --rest, judge)
    const value = free.length ? Math.max(...free.map((t) => settle(now, t, rest - 1, judge).value)) : now.value
    if (value + option.extra > top) { top = value + option.extra; best = option }
  }
  return act(best.spot)
}

function pickTile(s: KdState, seat: Seat, difficulty: Difficulty, rng: () => number, judge: Judge): KdAction {
  const free = s.next.filter((x) => x.seat === null).map((x) => x.id)
  if (free.length === 1) return { type: 'pick', id: free[0]! }
  if (difficulty === 'easy' && rng() < 0.5) return { type: 'pick', id: choose(rng, free) }
  /** 每个座位拿到每块地能多出多少价值 */
  const worth = (who: Seat): Map<number, number> => {
    const from = standing(s, who)
    let now: Seen = { grid: from.grid, intact: from.intact, value: 0 }, rest = from.left
    for (const t of pending(s, who)) now = settle(now, t, --rest, judge)
    const base = evaluate(now.grid, rest, now.intact, judge)
    return new Map(free.map((id) => [id, settle(now, id, rest - 1, judge).value - base]))
  }
  const mine = worth(seat)
  if (difficulty !== 'hard') {
    // 眼前分一样时，大号地块皇冠多，普通难度会稍微偏向它
    const like = (id: number) => mine.get(id)! + dominoOf(id).halves.reduce((sum, h) => sum + h.crowns, 0) * 0.5 + rng() * 0.3
    return { type: 'pick', id: free.map((id) => ({ id, v: like(id) })).reduce((a, b) => (b.v > a.v ? b : a)).id }
  }
  // 编号越小，下一轮越先动手；没有下一列时先后无所谓
  const last = s.next.length - 1, early = (id: number) => (s.deckLeft ? judge.w.order * (1 - s.next.findIndex((x) => x.id === id) / last) : 0)
  const table = new Map<Seat, Map<number, number>>([[seat, mine]])
  const after = (s.row.length ? s.row.slice(s.step + 1).map((x) => x.seat!) : s.opening.slice(s.step + 1))
  for (const who of after) if (!table.has(who)) table.set(who, worth(who))
  const gain = (who: Seat, id: number) => table.get(who)!.get(id)! + early(id)
  const score = (first: number) => {
    // 后面的国王依次拿走对自己最值的一块
    let rest = free.filter((id) => id !== first), total = gain(seat, first)
    for (const who of after) {
      const id = rest.reduce((a, b) => (gain(who, b) > gain(who, a) ? b : a))
      total += who === seat ? gain(who, id) : -judge.w.deny / (s.kingdoms.length - 1) * gain(who, id)
      rest = rest.filter((x) => x !== id)
    }
    return total + rng() * 0.01
  }
  return { type: 'pick', id: free.map((id) => ({ id, v: score(id) })).reduce((a, b) => (b.v > a.v ? b : a)).id }
}
