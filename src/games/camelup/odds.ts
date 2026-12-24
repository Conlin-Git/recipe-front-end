/**
 * 胜率推算，给 AI 和「提示一步」用。
 * 当前赛段：把剩余骰子的「出场顺序 × 点数」全部算完，得到每只骆驼第一、第二的精确概率。
 *   逐颗骰子推进，走到同一局面的分支立刻合并（同样几颗骰子以不同顺序掷出，多数落到同一局面），比逐条枚举少算一个数量级。
 * 整场比赛：掷完当前赛段后还要跑好几圈骰子，改用快速模拟。
 */
import { BLACK, diceLeft, FINISH, LEG_ROLLS, RACERS, SIDES, type CamelState } from './rules'

type Board = Pick<CamelState, 'crazy' | 'track' | 'tiles' | 'dice'>
export interface LegOdds {
  /** 按颜色：本赛段第一、第二的概率 */
  first: number[]
  second: number[]
  /** 按格号：本赛段平均有几次整叠骆驼停在这里 */
  hits: number[]
  /** 本赛段内有骆驼越过终点的概率 */
  finish: number
}
/** 掷出某颗骰子之后的概率分布，用来估计「替对手开路」的代价 */
export interface Branch extends LegOdds { p: number }

const CAMELS = 7
const RACING = RACERS.length
/** 每只骆驼的位置压成 格号 × 8 + 层数，最大 16 × 8 + 6；7 只合起来仍在精确整数范围内 */
const BASE = 136
const POW = Array.from({ length: CAMELS }, (_, i) => BASE ** i)

/** 骆驼 c 走 value 步。cell 原地修改；tiles[格号] 是地形板方向，0 为没有；herd 是场上的骆驼数。返回骰子点数走到的格，0 是疯狂骆驼逆行越过终点线 */
export function hop(cell: Uint8Array | number[], c: number, value: number, tiles: ArrayLike<number>, herd = CAMELS): number {
  const code = cell[c]!, at = code >> 3, dir = c < RACING ? 1 : -1
  let stop = at + dir * value
  if (stop < 0) stop = 0
  if (stop > FINISH) stop = FINISH
  const kind = tiles[stop]!, to = stop + dir * kind
  let size = 0, base = 0
  for (let i = 0; i < herd; i++) {
    const v = cell[i]!
    if (v >> 3 === at && v >= code) size++
    else if (v >> 3 === to) base++
  }
  const shift = kind < 0 ? -(code & 7) : base - (code & 7)
  for (let i = 0; i < herd; i++) {
    const v = cell[i]!
    if (v >> 3 === at && v >= code) cell[i] = (to << 3) + (v & 7) + shift
    else if (kind < 0 && v >> 3 === to) cell[i] = v + size
  }
  return stop
}
/** 刚走完的骆驼 c 是否越过了终点线，比赛就此结束 */
const ended = (cell: Uint8Array, c: number) => { const at = cell[c]! >> 3; return !at || at >= FINISH }
/** 没参赛的疯狂骆驼停在 0 号格，不影响任何计算 */
export function encode(track: number[][]): Uint8Array {
  const cell = new Uint8Array(CAMELS)
  track.forEach((stack, at) => stack.forEach((c, i) => { cell[c] = (at << 3) + i }))
  return cell
}
const tilesOf = (tiles: CamelState['tiles']) => { const out = new Int8Array(FINISH + 1); for (const t of tiles) if (t) out[t.at] = t.kind; return out }

const blank = (): LegOdds => ({ first: Array(RACING).fill(0), second: Array(RACING).fill(0), hits: Array(FINISH + 1).fill(0), finish: 0 })
function tally(cell: Uint8Array, p: number, out: LegOdds) {
  let a = 0, b = -1
  for (let i = 1; i < RACING; i++) {
    if (cell[i]! > cell[a]!) { b = a; a = i } else if (b < 0 || cell[i]! > cell[b]!) b = i
  }
  out.first[a]! += p
  out.second[b]! += p
}

