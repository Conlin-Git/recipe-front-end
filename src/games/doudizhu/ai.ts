/**
 * 斗地主 AI。只用自己的手牌和公开信息。
 * - 轻松：按拆牌出，能压就压，不看局势，偶尔走神。
 * - 普通：比较每种出法之后剩下的牌好不好打，分清敌友，看得出必胜的走法。
 * - 大师：在普通的基础上，把没露面的牌随机分给另外两家，推演到底，选平均得分最高的；剩牌少时改用完整搜索。
 */
import type { Difficulty, Seat } from '../core/types'
import { isBomb, pickCards, rankOf, tally } from './combos'
import { bombBudget, type Bid, type DdzAction, type DdzState, nextOf, outside, robbing } from './rules'
import { type Choice, rank, SPARE, steady, type Table } from './policy'
import { advance, moves, rollout, solve, type World } from './sim'
import { type Group, groupSize, type Memo, split, useOf } from './split'

const clock = () => performance.now()
/** 大师一步最多想多久，留出余量给慢一些的手机 */
const BUDGET = 170
/** 大师一步最多抽多少个样本 */
const ROUNDS = 160

export function decide(s: DdzState, seat: Seat, difficulty: Difficulty, rng: () => number, samples = ROUNDS): DdzAction {
  if (s.phase === 'rest' || s.phase === 'over') return { type: 'ready' }
  if (s.phase === 'bid') return { type: 'bid', value: callFor(s, seat, difficulty, rng, samples) }
  if (s.phase === 'double') return { type: 'double', on: dares(s, seat, difficulty, rng, samples) }
  const group = choose(s, seat, difficulty, rng, samples)
  return group ? { type: 'play', cards: pickCards(s.hands[seat]!, useOf(group)) } : { type: 'pass' }
}

// ---------------- 叫牌 ----------------

/** 牌力：王、2、炸弹这些抢得到出牌权的牌，减去要靠别人让的手数 */
function power(count: number[]): number {
  const { groups } = split(count)
  const top = count[17]! * 4 + count[16]! * 3 + count[15]! * 2 + count[14]! * 0.8
  const bombs = groups.filter((g) => isBomb(g.kind)).length
  const slow = groups.filter((g) => !isBomb(g.kind) && g.rank < 12).length
  return top + bombs * 4.5 - slow * 0.9
}
/** 当地主的胜率：把没见过的牌随机分配，补上三张底牌推演 */
function odds(s: DdzState, seat: Seat, samples: number, rng: () => number): number {
  const pool = outside(s, seat).map(rankOf), mine = tally(s.hands[seat]!), memo: Memo = new Map(), until = clock() + BUDGET
  let won = 0, played = 0
  while (played < samples && clock() < until) {
    mix(pool, rng)
    const c = [0, 1, 2].map(() => Array<number>(18).fill(0)), a = nextOf(seat), b = nextOf(a)
    c[seat] = [...mine]
    pool.forEach((r, i) => { c[i < 3 ? seat : i < 20 ? a : b]![r]!++ })
    won += rollout({ c, n: [0, 1, 2].map((i) => (i === seat ? 20 : 17)), landlord: seat, turn: seat, last: null, by: seat, passes: 0, bombs: 0, cap: bombBudget(s), hands: [0, 0, 0] }, memo, steady) > 0 ? 1 : 0
    played++
  }
  return won / Math.max(1, played)
}
function callFor(s: DdzState, seat: Seat, difficulty: Difficulty, rng: () => number, samples: number): number {
  const count = tally(s.hands[seat]!)
  let grade: number
  if (difficulty === 'hard') {
    const p = odds(s, seat, samples, rng)
    grade = p > 0.58 ? 3 : p > 0.5 ? 2 : p > 0.45 ? 1 : 0
  } else {
    const n = power(count) + (difficulty === 'easy' ? (rng() - 0.5) * 7 : 0)
    // 自对弈统计：5 分左右胜率 57%，3 分左右五五开，2 分左右 43%
    grade = n > 5 ? 3 : n > 3.2 ? 2 : n > 2 ? 1 : 0
  }
  if (!s.options.rob) return grade > s.bid ? grade : 0
  // 抢一次翻一倍，前面有人叫过就要更有把握
  const rivals = s.bids.filter((b: Bid) => b.value > 0 && b.seat !== seat).length
  return grade >= (robbing(s) ? Math.min(3, 1 + rivals) : 1) ? 1 : 0
}

