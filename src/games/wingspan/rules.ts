/**
 * 规则核心。所有改动都作用在传入的草稿上（引擎的 reduce 先克隆再调用，AI 推演直接在自己的副本上跑）。
 *
 * 一次行动拆成一串 tasks 依次执行；遇到要玩家决定的地方就写进 wait 停下，玩家选完接着跑。
 * wait 永远说明「谁、因为哪只鸟、要选什么」，除了弃牌和选奖励卡，都可以用 pass 放弃，所以不会卡住。
 */
import { shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { openPicks, type Picks } from '../shared/simultaneous'
import {
  ANY, birdOf, BONUSES, COLS, DICE, EGG_COST, EITHER, GOAL_POINTS, GOALS, HAND, KINDS, ROUNDS, TIERS, TRAY, TURNS,
  type Bird, type Goal, type Nest, type Op, type Then, type When,
} from './data'

/** 一只在栖息地里的鸟 */
export interface Perch { card: number; eggs: number; tucked: number; stored: number; /** 粉色技能这一轮用过了 */ used: boolean }
export interface Side {
  flights?: number
  food: number[]
  /** 别人的手牌、奖励卡在脱敏后全部是 0，只剩张数 */
  hand: number[]
  bonus: number[]
  /** 开局或「抽奖励卡」时待选的奖励卡 */
  offer: number[]
  rows: Perch[][]
  /** 已结算各轮的目标得分 */
  goals: number[]
  left: number
}
export interface At { row: number; col: number }
export type Wait =
  | { kind: 'dice'; seat: Seat; at: At | null; left: number; only: number[] | null; stash: boolean }
  | { kind: 'food'; seat: Seat; at: At; from: number[] }
  | { kind: 'eggs'; seat: Seat; at: At | null; left: number; nest: Nest | null }
  | { kind: 'cards'; seat: Seat; at: At | null; left: number }
  | { kind: 'tuck'; seat: Seat; at: At; left: number; then: Then }
  | { kind: 'drop'; seat: Seat; at: At; left: number }
  | { kind: 'spend'; seat: Seat; at: At; get: 'dice' | 'cards'; n: number }
  | { kind: 'use'; seat: Seat; at: At; op: Op }
  | { kind: 'echo'; seat: Seat; at: At; cols: number[] }
  | { kind: 'bonus'; seat: Seat; at: At }
  | { kind: 'again'; seat: Seat; at: At; row: number }
type Task =
  | { t: 'base'; row: number }
  | { t: 'bird'; row: number; col: number }
  | { t: 'op'; seat: Seat; at: At; op: Op }
  | { t: 'end' }
export interface WingOptions { goals: 'rank' | 'count' | 'average'; extVersion?: number; xFlockSupply?: boolean; xReverseFlight?: number }
export interface WingState {
  supplyRow?: number
  options: WingOptions
  sides: Side[]
  deck: number[]
  discard: number[]
  /** 3 张明牌，0 是空位 */
  tray: number[]
  /** 骰塔里剩下的骰面 */
  tower: number[]
  bonusDeck: number[]
  goals: number[]
  /** 已结算各轮：每个座位的数量 */
  counts: number[][]
  round: number
  first: Seat
  turn: Seat
  phase: 'open' | 'play' | 'over'
  picks: Picks<Opening>
  tasks: Task[]
  wait: Wait | null
  /** 正在激活哪只鸟，界面据此摆行动标记 */
  spot: At | null
  /** 本次行动做过的、能触发别人粉色技能的事 */
  did: When[]
}
export interface Opening { birds: number[]; foods: number[]; bonus: number }
export type WingAction =
  | { type: 'keep'; birds: number[]; foods: number[]; bonus: number }
  | { type: 'play'; card: number; row: number; food: number[]; eggs: number[]; supply?: number }
  /** 激活一排；skip 是这次不用的棕色技能所在列 */
  | { type: 'act'; row: number; skip: number[]; reverseEgg?: number }
  | { type: 'dice'; take: Array<{ die: number; food: number }> }
  | { type: 'reroll' }
  | { type: 'food'; food: number }
  | { type: 'eggs'; at: number[] }
  /** 0–2 是明牌，3 是牌堆 */
  | { type: 'card'; from: number }
  /** 垫卡或弃牌 */
  | { type: 'cards'; cards: number[] }
  | { type: 'spend'; at: number }
  | { type: 'use' }
  | { type: 'echo'; col: number }
  | { type: 'bonus'; card: number }
  | { type: 'pass' }
type Rng = () => number

export const slotOf = (row: number, col: number) => row * COLS + col
export const atOf = (slot: number): At => ({ row: Math.floor(slot / COLS), col: slot % COLS })
export const perchAt = (side: Side, slot: number): Perch | null => side.rows[Math.floor(slot / COLS)]?.[slot % COLS] ?? null
export const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)
export const perches = (side: Side) => side.rows.flat()
export const roomOf = (p: Perch) => birdOf(p.card).eggs - p.eggs
export const fits = (b: Bird, nest: Nest | null) => nest === null || b.nest === nest || b.nest === 'star'
export const tierOf = (row: number, birds: number) => TIERS[row]![Math.min(birds, TIERS[row]!.length - 1)]!

