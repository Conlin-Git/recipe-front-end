/** 印加宝藏：同时暗选「继续深入」或「回营地」，全部选好后一起揭晓，回营的先结算，剩下的人再翻一张。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, GameResult, Seat } from '../core/types'
import { openPicks, pickProblem, revealed, seal, submit } from '../shared/simultaneous'
import { decide } from './ai'
import { bridgeSupply, canPouch, gemsLeft, GEMS, insiders, pending, relicsHidden, relicsTaken, relicValue, ROUNDS, seatsOf, seen, totalOf, TRAP_COPIES, TRAPS, type Card, type IncanAction, type IncanOptions, type IncanState, type Relic, type RoundLog, type Tile, type Trap } from './rules'

export type { IncanAction, IncanOptions, IncanState } from './rules'

/** 限时局每步多留的毫秒数：等翻牌动画放完再开始数；新一轮开场的动画更长 */
const GRACE = 2500, GRACE_ROUND = 6000

/** carried：前几轮洗进来、一直没翻到的遗物，继续留在牌堆里 */
export function buildDeck(rng: () => number, round: number, removed: readonly Trap[], carried: readonly number[] = []): Card[] {
  const cards: Card[] = GEMS.map((value) => ({ kind: 'gem', value }))
  for (const trap of TRAPS) for (let i = removed.filter((t) => t === trap).length; i < TRAP_COPIES; i++) cards.push({ kind: 'trap', trap })
  for (const id of [...carried, round - 1]) cards.push({ kind: 'relic', id })
  return shuffle(rng, cards)
}
const zeros = (n: number) => Array<number>(n).fill(0)
const blankLog = (n: number): RoundLog => ({ end: 'home', trap: null, depth: 0, gains: zeros(n), lost: zeros(n), left: 0 })
const patch = <T>(list: readonly T[], at: number, value: T): T[] => list.map((x, i) => (i === at ? value : x))

/** 开始第 round 轮：重新洗牌、全员进洞、翻第一张。第一张不可能塌方 */
function openRound(s: IncanState, round: number, rng: () => number, now: number, events: GameEvent[]): IncanState {
  // 上一轮的路还没清掉，正好用来算哪些遗物没翻到；第 1 轮之前没有遗物
  const n = s.inside.length, carried = round > 1 ? relicsHidden(s) : [], deck = buildDeck(rng, round, s.removed, carried)
  events.push({ type: 'round', round, cards: deck.length })
  const opened: IncanState = { ...s, ...(s.options.xRopeBridge ? { bridgeUsed: false } : {}), round, carried, deck, deckLeft: deck.length, path: [], inside: Array<boolean>(n).fill(true), hand: zeros(n), log: [...s.log, blankLog(n)] }
  return flip(opened, now, GRACE_ROUND, events)
}
/** 改写本轮的结算记录 */
const note = (s: IncanState, change: Partial<RoundLog>): RoundLog[] => patch(s.log, s.log.length - 1, { ...s.log.at(-1)!, ...change })

