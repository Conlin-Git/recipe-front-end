/** 中国象棋的走法、将军判定与中文记谱。纯函数，引擎、AI、解说和界面共用。 */

/** 棋盘 9 列 × 10 行，下标 = 行 × 9 + 列。第 0 行是黑方底线，第 9 行是红方底线 */
export const COLS = 9
export const ROWS = 10
export const CELLS = COLS * ROWS

/** 帅仕相马车炮兵；棋盘上红方为正、黑方为负，0 是空位 */
export const KING = 1, GUARD = 2, BISHOP = 3, HORSE = 4, ROOK = 5, CANNON = 6, PAWN = 7
/** 红方 1，黑方 -1 */
export type Side = 1 | -1
export type Board = number[]
/** AI 用定长数组，其余地方用普通数组，走法函数两种都接受 */
export type Cells = ArrayLike<number>

const BACK = [ROOK, HORSE, BISHOP, GUARD, KING, GUARD, BISHOP, HORSE, ROOK]
/** 让子：红方开局就少这几个子。左右按红方自己看，左边是第 0 列 */
export type Odds = 'none' | 'horse' | 'horses' | 'rook'
export const ODDS: Record<Odds, { name: string; gone: number[] }> = { none: { name: '不让', gone: [] }, horse: { name: '让左马', gone: [82] }, horses: { name: '让双马', gone: [82, 88] }, rook: { name: '让左车', gone: [81] } }
export function opening(odds: Odds = 'none'): Board {
  const b: Board = Array(CELLS).fill(0)
  BACK.forEach((kind, x) => { b[x] = -kind; b[81 + x] = kind })
  for (const x of [1, 7]) { b[18 + x] = -CANNON; b[63 + x] = CANNON }
  for (const x of [0, 2, 4, 6, 8]) { b[27 + x] = -PAWN; b[54 + x] = PAWN }
  for (const at of ODDS[odds].gone) b[at] = 0
  return b
}

export const colOf = (at: number) => at % COLS
export const rowOf = (at: number) => Math.floor(at / COLS)
export const sideOf = (piece: number): Side => (piece > 0 ? 1 : -1)
/** 一步棋压成一个整数，AI 与走法列表都用它 */
export const pack = (from: number, to: number) => from * CELLS + to
export const fromOf = (move: number) => Math.floor(move / CELLS)
export const toOf = (move: number) => move % CELLS

const RED_NAMES = ['', '帅', '仕', '相', '马', '车', '炮', '兵'], BLACK_NAMES = ['', '将', '士', '象', '马', '车', '炮', '卒']
export const nameOf = (piece: number) => (piece > 0 ? RED_NAMES : BLACK_NAMES)[Math.abs(piece)]!
export const sideName = (side: Side) => (side > 0 ? '红方' : '黑方')

// ---------------- 走法表：开局前算好，走子时直接查 ----------------

const inside = (x: number, y: number) => x >= 0 && x < COLS && y >= 0 && y < ROWS
const palace = (x: number, y: number) => x >= 3 && x <= 5 && (y <= 2 || y >= 7)
/** 是否还在自己的半场（没过河） */
export const atHome = (at: number, side: Side) => (side > 0 ? at >= 45 : at < 45)

const ORTHO = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const
const DIAG = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const
const table = (build: (x: number, y: number) => number[]) => Array.from({ length: CELLS }, (_, at) => build(colOf(at), rowOf(at)))

