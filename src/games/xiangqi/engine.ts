import { randInt, rngFrom } from '../core/rng'
import type { Difficulty, GameEngine, GameEvent, Seat } from '../core/types'
import { bestMove, considerDraw, evaluate, LEVELS } from './ai'
import { atHome, colOf, fromOf, PAWN, toOf } from './rules'
import { canCross, CELLS, checkers, inCheck, legalMoves, moved, notation, ODDS, opening, sideName, whyNot, type Board, type Odds, type Side } from './rules'

/** 已经走过的一步。taken 为 0 表示没有吃子 */
export interface Ply { from: number; to: number; piece: number; taken: number; check: boolean; text: string; signal?: number }
/** mate 将死、stale 困毙、perpetual 长将判负、repeat 三次重复、quiet 60 回合无吃子、bare 双方都无力取胜、agreed 议和 */
export type EndKind = 'mate' | 'stale' | 'resign' | 'perpetual' | 'repeat' | 'quiet' | 'bare' | 'agreed' | 'river' | 'signal'
export interface XiangqiState {
  river?: number
  palace?: boolean
  board: Board
  /** 执红的座位，先走 */
  red: Seat
  /** 红方让了什么子；以前的对局没有这一项 */
  odds?: Odds
  turn: Seat
  moves: Ply[]
  /** 连续多少步没有吃子 */
  quiet: number
  /** 正在提和、等对方答复的座位 */
  offer: Seat | null
  /** 两个座位上次提和时已经走了多少步 */
  offered: Array<number | null>
  over: { kind: EndKind; winner: Seat | null } | null
  hotseat: boolean
}
export type XiangqiAction = { type: 'move'; from: number; to: number } | { type: 'offer' } | { type: 'answer'; accept: boolean } | { type: 'resign' }
/** giver：让子时谁让，让的一方执红。hostSeat：房主坐几号，开局时由服务端写上；单机没有，当成 0 号 */
export interface XiangqiOptions { red: 'host' | 'guest' | 'random'; odds?: Odds; giver?: 'host' | 'guest'; hotseat?: boolean; hostSeat?: number; extVersion?: number; xRiverCommand?: number; xPalaceSignal?: boolean }

export function riverFiles(board: Board, side: Side) {
  return new Set(board.flatMap((piece, at) => piece === side * PAWN && !atHome(at, side) ? [colOf(at)] : [])).size
}
export function signals(moves: Ply[], side: Side) {
  return new Set(moves.flatMap(m => m.piece === side * PAWN && m.signal !== undefined ? [m.signal] : []))
}
/** 从棋谱倒查当前兵卒原位。已被吃的兵仍保留首次登台记录。 */
function signalOf(s: XiangqiState, side: Side, from: number, to: number) {
  if (!s.palace || s.board[from] !== PAWN * side || to !== (side > 0 ? 13 : 76)) return
  let at = from
  for (let i = s.moves.length - 1; i >= 0; i--) if (s.moves[i]!.to === at) at = s.moves[i]!.from
  return at
}

/** 60 回合、双方各走一步算一回合 */
export const QUIET_LIMIT = 120
/** 同一方两次提和至少隔 10 回合 */
export const OFFER_GAP = 20

export const sideAt = (s: Pick<XiangqiState, 'red'>, seat: Seat): Side => (seat === s.red ? 1 : -1)
export const seatOf = (s: Pick<XiangqiState, 'red'>, side: Side): Seat => (side > 0 ? s.red : 1 - s.red)
/** 还要等几回合才能再提和，0 表示现在就能提 */
export function offerWait(s: XiangqiState, seat: Seat): number {
  const last = s.offered[seat] ?? null
  return last === null ? 0 : Math.max(0, Math.ceil((OFFER_GAP - (s.moves.length - last)) / 2))
}

/**
 * 当前局面第几次出现，以及从第一次到现在是谁在长将。
 * 吃过子的局面不会再回来，所以只往回翻到最近一次吃子。
 */
