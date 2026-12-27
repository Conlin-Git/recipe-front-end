import { pick, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { CARDS, kindOf, WANTED } from './data'
import { bombOdds, bury, drawCard, give, type KittensAction, type KittensOptions, type KittensState, LATE, lastActor, moveOf, needsTarget, newGame, aliveSeats, pileKinds, playCards, playNope, settle, SLACK, waiting, WINDOW } from './rules'

const clone = (s: KittensState): KittensState => JSON.parse(JSON.stringify(s)) as KittensState
const isCard = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < CARDS.length
/** 按下否决的同时有人抢先一步：这次操作不算数，牌还在手里 */
const stale = (s: KittensState, on: number) => on < s.pending!.nopes.length

export const engine: GameEngine<KittensState, KittensAction, KittensOptions> = {
  defaultOptions: { quick: false },
  init(players, seed, options) {
    const s = newGame(players.map((p) => p.kind), rngFrom(seed), options?.quick === true)
    if (options?.extVersion === 1) {
      const count = options.xBottomDraw
      if (count === 1 || count === 2) s.bottom = players.map(() => count)
      if (options.xBroadcast === true) s.publicTop = null
    }
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'nope' ? waiting(s) : s.phase === 'give' ? [s.ask!.target] : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.hands.length) return '座位不对'
    if (action.type === 'settle') {
      const until = s.pending?.until ?? s.ask?.until ?? null
      return until !== null && ctx.now >= until - SLACK ? null : '还没到时间，再等等大家'
    }
    if (!s.alive[seat]) return '你已经出局了'
    const hand = s.hands[seat]!
    if (action.type === 'nope' || action.type === 'pass') {
      const p = s.pending
      if (!p) return '现在没有可以否决的行动'
      if (!Number.isInteger(action.on) || action.on < 0 || action.on > p.nopes.length) return '动作格式不正确'
      if (action.type === 'pass') return stale(s, action.on) || p.passed[seat] || lastActor(p) !== seat ? null : '刚出牌的是你，等其他人表态'
      if (!isCard(action.card) || !hand.includes(action.card)) return '这张牌不在你手里'
      if (kindOf(action.card) !== 'nope') return '这张不是否决'
      return !stale(s, action.on) && lastActor(p) === seat ? '不能否决自己刚打出的牌' : null
    }
    if (s.phase === 'nope') return '先等这张牌结算'
    if (action.type === 'give') {
      if (s.phase !== 'give') return '现在没有人向你要牌'
      if (seat !== s.ask!.target) return '被索取的不是你'
      return isCard(action.card) && hand.includes(action.card) ? null : '从自己手里挑一张'
    }
    if (s.phase === 'give') return seat === s.ask!.target ? '先挑一张牌给对方' : '等对方挑牌'
    if (seat !== s.turn) return '还没轮到你'
    if (action.type === 'bury') {
      if (s.phase !== 'bury') return '现在没有要塞回的炸弹猫'
      return Number.isInteger(action.at) && action.at >= 0 && action.at <= s.left ? null : '选一个牌堆里的位置'
    }
    if (s.phase === 'bury') return '先把炸弹猫塞回牌堆'
    if (action.type === 'draw') {
      if (action.bottom !== undefined && typeof action.bottom !== 'boolean') return '请选择摸牌位置'
      return action.bottom && (!s.bottom?.[seat] || s.left < 2) ? '从底摸需有余次且牌堆至少两张' : null
    }
    if (action.type !== 'play') return '现在不能这样做'
    const { cards } = action, target = action.target ?? null, want = action.want ?? null
    if (!Array.isArray(cards) || !cards.length) return '先选要打出的牌'
    if (!cards.every(isCard) || new Set(cards).size !== cards.length) return '动作格式不正确'
    if (!cards.every((c) => hand.includes(c))) return '这张牌不在你手里'
    const move = moveOf(cards)
    if ('why' in move) return move.why
    if (action.broadcast !== undefined && typeof action.broadcast !== 'boolean') return '请选择是否公开预报'
    if (action.broadcast && (move.what !== 'future' || s.publicTop === undefined || s.left < 4)) return '仅透视未来且牌堆至少四张可公开预报'
    if (move.what === 'five') {
      if (target !== null) return '五张组合不需要指定目标'
      if (!s.pile.length) return '弃牌堆还是空的，没有牌可以拿'
      return pileKinds(s).includes(want!) ? null : '从弃牌堆里选一种牌'
    }
    if (!needsTarget(move.what)) return target === null && want === null ? null : '这张牌不需要指定目标'
    if (target === null) return '选一名对手'
    if (!Number.isInteger(target) || target < 0 || target >= s.hands.length) return '没有这名玩家'
    if (target === seat) return '不能选自己'
    if (!s.alive[target]) return '他已经出局了'
    if (!s.counts[target]) return '他手里没有牌了'
    if (move.what !== 'triple') return want === null ? null : '只有三张同名牌才能点名要牌'
    return WANTED.includes(want!) ? null : '选一种想要的牌'
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = [], rng = rngFrom(ctx.rand)
    switch (action.type) {
      case 'play': playCards(s, seat, action, ctx.now, events); break
      case 'nope':
        if (stale(s, action.on)) events.push({ type: 'late', seat })
        else playNope(s, seat, action.card, ctx.now, events)
        break
      case 'pass':
        if (stale(s, action.on)) break
        s.pending!.passed[seat] = true
        if (!waiting(s).length) settle(s, ctx.now, rng, events)
        break
      case 'settle': {
        const p = s.pending
        if (!p) give(s, pick(rng, s.hands[s.ask!.target]!), events)
        else if (ctx.now > p.until + LATE && !p.renewed) { p.until = ctx.now + WINDOW; p.renewed = true }
        else settle(s, ctx.now, rng, events)
        break
      }
      case 'give': give(s, action.card, events); break
      case 'draw': drawCard(s, events, action.bottom); break
      case 'bury': bury(s, action.at, events); break
    }
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const winner = aliveSeats(s)[0]!, n = s.stats.defused[winner]!
    return { winners: [winner], scores: s.alive.map((a, i) => (a ? s.alive.length - 1 : s.outs.indexOf(i))), reason: n ? `拆掉 ${n} 次炸弹，成为最后一个没被炸飞的人` : '一次炸弹都没用拆，成为最后一个没被炸飞的人' }
  },
  view: (s, seat) => ({
    ...s,
    deck: [],
    hands: s.hands.map((h, i) => (i === seat ? h : [])),
    known: s.known.map((row, i) => (i === seat ? row : [])),
    pending: s.pending && { ...s.pending, passed: s.pending.passed.map((p, i) => i === seat && p) },
    ...(s.away ? { away: [] } : {}),
  }),
  viewEvents: (events, seat) => events.flatMap((e) => mask(e, seat)),
  score: (s, seat) => (s.phase === 'over' ? (s.alive[seat] ? '获胜' : '出局') : s.alive[seat] ? `${s.counts[seat]}张` : '出局'),
  deadline(s) {
    if (s.pending) return { at: s.pending.until, seat: s.pending.seat, action: { type: 'settle' } }
    return s.ask?.until ? { at: s.ask.until, seat: s.ask.target, action: { type: 'settle' } } : null
  },
  ai(s, seat, difficulty, rng) {
    const action = decide(s, seat, difficulty, rng)
    if (action.type === 'draw' && s.bottom?.[seat] && s.left > 1 && bombOdds(s, seat, s.left - 1) < bombOdds(s, seat)) return { ...action, bottom: true }
    if (action.type === 'play' && action.cards.length === 1 && kindOf(action.cards[0]!) === 'future' && s.publicTop !== undefined && s.left >= 4) return { ...action, broadcast: true }
    return action
  },
}

/** 去掉事件里不该让 seat 知道的内容 */
function mask(e: GameEvent, seat: Seat | null): GameEvent[] {
  // 慢了一步的否决会暴露他手里有否决牌，只告诉本人
  if (e.type === 'late') return e.seat === seat ? [e] : []
  if (e.type === 'draw') return [e.seat === seat ? e : { ...e, card: null }]
  if (e.type === 'peek') return [e.seat === seat ? e : { ...e, cards: null }]
  if (e.type === 'bury') return [e.seat === seat ? e : { ...e, at: null }]
  // 点名要的牌本来就是公开喊出来的；索取和偷来的只有当事两人知道
  if (e.type === 'move' && e.how !== 'name') return [e.from === seat || e.to === seat ? e : { ...e, card: null }]
  return [e]
}
