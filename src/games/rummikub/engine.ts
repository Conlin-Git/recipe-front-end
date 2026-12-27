/** 拉密引擎：一次提交整个新桌面，由 tableProblem 统一校验；牌池顺序在发牌时定好，之后不再用随机数。 */
import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { think } from './ai'
import { changedSets, HAND, isTile, openingPoints, playedTiles, type RoundRecord, type RummiAction, type RummiOptions, type RummiState, sumPips, playProblem, OPEN_POINTS, TILES, totalsOf, waitingFor } from './rules'

const ROUNDS = [1, 3], LIMITS = [0, 60, 120]
/** 上一手的动效演完才开始计时 */
const GRACE_MS = 1000
/** 多人局间最多等这么久 */
const REST_MS = 25_000
/** 到点推进时允许的时钟误差 */
const SLACK_MS = 100

const clone = (s: RummiState): RummiState => ({
  ...s, hands: s.hands.map((h) => [...h]), counts: [...s.counts], pool: [...s.pool], table: s.table.map((x) => [...x]), opened: [...s.opened],
  marks: s.marks.map((m) => [...m]), fresh: [...s.fresh], rounds: [...s.rounds], ready: [...s.ready],
})
const due = (s: RummiState, now: number) => (s.options.limit ? now + s.options.limit * 1000 + GRACE_MS : null)

function deal(s: RummiState, first: Seat, rng: () => number, now: number) {
  const n = s.humans.length, deck = shuffle(rng, Array.from({ length: TILES }, (_, i) => i))
  s.phase = 'play'
  s.round++
  s.first = s.turn = first
  s.turns = 0
  s.hands = Array.from({ length: n }, () => deck.splice(-HAND))
  s.counts = s.hands.map((h) => h.length)
  s.pool = deck
  s.left = deck.length
  s.table = []
  s.opened = s.hands.map(() => false)
  if (s.options.xSoftOpen) s.restricted = s.hands.map(() => false)
  if (s.options.xReserveSet) { s.reserves = s.hands.map(() => true); s.locks = [] }
  s.passes = 0
  s.marks = s.hands.map(() => [])
  s.fresh = s.hands.map(() => null)
  s.ready = s.hands.map(() => false)
  s.restUntil = 0
  s.dueAt = due(s, now)
}

/**
 * 一局的得分：输家记负的「自己剩牌点数 - 赢家剩牌点数」，赢家收下所有输家之和，全桌相加为 0。
 * 有人出完手牌时赢家剩 0 点，差值就是输家自己的点数；牌池摸空时赢家手里也有牌，要先扣掉。
 * 并列的赢家平分；除不尽的零头从本局先手起按座位顺序各多得 1 分。
 */
export function settle(pips: readonly number[], winners: readonly Seat[], first: Seat): number[] {
  const n = pips.length, low = pips[winners[0]!]!, pot = pips.reduce((sum, p, i) => sum + (winners.includes(i) ? 0 : p - low), 0)
  const order = Array.from({ length: n }, (_, i) => (first + i) % n).filter((i) => winners.includes(i)), each = Math.floor(pot / order.length)
  const scores = pips.map((p) => low - p)
  order.forEach((seat, i) => { scores[seat] = each + (i < pot % order.length ? 1 : 0) })
  return scores
}
function finish(s: RummiState, how: RoundRecord['how'], now: number, events: GameEvent[]) {
  const pips = s.hands.map(sumPips), least = Math.min(...pips)
  const winners = how === 'out' ? [s.turn] : pips.flatMap((p, i) => (p === least ? [i] : []))
  const record: RoundRecord = { scores: settle(pips, winners, s.first), pips, winners, how }
  s.rounds.push(record)
  s.dueAt = null
  const over = s.rounds.length >= s.options.rounds
  s.phase = over ? 'over' : 'rest'
  // 只有一位真人时一直等他看完，多人时到点自动继续
  s.restUntil = !over && s.humans.filter(Boolean).length > 1 ? now + REST_MS : 0
  events.push({ type: 'round', round: s.round, winners, how, scores: record.scores, over })
}
function pass(s: RummiState, now: number) {
  s.turn = (s.turn + 1) % s.humans.length
  if (s.locks) s.locks = s.locks.filter(lock => lock.seat !== s.turn)
  s.turns++
  s.dueAt = due(s, now)
}