/** 四个方向上由近及远的格子；前两条是竖线 */
const RAYS: number[][][] = Array.from({ length: CELLS }, (_, at) => ORTHO.map(([dx, dy]) => {
  const line: number[] = []
  for (let x = colOf(at) + dx, y = rowOf(at) + dy; inside(x, y); x += dx, y += dy) line.push(y * COLS + x)
  return line
}))
const KING_TO = table((x, y) => ORTHO.flatMap(([dx, dy]) => (palace(x, y) && palace(x + dx, y + dy) ? [(y + dy) * COLS + x + dx] : [])))
const GUARD_TO = table((x, y) => DIAG.flatMap(([dx, dy]) => (palace(x, y) && palace(x + dx, y + dy) ? [(y + dy) * COLS + x + dx] : [])))
/** 成对存放：落点、象眼。过河的落点不收 */
const BISHOP_TO = table((x, y) => DIAG.flatMap(([dx, dy]) => {
  const tx = x + dx * 2, ty = y + dy * 2
  return inside(tx, ty) && (y < 5) === (ty < 5) ? [ty * COLS + tx, (y + dy) * COLS + x + dx] : []
}))
const LEAPS = ORTHO.flatMap(([dx, dy]) => [-1, 1].map((s) => ({ x: dx * 2 + (dx ? 0 : s), y: dy * 2 + (dy ? 0 : s), lx: dx, ly: dy })))
/** 成对存放：落点、马腿 */
const HORSE_TO = table((x, y) => LEAPS.flatMap((l) => (inside(x + l.x, y + l.y) ? [(y + l.y) * COLS + x + l.x, (y + l.ly) * COLS + x + l.lx] : [])))
/** 成对存放：能跳到这里的马位、那匹马的马腿 */
const HORSE_FROM = table((x, y) => LEAPS.flatMap((l) => (inside(x - l.x, y - l.y) ? [(y - l.y) * COLS + x - l.x, (y - l.y + l.ly) * COLS + x - l.x + l.lx] : [])))
const pawnTo = (side: Side) => table((x, y) => {
  const out: number[] = []
  if (inside(x, y - side)) out.push((y - side) * COLS + x)
  if (!atHome(y * COLS + x, side)) for (const dx of [-1, 1]) if (inside(x + dx, y)) out.push(y * COLS + x + dx)
  return out
})
const PAWN_RED = pawnTo(1), PAWN_BLACK = pawnTo(-1)

/**
 * 按棋子走法列出 side 的所有走法，写进 out 并返回数量。不考虑走完会不会被将军。
 * takes 为真时只列吃子。
 */
export function generate(b: Cells, side: Side, out: number[] | Int32Array, start = 0, takes = false): number {
  let n = start
  for (let from = 0; from < CELLS; from++) {
    const piece = b[from]! * side
    if (piece <= 0) continue
    const base = from * CELLS
    if (piece === ROOK || piece === CANNON) {
      for (const line of RAYS[from]!) {
        let i = 0
        for (; i < line.length; i++) {
          const to = line[i]!
          if (b[to]) break
          if (!takes) out[n++] = base + to
        }
        // 车吃碰到的第一个子，炮翻过它吃下一个
        if (piece === CANNON) for (i++; i < line.length && !b[line[i]!]; i++);
        if (i < line.length && b[line[i]!]! * side < 0) out[n++] = base + line[i]!
      }
      continue
    }
    if (piece === HORSE || piece === BISHOP) {
      const steps = (piece === HORSE ? HORSE_TO : BISHOP_TO)[from]!
      for (let i = 0; i < steps.length; i += 2) {
        const target = b[steps[i]!]! * side
        if (target <= 0 && (!takes || target < 0) && !b[steps[i + 1]!]) out[n++] = base + steps[i]!
      }
      continue
    }
    const steps = (piece === KING ? KING_TO : piece === GUARD ? GUARD_TO : side > 0 ? PAWN_RED : PAWN_BLACK)[from]!
    for (let i = 0; i < steps.length; i++) {
      const target = b[steps[i]!]! * side
      if (target <= 0 && (!takes || target < 0)) out[n++] = base + steps[i]!
    }
  }
  return n
}

export function kingAt(b: Cells, side: Side): number {
  for (let y = side > 0 ? 7 : 0, end = y + 3; y < end; y++) for (let x = 3; x < 6; x++) if (b[y * COLS + x] === side) return y * COLS + x
  return -1
}

/** side 的帅（将）在 at 时是否正被攻击；两将照面也算 */
export function exposed(b: Cells, at: number, side: Side): boolean {
  if (at < 0) return true
  const rays = RAYS[at]!
  for (let d = 0; d < 4; d++) {
    const line = rays[d]!
    let i = 0
    while (i < line.length && !b[line[i]!]) i++
    if (i >= line.length) continue
    const first = -b[line[i]!]! * side
    if (first === ROOK || (first === KING && d < 2)) return true
    // 兵卒能从正前方和两侧吃过来，背后的吃不到
    if (first === PAWN && i === 0 && (d > 1 || line[0]! === at - COLS * side)) return true
    for (i++; i < line.length && !b[line[i]!]; i++);
    if (i < line.length && -b[line[i]!]! * side === CANNON) return true
  }
  const horses = HORSE_FROM[at]!
  for (let i = 0; i < horses.length; i += 2) if (b[horses[i]!] === -HORSE * side && !b[horses[i + 1]!]) return true
  return false
}
export const inCheck = (b: Cells, side: Side) => exposed(b, kingAt(b, side), side)