/** 翻开下一张。塌方时本轮到此为止，由调用方收尾 */
function flip(s: IncanState, now: number, grace: number, events: GameEvent[]): IncanState {
  const card = s.deck.at(-1)!, who = insiders(s), at = s.path.length
  let tile: Tile
  let hand = s.hand, each = 0
  if (card.kind === 'gem') {
    each = Math.floor(card.value / who.length)
    tile = { ...card, left: card.value % who.length }
    hand = hand.map((v, seat) => (s.inside[seat] ? v + each : v))
  } else tile = { ...card, left: card.kind === 'relic' ? 1 : 0 }
  events.push({ type: 'flip', at, tile, each, seats: who })
  const collapsed = card.kind === 'trap' && seen(s.path, card.trap) > 0
  const { limit } = s.options
  return { ...s, deck: s.deck.slice(0, -1), deckLeft: s.deckLeft - 1, path: [...s.path, tile], hand, picks: openPicks<IncanAction['type']>(s.inside.length, collapsed ? [] : who), dueAt: limit && !collapsed ? now + limit * 1000 + grace : null }
}
/** 一群人一起回营：平分路上的残留，恰好一人时带走全部遗物，然后落袋 */
function goHome(s: IncanState, leavers: Seat[], events: GameEvent[], voluntary = true): IncanState {
  const bridge = voluntary && leavers.length === 2 ? bridgeSupply(s) : 0
  const each = bridge || Math.floor(gemsLeft(s.path) / leavers.length)
  // 从最深处往洞口一路捡，除不尽的零头留在靠近洞口的牌上
  let need = bridge ? 0 : each * leavers.length
  const from: Array<{ at: number; count: number }> = []
  const path = s.path.map((t) => ({ ...t }))
  for (let at = path.length - 1; at >= 0 && need > 0; at--) {
    const t = path[at]!
    if (t.kind !== 'gem' || !t.left) continue
    const count = Math.min(t.left, need)
    t.left -= count
    need -= count
    from.push({ at, count })
  }
  const found: Array<Relic & { at: number }> = []
  if (leavers.length === 1) path.forEach((t, at) => { if (t.kind === 'relic' && t.left) { t.left = 0; found.push({ id: t.id, points: relicValue(s, t.id, relicsTaken(s) + found.length + 1), at }) } })
  const bank = s.hand.map((v, seat) => (leavers.includes(seat) ? v + each : 0))
  events.push({ type: 'home', ...(bridge ? { bridge } : {}), seats: leavers, each, bank, from, relics: found })
  return {
    ...s, ...(bridge ? { bridgeUsed: true } : {}), path,
    inside: s.inside.map((x, seat) => x && !leavers.includes(seat)),
    hand: s.hand.map((v, seat) => (leavers.includes(seat) ? 0 : v)),
    camp: s.camp.map((v, seat) => v + bank[seat]!),
    relics: found.length ? patch(s.relics, leavers[0]!, [...s.relics[leavers[0]!]!, ...found.map(({ id, points }) => ({ id, points }))]) : s.relics,
    log: note(s, { gains: s.log.at(-1)!.gains.map((v, seat) => v + bank[seat]!) }),
  }
}
/** 本轮收尾，接着开下一轮或结束整局 */
function closeRound(s: IncanState, end: RoundLog['end'], trap: Trap | null, ctx: { rand: number; now: number }, events: GameEvent[]): IncanState {
  const closed: IncanState = { ...s, log: note(s, { end, trap, depth: s.path.length, left: gemsLeft(s.path) }), picks: openPicks<IncanAction['type']>(s.inside.length, []), dueAt: null }
  events.push({ type: 'end', round: s.round, end, trap, depth: s.path.length })
  if (s.round < ROUNDS) return openRound(closed, s.round + 1, rngFrom(ctx.rand), ctx.now, events)
  events.push({ type: 'over' })
  return { ...closed, phase: 'over' }
}

function settle(s: IncanState, ctx: { rand: number; now: number }, events: GameEvent[]): IncanState {
  const { who, value } = s.picks
  const back = who.filter((seat) => value[seat] === 'back')
  events.push({ type: 'reveal', back, go: who.filter((seat) => value[seat] !== 'back') })
  let after = back.length ? goHome(s, back, events) : s
  const pouch = who.filter(seat => value[seat] === 'pouch')
  if (pouch.length) {
    events.push({ type: 'pouch', seats: pouch })
    after = {
      ...after,
      hand: after.hand.map((v, i) => pouch.includes(i) ? v - 2 : v),
      camp: after.camp.map((v, i) => v + Number(pouch.includes(i))),
      pouches: after.pouches!.map((ready, i) => ready && !pouch.includes(i)),
      log: note(after, { gains: after.log.at(-1)!.gains.map((v, i) => v + Number(pouch.includes(i))) }),
    }
  }
  if (!insiders(after).length) return closeRound(after, 'home', null, ctx, events)
  const next = flip(after, ctx.now, GRACE, events)
  const tile = next.path.at(-1)!
  if (tile.kind === 'trap' && seen(next.path, tile.trap) > 1) {
    events.push({ type: 'collapse', trap: tile.trap, seats: insiders(next), lost: next.hand })
    const buried: IncanState = { ...next, hand: zeros(next.hand.length), removed: [...next.removed, tile.trap], log: note(next, { lost: next.hand }) }
    return closeRound(buried, 'collapse', tile.trap, ctx, events)
  }
  // 牌翻完了还没塌：前面没有路，剩下的人一起走出来
  if (!next.deckLeft) return closeRound(goHome(next, insiders(next), events, false), 'empty', null, ctx, events)
  return next
}