export const engine: GameEngine<RummiState, RummiAction, RummiOptions> = {
  defaultOptions: { rounds: 1, limit: 0 },
  init(players, seed, options, now) {
    const rounds = Number(options?.rounds), limit = Number(options?.limit), rng = rngFrom(seed)
    const s: RummiState = {
      options: {
        ...(options?.extVersion === 1 && (options.xSoftOpen === 24 || options.xSoftOpen === 27) ? { xSoftOpen: options.xSoftOpen } : {}),
        ...(options?.extVersion === 1 && options.xReserveSet === true ? { xReserveSet: true } : {}),
        rounds: ROUNDS.includes(rounds) ? rounds : 1, limit: LIMITS.includes(limit) ? limit : 0 },
      phase: 'play', round: 0, first: 0, turn: 0, turns: 0, hands: [], counts: [], pool: [], left: 0, table: [], opened: [], passes: 0, marks: [], fresh: [], dueAt: null,
      rounds: [], humans: players.map((p) => p.kind === 'human'), ready: [], restUntil: 0,
    }
    deal(s, randInt(rng, players.length), rng, now)
    return s
  },
  active: (s) => (s.phase === 'over' ? [] : s.phase === 'rest' ? waitingFor(s) : [s.turn]),
  validate(s, seat, action, ctx) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.humans.length) return '你不在这局里'
    const { type } = action
    if (s.phase === 'rest') {
      if (type === 'next') return s.restUntil && ctx.now >= s.restUntil - SLACK_MS ? null : '再给大家一点时间看结果'
      if (type !== 'ready') return '这一局已经结束，先开始下一局'
      return waitingFor(s).includes(seat) ? null : '已经准备好了，等其他人'
    }
    if (type === 'ready' || type === 'next') return '这一局还没打完'
    if (seat !== s.turn) return '还没轮到你'
    if (type === 'timeout') return s.dueAt !== null && ctx.now >= s.dueAt - SLACK_MS ? null : '时间还没到'
    if (type === 'draw') return s.left ? null : '牌池空了，不出牌就选「过」'
    if (type === 'pass') return s.left ? '牌池还有牌，不出牌就摸一张' : null
    if (type !== 'play') return '没有这个动作'
    const { table } = action
    // 先按总张数封顶，再逐张检查：联机时动作来自别人的浏览器，不能让超大的数组拖慢房主
    if (!Array.isArray(table) || table.length > TILES || !table.every((set) => Array.isArray(set) && set.length > 0 && set.length <= TILES)) return '桌面格式不正确'
    if (table.reduce((sum, set) => sum + set.length, 0) > TILES || !table.every((set) => Array.from(set).every(isTile))) return '桌面上有不存在的牌'
    return playProblem(s, seat, table, action.reserve)
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state), events: GameEvent[] = []
    if (action.type === 'ready' || action.type === 'next') {
      if (action.type === 'ready') { s.ready[seat] = true; events.push({ type: 'ready', seat }) }
      if (action.type === 'next' || s.humans.every((h, i) => !h || s.ready[i])) {
        deal(s, (s.first + 1) % s.humans.length, rngFrom(ctx.rand), ctx.now)
        events.push({ type: 'deal', round: s.round, first: s.first })
      }
      return { state: s, events }
    }
    if (s.restricted?.[seat]) s.restricted = s.restricted.map((v, i) => i !== seat && v)
    if (action.type === 'play') {
      const tiles = playedTiles(s.table, action.table), opening = !s.opened[seat], kept = new Set(s.table.flat())
      const points = opening ? openingPoints(s.table, action.table) : 0
      const moved = changedSets(s.table, action.table).flatMap((i) => action.table[i]!.filter((t) => kept.has(t)))
      s.table = action.table.map((set) => [...set])
      s.hands[seat] = s.hands[seat]!.filter((t) => !tiles.includes(t))
      s.counts[seat] = s.hands[seat]!.length
      s.opened[seat] = true
      if (s.restricted && opening && points < OPEN_POINTS) s.restricted = s.restricted.map((v, i) => i === seat || v)
      if (action.reserve !== undefined) {
        s.locks = [...s.locks!, { seat, tiles: [...action.table[action.reserve]!] }]
        s.reserves = s.reserves!.map((v, i) => i !== seat && v)
      }
      s.passes = 0
      s.marks[seat] = tiles
      s.fresh[seat] = null
      events.push({ type: 'play', seat, tiles, moved, opening, points, ...(action.reserve !== undefined ? { reserve: action.reserve } : {}) })
      if (!s.counts[seat]) finish(s, 'out', ctx.now, events)
      else pass(s, ctx.now)
      return { state: s, events }
    }
    const late = action.type === 'timeout', tile = s.pool.pop()
    s.marks[seat] = []
    s.fresh[seat] = tile ?? null
    if (tile !== undefined) {
      s.hands[seat]!.push(tile)
      s.counts[seat]!++
      s.left = s.pool.length
      events.push({ type: 'draw', seat, tile, late })
    } else {
      s.passes++
      events.push({ type: 'pass', seat, late })
    }
    if (s.passes >= s.humans.length) finish(s, 'stuck', ctx.now, events)
    else pass(s, ctx.now)
    return { state: s, events }
  },
  result(s) {
    if (s.phase !== 'over') return null
    const scores = totalsOf(s), last = s.rounds.at(-1)!
    if (s.rounds.length > 1) {
      const top = Math.max(...scores)
      return { winners: scores.flatMap((v, i) => (v === top ? [i] : [])), scores, reason: `打满 ${s.rounds.length} 局，累计总分最高` }
    }
    const pot = last.pips.reduce((sum, p, i) => sum + (last.winners.includes(i) ? 0 : p), 0)
    return {
      winners: last.winners, scores,
      reason: last.how === 'out' ? `最先出完手牌，收下其他人剩牌的 ${pot} 分` : `牌池摸空，所有人都过了一次，手里剩 ${Math.min(...last.pips)} 点的人最少，其他人按多出的点数记负分`,
    }
  },
  ai: think,
  view: (s, seat) => ({ ...s, pool: [], hands: s.hands.map((h, i) => (i === seat ? h : [])), fresh: s.fresh.map((t, i) => (i === seat ? t : null)) }),
  // 出牌都摆在桌上，只有摸到的牌要藏起来
  viewEvents: (events, seat) => events.map((e) => (e.type === 'draw' && e.seat !== seat ? { ...e, tile: null } : e)),
  score: (s, seat) => (s.phase === 'over' ? totalsOf(s)[seat]! : `${s.counts[seat]}张`),
  deadline(s) {
    if (s.phase === 'play') return s.dueAt === null ? null : { at: s.dueAt, seat: s.turn, action: { type: 'timeout' } }
    return s.phase === 'rest' && s.restUntil ? { at: s.restUntil, seat: waitingFor(s)[0] ?? 0, action: { type: 'next' } } : null
  },
}
