import { pick, randInt, rngFrom } from '../core/rng'
import type { Difficulty, GameEngine, GameEvent, Seat } from '../core/types'

export const SIZE = 15
/** 0 空，1 黑，2 白，3 禁点 */
export type Cell = 0 | 1 | 2 | 3
export interface GomokuState {
  stones?: number[]
  outer?: boolean
  board: Cell[]
  /** 执黑座位先行 */
  black: Seat
  turn: Seat
  moves: number[]
  line: number[]
  winner: Seat | null
  draw: boolean
  /** 本地对局允许悔棋 */
  undo: boolean
  solo: boolean
  /** 同一台设备轮流下：两个人都在旁边，谁点悔棋都行 */
  hotseat?: boolean
}
export type GomokuAction = { type: 'place'; at: number } | { type: 'undo' } | { type: 'resign' }
/** hostSeat：房主坐几号，开局时由服务端写上；单机没有，当成 0 号 */
export interface GomokuOptions { first: 'random' | 'host' | 'guest'; undo: boolean; hotseat?: boolean; hostSeat?: number; extVersion?: number; xStoneRings?: number; xOuterReply?: boolean }

export function tooNear(s: GomokuState, at: number) {
  if (!s.outer || s.moves.length !== 2) return false
  const first = s.moves[0]!
  return Math.abs(first % SIZE - at % SIZE) < 4 && Math.abs(Math.floor(first / SIZE) - Math.floor(at / SIZE)) < 4
}

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const
const colorOf = (s: Pick<GomokuState, 'black'>, seat: Seat): 1 | 2 => (seat === s.black ? 1 : 2)

/** 从 at 出发检查是否连五，返回连成的格子。长连同样算胜（自由规则）。 */
function lineAt(board: Cell[], at: number): number[] {
  const color = board[at]
  const x = at % SIZE, y = Math.floor(at / SIZE)
  for (const [dx, dy] of DIRS) {
    const cells = [at]
    for (const sign of [1, -1]) {
      for (let i = 1; i < SIZE; i++) {
        const nx = x + dx * i * sign, ny = y + dy * i * sign
        if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || board[ny * SIZE + nx] !== color) break
        cells.push(ny * SIZE + nx)
      }
    }
    if (cells.length >= 5) return cells.sort((a, b) => a - b)
  }
  return []
}

export const engine: GameEngine<GomokuState, GomokuAction, GomokuOptions> = {
  defaultOptions: { first: 'random', undo: true },
  init(players, seed, options) {
    const host = options.hostSeat === 1 ? 1 : 0
    const black = options.first === 'host' ? host : options.first === 'guest' ? 1 - host : randInt(rngFrom(seed), 2)
    const solo = players.filter((p) => p.kind === 'human').length < 2
    const board = Array(SIZE * SIZE).fill(0) as Cell[]
    const n = options.extVersion === 1 ? options.xStoneRings : 0
    const stones = n === 4 || n === 8 ? [64, 70, 154, 160, 52, 108, 116, 172].slice(0, n) : []
    for (const at of stones) board[at] = 3
    return { board, black, turn: black, moves: [], line: [], winner: null, draw: false, undo: options.undo, solo, hotseat: !!options.hotseat,
      ...(stones.length ? { stones } : {}), ...(options.extVersion === 1 && options.xOuterReply === true ? { outer: true } : {}) }
  },
  active: (s) => (s.winner !== null || s.draw ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.winner !== null || s.draw) return '对局已经结束'
    if (action?.type === 'resign') return null
    if (action?.type === 'undo') {
      if (!s.undo) return '这局不允许悔棋'
      if (s.moves.length < (s.solo ? 2 : 1)) return '还没有可以悔的棋'
      if (s.solo) return seat === s.turn ? null : '等对手落子后再悔'
      // 联机时只能收回自己刚下的那一手，不能把对方的棋悔掉
      return s.hotseat || seat !== s.turn ? null : '对方已经应了，不能再悔'
    }
    if (seat !== s.turn) return '还没轮到你'
    if (action?.type !== 'place' || !Number.isInteger(action.at) || action.at < 0 || action.at >= SIZE * SIZE) return '位置不对'
    if (s.board[action.at] === 3) return '石阵禁点不可落子'
    if (tooNear(s, action.at)) return '第二枚黑子须与首子横向或纵向相距至少四格'
    return s.board[action.at] ? '这里已经有子了' : null
  },
  reduce(s, seat, action) {
    const events: GameEvent[] = []
    if (action.type === 'resign') return { state: { ...s, winner: 1 - seat }, events: [{ type: 'resign', seat }] }
    if (action.type === 'undo') {
      // 对 AI 时一次退两手，回到自己落子前
      const count = s.solo ? 2 : 1
      const board = [...s.board]
      const removed = s.moves.slice(-count)
      removed.forEach((at) => { board[at] = 0 })
      const turn = count % 2 ? 1 - s.turn : s.turn
      return { state: { ...s, board, moves: s.moves.slice(0, -count), turn }, events: [{ type: 'undo', cells: removed }] }
    }
    const board = [...s.board]
    board[action.at] = colorOf(s, seat)
    const moves = [...s.moves, action.at]
    const line = lineAt(board, action.at)
    events.push({ type: 'place', at: action.at, seat })
    if (line.length) events.push({ type: 'five', line, seat })
    return {
      state: { ...s, board, moves, line, winner: line.length ? seat : null, draw: !line.length && moves.length === SIZE * SIZE - (s.stones?.length ?? 0), turn: 1 - seat },
      events,
    }
  },
  result(s) {
    if (s.draw) return { winners: [0, 1], reason: '棋盘下满，握手言和' }
    if (s.winner === null) return null
    return { winners: [s.winner], reason: s.line.length ? `${s.moves.length} 手，五子连珠` : '对手认输' }
  },
  ai: (s, seat, difficulty, rng) => ({ type: 'place', at: bestMove(s, colorOf(s, seat), difficulty, rng) }),
}

