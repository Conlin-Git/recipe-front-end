/** 骆驼大赛的状态、动作与规则函数。只含纯逻辑，AI、界面、解说共用。 */
import type { Seat } from '../core/types'

/** 参赛骆驼 0–4：红黄绿蓝白；疯狂骆驼 5 黑、6 白，逆行且不计名次 */
export const RACERS = [0, 1, 2, 3, 4] as const
export const BLACK = 5
export const PALE = 6
export const CAMEL_NAMES = ['红', '黄', '绿', '蓝', '白', '疯狂黑', '疯狂白'] as const
export const nameOfCamel = (camel: number) => `${CAMEL_NAMES[camel] ?? ''}骆驼`
/** 赛道 1–16 格；17 表示已越过终点 */
export const SPACES = 16
export const FINISH = 17
/** 每赛段掷出 5 颗骰子就结束；加了灰骰子共 6 颗，会剩 1 颗没掷 */
export const LEG_ROLLS = 5
export const SIDES = 3
/** 赛段押注票，从上往下拿；带疯狂骆驼的第二版每色多一张 2 */
const TICKETS = [5, 3, 2]
const CRAZY_TICKETS = [5, 3, 2, 2]
export const ticketsOf = (s: Pick<CamelState, 'crazy'>): readonly number[] => (s.crazy ? CRAZY_TICKETS : TICKETS)
/** 终局押注按先后给的奖金，第 5 位起都是 1 */
export const PRIZES = [8, 5, 3, 2, 1] as const
export const START_COINS = 3

/** 地形板：绿洲让骆驼顺着自己的方向再走 1 格，沙漠让它退 1 格 */
export type TileKind = 1 | -1
export type Pile = 'win' | 'lose'
export interface Tile { at: number; kind: TileKind }
export interface Ticket { camel: number; value: number }
/** 终局押注：camel 对别人是 null；delta 在终局结算后才有 */
export interface FinalBet { seat: Seat; camel: number | null; delta: number | null }
/** 各来源的名义收支；waived 是金币扣到 0 后免掉的部分，全部相加等于现有金币 */
export interface Ledger { pyramid: number; leg: number; tile: number; win: number; lose: number; waived: number }
export interface Player { coins: number; bets: Ticket[]; ledger: Ledger }
export interface TicketResult { bonus?: boolean; seat: Seat; camel: number; value: number; delta: number; coins: number }
export interface LegReport { leg: number; first: number; second: number; items: TicketResult[]; coins: number[] }
export interface CamelState {
  /** 观测站为 0 时本段不再给奖，缺省表示房规关闭。 */
  station?: number
  exclusive?: number
  crazy: boolean
  /** track[格号]：格里的骆驼，从下到上；17 是终点之后，0 是被疯狂骆驼逆行带过终点线，算最落后 */
  track: number[][]
  /** 按座位放，每人最多一块 */
  tiles: Array<Tile | null>
  /** 本赛段已掷出的骰子；灰骰子记成掷出的颜色，按例外换另一只走时 mover 是它 */
  dice: Array<{ camel: number; value: number; mover?: number }>
  players: Player[]
  finals: Record<Pile, FinalBet[]>
  turn: Seat
  leg: number
  /** 连续只动地形板的次数，用来防止全场一直挪板子、比赛不往前走 */
  idle: number
  /** 上一步留下的演出，只用来给 AI 留出手间隔 */
  fresh: 'roll' | 'leg' | null
  /** 上一赛段的结算，供界面回看 */
  last: LegReport | null
  over: boolean
}
export interface CamelOptions { crazy: boolean; [key: string]: unknown }
export type CamelAction =
  | { type: 'roll' }
  | { type: 'bet'; camel: number }
  | { type: 'tile'; at: number; kind: TileKind }
  | { type: 'final'; camel: number; pile: Pile }

export const isCrazy = (camel: number) => camel >= BLACK
/** 每只骆驼的位置压成 格号 × 8 + 层数：推算胜率用，一次比较就知道谁压着谁。没参赛的疯狂骆驼停在 0 号格，不影响任何计算 */
export function encode(track: number[][]): Uint8Array {
  const cell = new Uint8Array(PALE + 1)
  track.forEach((stack, at) => stack.forEach((c, i) => { cell[c] = (at << 3) + i }))
  return cell
}
/**
 * 灰骰子不看颜色、必须动的那只疯狂骆驼；没有这种情形返回 null，按颜色走。cell 是 encode 的结果。
 * 先看叠罗汉：一只直接压着另一只，动上面那只；再看是不是只有一只驮着参赛骆驼，是就动它。
 */
