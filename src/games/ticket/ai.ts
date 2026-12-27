/**
 * AI：先把手里的车票连成一张最省车厢的线路图，再决定摸什么、占哪里、要不要加票、什么时候收尾。
 * 只看自己座位的脱敏局面。三档差别：
 * 轻松：一次只盯一张票，常常随手摸、随手占；
 * 普通：几张票一起规划，缺什么摸什么，能占就占；
 * 大师：还会算剩余回合、放弃来不及的票、按期望值加票、抢紧俏的单轨、顺手挡住对手的缺口、收尾时抢最长铁路。
 */
import { pick, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { CITIES, COLORS, DECK, KINDS, LOCO, LONGEST_BONUS, otherEnd, POINTS, TICKETS, TOUCH, TRACKS } from './data'
import { connected, longest, path, spread } from './graph'
import { hubBonus, canDeck, claimable, LOW, minKeep, NARROW, ownedBy, payments, spend, sum, takeReason, type Payment, type RailAction, type RailState } from './rules'

type Rng = () => number

// ---------------- 规划 ----------------
/**
 * 走这条线路的代价：自己的不花钱，别人占了的走不了。普通难度只看长度；
 * 大师（smart）再算上要花几回合、手里已经有多少张、占下来能得几分，所以会偏爱手里有牌的颜色和分值高的长线。
 * 系数来自几千局自对弈调参。
 */
export function railCost(s: Pick<RailState, 'owner' | 'players'>, seat: Seat, smart = false): number[] {
  return TRACKS.map((t) => {
    const holder = s.owner[t.id], twin = t.twin === null ? null : s.owner[t.twin]
    if (holder === seat || twin === seat) return 0
    if ((holder ?? null) !== null) return Infinity
    if ((twin ?? null) !== null && s.players.length <= NARROW) return Infinity
    if (!smart) return t.len + 0.6
    const hand = s.players[seat]!.hand
    const have = hand ? Math.min(t.len, t.color === null ? Math.max(...COLORS.map((c) => hand[c]!)) : hand[t.color]!) : 0
    return Math.max(0.3, t.len * 0.7 + 0.6 + 1.2 * (1 + (t.len - have * 0.55) / 2) - 0.6 * POINTS[t.len]!)
  })
}
export interface Plan { tickets: number[]; need: number[]; trains: number }
/** 把几张票连起来：试不同的先后顺序，已选的线路后面的票可以白走，取最省的一种。走不通返回 null */
export function connect(cost: readonly number[], tickets: readonly number[], orders: number, rng: Rng): number[] | null {
  let best: number[] | null = null, least = Infinity
  for (let k = 0; k < orders; k++) {
    const order = k === 0 ? [...tickets].sort((a, b) => TICKETS[b]!.points - TICKETS[a]!.points) : k === 1 ? [...tickets].sort((a, b) => TICKETS[a]!.points - TICKETS[b]!.points) : shuffle(rng, tickets)
    const chosen = new Set<number>(), price = (t: number) => (chosen.has(t) ? 0 : cost[t]!)
    let total = 0
    for (const id of order) {
      const way = path(TICKETS[id]!.a, TICKETS[id]!.b, price)
      if (!way) return null
      total += way.cost
      for (const t of way.tracks) if (cost[t]! > 0) chosen.add(t)
    }
    if (total < least) { least = total; best = [...chosen] }
    if (tickets.length < 2) break
  }
  return best ?? []
}

/** 还差几张牌才能把这些线路全占下来：先对上指定颜色，灰色用剩得最多的颜色，最后用机车补 */
export function shortage(hand: readonly number[], tracks: readonly number[]): number {
  const left = [...hand]
  let miss = 0
  const use = (c: number, n: number) => { const got = Math.min(left[c]!, n); left[c]! -= got; miss += n - got }
  for (const t of tracks) if (TRACKS[t]!.color !== null) use(TRACKS[t]!.color!, TRACKS[t]!.len)
  for (const len of tracks.filter((t) => TRACKS[t]!.color === null).map((t) => TRACKS[t]!.len).sort((a, b) => b - a)) use(COLORS.reduce((a, b) => (left[b]! > left[a]! ? b : a)), len)
  return Math.max(0, miss - left[LOCO]!)
}
const turnsFor = (hand: readonly number[], tracks: readonly number[]) => Math.ceil(shortage(hand, tracks) / 2) + tracks.length
const trainsFor = (tracks: readonly number[]) => sum(tracks.map((t) => TRACKS[t]!.len))
const pointsFor = (tracks: readonly number[]) => sum(tracks.map((t) => POINTS[TRACKS[t]!.len]!))

/** 大致还能轮到自己几次：看谁的车厢最先用完 */
export function turnsLeft(s: RailState, seat: Seat): number {
  if (s.lastTurns !== null) return Math.ceil(s.lastTurns / s.players.length)
  const pace = s.players.map((p) => { const lay = Math.max(0, p.trains - LOW); return lay / 3.3 + Math.max(0, lay - p.cards * 0.75) / 2 + 0.5 })
  return Math.max(1, Math.min(...pace.map((n, i) => (i === seat ? n + 2 : n))) + 1)
}

/** 从没完成的票里挑一组去做：能得的分减去做不完要扣的分，来不及的打折 */
function bestPlan(s: RailState, seat: Seat, tickets: readonly number[], level: Difficulty, rng: Rng): Plan & { value: number } {
  const p = s.players[seat]!, cost = railCost(s, seat, level === 'hard'), own = ownedBy(s, seat), hand = p.hand!
  const open = tickets.filter((t) => !connected(own, TICKETS[t]!.a, TICKETS[t]!.b) && path(TICKETS[t]!.a, TICKETS[t]!.b, (x) => cost[x]!))
  const time = turnsLeft(s, seat), hopeless = sum(tickets.filter((t) => !connected(own, TICKETS[t]!.a, TICKETS[t]!.b) && !open.includes(t)).map((t) => TICKETS[t]!.points))
  // 票特别多时只在分值最高的几张里组合，控制计算量
  const pool = [...open].sort((a, b) => TICKETS[b]!.points - TICKETS[a]!.points).slice(0, 6)
  const all = sum(open.map((t) => TICKETS[t]!.points))
  let best: Plan & { value: number } = { tickets: [], need: [], trains: 0, value: -all - hopeless + Math.min(time, p.trains / 2) * 1.6 }
  for (let mask = 1; mask < 1 << pool.length; mask++) {
    const chosen = pool.filter((_, i) => mask & (1 << i))
    const need = connect(cost, chosen, Math.min(level === 'hard' ? 8 : 4, chosen.length * 2), rng)
    if (!need) continue
    const trains = trainsFor(need)
    if (trains > p.trains) continue
    const turns = turnsFor(hand, need), got = sum(chosen.map((t) => TICKETS[t]!.points))
    // 普通难度不看时间；大师把来不及的票按把握打折
    const sure = level === 'hard' ? Math.min(1, Math.max(0, (time + 2.5 - turns) / 3.5)) : 1
    const spare = Math.max(0, Math.min(time - turns, (p.trains - trains) / 2)) * 1.6
    const value = got * sure - got * (1 - sure) - (all - got) - hopeless + pointsFor(need) * (0.4 + 0.6 * sure) + spare
    if (value > best.value) best = { tickets: chosen, need, trains, value }
  }
  return best
}

// ---------------- 对手 ----------------
/** 每条空线路被别人抢走的可能（0 到 1）：贴着对手的线路网、能接上他的缺口、绕路又远的最危险 */
function threats(s: RailState, seat: Seat): { danger: number[]; hurt: number[] } {
  const danger = TRACKS.map(() => 0), hurt = TRACKS.map(() => 0)
  s.players.forEach((p, foe) => {
    if (foe === seat) return
    const own = ownedBy(s, foe), cost = railCost(s, foe)
    if (!own.length) return
    // 他的线路网分成几块；两块之间的最短连线，多半就是他接下来要占的
    const block = CITIES.map((_, c) => c), root = (c: number): number => (block[c] === c ? c : root(block[c]!))
    const touched = new Set<number>()
    for (const t of own) { block[root(TRACKS[t]!.a)] = root(TRACKS[t]!.b); touched.add(TRACKS[t]!.a); touched.add(TRACKS[t]!.b) }
    const heads = [...new Set([...touched].map(root))]
    const ends = [...touched].filter((c) => TOUCH[c]!.filter((t) => own.includes(t)).length === 1)
    for (const t of TRACKS) {
      if (cost[t.id] === Infinity || cost[t.id] === 0 || t.len > p.trains) continue
      const touch = Number(touched.has(t.a)) + Number(touched.has(t.b)), tip = Number(ends.includes(t.a)) + Number(ends.includes(t.b))
      if (touch && root(t.a) !== root(t.b)) danger[t.id] = Math.max(danger[t.id]!, 0.12 * touch + 0.1 * tip)
    }
    for (let i = 0; i < heads.length; i++) {
      const from = [...touched].filter((c) => root(c) === heads[i])
      const reach = from.map((c) => spread(c, (t) => cost[t]!))
      for (let j = i + 1; j < heads.length; j++) {
        let gap = Infinity, way: number[] = []
        for (const [k, c] of from.entries()) for (const to of touched) {
          if (root(to) !== heads[j] || reach[k]!.dist[to]! >= gap) continue
          gap = reach[k]!.dist[to]!
          way = []
          for (let x = to; x !== c;) { const t = reach[k]!.via[x]!; way.push(t); x = otherEnd(TRACKS[t]!, x) }
        }
        way = way.filter((t) => cost[t]! > 0)
        if (gap > 9.5 || gap > p.trains + 2) continue
        for (const t of way) {
          // 少了这一条要多绕多远
          const around = path(TRACKS[t]!.a, TRACKS[t]!.b, (x) => (x === t || (s.players.length <= NARROW && x === TRACKS[t]!.twin) ? Infinity : cost[x]!))
          const detour = Math.min(10, (around?.cost ?? 20) - TRACKS[t]!.len), sure = way.length === 1 ? 0.75 : 0.45
          danger[t] = Math.max(danger[t]!, sure)
          hurt[t] = Math.max(hurt[t]!, sure * Math.max(0, detour))
        }
      }
    }
  })
  return { danger, hurt }
}

// ---------------- 摸牌 ----------------
/** 牌堆里各颜色大概的比例：总数减去自己手里、弃牌、明牌和大家见过的 */
function odds(s: RailState, seat: Seat): number[] {
  const left = Array<number>(KINDS).fill(0)
  for (const c of DECK) left[c]!++
  s.players.forEach((p, i) => (i === seat ? p.hand! : p.seen).forEach((n, c) => { left[c]! -= n }))
  s.discard.forEach((n, c) => { left[c]! -= n })
  for (const c of s.market) if (c !== null) left[c]!--
  // 牌堆空了会洗回弃牌
  const now = s.deckLeft ? left.map((n) => Math.max(0, n)) : [...s.discard], total = sum(now)
  return now.map((n) => (total ? n / total : 0))
}
function draw(s: RailState, seat: Seat, goals: readonly number[], rng: Rng, careful: boolean): RailAction | null {
  const hand = s.players[seat]!.hand!, base = shortage(hand, goals), solo = goals.map((t) => shortage(hand, [t]))
  /** 多一张这种牌有多大用：总缺口少一张；某条线路因此马上能占时更好 */
  const worth = (c: number) => {
    const next = hand.map((n, i) => (i === c ? n + 1 : n))
    const closer = goals.reduce((v, t, i) => { const now = shortage(next, [t]); return Math.max(v, now < solo[i]! ? (now === 0 ? 0.7 : 0.35 / now) : 0) }, 0)
    return base - shortage(next, goals) + (careful ? closer : closer * 0.4) + hand[c]! * 0.02 + (c === LOCO ? 0.25 : 0)
  }
  const value = Array.from({ length: KINDS }, (_, c) => worth(c)), mix = odds(s, seat)
  const blind = canDeck(s) ? value.reduce((v, w, c) => v + w * mix[c]!, 0) : -Infinity
  const cards = s.market.flatMap((card, slot) => (card === null || takeReason(s, slot) ? [] : [{ slot, card, v: value[card]! }]))
  const plain = cards.filter((x) => x.card !== LOCO).sort((a, b) => b.v - a.v || rng() - 0.5)
  const loco = cards.find((x) => x.card === LOCO)
  const best = plain[0]?.v ?? -Infinity
  if (loco) {
    // 拿机车等于放弃第二张：只有它比两张普通牌加起来更有用才拿
    const two = Math.max(best, blind) + Math.max(plain[1]?.v ?? -Infinity, blind)
    if (loco.v > two + 0.05) return { type: 'take', slot: loco.slot }
  }
  if (best === -Infinity && blind === -Infinity) return loco ? { type: 'take', slot: loco.slot } : null
  return best >= blind ? { type: 'take', slot: plain[0]!.slot } : { type: 'deck' }
}

// ---------------- 占线路 ----------------
/** 最省的付法：别的目标用得上的颜色和机车尽量留着 */
function cheapest(s: RailState, seat: Seat, track: number, goals: readonly number[]): { pay: Payment; waste: number } | null {
  const hand = s.players[seat]!.hand!, rest = goals.filter((t) => t !== track), before = shortage(hand, rest)
  let best: { pay: Payment; waste: number } | null = null
  for (const pay of payments(hand, track, s.players[seat]!.interline)) {
    const cards = spend(track, pay), after = hand.map((n, c) => n - cards[c]!)
    const waste = shortage(after, rest) - before + pay.locos * 0.3 + (pay.pair !== undefined ? 1 : 0)
    if (!best || waste < best.waste) best = { pay, waste }
  }
  return best
}
const claim = (track: number, pay: Payment): RailAction => ({ type: 'claim', track, ...pay })
/** 没有车票要做时，哪条线路每回合得分最多 */
function filler(s: RailState, seat: Seat, time: number, smart: boolean): number | null {
  const p = s.players[seat]!, cost = railCost(s, seat), own = ownedBy(s, seat)
  const mine = smart ? longest(own).length : 0, rival = smart ? Math.max(0, ...s.players.map((_, i) => (i === seat ? 0 : longest(ownedBy(s, i)).length))) : 0
  let best: number | null = null, top = 0
  for (const t of TRACKS) {
    if (cost[t.id] === Infinity || cost[t.id] === 0 || t.len > p.trains) continue
    const turns = turnsFor(p.hand!, [t.id])
    if (turns > time) continue
    let gain = POINTS[t.len]!
    if (smart) { const grown = longest([...own, t.id]).length; if (grown > mine && grown >= rival - 3) gain += grown > rival && mine <= rival ? LONGEST_BONUS * 0.8 : 1.5 }
    if (gain / turns > top) { top = gain / turns; best = t.id }
  }
  return best
}

// ---------------- 车票 ----------------
function keep(s: RailState, seat: Seat, level: Difficulty, rng: Rng): RailAction {
  const p = s.players[seat]!, offer = p.offer!, least = minKeep(s, seat)
  if (level === 'easy') return { type: 'keep', tickets: shuffle(rng, offer).slice(0, Math.max(least, rng() < 0.35 ? offer.length : least)) }
  let best = offer.slice(0, least), top = -Infinity
  for (let mask = 1; mask < 1 << offer.length; mask++) {
    const chosen = offer.filter((_, i) => mask & (1 << i))
    if (chosen.length < least) continue
    const own = ownedBy(s, seat), done = sum(chosen.filter((t) => connected(own, TICKETS[t]!.a, TICKETS[t]!.b)).map((t) => TICKETS[t]!.points))
    // 票留得越多，被堵一次的损失越大
    const value = bestPlan(s, seat, [...p.tickets!, ...chosen], level, rng).value + done - chosen.length * (level === 'hard' ? 1.5 : 0)
    if (value > top) { top = value; best = chosen }
  }
  return { type: 'keep', tickets: best }
}
/** 再抽三张车票的期望收益：对没见过的普通票抽样，每组里挑最好的留 */
function ticketGain(s: RailState, seat: Seat, now: number, rng: Rng): number {
  const p = s.players[seat]!, own = ownedBy(s, seat)
  const pool = TICKETS.filter((t) => !t.long && !p.tickets!.includes(t.id)), n = Math.min(3, s.pileLeft)
  const gain = new Map<number, number>()
  for (const t of pool) {
    const done = connected(own, t.a, t.b)
    gain.set(t.id, done ? t.points : bestPlan(s, seat, [t.id], 'hard', rng).value - now)
  }
  let total = 0
  const rounds = 40
  for (let i = 0; i < rounds; i++) { const got = shuffle(rng, pool).slice(0, n).map((t) => gain.get(t.id)!).sort((a, b) => b - a); total += got[0]! + got.slice(1).reduce((v, g) => v + Math.max(0, g), 0) }
  return total / rounds
}

// ---------------- 决策 ----------------
/** 任何情况下都给得出一个合法动作 */
function fallback(s: RailState, seat: Seat): RailAction {
  const slot = s.market.findIndex((_, i) => !takeReason(s, i))
  if (canDeck(s)) return { type: 'deck' }
  if (slot >= 0) return { type: 'take', slot }
  const track = claimable(s, seat)[0]
  if (track !== undefined) return claim(track, payments(s.players[seat]!.hand!, track, s.players[seat]!.interline)[0]!)
  return s.pileLeft ? { type: 'tickets' } : { type: 'pass' }
}
function easy(s: RailState, seat: Seat, rng: Rng): RailAction {
  const p = s.players[seat]!, cost = railCost(s, seat), own = ownedBy(s, seat), can = s.phase === 'turn' ? claimable(s, seat) : []
  const next = p.tickets!.find((t) => !connected(own, TICKETS[t]!.a, TICKETS[t]!.b) && path(TICKETS[t]!.a, TICKETS[t]!.b, (x) => cost[x]!))
  const goals = next === undefined ? [] : path(TICKETS[next]!.a, TICKETS[next]!.b, (x) => cost[x]!)!.tracks.filter((t) => cost[t]! > 0)
  const ready = goals.filter((t) => can.includes(t))
  if (ready.length && rng() < 0.8) { const t = pick(rng, ready); return claim(t, pick(rng, payments(p.hand!, t, p.interline))) }
  if (can.length && rng() < (goals.length ? 0.16 : 0.6)) { const t = pick(rng, can); return claim(t, payments(p.hand!, t, p.interline)[0]!) }
  if (rng() < 0.5) return draw(s, seat, goals, rng, false) ?? fallback(s, seat)
  const open = s.market.flatMap((_, i) => (takeReason(s, i) ? [] : [i]))
  return open.length && rng() < 0.6 ? { type: 'take', slot: pick(rng, open) } : fallback(s, seat)
}

export function decide(s: RailState, seat: Seat, level: Difficulty, rng: Rng): RailAction {
  if (s.phase === 'setup' || s.phase === 'tickets') return keep(s, seat, level, rng)
  if (level === 'easy') return easy(s, seat, rng)
  const p = s.players[seat]!, smart = level === 'hard', time = turnsLeft(s, seat)
  const plan = bestPlan(s, seat, p.tickets!, level, rng)
  const extra = plan.need.length ? null : filler(s, seat, smart ? time : 99, smart)
  const goals = plan.need.length ? plan.need : extra === null ? [] : [extra]
  if (s.phase === 'second') return draw(s, seat, goals, rng, smart) ?? fallback(s, seat)

  const can = claimable(s, seat), { danger, hurt } = smart ? threats(s, seat) : { danger: [], hurt: [] }
  // 车票都做完了，还有时间就再抽；比谁完成得多时，小票也值得抽
  if (!plan.need.length && s.pileLeft && s.lastTurns === null) {
    if (smart) { if (time > 3 && p.trains >= 5 && ticketGain(s, seat, plan.value, rng) > (s.globe ? 4.5 : 6.5)) return { type: 'tickets' } }
    else if (p.trains >= 12 && Math.min(...s.players.map((x) => x.trains)) > 9) return { type: 'tickets' }
  }
  let best: RailAction | null = null, top = -Infinity
  for (const t of can) {
    const { len } = TRACKS[t]!, deal = cheapest(s, seat, t, goals)!, planned = goals.includes(t)
    if (!planned && !smart) continue
    let v: number
    if (planned) {
      // 占得越早越不怕被抢；付法太浪费又没人抢时先等一等
      const around = path(TRACKS[t]!.a, TRACKS[t]!.b, (x) => (x === t ? Infinity : railCost(s, seat)[x]!))
      const pinch = Math.min(8, (around?.cost ?? 14) - len)
      v = smart ? 3 + (danger[t]! + 0.12) * pinch + len * 0.25 - deal.waste * (time < 5 ? 0.6 : 2) : 2 + len * 0.2 + pinch * 0.1 - deal.waste * 0.6
      if (s.lastTurns !== null && time <= 1) {
        // 最后一手：能不能补成车票、能拿多少分，直接比
        const own = [...ownedBy(s, seat), t]
        v = POINTS[len]! + sum(p.tickets!.filter((x) => !connected(ownedBy(s, seat), TICKETS[x]!.a, TICKETS[x]!.b) && connected(own, TICKETS[x]!.a, TICKETS[x]!.b)).map((x) => TICKETS[x]!.points * 2))
      }
    } else {
      // 计划外的线路：车厢要有富余，图的是分数、最长路，或者挡住对手的缺口
      if (p.trains - len < plan.trains) continue
      const late = time - turnsFor(p.hand!, goals)
      v = POINTS[len]! * 0.55 - deal.waste * 1.5 - 1.2 + (hurt[t]! * 1.1) / (s.players.length - 1) + (late < 1 && plan.need.length ? -3 : 0)
      if (s.lastTurns !== null && time <= 1) v = POINTS[len]!
    }
    v += hubBonus(s, seat, t)
    if (v > top) { top = v; best = claim(t, deal.pay) }
  }
  const bar = s.lastTurns !== null && time <= 1 ? 0 : smart ? 1.6 : 0
  if (best && top > bar) return best
  return draw(s, seat, goals, rng, smart) ?? best ?? fallback(s, seat)
}
