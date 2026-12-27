/**
 * 房产拍卖 AI：只用公开信息。每套房产以后大概能换多少钱（worth）是离线自对弈统计出来的。
 * 买房：比较「现在弃权」和「再加一口」的得失，差价不够大就收手。
 * 卖房：看这一轮支票的差价在剩下的支票里算大还是算小，差价大出好房，差价小出便宜房。
 * 轻松凭感觉；普通算一步；大师把后面的局面模拟很多遍，比较每个选择的平均收益。
 */
import { rngFrom, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { canRedeem, closest, midSale, settleSale, ascending, biddersOf, type ForsaleAction, type ForsaleState, halfOf, lotsLeft, topBid, unseenCheques } from './rules'

type Rng = () => number

/**
 * 手里多一套房产，整局平均能多换多少万：把随机分好的房产打完两万局，回归出每套的贡献。
 * 好房在差价大的那几轮才兑现价值，所以两头比「平均换到的支票」陡得多。每行是 [房产, 价值]，中间按比例取。
 */
const WORTH: ReadonlyArray<readonly [house: number, value: number]> = [[1, 0], [5, 2.3], [10, 4.8], [15, 7.1], [20, 9.7], [25, 13.1], [28, 16.2], [29, 17.6], [30, 19.2]]
export function worth(house: number): number {
  const at = Math.max(1, WORTH.findIndex(([h]) => h >= house)), [h0, low] = WORTH[at - 1]!, [h1, high] = WORTH[at]!
  return low + ((high - low) * (house - h0)) / (h1 - h0)
}

// ---------------- 买房 ----------------

/**
 * 一枚硬币在手里值多少万。终局只值 1 万，但前几轮多一枚往往就能换到好一档的房产，自对弈下来约合 2 万；
 * 手头比平均水平紧就更值钱，宽裕就便宜些。最后一轮留着没用，按 1 万算。
 */
export function coinValue(coins: number, roundsLeft: number, start: number, rounds: number): number {
  if (roundsLeft <= 1) return 1
  const plenty = coins / roundsLeft / (start / rounds)
  return Math.min(4.5, Math.max(1, 2 / Math.sqrt(Math.max(0.05, plenty))))
}
interface Spot {
  /** 场上剩下的房产各值多少，从低到高 */
  values: readonly number[]
  bid: number
  top: number
  coins: number
  /** 一枚硬币值多少 */
  price: number
}
/**
 * 再加一口比现在弃权多赚多少，负数表示该收手。
 * 加价之后要么有人先弃权、自己能拿到更好的一套，要么大家都跟、白白多付半口。
 */
function raiseEdge({ values, bid, top, coins, price }: Spot): number {
  const raise = top + 1
  if (raise > coins) return -Infinity
  const low = values[0]!, pay = (halfOf(raise) - halfOf(bid)) * price
  const stuck = -pay, step = values[1]! - low - pay
  const win = values.at(-1)! - low - (raise - halfOf(bid)) * price
  return values.length === 2 ? 0.5 * win + 0.5 * stuck : Math.max(0.6 * step + 0.4 * stuck, 0.35 * win + 0.35 * step + 0.3 * stuck)
}

/** 别人还有多少硬币看不到：按他买到的房产估一个花费，再加一点随机 */
function guessCoins(s: ForsaleState, seat: Seat, rng: Rng): number {
  const played = s.round - 1 + (s.takers.includes(seat) ? 1 : 0), rounds = roundsTotal(s), mine = s.houses[seat]!
  const extra = mine.reduce((n, house) => n + Math.max(0, worth(house) - 6), 0)
  const spent = played ? Math.min(s.start * 0.95, extra * 0.55) : 0
  return Math.max(s.bids[seat]!, Math.min(s.start, Math.round(s.start - spent + (rng() - 0.5) * 0.35 * s.start * Math.min(1, (played / rounds) * 2))))
}
const roundsTotal = (s: ForsaleState) => (s.round * s.houses.length + s.housesLeft) / s.houses.length

/** 把这一轮竞价走完：我这一步出 first（0 表示弃权），之后所有人都按 raiseEdge 权衡。返回我的得失（万） */
function auction(s: ForsaleState, me: Seat, first: number, coins: readonly number[], price: readonly number[], mood: readonly number[], rng: Rng): number {
  const n = s.bids.length, bids = [...s.bids], values = lotsLeft(s).map(worth), left = biddersOf(s)
  let top = topBid(s), at = 0, turn = left.indexOf(me), opening = true
  for (;;) {
    const seat = left[turn]!, mine = seat === me
    let raise: number
    if (opening) raise = first
    else {
      const edge = raiseEdge({ values: values.slice(at), bid: bids[seat]!, top, coins: coins[seat]!, price: price[seat]! })
      raise = edge + (mine ? 0 : mood[seat]! + (rng() - 0.5) * 1.6) > 0 && top < coins[seat]! ? top + 1 : 0
      // 有人喜欢一次多加一点
      if (raise && !mine && rng() < 0.18 && raise < coins[seat]!) raise++
    }
    opening = false
    if (raise) { bids[seat] = top = raise; turn = (turn + 1) % left.length; continue }
    if (mine) return values[at]! - halfOf(bids[me]!) * price[me]!
    at++
    left.splice(turn, 1)
    if (turn >= left.length) turn = 0
    if (left.length === 1) return values[at]! - bids[me]! * price[me]!
    if (at > n) return 0
  }
}

const BUY_SAMPLES = 260
function buy(s: ForsaleState, me: Seat, level: Difficulty, rng: Rng): ForsaleAction {
  const coins = s.coins[me]!, top = topBid(s), values = lotsLeft(s).map(worth), rounds = roundsTotal(s), roundsLeft = rounds - s.round + 1
  if (coins <= top) return { type: 'pass' }
  if (level === 'easy') {
    // 随便定一个心理价位，不看高低差多少，还常常一口加好几枚
    const limit = rng() * Math.min(coins, 2 + (coins / roundsLeft) * 2)
    const raise = top + 1 + Math.floor(rng() * 3)
    return raise <= limit ? { type: 'bid', amount: raise } : { type: 'pass' }
  }
  const price = coinValue(coins, roundsLeft, s.start, rounds)
  if (level === 'normal') return raiseEdge({ values, bid: s.bids[me]!, top, coins, price }) + (rng() - 0.5) * 1.6 > 0 ? { type: 'bid', amount: top + 1 } : { type: 'pass' }

  const options = [0, 1, 2, 3, 4].map((step) => (step ? top + step : 0)).filter((amount) => amount <= coins)
  const totals = options.map(() => 0)
  for (let i = 0; i < BUY_SAMPLES; i++) {
    // 每个选择面对同一批对手比较，减少运气带来的误差
    const purses = s.coins.map((c, seat) => (seat === me ? coins : c ?? guessCoins(s, seat, rng)))
    const prices = purses.map((c, seat) => (seat === me ? price : coinValue(c, roundsLeft, s.start, rounds)))
    const mood = purses.map(() => (rng() - 0.5) * 2.4 - 0.6), seed = Math.floor(rng() * 2 ** 32)
    options.forEach((first, at) => {
      totals[at]! += auction(s, me, first, purses, prices, mood, rngFrom(seed))
    })
  }
  const best = totals.indexOf(Math.max(...totals))
  return best ? { type: 'bid', amount: options[best]! } : { type: 'pass' }
}

// ---------------- 卖房 ----------------

/** 一轮支票的「差价」：出好房和出差房能差多少 */
const spread = (cheques: readonly number[]) => Math.max(...cheques) - Math.min(...cheques)
/** 以后每轮的差价大概怎么分布：从还没露面的支票里随机抽很多轮，从小到大排好 */
function spreads(pool: readonly number[], n: number, rng: Rng): number[] {
  if (pool.length < n) return []
  return ascending(Array.from({ length: 60 }, () => { const deck = shuffle(rng, pool).slice(0, n); return spread(deck) }))
}
/** 按差价大小在手里挑一套：差价排在前百分之几，就出手里第几好的 */
function match(hand: readonly number[], cheques: readonly number[], scale: readonly number[], sway: number): number {
  if (hand.length === 1) return 0
  const size = spread(cheques)
  let below = 0
  for (const v of scale) if (v < size) below++; else if (v === size) below += 0.5
  const rate = scale.length ? below / scale.length : 0.5
  return Math.max(0, Math.min(hand.length - 1, Math.round(rate * (hand.length - 1) + sway)))
}

const SELL_SAMPLES = 160
function sell(s: ForsaleState, me: Seat, level: Difficulty, rng: Rng): ForsaleAction {
  const hand = s.houses[me]!, act = (house: number): ForsaleAction => ({ type: 'sell', house, round: s.round })
  if (hand.length === 1) return act(hand[0]!)
  if (level === 'easy') return act(hand[Math.floor(rng() * hand.length)]!)
  const n = s.houses.length, pool = unseenCheques(s), scale = spreads(pool, n, rng)
  if (level === 'normal' && midSale(s) && spread(s.cheques) >= 4) return act(closest(hand))
  if (level === 'normal') return act(hand[match(hand, s.cheques, scale, (rng() - 0.5) * 1.6)]!)

  const totals = hand.map(() => 0)
  for (let i = 0; i < SELL_SAMPLES; i++) {
    const deck = shuffle(rng, pool), rivals = s.houses.map((list, seat) => (seat === me ? 0 : match(list, s.cheques, scale, (rng() - 0.5) * 2.6)))
    // 之后每轮每人的随机起伏先定好，各个选择共用
    const sway = s.houses.map(() => hand.map(() => (rng() - 0.5) * 2.2))
    hand.forEach((_, choice) => {
      const hands = s.houses.map((list) => [...list])
      let cheques: readonly number[] = s.cheques
      for (let round = 0; round < hand.length; round++) {
        if (round) cheques = ascending(deck.slice((round - 1) * n, round * n))
        let mine = 0
        const played = hands.map((list, seat) => {
          const at = round ? match(list, cheques, scale, seat === me ? 0 : sway[seat]![round]!) : seat === me ? choice : rivals[seat]!
          const house = list.splice(at, 1)[0]!
          if (seat === me) mine = house
          return house
        })
        totals[choice]! += midSale(s, s.round + round) ? settleSale(played, cheques, true).find(row => row.seat === me)!.cheque : cheques[played.reduce((k, house) => k + (house < mine ? 1 : 0), 0)] ?? 0
      }
    })
  }
  return act(hand[totals.indexOf(Math.max(...totals))]!)
}

export function think(s: ForsaleState, seat: Seat, difficulty: Difficulty, rng: Rng): ForsaleAction {
  if (s.phase === 'sell') return sell(s, seat, difficulty, rng)
  const action = buy(s, seat, difficulty, rng)
  return action.type === 'pass' && canRedeem(s, seat) ? { ...action, voucher: true } : action
}
