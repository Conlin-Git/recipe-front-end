/**
 * 拼布艺术的 AI。估值按「面积 × 2 + 剩余收入次数 × 收入 − 价格」再摊到时间上，外加被子的紧凑度、连续行动、皮补丁与 7×7 进度。
 * 轻松：只看眼前、摆放随意；普通：按估值挑一步；大师：把双方的后续轮流推演几步，摆放时还会替后面的布留位置。
 */
import type { Difficulty, Seat } from '../core/types'
import { placements } from '../shared/polyomino'
import { END, HOLE_COST, INCOME_AT, LEATHER, PATCHES, SIZE, SQUARE, SQUARE_BONUS } from './data'
import { canRush, cellsOf, emptyOf, gridOf, incomeOf, seam, turnOf, walk, type PwAction, type PwState } from './rules'

const FULL = (1 << SIZE) - 1
const BITS = Uint8Array.from({ length: FULL + 1 }, (_, n) => { let count = 0; for (let v = n; v; v &= v - 1) count++; return count })

/** 一种放法：从 top 行起，每行占哪些列（9 位二进制） */
interface Spot { turn: number; flipped: boolean; row: number; col: number; mask: number[] }
const spots: Spot[][] = []
/** 每块布在空被子上的全部放法，第一次用到时算好 */
function spotsOf(id: number): Spot[] {
  return (spots[id] ??= placements(cellsOf(id), SIZE, SIZE, () => true).map(({ turn, flipped, row, col, cells }) => {
    const mask: number[] = []
    for (const [r, c] of cells) mask[r - row] = (mask[r - row] ?? 0) | (1 << c)
    return { turn, flipped, row, col, mask }
  }))
}

/** 被子的内部表示：9 行位图，附带推演时反复用到的数 */
interface Quilt { rows: number[]; empty: number; income: number; quality: number; square: number; next: Map<number, Quilt | null> }

