/**
 * 双城奇观的 AI。三档共用同一套局面估值：
 * - 轻松：只看眼前这一步，带很大的随机误差，不管对手下一步能做什么；
 * - 普通：看眼前这一步，再检查会不会把一步制胜的机会露给对手；
 * - 大师：给看不到的牌抽样，再做多层搜索，按节点数控制用时。
 */
import { shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { CARDS, GUILD_POOL, GUILDS_IN, POOL, T, WONDER_CAP, wonderOf, type LinkId } from './data'
import { apply, builtTotal, cloneState, legal, other, priceOf, statsOf, symbolsOf, tally, wonderQuote, type DuelAction, type DuelState, type Stats } from './rules'

// ---------------- 看不到的牌 ----------------
/** 本时代还没露过面的牌（可能压在背面，也可能一开始就被去掉了） */
export function unseen(s: DuelState): { plain: number[]; guilds: number[]; hidden: number[] } {
  const seen = new Set<number>(s.discard)
  for (const c of s.cities) { c.cards.forEach((id) => seen.add(id)); c.wonders.forEach((w) => { if (w.under !== null) seen.add(w.under) }) }
  const hidden: number[] = []
  s.board.forEach((b, i) => { if (b) { if (b.card === null) hidden.push(i); else seen.add(b.card) } })
  const left = (ids: number[]) => ids.filter((id) => !seen.has(id))
  return { plain: s.age ? left(POOL[s.age]) : [], guilds: s.age === 3 ? left(GUILD_POOL) : [], hidden }
}
/** 给背面牌各安一张可能的牌；时代 III 里行会总共正好 3 张 */
function imagine(s: DuelState, rng: () => number): DuelState {
  const { plain, guilds, hidden } = unseen(s)
  const next = cloneState(s)
  if (!hidden.length) return next
  const need = s.age === 3 ? Math.max(0, GUILDS_IN - (GUILD_POOL.length - guilds.length)) : 0
  const deck = shuffle(rng, [...shuffle(rng, guilds).slice(0, need), ...shuffle(rng, plain).slice(0, hidden.length - need)])
  hidden.forEach((i, k) => { next.board[i]!.card = deck[k]! })
  return next
}

// ---------------- 估值 ----------------
/** 对手视角下不变的背景：以后还会出现哪些造价和连锁，开始思考时算一次 */
interface Outlook {
  /** need[r][n]：手里有 n 份资源 r 时，以后的牌还缺多少份（按建造概率加权） */
  need: number[][]
  links: Partial<Record<LinkId, number>>
  sci: boolean[]
  red: number
  blue: number
  /** 离终局还有多远，1 → 0 */
  far: number
}
function outlook(s: DuelState): Outlook {
  const { plain, guilds } = unseen(s)
  const onBoard = s.board.flatMap((b) => (b?.card != null ? [b.card] : []))
  const future: Array<[number, number]> = [...onBoard.map((id): [number, number] => [id, 0.42]), ...plain.map((id): [number, number] => [id, 0.3]), ...guilds.map((id): [number, number] => [id, 0.15])]
  for (const age of [1, 2, 3] as const) if (age > s.age) for (const id of POOL[age]) future.push([id, age === 1 ? 0.3 : 0.36])
  const o: Outlook = { need: Array.from({ length: 5 }, () => [0, 0, 0, 0, 0, 0, 0, 0]), links: {}, sci: Array(7).fill(false), red: 0, blue: 0, far: 0 }
  for (const [id, p] of future) {
    const c = CARDS[id]!
    for (let r = 0; r < 5; r++) for (let n = 0; n < c.cost[r]!; n++) o.need[r]![n]! += (c.cost[r]! - n) * p
    if (c.from) o.links[c.from] = p * (c.points + c.shield * 1.5 + (c.sci === null ? 0 : 2) + 1.2 * c.cost.reduce((a, b) => a + b, 0)) * 0.75
    if (c.sci !== null) o.sci[c.sci] = true
    if (c.color === 'red') o.red += p
    if (c.color === 'blue') o.blue += p
  }
  if (s.tokens.includes(T.law) || s.box.includes(T.law)) o.sci[T.law] = false
  o.far = s.age === 0 ? 1 : ((3 - s.age) * 20 + s.board.filter((b) => b).length) / 60
  return o
}
const WAR = [0, 1.2, 2.4, 5.6, 6.6, 8.4, 13, 17, 23, 200]
const LORE = [0, 1.2, 3, 6, 12, 26, 400]
/** 每枚金币折合多少分：前期钱能省买价、能多建一座奇迹 */
const COIN = 0.42
/** 奇迹还没建时的潜在价值 */
export function wonderWorth(id: number): number {
  const w = wonderOf(id)
  const act = w.act === 'library' ? 6 : w.act === 'revive' ? 4.5 : w.act === 'raze-brown' ? 3.5 : w.act === 'raze-gray' ? 3.5 : 0
  return w.points + w.shield * 2 + (w.gain + w.drain) * COIN + (w.again ? 5.5 : 0) + (w.any ? 2.4 : 0) + act
}
function tokenWorth(id: number, s: DuelState, seat: Seat, o: Outlook, stats: Stats[]): number {
  const city = s.cities[seat]!, mine = stats[seat]!, rival = stats[other(seat)]!
  const left = builtTotal(s) >= WONDER_CAP ? 0 : city.wonders.filter((w) => w.under === null).length
  switch (id) {
    case T.building: return left * 1.9
    case T.economy: return o.far * 7 + spend(rival, mine, o) * 0.12
    case T.law: { const n = symbolsOf(mine); return LORE[Math.min(6, n + 1)]! - LORE[n]! + 1 }
    case T.masonry: return o.blue * 1.9
    case T.maths: return 0
    case T.strategy: return o.red * 1.7
    case T.theology: return city.wonders.filter((w) => w.under === null && !wonderOf(w.id).again).length * (left ? 3.6 : 0)
    case T.planning: return mine.links.reduce((n, l) => n + (o.links[l] ? 0.7 : 0), 0) + o.far * 2
    default: return 0
  }
}
/** 以后预计要花多少钱买资源 */
function spend(mine: Stats, rival: Stats, o: Outlook): number {
  let total = 0, rawBest = 0, fineBest = 0
  for (let r = 0; r < 5; r++) {
    const have = Math.min(6, mine.makes[r]!), price = priceOf(mine, rival, r)
    total += o.need[r]![have]! * price
    const step = (o.need[r]![have]! - o.need[r]![have + 1]!) * price
    if (r < 3) rawBest = Math.max(rawBest, step); else fineBest = Math.max(fineBest, step)
  }
  return total - rawBest * Math.min(2, mine.raw) * 1.1 - fineBest * Math.min(2, mine.fine) * 1.1
}
function cityWorth(s: DuelState, seat: Seat, o: Outlook, stats: Stats[]): number {
  const city = s.cities[seat]!, mine = stats[seat]!, rival = stats[other(seat)]!
  const t = tally(s, seat, stats)
  let v = t.blue + t.green + t.yellow + t.guild + t.wonder + t.token
  // 钱：手头太紧时更值钱，终局只按三分之一算
  const rate = 1 / 3 + (COIN - 1 / 3) * Math.min(1, o.far * 2)
  v += city.coins * rate + Math.min(city.coins, 6) * 0.16 * Math.min(1, o.far * 2)
  v -= spend(mine, rival, o) * 0.34
  for (const id of city.tokens) v += tokenWorth(id, s, seat, o, stats)
  for (const link of mine.links) v += o.links[link] ?? 0
  // 科技：只有还凑得齐才算威胁
  const n = symbolsOf(mine)
  let reach = n
  for (let k = 0; k < 7; k++) if (!mine.sci[k] && o.sci[k]) reach++
  if (reach >= 6 || n >= 6) v += LORE[Math.min(6, n)]!
  const spare = s.tokens.some((x) => x !== null)
  if (spare) for (let k = 0; k < 6; k++) if (mine.sci[k] === 1 && o.sci[k]) v += 1.3
  // 还没建的奇迹
  const total = builtTotal(s)
  if (total < WONDER_CAP && s.age) {
    const open = city.wonders.filter((w) => w.under === null)
    const chance = Math.min(1, (WONDER_CAP - total) / Math.max(1, s.cities.reduce((k, c) => k + c.wonders.filter((w) => w.under === null).length, 0))) * Math.min(1, 0.25 + o.far * 1.4)
    for (const w of open) v += wonderWorth(w.id) * chance * Math.max(0.12, 0.62 - Math.max(0, wonderQuote(city, mine, rival, w.id).total - city.coins) * 0.045)
  }
  return v
}
const WIN = 1000
/** 从 seat 的角度给局面打分，单位大致是「分」 */
function evaluate(s: DuelState, seat: Seat, o: Outlook): number {
  if (s.end) {
    if (s.end.winner === null) return 0
    const sign = s.end.winner === seat ? 1 : -1
    if (s.end.how !== 'civil') return sign * WIN
    const stats = s.cities.map(statsOf), sum = (x: Seat) => Object.values(tally(s, x, stats)).reduce((a, b) => a + b, 0)
    return sign * 120 + sum(seat) - sum(other(seat))
  }
  const stats = s.cities.map(statsOf)
  const lead = seat === 0 ? s.pawn : -s.pawn
  // 没翻出来的罚金也是压力；越到后面剩下的盾越少，威胁越小
  const war = Math.sign(lead) * WAR[Math.abs(lead)]! * (0.72 + 0.28 * Math.min(1, o.far * 2.5))
  // 时代之间军事落后的一方选先手，略占便宜；轮到谁行动也值一点
  return cityWorth(s, seat, o, stats) - cityWorth(s, other(seat), o, stats) + war + (s.turn === seat ? 1.6 : -1.6)
}

// ---------------- 搜索 ----------------
interface Budget { nodes: number }
/** 内层只展开看起来最好的几手，制胜手一定在最前面 */
function search(s: DuelState, seat: Seat, depth: number, alpha: number, beta: number, o: Outlook, rng: () => number, budget: Budget, age: number, width: number): number {
  if (s.end || depth <= 0 || s.age !== age || budget.nodes <= 0) return evaluate(s, seat, o)
  const mine = s.turn === seat
  const kids = legal(s).map((a) => {
    const next = cloneState(s)
    apply(next, s.turn, a, Math.floor(rng() * 2 ** 32))
    budget.nodes--
    return { next, value: evaluate(next, seat, o) }
  }).sort((a, b) => (mine ? b.value - a.value : a.value - b.value))
  let best = mine ? -Infinity : Infinity
  for (const kid of kids.slice(0, width)) {
    const v = depth === 1 || kid.next.end ? kid.value : search(kid.next, seat, depth - 1, alpha, beta, o, rng, budget, age, width)
    if (mine) { best = Math.max(best, v); alpha = Math.max(alpha, v) } else { best = Math.min(best, v); beta = Math.min(beta, v) }
    if (alpha >= beta) break
  }
  return best
}

/** 对手下一步有没有直接获胜的走法 */
function exposed(s: DuelState, seat: Seat): boolean {
  if (s.end || s.turn === seat) return false
  return legal(s).some((a) => { const next = cloneState(s); apply(next, s.turn, a, 1); return next.end?.winner === s.turn && next.end.how !== 'civil' })
}

function draftMove(s: DuelState, difficulty: Difficulty, rng: () => number): DuelAction {
  const noise = { easy: 14, normal: 3, hard: 0.6 }[difficulty]
  const mine = s.cities[s.turn]!
  const best = s.draft.offer.map((id) => {
    const w = wonderOf(id)
    // 造价互相重合的奇迹更好凑资源
    const fit = mine.wonders.reduce((n, x) => n + wonderOf(x.id).cost.reduce((k, c, r) => k + (c && w.cost[r] ? 0.15 : 0), 0), 0)
    return { id, v: wonderWorth(id) + fit - w.cost.reduce((a, b) => a + b, 0) * 0.5 + rng() * noise }
  }).sort((a, b) => b.v - a.v)[0]!
  return { type: 'pick', wonder: best.id }
}

/** 大师每一步最多展开的局面数，约合 50–150 毫秒 */
const NODES = 9000
export function chooseMove(view: DuelState, seat: Seat, difficulty: Difficulty, rng: () => number): DuelAction {
  if (view.phase === 'draft') return draftMove(view, difficulty, rng)
  const moves = legal(view)
  if (moves.length === 1) return moves[0]!
  const o = outlook(view)
  const roll = () => Math.floor(rng() * 2 ** 32)
  if (difficulty !== 'hard') {
    const noise = difficulty === 'easy' ? 9 : 2.2
    const world = imagine(view, rng)
    const scored = moves.map((a) => {
      const next = cloneState(world)
      apply(next, seat, a, roll())
      let v = evaluate(next, seat, o)
      if (difficulty === 'normal' && exposed(next, seat)) v -= 300
      return { a, v: v + (rng() - 0.5) * 2 * noise }
    })
    return scored.reduce((x, y) => (y.v > x.v ? y : x)).a
  }
  const hidden = view.board.some((b) => b && b.card === null)
  // 走法多时少抽几份样，保证「我走一步、对手应一步」这两层一定算得全，不会漏掉必须拦的绝杀
  const samples = Math.max(2, Math.min(8, Math.floor((NODES * 0.7) / moves.length ** 2)))
  const worlds = Array.from({ length: hidden ? samples : 1 }, () => imagine(view, rng))
  const budget: Budget = { nodes: NODES }
  let ranked = moves.map((a) => ({ a, v: 0 }))
  for (let depth = 0; depth < 12; depth++) {
    // 前两层全看，之后只在前几名里深算
    const pool = depth < 2 ? ranked : ranked.slice(0, depth < 3 ? 10 : 7)
    const round = pool.map(({ a }) => {
      let sum = 0
      for (const world of worlds) {
        const next = cloneState(world)
        apply(next, seat, a, roll())
        budget.nodes--
        sum += search(next, seat, depth, -Infinity, Infinity, o, rng, budget, view.age, depth < 2 ? 40 : 9)
      }
      return { a, v: sum / worlds.length }
    }).sort((x, y) => y.v - x.v)
    // 预算用完时这一层没算全，沿用上一层的结论
    if (budget.nodes <= 0 && depth > 1) break
    ranked = [...round, ...ranked.slice(pool.length)]
    if (budget.nodes <= 0) break
  }
  return ranked[0]!.a
}
