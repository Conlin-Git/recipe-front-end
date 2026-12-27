import { rngFrom } from '../core/rng'
import type { GameEngine, GameEvent } from '../core/types'
import { pickProblem, seal } from '../shared/simultaneous'
import { decide } from './ai'
import { bid, type DdzAction, type DdzOptions, type DdzState, deal, deciding, double, newMatch, pass, play, playProblem, robbing, SEATS, SLACK, timeout, totalsOf, waitingFor } from './rules'

const clone = (s: DdzState): DdzState => JSON.parse(JSON.stringify(s)) as DdzState
const among = (value: unknown, list: number[], fallback: number) => (list.includes(Number(value)) ? Number(value) : fallback)

export const engine: GameEngine<DdzState, DdzAction, DdzOptions> = {
  defaultOptions: { rounds: 3, rob: false, limit: 0, lazy: false, double: false },
  init(players, seed, options, now) {
    const s = newMatch(players.map((p) => p.kind === 'human'), { rounds: among(options.rounds, [3, 6, 9], 3), rob: !!options.rob, limit: among(options.limit, [0, 20, 30], 0), ...(options.lazy === true ? { lazy: true } : {}), ...(options.double === true ? { double: true } : {}) })
    if (options.extVersion === 1) {
      if (options.xBombCap === 1 || options.xBombCap === 2) s.options.xBombCap = options.xBombCap
      if ((options.limit === 20 || options.limit === 30) && (options.xTimeBank === 5 || options.xTimeBank === 10)) s.options.xTimeBank = options.xTimeBank
      if (s.options.xTimeBank || s.options.xBombCap) s.options.extVersion = 1
    }
    deal(s, true, rngFrom(seed), now, [])
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : s.phase === 'double' ? deciding(s) : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= SEATS) return '座位不对'
    if (s.phase === 'rest') {
      if (action.type === 'next') return ctx.now >= s.restUntil - SLACK ? null : '再给大家一点时间看结果'
      if (action.type !== 'ready') return '这一局已经打完，先开始下一局'
      return waitingFor(s).includes(seat) ? null : '已经准备好了，等其他人'
    }
    // 加倍是三家一起暗选，不分先后
    if (s.phase === 'double' && s.stakes) {
      if (action.type === 'timeout') return s.turnUntil && ctx.now >= s.turnUntil - SLACK ? null : '时间还没到'
      if (action.type !== 'double') return '先选加不加倍'
      return pickProblem(s.stakes, seat) ?? (typeof action.on === 'boolean' ? null : '只能加倍或不加倍')
    }
    if (seat !== s.turn) return '还没轮到你'
    if (action.type === 'extend') {
      if (s.phase !== 'play' || !s.options.xTimeBank || !s.bank?.[seat]) return '现在没有可用的留时牌'
      return s.turnUntil === action.until && ctx.now < s.turnUntil ? null : '这次出牌已到时或截止时间已变'
    }
    if (action.type === 'timeout') return s.turnUntil && ctx.now >= s.turnUntil - SLACK ? null : '时间还没到'
    if (s.phase === 'bid') {
      if (action.type !== 'bid') return '先决定叫不叫地主'
      const { value } = action, top = s.options.rob ? 1 : 3
      if (!Number.isInteger(value) || value < 0 || value > top) return s.options.rob ? (robbing(s) ? '只能抢或不抢' : '只能叫或不叫') : '只能叫 1、2、3 分或不叫'
      return value && !s.options.rob && value <= s.bid ? `前面已经叫了 ${s.bid} 分，要叫得更高` : null
    }
    if (action.type === 'pass') return s.last ? null : '轮到你先出，不能不出'
    if (action.type !== 'play') return '现在不能这样做'
    const { cards } = action, hand = s.hands[seat]!
    if (!Array.isArray(cards) || cards.length > 20 || cards.some((c) => typeof c !== 'string')) return '动作格式不正确'
    if (new Set(cards).size !== cards.length) return '同一张牌不能出两次'
    if (cards.some((card) => !hand.includes(card))) return '这张牌不在你手里'
    return playProblem(s, seat, cards)
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = [], rng = rngFrom(ctx.rand)
    switch (action.type) {
      case 'extend':
        s.bank![seat] = false
        s.turnUntil += s.options.xTimeBank! * 1000
        events.push({ type: 'extend', seat, until: s.turnUntil })
        break
      case 'bid': bid(s, seat, action.value, ctx.now, rng, events); break
      case 'double': double(s, seat, action.on, ctx.now, events); break
      case 'play': play(s, seat, action.cards, ctx.now, events); break
      case 'pass': pass(s, seat, ctx.now, events); break
      case 'timeout': timeout(s, ctx.now, rng, events); break
      case 'ready': s.ready[seat] = true; events.push({ type: 'ready', seat }); if (s.humans.every((h, i) => !h || s.ready[i])) deal(s, true, rng, ctx.now, events); break
      case 'next': deal(s, true, rng, ctx.now, events); break
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = totalsOf(s), top = Math.max(...scores)
    return { winners: scores.flatMap((n, i) => (n === top ? [i] : [])), scores, reason: `打完 ${s.records.length} 局，总积分最高 ${top} 分` }
  },
  /** 一局打完后剩余手牌公开；其余时候只看得到自己的手牌，底牌要等定下地主才公开，加不加倍要等三家都选完。事件里从不带秘密 */
  view: (s, seat) => (s.phase === 'rest' || s.phase === 'over' ? s : { ...s, hands: s.hands.map((hand, i) => (i === seat ? hand : [])), bottom: s.phase === 'bid' ? [] : s.bottom, ...(s.phase === 'double' && s.stakes ? { stakes: seal(s.stakes, seat) } : {}) }),
  viewEvents: (events) => events,
  score: (s, seat) => totalsOf(s)[seat]!,
  deadline(s) {
    if (s.phase === 'rest') return { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } }
    return s.turnUntil ? { at: s.turnUntil, seat: deciding(s)[0] ?? s.turn, action: { type: 'timeout' } } : null
  },
  ai: (view, seat, difficulty, rng) => decide(view, seat, difficulty, rng),
}