export function clone(s: WingState): WingState {
  return {
    ...s,
    sides: s.sides.map((p) => ({ ...p, food: [...p.food], hand: [...p.hand], bonus: [...p.bonus], offer: [...p.offer], goals: [...p.goals], rows: p.rows.map((r) => r.map((x) => ({ ...x }))) })),
    deck: [...s.deck], discard: [...s.discard], tray: [...s.tray], tower: [...s.tower], bonusDeck: [...s.bonusDeck], counts: [...s.counts], tasks: [...s.tasks], did: [...s.did],
  }
}

// ---------------- 计分 ----------------
export function goalCount(side: Side, goal: Goal): number {
  switch (goal.kind) {
    case 'nest': return perches(side).filter((p) => p.eggs && fits(birdOf(p.card), goal.nest)).length
    case 'birds': return side.rows[goal.row]!.length
    case 'rowEggs': return sum(side.rows[goal.row]!.map((p) => p.eggs))
    case 'sets': return Math.min(...side.rows.map((r) => sum(r.map((p) => p.eggs))))
    case 'store': return sum(perches(side).map((p) => p.stored + p.tucked))
    case 'line': return Math.max(...side.rows.map((r) => r.length))
    case 'small': return perches(side).filter((p) => birdOf(p.card).span <= 40).length
    case 'large': return perches(side).filter((p) => birdOf(p.card).span >= 100).length
    case 'full': return perches(side).filter((p) => roomOf(p) === 0).length
  }
}
/**
 * 名次得分：并列的人都拿这个名次的分，后面的名次空出来（两人并列第一，下一位算第三）。数量为 0 不得分。
 * 计数房规：每达成 1 个得 1 分，最多 5 分，不比名次。
 */
export function goalPoints(round: number, counts: number[], mode: WingOptions['goals'] = 'rank'): number[] {
  if (mode === 'count') return counts.map((n) => Math.min(5, n))
  const awards = GOAL_POINTS[round]!
  return counts.map(n => {
    if (!n) return 0
    const first = counts.filter(x => x > n).length
    if (mode !== 'average') return awards[first] ?? 0
    const tied = counts.filter(x => x === n).length
    return Math.floor(sum(awards.slice(first, first + tied)) / tied)
  })
}
/** 一张奖励卡现在达成了几个 */
export function bonusCount(side: Side, id: number): number {
  const b = BONUSES[id - 1]!.bonus, all = perches(side)
  const birds = (ok: (x: Bird) => boolean) => all.filter((p) => ok(birdOf(p.card))).length
  switch (b.kind) {
    case 'span': return birds((x) => x.span >= b.min && x.span <= b.max)
    case 'nest': return birds((x) => fits(x, b.nest))
    case 'full': return all.filter((p) => roomOf(p) === 0).length
    case 'least': return Math.min(...side.rows.map((r) => r.length))
    case 'stored': return all.filter((p) => p.stored || p.tucked).length
    case 'meal': return birds((x) => x.cost.length >= b.min)
    case 'homes': return birds((x) => x.homes.length > 1)
    case 'hand': return side.hand.length
    case 'line': return side.rows.filter((r) => r.length >= COLS - 1).length
    case 'fine': return birds((x) => x.points >= b.min)
  }
}
export const bonusPoints = (side: Side, id: number) => (id > 0 ? bonusCount(side, id) * BONUSES[id - 1]!.each : 0)
export interface Tally { birds: number; bonus: number; goals: number; eggs: number; stored: number; tucked: number; total: number }
export function tally(side: Side): Tally {
  const all = perches(side)
  const t = {
    birds: sum(all.map((p) => birdOf(p.card).points)), bonus: sum(side.bonus.map((id) => bonusPoints(side, id))), goals: sum(side.goals),
    eggs: sum(all.map((p) => p.eggs)), stored: sum(all.map((p) => p.stored)), tucked: sum(all.map((p) => p.tucked)),
  }
  return { ...t, total: t.birds + t.bonus + t.goals + t.eggs + t.stored + t.tucked }
}

