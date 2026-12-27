import { randInt, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { check, deal, isSafe, newMatch, ROUND_CAP, type SeaAction, type SeaOptions, type SeaState, step, waitingFor } from './rules'

const clone = (s: SeaState): SeaState => JSON.parse(JSON.stringify(s)) as SeaState
/** 手牌对所有人公开：最后机会里喊的人和走完最后一个回合的人；正常比过分之后的所有人；集齐美人鱼的人。作废的一局不亮牌 */
export function isOpen(s: SeaState, seat: Seat): boolean {
  if (isSafe(s, seat)) return true
  if (!s.recap || s.recap.how === 'void') return false
  return s.recap.how === 'mermaid' ? s.winners.includes(seat) : true
}

export const engine: GameEngine<SeaState, SeaAction, SeaOptions> = {
  defaultOptions: { quick: false },
  init(players, seed, options) {
    const rng = rngFrom(seed), starter = randInt(rng, players.length)
    const s = newMatch(players.map((p) => p.kind), {
      quick: !!options.quick,
      ...(options.extVersion === 1 && options.xTide === true ? { xTide: true } : {}),
      ...(options.extVersion === 1 && options.xEarlyCall === true ? { xEarlyCall: true } : {}),
    }, starter)
    deal(s, starter, rng, null)
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : [s.turn]),
  validate: (s, seat, action, ctx) => check(s, seat, action, ctx.now),
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    step(s, seat, action, ctx.rand, ctx.now, events)
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    if (s.recap?.how === 'mermaid') return { winners: s.winners, scores: s.totals, reason: `第 ${s.round} 局集齐四张美人鱼，直接赢得整场` }
    const top = Math.max(...s.totals), tie = s.winners.length > 1
    // 累计同分却只有部分人获胜，说明是最后一局的得分分出来的
    const extra = s.totals.filter((t) => t === top).length > s.winners.length ? `；同为 ${top} 分，最后一局得分更高` : ''
    if (top < s.goal) return { winners: s.winners, scores: s.totals, reason: `打满 ${ROUND_CAP} 局，按累计分定胜负${extra}` }
    return { winners: s.winners, scores: s.totals, reason: `打了 ${s.round} 局，${tie ? '同时' : ''}以 ${top} 分越过 ${s.goal} 分目标线${extra}` }
  },
  view: (s, seat) => ({
    ...s,
    deck: [],
    drawn: seat === s.turn ? s.drawn : [],
    hands: s.hands.map((hand, i) => (i === seat || isOpen(s, i) ? hand : [])),
    known: s.known.map((row, i) => (i === seat ? row : row.map(() => []))),
  }),
  viewEvents: (events, seat) => events.map((e) => mask(e, seat)),
  score: (s, seat) => s.totals[seat]!,
  deadline: (s) => (s.phase === 'rest' && s.restUntil ? { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } } : null),
  ai: decide,
}

/** 去掉事件里不该让 seat 看到的牌 */
function mask(e: GameEvent, seat: Seat | null): GameEvent {
  if (e.type === 'draw') return e.seat === seat ? e : { ...e, cards: null }
  // 留下哪张只有自己知道，丢出去的那张大家都看得到
  if (e.type === 'keep' || e.type === 'gain') return e.seat === seat ? e : { ...e, card: null }
  if (e.type === 'steal') return e.seat === seat || e.target === seat ? e : { ...e, card: null }
  return e
}
