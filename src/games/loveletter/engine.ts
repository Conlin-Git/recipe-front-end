import { randInt, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { COUNTESS, GUARD, GUESSES, MAID, nameOfCard, PRINCE } from './data'
import { deal, type LoveAction, type LoveOptions, type LoveState, mustCountess, needsTarget, newMatch, play, starterOf, targetsOf, waitingFor } from './rules'

const clone = (s: LoveState): LoveState => JSON.parse(JSON.stringify(s)) as LoveState
/** 到点推进时允许的时钟误差 */
const SLACK = 1500

export const engine: GameEngine<LoveState, LoveAction, LoveOptions> = {
  defaultOptions: { fast: true },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const s = newMatch(players.map((p) => p.kind), { fast: !!options.fast })
    if (options.extVersion === 1 && options.xOpenSearch === true) s.search = players.map(() => true)
    if (options.extVersion === 1 && options.xScout === true) s.scout = true
    deal(s, randInt(rng, players.length), rng, null)
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.players.length) return '座位不对'
    if (s.phase === 'rest') {
      if (action.type === 'next') return s.restUntil && ctx.now >= s.restUntil - SLACK ? null : '再给大家一点时间看结果'
      if (action.type !== 'ready') return '这一局已经结束，先开始下一局'
      return waitingFor(s).includes(seat) ? null : '已经准备好了，等其他人'
    }
    if (action.type !== 'play') return '现在不能这样做'
    if (seat !== s.turn) return s.players[seat]!.out ? '你这一局已经出局' : '还没轮到你'
    const { card } = action, target = action.target ?? null, guess = action.guess ?? null
    const { hand } = s.players[seat]!
    if (!Number.isInteger(card) || !hand.includes(card)) return '这张牌不在你手里'
    if (card !== COUNTESS && mustCountess(hand)) return '手里有国王或王子，必须打出女伯爵'
    const targets = targetsOf(s, seat, card)
    if (action.scout !== undefined && (action.scout !== true || !s.scout || card !== MAID || !s.left)) return '侍女探路需要牌堆仍有牌'
    if (action.second !== undefined && (!s.search?.[seat] || card !== GUARD || !targets.length || !GUESSES.includes(action.second) || action.second === guess)) return '公开搜查需要合法目标和两个不同的非卫兵角色'
    if (!targets.length) {
      if (target !== null || guess !== null) return needsTarget(card) ? '其他人都被侍女保护着，这张牌没有目标' : `${nameOfCard(card)}不需要指定目标`
      return null
    }
    if (target === null) return card === PRINCE ? '选一名玩家弃牌重摸' : '选一名对手'
    if (!Number.isInteger(target) || target < 0 || target >= s.players.length) return '没有这名玩家'
    if (!targets.includes(target)) return s.players[target]!.out ? '他已经出局了' : target === seat ? '不能选自己' : '他被侍女保护着，不能选'
    if (card !== GUARD) return guess === null ? null : '只有卫兵需要猜牌'
    if (guess === GUARD) return '不能猜卫兵'
    return GUESSES.includes(guess as number) ? null : '选一个要猜的角色'
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (action.type === 'play') play(s, seat, action, ctx.now, events)
    else {
      if (action.type === 'ready') { s.ready[seat] = true; events.push({ type: 'ready', seat }) }
      const all = s.humans.every((h, i) => !h || s.ready[i])
      if (action.type === 'next' || all) deal(s, starterOf(s), rngFrom(ctx.rand), events)
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const each = s.winners.length > 1 ? '同时' : ''
    return { winners: s.winners, scores: s.badges, reason: `${s.round} 局之后，${each}集齐 ${s.goal} 枚好感徽章` }
  },
  view: ({ scoutPeek, ...s }, seat) => ({
    ...s,
    ...(scoutPeek && seat === scoutPeek.viewer && scoutPeek.target === s.turn && scoutPeek.round === s.round && s.phase === 'play' ? { scoutPeek } : {}),
    deck: [],
    aside: null,
    players: s.players.map((p, i) => (i === seat ? p : { ...p, hand: [] })),
    known: s.known.map((row, i) => (i === seat ? row : row.map((card, j) => (j === seat && s.shown[j]!.includes(i) ? card : null)))),
    shown: s.shown.map((list, i) => (i === seat ? list : [])),
  }),
  viewEvents: (events, seat) => events.map((e) => mask(e, seat)),
  score: (s, seat) => `${s.badges[seat]}/${s.goal}`,
  deadline: (s) => (s.phase === 'rest' && s.restUntil ? { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } } : null),
  ai: decide,
}

/** 去掉事件里不该让 seat 看到的牌 */
function mask(e: GameEvent, seat: Seat | null): GameEvent {
  if (e.type === 'draw' || e.type === 'peek' || e.type === 'scout') return e.seat === seat ? e : { ...e, card: null }
  if (e.type === 'swap') return e.seat === seat || e.target === seat ? e : { ...e, gave: null, got: null }
  // 比输的人会出局亮牌，赢家和打平的牌只有双方知道
  if (e.type === 'duel') return e.seat === seat || e.target === seat ? e : { ...e, mine: e.loser === e.seat ? e.mine : null, theirs: e.loser === e.target ? e.theirs : null }
  return e
}