// ---------------- 打出鸟：费用 ----------------
/**
 * 食物付得对不对：对得上的直接抵，对不上的每 2 个任意食物顶 1 个；不能多付。
 * 返回还差几个（正数）、多付几个（负数），刚好为 0。
 */
export function owed(cost: number[], paid: number[]): number {
  const need = [0, 0, 0, 0, 0]
  let any = 0
  for (const f of cost) if (f === ANY) any++; else need[f]!++
  let short = 0, extra = 0
  for (let f = 0; f < 5; f++) { short += Math.max(0, need[f]! - paid[f]!); extra += Math.max(0, paid[f]! - need[f]!) }
  return any + short * 2 - extra
}
/** 最省的付法：先用对得上的，缺的用手里最多的食物 2 换 1。付不起返回 null。value 越小的食物越先被拿去顶替 */
export function cheapest(cost: number[], have: number[], value?: number[]): number[] | null {
  const pay = [0, 0, 0, 0, 0], left = [...have]
  let extra = 0
  for (const f of cost) {
    if (f === ANY) extra++
    else if (left[f]) { left[f]!--; pay[f]!++ } else extra += 2
  }
  while (extra--) {
    let best = -1
    for (let f = 0; f < 5; f++) if (left[f] && (best < 0 || (value ? value[f]! < value[best]! : left[f]! > left[best]!))) best = f
    if (best < 0) return null
    left[best]!--
    pay[best]!++
  }
  return pay
}
/** 还差几份食物，2 换 1 之后仍不够才算差 */
export function lacking(cost: number[], have: number[]): number {
  const left = [...have]
  let miss = 0, any = 0
  for (const f of cost) if (f === ANY) any++; else if (left[f]) left[f]!--; else miss++
  const spare = sum(left)
  const free = Math.max(0, spare - any)
  return Math.max(0, any - spare) + Math.max(0, miss - Math.floor(free / 2))
}
/** 默认从蛋最多的鸟上取蛋；优先不拆满窝以外的 */
export function pickEggs(side: Side, n: number): number[] | null {
  const stock = side.rows.flatMap((r, row) => r.map((p, col) => ({ slot: slotOf(row, col), eggs: p.eggs })))
  const out: number[] = []
  while (out.length < n) {
    const top = stock.reduce<(typeof stock)[number] | null>((a, b) => (b.eggs > (a?.eggs ?? 0) ? b : a), null)
    if (!top) return null
    top.eggs--
    out.push(top.slot)
  }
  return out
}
export const eggsOf = (side: Side) => sum(perches(side).map((p) => p.eggs))
/** 打不出的原因；能打返回 null。不检查具体付法 */
export function playProblem(side: Side, card: number, row: number): string | null {
  const b = birdOf(card), n = side.rows[row]!.length
  if (!b.homes.includes(row)) return '不住在这里'
  if (n >= COLS) return '这一排满了'
  const eggs = EGG_COST[n]! - eggsOf(side)
  if (eggs > 0) return `差 ${eggs} 颗蛋`
  const food = lacking(b.cost, side.food)
  return food ? `差 ${food} 个食物` : null
}
export const canPlay = (side: Side, card: number) => birdOf(card).homes.some((row) => !playProblem(side, card, row))

