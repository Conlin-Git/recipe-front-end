/**
 * 象棋 AI：迭代加深的 Alpha-Beta（主要变例搜索）+ 置换表 + 静态搜索。
 * 只按节点数限制，不看时钟：同样的局面和随机数在任何设备上都给出同一步棋。
 */
import { rngFrom } from '../core/rng'
import type { Difficulty } from '../core/types'
import { bookMoves } from './book'
import { atHome, BISHOP, canCross, CANNON, CELLS, colOf, exposed, fromOf, generate, GUARD, HORSE, inCheck, KING, kingAt, legalMoves, pack, PAWN, ROOK, rowOf, toOf, type Board, type Side } from './rules'

export interface Level {
  /** 节点上限 */
  nodes: number
  depth: number
  /** 根节点每个着法随机加 0 到这么多分，让棋路有变化 */
  jitter: number
  /** 有多大概率把 jitter 换成 slip，走出次优着 */
  slipRate: number
  slip: number
}
export const LEVELS: Record<Difficulty, Level> = {
  easy: { nodes: 3000, depth: 2, jitter: 40, slipRate: 0.35, slip: 260 },
  normal: { nodes: 16_000, depth: 4, jitter: 14, slipRate: 0, slip: 0 },
  hard: { nodes: 400_000, depth: 30, jitter: 3, slipRate: 0, slip: 0 },
}
/** 局面里只用到走过的步子的这几项 */
interface Past { from: number; to: number; piece: number; taken: number; check: boolean }

// ---------------- 子力与位置价值 ----------------

/** 子力基准分，下标是棋子种类 */
export const VALUE = [0, 0, 200, 210, 400, 900, 450, 100]
/** 位置分只写左半边（第 0 到 4 列），右半边镜像；第 0 行是对方底线 */
const HALF: Record<number, number[][]> = {
  [KING]: [[], [], [], [], [], [], [], [0, 0, 0, -40, -34], [0, 0, 0, -20, -14], [0, 0, 0, 0, 12]],
  [GUARD]: [[], [], [], [], [], [], [], [0, 0, 0, -8, 0], [0, 0, 0, 0, 10], [0, 0, 0, 0, 0]],
  [BISHOP]: [[], [], [], [], [], [0, 0, -4, 0, 0], [], [-14, 0, 0, 0, 20], [], [0, 0, 0, 0, 0]],
  [HORSE]: [
    [-20, -10, -5, 10, -10], [-10, 15, 46, 20, 4], [0, 26, 30, 46, 30], [5, 50, 34, 50, 36], [0, 30, 30, 42, 46],
    [0, 22, 32, 36, 40], [0, 8, 24, 15, 24], [2, 4, 15, 10, 0], [-22, -6, 0, 5, -60], [-26, -30, -10, -16, -20],
  ],
  [ROOK]: [
    [14, 20, 18, 34, 40], [25, 34, 30, 50, 66], [14, 22, 20, 40, 44], [16, 36, 32, 46, 48], [20, 34, 32, 44, 46],
    [20, 32, 30, 42, 44], [4, 18, 12, 30, 30], [-10, 16, 8, 28, 18], [-4, 12, 8, 26, -6], [-32, 10, 4, 26, -10],
  ],
  [CANNON]: [
    [26, 20, 0, -25, -30], [14, 14, 0, -20, -34], [10, 10, 0, -26, -20], [0, 12, 14, 8, 26], [0, 5, 6, 0, 22],
    [-4, 0, 10, 0, 24], [-4, 0, 5, 0, 16], [0, 5, 16, 10, 26], [0, 4, 8, 8, 8], [0, 0, 4, 8, 4],
  ],
  // 过河后身价翻倍，越靠近九宫越值钱；沉到底线只能横走，又跌下来
  [PAWN]: [
    [0, 5, 10, 20, 26], [70, 112, 154, 204, 214], [70, 108, 144, 184, 194], [66, 96, 122, 142, 146], [50, 76, 96, 106, 110],
    [6, 0, 14, 0, 26], [0, 0, 0, 0, 14], [], [], [],
  ],
}
/** 一个棋子在某格的总价值；black 用上下翻转后的同一张表，双方完全对称 */
const WORTH = Array.from({ length: 15 }, (_, i) => {
  const piece = i - 7, kind = Math.abs(piece), out = new Int32Array(CELLS)
  if (!piece) return out
  for (let at = 0; at < CELLS; at++) {
    const x = Math.min(colOf(at), 8 - colOf(at)), y = piece > 0 ? rowOf(at) : 9 - rowOf(at)
    out[at] = VALUE[kind]! + (HALF[kind]![y]![x] ?? 0)
  }
  return out
})

