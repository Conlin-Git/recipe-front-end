/** 拉密的牌、牌组判定与共用类型。纯逻辑，界面、引擎、AI 共用同一份判定。 */
import type { Seat } from '../core/types'

export interface RummiOptions { extVersion?: 1; xSoftOpen?: 0 | 24 | 27; xReserveSet?: boolean; /** 打几局 */ rounds: number; /** 每回合限时秒数，0 为不限 */ limit: number }
export type RummiAction =
  | { type: 'play'; table: number[][]; reserve?: number }
  | { type: 'draw' }
  | { type: 'pass' }
  /** 到点由房主代为提交：自动摸一张，牌池空了就过 */
  | { type: 'timeout' }
  | { type: 'ready' }
  /** 局间等太久：不等没点的人，直接开下一局 */
  | { type: 'next' }

export interface RoundRecord {
  scores: number[]
  /** 收局时各人手里剩的点数 */
  pips: number[]
  winners: Seat[]
  how: 'out' | 'stuck'
}
export interface RummiState {
  restricted?: boolean[]
  reserves?: boolean[]
  locks?: Array<{ seat: Seat; tiles: number[] }>
  options: RummiOptions
  /** rest：一局结束，等大家看完结果 */
  phase: 'play' | 'rest' | 'over'
  round: number
  /** 本局先手 */
  first: Seat
  turn: Seat
  /** 本局已经走了几个回合 */
  turns: number
  hands: number[][]
  counts: number[]
  pool: number[]
  /** 牌池剩余张数 */
  left: number
  /** 桌面牌组，组内按位置从左到右 */
  table: number[][]
  opened: boolean[]
  /** 牌池空了以后连续过了几次 */
  passes: number
  /** 各人最近一个回合新打到桌面上的牌，用来标出「刚出的」 */
  marks: number[][]
  /** 各人刚摸到的牌，只有本人看得到 */
  fresh: Array<number | null>
  /** 本回合的截止时间，不限时为 null */
  dueAt: number | null
  rounds: RoundRecord[]
  humans: boolean[]
  ready: boolean[]
  /** 局间自动开始下一局的时间，0 为一直等 */
  restUntil: number
}

// ---------------- 牌 ----------------
/** 编号 0–103：两副 × 四色 × 十三个数字；104、105 是百搭 */
export const TILES = 106
export const JOKER = 104
export const HAND = 14
export const OPEN_POINTS = 30
export const JOKER_PIPS = 30
export const COLORS = ['红', '蓝', '黑', '橙'] as const
export const isJoker = (t: number) => t >= JOKER
export const colorOf = (t: number) => Math.floor((t % 52) / 13)
export const numOf = (t: number) => (t % 13) + 1
export const tileOf = (color: number, num: number, copy = 0) => copy * 52 + color * 13 + num - 1
export const isTile = (t: unknown): t is number => Number.isInteger(t) && (t as number) >= 0 && (t as number) < TILES
export const nameOfTile = (t: number) => (isJoker(t) ? '百搭' : `${COLORS[colorOf(t)]} ${numOf(t)}`)
export const pipsOf = (t: number) => (isJoker(t) ? JOKER_PIPS : numOf(t))
export const sumPips = (list: readonly number[]) => list.reduce((sum, t) => sum + pipsOf(t), 0)

// ---------------- 牌组判定 ----------------
export interface Cell { num: number; /** 刻子里的百搭缺两种以上颜色时为 null */ color: number | null }
export interface GoodSet { ok: true; kind: 'run' | 'group'; cells: Cell[]; points: number }
export interface BadSet { ok: false; why: string }

const total = (cells: Cell[]) => cells.reduce((sum, c) => sum + c.num, 0)
/** 顺子：同色连续，至少 3 张；百搭代表的数字由它的位置决定，1 前面和 13 后面都没有牌 */
function asRun(ids: readonly number[]): GoodSet | null {
  const at = ids.findIndex((t) => !isJoker(t))
  if (ids.length < 3 || at < 0) return null
  const color = colorOf(ids[at]!), from = numOf(ids[at]!) - at
  if (from < 1 || from + ids.length - 1 > 13) return null
  if (!ids.every((t, i) => isJoker(t) || (colorOf(t) === color && numOf(t) === from + i))) return null
  const cells = ids.map((_, i) => ({ num: from + i, color }))
  return { ok: true, kind: 'run', cells, points: total(cells) }
}
/** 刻子：同数字不同颜色，3–4 张；百搭补缺的颜色 */
function asGroup(ids: readonly number[]): GoodSet | null {
  const real = ids.filter((t) => !isJoker(t))
  if (ids.length < 3 || ids.length > 4 || !real.length) return null
  const num = numOf(real[0]!), used = new Set(real.map(colorOf))
  if (used.size < real.length || !real.every((t) => numOf(t) === num)) return null
  const missing = [0, 1, 2, 3].filter((c) => !used.has(c))
  const cells = ids.map((t) => ({ num, color: isJoker(t) ? (missing.length === 1 ? missing[0]! : null) : colorOf(t) }))
  return { ok: true, kind: 'group', cells, points: total(cells) }
}
/**
 * 判定一组牌，ids 按从左到右的位置给出。
 * 只有「一张数字牌加两张百搭」会同时说得通，这时取点数高的读法，一样高算顺子。
 */