// ---------------- 骰塔 ----------------
export const facesOf = (face: number): number[] => (face === EITHER ? [0, 1] : [face])
export const offers = (face: number, only: number[] | null) => facesOf(face).filter((f) => !only || only.includes(f))
export const sameFaces = (s: WingState) => s.tower.length > 0 && s.tower.every((f) => f === s.tower[0])
/** 骰塔里有拿得了的骰子，或者剩下的全都一样、可以先重掷再看 */
const reachable = (s: WingState, only: number[] | null) => sameFaces(s) || s.tower.some((f) => offers(f, only).length > 0)
const rollFaces = (n: number, rng: Rng) => Array.from({ length: n }, () => Math.floor(rng() * 6))
function rollTower(s: WingState, rng: Rng, ev: GameEvent[]) {
  s.tower = rollFaces(DICE, rng)
  ev.push({ type: 'roll', faces: [...s.tower] })
}
function takeDie(s: WingState, index: number, rng: Rng, ev: GameEvent[]) {
  s.tower.splice(index, 1)
  if (!s.tower.length) rollTower(s, rng, ev)
}

// ---------------- 牌堆 ----------------
/** 牌堆用完就把弃牌洗回来；两边都空返回 0 */
function pull(s: WingState, rng: Rng, ev: GameEvent[]): number {
  if (!s.deck.length && s.discard.length) {
    s.deck = shuffle(rng, s.discard)
    s.discard = []
    ev.push({ type: 'shuffle', left: s.deck.length })
  }
  return s.deck.pop() ?? 0
}
export const drawable = (s: WingState) => s.deck.length + s.discard.length
function drawTo(s: WingState, seat: Seat, n: number, rng: Rng, ev: GameEvent[]) {
  const cards: number[] = []
  while (cards.length < n) { const c = pull(s, rng, ev); if (!c) break; cards.push(c) }
  s.sides[seat]!.hand.push(...cards)
  if (cards.length) ev.push({ type: 'draw', seat, cards, from: 3 })
  return cards.length
}

// ---------------- 收获 ----------------
function gain(s: WingState, seat: Seat, foods: number[], at: At | null, ev: GameEvent[], dice?: number[]) {
  if (!foods.length) return
  for (const f of foods) s.sides[seat]!.food[f]!++
  ev.push({ type: 'food', seat, foods, at, dice: dice ?? null })
}
function layAt(s: WingState, seat: Seat, slots: number[], ev: GameEvent[]) {
  const done: number[] = []
  for (const slot of slots) { const p = perchAt(s.sides[seat]!, slot); if (p && roomOf(p) > 0) { p.eggs++; done.push(slot) } }
  if (done.length) ev.push({ type: 'eggs', seat, slots: done })
}
function store(s: WingState, seat: Seat, at: At, food: number, n: number, ev: GameEvent[], die?: number) {
  if (n <= 0) return
  s.sides[seat]!.rows[at.row]![at.col]!.stored += n
  ev.push({ type: 'store', seat, at, food, n, die: die ?? null })
}
function mark(s: WingState, when: When) { if (!s.did.includes(when)) s.did.push(when) }
function tuckDeck(s: WingState, seat: Seat, at: At, n: number, rng: Rng, ev: GameEvent[]) {
  let done = 0
  while (done < n && pull(s, rng, ev)) done++
  if (!done) return
  s.sides[seat]!.rows[at.row]![at.col]!.tucked += done
  ev.push({ type: 'tuck', seat, at, n: done, from: 'deck' })
  if (seat === s.turn) mark(s, 'tuck')
}

