/** 规则引擎：纯函数。随机只来自种子和 ctx.rand。 */
import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, GameResult, Seat } from '../core/types'
import { decide } from './ai'
import { COLORS, DECK, GLOBE_BONUS, KINDS, LOCO, LONGEST_BONUS, POINTS, TICKETS, TRACKS } from './data'
import { longest } from './graph'
import {
  HUBS, hubBonus, canDeck, canDraw, FLUSH, isMade, LOW, MARKET, minKeep, OFFER, ownedBy, passReason, payments, START_CARDS, spend, sum, takeReason, trackReason, TRAINS,
  type Player, type RailAction, type RailOptions, type RailState,
} from './rules'

type Rng = () => number
const copy = (s: RailState): RailState => ({
  ...s,
  players: s.players.map((p) => ({ ...p, hand: p.hand && [...p.hand], tickets: p.tickets && [...p.tickets], offer: p.offer && [...p.offer], seen: [...p.seen] })),
  owner: [...s.owner], market: [...s.market], deck: [...s.deck], discard: [...s.discard], pile: [...s.pile],
})
/** 张数跟着内容走，只在这里改 */
function sync(s: RailState) {
  s.deckLeft = s.deck.length
  s.pileLeft = s.pile.length
  for (const p of s.players) { p.cards = sum(p.hand!); p.ticketCount = p.tickets!.length; p.offerCount = p.offer?.length ?? 0 }
}

/** 从牌堆翻一张；空了就把弃牌洗回去，都没有时返回 null */
function pull(s: RailState, rng: Rng, events: GameEvent[]): number | null {
  if (!s.deck.length) {
    const back = s.discard.flatMap((n, kind) => Array<number>(n).fill(kind))
    if (!back.length) return null
    s.deck = shuffle(rng, back)
    s.discard = Array<number>(KINDS).fill(0)
    events.push({ type: 'shuffle', count: back.length })
  }
  return s.deck.pop()!
}
/** 重翻次数上限：正常一两次就够，只是防止极端牌序下没完没了 */
const MAX_FLUSH = 12
/** 补满五张明牌；机车达到三张就全部弃掉重翻。剩下的牌怎么翻都凑不出合格的五张时停手 */
function refill(s: RailState, rng: Rng, events: GameEvent[]) {
  for (let round = 0; ; round++) {
    for (let i = 0; i < MARKET; i++) {
      if (s.market[i] !== null) continue
      const card = pull(s, rng, events)
      if (card === null) break
      s.market[i] = card
      events.push({ type: 'reveal', slot: i, card })
    }
    const open = s.market.filter((c) => c !== null)
    if (open.filter((c) => c === LOCO).length < FLUSH) return
    const plain = [...open, ...s.deck].filter((c) => c !== LOCO).length + sum(COLORS.map((c) => s.discard[c]!))
    // 五张里最多两张机车，至少要有三张普通牌；一张都没得换也没必要弃
    if (plain < MARKET - FLUSH + 1 || s.deck.length + sum(s.discard) === 0) return
    for (const c of open) s.discard[c]!++
    s.market = Array<null>(MARKET).fill(null)
    events.push({ type: 'flush', cards: open })
    if (round >= MAX_FLUSH) {
      // 极端牌序下从同一牌池保底取三张普通牌，再随机补足并打乱市场。
      const pool = shuffle(rng, [...s.deck, ...s.discard.flatMap((n, i) => Array<number>(n).fill(i))])
      const required: number[] = []
      while (required.length < MARKET - FLUSH + 1) required.push(pool.splice(pool.findIndex(c => c !== LOCO), 1)[0]!)
      const row = shuffle(rng, [...required, ...pool.splice(0, MARKET - required.length)])
      s.deck = pool
      s.discard.fill(0)
      events.push({ type: 'shuffle', count: pool.length + row.length })
      row.forEach((card, slot) => { s.market[slot] = card; events.push({ type: 'reveal', slot, card }) })
      return
    }
  }
}