/** 空格的零碎程度：边界越长、死角和孤零零的空格越多，以后越难填 */
function rough(rows: readonly number[]): number {
  let edge = 0, alone = 0, nook = 0
  for (let r = 0; r < SIZE; r++) {
    const row = rows[r]!, up = r ? rows[r - 1]! : FULL, down = r < SIZE - 1 ? rows[r + 1]! : FULL
    const open = ~row & FULL, left = ((row << 1) | 1) & FULL, right = (row >> 1) | (1 << (SIZE - 1))
    edge += BITS[open & up]! + BITS[open & down]! + BITS[open & left]! + BITS[open & right]!
    // 三面以上被围住：上下都有且左右至少一个，或左右都有且上下至少一个
    const three = open & ((up & down & (left | right)) | (left & right & (up | down)))
    const four = open & up & down & left & right
    alone += BITS[four]!
    nook += BITS[three & ~four]!
  }
  return edge * 0.3 + nook * 0.76 + alone * 2.2
}
/** 离填满某个 7×7 还差几格 */
function squareGap(rows: readonly number[]): number {
  let best = 0
  for (let c = 0; c + SQUARE <= SIZE; c++) {
    const window = ((1 << SQUARE) - 1) << c
    for (let r = 0; r + SQUARE <= SIZE; r++) {
      let n = 0
      for (let i = 0; i < SQUARE; i++) n += BITS[rows[r + i]! & window]!
      if (n > best) best = n
    }
  }
  return SQUARE * SQUARE - best
}
const quilt = (rows: number[], empty: number, income: number): Quilt => ({ rows, empty, income, quality: -rough(rows), square: squareGap(rows), next: new Map() })
function quiltOf(s: PwState, seat: Seat): Quilt {
  const rows = Array<number>(SIZE).fill(0), player = s.players[seat]!
  gridOf(player).forEach((on, i) => { if (on) rows[Math.floor(i / SIZE)]! |= 1 << (i % SIZE) })
  return quilt(rows, emptyOf(player), incomeOf(player))
}
const open = (rows: readonly number[], spot: Spot) => spot.mask.every((m, i) => !(rows[spot.row + i]! & m))
function put(rows: readonly number[], spot: Spot): number[] {
  const out = rows.slice()
  for (let i = 0; i < spot.mask.length; i++) out[spot.row + i]! |= spot.mask[i]!
  return out
}
/** 按摆完后的紧凑度排好序的放法 */
function ranked(q: Quilt, id: number): Array<{ spot: Spot; rows: number[]; value: number }> {
  const out: Array<{ spot: Spot; rows: number[]; value: number }> = []
  for (const spot of spotsOf(id)) if (open(q.rows, spot)) { const rows = put(q.rows, spot); out.push({ spot, rows, value: -rough(rows) }) }
  return out.sort((a, b) => b.value - a.value)
}
const grow = (q: Quilt, id: number, rows: number[]) => quilt(rows, q.empty - cellsOf(id).length, q.income + (id === LEATHER ? 0 : PATCHES[id]!.income))
/** 还能再试摆多少次。用次数而不是时间来限制，同样的局面在任何设备上都算出同样的结果 */
let budget = 0
/** 推演时默认摆在最紧凑的位置；放不下为 null。结果记在被子上，换个先后顺序走到同一床被子时不用重算 */
function settle(q: Quilt, id: number): Quilt | null {
  const known = q.next.get(id)
  if (known !== undefined) return known
  budget--
  let best: Spot | null = null, value = Infinity
  // 在同一份草稿上试摆再撤回，这里是推演最费时的地方
  const draft = q.rows.slice()
  for (const spot of spotsOf(id)) {
    const { row, mask } = spot
    let fine = true
    for (let i = 0; i < mask.length; i++) if (draft[row + i]! & mask[i]!) { fine = false; break }
    if (!fine) continue
    for (let i = 0; i < mask.length; i++) draft[row + i]! ^= mask[i]!
    const v = rough(draft)
    for (let i = 0; i < mask.length; i++) draft[row + i]! ^= mask[i]!
    if (v < value) { value = v; best = spot }
  }
  const made = best && grow(q, id, put(q.rows, best))
  q.next.set(id, made)
  return made
}

const incomesAfter = (at: number) => { let n = 0; for (const x of INCOME_AT) if (x > at) n++; return n }
interface Side { at: number; buttons: number; quilt: Quilt }
interface Node { sides: [Side, Side]; ring: readonly number[]; top: Seat; leathers: readonly number[]; square: Seat | null; first: Seat | null }

/** 一位玩家此刻的身价：现在的分数，加上剩下的收入、时间与 7×7 的盼头 */
function worth(n: Node, seat: Seat): number {
  const { at, buttons, quilt: q } = n.sides[seat]!
  const time = END - at
  // 每格时间至少换 1 枚纽扣；被子还空着时，用来买布更值
  const potential = Math.min(q.empty * HOLE_COST * 0.5, time * 2.1)
  const cash = Math.min(buttons, 14) * 0.7 * (time / END)
  const chance = n.square === seat ? SQUARE_BONUS : n.square === null ? SQUARE_BONUS * Math.max(0, 1 - q.square / 24) ** 2 * 0.8 : 0
  return buttons + q.income * incomesAfter(at) - q.empty * HOLE_COST + time + potential + cash + chance + q.quality * (0.35 + 0.26 * (time / END))
}