// ---------------- 加倍 ----------------

/** 要不要加倍：输赢一起翻倍，所以只看赢面过不过半 */
function dares(s: DdzState, seat: Seat, difficulty: Difficulty, rng: () => number, samples: number): boolean {
  const lord = seat === s.landlord, count = tally(s.hands[seat]!)
  if (difficulty === 'hard') return edge(s, seat, samples, rng) > (s.options.lazy ? 0.15 : 0.05)
  // 自对弈统计的五五开：地主拿到底牌后 4 分，农民 7 分；不洗牌时大家的牌都好，门槛跟着抬
  const need = (lord ? 5 : 7) + (s.options.lazy ? 2.5 : 0)
  return power(count) + (difficulty === 'easy' ? (rng() - 0.35) * 9 : 0) > need
}
/** 敢叫到这个分的人，手里大概至少有多少牌力 */
const CALLED = [0, 2, 3.2, 5]
/** 我这边平均能赢多少：底牌一定在地主手里，其余没见过的随机分；和他叫的分对不上的分法不算 */
function edge(s: DdzState, seat: Seat, samples: number, rng: () => number): number {
  const landlord = s.landlord!, fixed = seat === landlord ? [] : s.bottom, memo: Memo = new Map(), until = clock() + BUDGET
  const pool = outside(s, seat).filter((card) => !fixed.includes(card)).map(rankOf), mine = tally(s.hands[seat]!), first = nextOf(seat), second = nextOf(first)
  const least = seat === landlord || s.forced ? -Infinity : s.options.rob ? CALLED[2]! : CALLED[s.bid]!
  let sum = 0, played = 0
  for (let tries = 0; tries < samples * 5 && played < samples && clock() < until; tries++) {
    mix(pool, rng)
    const c = [0, 1, 2].map(() => Array<number>(18).fill(0))
    c[seat] = [...mine]
    pool.forEach((r, i) => { c[i < 17 ? first : second]![r]!++ })
    if (power(c[landlord]!) < least) continue
    for (const card of fixed) c[landlord]![rankOf(card)]!++
    sum += rollout({ c, n: [...s.counts], landlord, turn: landlord, last: null, by: landlord, passes: 0, bombs: 0, cap: bombBudget(s), hands: [0, 0, 0] }, memo, steady)
    played++
  }
  return ((seat === landlord ? 1 : -1) * sum) / Math.max(1, played)
}

// ---------------- 出牌 ----------------

function tableOf(s: DdzState, seat: Seat): Table {
  const landlord = s.landlord!, foes = [0, 1, 2].filter((i) => (seat === landlord ? i !== seat : i === landlord))
  const by = s.last?.seat ?? null
  return { seat, landlord, capped: bombBudget(s) === 0, count: tally(s.hands[seat]!), last: s.last?.combo ?? null, mate: by !== null && by !== landlord && seat !== landlord, landlordNext: nextOf(seat) === landlord, n: s.counts, pool: tally(outside(s, seat)), foes, memo: new Map() }
}
function choose(s: DdzState, seat: Seat, difficulty: Difficulty, rng: () => number, samples: number): Group | null {
  const t = tableOf(s, seat)
  if (difficulty === 'easy') return casual(t, moves(t.count, t.last, t.memo), rng)
  const ranked = rank(t)
  if (difficulty === 'normal' || ranked.length === 1 || ranked[0]!.score >= SPARE) return ranked[0]!.g
  return deep(s, t, ranked, rng, samples)
}

/** 轻松：拆好牌从小往大出，队友的牌也常常压；三成时候随手出 */
function casual(t: Table, options: Group[], rng: () => number): Group | null {
  if (!options.length) return null
  if (!t.last) {
    const { groups } = split(t.count, t.memo), list = [...groups].sort((a, b) => Number(isBomb(a.kind)) - Number(isBomb(b.kind)) || a.rank - b.rank)
    return list[rng() < 0.35 ? Math.floor(rng() * list.length) : 0]!
  }
  const done = options.find((g) => groupSize(g) === t.n[t.seat])
  if (done) return done
  if (rng() < (t.mate ? 0.6 : 0.18)) return null
  const plain = options.filter((g) => !isBomb(g.kind))
  return plain[0] ?? (rng() < 0.4 ? options[0]! : null)
}