const passed = (n: number, from: number) => (from + 1) % n
/** 走完一个回合：最后一轮倒数，或者触发最后一轮，再轮到下一位 */
function endTurn(s: RailState, seat: Seat, events: GameEvent[]) {
  s.turns++
  s.phase = 'turn'
  if (s.lastTurns !== null) s.lastTurns--
  else if (s.players[seat]!.trains <= LOW) {
    // 包括触发的人在内，每人再走一回合
    s.lastTurns = s.players.length
    s.lastBy = seat
    events.push({ type: 'last', seat, trains: s.players[seat]!.trains })
  }
  if (s.lastTurns === 0 || s.passes >= s.players.length) return settle(s, events)
  s.turn = passed(s.players.length, seat)
}
function settle(s: RailState, events: GameEvent[]) {
  const best = s.players.map((_, seat) => longest(ownedBy(s, seat)))
  const top = Math.max(...best.map((b) => b.length))
  const done = s.players.map((p, seat) => p.tickets!.filter((t) => isMade(s, seat, t))), busiest = Math.max(...done.map((list) => list.length))
  s.phase = 'over'
  s.tally = s.players.map((p, seat) => {
    const made = done[seat]!
    const worth = (list: number[]) => sum(list.map((t) => TICKETS[t]!.points))
    const gained = worth(made), lost = gained - worth(p.tickets!), bonus = top > 0 && best[seat]!.length === top ? LONGEST_BONUS : 0
    // 并列都得；全场一张都没完成就不发
    const globe = s.globe && busiest > 0 && made.length === busiest ? GLOBE_BONUS : 0
    return { rail: p.score, gained, lost: lost || 0, bonus, ...(s.globe ? { globe } : {}), total: p.score + gained + lost + bonus + globe, made, longest: best[seat]!.length, trail: best[seat]!.tracks }
  })
  events.push({ type: 'over' })
}