const mover = (n: Node): Seat | null => {
  const [a, b] = [n.sides[0].at, n.sides[1].at]
  return a >= END && b >= END ? null : a === b ? n.top : a < b ? 0 : 1
}
function travel(n: Node, seat: Seat, steps: number, side: Side, ring: readonly number[]): Node {
  const to = Math.min(END, side.at + steps)
  let { buttons, quilt: q } = side, { leathers, square } = n
  const claim = () => { if (square === null && q.square === 0) square = seat }
  claim()
  for (const at of INCOME_AT) if (at > side.at && at <= to) buttons += q.income
  const taken = leathers.find((at) => at > side.at && at <= to)
  if (taken !== undefined) { leathers = leathers.filter((at) => at !== taken); q = settle(q, LEATHER) ?? q; claim() }
  const moved: Side = { at: to, buttons, quilt: q }
  return { sides: seat ? [n.sides[0], moved] : [moved, n.sides[1]], ring, top: seat, leathers, square, first: n.first ?? (to === END ? seat : null) }
}
function step(n: Node, seat: Seat, pick: number, made?: Quilt): Node | null {
  const side = n.sides[seat]!
  if (pick < 0) { const steps = Math.min(END, n.sides[1 - seat]!.at + 1) - side.at; return travel(n, seat, steps, { ...side, buttons: side.buttons + steps }, n.ring) }
  const id = n.ring[pick]
  if (id === undefined || PATCHES[id]!.price > side.buttons) return null
  const q = made ?? settle(side.quilt, id)
  return q && travel(n, seat, PATCHES[id]!.time, { at: side.at, buttons: side.buttons - PATCHES[id]!.price, quilt: q }, [...n.ring.slice(pick + 1), ...n.ring.slice(0, pick)])
}
/** 终局按真实分数算，平分时先到终点者略好 */
function settled(n: Node, seat: Seat): number {
  const total = (i: Seat) => n.sides[i]!.buttons - n.sides[i]!.quilt.empty * HOLE_COST + (n.square === i ? SQUARE_BONUS : 0)
  const gap = total(seat) - total(1 - seat)
  return gap + (gap > 0 || (gap === 0 && n.first === seat) ? 6 : -6)
}
function search(n: Node, seat: Seat, depth: number, low: number, high: number): number {
  const turn = mover(n)
  if (turn === null) return settled(n, seat)
  if (budget < 0) return 0
  if (!depth) return worth(n, seat) - worth(n, 1 - seat) + (turn === seat ? 1 : -1)
  const mine = turn === seat
  let best = mine ? -Infinity : Infinity
  for (let pick = -1; pick < 3; pick++) {
    const next = step(n, turn, pick)
    if (!next) continue
    const value = search(next, seat, depth - 1, low, high)
    if (mine) { best = Math.max(best, value); low = Math.max(low, value) } else { best = Math.min(best, value); high = Math.min(high, value) }
    if (low >= high) break
  }
  return best
}

const buy = (pick: number, { turn, flipped, row, col }: Spot): PwAction => ({ type: 'buy', pick, turn, flipped, row, col })
/** 摆好之后，接下来几块布还放得多顺：放不下的扣分，能放得更紧凑的加分 */
function comfort(q: Quilt, ahead: readonly number[]): number {
  if (!ahead.length) return 0
  let sum = 0
  for (const id of ahead) { const after = settle(q, id); sum += after ? Math.max(-6, after.quality - q.quality) : -8 }
  return sum / ahead.length
}
/** 最多试摆的次数与最深推演步数 */
const BUDGET = 2000
const DEEPEST = 14
/** 逐层加深：每多看一步就重排一次候选，次数用完时采用上一层的结论 */
function master(s: PwState, seat: Seat): PwAction {
  const root: Node = { sides: [0, 1].map((i) => ({ at: s.players[i]!.at, buttons: s.players[i]!.buttons, quilt: quiltOf(s, i) })) as [Side, Side], ring: s.ring, top: s.top, leathers: s.leathers, square: s.square, first: s.first }
  const mine = root.sides[seat]!.quilt
  budget = Infinity
  const options: Array<{ action: PwAction; node: Node; bias: number; value: number }> = [{ action: { type: 'advance' }, node: step(root, seat, -1)!, bias: 0, value: 0 }]
  for (let pick = 0; pick < 3; pick++) {
    const id = s.ring[pick]
    if (id === undefined || PATCHES[id]!.price > s.players[seat]!.buttons) continue
    const ahead = s.ring.slice(pick + 1, pick + 7)
    const spots = ranked(mine, id).slice(0, 10).map(({ spot, rows }) => { const made = grow(mine, id, rows); return { spot, made, sum: made.quality + comfort(made, ahead) * 0.8 - made.square * 0.06 } }).sort((a, b) => b.sum - a.sum).slice(0, 2)
    for (const { spot, made, sum } of spots) options.push({ action: buy(pick, spot), node: step(root, seat, pick, made)!, bias: (sum - spots[0]!.sum) * 0.3, value: 0 })
  }
  if (options.length === 1) return options[0]!.action
  let best = options[0]!.action
  for (let depth = 3; depth <= DEEPEST; depth++) {
    // 前几层一定算完，保证至少看得到双方各走一轮
    budget = depth <= 4 ? Infinity : depth === 5 ? BUDGET : budget
    let top = -Infinity
    for (const option of options) {
      option.value = search(option.node, seat, depth, top - option.bias, Infinity) + option.bias
      top = Math.max(top, option.value)
    }
    if (budget < 0) break
    options.sort((a, b) => b.value - a.value)
    best = options[0]!.action
  }
  return best
}