/** 红方视角的静态分 */
export function evaluate(b: ArrayLike<number>): number {
  let sum = 0
  for (let at = 0; at < CELLS; at++) if (b[at]) sum += b[at]! > 0 ? WORTH[b[at]! + 7]![at]! : -WORTH[b[at]! + 7]![at]!
  return sum
}

// ---------------- 局面指纹 ----------------

const dice = rngFrom(20_240_601)
const word = () => (dice() * 4294967296) | 0
const KEY_A = Array.from({ length: 15 }, () => Int32Array.from({ length: CELLS }, word)), KEY_B = Array.from({ length: 15 }, () => Int32Array.from({ length: CELLS }, word))
const SIDE_A = word(), SIDE_B = word()

// ---------------- 搜索 ----------------

const MATE = 30_000
/** 绝对值到这里就是看见了杀棋 */
export const WIN = MATE - 300
/** 长将判负：几乎等于输棋，但不算杀棋 */
const BAN = 20_000
const MAX_PLY = 60
const STRIDE = 128
const TT_BITS = 17, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1
const EXACT = 1, LOWER = 2, UPPER = 3

/** 大块内存只在第一次思考时申请，之后反复用 */
let memory: ReturnType<typeof allocate> | null = null
const allocate = () => ({
  keyA: new Int32Array(TT_SIZE), keyB: new Int32Array(TT_SIZE), move: new Int16Array(TT_SIZE), score: new Int16Array(TT_SIZE), depth: new Int8Array(TT_SIZE), flag: new Uint8Array(TT_SIZE),
  moves: new Int32Array((MAX_PLY + 4) * STRIDE), order: new Int32Array((MAX_PLY + 4) * STRIDE), history: new Int32Array(CELLS * CELLS), killers: new Int32Array((MAX_PLY + 4) * 2),
})

export interface Thought { move: number; score: number; depth: number; nodes: number }