export function repetition(board: Board, moves: Ply[]): { count: number; perpetual: 'mover' | 'other' | null } {
  const past = [...board]
  let count = 1, first = moves.length
  for (let i = moves.length - 1; i >= 0 && !moves[i]!.taken; i--) {
    const m = moves[i]!
    past[m.from] = m.piece
    past[m.to] = 0
    if ((moves.length - i) % 2 === 0 && past.every((v, k) => v === board[k])) { count++; first = i }
  }
  const cycle = moves.slice(first)
  const always = (parity: number) => cycle.length > 0 && cycle.every((m, i) => (cycle.length - 1 - i) % 2 !== parity || m.check)
  const mover = always(0), other = always(1)
  return { count, perpetual: mover === other ? null : mover ? 'mover' : 'other' }
}

/** 刚走完一步后判断对局是否结束 */
function verdict(board: Board, moves: Ply[], quiet: number, seat: Seat, side: Side): XiangqiState['over'] {
  const foe = -side as Side
  if (!legalMoves(board, foe).length) return { kind: moves.at(-1)!.check ? 'mate' : 'stale', winner: seat }
  if (!canCross(board, 1) && !canCross(board, -1)) return { kind: 'bare', winner: null }
  const { count, perpetual } = repetition(board, moves)
  if (count >= 3) return perpetual ? { kind: 'perpetual', winner: perpetual === 'mover' ? 1 - seat : seat } : { kind: 'repeat', winner: null }
  return quiet >= QUIET_LIMIT ? { kind: 'quiet', winner: null } : null
}

/** 一句话说明怎么结束的 */
export function reasonOf(s: XiangqiState): string {
  if (!s.over) return ''
  const { kind, winner } = s.over
  const won = winner === null ? '' : sideName(sideAt(s, winner)), lost = winner === null ? '' : sideName(-sideAt(s, winner) as Side)
  const rounds = Math.ceil(s.moves.length / 2)
  switch (kind) {
    case 'river': return `${won}守住过河的 ${s.river} 路兵卒，军令取胜`
    case 'signal': return `${won}两枚不同兵卒抵达对方九宫中心，烽火取胜`
    case 'mate': return `第 ${rounds} 回合，${won}${s.moves.at(-1)!.text}绝杀`
    case 'stale': return `第 ${rounds} 回合，${lost}无子可动，困毙判负`
    case 'resign': return `${lost}认输`
    case 'perpetual': return `${lost}连续长将不变着，判负`
    case 'repeat': return '同一局面出现三次，判和'
    case 'quiet': return '连续 60 回合没有吃子，判和'
    case 'bare': return '双方都没有能过河的子，判和'
    case 'agreed': return '双方同意和棋'
  }
}

const square = (at: unknown): at is number => Number.isInteger(at) && (at as number) >= 0 && (at as number) < CELLS