// ---------------- 大师：抽样推演 ----------------

function mix(list: number[], rng: () => number) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), x = list[i]!; list[i] = list[j]!; list[j] = x }
}
/** 剩牌加起来不超过这么多张时，每个样本都算到底 */
const EXACT = 15

/** 一种走法和它在每个样本里的得分；各走法用同一批样本，可以逐个对比 */
interface Arm { g: Group | null; got: number[] }
/** b 比 a 平均好多少，以及这个差距的误差 */
function versus(a: Arm, b: Arm): { gap: number; error: number } {
  const n = Math.min(a.got.length, b.got.length)
  let gap = 0, spread = 0
  for (let i = 0; i < n; i++) gap += (b.got[i]! - a.got[i]!) / n
  for (let i = 0; i < n; i++) spread += (b.got[i]! - a.got[i]! - gap) ** 2
  return { gap, error: Math.sqrt(spread) / Math.max(1, n) }
}
/** 比排第一的走法好到超出误差才换；样本少时差一点说明不了什么 */
const TRUST = 0.8
function leader(live: Arm[]): Arm {
  let best = live[0]!, edge = 0
  for (const arm of live.slice(1)) { const { gap, error } = versus(live[0]!, arm); if (gap - error * TRUST > edge) { edge = gap - error * TRUST; best = arm } }
  return best
}
/** 淘汰明显不如领先者的走法 */
function trim(live: Arm[]): Arm[] {
  const top = leader(live)
  return live.filter((arm) => { const { gap, error } = versus(arm, top); return arm === top || gap < 2 * error + 0.01 })
}
function deep(s: DdzState, t: Table, ranked: Choice[], rng: () => number, samples: number): Group | null {
  const { seat, landlord } = t, until = clock() + BUDGET
  // 地主手里一定有还没打出的底牌
  const fixed = seat === landlord ? [] : s.bottom.filter((card) => !s.moves.some((m) => m.cards.includes(card)))
  const pool = outside(s, seat).filter((card) => !fixed.includes(card)).map(rankOf), base = fixed.map(rankOf)
  const others = [nextOf(seat), nextOf(nextOf(seat))] as const
  const total = t.n[0]! + t.n[1]! + t.n[2]!
  const hold = ranked.find((r) => !r.g)
  const field = ranked.slice(0, 9)
  if (hold && !field.includes(hold)) field[field.length - 1] = hold
  let live: Arm[] = field.map((r) => ({ g: r.g, got: [] }))
  for (let round = 1; round <= samples && live.length > 1 && clock() < until; round++) {
    mix(pool, rng)
    const c = [0, 1, 2].map(() => Array<number>(18).fill(0)), first = others[0], need = t.n[first]! - (first === landlord ? base.length : 0)
    pool.forEach((r, i) => { c[i < need ? first : others[1]]![r]!++ })
    for (const r of base) c[landlord]![r]!++
    const batch: number[] = []
    for (const arm of live) {
      // 超时就丢掉这一批没比完的，按已有的样本定
      if (clock() > until) return leader(live).g
      const w: World = { c: [[...c[0]!], [...c[1]!], [...c[2]!]], n: [...t.n], landlord, turn: seat, last: t.last, by: s.last?.seat ?? seat, passes: s.passes, bombs: 0, cap: bombBudget(s), hands: [0, 1, 2].map((i) => s.moves.filter((m) => m.seat === i && m.cards.length).length) }
      w.c[seat] = [...t.count]
      advance(w, arm.g)
      const value = (total <= EXACT ? solve(w, 1200, t.memo) : null) ?? rollout(w, t.memo, steady)
      batch.push(seat === landlord ? value : -value)
    }
    live.forEach((arm, i) => arm.got.push(batch[i]!))
    if (round % 8 === 0) live = trim(live)
  }
  return leader(live).g
}