export function readSet(ids: readonly number[]): GoodSet | BadSet {
  const run = asRun(ids), group = asGroup(ids)
  if (run && group) return group.points > run.points ? group : run
  return run ?? group ?? { ok: false, why: whyBad(ids) }
}
function whyBad(ids: readonly number[]): string {
  const real = ids.filter((t) => !isJoker(t)), n = ids.length, nums = real.map(numOf), short = n < 3
  const need = `还差${n === 1 ? '两' : '一'}张`
  if (real.length < 2) return short ? need : '百搭放不下'
  const sameNum = nums.every((x) => x === nums[0]), colors = new Set(real.map(colorOf))
  if (sameNum) {
    if (colors.size < real.length) return '颜色重复'
    return short ? need : '同数字最多 4 张'
  }
  if (colors.size > 1) return '颜色、数字都不同'
  if (new Set(nums).size < nums.length) return '数字重复'
  const min = Math.min(...nums), max = Math.max(...nums), jokers = n - real.length, gaps = max - min + 1 - real.length
  // 12-13-1、13-1-2 这类首尾相接的写法单独说明
  if (min === 1 && max === 13 && gaps > jokers) return '1 不能接在 13 后面'
  if (gaps > jokers) return short && max - min === 2 ? '中间还差一张' : '中间断开了'
  if (short) return need
  if (nums.some((x, i) => i > 0 && x < nums[i - 1]!)) return '要从小到大排'
  const at = ids.findIndex((t) => !isJoker(t)), from = numOf(ids[at]!) - at
  if (from < 1) return '百搭放不到 1 前面'
  if (from + n - 1 > 13) return '百搭放不到 13 后面'
  return '百搭的位置不对'
}

/** 把一堆牌排成说得通的顺序：能成组就排成合法的，不能就按数字、颜色排好 */
export function arrange(ids: readonly number[]): number[] {
  if (readSet(ids).ok) return [...ids]
  const real = ids.filter((t) => !isJoker(t)).sort((a, b) => numOf(a) - numOf(b) || colorOf(a) - colorOf(b)), jokers = ids.filter(isJoker)
  const sorted = [...real, ...jokers]
  if (!real.length || new Set(real.map(colorOf)).size > 1) return sorted
  // 同色：百搭先补中间的空，剩下的接在后面，后面到 13 了就放前面
  const out: number[] = [real[0]!], spare = [...jokers]
  for (const t of real.slice(1)) {
    while (spare.length && numAt(out) < numOf(t) - 1) out.push(spare.shift()!)
    out.push(t)
  }
  for (const t of spare) if (numAt(out) < 13) out.push(t); else out.unshift(t)
  return readSet(out).ok || ids.length < 3 ? out : sorted
}
/** 顺子末尾那张代表几 */
function numAt(run: readonly number[]) { const at = run.findIndex((t) => !isJoker(t)); return numOf(run[at]!) - at + run.length - 1 }

/** 顺子重叠时拆开：4-5-6-7-8 里再放一张 6，变成 4-5-6 和 6-7-8。拆不成两个合法顺子返回 null */
export function splitOverlap(ids: readonly number[]): [number[], number[]] | null {
  if (ids.length < 6 || ids.some(isJoker) || new Set(ids.map(colorOf)).size > 1) return null
  const sorted = [...ids].sort((a, b) => numOf(a) - numOf(b)), at = sorted.findIndex((t, i) => i > 0 && numOf(t) === numOf(sorted[i - 1]!))
  if (at < 0) return null
  const pair: [number[], number[]] = [sorted.slice(0, at), sorted.slice(at)]
  return pair.every((x) => readSet(x).ok) ? pair : null
}

/** 从一组里拿走几张后剩下的牌：顺子从中间拿走就断成几段，刻子还是一组 */
export function takeFrom(ids: readonly number[], gone: ReadonlySet<number>): number[][] {
  const set = readSet(ids)
  if (!set.ok || set.kind === 'group') { const rest = ids.filter((t) => !gone.has(t)); return rest.length ? [rest] : [] }
  const parts: number[][] = [[]]
  for (const t of ids) if (gone.has(t)) parts.push([]); else parts.at(-1)!.push(t)
  return parts.filter((x) => x.length)
}

