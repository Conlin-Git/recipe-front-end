/** 拼布艺术的规则：状态、合法性与每一步的结算。纯函数，引擎、AI、界面、解说共用。 */
import { rngFrom, randInt, shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { fullSquare, moveTo, neighbors, orient, placements, type Cell } from '../shared/polyomino'
import { CELLS, END, HOLE_COST, INCOME_AT, LEATHER, LEATHER_AT, PATCHES, SIZE, SQUARE, SQUARE_BONUS, START_BUTTONS, TINY } from './data'

/** 缝在被子上的一块布；皮补丁的 id 是 LEATHER */
export interface Sewn { id: number; turn: number; flipped: boolean; row: number; col: number }
export interface PwPlayer {
  rushed?: boolean
  /** 时间轨位置，0 起步，END 为终点 */
  at: number
  buttons: number
  sewn: Sewn[]
}
export interface PwState {
  rebate?: number
  quick?: boolean
  /** 圆环上还没被买走的布。中立指示物永远停在第 0 块前面，所以前 3 块就是可选的 */
  ring: number[]
  players: PwPlayer[]
  /** 最后移动的人：同格时他叠在上面，由他先动 */
  top: Seat
  /** 时间轨上还没被拿走的皮补丁位置 */
  leathers: number[]
  /** 拿到皮补丁、必须马上放下的人 */
  holding: Seat | null
  /** 第一个填满 7×7 的人 */
  square: Seat | null
  /** 第一个到终点的人，平分时他胜 */
  first: Seat | null
}
export type PwAction =
  | { type: 'advance' }
  | { type: 'buy'; pick: number; turn: number; flipped: boolean; row: number; col: number; quick?: boolean }
  | { type: 'leather'; row: number; col: number }

/** 皮补丁的形状。固定同一个数组，界面靠引用是否变化来判断换没换布 */
const SINGLE: readonly Cell[] = [[0, 0]]
export const cellsOf = (id: number): readonly Cell[] => (id === LEATHER ? SINGLE : PATCHES[id]!.cells)
export const sewnCells = (p: Sewn): Cell[] => moveTo(orient(cellsOf(p.id), p), p.row, p.col)
/** 81 格被子，true 表示已经盖住 */
export function gridOf(player: PwPlayer): boolean[] {
  const grid = Array<boolean>(CELLS).fill(false)
  for (const p of player.sewn) for (const [r, c] of sewnCells(p)) grid[r * SIZE + c] = true
  return grid
}
export const emptyOf = (player: PwPlayer) => player.sewn.reduce((n, p) => n - cellsOf(p.id).length, CELLS)
/** 每次到收入点能领的纽扣 */
export const incomeOf = (player: PwPlayer) => player.sewn.reduce((n, p) => n + (p.id === LEATHER ? 0 : PATCHES[p.id]!.income), 0)
export const scoreOf = (s: PwState, seat: Seat) => { const p = s.players[seat]!; return p.buttons - emptyOf(p) * HOLE_COST + (s.square === seat ? SQUARE_BONUS : 0) }

export function init(seed: number, options: Record<string, unknown> = {}): PwState {
  const rng = rngFrom(seed)
  const mixed = shuffle(rng, PATCHES.map((p) => p.id))
  const after = mixed.indexOf(TINY) + 1
  return {
    ...(options.extVersion === 1 && (options.xSeamRebate === 1 || options.xSeamRebate === 2) ? { rebate: options.xSeamRebate } : {}),
    ...(options.extVersion === 1 && options.xQuickStitch === true ? { quick: true } : {}),
    ring: [...mixed.slice(after), ...mixed.slice(0, after)],
    players: [0, 1].map(() => ({ at: 0, buttons: START_BUTTONS, sewn: [] })),
    top: randInt(rng, 2),
    leathers: [...LEATHER_AT],
    holding: null, square: null, first: null,
  }
}
/** 落后的人行动；同格时后到的人先动；拿到皮补丁的人先把它放下 */
export function turnOf(s: PwState): Seat | null {
  if (s.holding !== null) return s.holding
  const [a, b] = [s.players[0]!.at, s.players[1]!.at]
  if (a >= END && b >= END) return null
  return a === b ? s.top : a < b ? 0 : 1
}
/** 指示物前方可以选的布，最多 3 块 */
export const offers = (s: PwState) => s.ring.slice(0, 3)
/** 前进会走几格：停到对手前面一格，不超过终点 */
export const advanceBy = (s: PwState, seat: Seat) => Math.min(END, s.players[1 - seat]!.at + 1) - s.players[seat]!.at
/** 从 from 走 steps 格会停在哪，途中经过哪些收入点、谁都没拿过的皮补丁 */
export function walk(s: PwState, from: number, steps: number) {
  const to = Math.min(END, from + steps)
  const passed = (at: number) => at > from && at <= to
  return { to, incomes: INCOME_AT.filter(passed), leathers: s.leathers.filter(passed) }
}
export function canFit(grid: readonly boolean[], id: number): boolean {
  return placements(cellsOf(id), SIZE, SIZE, (r, c) => !grid[r * SIZE + c]).length > 0
}
/** 这块布现在为什么买不了；能买返回 null */
export function buyReason(s: PwState, seat: Seat, pick: number, grid = gridOf(s.players[seat]!)): string | null {
  const id = offers(s)[pick]
  if (id === undefined) return '只能选指示物前面的三块布'
  const lack = PATCHES[id]!.price - s.players[seat]!.buttons
  if (lack > 0) return `纽扣不够，还差 ${lack} 枚`
  return canFit(grid, id) ? null : '被子上没有放得下它的位置'
}
const inside = ([r, c]: Cell) => r >= 0 && c >= 0 && r < SIZE && c < SIZE
export function seam(s: PwState, seat: Seat, piece: Sewn) {
  const edge = new Set(sewnCells(piece).flatMap(c => neighbors(c)).filter(inside).map(([r,c]) => r * SIZE + c))
  const count = s.players[seat]!.sewn.filter(old => old.id !== LEATHER && sewnCells(old).some(([r,c]) => edge.has(r * SIZE + c))).length
  return { count, refund: count >= 2 ? Math.min(s.rebate ?? 0, PATCHES[piece.id]!.price) : 0 }
}
export function canRush(s: PwState, seat: Seat, id: number) {
  const patch = PATCHES[id], player = s.players[seat]!
  return !!(s.quick && patch && !player.rushed && patch.time >= 2 && player.buttons >= patch.price + 2)
}
export function placeReason(grid: readonly boolean[], cells: readonly Cell[]): string | null {
  if (!cells.every(inside)) return '有一部分伸到被子外面了'
  return cells.some(([r, c]) => grid[r * SIZE + c]) ? '和已经缝好的布重叠了' : null
}

const isInt = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= low && v <= high
export function validate(s: PwState, seat: Seat, action: PwAction): string | null {
  const turn = turnOf(s)
  if (turn === null) return '对局已经结束'
  if (seat !== turn) return '还没轮到你'
  if (!action || typeof action !== 'object' || Array.isArray(action)) return '动作格式不正确'
  if (s.holding !== null) {
    if (action.type !== 'leather') return '先把皮补丁放到被子上'
    if (!isInt(action.row, 0, SIZE - 1) || !isInt(action.col, 0, SIZE - 1)) return '皮补丁要放在被子里的一格'
    return gridOf(s.players[seat]!)[action.row * SIZE + action.col] ? '这一格已经盖住了' : null
  }
  if (action.type === 'advance') return null
  if (action.type === 'leather') return '现在没有皮补丁要放'
  if (action.type !== 'buy') return '不认识的动作'
  if (!isInt(action.pick, 0, 2)) return '只能选指示物前面的三块布'
  if (action.quick !== undefined && (typeof action.quick !== 'boolean' || (action.quick && !canRush(s, seat, s.ring[action.pick]!)))) return '赶工每人一次，须有额外两枚纽扣，布的时间至少两格'
  if (!isInt(action.turn, 0, 3) || typeof action.flipped !== 'boolean') return '布的朝向不正确'
  if (!isInt(action.row, 0, SIZE - 1) || !isInt(action.col, 0, SIZE - 1)) return '布要放在被子里面'
  const grid = gridOf(s.players[seat]!)
  return buyReason(s, seat, action.pick, grid) ?? placeReason(grid, sewnCells({ ...action, id: s.ring[action.pick]! }))
}

type Draft = { state: PwState; events: GameEvent[] }
/** 换掉一位玩家的部分字段，其余共用，不改入参 */
const patch = (s: PwState, seat: Seat, change: Partial<PwPlayer>): PwState => ({ ...s, players: s.players.map((p, i) => (i === seat ? { ...p, ...change } : p)) })

/** 缝上一块布，顺便看是不是第一个填满 7×7 */
function sew(d: Draft, seat: Seat, piece: Sewn) {
  d.state = patch(d.state, seat, { sewn: [...d.state.players[seat]!.sewn, piece] })
  if (d.state.square !== null) return
  const grid = gridOf(d.state.players[seat]!)
  const found = fullSquare((r, c) => grid[r * SIZE + c]!, SIZE, SIZE, SQUARE)
  if (!found) return
  d.state = { ...d.state, square: seat }
  d.events.push({ type: 'square', seat, row: found[0], col: found[1], bonus: SQUARE_BONUS })
}
/** 在时间轨上走 steps 格，沿途领收入、拿皮补丁 */
function move(d: Draft, seat: Seat, steps: number) {
  const from = d.state.players[seat]!.at
  const { to, incomes, leathers } = walk(d.state, from, steps)
  d.state = { ...patch(d.state, seat, { at: to }), top: seat }
  d.events.push({ type: 'move', seat, from, to })
  const income = incomeOf(d.state.players[seat]!)
  for (const at of incomes) {
    d.state = patch(d.state, seat, { buttons: d.state.players[seat]!.buttons + income })
    d.events.push({ type: 'income', seat, at, amount: income })
  }
  // 一次最多走 6 格、相邻两块皮补丁正好隔 6 格，而对手走过的都已被拿走，所以一步最多拿到一块
  for (const at of leathers) {
    d.state = { ...d.state, leathers: d.state.leathers.filter((x) => x !== at) }
    const room = emptyOf(d.state.players[seat]!) > 0
    if (room) d.state = { ...d.state, holding: seat }
    d.events.push({ type: 'leather', seat, at, wasted: !room })
  }
  if (to === END && d.state.first === null) d.state = { ...d.state, first: seat }
  if (to === END) d.events.push({ type: 'finish', seat, first: d.state.first === seat })
}
export function reduce(s: PwState, seat: Seat, action: PwAction): Draft {
  const d: Draft = { state: s, events: [] }
  const me = s.players[seat]!
  if (action.type === 'leather') {
    const piece = { id: LEATHER, turn: 0, flipped: false, row: action.row, col: action.col }
    d.state = { ...s, holding: null }
    d.events.push({ type: 'patch', seat, row: action.row, col: action.col })
    sew(d, seat, piece)
  } else if (action.type === 'advance') {
    const steps = advanceBy(s, seat)
    d.state = patch(s, seat, { buttons: me.buttons + steps })
    d.events.push({ type: 'advance', seat, steps })
    move(d, seat, steps)
  } else {
    const id = s.ring[action.pick]!, { price, time } = PATCHES[id]!
    const piece: Sewn = { id, turn: action.turn, flipped: action.flipped, row: action.row, col: action.col }
    const refund = s.rebate ? seam(s, seat, piece).refund : 0
    const cost = price + (action.quick ? 2 : 0)
    // 指示物移到被买走那块的位置：跳过的布排到队尾
    d.state = { ...patch(s, seat, { buttons: me.buttons - cost + refund, ...(action.quick ? { rushed: true } : {}) }), ring: [...s.ring.slice(action.pick + 1), ...s.ring.slice(0, action.pick)] }
    d.events.push({ type: 'buy', seat, id, price: cost, piece, ...(refund ? { refund } : {}), ...(action.quick ? { quick: true } : {}) })
    sew(d, seat, piece)
    move(d, seat, time - Number(!!action.quick))
  }
  return d
}
