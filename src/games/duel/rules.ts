/** 双城奇观的规则：状态、报价、结算。纯函数或只改传入的草稿，AI 搜索和引擎共用同一份。 */
import { rngFrom, shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { BOARD_SIZE, CAPITAL, CARDS, cardOf, COVERS, FINE, FINES, GUILDS_IN, GUILD_POOL, LAW, PLACES, POOL, RAW, T, TOKENS, tokenOf, WONDER_CAP, WONDERS, wonderOf, type Card, type Color, type GuildId, type LinkId } from './data'

export interface City {
  order?: boolean
  coins: number
  /** 建成的牌，按先后顺序 */
  cards: number[]
  /** under 是压在下面的牌，null 表示还没建 */
  wonders: Array<{ id: number; under: number | null }>
  tokens: number[]
  /** 已经用掉奖励的成对符号 */
  pairs: number[]
}
/** card 为 null 表示看不到（背面朝上，已脱敏） */
export interface Slot { card: number | null; up: boolean }
export type Phase = 'draft' | 'play' | 'token' | 'library' | 'raze' | 'revive' | 'first' | 'over'
export type How = 'military' | 'science' | 'civil'
export interface DuelState {
  unveil?: number
  rewarded?: boolean
  phase: Phase
  age: 0 | 1 | 2 | 3
  turn: Seat
  starter: Seat
  /** 选奇迹：round 第几轮，offer 剩下可选的 */
  draft: { round: number; offer: number[] }
  board: Array<Slot | null>
  cities: City[]
  /** 冲突标记：正数偏向 1 号座位的首都（0 号占优） */
  pawn: number
  /** 各侧的两枚罚金标记是否还在 */
  fines: boolean[][]
  /** 盘上的 5 个发展标记，拿走后留空位 */
  tokens: Array<number | null>
  /** 没用上的发展标记 */
  box: number[]
  /** 大图书馆抽出的 3 个，只有正在选的人能看到 */
  drawn: number[]
  /** 正在选毁掉对手哪一类 */
  razing: 'brown' | 'gray' | null
  discard: number[]
  /** 做完眼前的选择后再动一次 */
  again: boolean
  end: { how: How; winner: Seat | null } | null
}
export type DuelAction =
  | { type: 'pick'; wonder: number }
  | { type: 'build'; slot: number; save?: boolean }
  | { type: 'sell'; slot: number; order?: boolean }
  | { type: 'wonder'; slot: number; wonder: number; save?: boolean }
  | { type: 'token'; token: number }
  | { type: 'raze'; card: number }
  | { type: 'revive'; card: number }
  | { type: 'first'; seat: Seat }
export interface DuelOptions { extVersion?: number; xUnveil?: number; xSupplyOrder?: boolean }

export const other = (seat: Seat): Seat => 1 - seat
export const has = (c: City, token: number) => c.tokens.includes(token)

// ---------------- 城市汇总 ----------------
export interface Stats {
  makes: number[]
  /** 任选原料、任选加工品的来源各有几个 */
  raw: number
  fine: number
  fixed: boolean[]
  count: Record<Color, number>
  /** 每种符号几个，法律在最后 */
  sci: number[]
  links: LinkId[]
  built: number
}
export function statsOf(c: City): Stats {
  const s: Stats = { makes: [0, 0, 0, 0, 0], raw: 0, fine: 0, fixed: [false, false, false, false, false], count: { brown: 0, gray: 0, blue: 0, green: 0, yellow: 0, red: 0, purple: 0 }, sci: [0, 0, 0, 0, 0, 0, 0], links: [], built: 0 }
  for (const id of c.cards) {
    const card = CARDS[id]!
    s.count[card.color]++
    if (card.makes) for (let r = 0; r < 5; r++) s.makes[r]! += card.makes[r]!
    if (card.any === 'raw') s.raw++
    if (card.any === 'fine') s.fine++
    for (const r of card.fixed) s.fixed[r] = true
    if (card.sci !== null) s.sci[card.sci]!++
    if (card.link) s.links.push(card.link)
  }
  for (const w of c.wonders) {
    if (w.under === null) continue
    s.built++
    if (WONDERS[w.id]!.any === 'raw') s.raw++
    if (WONDERS[w.id]!.any === 'fine') s.fine++
  }
  if (c.tokens.includes(T.law)) s.sci[LAW] = 1
  return s
}
export const symbolsOf = (s: Stats) => s.sci.reduce((n, x) => n + (x ? 1 : 0), 0)
export const builtTotal = (s: DuelState) => s.cities.reduce((n, c) => n + c.wonders.filter((w) => w.under !== null).length, 0)

// ---------------- 报价 ----------------
/** 买 1 份资源的单价：2 + 对手原料与加工牌的产量；有对应的库或海关时固定为 1 */
export const priceOf = (mine: Stats, rival: Stats, r: number) => (mine.fixed[r] ? 1 : 2 + rival.makes[r]!)
export interface Quote {
  /** 一共要付的金币 */
  total: number
  /** 造价自带的金币 */
  coins: number
  /** 花在买资源上的金币 */
  trade: number
  /** 每种资源买几份 */
  credit?: number
  buy: number[]
  prices: number[]
  /** 连锁免费 */
  free: boolean
}
/**
 * 最省钱的付法：先用固定产出，剩下的缺口里，「任选」产出顶掉同类里最贵的，减免资源再顶掉余下最贵的。
 * 同种资源单价相同、各缺口互不影响，所以每次都去掉最贵的一份就是最优。
 */
export function quote(mine: Stats, rival: Stats, coins: number, cost: readonly number[], waive = 0): Quote {
  const buy = [0, 0, 0, 0, 0], prices = [0, 0, 0, 0, 0]
  for (let r = 0; r < 5; r++) { buy[r] = Math.max(0, cost[r]! - mine.makes[r]!); prices[r] = priceOf(mine, rival, r) }
  const drop = (n: number, from: readonly number[]) => {
    for (; n > 0; n--) {
      let best = -1
      for (const r of from) if (buy[r]! > 0 && (best < 0 || prices[r]! > prices[best]!)) best = r
      if (best < 0) return
      buy[best]!--
    }
  }
  drop(mine.raw, RAW)
  drop(mine.fine, FINE)
  drop(waive, [0, 1, 2, 3, 4])
  let trade = 0
  for (let r = 0; r < 5; r++) trade += buy[r]! * prices[r]!
  return { total: coins + trade, coins, trade, buy, prices, free: false }
}
function discount(city: City, q: Quote, save?: boolean): Quote {
  if (!city.order || save || !q.trade) return q
  const credit = Math.min(3, q.trade)
  return { ...q, credit, total: q.total - credit, trade: q.trade - credit }
}
export function cardQuote(city: City, mine: Stats, rival: Stats, card: Card, save?: boolean): Quote {
  if (card.from && mine.links.includes(card.from)) return { total: 0, coins: 0, trade: 0, buy: [0, 0, 0, 0, 0], prices: [0, 0, 0, 0, 0], free: true }
  return discount(city, quote(mine, rival, card.coins, card.cost, card.color === 'blue' && has(city, T.masonry) ? 2 : 0), save)
}
export const wonderQuote = (city: City, mine: Stats, rival: Stats, id: number, save?: boolean): Quote => discount(city, quote(mine, rival, 0, wonderOf(id).cost, has(city, T.building) ? 2 : 0), save)
export const sellGain = (s: Stats) => 2 + s.count.yellow

// ---------------- 牌阵 ----------------
export const isOpen = (s: DuelState, i: number) => !!s.board[i] && s.age > 0 && COVERS[s.age as 1 | 2 | 3][i]!.every((j) => !s.board[j])
export const openSlots = (s: DuelState) => s.board.flatMap((slot, i) => (slot && isOpen(s, i) ? [i] : []))

// ---------------- 计分 ----------------
export const GUILD_COINS: Record<GuildId, boolean> = { trade: true, ships: true, judges: true, science: true, tactics: true, builders: false, lenders: false }
/** 行会按双方中较多的一方计数；放贷人是每 3 金算 1 */
export function guildCount(cities: City[], guild: GuildId, stats = cities.map(statsOf)): number {
  const most = (f: (s: Stats, c: City) => number) => Math.max(...stats.map((s, i) => f(s, cities[i]!)))
  switch (guild) {
    case 'trade': return most((s) => s.count.yellow)
    case 'ships': return most((s) => s.count.brown + s.count.gray)
    case 'judges': return most((s) => s.count.blue)
    case 'science': return most((s) => s.count.green)
    case 'tactics': return most((s) => s.count.red)
    case 'builders': return most((s) => s.built)
    case 'lenders': return most((_, c) => Math.floor(c.coins / 3))
  }
}
export const guildPoints = (cities: City[], guild: GuildId, stats?: Stats[]) => guildCount(cities, guild, stats) * (guild === 'builders' ? 2 : 1)
export const warPoints = (pawn: number, seat: Seat) => { const lead = seat === 0 ? pawn : -pawn; return lead <= 0 ? 0 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10 }
export interface Tally { blue: number; green: number; yellow: number; guild: number; wonder: number; token: number; coins: number; war: number }
export function tally(s: DuelState, seat: Seat, stats = s.cities.map(statsOf)): Tally {
  const c = s.cities[seat]!
  const t: Tally = { blue: 0, green: 0, yellow: 0, guild: 0, wonder: 0, token: 0, coins: Math.floor(c.coins / 3), war: warPoints(s.pawn, seat) }
  for (const id of c.cards) {
    const card = CARDS[id]!
    if (card.guild) t.guild += guildPoints(s.cities, card.guild, stats)
    else if (card.color === 'blue' || card.color === 'green' || card.color === 'yellow') t[card.color] += card.points
  }
  for (const w of c.wonders) if (w.under !== null) t.wonder += WONDERS[w.id]!.points
  for (const id of c.tokens) t.token += id === T.maths ? 3 * c.tokens.length : TOKENS[id]!.points
  return t
}
export const totalOf = (t: Tally) => t.blue + t.green + t.yellow + t.guild + t.wonder + t.token + t.coins + t.war
export const scoresOf = (s: DuelState) => { const stats = s.cities.map(statsOf); return s.cities.map((_, seat) => totalOf(tally(s, seat, stats))) }

// ---------------- 开局 ----------------
export function newGame(seed: number, options: DuelOptions = {}): DuelState {
  const rng = rngFrom(seed)
  const tokens = shuffle(rng, TOKENS.map((t) => t.id))
  const starter = rng() < 0.5 ? 0 : 1
  return {
    ...(options.extVersion === 1 && (options.xUnveil === 1 || options.xUnveil === 2) ? { unveil: options.xUnveil, rewarded: false } : {}),
    phase: 'draft', age: 0, turn: starter, starter,
    draft: { round: 0, offer: shuffle(rng, WONDERS.map((w) => w.id)).slice(0, 4) },
    board: [], cities: [0, 1].map(() => ({ ...(options.extVersion === 1 && options.xSupplyOrder === true ? { order: false } : {}), coins: 7, cards: [], wonders: [], tokens: [], pairs: [] })),
    pawn: 0, fines: [[true, true], [true, true]], tokens: tokens.slice(0, 5), box: tokens.slice(5).sort((a, b) => a - b), drawn: [], razing: null, discard: [], again: false, end: null,
  }
}
/** 洗一叠时代牌：去掉 3 张（时代 III 先去掉 3 张普通牌再混入 3 张行会），去掉的牌谁也不知道，不进状态 */
export function dealAge(age: 1 | 2 | 3, rng: () => number): Slot[] {
  const base = shuffle(rng, POOL[age]).slice(3)
  const deck = age === 3 ? shuffle(rng, [...base, ...shuffle(rng, GUILD_POOL).slice(0, GUILDS_IN)]) : base
  return deck.slice(0, BOARD_SIZE).map((card, i) => ({ card, up: PLACES[age][i]!.up }))
}
function openAge(s: DuelState, age: 1 | 2 | 3, rand: number, events: GameEvent[]) {
  if (s.unveil) s.rewarded = false
  for (const city of s.cities) if (city.order) city.order = false
  s.age = age
  s.board = dealAge(age, rngFrom(rand))
  s.phase = 'play'
  events.push({ type: 'age', age })
}

// ---------------- 结算：以下函数直接改草稿 s ----------------
export const cloneCity = (c: City): City => ({ ...(c.order !== undefined ? { order: c.order } : {}), coins: c.coins, cards: [...c.cards], wonders: c.wonders.map((w) => ({ id: w.id, under: w.under })), tokens: [...c.tokens], pairs: [...c.pairs] })
export const cloneState = (s: DuelState): DuelState => ({
  ...s, draft: { round: s.draft.round, offer: [...s.draft.offer] }, board: s.board.map((b) => (b ? { card: b.card, up: b.up } : null)), cities: s.cities.map(cloneCity),
  fines: s.fines.map((f) => [...f]), tokens: [...s.tokens], box: [...s.box], drawn: [...s.drawn], discard: [...s.discard], end: s.end ? { ...s.end } : null,
})
function win(s: DuelState, how: How, winner: Seat | null, events: GameEvent[]) {
  s.end = { how, winner }
  s.phase = 'over'
  s.again = false
  s.drawn = []
  s.razing = null
  events.push({ type: 'win', how, seat: winner })
}
function earn(s: DuelState, seat: Seat, amount: number, why: string, events: GameEvent[]) {
  if (!amount) return
  s.cities[seat]!.coins += amount
  events.push({ type: 'coins', seat, amount, why })
}
/** 付钱：买资源的那部分，对手有「经济」时归对手，其余进银行 */
function pay(s: DuelState, seat: Seat, q: Quote, events: GameEvent[]) {
  if (q.credit) s.cities[seat]!.order = false
  if (q.total) { s.cities[seat]!.coins -= q.total; events.push({ type: 'coins', seat, amount: -q.total, why: 'pay' }) }
  if (q.trade && has(s.cities[other(seat)]!, T.economy)) earn(s, other(seat), q.trade, 'economy', events)
}
/** 推进冲突标记；第一次进入某一侧的第 3、第 6 格时，那一侧的玩家交罚金 */
function march(s: DuelState, seat: Seat, shields: number, events: GameEvent[]) {
  if (!shields) return
  const dir = seat === 0 ? 1 : -1, from = s.pawn, side = other(seat)
  s.pawn = Math.max(-CAPITAL, Math.min(CAPITAL, from + dir * shields))
  events.push({ type: 'march', seat, shields, from, to: s.pawn })
  const depth = s.pawn * dir
  FINES.forEach((f, i) => {
    if (depth < f.at || !s.fines[side]![i]) return
    s.fines[side]![i] = false
    const lost = Math.min(f.coins, s.cities[side]!.coins)
    s.cities[side]!.coins -= lost
    events.push({ type: 'fine', seat: side, at: f.at, amount: lost })
  })
  if (depth >= CAPITAL) win(s, 'military', seat, events)
}
/** 一张建筑进城：产生全部即时效果；凑成一对时把环节切到选发展标记 */
function settleCard(s: DuelState, seat: Seat, id: number, events: GameEvent[]) {
  const city = s.cities[seat]!, card = cardOf(id)
  city.cards.push(id)
  const stats = statsOf(city)
  earn(s, seat, card.gain, 'card', events)
  if (card.per) earn(s, seat, card.per.coins * (card.per.of === 'wonder' ? stats.built : stats.count[card.per.of]), 'card', events)
  if (card.guild && GUILD_COINS[card.guild]) earn(s, seat, guildCount(s.cities, card.guild), 'card', events)
  if (card.shield) march(s, seat, card.shield + (has(city, T.strategy) ? 1 : 0), events)
  if (s.end || card.sci === null) return
  if (symbolsOf(stats) >= 6) return win(s, 'science', seat, events)
  if (stats.sci[card.sci] === 2 && !city.pairs.includes(card.sci)) {
    city.pairs.push(card.sci)
    events.push({ type: 'pair', seat, symbol: card.sci })
    if (s.tokens.some((t) => t !== null)) s.phase = 'token'
  }
}
function gainToken(s: DuelState, seat: Seat, id: number, events: GameEvent[]) {
  const city = s.cities[seat]!
  city.tokens.push(id)
  events.push({ type: 'token', seat, token: id })
  earn(s, seat, tokenOf(id).gain, 'token', events)
  if (id === T.law && symbolsOf(statsOf(city)) >= 6) win(s, 'science', seat, events)
}
/** 对手城里能被毁掉的牌 */
export const razeTargets = (s: DuelState, seat: Seat, color: 'brown' | 'gray') => s.cities[other(seat)]!.cards.filter((id) => CARDS[id]!.color === color)

/** 眼前的选择都做完了：翻页、再动一次或换人。rand 只在开新时代时用到 */
function finish(s: DuelState, rand: number, events: GameEvent[]) {
  if (s.phase !== 'play') return
  if (s.board.some((b) => b)) {
    if (s.again) events.push({ type: 'again', seat: s.turn })
    else s.turn = other(s.turn)
    s.again = false
    return
  }
  if (s.again) events.push({ type: 'lapse', seat: s.turn })
  s.again = false
  if (s.age === 3) {
    const [a, b] = scoresOf(s) as [number, number]
    const blue = s.cities.map((c) => c.cards.reduce((n, id) => n + (CARDS[id]!.color === 'blue' ? CARDS[id]!.points : 0), 0))
    const lead = a - b || blue[0]! - blue[1]!
    win(s, 'civil', lead > 0 ? 0 : lead < 0 ? 1 : null, events)
    return
  }
  // 军事落后的一方决定谁先手；标记在正中时由刚行动完的人决定
  if (s.pawn) s.turn = s.pawn > 0 ? 1 : 0
  openAge(s, (s.age + 1) as 2 | 3, rand, events)
  s.phase = 'first'
}
/** 从牌阵拿走一张，露出来的背面牌翻开 */
export function flipsAfter(s: DuelState, slot: number) {
  if (!s.unveil || s.rewarded || !isOpen(s, slot)) return 0
  return s.board.filter((b, i) => b && !b.up && COVERS[s.age as 1 | 2 | 3][i]!.every(j => j === slot || !s.board[j])).length
}
function take(s: DuelState, slot: number, events: GameEvent[]): number {
  const card = s.board[slot]!.card!
  s.board[slot] = null
  const flipped = openSlots(s).filter((i) => !s.board[i]!.up)
  for (const i of flipped) s.board[i]!.up = true
  if (flipped.length && s.unveil && !s.rewarded) {
    s.rewarded = true
    earn(s, s.turn, s.unveil, 'unveil', events)
  }
  if (flipped.length) events.push({ type: 'flip', slots: flipped })
  return card
}

/** 执行一个合法动作，直接修改传入的草稿并返回事件。事件里不含任何秘密 */
export function apply(s: DuelState, seat: Seat, a: DuelAction, rand: number): GameEvent[] {
  const events: GameEvent[] = []
  const city = s.cities[seat]!
  switch (a.type) {
    case 'pick': {
      const d = s.draft
      d.offer = d.offer.filter((id) => id !== a.wonder)
      city.wonders.push({ id: a.wonder, under: null })
      events.push({ type: 'pick', seat, wonder: a.wonder })
      const lead = d.round === 0 ? s.starter : other(s.starter)
      if (d.offer.length > 1) { s.turn = other(lead); break }
      // 最后一座没得挑，直接归这一轮先选的人
      const last = d.offer[0]!
      s.cities[lead]!.wonders.push({ id: last, under: null })
      events.push({ type: 'pick', seat: lead, wonder: last, auto: true })
      if (d.round === 0) {
        const taken = new Set(s.cities.flatMap((c) => c.wonders.map((w) => w.id)))
        s.draft = { round: 1, offer: shuffle(rngFrom(rand), WONDERS.map((w) => w.id).filter((id) => !taken.has(id))).slice(0, 4) }
        s.turn = other(s.starter)
        events.push({ type: 'offer' })
      } else {
        d.offer = []
        s.turn = s.starter
        openAge(s, 1, rand, events)
      }
      break
    }
    case 'first':
      s.turn = a.seat
      s.phase = 'play'
      events.push({ type: 'first', seat, starter: a.seat })
      break
    case 'sell': {
      const gain = sellGain(statsOf(city)) - (a.order ? 2 : 0), at = events.length
      if (a.order) city.order = true
      const card = take(s, a.slot, events)
      events.splice(at, 0, { type: 'take', seat, slot: a.slot, card, how: 'sell' })
      s.discard.push(card)
      earn(s, seat, gain, 'sell', events)
      finish(s, rand, events)
      break
    }
    case 'build': {
      const card = cardOf(s.board[a.slot]!.card!)
      const q = cardQuote(city, statsOf(city), statsOf(s.cities[other(seat)]!), card, a.save)
      events.push({ type: 'take', seat, slot: a.slot, card: card.id, how: 'build', free: q.free })
      take(s, a.slot, events)
      pay(s, seat, q, events)
      if (q.free && has(city, T.planning)) earn(s, seat, 4, 'planning', events)
      settleCard(s, seat, card.id, events)
      finish(s, rand, events)
      break
    }
    case 'wonder': {
      const w = wonderOf(a.wonder)
      const q = wonderQuote(city, statsOf(city), statsOf(s.cities[other(seat)]!), w.id, a.save)
      const card = s.board[a.slot]!.card!
      events.push({ type: 'take', seat, slot: a.slot, card, how: 'wonder', wonder: w.id })
      take(s, a.slot, events)
      pay(s, seat, q, events)
      city.wonders.find((x) => x.id === w.id)!.under = card
      events.push({ type: 'wonder', seat, wonder: w.id })
      if (builtTotal(s) === WONDER_CAP) events.push({ type: 'cap' })
      s.again = w.again || has(city, T.theology)
      earn(s, seat, w.gain, 'wonder', events)
      earn(s, other(seat), -Math.min(w.drain, s.cities[other(seat)]!.coins), 'drain', events)
      march(s, seat, w.shield, events)
      if (s.end) break
      if (w.act === 'raze-brown' || w.act === 'raze-gray') {
        const color = w.act === 'raze-brown' ? 'brown' : 'gray'
        if (razeTargets(s, seat, color).length) { s.phase = 'raze'; s.razing = color } else events.push({ type: 'idle', seat, wonder: w.id })
      } else if (w.act === 'revive') {
        if (s.discard.length) s.phase = 'revive'; else events.push({ type: 'idle', seat, wonder: w.id })
      } else if (w.act === 'library') {
        s.drawn = shuffle(rngFrom(rand), s.box).slice(0, 3)
        s.phase = 'library'
      }
      finish(s, rand, events)
      break
    }
    case 'token':
      if (s.phase === 'library') { s.box = s.box.filter((t) => t !== a.token); s.drawn = [] } else s.tokens = s.tokens.map((t) => (t === a.token ? null : t))
      s.phase = 'play'
      gainToken(s, seat, a.token, events)
      finish(s, rand, events)
      break
    case 'raze': {
      const rival = s.cities[other(seat)]!
      rival.cards = rival.cards.filter((id) => id !== a.card)
      s.discard.push(a.card)
      s.razing = null
      s.phase = 'play'
      events.push({ type: 'raze', seat, card: a.card })
      finish(s, rand, events)
      break
    }
    case 'revive':
      s.discard = s.discard.filter((id) => id !== a.card)
      s.phase = 'play'
      events.push({ type: 'revive', seat, card: a.card })
      settleCard(s, seat, a.card, events)
      finish(s, rand, events)
      break
  }
  return events
}

/** 眼下全部合法动作 */
export function legal(s: DuelState): DuelAction[] {
  const city = s.cities[s.turn]!
  switch (s.phase) {
    case 'draft': return s.draft.offer.map((wonder) => ({ type: 'pick', wonder }))
    case 'first': return [{ type: 'first', seat: s.turn }, { type: 'first', seat: other(s.turn) }]
    case 'token': return s.tokens.flatMap((token) => (token === null ? [] : [{ type: 'token' as const, token }]))
    case 'library': return s.drawn.map((token) => ({ type: 'token', token }))
    case 'raze': return razeTargets(s, s.turn, s.razing!).map((card) => ({ type: 'raze', card }))
    case 'revive': return s.discard.map((card) => ({ type: 'revive', card }))
    case 'over': return []
    case 'play': {
      const mine = statsOf(city), rival = statsOf(s.cities[other(s.turn)]!)
      const wonders = builtTotal(s) >= WONDER_CAP ? [] : city.wonders.filter((w) => w.under === null && wonderQuote(city, mine, rival, w.id).total <= city.coins)
      return openSlots(s).flatMap((slot): DuelAction[] => {
        const id = s.board[slot]!.card
        const build: DuelAction[] = id !== null && cardQuote(city, mine, rival, cardOf(id)).total <= city.coins ? [{ type: 'build', slot }] : []
        return [...build, ...wonders.map((w) => ({ type: 'wonder' as const, slot, wonder: w.id })), { type: 'sell', slot },
          ...(city.order === false ? [{ type: 'sell' as const, slot, order: true }] : [])]
      })
    }
  }
}