export function mustMove(cell: ArrayLike<number>): number | null {
  const black = cell[BLACK]!, pale = cell[PALE]!
  // 一格最多 7 层，编号差 1 只可能是同一格里紧挨着的两层
  if (black - pale === 1) return BLACK
  if (pale - black === 1) return PALE
  let onBlack = false, onPale = false
  for (let i = 0; i < BLACK; i++) {
    const v = cell[i]!
    if (v > black && v >> 3 === black >> 3) onBlack = true
    if (v > pale && v >> 3 === pale >> 3) onPale = true
  }
  return onBlack === onPale ? null : onBlack ? BLACK : PALE
}
/** 还没掷出的骰子：0–4 是参赛骆驼，BLACK 代表黑白共用的灰骰子 */
export function diceLeft(s: Pick<CamelState, 'crazy' | 'dice'>): number[] {
  const rolled = new Set(s.dice.map((d) => Math.min(d.camel, BLACK)))
  return [...RACERS, ...(s.crazy ? [BLACK] : [])].filter((d) => !rolled.has(d))
}
export const spaceOf = (track: number[][], camel: number) => track.findIndex((stack) => stack.includes(camel))
/** 参赛骆驼的名次，第一名在前：走得更远的领先，同格时靠上的领先 */
export function ranking(track: number[][]): number[] {
  const order: number[] = []
  for (let at = track.length - 1; at >= 0; at--) for (let i = track[at]!.length - 1; i >= 0; i--) if (!isCrazy(track[at]![i]!)) order.push(track[at]![i]!)
  return order
}

/** 有骆驼越过终点线，比赛立即结束；疯狂骆驼逆行越线也算 */
export const crossed = (track: number[][]) => !!(track[FINISH]!.length || track[0]!.length)

/** 把一叠骆驼整体搬到某格：默认放最上面，under 时垫到最下面 */
export function relocate(track: number[][], unit: number[], to: number, under = false): number[][] {
  const next = track.map((stack) => stack.filter((c) => !unit.includes(c)))
  next[to] = under ? [...unit, ...next[to]!] : [...next[to]!, ...unit]
  return next
}
export interface Move {
  track: number[][]
  /** 一起走的骆驼，从下到上 */
  unit: number[]
  from: number
  /** 骰子点数走到的格 */
  stop: number
  /** 踩到地形板之后的最终位置 */
  to: number
  /** 踩到的地形板是谁的 */
  owner: Seat | null
}
/** 一只骆驼按点数移动：背着上面的骆驼一起走，踩到地形板再进或退一格 */
export function advance(track: number[][], tiles: Array<Tile | null>, camel: number, value: number): Move {
  const from = spaceOf(track, camel), dir = isCrazy(camel) ? -1 : 1
  const unit = track[from]!.slice(track[from]!.indexOf(camel))
  // 参赛骆驼越线后都记在 17，疯狂骆驼逆行越线后都记在 0
  const stop = Math.max(0, Math.min(FINISH, from + dir * value))
  const owner = tiles.findIndex((t) => t?.at === stop)
  if (owner < 0) return { track: relocate(track, unit, stop), unit, from, stop, to: stop, owner: null }
  const { kind } = tiles[owner]!, to = stop + dir * kind
  return { track: relocate(track, unit, to, kind < 0), unit, from, stop, to, owner }
}

/** 某种颜色的押注票已经被拿走几张 */
export function nextStation(track: number[][]) {
  const at = spaceOf(track, ranking(track)[0]!) + 2
  return at <= SPACES ? at : 0
}
export const holders = (s: CamelState, camel: number) => s.players.flatMap((p, i) => p.bets.some(t => t.camel === camel) ? [i] : [])
export const takenOf = (s: Pick<CamelState, 'players'>, camel: number) => s.players.reduce((n, p) => n + p.bets.filter((b) => b.camel === camel).length, 0)
/** 某种颜色下一张票的面额，拿光了是 null */
export const nextTicket = (s: Pick<CamelState, 'players' | 'crazy'>, camel: number): number | null => ticketsOf(s)[takenOf(s, camel)] ?? null
/** 赛段结束时一张票的收支 */
export const ticketDelta = (t: Ticket, first: number, second: number) => (t.camel === first ? t.value : t.camel === second ? 1 : -1)
/** 终局押注的收支：押对的按先后拿 8 / 5 / 3 / 2 / 1，押错扣 1 */
export function finalDeltas(bets: FinalBet[], answer: number): number[] {
  let hit = 0
  return bets.map((b) => (b.camel === answer ? PRIZES[Math.min(hit++, PRIZES.length - 1)]! : -1))
}
/** 这位玩家还能用来做终局押注的颜色。看别人时颜色未知，只能算出剩几张 */
export function finalHand(s: CamelState, seat: Seat): number[] {
  const used = [...s.finals.win, ...s.finals.lose].filter((b) => b.seat === seat).map((b) => b.camel)
  return RACERS.filter((c) => !used.includes(c))
}

/** 这一格为什么不能放我的地形板；可以放返回 null */
export function tileReason(s: CamelState, seat: Seat, at: number): string | null {
  if (s.idle >= s.players.length) return '大家已经连着一圈只动地形板，这回合请选别的'
  if (at === 1) return '第 1 格不能放地形板'
  if (s.track[at]!.length) return '有骆驼的格子不能放'
  for (const [owner, tile] of s.tiles.entries()) {
    if (!tile || owner === seat) continue
    if (tile.at === at) return '这里已经有别人的地形板'
    if (Math.abs(tile.at - at) === 1) return '不能紧挨着别人的地形板'
  }
  return null
}
