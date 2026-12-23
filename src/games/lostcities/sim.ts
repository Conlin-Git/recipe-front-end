/**
 * AI 推演用的轻量牌局：手牌用 12 位掩码（每色 12 张，低 3 位是押注卡），数值放在定长数组里，一局几十微秒。
 * 同一份经验打法（ratePlays / rateDraws）既是普通档的思路，也是大师档推演时双方的走法。
 */
import { BONUS, COST, LONG, STALL } from './rules'

const FULL = 0xfff, WAGERS = 7
const VALUE = [0, 0, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
export const SUM = new Uint8Array(4096)
export const COUNT = new Uint8Array(4096)
const LOWEST = new Uint8Array(4096)
for (let mask = 1; mask < 4096; mask++) {
  const low = 31 - Math.clz32(mask & -mask), rest = mask & (mask - 1)
  SUM[mask] = SUM[rest]! + VALUE[low]!
  COUNT[mask] = COUNT[rest]! + 1
  LOWEST[mask] = low
}
/** 线上最后一个数字是 top 时还能放的牌；没有数字时押注卡也能放 */
const ABOVE = Array.from({ length: 11 }, (_, top) => (top ? FULL & ~((1 << (top + 2)) - 1) : FULL))

/** 出牌：颜色 * 12 + 第几张，弃牌再加 60。摸牌：0–4 是弃牌堆，5 是牌堆 */
export const TOSS = 60
export const FROM_DECK = 5

/** 经验打法的权重，由自对弈调出来 */
export interface Weights {
  /** 以后还能摸到某张牌的把握 */
  reach: number
  /** 有线可推进时的基础分 */
  advance: number
  /** 跳过小数字的代价 */
  skip: number
  /** 开线的门槛和看重程度 */
  open: number
  eager: number
  /** 押注的看重程度 */
  wager: number
  /** 弃掉自己有用的牌、弃给对手有用的牌的代价 */
  keep: number
  hope: number
  feed: number
  gift: number
  /** 摸牌：牌堆的基准分、拿有用的牌、拦对手、拖时间 */
  deck: number
  take: number
  deny: number
  slow: number
}
export const TUNED: Weights = { reach: 0.6, advance: 1, skip: 1.1, open: 10.4, eager: 0.54, wager: 0.46, keep: 0.94, hope: 0.82, feed: 0.75, gift: 0.47, deck: 2.7, take: 0.77, deny: 0.37, slow: 0.1 }

export class Table {
  /** 下标：座位 * 5 + 颜色 */
  readonly hand = new Int16Array(10)
  readonly top = new Int8Array(10)
  readonly sum = new Int16Array(10)
  readonly count = new Int8Array(10)
  readonly wagers = new Int8Array(10)
  /** 已经打出或弃掉、大家都看得见的牌 */
  readonly open = new Int16Array(5)
  readonly pile = new Int8Array(60)
  readonly piled = new Int8Array(5)
  readonly deck = new Int8Array(60)
  /** 最近一次打分的结果 */
  readonly options = new Int16Array(24)
  readonly scores = new Float64Array(24)
  left = 0
  turn = 0
  tossed = -1
  stall = 0

  copy(o: Table) {
    this.hand.set(o.hand); this.top.set(o.top); this.sum.set(o.sum); this.count.set(o.count); this.wagers.set(o.wagers)
    this.open.set(o.open); this.pile.set(o.pile); this.piled.set(o.piled); this.deck.set(o.deck)
    this.left = o.left; this.turn = o.turn; this.tossed = o.tossed; this.stall = o.stall
  }
  lay(seat: number, card: number) {
    const color = (card / 12) | 0, rank = card % 12, i = seat * 5 + color
    this.open[color]! |= 1 << rank
    this.count[i]!++
    if (rank < 3) this.wagers[i]!++
    else { this.top[i] = VALUE[rank]!; this.sum[i]! += VALUE[rank]! }
  }
  put(color: number, card: number) {
    this.pile[color * 12 + this.piled[color]!++] = card
    this.open[color]! |= 1 << card % 12
  }
  play(move: number) {
    const card = move % TOSS, color = (card / 12) | 0
    this.hand[this.turn * 5 + color]! &= ~(1 << card % 12)
    if (move < TOSS) { this.lay(this.turn, card); this.tossed = -1; this.stall = 0 }
    else { this.put(color, card); this.tossed = color }
  }
  draw(from: number) {
    let card: number
    if (from === FROM_DECK) { card = this.deck[--this.left]!; this.stall = 0 }
    else { card = this.pile[from * 12 + --this.piled[from]!]!; this.open[from]! &= ~(1 << card % 12); this.stall++ }
    this.hand[this.turn * 5 + ((card / 12) | 0)]! |= 1 << card % 12
    this.tossed = -1
    this.turn = 1 - this.turn
  }
  score(seat: number): number {
    let total = 0
    for (let i = seat * 5; i < seat * 5 + 5; i++) if (this.count[i]) total += (this.sum[i]! - COST) * (1 + this.wagers[i]!) + (this.count[i]! >= LONG ? BONUS : 0)
    return total
  }
  /** 某张没露面的牌轮到自己手里、还来得及用的把握 */
  private chance(w: Weights) { return (this.left / 2 / (this.left + 8)) * w.reach }

  /** 还没开的线，照手里的牌和可能摸到的牌估算最后能净赚多少 */
  prospect(seat: number, color: number, w: Weights): number {
    const mine = this.hand[seat * 5 + color]!, turns = (this.left + 1) >> 1
    const unseen = FULL & ~WAGERS & ~(this.open[color]! | mine), p = this.chance(w)
    const have = COUNT[mine]!, times = 1 + COUNT[mine & WAGERS]!
    let sum = SUM[mine]! + p * SUM[unseen]!, count = have + p * COUNT[unseen]!
    // 剩下的手数不够把牌都放完
    if (count > turns) { sum *= turns / count; count = turns }
    return (sum - COST) * times + (count > LONG - 2 ? Math.min(1, (count - LONG + 2) / 3) * BONUS : 0)
  }

  /** 给当前行动者的每种出法打分，写进 options / scores，返回有几种 */
  ratePlays(w: Weights): number {
    const seat = this.turn, turns = (this.left + 1) >> 1, p = this.chance(w)
    let n = 0
    // 已开的线上还压着多少张没放：放不完时只挑大的放
    let backlog = 0
    for (let c = 0; c < 5; c++) { const i = seat * 5 + c; if (this.count[i]) backlog += COUNT[this.hand[i]! & ABOVE[this.top[i]!]!]! }
    const floor = backlog > turns ? this.cutoff(seat, turns) : 0
    for (let c = 0; c < 5; c++) {
      const i = seat * 5 + c, hand = this.hand[i]!
      if (!hand) continue
      const opened = this.count[i]! > 0, last = this.top[i]!, times = 1 + this.wagers[i]!, held = COUNT[hand & WAGERS]!
      const usable = hand & ABOVE[last]!, unseen = FULL & ~WAGERS & ~(this.open[c]! | hand) & ABOVE[last]!
      const hope = opened ? 0 : this.prospect(seat, c, w)
      // ---- 放上探险线：同色总是先放最小的 ----
      if (usable) {
        let pool = usable
        if (floor && opened) for (; pool & (pool - 1) && VALUE[LOWEST[pool]!]! * times < floor; pool &= pool - 1);
        const rank = LOWEST[pool]!, passed = SUM[unseen & ((1 << rank) - 1)]! * p * times * w.skip
        this.options[n] = c * 12 + rank
        this.scores[n++] = !opened ? (hope - w.open) * w.eager - passed - (rank < 3 ? 0 : held * 2)
          : rank < 3 ? (SUM[usable]! + p * SUM[unseen]! - COST - w.open) * w.wager
          : w.advance + (backlog >= turns ? 20 + VALUE[rank]! * times : 0) - passed
      }
      // ---- 弃掉：看自己还用不用得上，会不会便宜了对手 ----
      const foe = (1 - seat) * 5 + c, theirs = this.count[foe]! ? this.top[foe]! : -1, stake = 1 + this.wagers[foe]!
      const will = opened ? 0 : Math.min(1, Math.max(0, (hope + 18) / 30)) * w.hope
      for (let m = hand; m; m &= m - 1) {
        const rank = LOWEST[m]!, v = VALUE[rank]!
        let cost = 0
        if (!opened) cost += (rank < 3 ? 6 : v * (1 + held)) * will
        else if (usable & (1 << rank)) cost += (rank < 3 ? 5 : v * times) * w.keep
        if (theirs < 0) { if (turns > 4) cost += (rank < 3 ? 4 : v) * w.gift } else if (rank < 3 ? theirs === 0 : v > theirs) cost += (rank < 3 ? 8 : v * stake) * w.feed
        this.options[n] = TOSS + c * 12 + rank
        this.scores[n++] = -cost
      }
    }
    return n
  }
  /** 放不完时的取舍线：低于这个分值的牌跳过，留下的正好放得完 */
  private cutoff(seat: number, turns: number): number {
    for (let floor = 2; floor < 40; floor++) {
      let kept = 0
      for (let c = 0; c < 5; c++) {
        const i = seat * 5 + c
        if (!this.count[i]) continue
        for (let m = this.hand[i]! & ABOVE[this.top[i]!]!; m; m &= m - 1) if (VALUE[LOWEST[m]!]! * (1 + this.wagers[i]!) >= floor) kept++
      }
      if (kept <= turns) return floor
    }
    return 40
  }

  /** 给每种摸法打分，写法同上；第一种总是牌堆 */
  rateDraws(w: Weights): number {
    const seat = this.turn, turns = this.left >> 1
    let backlog = 0, stake = 0, theirs = 0
    for (let c = 0; c < 5; c++) {
      const i = seat * 5 + c
      if (this.count[i]) { const m = this.hand[i]! & ABOVE[this.top[i]!]!; backlog += COUNT[m]!; stake += SUM[m]! * (1 + this.wagers[i]!) }
      if (this.count[(1 - seat) * 5 + c]) theirs++
    }
    // 手里的牌快放不完了：拿弃牌堆可以多拖半手
    const late = backlog && backlog >= turns - 1 ? (stake / backlog) * w.slow - theirs * 0.5 : 0
    let n = 1
    this.options[0] = FROM_DECK
    this.scores[0] = w.deck
    if (this.stall >= STALL) return n
    for (let c = 0; c < 5; c++) {
      if (!this.piled[c] || c === this.tossed) continue
      const rank = this.pile[c * 12 + this.piled[c]! - 1]! % 12, v = VALUE[rank]!, bit = 1 << rank
      const i = seat * 5 + c, j = (1 - seat) * 5 + c
      let value = late
      if (this.count[i]) { if (ABOVE[this.top[i]!]! & bit) value += (rank < 3 ? 4 : v * (1 + this.wagers[i]!)) * w.take * (backlog >= turns ? 0.4 : 1) }
      else {
        // 假设拿到手，这条线值不值得开
        this.hand[i]! |= bit
        const hope = this.prospect(seat, c, w)
        this.hand[i]! &= ~bit
        if (hope > w.open) value += Math.min(12, (rank < 3 ? 4 : v) * w.take + hope * 0.15)
      }
      if (this.count[j] && ABOVE[this.top[j]!]! & bit) value += (rank < 3 ? 5 : v * (1 + this.wagers[j]!)) * w.deny
      this.options[n] = c
      this.scores[n++] = value
    }
    return n
  }
  private best(n: number): number {
    let at = 0
    for (let k = 1; k < n; k++) if (this.scores[k]! > this.scores[at]!) at = k
    return this.options[at]!
  }
  /** 双方都按经验打完，返回 seat 领先多少分 */
  finish(seat: number, w: Weights, midway: boolean): number {
    if (midway) this.draw(this.best(this.rateDraws(w)))
    // 弃牌堆来回拿也有上限，正常几十手就结束
    for (let i = 0; this.left > 0 && i < 400; i++) { this.play(this.best(this.ratePlays(w))); this.draw(this.best(this.rateDraws(w))) }
    return this.score(seat) - this.score(1 - seat)
  }
}