// ---------------- 技能 ----------------
const roomFor = (side: Side, nest: Nest | null) => perches(side).some((p) => roomOf(p) > 0 && fits(birdOf(p.card), nest))
/** 没有任何收获的技能直接跳过，不打扰玩家 */
export function usable(s: WingState, seat: Seat, at: At, op: Op): boolean {
  const side = s.sides[seat]!, p = side.rows[at.row]?.[at.col]
  if (!p) return false
  switch (op.do) {
    case 'die': return reachable(s, op.only)
    case 'sweep': return reachable(s, [op.food])
    case 'egg': return roomOf(p) > 0
    case 'eggs': return roomFor(side, op.nest)
    case 'draw': return drawable(s) > 0 || (!op.deck && s.tray.some(Boolean))
    case 'sift': case 'hunt': return drawable(s) > 0
    case 'tuck': return side.hand.length > 0
    case 'flock': return drawable(s) > 0 && (op.pay === null || side.food[op.pay]! > 0)
    case 'store': return op.pay === null || side.food[op.pay]! > 0
    case 'share': return op.what === 'food' || drawable(s) > 0
    case 'trade': return eggsOf(side) > 0 && (op.get === 'dice' || drawable(s) > 0 || s.tray.some(Boolean))
    case 'echo': return echoCols(s, seat, at).length > 0
    case 'bonus': return s.bonusDeck.length > 0
    case 'again': return side.hand.some((c) => c === 0 || !playProblem(side, c, at.row))
    default: return true
  }
}
/** 可以被「重复」的鸟：同排、棕色、不是另一只重复技能，而且现在用得出来 */
export function echoCols(s: WingState, seat: Seat, at: At): number[] {
  return s.sides[seat]!.rows[at.row]!.flatMap((p, col) => {
    const b = birdOf(p.card)
    return col !== at.col && b.tint === 'brown' && b.op.do !== 'echo' && usable(s, seat, { row: at.row, col }, b.op) ? [col] : []
  })
}
/** 执行一个技能；要玩家决定时写入 wait */
function exec(s: WingState, seat: Seat, at: At, op: Op, rng: Rng, ev: GameEvent[]) {
  if (!usable(s, seat, at, op)) { ev.push({ type: 'none', seat, at }); return }
  const side = s.sides[seat]!, p = side.rows[at.row]![at.col]!
  switch (op.do) {
    case 'gain': gain(s, seat, op.foods, at, ev); break
    case 'pick': s.wait = { kind: 'food', seat, at, from: op.from }; break
    case 'die': s.wait = { kind: 'dice', seat, at, left: op.n, only: op.only, stash: op.stash }; break
    case 'sweep': {
      const dice = s.tower.flatMap((f, i) => (facesOf(f).includes(op.food) ? [i] : []))
      // 一颗都没有、但剩下的全都一样：问要不要先重掷
      if (!dice.length) { s.wait = { kind: 'use', seat, at, op }; break }
      s.tower = s.tower.filter((_, i) => !dice.includes(i))
      gain(s, seat, dice.map(() => op.food), at, ev, dice)
      if (!s.tower.length) rollTower(s, rng, ev)
      break
    }
    case 'egg': layAt(s, seat, Array<number>(Math.min(op.n, roomOf(p))).fill(slotOf(at.row, at.col)), ev); break
    case 'eggs': s.wait = { kind: 'eggs', seat, at, left: op.n, nest: op.nest }; break
    case 'brood': layAt(s, seat, side.rows.flatMap((r, row) => r.flatMap((x, col) => (fits(birdOf(x.card), op.nest) ? [slotOf(row, col)] : []))), ev); break
    case 'draw':
      if (op.deck) drawTo(s, seat, op.n, rng, ev)
      else s.wait = { kind: 'cards', seat, at, left: op.n }
      break
    case 'sift': if (drawTo(s, seat, op.n, rng, ev)) s.wait = { kind: 'drop', seat, at, left: 1 }; break
    case 'tuck': s.wait = { kind: 'tuck', seat, at, left: op.n, then: op.then }; break
    case 'flock': case 'store':
      if (op.pay !== null) s.wait = { kind: 'use', seat, at, op }
      else if (op.do === 'flock') tuckDeck(s, seat, at, op.n, rng, ev)
      else store(s, seat, at, op.food, op.n, ev)
      break
    case 'cast': {
      const faces = rollFaces(op.n, rng), hit = faces.filter((f) => facesOf(f).includes(op.food)).length
      ev.push({ type: 'cast', seat, at, faces, food: op.food, hit })
      store(s, seat, at, op.food, hit, ev)
      break
    }
    case 'hunt': {
      const card = pull(s, rng, ev), hit = birdOf(card).span < op.span
      ev.push({ type: 'hunt', seat, at, card, hit })
      if (hit) { p.tucked++; ev.push({ type: 'tuck', seat, at, n: 1, from: 'hunt' }); if (seat === s.turn) mark(s, 'tuck') } else s.discard.push(card)
      break
    }
    case 'share': s.wait = { kind: 'use', seat, at, op }; break
    case 'trade': s.wait = { kind: 'spend', seat, at, get: op.get, n: op.n }; break
    case 'echo': s.wait = { kind: 'echo', seat, at, cols: echoCols(s, seat, at) }; break
    case 'bonus': side.offer = s.bonusDeck.splice(-2); s.wait = { kind: 'bonus', seat, at }; break
    case 'again': s.wait = { kind: 'again', seat, at, row: at.row }; break
  }
}
/** 玩家对「要不要用」点了用 */
function perform(s: WingState, seat: Seat, at: At, op: Op, rng: Rng, ev: GameEvent[]) {
  const side = s.sides[seat]!
  if (op.do === 'sweep') {
    rollTower(s, rng, ev)
    exec(s, seat, at, op, rng, ev)
  } else if ((op.do === 'flock' || op.do === 'store') && op.pay !== null) {
    side.food[op.pay]!--
    ev.push({ type: 'pay', seat, foods: [op.pay] })
    if (op.do === 'flock') tuckDeck(s, seat, at, op.n, rng, ev)
    else store(s, seat, at, op.food, op.n, ev)
  } else if (op.do === 'share') {
    // 自己先拿，再按座次轮下去：牌堆只剩一两张时先到先得
    for (let i = 0; i < s.sides.length; i++) {
      const who = (seat + i) % s.sides.length, n = i ? 1 : 2
      if (op.what === 'food') gain(s, who, Array<number>(n).fill(op.food), i ? null : at, ev)
      else drawTo(s, who, n, rng, ev)
    }
  }
}