/** 为 side 想一步。past 用来识别重复局面，避免稀里糊涂走成长将或和棋 */
export function think(source: Board, side: Side, past: readonly Past[], level: Pick<Level, 'nodes' | 'depth' | 'jitter'>, rng: () => number): Thought {
  const m = (memory ??= allocate())
  m.keyA.fill(0); m.keyB.fill(0); m.flag.fill(0); m.history.fill(0); m.killers.fill(0)
  const { moves, order, history, killers } = m
  const board = Int8Array.from(source)
  let score = evaluate(board)
  let a = side > 0 ? 0 : SIDE_A, c = side > 0 ? 0 : SIDE_B
  for (let at = 0; at < CELLS; at++) if (board[at]) { a ^= KEY_A[board[at]! + 7]![at]!; c ^= KEY_B[board[at]! + 7]![at]! }

  // 局面栈：前面是真实走过的（到最近一次吃子为止），后面接搜索路径
  const tail: Past[] = []
  for (let i = past.length - 1; i >= 0 && !past[i]!.taken; i--) tail.unshift(past[i]!)
  const base = tail.length, size = base + MAX_PLY + 8
  const seenA = new Int32Array(size), seenB = new Int32Array(size), checks = new Uint8Array(size), since = new Int32Array(size)
  {
    let ka = a, kb = c
    seenA[base] = ka; seenB[base] = kb
    for (let i = base - 1; i >= 0; i--) {
      const p = tail[i]!
      ka ^= SIDE_A ^ KEY_A[p.piece + 7]![p.from]! ^ KEY_A[p.piece + 7]![p.to]!
      kb ^= SIDE_B ^ KEY_B[p.piece + 7]![p.from]! ^ KEY_B[p.piece + 7]![p.to]!
      seenA[i] = ka; seenB[i] = kb
      checks[i + 1] = p.check ? 1 : 0
    }
  }
  checks[base] = inCheck(board, side) ? 1 : 0
  const kings = [kingAt(board, 1), kingAt(board, -1)]
  let nodes = 0, stop = false

  /** 走一步；自己会被将军时撤回并返回 false。t 是走之前的栈位置 */
  function make(from: number, to: number, s: Side, t: number): boolean {
    const piece = board[from]!, taken = board[to]!
    board[to] = piece; board[from] = 0
    if (piece === s) kings[s > 0 ? 0 : 1] = to
    if (exposed(board, kings[s > 0 ? 0 : 1]!, s)) {
      board[from] = piece; board[to] = taken
      if (piece === s) kings[s > 0 ? 0 : 1] = from
      return false
    }
    const w = WORTH[piece + 7]!, ka = KEY_A[piece + 7]!, kb = KEY_B[piece + 7]!
    score += s * (w[to]! - w[from]!)
    a ^= SIDE_A ^ ka[from]! ^ ka[to]!; c ^= SIDE_B ^ kb[from]! ^ kb[to]!
    if (taken) { score += s * WORTH[taken + 7]![to]!; a ^= KEY_A[taken + 7]![to]!; c ^= KEY_B[taken + 7]![to]! }
    seenA[t + 1] = a; seenB[t + 1] = c
    since[t + 1] = taken ? t + 1 : since[t]!
    checks[t + 1] = exposed(board, kings[s > 0 ? 1 : 0]!, -s as Side) ? 1 : 0
    return true
  }
  function undo(from: number, to: number, taken: number, s: Side, t: number, was: number) {
    const piece = board[to]!
    board[from] = piece; board[to] = taken
    if (piece === s) kings[s > 0 ? 0 : 1] = from
    score = was; a = seenA[t]!; c = seenB[t]!
  }
  /** 局面重复时的分数（轮到走的一方视角）；没有重复返回 null */
  function repeated(t: number, ply: number): number | null {
    for (let i = t - 2; i >= since[t]!; i -= 2) {
      if (seenA[i] !== a || seenB[i] !== c) continue
      let theirs = true, mine = true
      for (let j = t; j > i; j--) if (!checks[j]) { if ((t - j) % 2) mine = false; else theirs = false }
      return theirs === mine ? 0 : theirs ? BAN - ply : ply - BAN
    }
    return null
  }
  /** at 是否有 s 方的子看着 */
  function guarded(at: number, s: Side): boolean {
    const start = (MAX_PLY + 2) * STRIDE, keep = board[at]!
    // 换成对方的卒再生成吃子着法，能吃到就是有保护
    board[at] = -s * PAWN
    const end = generate(board, s, moves, start, true)
    board[at] = keep
    for (let i = start; i < end; i++) if (moves[i]! % CELLS === at) return true
    return false
  }

  /** 把 [i, end) 里排序分最高的换到 i */
  function select(i: number, end: number): number {
    let best = i
    for (let k = i + 1; k < end; k++) if (order[k]! > order[best]!) best = k
    const move = moves[best]!, value = order[best]!
    moves[best] = moves[i]!; order[best] = order[i]!
    moves[i] = move; order[i] = value
    return move
  }

  /** 静态搜索：只看吃子（被将军时看全部应将），避免在兑子半途停下来误判 */
  function quiesce(s: Side, alpha: number, beta: number, ply: number, t: number): number {
    if (++nodes >= level.nodes) { stop = true; return 0 }
    const rep = repeated(t, ply)
    if (rep !== null) return rep
    const stand = s * score
    if (ply >= MAX_PLY) return stand
    const checked = checks[t] === 1
    let best = checked ? ply - MATE : stand
    if (!checked) { if (best >= beta) return best; if (best > alpha) alpha = best }
    const start = ply * STRIDE, end = generate(board, s, moves, start, !checked)
    for (let i = start; i < end; i++) {
      const move = moves[i]!, victim = Math.abs(board[move % CELLS]!)
      order[i] = victim ? 1_000_000 + VALUE[victim]! * 16 - VALUE[Math.abs(board[(move / CELLS) | 0]!)]! : history[move]!
    }
    for (let i = start; i < end; i++) {
      const move = select(i, end), from = (move / CELLS) | 0, to = move % CELLS, taken = board[to]!
      if (!checked) {
        const gain = WORTH[taken + 7]![to]!
        if (stand + gain + 120 <= alpha) continue
        // 拿大子去换有根的小子，多半亏
        if (VALUE[Math.abs(board[from]!)]! > gain + 60 && guarded(to, -s as Side)) continue
      }
      const was = score
      if (!make(from, to, s, t)) continue
      const value = -quiesce(-s as Side, -beta, -alpha, ply + 1, t + 1)
      undo(from, to, taken, s, t, was)
      if (stop) return 0
      if (value > best) { best = value; if (value > alpha) { alpha = value; if (value >= beta) break } }
    }
    return best
  }

  function search(s: Side, depth: number, alpha: number, beta: number, ply: number, t: number, nullable: boolean): number {
    if (depth <= 0 || ply >= MAX_PLY) return quiesce(s, alpha, beta, ply, t)
    if (++nodes >= level.nodes) { stop = true; return 0 }
    // 已经找到更短的杀棋，就不用在更长的线上花时间
    if (alpha < ply - MATE) alpha = ply - MATE
    if (beta > MATE - ply - 1) beta = MATE - ply - 1
    if (alpha >= beta) return alpha
    const rep = repeated(t, ply)
    if (rep !== null) return rep

    const slot = a & TT_MASK
    let hint = 0
    if (m.flag[slot] && m.keyA[slot] === a && m.keyB[slot] === c) {
      hint = m.move[slot]!
      if (m.depth[slot]! >= depth && beta - alpha === 1) {
        let v = m.score[slot]!
        if (v >= WIN) v -= ply; else if (v <= -WIN) v += ply
        const flag = m.flag[slot]!
        if (flag === EXACT || (flag === LOWER && v >= beta) || (flag === UPPER && v <= alpha)) return v
      }
    }
    const checked = checks[t] === 1
    // 空着裁剪：让对方白走一步仍然不亏，这条线就不用细看
    if (nullable && !checked && depth >= 3 && beta < WIN && beta > -WIN && s * score >= beta && canCross(board, s)) {
      a ^= SIDE_A; c ^= SIDE_B
      seenA[t + 1] = a; seenB[t + 1] = c; since[t + 1] = t + 1; checks[t + 1] = 0
      const value = -search(-s as Side, depth - 3, -beta, 1 - beta, ply + 1, t + 1, false)
      a = seenA[t]!; c = seenB[t]!
      if (stop) return 0
      if (value >= beta) return value >= WIN ? beta : value
    }

    const start = ply * STRIDE, end = generate(board, s, moves, start)
    for (let i = start; i < end; i++) {
      const move = moves[i]!, victim = Math.abs(board[move % CELLS]!)
      order[i] = move === hint ? 100_000_000
        : victim ? 50_000_000 + VALUE[victim]! * 16 - VALUE[Math.abs(board[(move / CELLS) | 0]!)]!
          : move === killers[ply * 2] ? 40_000_001 : move === killers[ply * 2 + 1] ? 40_000_000 : history[move]!
    }
    let best = -MATE, choice = 0, count = 0
    const floor = alpha
    for (let i = start; i < end; i++) {
      const move = select(i, end), from = (move / CELLS) | 0, to = move % CELLS, taken = board[to]!, was = score
      if (!make(from, to, s, t)) continue
      count++
      const gives = checks[t + 1] === 1
      const deeper = depth - 1 + (gives && ply < 24 ? 1 : 0)
      let value: number
      if (count === 1) value = -search(-s as Side, deeper, -beta, -alpha, ply + 1, t + 1, true)
      else {
        // 排在后面的安静着法先浅搜，看着有戏再补足深度
        const cut = depth >= 3 && count > 4 && !taken && !gives && !checked ? (count > 14 && depth >= 5 ? 2 : 1) : 0
        value = -search(-s as Side, deeper - cut, -alpha - 1, -alpha, ply + 1, t + 1, true)
        if (cut && value > alpha && !stop) value = -search(-s as Side, deeper, -alpha - 1, -alpha, ply + 1, t + 1, true)
        if (value > alpha && value < beta && !stop) value = -search(-s as Side, deeper, -beta, -alpha, ply + 1, t + 1, true)
      }
      undo(from, to, taken, s, t, was)
      if (stop) return 0
      if (value <= best) continue
      best = value; choice = move
      if (value <= alpha) continue
      alpha = value
      if (value < beta) continue
      if (!taken) {
        history[move] = Math.min(30_000_000, history[move]! + depth * depth)
        if (killers[ply * 2] !== move) { killers[ply * 2 + 1] = killers[ply * 2]!; killers[ply * 2] = move }
      }
      break
    }
    // 无合法着法：将死和困毙都算输
    if (!count) return ply - MATE
    // 长将的分数取决于怎么走到这里，不能给别的路线用
    if (Math.abs(best) < BAN - MAX_PLY || Math.abs(best) >= WIN) {
      m.keyA[slot] = a; m.keyB[slot] = c; m.move[slot] = choice; m.depth[slot] = depth
      m.score[slot] = best >= WIN ? best + ply : best <= -WIN ? best - ply : best
      m.flag[slot] = best >= beta ? LOWER : best > floor ? EXACT : UPPER
    }
    return best
  }

  const root = legalMoves(source, side).map((move) => ({ move, bonus: Math.floor(rng() * level.jitter), value: 0 }))
  const answer: Thought = { move: root[0]!.move, score: -MATE, depth: 0, nodes: 0 }
  for (let depth = 1; depth <= level.depth && root.length > 1; depth++) {
    let alpha = -MATE, top: (typeof root)[number] | null = null
    for (const [i, item] of root.entries()) {
      const from = fromOf(item.move), to = toOf(item.move), taken = board[to]!, was = score
      make(from, to, side, base)
      const deeper = depth - 1 + (checks[base + 1] ? 1 : 0), bar = alpha - item.bonus
      let value = i ? -search(-side as Side, deeper, -bar - 1, -bar, 1, base + 1, true) : MATE
      if (value > bar && !stop) value = -search(-side as Side, deeper, -MATE, -bar, 1, base + 1, true)
      undo(from, to, taken, side, base, was)
      if (stop) break
      // 杀棋的分数不加随机数，免得为了一点变化多绕几步
      if (Math.abs(value) < BAN - MAX_PLY) value += item.bonus
      item.value = value
      if (value > alpha) { alpha = value; top = item }
    }
    if (top) {
      // 时间用完时，已经搜完的几步里最好的仍然可信：上一层的首选总是最先搜
      Object.assign(answer, { move: top.move, score: alpha, depth })
      root.splice(root.indexOf(top), 1)
      root.unshift(top)
    }
    if (stop || Math.abs(alpha) >= WIN) break
  }
  answer.nodes = nodes
  return answer
}

