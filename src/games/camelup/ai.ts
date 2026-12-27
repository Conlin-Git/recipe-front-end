/**
 * 骆驼大赛 AI。只看自己座位的视图。
 * easy：看谁在前面就押谁，不算概率；normal：按精确概率挑眼前收益最高的一步；
 * hard：还要扣掉「这一步替下家开了多少路」，会用地形板帮自己的票、坑别人的票，并挑时机做终局押注。
 */
import { pick, randInt } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { legBranches, legOdds, raceOdds, type LegOdds } from './odds'
import { holders, finalHand, nextTicket, PRIZES, RACERS, ranking, SPACES, takenOf, ticketsOf, tileReason, type CamelAction, type CamelState, type Pile, type TileKind } from './rules'

/** 一张票的期望收支 */
export const ticketValue = (odds: Pick<LegOdds, 'first' | 'second'>, camel: number, value: number) => {
  const a = odds.first[camel]!, b = odds.second[camel]!
  return a * value + b - (1 - a - b)
}
/** 轮到下家时他最好的一步值多少，至少可以摇骰子拿 1 枚 */
function bestTicket(s: CamelState, odds: LegOdds, tookOne = -1): number {
  let best = 1
  for (const c of RACERS) {
    const value = c === tookOne ? after(s, c) : nextTicket(s, c)
    if (value !== null) best = Math.max(best, ticketValue(odds, c, value))
  }
  return best
}
const after = (s: CamelState, camel: number) => ticketsOf(s)[takenOf(s, camel) + 1] ?? null
/** 一位玩家手里所有票的期望 */
const held = (s: CamelState, seat: Seat, odds: LegOdds) => s.players[seat]!.bets.reduce((n, b) => n + ticketValue(odds, b.camel, b.value), 0)

/** 前面已经有几个人押在同一堆时，押对能拿到的奖金期望：越有把握的骆驼，别人越可能也押了它 */
export function prizeValue(s: CamelState, seat: Seat, pile: Pile, chance: number): number {
  const others = s.finals[pile].filter((b) => b.seat !== seat).length
  const same = Math.min(0.75, 0.2 + chance * 0.5)
  let value = 0
  // 前面 others 个人里恰好 k 个押对的概率服从二项分布
  for (let k = 0, p = (1 - same) ** others; k <= others; k++) {
    value += p * PRIZES[Math.min(k, PRIZES.length - 1)]!
    p *= ((others - k) / (k + 1)) * (same / (1 - same))
  }
  return value
}

interface Option { action: CamelAction; value: number }

export function choose(s: CamelState, seat: Seat, difficulty: Difficulty, rng: () => number): CamelAction {
  if (difficulty === 'easy') return casual(s, seat, rng)
  const options = difficulty === 'normal' ? greedy(s, seat, rng) : planned(s, seat, rng)
  return options.reduce((a, b) => (b.value > a.value ? b : a)).action
}

function casual(s: CamelState, seat: Seat, rng: () => number): CamelAction {
  const order = ranking(s.track), dice = rng()
  if (dice < 0.34) {
    const camel = order[rng() < 0.6 ? 0 : 1]!
    if (nextTicket(s, camel) !== null) return { type: 'bet', camel }
  } else if (dice < 0.42) {
    const spots = spaces(s, seat)
    if (spots.length) return { type: 'tile', at: pick(rng, spots), kind: rng() < 0.6 ? 1 : -1 }
  } else if (dice < 0.42 + s.leg * 0.03) {
    const hand = finalHand(s, seat)
    const pile: Pile = rng() < 0.5 ? 'win' : 'lose', camel = pile === 'win' ? order[randInt(rng, 2)]! : order[4 - randInt(rng, 2)]!
    if (hand.includes(camel)) return { type: 'final', camel, pile }
  }
  return { type: 'roll' }
}
/** 能放地形板的格子；放回原位不算 */
function soloValue(s: CamelState, camel: number, odds: LegOdds) {
  return s.exclusive && !holders(s, camel).length ? s.exclusive * odds.second[camel]! : 0
}
const tileValue = (s: CamelState, at: number, hits: number) => hits + (s.station === at ? Math.min(1, hits) : 0)
const spaces = (s: CamelState, seat: Seat) => Array.from({ length: SPACES }, (_, i) => i + 1).filter((at) => s.tiles[seat]?.at !== at && !tileReason(s, seat, at))
/** 假设我的地形板换个位置 */
const withTile = (s: CamelState, seat: Seat, tile: { at: number; kind: TileKind } | null): CamelState => ({ ...s, tiles: s.tiles.map((t, i) => (i === seat ? tile : t)) })

