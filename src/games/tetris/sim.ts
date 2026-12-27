/**
 * 一个人的一局：固定步长推进，输入是「毫秒时间 + 按键」，同种子同输入结果必然一致，与画面帧率无关。
 * 不碰 DOM、不读系统时间；界面只管喂时间和按键，再把 events 取走去放动效。
 */
import { cellsOf, decodeBoard, dropY, emptyBoard, encodeBoard, fits, fullRows, isEmpty, place, raise, removeRows, VISIBLE, type Active, type Board } from './board'
import { I, pieceAt, kicksOf, type Cell } from './pieces'
import { fallSeconds, judge, soloLevel, spinOf, TOP_LEVEL, versusLevel, type Spin } from './scoring'

/** 步长 5ms，让 150 / 35 / 500ms 都是整数步 */
export const STEP = 5
export const DAS = 150, ARR = 35, LOCK_DELAY = 500, MAX_RESETS = 15, SOFT = 20
export const JUNK_DELAY = 1000, JUNK_CAP = 8, PREVIEW = 5

export type Key = 'left' | 'right' | 'soft' | 'hard' | 'cw' | 'ccw' | 'hold'
export type Input = { t: number; key: Key; down: boolean } | { t: number; junk: number; hole: number; seq?: number; sync?: boolean }
export interface Junk { lines: number; hole: number; at: number }
/** 计分明细：消行与旋转、连击、全清、下落。相加就是总分 */
export type Parts = [clear: number, combo: number, perfect: number, drop: number]
export type SimEvent =
  | { type: 'move' | 'hold' | 'spawn' } | { type: 'turn'; spin: Spin }
  | { type: 'drop'; rows: number; cells: Cell[]; piece: number } | { type: 'lock'; cells: Cell[] }
  | { type: 'clear'; rows: number[]; before: Board; lines: number; spin: Spin; back: boolean; combo: number; perfect: boolean; points: number }
  | { type: 'level'; level: number } | { type: 'rise'; lines: number } | { type: 'block'; lines: number } | { type: 'attack'; seq: number; lines: number }
  | { type: 'dead' }

/** 每步下落多少格，以 1/65536 格计。取整后存表，避免不同浏览器的幂运算有末位差异 */
const UNIT = 65536
const GRAVITY = Array.from({ length: TOP_LEVEL + 1 }, (_, level) => (level ? Math.max(1, Math.round((UNIT * STEP) / (fallSeconds(level) * 1000))) : 0))

export interface Saved { v: 1; seed: number; versus: boolean; board: string; [key: string]: unknown }
/** 存档只收这些普通字段，场地另外压缩 */
const FIELDS = ['time', 'piece', 'hold', 'holdUsed', 'dealt', 'lines', 'level', 'combo', 'b2b', 'parts', 'sent', 'attacks', 'pieces', 'bestCombo', 'quads', 'spins', 'pending', 'dead', 'fall', 'lockMs', 'resets', 'lowest', 'landed', 'turned', 'kick'] as const

export class Tetris {
  // 只录单人游戏实际执行的按键和步数，不录未执行的输入或联机垃圾行。
  private moves: [number, Key, boolean][] | null = null
  record() { if (!this.versus && !this.time) this.moves = [] }
  proof() { return this.moves && { seed: this.seed, moves: this.moves.slice() } }
  readonly seed: number
  readonly versus: boolean
  /** 已经推进到的毫秒数 */
  time = 0
  board: Board = emptyBoard()
  piece: Active | null = null
  hold = 0
  holdUsed = false
  cooldown = 0
  readonly holdWait: number
  readonly preview: number
  /** 已经发出的块数，决定接下来是哪几块 */
  dealt = 0
  lines = 0
  level = 1
  combo = -1
  b2b = -1
  parts: Parts = [0, 0, 0, 0]
  /** 抵消后真正发给对手的行数，以及发了几次 */
  sent = 0
  attacks = 0
  pieces = 0
  bestCombo = 0
  quads = 0
  spins = 0
  pending: Junk[] = []
  dead = false
  lockMs = 0
  resets = 0
  /** 看得见的东西一变就加一，界面据此决定要不要重画 */
  version = 0
  events: SimEvent[] = []