const DEFAULTS: RailOptions = { trains: TRAINS, globe: false }
const isInt = (v: unknown, below: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < below

export const engine: GameEngine<RailState, RailAction, RailOptions> = {
  defaultOptions: DEFAULTS,

  init(players, seed, options) {
    const rng = rngFrom(seed), n = players.length
    const deck = shuffle(rng, DECK)
    // 每人两张普通票加一张长线；没发出去的长线不再使用，免得中途抽到根本来不及修
    const long = shuffle(rng, TICKETS.filter((t) => t.long).map((t) => t.id)), pile = shuffle(rng, TICKETS.filter((t) => !t.long).map((t) => t.id))
    const trains = isInt(options.trains, 61) && options.trains >= 10 ? options.trains : TRAINS
    const hub = options.extVersion === 1 && (options.xHubBonus === 2 || options.xHubBonus === 3) ? options.xHubBonus : 0
    const interline = options.extVersion === 1 && (options.xInterline === 1 || options.xInterline === 2) ? options.xInterline : 0
    const s: RailState = {
      ...(hub ? { hub:{ city:HUBS[randInt(rngFrom(seed), HUBS.length)]!, bonus:hub, winner:null } } : {}),
      phase: 'setup', turn: randInt(rng, n), owner: TRACKS.map(() => null), market: Array<null>(MARKET).fill(null), deck, deckLeft: 0, discard: Array<number>(KINDS).fill(0), pile, pileLeft: 0,
      lastTurns: null, lastBy: null, passes: 0, turns: 0, tally: null, globe: !!options.globe,
      players: players.map((): Player => {
        const hand = Array<number>(KINDS).fill(0)
        for (const card of deck.splice(-START_CARDS)) hand[card]!++
        return { ...(interline ? { interline } : {}), trains, score: 0, hand, cards: 0, tickets: [], ticketCount: 0, offer: [long.pop()!, ...pile.splice(-(OFFER - 1))], offerCount: 0, seen: Array<number>(KINDS).fill(0) }
      }),
    }
    refill(s, rng, [])
    sync(s)
    return s
  },

  active: (s) => (s.phase === 'over' ? [] : s.phase === 'setup' ? s.players.flatMap((p, seat) => (p.offerCount ? [seat] : [])) : [s.turn]),

  validate(s, seat, action) {
    if (s.phase === 'over') return '对局已经结束'
    if (!action || typeof action !== 'object' || Array.isArray(action)) return '动作格式不正确'
    const p = isInt(seat, s.players.length) ? s.players[seat] : null
    if (!p) return '座位不对'
    if (s.phase === 'setup' ? !p.offerCount : seat !== s.turn) return s.phase === 'setup' ? '你已经选好了，等其他人' : '还没轮到你'
    if (s.phase === 'setup' || s.phase === 'tickets') {
      if (action.type !== 'keep') return '先决定留下哪些车票'
      const { tickets } = action
      if (!Array.isArray(tickets) || tickets.some((t) => !p.offer!.includes(t)) || new Set(tickets).size !== tickets.length) return '只能从刚抽到的车票里选'
      const least = minKeep(s, seat)
      return tickets.length < least ? `至少留下 ${least} 张车票` : null
    }
    switch (action.type) {
      case 'take': return isInt(action.slot, MARKET) ? takeReason(s, action.slot) : '请选择一张明牌'
      case 'deck': return canDeck(s) ? null : '牌堆和弃牌都空了'
      case 'claim': {
        if (s.phase === 'second') return '还要再摸一张车厢牌'
        const { track, color, locos } = action
        if (!isInt(track, TRACKS.length)) return '没有这条线路'
        const why = trackReason(s, seat, track)
        // 这里的原因直接弹给玩家看，没有地方把 @座位 换成名字
        if (why) return why.replace(/@\d+/g, '别人')
        const { len, color: paint } = TRACKS[track]!
        if (!isInt(locos, len + 1)) return '机车张数不对'
        if (locos === len ? color !== null : !isInt(color, LOCO)) return locos === len ? '全部用机车时不用再选颜色' : '请选择用哪种颜色的车厢'
        if (color !== null && paint !== null && color !== paint) return '颜色和这条线路对不上'
        return payments(p.hand!, track, p.interline).some(x => x.color === color && x.locos === locos && x.pair === action.pair) ? null : '手里的牌不够'
      }
      case 'tickets': return s.phase === 'second' ? '还要再摸一张车厢牌' : s.pileLeft ? null : '车票已经抽完了'
      case 'pass': return passReason(s, seat)
      case 'keep': return '现在没有要选的车票'
      default: return '动作格式不正确'
    }
  },

  reduce(state, seat, action, ctx) {
    const s = copy(state), rng = rngFrom(ctx.rand), events: GameEvent[] = [], p = s.players[seat]!
    /** 摸到一张之后：第一张且还有得摸就继续，否则回合结束 */
    const drew = (whole: boolean) => {
      s.passes = 0
      sync(s)
      if (s.phase === 'turn' && !whole) { s.phase = 'second'; if (canDraw(s)) return }
      endTurn(s, seat, events)
    }
    switch (action.type) {
      case 'take': {
        const card = s.market[action.slot]!
        p.hand![card]!++
        p.seen[card]!++
        s.market[action.slot] = null
        events.push({ type: 'take', seat, slot: action.slot, card })
        refill(s, rng, events)
        drew(card === LOCO)
        break
      }
      case 'deck': {
        const card = pull(s, rng, events)!
        p.hand![card]!++
        events.push({ type: 'draw', seat, card })
        // 明牌有空位说明之前牌不够，洗回弃牌后顺手补上
        refill(s, rng, events)
        drew(false)
        break
      }
      case 'claim': {
        const { len } = TRACKS[action.track]!, paid = spend(action.track, action), before = p.tickets!.filter((t) => isMade(s, seat, t))
        paid.forEach((n, kind) => { p.hand![kind]! -= n; s.discard[kind]! += n; p.seen[kind] = Math.max(0, p.seen[kind]! - n) })
        s.owner[action.track] = seat
        p.trains -= len
        if (action.pair !== undefined) p.interline!--
        const bonus = hubBonus(s, seat)
        if (bonus) s.hub = { ...s.hub!, winner:seat }
        p.score += POINTS[len]! + bonus
        s.passes = 0
        events.push({ type: 'claim', seat, track: action.track, paid, points: POINTS[len]! + bonus, ...(bonus ? { hub:bonus } : {}), ...(action.pair !== undefined ? { interline:true } : {}) })
        for (const t of p.tickets!) if (!before.includes(t) && isMade(s, seat, t)) events.push({ type: 'made', seat, ticket: t })
        refill(s, rng, events)
        endTurn(s, seat, events)
        break
      }
      case 'tickets': {
        p.offer = s.pile.splice(-OFFER)
        s.phase = 'tickets'
        s.passes = 0
        events.push({ type: 'offer', seat, tickets: [...p.offer], count: p.offer.length })
        break
      }
      case 'keep': {
        const back = p.offer!.filter((t) => !action.tickets.includes(t))
        p.tickets!.push(...action.tickets)
        // 牌堆从末尾抽，放回底部就是放到最前面；长线退掉后不再回到牌堆
        s.pile.unshift(...back.filter((t) => !TICKETS[t]!.long))
        p.offer = null
        events.push({ type: 'keep', seat, tickets: [...action.tickets], count: action.tickets.length, back: back.length })
        for (const t of action.tickets) if (isMade(s, seat, t)) events.push({ type: 'made', seat, ticket: t })
        sync(s)
        if (s.phase === 'tickets') endTurn(s, seat, events)
        else if (s.players.every((x) => !x.offerCount)) { s.phase = 'turn'; events.push({ type: 'begin', seat: s.turn }) }
        break
      }
      case 'pass':
        s.passes++
        events.push({ type: 'pass', seat })
        endTurn(s, seat, events)
        break
    }
    sync(s)
    return { state: s, events }
  },

  result(s): GameResult | null {
    if (!s.tally) return null
    const key = s.tally.map((t) => [t.total, t.made.length, t.longest])
    const beats = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!; return 0 }
    const best = key.reduce((a, b) => (beats(b, a) > 0 ? b : a))
    const winners = key.flatMap((k, seat) => (beats(k, best) === 0 ? [seat] : []))
    const level = key.filter((k) => k[0] === best[0]).length > winners.length
    const t = s.tally[winners[0]!]!
    const reason = winners.length > 1 ? `总分、完成车票数和最长铁路都相同，并列 ${t.total} 分`
      : level ? `总分同为 ${t.total}，${key.filter((k) => k[0] === best[0] && k[1] === best[1]).length > 1 ? '车票数也相同，最长铁路更长' : '完成的车票更多'}`
        : `完成 ${t.made.length} 张车票，总分 ${t.total}`
    return { winners, scores: s.tally.map((x) => x.total), reason }
  },

  ai: (view, seat, difficulty, rng) => decide(view, seat, difficulty, rng),

  view(s, seat) {
    const over = s.phase === 'over'
    return { ...s, deck: [], pile: [], players: s.players.map((p, i) => (i === seat ? p : { ...p, hand: null, tickets: over ? p.tickets : null, offer: null })) }
  },
  viewEvents(events, seat) {
    return events.flatMap((e): GameEvent[] => {
      if (e.seat === seat) return [e]
      if (e.type === 'draw') return [{ ...e, card: null }]
      if (e.type === 'offer' || e.type === 'keep') return [{ ...e, tickets: null }]
      return e.type === 'made' ? [] : [e]
    })
  },
  score: (s, seat) => s.tally?.[seat]?.total ?? s.players[seat]!.score,
}