function finish(s: IncanState): GameResult | null {
  if (s.phase !== 'over') return null
  const seats = seatsOf(s), scores = seats.map((seat) => totalOf(s, seat)), top = Math.max(...scores)
  const tied = seats.filter((seat) => scores[seat] === top)
  const most = Math.max(...tied.map((seat) => s.relics[seat]!.length))
  const winners = tied.filter((seat) => s.relics[seat]!.length === most)
  const reason = tied.length === 1 ? `带出价值 ${top} 分的宝藏` : winners.length === 1 ? `同为 ${top} 分，遗物更多` : `同为 ${top} 分，遗物也一样多，并列获胜`
  return { winners, scores, reason }
}

export const engine: GameEngine<IncanState, IncanAction, IncanOptions> = {
  defaultOptions: { limit: 0, fixed: false, openCamp: false },
  init(players, seed, options, now) {
    const n = players.length, limit = Number(options.limit)
    const blank: IncanState = {
      ...(options.extVersion === 1 && options.xSafePouch === true ? { pouches: players.map(() => true) } : {}),
      options: { ...(options.extVersion === 1 && (options.xRopeBridge === 1 || options.xRopeBridge === 2) ? { xRopeBridge: options.xRopeBridge } : {}), limit: limit === 15 || limit === 30 ? limit : 0, fixed: !!options.fixed, ...(options.openCamp === true ? { openCamp: true } : {}) }, phase: 'choose', round: 1, deck: [], deckLeft: 0, path: [],
      inside: Array<boolean>(n).fill(true), hand: zeros(n), camp: zeros(n), relics: Array.from({ length: n }, () => []), removed: [], carried: [], picks: openPicks(n), dueAt: null, log: [],
    }
    return openRound(blank, 1, rngFrom(seed), now, [])
  },
  active: pending,
  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object' || (action.type !== 'go' && action.type !== 'back' && action.type !== 'pouch')) return '请选择继续深入或回营地'
    if (!s.inside[seat]) return '你已经回营，等这一轮结束'
    if (action.type === 'pouch' && !canPouch(s, seat)) return '封袋每人仅一次，本轮见过两种陷阱且持有至少两颗宝石才可用'
    return pickProblem(s.picks, seat)
  },
  reduce(s, seat, action, ctx) {
    const next: IncanState = { ...s, picks: submit(s.picks, seat, action.type) }
    // 只说谁选好了，不说选了什么
    const events: GameEvent[] = [{ type: 'pick', seat }]
    return { state: revealed(next.picks) ? settle(next, ctx, events) : next, events }
  },
  result: finish,
  ai: decide,
  view(s, seat) {
    const view = { ...s, deck: [], picks: seal(s.picks, seat) }
    if (s.phase === 'over' || s.options.openCamp) return view
    const mask = (row: number[]) => row.map((n, i) => i === seat ? n : 0)
    return { ...view, camp: mask(s.camp), log: s.log.map(entry => ({ ...entry, gains: mask(entry.gains) })) }
  },
  viewEvents(events, seat, s) {
    return s.phase === 'over' || s.options.openCamp ? events : events.map(e =>
      e.type === 'home' ? { ...e, bank: e.bank.map((n: number, i: number) => i === seat ? n : 0) } : e)
  },
  score: (s, seat) => s.phase === 'over' || s.options.openCamp ? totalOf(s, seat) : '营地保密',
  deadline(s) {
    const seat = pending(s)[0]
    return s.dueAt === null || seat === undefined ? null : { at: s.dueAt, seat, action: { type: 'go' } }
  },
}