/** 从 cell 出发把剩下的骰子掷完，结果按概率 weight 累加进 out。mask 是已掷出的骰子 */
function sweep(cell: Uint8Array, mask: number, dice: number, tiles: Int8Array, weight: number, out: LegOdds) {
  const layers: Array<Map<number, number> | undefined> = Array(1 << dice)
  // 没有疯狂骆驼时只看五只，少算两轮
  const herd = dice > RACING ? CAMELS : RACING
  let start = 0
  for (let i = 0; i < herd; i++) start += cell[i]! * POW[i]!
  layers[mask] = new Map([[start, weight]])
  const now = new Uint8Array(CAMELS), next = new Uint8Array(CAMELS)
  // 掷出更多骰子的局面编号一定更大，按编号从小到大推进就是按先后推进
  for (let m = mask; m < layers.length; m++) {
    const layer = layers[m]
    if (!layer) continue
    layers[m] = undefined
    let used = 0
    for (let d = 0; d < dice; d++) used += (m >> d) & 1
    const last = used + 1 >= LEG_ROLLS
    for (const [key, p] of layer) {
      let rest = key
      for (let i = herd - 1; i > 0; i--) { const v = Math.floor(rest / POW[i]!); now[i] = v; rest -= v * POW[i]! }
      now[0] = rest
      for (let d = 0; d < dice; d++) {
        if ((m >> d) & 1) continue
        const grey = d === BLACK, q = p / (dice - used) / SIDES / (grey ? 2 : 1)
        for (let c = d; c <= (grey ? d + 1 : d); c++) for (let value = 1; value <= SIDES; value++) {
          next.set(now)
          const stop = hop(next, c, value, tiles, herd)
          out.hits[stop]! += q
          if (ended(next, c)) { out.finish += q; tally(next, q, out) }
          else if (last) tally(next, q, out)
          else {
            let id = 0
            for (let i = 0; i < herd; i++) id += next[i]! * POW[i]!
            const target = (layers[m | (1 << d)] ??= new Map())
            target.set(id, (target.get(id) ?? 0) + q)
          }
        }
      }
    }
  }
}

const cache = new Map<string, LegOdds>()
const maskOf = (s: Board) => s.dice.reduce((m, d) => m | (1 << Math.min(d.camel, BLACK)), 0)
/** 当前赛段的精确概率。同一局面会被反复问到（换地形板、提示、解说），留一小份缓存 */
export function legOdds(s: Board): LegOdds {
  const tiles = tilesOf(s.tiles), cell = encode(s.track), mask = maskOf(s)
  const key = `${cell.join()}|${tiles.join()}|${mask}|${s.crazy}`
  const known = cache.get(key)
  if (known) return known
  const out = blank()
  sweep(cell, mask, s.crazy ? 6 : 5, tiles, 1, out)
  out.hits[0] = 0
  if (cache.size > 60) cache.clear()
  cache.set(key, out)
  return out
}
/** 下一颗骰子的每种结果各自的概率分布；加权相加就是 legOdds */
export function legBranches(s: Board): Branch[] {
  const tiles = tilesOf(s.tiles), start = encode(s.track), mask = maskOf(s), left = diceLeft(s), out: Branch[] = []
  for (const d of left) for (const c of d === BLACK ? [BLACK, BLACK + 1] : [d]) for (let value = 1; value <= SIDES; value++) {
    const cell = start.slice(), branch = blank(), stop = hop(cell, c, value, tiles)
    branch.hits[stop]! += 1
    if (ended(cell, c)) { branch.finish = 1; tally(cell, 1, branch) }
    else if (s.dice.length + 1 >= LEG_ROLLS) tally(cell, 1, branch)
    else sweep(cell, mask | (1 << d), s.crazy ? 6 : 5, tiles, 1, branch)
    branch.hits[0] = 0
    out.push({ ...branch, p: 1 / left.length / SIDES / (d === BLACK ? 2 : 1) })
  }
  return out
}

export interface RaceOdds { win: number[]; lose: number[] }
/** 模拟整场比赛 rounds 次，得到每只骆驼夺冠、垫底的概率。之后赛段的地形板未知，按没有处理 */
export function raceOdds(s: Board, rounds: number, rng: () => number): RaceOdds {
  const start = encode(s.track), now = tilesOf(s.tiles), bare = new Int8Array(FINISH + 1), first = diceLeft(s), all = diceLeft({ crazy: s.crazy, dice: [] })
  const win = Array<number>(RACING).fill(0), lose = Array<number>(RACING).fill(0), bag = new Int8Array(6), cell = new Uint8Array(CAMELS), herd = s.crazy ? CAMELS : RACING
  for (let r = 0; r < rounds; r++) {
    cell.set(start)
    let tiles = now, size = first.length, rolls = LEG_ROLLS - s.dice.length
    bag.set(first)
    for (;;) {
      if (!rolls) { tiles = bare; size = all.length; rolls = LEG_ROLLS; bag.set(all) }
      const i = Math.floor(rng() * size), d = bag[i]!
      bag[i] = bag[--size]!
      rolls--
      const c = d === BLACK && rng() < 0.5 ? BLACK + 1 : d
      hop(cell, c, 1 + Math.floor(rng() * SIDES), tiles, herd)
      if (ended(cell, c)) break
    }
    let top = 0, low = 0
    for (let i = 1; i < RACING; i++) { if (cell[i]! > cell[top]!) top = i; if (cell[i]! < cell[low]!) low = i }
    win[top]!++
    lose[low]!++
  }
  return { win: win.map((n) => n / rounds), lose: lose.map((n) => n / rounds) }
}