/** 走一步，返回新棋盘 */
export function moved(b: Board, from: number, to: number): Board {
  const next = [...b]
  next[to] = next[from]!
  next[from] = 0
  return next
}

/** 全部合法走法（走完自己不被将军）。at 给出时只看这一个子 */
export function legalMoves(b: Board, side: Side, at?: number): number[] {
  const out: number[] = [], board = [...b]
  const n = generate(board, side, out)
  return out.slice(0, n).filter((move) => {
    const from = fromOf(move), to = toOf(move)
    if (at !== undefined && from !== at) return false
    const piece = board[from]!, taken = board[to]!
    board[to] = piece
    board[from] = 0
    const safe = !inCheck(board, side)
    board[from] = piece
    board[to] = taken
    return safe
  })
}

/** 正在将军 side 的棋子位置 */
export function checkers(b: Board, side: Side): number[] {
  const king = kingAt(b, side), out: number[] = []
  const n = generate(b, -side as Side, out)
  const list = out.slice(0, n).filter((move) => toOf(move) === king).map(fromOf)
  const foe = kingAt(b, -side as Side)
  if (king >= 0 && foe >= 0 && colOf(king) === colOf(foe) && between(b, king, foe) === 0) list.push(foe)
  return list
}

/** 同一条直线上两点之间夹着几个子；不在一条直线上返回 -1 */
export function between(b: Cells, from: number, to: number): number {
  const step = colOf(from) === colOf(to) ? COLS : rowOf(from) === rowOf(to) ? 1 : 0
  if (!step) return -1
  let count = 0
  for (let at = Math.min(from, to) + step; at < Math.max(from, to); at += step) if (b[at]) count++
  return count
}

/** 有车、马、炮、兵其中之一，才有可能过河取胜 */
export const canCross = (b: Cells, side: Side) => { for (let i = 0; i < CELLS; i++) if (b[i]! * side >= HORSE) return true; return false }

/** 子力分，放大十倍存整数：车 9、炮 4.5、马 4、仕相 2、兵 1（过河后 2） */
const POINTS = [0, 0, 20, 20, 40, 90, 45, 10]
export const pointsOf = (piece: number, at: number) => POINTS[Math.abs(piece)]! * (Math.abs(piece) === PAWN && !atHome(at, sideOf(piece)) ? 2 : 1)
/** side 比对方多出多少子力（放大十倍） */
export const lead = (b: Cells, side: Side) => { let sum = 0; for (let at = 0; at < CELLS; at++) if (b[at]) sum += pointsOf(b[at]!, at) * sideOf(b[at]!); return sum ? sum * side : 0 }

// ---------------- 为什么不能这么走 ----------------

/** 棋子自身走法不允许的原因；走得通返回 null */
function shapeError(b: Board, from: number, to: number): string | null {
  const piece = b[from]!, side = sideOf(piece), name = nameOf(piece), kind = Math.abs(piece)
  const dx = Math.abs(colOf(to) - colOf(from)), dy = Math.abs(rowOf(to) - rowOf(from))
  const steps = (list: number[]) => list.includes(to)
  if (kind === ROOK || kind === CANNON) {
    const gap = between(b, from, to)
    if (gap < 0) return `${name}只能走横线和竖线`
    if (kind === ROOK) return gap ? '车的路上有子挡着' : null
    if (!b[to]) return gap ? '炮走空位时，中间不能有子' : null
    return gap === 1 ? null : gap ? `中间隔了 ${gap} 个子，炮只能隔一个子吃` : '炮要隔一个子才能吃'
  }
  if (kind === HORSE) {
    const list = HORSE_TO[from]!, i = list.findIndex((at, k) => k % 2 === 0 && at === to)
    return i < 0 ? '马走日字：先直一格，再斜一格' : b[list[i + 1]!] ? '马腿被蹩住了，跳不过去' : null
  }
  if (kind === BISHOP) {
    if (dx !== 2 || dy !== 2) return `${name}走田字，一次斜着走两格`
    if (!atHome(to, side)) return `${name}不能过河`
    return b[(from + to) / 2] ? `${name}眼被塞住了，走不过去` : null
  }
  if (kind === GUARD) return steps(GUARD_TO[from]!) ? null : `${name}只能在九宫里斜走一格`
  if (kind === KING) return steps(KING_TO[from]!) ? null : `${name}只能在九宫里横走或直走一格`
  if (steps((side > 0 ? PAWN_RED : PAWN_BLACK)[from]!)) return null
  if ((rowOf(to) - rowOf(from)) * side > 0) return `${name}不能后退`
  return atHome(from, side) ? `${name}过河前只能向前走一格` : `${name}每次只能向前或横走一格`
}

