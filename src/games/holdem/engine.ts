/** 德州扑克（无限注，纯积分）的引擎入口：校验、推进、脱敏、限时。流程在 rules.ts，牌型在 poker.ts，AI 在 ai.ts。 */
import { randInt, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent } from '../core/types'
import { decide } from './ai'
import { act, alive, CLOCKS, deal, HANDS, type HoldemAction, type HoldemOptions, type HoldemState, legal, newMatch, SLACK_MS, STACKS, waitingFor } from './rules'

const clone = (s: HoldemState): HoldemState => JSON.parse(JSON.stringify(s)) as HoldemState
/** 房规来自网络，不认识的值一律换回默认 */
function clean(o: HoldemOptions): HoldemOptions {
  const one = (list: number[], value: unknown, fallback: number) => (list.includes(Number(value)) ? Number(value) : fallback)
  const hands = one(HANDS, o.hands, 10)
  // 打到只剩一人时必须涨盲注，否则可能永远打不完
  const open = o.extVersion === 1 && (o.xOpenEvery === 3 || o.xOpenEvery === 5)
  const loan = o.extVersion === 1 && (o.clock === 20 || o.clock === 40) && (o.xBetClock === 1 || o.xBetClock === 2)
  return { ...(open || loan ? { extVersion: 1 } : {}), ...(open ? { xOpenEvery: o.xOpenEvery } : {}),
    ...(loan ? { xBetClock: o.xBetClock } : {}), stack: one(STACKS, o.stack, 1000), hands, rising: !hands || o.rising !== false, clock: one(CLOCKS, o.clock, 0), ...(o.bounty === true ? { bounty: true } : {}) }
}
const BETS = ['fold', 'check', 'call', 'raise', 'allin', 'timeout', 'borrow']

export const engine: GameEngine<HoldemState, HoldemAction, HoldemOptions> = {
  defaultOptions: { stack: 1000, hands: 10, rising: true, clock: 0, bounty: false },
  init(players, seed, options, now) {
    const rng = rngFrom(seed), s = newMatch(players.map((p) => p.kind === 'human'), clean(options), randInt(rng, players.length))
    deal(s, rng, now, [])
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object' || Array.isArray(action)) return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.players.length) return '你不在这局里'
    const { type } = action, p = s.players[seat]!
    if (s.phase === 'rest') {
      if (type === 'next') return ctx.now >= s.restUntil - SLACK_MS ? null : '再给大家一点时间看结果'
      if (type === 'show') return !p.cards.length ? '这一手你没有底牌' : p.shown ? '你的底牌已经亮出来了' : null
      if (type !== 'ready') return '这一手已经结束，等下一手发牌'
      return waitingFor(s).includes(seat) ? null : p.out ? '你已经出局，接下来看他们打' : '已经准备好了，等其他人'
    }
    if (!BETS.includes(type)) return '现在不能这样做'
    if (seat !== s.turn) return p.out ? '你已经出局' : p.folded ? '这一手你已经弃牌' : '还没轮到你'
    if (type === 'borrow') {
      if (!s.bank?.left[seat] || s.bank.debt[seat] || s.bank.repaying) return '这次不能再借时'
      return s.dueAt === null || ctx.now >= s.dueAt ? '已到下注截止时间' : null
    }
    if (type === 'timeout') {
      if (s.dueAt === null || ctx.now < s.dueAt - SLACK_MS) return '还没到时间'
      // 只有一位真人时，悔棋可能回到早就过点的局面：不再催他
      return ctx.local && s.humans.filter(Boolean).length < 2 && ctx.now > s.dueAt + SLACK_MS ? '已经过了限时，慢慢想' : null
    }
    const { owe, target, canRaise, min, max, why } = legal(s, seat)
    if (type === 'fold') return null
    if (type === 'check') return owe ? `前面有人下注，要跟 ${owe} 才能留下` : null
    if (type === 'call') return owe ? null : '不用跟注，直接过牌就行'
    if (type === 'allin') return canRaise || max <= target ? null : why
    const { to } = action as { to: unknown }
    if (!Number.isInteger(to)) return '加注数额要是整数'
    if (!canRaise) return why
    if ((to as number) > max) return `筹码不够，最多加到 ${max}`
    return (to as number) < min ? `至少要加到 ${min}` : null
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (action.type === 'borrow') {
      s.bank!.left[seat]!--
      s.bank!.debt[seat] = true
      s.dueAt! += 10000
    } else if (s.phase === 'bet') act(s, seat, action, ctx.now, events)
    else if (action.type === 'show') {
      s.players[seat]!.shown = true
      events.push({ type: 'show', seat, cards: s.players[seat]!.cards, name: null, how: 'free' })
    } else {
      if (action.type === 'ready') { s.ready[seat] = true; events.push({ type: 'ready', seat }) }
      if (action.type === 'next' || alive(s).every((i) => !s.humans[i] || s.ready[i])) deal(s, rngFrom(ctx.rand), ctx.now, events)
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.players.map((p) => p.stack), best = Math.max(...scores), winners = scores.flatMap((v, i) => (v === best ? [i] : []))
    return { winners, scores, reason: alive(s).length === 1 ? `第 ${s.hand} 手赢下全场的筹码` : `打满 ${s.hand} 手，${winners.length > 1 ? '并列' : ''}筹码最多，剩 ${best} 分` }
  },
  // 牌堆、烧牌、没亮的底牌都不下发，这一手结束后也一样
  view: (s, seat) => ({ ...s, deck: [], burnt: [], players: s.players.map((p, i) => (i === seat || p.shown ? p : { ...p, cards: [] })) }),
  score: (s, seat) => s.players[seat]!.stack,
  deadline(s) {
    if (s.phase === 'bet') return s.dueAt === null ? null : { at: s.dueAt, seat: s.turn, action: { type: 'timeout' } }
    return s.phase === 'rest' ? { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } } : null
  },
  ai: decide,
}