// ================= AI：棋型评分 + Alpha-Beta 剪枝 =================

/** 一条线上长度 5 的窗口里，己方 n 子且无对方子的分值 */
const WINDOW = [0, 1, 12, 130, 1500, 200_000]
const LINES: number[][] = []
const LINES_AT: number[][] = Array.from({ length: SIZE * SIZE }, () => [])
for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (const [dx, dy] of DIRS) {
  const ex = x + dx * 4, ey = y + dy * 4
  if (ex < 0 || ey < 0 || ex >= SIZE || ey >= SIZE) continue
  const cells = Array.from({ length: 5 }, (_, i) => (y + dy * i) * SIZE + x + dx * i)
  for (const c of cells) LINES_AT[c]!.push(LINES.length)
  LINES.push(cells)
}

function windowScore(board: Cell[], line: number[], me: Cell): number {
  let mine = 0, theirs = 0
  for (const c of line) { const v = board[c]; if (v === 3) return 0; if (v === me) mine++; else if (v) theirs++ }
  if (mine && theirs) return 0
  return mine ? WINDOW[mine]! : -WINDOW[theirs]!
}

/** 落子价值：进攻（自己成型）与防守（破坏对方）之和，用于候选排序与浅层 AI。 */
function moveValue(board: Cell[], at: number, me: Cell): number {
  const foe = (3 - me) as Cell
  let attack = 0, defend = 0, open = 0
  line: for (const li of LINES_AT[at]!) {
    let mine = 0, theirs = 0
    for (const c of LINES[li]!) { const v = board[c]; if (v === 3) continue line; if (v === me) mine++; else if (v === foe) theirs++ }
    if (!theirs) { attack += WINDOW[mine + 1]!; if (mine === 3) open++ }
    if (!mine) defend += WINDOW[theirs + 1]!
  }
  const x = at % SIZE, y = Math.floor(at / SIZE)
  return attack * 1.1 + defend + open * 400 - (Math.abs(x - 7) + Math.abs(y - 7)) * 0.4
}

function candidates(board: Cell[], me: Cell, limit: number, opening?: GomokuState): number[] {
  const list: Array<[number, number]> = []
  for (let at = 0; at < board.length; at++) {
    if (board[at] || (opening && tooNear(opening, at))) continue
    const x = at % SIZE, y = Math.floor(at / SIZE)
    let near = !!opening
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < SIZE && ny < SIZE && board[ny * SIZE + nx]) { near = true; break }
    }
    if (near) list.push([at, moveValue(board, at, me)])
  }
  return list.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([at]) => at)
}

function bestMove(s: GomokuState, me: Cell, difficulty: Difficulty, rng: () => number): number {
  const board = [...s.board]
  const foe = (3 - me) as Cell
  if (!board.some((v) => v === 1 || v === 2)) return 7 * SIZE + 7
  const wins = (at: number, color: Cell) => { board[at] = color; const won = lineAt(board, at).length > 0; board[at] = 0; return won }
  const opening = s.outer && s.moves.length === 2 ? s : undefined
  const moves = candidates(board, me, difficulty === 'hard' ? 14 : 10, opening)
  const win = moves.find((at) => wins(at, me))
  if (win !== undefined && (difficulty !== 'easy' || rng() < 0.85)) return win
  const block = candidates(board, foe, 30, opening).find((at) => wins(at, foe))
  if (block !== undefined && (difficulty !== 'easy' || rng() < 0.7)) return block
  if (difficulty === 'easy') return pick(rng, moves.slice(0, 5))

  let score = LINES.reduce((sum, line) => sum + windowScore(board, line, me), 0)
  const put = (at: number, color: Cell) => {
    let before = 0, after = 0
    for (const li of LINES_AT[at]!) before += windowScore(board, LINES[li]!, me)
    board[at] = color
    for (const li of LINES_AT[at]!) after += windowScore(board, LINES[li]!, me)
    score += after - before
  }
  const deadline = performance.now() + (difficulty === 'hard' ? 900 : 250)
  let timeout = false
  const search = (color: Cell, depth: number, alpha: number, beta: number): number => {
    if (Math.abs(score) > 150_000) return score + Math.sign(score) * depth * 1000
    if (depth === 0) return color === me ? score + 40 : score - 40
    if (performance.now() > deadline) { timeout = true; return score }
    const mine = color === me
    let best = mine ? -Infinity : Infinity
    for (const at of candidates(board, color, depth > 2 ? 9 : 7)) {
      put(at, color)
      const value = search((3 - color) as Cell, depth - 1, alpha, beta)
      put(at, 0)
      if (mine) { best = Math.max(best, value); alpha = Math.max(alpha, value) } else { best = Math.min(best, value); beta = Math.min(beta, value) }
      if (alpha >= beta || timeout) break
    }
    return best
  }
  // 迭代加深：时间用完时采用上一层的完整结果
  let answer = moves[0]!
  let ordered = moves
  for (let depth = 1; depth <= (difficulty === 'hard' ? 6 : 2); depth++) {
    const scored: Array<[number, number]> = []
    let alpha = -Infinity
    for (const at of ordered) {
      put(at, me)
      const value = search(foe, depth, alpha, Infinity)
      put(at, 0)
      if (timeout) break
      scored.push([at, value])
      alpha = Math.max(alpha, value)
    }
    if (timeout) break
    scored.sort((a, b) => b[1] - a[1])
    answer = scored[0]![0]
    ordered = scored.map(([at]) => at)
    if (scored[0]![1] > 150_000) break
  }
  return answer
}
