import { pick } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { BOARD, GROUPS, isLot, lotAt, LOTS, STATION, UTILITY } from './data'
import {
  renewalRefund, canSign, signRefund, alive, BAIL, buildProblem, canOffer, claimsOf, groupOf, hasSet, liquid, minBid, mortgageProblem, mortgageValue, ownedBy, redeemCost, redeemProblem, rentOf, sellProblem, takeoverFee, tradable, tradeProblem,
  type Bundle, type MonopolyAction, type MonopolyState,
} from './rules'

/** 相对被踩频率（出狱后 6–9 步正好落在橙、红一带） */
const TRAFFIC = [0.8, 0.95, 1.05, 1.35, 1.3, 1.15, 1.1, 0.95]
/** 每位对手每回合踩中某一格的概率 */
const HIT = 0.029
const CHANCE_OF = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]
const round10 = (n: number) => Math.round(n / 10) * 10

type Owner = Array<Seat | null>
/** 还能收几轮租。回合越少、对手越少，成组越不值钱 */
const horizon = (s: MonopolyState) => Math.max(0, Math.min(24, s.cap ? s.cap - s.round : 24)) * (alive(s).length - 1)
/** 集齐一组并盖到三栋的预期收益，按造价打折：绿色贵、回本慢，橙红最划算 */
const SET_INCOME = GROUPS.slice(0, STATION).map((lots, group) => {
  const cost = lots.length * 3 * lotAt(lots[0]!).house
  return lots.reduce((sum, at) => sum + lotAt(at).rent[3]!, 0) * HIT * TRAFFIC[group]! * Math.min(1, Math.sqrt(700 / cost)) * 0.35
})
/** 一手地产的战略价值：地价 + 成组潜力 + 预期租金，抵押的扣掉赎回成本 */
function holdings(s: MonopolyState, seat: Seat, owner: Owner): number {
  const turns = horizon(s)
  let total = 0
  for (const [group, lots] of GROUPS.entries()) {
    const mine = lots.filter((at) => owner[at] === seat)
    if (!mine.length) continue
    for (const at of mine) total += lotAt(at).price - (s.mortgaged[at] ? redeemCost(at) : 0) + s.houses[at]! * lotAt(at).house
    if (group === STATION) { total += mine.length * lotAt(5).rent[mine.length - 1]! * HIT * turns; continue }
    if (group === UTILITY) { total += mine.length * 7 * lotAt(12).rent[mine.length - 1]! * HIT * turns; continue }
    const missing = lots.filter((at) => owner[at] !== seat)
    const share = !missing.length ? 1 : missing.length > 1 ? 0 : owner[missing[0]!] === null ? 0.2 : 0.1
    total += SET_INCOME[group]! * turns * share + mine.reduce((sum, at) => sum + lotAt(at).rent[0]!, 0) * HIT * turns
  }
  return total
}
const withOwner = (s: MonopolyState, changes: Array<[number, Seat | null]>): Owner => { const next = [...s.owner]; for (const [at, seat] of changes) next[at] = seat; return next }
const gainOf = (s: MonopolyState, seat: Seat, at: number) => holdings(s, seat, withOwner(s, [[at, seat]])) - holdings(s, seat, s.owner)
/** 银行手里还剩几块地：没卖完之前现金要留给竞拍 */
const unsold = (s: MonopolyState) => LOTS.filter((at) => s.owner[at] === null).length
const completes = (s: MonopolyState, seat: Seat, at: number) => lotAt(at).kind === 'lot' && groupOf(at).every((i) => i === at || s.owner[i] === seat)

/** 下一次掷骰可能付出的租金：期望与最坏情况 */
function danger(s: MonopolyState, seat: Seat) {
  let expected = 0, worst = 0
  for (let steps = 2; steps <= 12; steps++) {
    const at = (s.players[seat]!.pos + steps) % BOARD.length
    if (!isLot(BOARD[at]) || s.owner[at] === seat) continue
    const rent = rentOf(s, at, steps)
    expected += (rent * CHANCE_OF[steps]!) / 36
    worst = Math.max(worst, rent)
  }
  return { expected, worst }
}
const cushion = (s: MonopolyState, seat: Seat) => { const d = danger(s, seat); return Math.min(500, Math.max(70, d.expected * 1.4 + d.worst * 0.3)) }