/** 只看一步：每块布摊到每格时间上值多少，再和前进比 */
function greedy(s: PwState, seat: Seat, rng: () => number, casual: boolean): PwAction {
  const me = s.players[seat]!, foe = s.players[1 - seat]!, q = quiltOf(s, seat)
  const noise = () => (casual ? (rng() - 0.5) * 7 : rng() * 0.01)
  let best: PwAction = { type: 'advance' }, value = (casual ? 2.2 : 1) + noise()
  for (let pick = 0; pick < 3; pick++) {
    const id = s.ring[pick]
    if (id === undefined || PATCHES[id]!.price > me.buttons) continue
    const list = ranked(q, id)
    if (!list.length) continue
    // 轻松档在前一半位置里随手放，会留下不少小洞
    const { spot, rows, value: tidy } = casual ? list[Math.floor(rng() * Math.ceil(list.length / 2))]! : list[0]!
    const { price, time, income, cells } = PATCHES[id]!, to = Math.min(END, me.at + time)
    const again = to < foe.at || to === foe.at ? 1 : 0, leather = s.leathers.some((at) => at > me.at && at <= to) ? 2 : 0
    const gain = cells.length * HOLE_COST + income * incomesAfter(me.at) - price
    const v = casual ? (cells.length * HOLE_COST - price) / time + noise()
      : (gain + (tidy - q.quality) * 0.7 + again + leather + (s.square === null ? Math.max(0, q.square - squareGap(rows)) * 0.15 : 0)) / Math.max(1, to - me.at) + noise()
    if (v > value) { value = v; best = buy(pick, spot) }
  }
  return best
}

export function ai(s: PwState, seat: Seat, difficulty: Difficulty, rng: () => number): PwAction {
  if (turnOf(s) !== seat) return { type: 'advance' }
  if (s.holding === seat) {
    const list = ranked(quiltOf(s, seat), LEATHER)
    const { row, col } = list[difficulty === 'easy' ? Math.floor(rng() * list.length) : 0]!.spot
    return { type: 'leather', row, col }
  }
  const action = difficulty === 'hard' ? master(s, seat) : greedy(s, seat, rng, difficulty === 'easy')
  if (action.type !== 'buy' || (!s.quick && !s.rebate)) return action
  const id = s.ring[action.pick]!, at = s.players[seat]!.at, t = PATCHES[id]!.time
  if (s.rebate && !seam(s, seat, { ...action, id }).refund) {
    const spots = ranked(quiltOf(s, seat), id)
    const better = spots.slice(0, 12).find(x => x.value + seam(s, seat, { ...x.spot, id }).refund > spots[0]!.value)
    if (better) Object.assign(action, buy(action.pick, better.spot))
  }
  if (canRush(s, seat, id) && at + t - 1 === s.players[1 - seat]!.at && at + t <= END) {
    const skipped = walk(s, at + t - 1, 1)
    if (!skipped.incomes.length && !skipped.leathers.length) action.quick = true
  }
  return action
}