  onInput?: (event: Input, time: number) => void
  onAttack?: (lines: number, time: number) => void
  private inputs: Input[] = []
  private left = false
  private right = false
  private soft = false
  private dir = 0
  private das = 0
  private fall = 0
  private lowest = 0
  /** 这一块自最低点起碰过地 */
  private landed = false
  /** 最后一个成功的动作是旋转，以及用了第几种踢墙 */
  private turned = false
  private kick = 0

  constructor(seed: number, versus = false, rules: { preview?: number; holdWait?: number } = {}) {
    this.preview = rules.preview === 1 || rules.preview === 2 ? rules.preview : PREVIEW
    this.holdWait = rules.holdWait === 1 || rules.holdWait === 2 ? rules.holdWait : 0
    this.seed = seed
    this.versus = versus
    this.spawn()
    this.events = []
  }

  get score() { return this.parts[0] + this.parts[1] + this.parts[2] + this.parts[3] }
  get next(): number[] { return Array.from({ length: this.preview }, (_, i) => pieceAt(this.seed, this.dealt + i)) }
  get ghost(): number { return this.piece ? dropY(this.board, this.piece) : 0 }
  get incoming(): number { return this.pending.reduce((n, p) => n + p.lines, 0) }
  /** 已经过了延迟、下次锁定就会顶上来的行数 */
  get ripe(): number { return this.pending.reduce((n, p) => n + (p.at + JUNK_DELAY <= this.time ? p.lines : 0), 0) }
  get grounded() { return !!this.piece && !fits(this.board, { ...this.piece, y: this.piece.y - 1 }) }

  /** 放进一个输入，时间早于当前进度的按「现在」算；同一时刻按放入的先后处理 */
  input(e: Input) {
    if (this.dead) return
    let at = this.inputs.length
    while (at > 0 && this.inputs[at - 1]!.t > e.t) at--
    this.inputs.splice(at, 0, e)
  }
  /** 松开所有按住的键：窗口失焦、弹窗打开时收不到抬键 */
  release() { for (const key of ['left', 'right', 'soft'] as const) if (this[key]) this.input({ t: this.time, key, down: false }) }
  /** 推进到指定毫秒；不满一步的零头留到下次 */
  advance(to: number) { while (!this.dead && this.time + STEP <= to) this.step() }
  drain(): SimEvent[] { const out = this.events; this.events = []; return out }

  private step() {
    this.time += STEP
    while (this.inputs.length && this.inputs[0]!.t <= this.time && !this.dead) this.apply(this.inputs.shift()!)
    if (this.dead) return
    if (this.versus) this.setLevel(versusLevel(this.time))
    this.slide()
    this.sink()
  }
  private apply(e: Input) {
    this.onInput?.(e, this.time)
    if ('junk' in e) { this.pending.push({ lines: e.junk, hole: e.hole, at: this.time }); this.version++; return }
    const { key, down } = e
    if (this.moves) {
      if (this.moves.length < 12000) this.moves.push([this.time, key, down])
      else this.moves = null
    }
    if (key === 'left' || key === 'right') {
      const dir = key === 'left' ? -1 : 1
      this[key] = down
      this.das = -STEP // 当步还要走一次 slide，从 0 开始计
      if (down) { this.dir = dir; if (this.shift(dir)) this.events.push({ type: 'move' }) } else if (this.dir === dir) this.dir = this.left ? -1 : this.right ? 1 : 0
      return
    }
    if (key === 'soft') { this.soft = down; return }
    if (!down) return
    if (key === 'hard') this.slam()
    else if (key === 'hold') this.swap()
    else this.turn(key === 'cw' ? 1 : 3)
  }