// ---------------- 任务循环 ----------------
/** 依次执行，直到要等人做决定或者没事可做 */
function run(s: WingState, rng: Rng, ev: GameEvent[]) {
  while (!s.wait && s.tasks.length && s.phase !== 'over') {
    const task = s.tasks.shift()!
    if (task.t === 'base') {
      const n = tierOf(task.row, s.sides[s.turn]!.rows[task.row]!.length)
      if (task.row === 0) s.wait = { kind: 'dice', seat: s.turn, at: null, left: n, only: null, stash: false }
      else if (task.row === 1) { if (roomFor(s.sides[s.turn]!, null)) s.wait = { kind: 'eggs', seat: s.turn, at: null, left: n, nest: null } }
      else if (drawable(s) || s.tray.some(Boolean)) s.wait = { kind: 'cards', seat: s.turn, at: null, left: n }
    } else if (task.t === 'bird') {
      const at = { row: task.row, col: task.col }
      s.spot = at
      ev.push({ type: 'power', seat: s.turn, at })
      exec(s, s.turn, at, birdOf(s.sides[s.turn]!.rows[task.row]![task.col]!.card).op, rng, ev)
    } else if (task.t === 'op') exec(s, task.seat, task.at, task.op, rng, ev)
    else endTurn(s, rng, ev)
  }
}
/** 别人的粉色技能：从下一位开始依次自动结算，每只每轮一次 */
function reactions(s: WingState, rng: Rng, ev: GameEvent[]) {
  for (let i = 1; i < s.sides.length; i++) {
    const seat = (s.turn + i) % s.sides.length
    s.sides[seat]!.rows.forEach((r, row) => r.forEach((p, col) => {
      const b = birdOf(p.card), at = { row, col }
      if (!b.when || p.used || !s.did.includes(b.when) || !usable(s, seat, at, b.op)) return
      p.used = true
      ev.push({ type: 'react', seat, at })
      exec(s, seat, at, b.op, rng, ev)
    }))
  }
}
function fillTray(s: WingState, rng: Rng, ev: GameEvent[]) {
  if (s.tray.every(Boolean)) return
  s.tray = s.tray.map((c) => c || pull(s, rng, ev))
  ev.push({ type: 'tray', cards: [...s.tray] })
}
function endTurn(s: WingState, rng: Rng, ev: GameEvent[]) {
  reactions(s, rng, ev)
  s.did = []
  s.spot = null
  fillTray(s, rng, ev)
  if (s.sides.some((p) => p.left > 0)) { do s.turn = (s.turn + 1) % s.sides.length; while (!s.sides[s.turn]!.left); return }
  // 一轮结束：目标结算、明牌重置、先手顺移
  const goal = GOALS[s.goals[s.round]!]!.goal, counts = s.sides.map((p) => goalCount(p, goal)), points = goalPoints(s.round, counts, s.options.goals)
  s.counts.push(counts)
  s.sides.forEach((p, i) => p.goals.push(points[i]!))
  ev.push({ type: 'goal', round: s.round, counts, points })
  if (s.round === ROUNDS - 1) { s.phase = 'over'; s.tasks = []; ev.push({ type: 'over' }); return }
  s.round++
  if (s.options.xFlockSupply) s.supplyRow = s.round % 3
  s.first = (s.first + 1) % s.sides.length
  s.turn = s.first
  s.discard.push(...s.tray.filter(Boolean))
  s.tray = [0, 0, 0]
  for (const p of s.sides) { p.left = TURNS[s.round]!; for (const x of perches(p)) x.used = false }
  ev.push({ type: 'round', round: s.round, first: s.first })
  fillTray(s, rng, ev)
}

