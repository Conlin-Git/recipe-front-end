/** 达芬奇密码的数据结构与规则小工具：引擎、AI、界面共用，不依赖 Vue。 */
import type { Seat } from '../core/types'

/** 0 黑 1 白 */
export type Color = 0 | 1
export const COLORS: readonly Color[] = [0, 1]
export const COLOR_NAMES = ['黑', '白'] as const
/** 百搭牌「-」的编号，排在 0–11 之后 */
export const JOKER = 12
/** 开局每人几块：4 人局少发一块，留出够抽的牌 */
export const handSize = (players: number) => (players > 3 ? 3 : 4)

/** k 是发出的先后顺序，与数字无关，可以公开；n 为 null 表示这个视角看不到 */
export interface Tile { k: number; c: Color; n: number | null; up: boolean }
/** dealt：猜的时候已经发出多少块牌，用来判断猜的人当时手里有哪些 */
export interface Guess { seat: Seat; to: Seat; k: number; c: Color; n: number; ok: boolean; dealt: number }
export interface DavinciOptions { joker: boolean; extVersion?: number; xColorRelay?: boolean; xDecoy?: number }
export type Phase = 'ready' | 'draw' | 'guess' | 'place' | 'reveal' | 'over'

export interface DavinciState {
  relay?: boolean
  decoys?: number[]
  options: DavinciOptions
  /** 每人的牌列，从左到右。摆牌阶段百搭暂放在最右边 */
  rows: Tile[][]
  /** 没抽的牌，按颜色分开，末尾先抽。脱敏后为空 */
  pool: [number[], number[]]
  left: [number, number]
  phase: Phase
  /** 摆牌阶段谁已经就绪 */
  ready: boolean[]
  turn: Seat
  /** 刚抽的牌，还没插进牌列；猜错后翻成明牌 */
  drawn: Tile | null
  /** 本回合连中几次 */
  streak: number
  turns: number
  /** 已经发出多少块，也是下一块的 k */
  dealt: number
  /** 按出局先后 */
  out: Seat[]
  log: Guess[]
}

export type DavinciAction =
  | { type: 'ready'; at: number[] }
  | { type: 'draw'; c: Color }
  | { type: 'guess'; to: Seat; at: number; n: number }
  | { type: 'stop' }
  | { type: 'place'; at: number }
  | { type: 'reveal'; at: number }
  | { type: 'showDrawn' }

export function relayColor(s: DavinciState): Color | null {
  return s.relay && s.phase === 'guess' && s.streak ? (s.log.at(-1)!.c === 0 ? 1 : 0) : null
}
/** 接力要换的颜色，对手已经一块暗牌都不剩：只能停手 */
export function relayStuck(s: DavinciState): boolean {
  const c = relayColor(s)
  return c !== null && !s.rows.some((row, seat) => seat !== s.turn && row.some((t) => !t.up && t.c === c))
}

/** 大小顺序：先比数字，同数字黑在左、白在右 */
export const rankOf = (c: Color, n: number) => n * 2 + c
export const faceName = (n: number) => (n === JOKER ? '百搭' : String(n))
export const tileName = (c: Color, n: number | null) => (n === null ? `${COLOR_NAMES[c]}牌` : n === JOKER ? `${COLOR_NAMES[c]}百搭` : `${COLOR_NAMES[c]} ${n}`)
export const hiddenCount = (row: readonly Tile[]) => row.reduce((sum, t) => sum + (t.up ? 0 : 1), 0)
const isNumber = (n: number | null): n is number => n !== null && n !== JOKER

/** 这块牌可以插在哪些缺口（0 是最左边）。百搭哪里都行；数字牌必须保持从小到大，挨着百搭时会有多个选择 */
export function gapsFor(row: readonly Tile[], tile: { c: Color; n: number | null }): number[] {
  const gaps = Array.from({ length: row.length + 1 }, (_, i) => i)
  if (!isNumber(tile.n)) return gaps
  const rank = rankOf(tile.c, tile.n)
  return gaps.filter((gap) => row.every((t, i) => !isNumber(t.n) || (i < gap ? rankOf(t.c, t.n) < rank : rankOf(t.c, t.n) > rank)))
}

/** 按就绪动作把百搭放到指定位置：at[i] 是第 i 块百搭在整列里的下标 */
export function arrange(row: readonly Tile[], at: readonly number[]): Tile[] {
  const wild = row.filter((t) => t.n === JOKER), rest = row.filter((t) => t.n !== JOKER)
  return row.map((_, i) => { const j = at.indexOf(i); return j >= 0 ? wild[j]! : rest.shift()! })
}

/** 左右最近的明牌给这一格定下的大小范围，不含两端 */
export function boundsAt(row: readonly Tile[], at: number): [low: number, high: number] {
  let low = -1, high = 24
  for (let i = at - 1; i >= 0; i--) { const t = row[i]!; if (t.up && isNumber(t.n)) { low = rankOf(t.c, t.n); break } }
  for (let i = at + 1; i < row.length; i++) { const t = row[i]!; if (t.up && isNumber(t.n)) { high = rankOf(t.c, t.n); break } }
  return [low, high]
}

/** 某座位能看到的局面；null 为观战者。终局后所有牌列都摊开，没抽的牌始终保密 */
export function conceal(s: DavinciState, seat: Seat | null): DavinciState {
  const mask = (t: Tile): Tile => (t.up ? t : { ...t, n: null })
  return {
    ...s,
    pool: [[], []],
    drawn: s.drawn && s.turn !== seat ? mask(s.drawn) : s.drawn,
    rows: s.rows.map((row, i) => {
      if (i === seat || s.phase === 'over') return row
      // 摆牌时只公开颜色：顺序会暴露谁有百搭，按发牌先后重排，发牌先后与数字无关
      return (s.phase === 'ready' ? [...row].sort((a, b) => a.c - b.c || a.k - b.k) : row).map(mask)
    }),
  }
}

export type Block = '你的' | '已亮' | '猜过' | '太小' | '太大'
/** 数字盘上哪些数字肯定不对，只用公开信息和自己的牌。返回按数字排列的原因，可能的为 null */
export function blockedAt(s: DavinciState, me: Seat | null, to: Seat, at: number): Array<Block | null> {
  const row = s.rows[to]!, tile = row[at]!
  const [low, high] = boundsAt(row, at)
  const own = me === null ? [] : [...s.rows[me]!, ...(s.drawn && s.turn === me ? [s.drawn] : [])]
  return Array.from({ length: s.options.joker ? 13 : 12 }, (_, n): Block | null => {
    const same = (t: Tile) => t.c === tile.c && t.n === n
    if (own.some(same)) return '你的'
    if (s.rows.some((r) => r.some((t) => t.up && same(t))) || (s.drawn?.up && same(s.drawn))) return '已亮'
    if (s.log.some((g) => g.k === tile.k && g.n === n && !g.ok)) return '猜过'
    if (n === JOKER) return null
    return rankOf(tile.c, n) <= low ? '太小' : rankOf(tile.c, n) >= high ? '太大' : null
  })
}