export const engine: GameEngine<XiangqiState, XiangqiAction, XiangqiOptions> = {
  defaultOptions: { red: 'host', odds: 'none', giver: 'host' },
  init(_players, seed, options) {
    const host = options.hostSeat === 1 ? 1 : 0
    const odds: Odds = typeof options.odds === 'string' && Object.hasOwn(ODDS, options.odds) ? options.odds : 'none'
    const who = odds === 'none' ? options.red : options.giver
    const red = who === 'random' ? randInt(rngFrom(seed), 2) : who === 'guest' ? 1 - host : host
    const river = options.extVersion === 1 && (options.xRiverCommand === 2 || options.xRiverCommand === 3) ? options.xRiverCommand : 0
    const palace = options.extVersion === 1 && options.xPalaceSignal === true
    return { board: opening(odds), red, odds, turn: red, moves: [], quiet: 0, offer: null, offered: [null, null], over: null, hotseat: !!options.hotseat,
      ...(river && !palace ? { river } : {}), ...(palace && !river ? { palace } : {}) }
  },
  active: (s) => (s.over ? [] : [s.offer === null ? s.turn : 1 - s.offer]),
  validate(s, seat, action) {
    if (s.over) return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (seat !== 0 && seat !== 1) return '你不在这局棋里'
    if (action.type === 'resign') return null
    if (action.type === 'answer') {
      if (s.offer === null) return '现在没有人提和'
      if (seat === s.offer) return '要等对方答复'
      return typeof action.accept === 'boolean' ? null : '请选择同意或不同意'
    }
    if (action.type !== 'move' && action.type !== 'offer') return '没有这种操作'
    if (s.offer !== null) return seat === s.offer ? '已经提和，等对方答复' : '先答复对方的提和'
    if (seat !== s.turn) return '还没轮到你'
    if (action.type === 'offer') {
      const wait = offerWait(s, seat)
      return wait ? `刚提过和，再走 ${wait} 回合才能再提` : null
    }
    if (!square(action.from) || !square(action.to)) return '位置不对'
    return whyNot(s.board, sideAt(s, seat), action.from, action.to)
  },
  reduce(s, seat, action) {
    if (action.type === 'resign') return end({ ...s, offer: null }, 'resign', 1 - seat, [])
    if (action.type === 'offer') return { state: { ...s, offer: seat, offered: s.offered.map((v, i) => (i === seat ? s.moves.length : v)) }, events: [{ type: 'offer', seat }] }
    if (action.type === 'answer') {
      const next = { ...s, offer: null }
      return action.accept ? end(next, 'agreed', null, []) : { state: next, events: [{ type: 'declined', seat }] }
    }
    const { from, to } = action, side = sideAt(s, seat)
    const piece = s.board[from]!, taken = s.board[to]!
    const board = moved(s.board, from, to), check = inCheck(board, -side as Side)
    const signal = signalOf(s, side, from, to)
    const text = notation(s.board, from, to) + (signal === undefined ? '' : `·烽${side > 0 ? 9 - colOf(signal) : 1 + colOf(signal)}路`)
    const moves = [...s.moves, { from, to, piece, taken, check, text, ...(signal === undefined ? {} : { signal }) }]
    const quiet = taken ? 0 : s.quiet + 1
    const events: GameEvent[] = [{ type: 'move', seat, from, to, piece, taken, check, double: check && checkers(board, -side as Side).length > 1 }]
    const state: XiangqiState = { ...s, board, moves, quiet, turn: 1 - seat }
    const over = verdict(board, moves, quiet, seat, side)
    if (over) return end(state, over.kind, over.winner, events)
    if (s.river && !check && riverFiles(board, -side as Side) >= s.river) return end(state, 'river', state.turn, events)
    if (signal !== undefined && signals(moves, side).size >= 2) return end(state, 'signal', seat, events)
    return { state, events }
  },
  result(s) {
    if (!s.over) return null
    return { winners: s.over.winner === null ? [0, 1] : [s.over.winner], reason: reasonOf(s) }
  },
  ai(s, seat, difficulty: Difficulty, rng) {
    const level = LEVELS[difficulty]
    const odds = s.odds ?? 'none'
    if (s.offer !== null) return { type: 'answer', accept: considerDraw(s.board, -sideAt(s, seat) as Side, s.moves, s.quiet, rng, sideAt(s, seat) > 0 ? -evaluate(opening(odds)) : 0) }
    const side = sideAt(s, seat), foe = -side as Side
    const { from, to } = bestMove(s.board, side, s.moves, level, rng, odds === 'none')
    if (s.river || s.palace) {
      const defend = s.river && riverFiles(s.board, foe) >= s.river
      const recorded = signals(s.moves, side)
      let best = -Infinity, answer = { from, to }
      for (const move of legalMoves(s.board, side)) {
        const a = fromOf(move), b = toOf(move)
        const signal = signalOf(s, side, a, b)
        const board = moved(s.board, a, b)
        const normal = from === a && to === b
        let value = normal ? 50 : 0
        if (defend && riverFiles(board, foe) >= s.river! && !inCheck(board, foe)) value -= 1000
        if (signal !== undefined && !recorded.has(signal)) value += 100
        if (s.river && riverFiles(board, side) >= s.river) value += 60
        if (value > best) { best = value; answer = { from: a, to: b } }
      }
      return { type: 'move', ...answer }
    }
    return { type: 'move', from, to }
  },
  score: (s, seat) => sideName(sideAt(s, seat)),
}

function end(s: XiangqiState, kind: EndKind, winner: Seat | null, events: GameEvent[]) {
  return { state: { ...s, over: { kind, winner } }, events: [...events, { type: 'over', kind, winner }] }
}