export function decide(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction {
  switch (s.phase) {
    case 'trade': return { type: likes(s, seat, level, rng) ? 'accept' : 'reject' }
    case 'auction': return bid(s, seat, level, rng)
    case 'claim': return takeOver(s, seat, level)
    case 'debt': return liquid(s, seat) < s.debts[0]!.amount ? { type: 'bankrupt' } : raise(s, seat, level, rng) ?? { type: 'bankrupt' }
    case 'buy': return shop(s, seat, level, rng)
    case 'roll': return s.players[seat]!.jail ? escape(s, seat, level, rng) : { type: 'roll' }
    default: return develop(s, seat, level, rng)
  }
}

function escape(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction {
  const p = s.players[seat]!
  if (level === 'easy') return p.pardons.length && rng() < 0.5 ? { type: 'pardon' } : { type: 'roll' }
  // 前期空地多，早出来抢地；后期别人盖满房，蹲着反而省钱
  const hide = level === 'hard' && unsold(s) < 6 && s.houses.some((n, at) => n >= 2 && s.owner[at] !== seat)
  if (hide) return { type: 'roll' }
  if (p.pardons.length) return { type: 'pardon' }
  return p.cash >= BAIL + (level === 'hard' ? 150 : 400) ? { type: 'bail' } : { type: 'roll' }
}

function shop(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction {
  const at = s.forSale!, { price } = lotAt(at), { cash } = s.players[seat]!
  const key = completes(s, seat, at)
  if (level === 'easy') return cash >= price && rng() < 0.55 ? { type: 'buy' } : { type: 'decline' }
  if (level === 'normal') return cash >= price && (key || cash - price >= 180) ? { type: 'buy' } : { type: 'decline' }
  const block = alive(s).some((o) => o !== seat && completes(s, o, at))
  // 对手都没钱抬价时，弃购再拍下来更便宜
  const rival = Math.max(...alive(s).filter((o) => o !== seat).map((o) => s.players[o]!.cash))
  if (s.auctions && rival < price * 0.6 && cash > rival + 40) return { type: 'decline' }
  const reserve = key || block ? 0 : Math.min(60, cushion(s, seat))
  if (cash - price >= reserve) return { type: 'buy' }
  if ((key || block) && liquid(s, seat) - price >= 60) return spare(s, seat) ?? { type: 'decline' }
  return { type: 'decline' }
}

function bid(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction {
  const a = s.auction!, { price } = lotAt(a.at), { cash } = s.players[seat]!
  let limit: number
  if (level === 'easy') limit = rng() < 0.3 ? 0 : Math.min(cash, price * (0.3 + rng() * 0.7))
  else if (level === 'normal') limit = Math.min(cash - 120, price * (completes(s, seat, a.at) ? 1.5 : 0.85))
  else {
    const threat = Math.max(0, ...alive(s).filter((o) => o !== seat && completes(s, o, a.at)).map((o) => gainOf(s, o, a.at)))
    const value = Math.max(gainOf(s, seat, a.at) * (completes(s, seat, a.at) ? 0.75 : 1), price + (threat - price) * 0.5)
    limit = Math.min(cash - (completes(s, seat, a.at) ? 10 : 40), value)
  }
  const signed = canSign(s, seat)
  if (signed || a.signed === seat) limit = Math.min(cash, limit + signRefund(Math.max(0, limit)))
  const least = minBid(a)
  if (limit < least) return { type: 'pass' }
  // 起步低、小步加：既不多花钱，也不至于拖太久
  return { type: 'bid', ...(signed ? { sign: true } : {}), amount: Math.max(least, Math.min(Math.floor(limit), round10(a.bid ? a.bid + price * 0.08 : price * 0.3))) }
}

/** 接手抵押地：10% 反正要付，现金宽裕就当场赎回，省得以后再付一次。留多少现金参照 develop 里的赎回 */
function takeOver(s: MonopolyState, seat: Seat, level: Difficulty): MonopolyAction {
  const lots = claimsOf(s, seat), { cash } = s.players[seat]!
  const reserve = (at: number) => (level === 'normal' ? 500 : cushion(s, seat) + (hasSet(s, at) ? 60 : 700))
  const at = level === 'easy' ? undefined : lots.find((i) => cash - redeemCost(i) - takeoverFee(s, lots.filter((o) => o !== i)) >= reserve(i))
  return at === undefined ? { type: 'hold' } : { type: 'redeem', at }
}

/** 抵押代价最小的一块散地；没有可抵押的返回 null */
function spare(s: MonopolyState, seat: Seat): MonopolyAction | null {
  const lots = ownedBy(s, seat).filter((at) => !mortgageProblem(s, seat, at) && !(lotAt(at).kind === 'lot' && hasSet(s, at)))
  const cost = (at: number) => rentOf(s, at, 7) / mortgageValue(at) + (groupOf(at).filter((i) => s.owner[i] === seat).length > 1 ? 1 : 0)
  lots.sort((a, b) => cost(a) - cost(b))
  return lots.length ? { type: 'mortgage', at: lots[0]! } : null
}
function raise(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction | null {
  const lots = ownedBy(s, seat)
  const sales = lots.filter((at) => !sellProblem(s, seat, at)), loans = lots.filter((at) => !mortgageProblem(s, seat, at))
  if (level === 'easy') return sales.length ? { type: 'sell', at: pick(rng, sales) } : loans.length ? { type: 'mortgage', at: pick(rng, loans) } : null
  const easy = spare(s, seat)
  if (easy) return easy
  // 先拆收益最低的房子，成组的地最后才抵押
  sales.sort((a, b) => lotAt(a).rent[s.houses[a]!]! * TRAFFIC[lotAt(a).group]! - lotAt(b).rent[s.houses[b]!]! * TRAFFIC[lotAt(b).group]!)
  if (sales.length) return { type: 'sell', at: sales[0]! }
  loans.sort((a, b) => lotAt(a).rent[0]! - lotAt(b).rent[0]!)
  return loans.length ? { type: 'mortgage', at: loans[0]! } : null
}

function develop(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): MonopolyAction {
  const { cash } = s.players[seat]!
  const mine = ownedBy(s, seat)
  const sites = mine.filter((at) => !buildProblem(s, seat, at))
  if (level === 'easy') return sites.length && cash > 500 && rng() < 0.2 ? { type: 'build', at: pick(rng, sites) } : { type: 'end' }
  if (level === 'normal') {
    const site = sites.filter((at) => cash - lotAt(at).house >= 250)[0]
    if (site !== undefined) return { type: 'build', at: site }
    const loan = mine.find((at) => !redeemProblem(s, seat, at) && cash - redeemCost(at) >= 500)
    return loan !== undefined ? { type: 'redeem', at: loan } : { type: 'end' }
  }
  const safe = cushion(s, seat) + (unsold(s) > 4 ? 100 : 0)
  // 三栋房是回报最高的台阶，按「到三栋的平均增益」排序
  const value = (at: number) => {
    const lot = lotAt(at), h = s.houses[at]!
    const gain = h < 3 ? (lot.rent[3]! - (h ? lot.rent[h]! : lot.rent[0]! * 2)) / (3 - h) : lot.rent[h + 1]! - lot.rent[h]!
    return (gain * TRAFFIC[lot.group]!) / (lot.house - renewalRefund(s, at))
  }
  const wanted = mine.filter((at) => { const p = buildProblem(s, seat, at); return !p || p === '现金不够' }).sort((a, b) => value(b) - value(a))
  const site = wanted.find((at) => cash - lotAt(at).house >= safe)
  if (site !== undefined) return { type: 'build', at: site }
  // 差一点就能盖到三栋：抵押散地换现金
  const next = wanted.find((at) => s.houses[at]! < 3)
  if (next !== undefined) { const loan = spare(s, seat); if (loan) return loan }
  const deal = propose(s, seat, rng)
  if (deal) return deal
  // 散地赎回的利息比租金还贵，现金特别宽裕才赎；成组的先赎，好继续盖房
  const loan = mine.filter((at) => !redeemProblem(s, seat, at) && cash - redeemCost(at) >= safe + (hasSet(s, at) ? 60 : 700)).sort((a, b) => Number(hasSet(s, b)) - Number(hasSet(s, a)) || lotAt(b).price - lotAt(a).price)[0]
  return loan !== undefined ? { type: 'redeem', at: loan } : { type: 'end' }
}

// ---------------- 交易 ----------------

const PARDON_VALUE = 40
/** 对手得利过多就不划算；只剩两人时是零和，要求更严 */
const fairness = (s: MonopolyState) => (alive(s).length === 2 ? 0.6 : 0.35)
/** 交易后双方各自的估值变化，seat 视角的收益在前 */
function swing(s: MonopolyState, from: Seat, to: Seat, give: Bundle, want: Bundle): [number, number] {
  const owner = withOwner(s, [...give.lots.map((at): [number, Seat] => [at, to]), ...want.lots.map((at): [number, Seat] => [at, from])])
  const cash = want.cash - give.cash + (want.pardons - give.pardons) * PARDON_VALUE
  return [holdings(s, from, owner) - holdings(s, from, s.owner) + cash - takeoverFee(s, want.lots), holdings(s, to, owner) - holdings(s, to, s.owner) - cash - takeoverFee(s, give.lots)]
}
function likes(s: MonopolyState, seat: Seat, level: Difficulty, rng: () => number): boolean {
  const t = s.trade!, fee = takeoverFee(s, t.give.lots)
  if (level === 'easy') {
    const sum = (b: Bundle) => b.cash + b.pardons * PARDON_VALUE + b.lots.reduce((n, at) => n + (s.mortgaged[at] ? mortgageValue(at) : lotAt(at).price), 0)
    return sum(t.give) - fee >= sum(t.want) * 0.95 && rng() < 0.9
  }
  const [theirs, mine] = swing(s, t.from, t.to, t.give, t.want)
  if (s.players[seat]!.cash - t.want.cash + t.give.cash - fee < 40) return false
  return mine >= 10 && mine >= theirs * (level === 'normal' ? 0.3 : fairness(s))
}
/** 找一笔能让自己成组、对方也有理由接受的交易。每回合最多提一次，刚被拒绝过的人先不打扰 */
function propose(s: MonopolyState, seat: Seat, rng: () => number): MonopolyAction | null {
  const me = s.players[seat]!
  if (me.offers || !canOffer(s, seat) || rng() < 0.25) return null
  const fair = fairness(s)
  const chips = ownedBy(s, seat).filter((at) => tradable(s, seat, at) && !hasSet(s, at))
  let best: { value: number; action: MonopolyAction } | null = null
  for (const lots of GROUPS.slice(0, STATION)) {
    const missing = lots.filter((at) => s.owner[at] !== seat)
    const to = missing[0] === undefined ? null : s.owner[missing[0]]!
    if (missing.length !== 1 || to === null || !tradable(s, to, missing[0]!)) continue
    const want = String(missing[0])
    if (me.refused.some((r) => (r.to === to && s.round - r.round < 3) || (r.want === want && s.round - r.round < 6))) continue
    const others = chips.filter((at) => !lots.includes(at))
    const packs = [[], ...others.map((at) => [at]), ...others.flatMap((a, i) => others.slice(i + 1).map((b) => [a, b]))]
    for (const pack of packs) {
      const give = { lots: pack, cash: 0, pardons: 0 }, take = { lots: missing, cash: 0, pardons: 0 }
      const [mine, theirs] = swing(s, seat, to, give, take)
      const cash = Math.ceil(Math.max((fair * mine - theirs) / (1 + fair), 20 - theirs) / 10) * 10
      if (mine - cash < 20 || mine - cash < fair * (theirs + cash) * 0.98) continue
      if (cash > 0) give.cash = cash
      else take.cash = -cash
      if (cash > me.cash - 100 || -cash > s.players[to]!.cash - 60 || tradeProblem(s, seat, to, give, take)) continue
      if (!best || mine - cash > best.value) best = { value: mine - cash, action: { type: 'offer', to, give, want: take } }
    }
  }
  return best?.action ?? null
}
