import { rngFrom, pick } from '../core/rng'
import type { Difficulty, GameEngine, GameResult } from '../core/types'

export type Move = { type: string; at: number; cards?: number[] }
export type Rng = () => number
export interface Round {
  turn: number
  step: number
  scores: number[]
  news: string
  end: GameResult | null
}
export const range = (n: number) => Array.from({ length: n }, (_, i) => i)
export const move = (type: string, at = 0): Move => ({ type, at })
export const start = (n: number, news: string): Round => ({ turn: 0, step: 0, scores: range(n).fill(0), news, end: null })
export const next = (s: Round) => {
  s.turn = (s.turn + 1) % s.scores.length
}
export function finish(
  s: Round,
  reason: string,
  winners = s.scores.flatMap((v, i) => (v === Math.max(...s.scores) ? [i] : [])),
) {
  s.end = { winners, scores: [...s.scores], reason }
  s.news = reason
}
export function team(s: Round, won: boolean, reason: string) {
  finish(s, reason, won ? range(s.scores.length) : [])
  s.end!.cooperative = true
}
export const neighbours = (i: number, width: number) =>
  range(width * width).filter(
    (j) => Math.abs((i % width) - (j % width)) + Math.abs(Math.floor(i / width) - Math.floor(j / width)) === 1,
  )

type Rules<S extends Round> = {
  setup: (n: number, rng: Rng, options: Record<string, unknown>) => S
  moves: (s: S, seat: number) => Move[]
  apply: (s: S, seat: number, a: Move, rng: Rng) => void
  rate: (s: S, seat: number, a: Move, difficulty: Difficulty) => number
  /** 大师档自己算这一步；不写就按 rate 挑最高的 */
  master?: (s: S, seat: number, moves: Move[], rng: Rng) => Move
  active?: (s: S) => number[]
  view?: (s: S, seat: number | null) => S
  score?: (s: S, seat: number) => number | string
  check?: (s: S, seat: number, a: Move) => string | null
  defaults?: Record<string, unknown>
}

export function round<S extends Round>(rules: Rules<S>): GameEngine<S, Move> {
  const active = (s: S) => (s.end ? [] : (rules.active?.(s) ?? [s.turn]))
  return {
    defaultOptions: rules.defaults ?? {},
    init: (players, seed, options) => rules.setup(players.length, rngFrom(seed), options),
    active,
    result: (s) => s.end,
    score: rules.score ?? ((s, seat) => s.scores[seat]!),
    ...(rules.view ? { view: rules.view } : {}),
    validate(s, seat, a) {
      if (!active(s).includes(seat)) return '现在不能行动'
      if (!a || typeof a.type !== 'string' || !Number.isSafeInteger(a.at) || Array.isArray(a)) return '操作格式有误'
      if (rules.check) return rules.check(s, seat, a)
      return a.cards === undefined && rules.moves(s, seat).some((m) => m.type === a.type && m.at === a.at)
        ? null
        : '这一步走不了'
    },
    reduce(state, seat, action, ctx) {
      const s: S = JSON.parse(JSON.stringify(state))
      s.step++
      rules.apply(s, seat, action, rngFrom(ctx.rand))
      // 公共事件不携带牌面、身份、目标或随机种子。
      return { state: s, events: [{ type: 'round-step' }] }
    },
    ai(s, seat, difficulty, rng) {
      const moves = rules.moves(s, seat)
      if (difficulty === 'easy') return pick(rng, moves)
      if (difficulty === 'hard' && rules.master && moves.length > 1) return rules.master(s, seat, moves, rng)
      const value = (a: Move) => rules.rate(s, seat, a, difficulty) + rng() * (difficulty === 'hard' ? 0.01 : 1.8)
      return moves.map((a) => ({ a, v: value(a) })).sort((a, b) => b.v - a.v)[0]!.a
    },
  }
}