// ---------------- 开局 ----------------
export function setup(n: number, options: WingOptions, rng: Rng): WingState {
  // 2 人用一副 48 张；3–4 人两副，不然半局牌就抽光了
  const deck = shuffle(rng, Array.from({ length: n > 2 ? KINDS * 2 : KINDS }, (_, i) => i + 1))
  const bonusDeck = shuffle(rng, BONUSES.map((_, i) => i + 1))
  const first = Math.floor(rng() * n)
  const sides: Side[] = Array.from({ length: n }, () => ({ ...(options.xReverseFlight ? { flights: options.xReverseFlight } : {}), food: [1, 1, 1, 1, 1], hand: deck.splice(-HAND), bonus: [], offer: bonusDeck.splice(-2), rows: [[], [], []], goals: [], left: TURNS[0]! }))
  return {
    ...(options.xFlockSupply ? { supplyRow: 0 } : {}),
    options, sides, tray: deck.splice(-TRAY), deck, discard: [], tower: rollFaces(DICE, rng), bonusDeck, goals: shuffle(rng, GOALS.map((_, i) => i)).slice(0, ROUNDS), counts: [],
    round: 0, first, turn: first, phase: 'open', picks: openPicks<Opening>(n), tasks: [], wait: null, spot: null, did: [],
  }
}
/** 全员选完：按选择留下鸟、食物和奖励卡 */
export function settleOpening(s: WingState, ev: GameEvent[]) {
  s.sides.forEach((p, seat) => {
    const pick = s.picks.value[seat]!
    s.discard.push(...p.hand.filter((c) => !pick.birds.includes(c)))
    p.hand = p.hand.filter((c) => pick.birds.includes(c))
    p.food = p.food.map((_, f) => (pick.foods.includes(f) ? 1 : 0))
    s.bonusDeck.unshift(...p.offer.filter((c) => c !== pick.bonus))
    p.bonus = [pick.bonus]
    p.offer = []
  })
  s.picks = openPicks<Opening>(s.sides.length, [])
  s.phase = 'play'
  ev.push({ type: 'begin', first: s.first })
}