/** 牌组的简短叫法：「红 3-5」「3 张 7」，百搭按代表的数字写 */
export function nameOfSet(ids: readonly number[]): string {
  const set = readSet(ids)
  if (!set.ok) return ids.map(nameOfTile).join('、')
  if (set.kind === 'run') return `${COLORS[set.cells[0]!.color!]} ${set.cells[0]!.num}-${set.cells.at(-1)!.num}`
  return `${set.cells.length} 张 ${set.cells[0]!.num}`
}

// ---------------- 桌面 ----------------
const keyOf = (set: readonly number[]) => set.join(',')
/** 新桌面里从手上放下去的牌 */
export function playedTiles(before: readonly number[][], after: readonly number[][]): number[] {
  const old = new Set(before.flat())
  return after.flat().filter((t) => !old.has(t))
}
/** 新桌面里和原来不一样的牌组下标 */
export function changedSets(before: readonly number[][], after: readonly number[][]): number[] {
  const old = new Set(before.map(keyOf))
  return after.flatMap((set, i) => (old.has(keyOf(set)) ? [] : [i]))
}
/** 破冰已凑的点数：只算全部用手牌新组成的合法牌组 */
export function openingPoints(before: readonly number[][], after: readonly number[][]): number {
  const old = new Set(before.flat())
  return after.reduce((sum, ids) => { const set = readSet(ids); return sum + (set.ok && !ids.some((t) => old.has(t)) ? set.points : 0) }, 0)
}
/** 一个新桌面为什么不能提交；能提交返回 null。hand 是出牌前的手牌 */
export function tableProblem(before: readonly number[][], hand: readonly number[], opened: boolean, after: readonly number[][], minimum = OPEN_POINTS): string | null {
  const flat = after.flat(), seen = new Set(flat)
  if (seen.size < flat.length) return '同一张牌出现了两次'
  const lost = before.flat().filter((t) => !seen.has(t))
  if (lost.length) return `桌面上的牌不能收走，少了${lost.slice(0, 3).map(nameOfTile).join('、')}`
  const played = playedTiles(before, after), mine = new Set(hand), alien = played.find((t) => !mine.has(t))
  if (alien !== undefined) return `${nameOfTile(alien)}不在你手里`
  if (!played.length) return '至少要从手里打出 1 张'
  if (!opened) {
    const now = new Set(after.map(keyOf))
    if (!before.every((set) => now.has(keyOf(set)))) return '破冰前不能动桌面上已有的牌'
  }
  const bad = after.map((set) => readSet(set)).filter((x): x is BadSet => !x.ok)
  if (bad.length) return bad.length > 1 ? `有 ${bad.length} 组还不成立` : `有一组还不成立：${bad[0]!.why}`
  if (!opened) {
    const points = openingPoints(before, after)
    if (points < minimum) return `破冰要满 ${minimum} 分，还差 ${minimum - points} 分`
  }
  return null
}

export const threshold = (s: RummiState, seat: Seat) => s.opened[seat] ? 0 : s.options.xSoftOpen || OPEN_POINTS
export const canRearrange = (s: RummiState, seat: Seat) => !!s.opened[seat] && !s.restricted?.[seat]
export const lockedBy = (s: RummiState, tile: number) => s.locks?.find(lock => lock.tiles.includes(tile))?.seat
/** 先检查实体牌、破冰与整桌合法性，再校验原锁和本次新锁。 */
export function playProblem(s: RummiState, seat: Seat, table: number[][], reserve?: number) {
  const issue = tableProblem(s.table, s.hands[seat]!, canRearrange(s, seat), table, threshold(s, seat))
  if (issue) return issue
  if (s.locks?.some(lock => !table.some(set => keyOf(set) === keyOf(lock.tiles)))) return '留组在主人下回合开始前不能拆分、追加或替换'
  if (reserve !== undefined) {
    if (!s.reserves?.[seat]) return '本局没有可用的留组机会'
    if (!Number.isInteger(reserve) || !table[reserve]?.every(t => s.hands[seat]!.includes(t))) return '只能留本回合全部用手牌新建的组'
  }
  return null
}

/** 局间还在等谁：只等真人；全是 AI 时由下一局先手推进 */
export function waitingFor(s: RummiState): Seat[] {
  const humans = s.humans.flatMap((h, i) => (h ? [i] : []))
  return humans.length ? humans.filter((i) => !s.ready[i]) : [(s.first + 1) % s.humans.length]
}
export const totalsOf = (s: RummiState) => s.counts.map((_, seat) => s.rounds.reduce((sum, r) => sum + r.scores[seat]!, 0))
