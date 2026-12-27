import { randInt, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent } from '../core/types'
import { decide } from './ai'
import { COLORS, deal, DECK_SIZE, drawCard, routeBlock, type LostAction, type LostOptions, type LostState, newMatch, nextStarter, pileBlock, playCard, totalOf, waitingFor } from './rules'

const clone = (s: LostState): LostState => JSON.parse(JSON.stringify(s)) as LostState
/** 到点推进时允许的时钟误差 */
const SLACK = 1500

export const engine: GameEngine<LostState, LostAction, LostOptions> = {
  defaultOptions: { rounds: 1 },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const s = newMatch(players.map((p) => p.kind), { rounds: Number(options.rounds) === 3 ? 3 : 1 })
    if (options.extVersion === 1) {
      if (options.xBaseCamp === 3 || options.xBaseCamp === 5) s.camp = options.xBaseCamp
      if (options.xSurveyPass === true) s.surveys = [null,null]
    }
    deal(s, randInt(rng, 2), rng, null)
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (seat !== 0 && seat !== 1) return '座位不对'
    if (s.phase === 'rest') {
      if (action.type === 'next') return s.restUntil && ctx.now >= s.restUntil - SLACK ? null : '再给大家一点时间看结果'
      if (action.type !== 'ready') return '这一局已经结束，先开始下一局'
      return waitingFor(s).includes(seat) ? null : '已经准备好了，等对方'
    }
    if (action.type !== 'play' && action.type !== 'draw') return '现在不能这样做'
    if (seat !== s.turn) return '还没轮到你'
    if (action.type === 'draw') {
      if (s.step !== 'draw') return '先出一张牌，再摸牌'
      if (action.from === 'deck') return null
      return COLORS.includes(action.from) ? pileBlock(s, action.from) : '没有这一堆牌'
    }
    if (s.step !== 'play') return '这一手已经出过牌，该摸牌了'
    const { card, to } = action
    if (!Number.isInteger(card) || card < 0 || card >= DECK_SIZE || !s.hands[seat]!.includes(card)) return '这张牌不在你手里'
    if (to === 'pile') return action.shift === undefined ? null : '弃牌不能勘测'
    if (to !== 'line') return '选择放进探险线还是弃牌'
    return routeBlock(s, seat, card, action.shift)
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (action.type === 'play') playCard(s, seat, action.card, action.to, events, action.shift)
    else if (action.type === 'draw') drawCard(s, seat, action.from, ctx.now, events)
    else {
      if (action.type === 'ready') { s.ready[seat] = true; events.push({ type: 'ready', seat }) }
      const all = s.humans.every((human, i) => !human || s.ready[i])
      if (action.type === 'next' || all) deal(s, nextStarter(s), rngFrom(ctx.rand), events)
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.hands.map((_, seat) => totalOf(s, seat)), top = Math.max(...scores)
    const winners = scores.flatMap((v, seat) => (v === top ? [seat] : []))
    const how = s.options.rounds > 1 ? `${s.options.rounds} 局累计` : '牌堆摸完'
    const say = (n: number) => String(n).replace('-', '−')
    return { winners, scores, reason: winners.length > 1 ? `${how}，双方都是 ${say(top)} 分` : `${how}，${say(top)} 比 ${say(Math.min(...scores))}` }
  },
  view: (s, seat) => ({ ...s, deck: [], hands: s.hands.map((hand, i) => (i === seat ? hand : [])) }),
  // 从牌堆摸到什么只有本人知道；从弃牌堆拿的大家都看见了
  viewEvents: (events, seat) => events.map((e) => (e.type === 'draw' && e.from === 'deck' && e.seat !== seat ? { ...e, card: null } : e)),
  score: totalOf,
  deadline: (s) => (s.phase === 'rest' && s.restUntil ? { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } } : null),
  ai: decide,
}