/** 完整的合法性检查，返回给玩家看的原因 */
export function whyNot(b: Board, side: Side, from: number, to: number): string | null {
  const piece = b[from] ?? 0
  if (!piece) return '这里没有棋子'
  if (sideOf(piece) !== side) return '这是对方的棋子'
  if (from === to) return '要走到别的位置'
  if (b[to]! * side > 0) return '那里已经有自己的子了'
  const shape = shapeError(b, from, to)
  if (shape) return shape
  const next = moved(b, from, to)
  if (!inCheck(next, side)) return null
  const [first] = checkers(next, side)
  if (first !== undefined && Math.abs(next[first]!) === KING) return '走了会和对方的将帅照面'
  return inCheck(b, side) ? '正被将军，这样走解不了' : '走了会被将军'
}

// ---------------- 中文记谱 ----------------

const CHINESE = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** 红方用汉字，黑方用阿拉伯数字 */
const digit = (side: Side, n: number) => (side > 0 ? CHINESE[n]! : String(n))
/** 从己方右手边数起的第几路 */
export const fileOf = (side: Side, at: number) => (side > 0 ? COLS - colOf(at) : colOf(at) + 1)

/**
 * 这个子在记谱里的叫法：平时是「炮二」，同一路有相同的子时是「前炮」。
 * 仕（士）、相（象）同路时不分前后：能进的一定在后，能退的一定在前。
 */
function callName(b: Cells, at: number): string {
  const piece = b[at]!, side = sideOf(piece), kind = Math.abs(piece), name = nameOf(piece)
  const plain = name + digit(side, fileOf(side, at))
  if (kind < HORSE) return plain
  const files = new Map<number, number[]>()
  // 从己方看去由前到后收集
  for (let i = 0; i < CELLS; i++) {
    const spot = side > 0 ? i : CELLS - 1 - i
    if (b[spot] === piece) files.set(fileOf(side, spot), [...(files.get(fileOf(side, spot)) ?? []), spot])
  }
  const mates = files.get(fileOf(side, at))!
  if (mates.length < 2) return plain
  const crowded = [...files.entries()].filter(([, list]) => list.length > 1).sort(([a], [c]) => a - c)
  // 两路都有两个以上的兵：从右到左、由前到后统一编号
  if (crowded.length > 1 && kind === PAWN) return digit(side, crowded.flatMap(([, list]) => list).indexOf(at) + 1) + name
  const k = mates.indexOf(at)
  if (mates.length > 3) return digit(side, k + 1) + name
  return (k === 0 ? '前' : k === mates.length - 1 ? '后' : '中') + name
}

/** 标准四字记谱，例如「炮二平五」「前马进七」「卒7平6」。b 是走之前的棋盘 */
export function notation(b: Cells, from: number, to: number): string {
  const side = sideOf(b[from]!), kind = Math.abs(b[from]!)
  const rise = (rowOf(from) - rowOf(to)) * side
  const act = rise === 0 ? '平' : rise > 0 ? '进' : '退'
  // 直走的子记步数，斜走的子和横走都记落到第几路
  const straight = kind === KING || kind >= ROOK
  return callName(b, from) + act + digit(side, rise !== 0 && straight ? Math.abs(rise) : fileOf(side, to))
}