function finals(s: CamelState, seat: Seat, rng: () => number, rounds: number, floor: number, wait: number): Option[] {
  const hand = finalHand(s, seat)
  if (!hand.length) return []
  const race = raceOdds(s, rounds, rng), out: Option[] = []
  for (const camel of hand) for (const pile of ['win', 'lose'] as const) {
    const chance = race[pile][camel]!
    if (chance < floor) continue
    out.push({ action: { type: 'final', camel, pile }, value: chance * prizeValue(s, seat, pile, chance) - (1 - chance) - wait })
  }
  return out
}

function greedy(s: CamelState, seat: Seat, rng: () => number): Option[] {
  const odds = legOdds(s), fuzz = () => (rng() - 0.5) * 0.5
  const out: Option[] = [{ action: { type: 'roll' }, value: 1 }]
  for (const camel of RACERS) { const value = nextTicket(s, camel); if (value !== null) out.push({ action: { type: 'bet', camel }, value: ticketValue(odds, camel, value) + soloValue(s, camel, odds) + fuzz() }) }
  if (!s.tiles[seat]) for (const at of spaces(s, seat)) out.push({ action: { type: 'tile', at, kind: 1 }, value: tileValue(s, at, odds.hits[at]!) + fuzz() })
  return [...out, ...finals(s, seat, rng, 200, 0.6, 1.2)]
}

/** 参数由自对弈调出。YIELD：替下家开路的折扣，两人局里对手拿到就等于我失去；WAIT：终局牌留到更有把握时再用的价值，人多时要抢先 */
const YIELD = { duel: 0.6, table: 0.3 }
const WAIT = { duel: 1.5, table: 0.4 }
function planned(s: CamelState, seat: Seat, rng: () => number): Option[] {
  const odds = legOdds(s), n = s.players.length
  const discount = n === 2 ? YIELD.duel : YIELD.table
  // 对手的得失平摊到每个人头上：两人局此消彼长，人多时影响小
  const rivals = (o: LegOdds) => s.players.reduce((sum, _, i) => sum + (i === seat ? 0 : held(s, i, o)), 0) / (n - 1)
  const mine = held(s, seat, odds), theirs = rivals(odds)
  const now = bestTicket(s, odds)
  const out: Option[] = [{ action: { type: 'roll' }, value: 1 - discount * legBranches(s).reduce((sum, b) => sum + b.p * bestTicket(s, b), 0) }]
  for (const camel of RACERS) {
    const value = nextTicket(s, camel)
    if (value !== null) out.push({ action: { type: 'bet', camel }, value: ticketValue(odds, camel, value) + soloValue(s, camel, odds) - discount * bestTicket(s, odds, camel) })
  }
  // 地形板：先按「没有我这块板」时每格的落脚次数挑几格，再把两种朝向都代进去重算概率
  const bare = s.tiles[seat] ? legOdds(withTile(s, seat, null)) : odds
  const current = s.tiles[seat] ? tileValue(s, s.tiles[seat]!.at, odds.hits[s.tiles[seat]!.at]!) : 0
  const spots = spaces(s, seat).filter((at) => bare.hits[at]! > 0.25).sort((a, b) => bare.hits[b]! - bare.hits[a]!).slice(0, 4)
  for (const at of spots) for (const kind of [1, -1] as const) {
    const next = legOdds(withTile(s, seat, { at, kind }))
    out.push({ action: { type: 'tile', at, kind }, value: tileValue(s, at, next.hits[at]!) - current + (held(s, seat, next) - mine) - (rivals(next) - theirs) - discount * bestTicket(s, next) })
  }
  return [...out, ...finals(s, seat, rng, 1000, 0.4, n === 2 ? WAIT.duel : WAIT.table).map((o) => ({ ...o, value: o.value - discount * now }))]
}