  // ---------------- 移动、旋转、暂存 ----------------
  private slide() {
    if (!this.dir) return
    this.das += STEP
    if (this.das >= DAS && (this.das - DAS) % ARR === 0) this.shift(this.dir)
  }
  private shift(dx: number): boolean {
    const p = this.piece!, next = { ...p, x: p.x + dx }
    if (!fits(this.board, next)) return false
    this.stir()
    this.piece = next
    this.turned = false
    return true
  }
  private turn(by: 1 | 3) {
    const p = this.piece!, rot = (p.rot + by) % 4
    const tries = kicksOf(p.type, p.rot, rot)
    const kick = tries.findIndex(([dx, dy]) => fits(this.board, { ...p, rot, x: p.x + dx, y: p.y + dy }))
    if (kick < 0) return
    this.stir()
    this.piece = { ...p, rot, x: p.x + tries[kick]![0], y: p.y + tries[kick]![1] }
    this.turned = true
    this.kick = kick
    this.events.push({ type: 'turn', spin: spinOf(this.board, this.piece, kick) })
  }
  /** 移动和旋转会重置锁定计时，落地后最多 15 次；落到新的最低点重新计 */
  private stir() {
    this.version++
    if ((this.landed || this.grounded) && this.resets < MAX_RESETS) { this.resets++; this.lockMs = 0 }
  }
  private swap() {
    if (this.holdUsed || this.cooldown) return
    const type = this.piece!.type
    this.events.push({ type: 'hold' })
    this.spawn(this.hold || undefined)
    this.hold = type
    this.holdUsed = true
  }

  // ---------------- 下落与锁定 ----------------
  private lower() {
    const p = this.piece!
    this.piece = { ...p, y: p.y - 1 }
    this.turned = false
    this.version++
    if (p.y - 1 < this.lowest) { this.lowest = p.y - 1; this.resets = this.lockMs = 0; this.landed = false }
  }
  private sink() {
    this.fall += GRAVITY[Math.min(this.level, TOP_LEVEL)]! * (this.soft ? SOFT : 1)
    let ground = this.grounded
    while (this.fall >= UNIT && !ground) {
      this.fall -= UNIT
      this.lower()
      if (this.soft) this.parts[3]++
      ground = this.grounded
    }
    if (ground) { this.fall = 0; this.landed = true }
    // 重置次数用完后，即使靠踢墙悬空也继续计时，不能无限拖延
    if (ground || (this.landed && this.resets >= MAX_RESETS)) this.lockMs += STEP
    if (ground && this.lockMs >= LOCK_DELAY) this.lock()
  }
  private slam() {
    const p = this.piece!, y = dropY(this.board, p), rows = p.y - y
    if (rows) { this.turned = false; this.parts[3] += rows * 2 }
    this.piece = { ...p, y }
    this.events.push({ type: 'drop', rows, cells: cellsOf(this.piece), piece: p.type })
    this.lock()
  }
  private lock() {
    const p = this.piece!, cells = cellsOf(p)
    const spin: Spin = this.turned ? spinOf(this.board, p, this.kick) : 0
    this.board = place(this.board, p)
    this.pieces++
    this.version++
    this.events.push({ type: 'lock', cells })
    if (cells.every(([, y]) => y >= VISIBLE)) return this.die()
    const rows = fullRows(this.board)
    if (rows.length || spin) this.settle(rows, spin)
    if (!rows.length) { this.combo = -1; this.rise() }
    this.cooldown = this.holdUsed ? this.holdWait : Math.max(0, this.cooldown - 1)
    this.holdUsed = false
    this.spawn()
  }
  private settle(rows: number[], spin: Spin) {
    const before = this.board, lines = rows.length
    if (lines) this.board = removeRows(before, rows)
    const perfect = lines > 0 && isEmpty(this.board)
    const v = judge(lines, spin, perfect, this.combo, this.b2b, this.level)
    this.parts[0] += v.clear; this.parts[1] += v.combo; this.parts[2] += v.perfect
    this.combo = v.nextCombo
    this.b2b = v.nextB2b
    this.lines += lines
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    if (lines === 4) this.quads++
    if (spin) this.spins++
    this.events.push({ type: 'clear', rows, before, lines, spin, back: v.back, combo: this.combo, perfect, points: v.clear + v.combo + v.perfect })
    if (this.versus) this.send(v.attack); else this.setLevel(soloLevel(this.lines))
  }
  private setLevel(level: number) {
    if (level === this.level) return
    this.level = level
    this.version++
    this.events.push({ type: 'level', level })
  }