// ---------------- 动作 ----------------
/** 在草稿上执行一个已经校验过的动作 */
export function apply(s: WingState, seat: Seat, a: WingAction, rng: Rng, ev: GameEvent[]) {
  const side = s.sides[seat]!, w = s.wait
  if (a.type === 'act') {
    side.left--
    s.did = [(['forage', 'lay', 'draw'] as const)[a.row]!]
    s.spot = null
    ev.push({ type: 'act', seat, row: a.row })
    const birds = side.rows[a.row]!.flatMap((p, col) => (birdOf(p.card).tint === 'brown' && !a.skip.includes(col) ? [col] : []))
    if (a.reverseEgg === undefined) birds.reverse()
    else {
      perchAt(side, a.reverseEgg)!.eggs--
      side.flights!--
      ev.push({ type: 'reverse', seat, slot: a.reverseEgg })
    }
    s.tasks = [{ t: 'base', row: a.row }, ...birds.map((col) => ({ t: 'bird' as const, row: a.row, col })), { t: 'end' }]
  } else if (a.type === 'play') {
    const b = birdOf(a.card), col = side.rows[a.row]!.length
    // 用「再打 1 只」打出时不再扣行动次数
    if (w?.kind === 'again') s.wait = null
    else { side.left--; s.did = []; s.tasks = [{ t: 'end' }] }
    side.food = side.food.map((n, f) => n - a.food[f]!)
    for (const slot of a.eggs) perchAt(side, slot)!.eggs--
    side.hand.splice(side.hand.indexOf(a.card), 1)
    side.rows[a.row]!.push({ card: a.card, eggs: 0, tucked: 0, stored: 0, used: false })
    mark(s, 'play')
    s.spot = { row: a.row, col }
    ev.push({ type: 'play', seat, card: a.card, row: a.row, col, food: a.food, eggs: a.eggs, ...(a.supply !== undefined ? { supply: a.supply } : {}) })
    if (s.supplyRow === a.row) {
      s.supplyRow = -1
      if (a.supply !== undefined) {
        side.food[a.supply]!--
        store(s, seat, s.spot, a.supply, 1, ev)
      }
    }
    if (b.tint === 'white') s.tasks.unshift({ t: 'op', seat, at: { row: a.row, col }, op: b.op })
  } else if (a.type === 'reroll') {
    rollTower(s, rng, ev)
    // 重掷后还是没有要的，又不能再掷：这个技能到此为止
    if (w?.kind === 'dice' && !reachable(s, w.only)) { s.wait = null; if (w.at) ev.push({ type: 'none', seat, at: w.at }) }
  } else if (w) {
    if (a.type === 'pass') { s.wait = null; ev.push({ type: 'pass', seat, at: w.at }) }
    else if (a.type === 'dice' && w.kind === 'dice') {
      // 一次交上来的几颗都来自眼前这一塔；拿空重掷后剩下的次数继续等
      const order = [...a.take].sort((x, y) => y.die - x.die)
      const foods = a.take.map((t) => t.food), dice = a.take.map((t) => t.die)
      if (w.stash) store(s, seat, w.at!, foods[0]!, foods.length, ev, dice[0])
      else gain(s, seat, foods, w.at, ev, dice)
      for (const t of order) takeDie(s, t.die, rng, ev)
      const left = w.left - a.take.length
      s.wait = left > 0 && reachable(s, w.only) ? { ...w, left } : null
    } else if (a.type === 'food' && w.kind === 'food') { s.wait = null; gain(s, seat, [a.food], w.at, ev) }
    else if (a.type === 'eggs') { s.wait = null; layAt(s, seat, a.at, ev) }
    else if (a.type === 'card' && w.kind === 'cards') {
      if (a.from === TRAY) drawTo(s, seat, 1, rng, ev)
      else { const card = s.tray[a.from]!; side.hand.push(card); s.tray[a.from] = 0; ev.push({ type: 'draw', seat, cards: [card], from: a.from }) }
      const left = w.left - 1
      s.wait = left > 0 && (drawable(s) || s.tray.some(Boolean)) ? { ...w, left } : null
    } else if (a.type === 'cards' && w.kind === 'tuck') {
      s.wait = null
      side.hand = side.hand.filter((c) => !a.cards.includes(c))
      side.rows[w.at.row]![w.at.col]!.tucked += a.cards.length
      mark(s, 'tuck')
      ev.push({ type: 'tuck', seat, at: w.at, n: a.cards.length, from: 'hand' })
      const n = a.cards.length
      if (w.then === 'draw') drawTo(s, seat, n, rng, ev)
      else if (w.then === 'bug') gain(s, seat, Array<number>(n).fill(0), w.at, ev)
      else layAt(s, seat, Array<number>(n).fill(slotOf(w.at.row, w.at.col)), ev)
    } else if (a.type === 'cards') {
      s.wait = null
      side.hand = side.hand.filter((c) => !a.cards.includes(c))
      s.discard.push(...a.cards)
      ev.push({ type: 'drop', seat, n: a.cards.length })
    } else if (a.type === 'spend' && w.kind === 'spend') {
      perchAt(side, a.at)!.eggs--
      ev.push({ type: 'spend', seat, slot: a.at })
      s.wait = w.get === 'dice' ? { kind: 'dice', seat, at: w.at, left: w.n, only: null, stash: false } : { kind: 'cards', seat, at: w.at, left: w.n }
    } else if (a.type === 'use' && w.kind === 'use') { s.wait = null; perform(s, seat, w.at, w.op, rng, ev) }
    else if (a.type === 'echo' && w.kind === 'echo') {
      s.wait = null
      const at = { row: w.at.row, col: a.col }
      s.spot = at
      ev.push({ type: 'power', seat, at })
      s.tasks.unshift({ t: 'op', seat, at, op: birdOf(side.rows[at.row]![at.col]!.card).op })
    } else if (a.type === 'bonus') {
      s.wait = null
      s.bonusDeck.unshift(...side.offer.filter((c) => c !== a.card))
      side.bonus.push(a.card)
      side.offer = []
      ev.push({ type: 'bonus', seat })
    }
  }
  run(s, rng, ev)
}
