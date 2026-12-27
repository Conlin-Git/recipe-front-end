/** 谁是牛头王引擎：同时暗出一张，亮牌后从小到大依次接到四行里，接成第 6 张的人吃牛头。 */
import { rngFrom } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { openPicks, pickProblem, revealed, seal, submit, waiting } from '../shared/simultaneous'
import { think } from './ai'
import { capacity, reverseTrick, deal, HAND, type NimmtAction, type NimmtOptions, type NimmtState, playersOf, ROWS, spotFor, sumHeads, totalsOf } from './rules'

const LIMITS = [0, 33, 66]
const clone = (s: NimmtState): NimmtState => ({
  ...s, rows: s.rows.map((r) => [...r]), hands: s.hands.map((h) => [...h]), queue: s.queue.map((q) => ({ ...q })),
  seen: [...s.seen], rounds: s.rounds.map((r) => [...r]), last: s.last.map((p) => ({ ...p })),
})

/** 把队首的牌接到 row；chosen 表示哪行都接不上、自己挑的行，整行都要吃掉。left 是两头接时接在左边 */
function place(s: NimmtState, row: number, chosen: boolean, events: GameEvent[], left = false) {
  const { seat, card } = s.queue.shift()!, line = s.rows[row]!
  const eats = chosen || line.length >= capacity(s, row), heads = eats ? sumHeads(line) : 0
  const side = left ? { left } : {}
  s.rows[row] = eats ? [card] : left ? [card, ...line] : [...line, card]
  s.rounds[s.rounds.length - 1]![seat]! += heads
  s.last.push({ seat, card, row, heads, ...side })
  events.push(eats ? { type: 'take', seat, card, row, cards: line, heads, why: chosen ? 'low' : 'sixth', ...side } : { type: 'place', seat, card, row, nth: line.length + 1, ...side })
}
/** 从小到大接牌。遇到比四行都小的（两头接时是哪头都接不上的）就停下来等他选行；接完了收尾 */
function resolve(s: NimmtState, events: GameEvent[], rand: number) {
  while (s.queue.length) {
    const { row, left } = spotFor(s.rows, s.queue[0]!.card, s.options.both)
    if (row < 0) { s.phase = 'row'; events.push({ type: 'low', ...s.queue[0]! }); return }
    place(s, row, false, events, left)
  }
  if (s.trick < HAND) { s.phase = 'pick'; s.trick++; return }
  // 10 张都打完才算分：中途到了上限也要把这一局打完
  const { limit, lean } = s.options, totals = totalsOf(s), over = !limit || totals.some((t) => t >= limit)
  events.push({ type: 'round', round: s.round, gained: [...s.rounds.at(-1)!], totals, over })
  if (over) { s.phase = 'over'; return }
  Object.assign(s, deal(playersOf(s), lean, rngFrom(rand)))
  s.round++
  s.rounds.push(totals.map(() => 0))
  events.push({ type: 'deal', round: s.round, rows: s.rows.map((r) => [...r]) })
}

export const engine: GameEngine<NimmtState, NimmtAction, NimmtOptions> = {
  defaultOptions: { limit: 66, lean: false, both: false },
  init(players, seed, options) {
    const limit = LIMITS.includes(options?.limit) ? options.limit : 66, lean = options?.lean === true
    const narrow = options?.extVersion === 1 && options.xNarrowRow === true
    const market = options?.extVersion === 1 && (options.xMarketTrick === 3 || options.xMarketTrick === 5) ? options.xMarketTrick : 0
    return { options: { limit, lean, ...(narrow ? { xNarrowRow: true } : {}), ...(market ? { xMarketTrick: market } : {}), ...(options?.both === true ? { both: true } : {}) }, round: 1, rounds: [players.map(() => 0)], ...deal(players.length, lean, rngFrom(seed)) }
  },
  active: (s) => (s.phase === 'pick' ? waiting(s.picks) : s.phase === 'row' ? [s.queue[0]!.seat] : []),
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (!Number.isInteger(seat) || seat < 0 || seat >= playersOf(s)) return '你不在这局里'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (action.type === 'play') {
      if (s.phase === 'row') return '先等出了最小牌的人选一行收走'
      const why = pickProblem(s.picks, seat)
      if (why) return why
      return Number.isInteger(action.card) && s.hands[seat]!.includes(action.card) ? null : '这张牌不在你手里'
    }
    if (action.type === 'row') {
      if (s.phase !== 'row') return '现在不用选行'
      if (s.queue[0]!.seat !== seat) return '不是你选行'
      return Number.isInteger(action.row) && action.row >= 0 && action.row < ROWS ? null : '没有这一行'
    }
    return '没有这个动作'
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (action.type === 'row') {
      place(s, action.row, true, events)
      resolve(s, events, ctx.rand)
      return { state: s, events }
    }
    s.picks = submit(s.picks, seat, action.card)
    events.push({ type: 'pick', seat })
    if (!revealed(s.picks)) return { state: s, events }
    s.queue = s.picks.value.map((card, i) => ({ seat: i as Seat, card: card! })).sort((a, b) => reverseTrick(s) ? b.card - a.card : a.card - b.card)
    s.hands = s.hands.map((hand, i) => hand.filter((card) => card !== s.picks.value[i]))
    s.seen.push(...s.queue.map((q) => q.card))
    s.picks = openPicks<number>(playersOf(s))
    s.last = []
    events.push({ type: 'reveal', cards: s.queue.map((q) => ({ ...q })) })
    resolve(s, events, ctx.rand)
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const totals = totalsOf(s), least = Math.min(...totals), most = Math.max(...totals), { limit } = s.options
    return {
      winners: totals.flatMap((t, i) => (t === least ? [i] : [])),
      // 牛头是罚分，用负数表示：外壳按分数从高到低排名，吃得越少越靠前
      scores: totals.map((t) => (t ? -t : 0)),
      reason: `${limit ? `有人累计吃到 ${most} 个牛头，达到 ${limit} 的上限` : '一局打完'}，${least ? `最少的只吃了 ${least} 个` : '赢家一个都没吃'}`,
    }
  },
  ai: think,
  // 事件里只有已经亮出来的牌，暗选时只说「谁选好了」，不需要 viewEvents
  view: (s, seat) => ({ ...s, hands: s.hands.map((hand, i) => (i === seat ? hand : [])), picks: seal(s.picks, seat) }),
  score: (s, seat) => totalsOf(s)[seat] ?? 0,
}