  // ---------------- 垃圾行 ----------------
  /** 先抵消自己待接收的，剩下的才发给对手 */
  private send(attack: number) {
    let left = attack
    while (left && this.pending.length) {
      const first = this.pending[0]!, n = Math.min(left, first.lines)
      left -= n
      first.lines -= n
      if (!first.lines) this.pending.shift()
    }
    if (left < attack) this.events.push({ type: 'block', lines: attack - left })
    if (!left) return
    this.sent += left
    this.onAttack?.(left, this.time)
    this.events.push({ type: 'attack', seq: ++this.attacks, lines: left })
  }
  private rise() {
    let room = JUNK_CAP
    while (room && this.pending.length && this.pending[0]!.at + JUNK_DELAY <= this.time) {
      const first = this.pending[0]!, n = Math.min(room, first.lines)
      this.board = raise(this.board, n, first.hole)
      room -= n
      first.lines -= n
      if (!first.lines) this.pending.shift()
    }
    if (room < JUNK_CAP) this.events.push({ type: 'rise', lines: JUNK_CAP - room })
  }

  // ---------------- 出生 ----------------
  private spawn(type = pieceAt(this.seed, this.dealt++)) {
    this.piece = { type, rot: 0, x: 3, y: type === I ? VISIBLE - 2 : VISIBLE - 1 }
    this.fall = this.lockMs = this.resets = this.kick = 0
    this.landed = this.turned = false
    this.version++
    if (!fits(this.board, this.piece)) return this.die()
    // 出生在可见区上方，能下就立刻露出来一行
    if (!this.grounded) this.piece = { ...this.piece, y: this.piece.y - 1 }
    this.lowest = this.piece.y
    this.events.push({ type: 'spawn' })
  }
  private die() {
    this.dead = true
    this.inputs = []
    this.version++
    this.events.push({ type: 'dead' })
  }

  // ---------------- 存档（刷新页面后接着打） ----------------
  save(): Saved {
    const out: Saved = { v: 1, seed: this.seed, versus: this.versus, board: encodeBoard(this.board) }
    if (this.preview !== PREVIEW) out.preview = this.preview
    if (this.holdWait) Object.assign(out, { holdWait: this.holdWait, cooldown: this.cooldown })
    if (this.versus && (this.left || this.right || this.soft)) out.held = [this.left, this.right, this.soft, this.dir, this.das]
    for (const key of FIELDS) out[key] = this[key as keyof this]
    return JSON.parse(JSON.stringify(out)) as Saved
  }
  static load(data: Saved): Tetris | null {
    const board = decodeBoard(data?.board)
    if (!board || data.v !== 1 || FIELDS.some((key) => data[key] === undefined)) return null
    const game = new Tetris(data.seed, data.versus, { preview: Number(data.preview), holdWait: Number(data.holdWait) })
    if (game.holdWait) {
      if (typeof data.cooldown !== 'number' || !Number.isInteger(data.cooldown) || data.cooldown < 0 || data.cooldown > game.holdWait) return null
      game.cooldown = data.cooldown
    }
    Object.assign(game, Object.fromEntries(FIELDS.map((key) => [key, data[key]])), { board })
    if (data.versus && Array.isArray(data.held)) {
      const [left, right, soft, dir, das] = data.held
      if (![left, right, soft].every(v => typeof v === 'boolean') || ![-1, 0, 1].includes(dir) || !Number.isSafeInteger(das)) return null
      Object.assign(game, { left, right, soft, dir, das })
      game.release()
    }
    return game
  }
}