/** 按难度走一步：先看开局库，再搜索。让子局不能用开局库：谱里的子可能一开始就不在 */
export function bestMove(board: Board, side: Side, past: readonly Past[], level: Level, rng: () => number, book = true): { from: number; to: number } {
  const known = book ? bookMoves(past.map((p) => pack(p.from, p.to))) : []
  const jitter = rng() < level.slipRate ? level.slip : level.jitter
  const move = known.length ? known[Math.floor(rng() * known.length)]! : think(board, side, past, { ...level, jitter }, rng).move
  return { from: fromOf(move), to: toOf(move) }
}

/** 要不要接受和棋。turn 是提和的一方，他正轮到走；返回另一方的决定。owed 是他开局让出去的子值多少分 */
export function considerDraw(board: Board, turn: Side, past: readonly Past[], quiet: number, rng: () => number, owed = 0): boolean {
  const edge = -think(board, turn, past, { nodes: 20_000, depth: 6, jitter: 0 }, rng).score
  // 局势平稳又久攻不下，或者双方都剩不下多少能进攻的子，也同意
  const force = board.reduce((sum, piece, at) => sum + (Math.abs(piece) >= HORSE ? (Math.abs(piece) === PAWN && atHome(at, piece > 0 ? 1 : -1) ? 0 : VALUE[Math.abs(piece)]!) : 0), 0)
  const calm = quiet >= 40 || force <= 1300
  // 落后一个兵以上就见好就收。开局让出去的子不算落后，不然一上来提和他就答应
  if (edge <= -110) return edge + owed <= -110 || calm
  return Math.abs(edge) < 90 && calm
}
