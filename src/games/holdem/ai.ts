/**
 * AI：先推断每个对手可能的底牌（ranges.ts），再用蒙特卡洛估胜率，最后按底池赔率、位置和人数做决定。
 * - 轻松：把对手当随机牌，估得也不准，爱跟、很少加注。
 * - 普通：会看对手的动作，按胜率和赔率打，偶尔诈唬。
 * - 大师：比较过牌、跟注和几种下注尺寸的期望，把「对手会不会弃」算进去；差不多的选择随机混着用，让人猜不透。
 * 开了 72 赏金时，拿着 7 和 2 把能多收的赏金一起算进底池（bonus），所以会比平时更敢诈唬；没开或不是这手牌时 bonus 是 0，走法不变。
 */
import type { Difficulty, Seat } from '../core/types'
import { codeOf, evaluate } from './poker'
import { COMBOS, comboOf, FIRST, NEUTRAL, RANK, rangeOf, readOf, SECOND, strengths, usual, type Read } from './ranges'
import { bountyOf, type HoldemAction, type HoldemState, legal, type Legal, live, prizeOf, totalPot } from './rules'

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))

/** 一批模拟结果：每局我的牌力、各对手的牌力与当下强弱 */
interface Sample {
  rivals: Seat[]
  n: number
  mine: Float64Array
  /** [局][对手] 摊平 */
  score: Float64Array
  now: Float32Array
  weights: Float32Array[]
  table: Float32Array
}
function simulate(s: HoldemState, seat: Seat, times: number, rng: () => number, how: 'random' | 'blurred' | 'sharp', reads: Read[]): Sample {
  const board = s.board.map(codeOf), own = s.players[seat]!.cards.map(codeOf)
  const rivals = s.players.flatMap((p, i) => (i !== seat && live(p) ? [i] : []))
  const tables = how === 'random' ? [strengths([])] : [0, 3, 4, 5].filter((n) => n <= board.length).map((n) => strengths(board.slice(0, n)))
  const used = new Uint8Array(52)
  for (const c of [...board, ...own]) used[c] = 1
  const exposed = s.players.map((p, i) => i !== seat && p.openCard ? codeOf(p.openCard) : -1)
  for (const c of exposed) if (c >= 0) used[c] = 1
  const weights: Float32Array[] = [], ladders: Float64Array[] = []
  for (const r of rivals) {
    const w = how === 'random' ? new Float32Array(COMBOS).fill(1) : rangeOf(s, r, tables, reads[r]!, how === 'blurred' ? 0.4 : 0)
    const ladder = new Float64Array(COMBOS)
    let total = 0
    const open = exposed[r]!
    for (let k = 0; k < COMBOS; k++) {
      const a = FIRST[k]!, b = SECOND[k]!
      if ((used[a] && a !== open) || (used[b] && b !== open) || (open >= 0 && a !== open && b !== open)) w[k] = 0
      total += w[k]!
      ladder[k] = total
    }
    weights.push(w); ladders.push(ladder)
  }
  const m = rivals.length, table = tables.at(-1)!, mine = new Float64Array(times), score = new Float64Array(times * m), now = new Float32Array(times * m)
  const cards = new Uint8Array(7), taken = new Uint8Array(52), picks = new Int32Array(m), known = board.length
  board.forEach((c, i) => { cards[i] = c })
  let n = 0
  for (let t = 0; t < times; t++) {
    taken.set(used)
    let ok = true
    for (let j = 0; j < m && ok; j++) {
      const open = exposed[rivals[j]!]!
      if (open >= 0) taken[open] = 0
      const ladder = ladders[j]!, total = ladder[COMBOS - 1]!
      ok = false
      for (let tries = 0; tries < 12 && !ok; tries++) {
        const x = rng() * total
        let low = 0, high = COMBOS - 1
        while (low < high) { const mid = (low + high) >> 1; if (ladder[mid]! > x) high = mid; else low = mid + 1 }
        if (taken[FIRST[low]!] || taken[SECOND[low]!]) continue
        taken[FIRST[low]!] = taken[SECOND[low]!] = 1
        picks[j] = low
        ok = true
      }
    }
    if (!ok) continue
    for (let i = known; i < 5; i++) { let c = Math.floor(rng() * 52); while (taken[c]) c = Math.floor(rng() * 52); taken[c] = 1; cards[i] = c }
    cards[5] = own[0]!; cards[6] = own[1]!
    mine[n] = evaluate(cards, 7)
    for (let j = 0; j < m; j++) {
      const k = picks[j]!
      cards[5] = FIRST[k]!; cards[6] = SECOND[k]!
      score[n * m + j] = evaluate(cards, 7)
      now[n * m + j] = table[k]!
    }
    n++
  }
  return { rivals, n, mine, score, now, weights, table }
}
/** 所有对手都留到最后时我的胜率（平分按份算） */
function equityOf(x: Sample): number {
  const m = x.rivals.length
  let won = 0
  for (let t = 0; t < x.n; t++) {
    let ties = 1
    for (let j = 0; j < m && ties; j++) { const v = x.score[t * m + j]!; if (v > x.mine[t]!) ties = 0; else if (v === x.mine[t]!) ties++ }
    if (ties) won += 1 / ties
  }
  return x.n ? won / x.n : 0.5
}
/** 对随机牌的胜率，单测用它核对模拟是否准确 */
export function equity(s: HoldemState, seat: Seat, times: number, rng: () => number): number {
  return equityOf(simulate(s, seat, times, rng, 'random', []))
}

/** 他的牌里最强的 part 部分，门槛在哪 */
function cutoff(weights: Float32Array, table: Float32Array, order: number[], part: number): number {
  let total = 0, sum = 0
  for (let k = 0; k < COMBOS; k++) total += weights[k]!
  for (const k of order) { sum += weights[k]!; if (sum >= total * part) return table[k]! }
  return 0
}

/** 我在下注轮里是不是最后说话 */
function lastToAct(s: HoldemState, seat: Seat): boolean {
  const n = s.players.length, far = (i: Seat) => (i - s.button - 1 + n * 2) % n
  return s.players.every((p, i) => i === seat || !live(p) || !p.stack || far(i) < far(seat))
}
/** 我之后、这一轮还没行动过的人 */
const behind = (s: HoldemState, seat: Seat) => s.players.filter((p, i) => i !== seat && live(p) && p.stack > 0 && !p.acted).length

export function decide(s: HoldemState, seat: Seat, difficulty: Difficulty, rng: () => number): HoldemAction {
  if (s.phase !== 'bet' || s.turn !== seat) return { type: 'ready' }
  const l = legal(s, seat)
  const action = difficulty === 'hard' ? master(s, seat, l, rng) : difficulty === 'normal' ? regular(s, seat, l, rng) : casual(s, seat, l, rng)
  // 不花钱就能看牌时从不弃牌
  return action.type === 'fold' && !l.owe ? { type: 'check' } : action
}
const stay = (l: Legal): HoldemAction => ({ type: l.owe ? 'call' : 'check' })
/** 加注到大约 to：取整到 5 的倍数、收进合法范围；差一点就全下时干脆全下 */
function raise(s: HoldemState, seat: Seat, l: Legal, to: number): HoldemAction {
  if (!l.canRaise) return stay(l)
  // 没人跟得起的部分没有意义，按场上最深的对手封顶
  const reach = Math.max(...s.players.filter((p, i) => i !== seat && live(p)).map((p) => p.bet + p.stack)), cap = Math.min(l.max, Math.max(l.min, reach))
  const value = clamp(Math.round(to / s.small) * s.small, l.min, cap)
  return value >= l.max * 0.85 || value === l.max ? { type: 'allin' } : { type: 'raise', to: value }
}

// ---------------- 轻松：松、被动、估不准 ----------------

function casual(s: HoldemState, seat: Seat, l: Legal, rng: () => number): HoldemAction {
  const x = simulate(s, seat, 220, rng, 'random', []), m = x.rivals.length, pot = totalPot(s), me = s.players[seat]!, bonus = bountyOf(s, seat)
  const eq = clamp(equityOf(x) + (rng() - 0.5) * 0.2, 0, 1), fair = 1 / (m + 1), odds = l.owe / (pot + l.owe + bonus)
  const strong = eq > fair + (1 - fair) * 0.52
  if ((strong && rng() < 0.4) || (bonus && rng() < 0.3)) return raise(s, seat, l, l.target + (pot + l.owe) * (0.3 + rng() * 0.35))
  if (!l.owe) return { type: 'check' }
  // 大额下注才会犹豫
  const heavy = l.owe / (me.stack + me.bet) > 0.4 ? 0.06 : -0.05
  return eq > odds + heavy || (l.owe <= s.big && eq > fair * 0.6) ? { type: 'call' } : { type: 'fold' }
}

// ---------------- 普通：看胜率和赔率 ----------------

function regular(s: HoldemState, seat: Seat, l: Legal, rng: () => number): HoldemAction {
  const pot = totalPot(s), me = s.players[seat]!, deep = me.from / s.big, bonus = bountyOf(s, seat), rank = bonus ? 0.2 : RANK[comboOf(codeOf(me.cards[0]!), codeOf(me.cards[1]!))]!
  const raises = s.log.filter((m) => m.street === 0 && m.kind === 'raise').length, wait = behind(s, seat)
  if (!s.street && !raises && deep > 8) {
    const open = usual(1 + wait) * 0.62, limpers = s.log.filter((m) => m.kind === 'call').length
    if (rank < open * (limpers ? 0.8 : 1)) return raise(s, seat, l, s.big * (2.5 + limpers))
    if (!l.owe) return { type: 'check' }
    return rank < open * 1.7 && (limpers || l.owe < s.big) ? { type: 'call' } : { type: 'fold' }
  }
  const x = simulate(s, seat, 420, rng, 'blurred', s.players.map(() => NEUTRAL)), m = x.rivals.length
  const eq = clamp(equityOf(x) + (rng() - 0.5) * 0.1, 0, 1), fair = 1 / (m + 1), odds = l.owe / (pot + l.owe + bonus)
  // 翻牌前短码：好牌直接推
  if (!s.street && deep <= 8) {
    if (rank < usual(1 + wait) * (raises ? 0.4 : 0.7)) return raise(s, seat, l, l.max)
    return !l.owe ? { type: 'check' } : eq > odds + 0.03 ? { type: 'call' } : { type: 'fold' }
  }
  if (!l.owe) {
    if (eq > fair + (1 - fair) * 0.24) return rng() < 0.82 ? raise(s, seat, l, l.target + pot * (0.45 + rng() * 0.3)) : { type: 'check' }
    // 偶尔偷一下
    return rng() < (m === 1 ? 0.14 : 0.05) + (bonus ? 0.25 : 0) ? raise(s, seat, l, l.target + pot * 0.5) : { type: 'check' }
  }
  if (eq > fair + (1 - fair) * 0.5 && eq > 0.55 && rng() < 0.7) return raise(s, seat, l, l.target + (pot + l.owe) * (0.6 + rng() * 0.3))
  const margin = s.street === 3 ? 0.01 : lastToAct(s, seat) ? 0.02 : 0.05
  return eq > odds + margin ? { type: 'call' } : { type: 'fold' }
}

// ---------------- 大师：比较期望 ----------------

/** 面对全下，短码时别人大概会用多少手牌来跟 */
const callShove = (blinds: number) => clamp(1.9 / (blinds + 1.2) ** 0.85, 0.08, 0.95)

function master(s: HoldemState, seat: Seat, l: Legal, rng: () => number): HoldemAction {
  const pot = totalPot(s), me = s.players[seat]!, bonus = bountyOf(s, seat), rank = RANK[comboOf(codeOf(me.cards[0]!), codeOf(me.cards[1]!))]!, reads = s.players.map((_, i) => readOf(s, i))
  const players = s.players.filter((p) => p.dealt).length, wait = behind(s, seat)
  const raises = s.log.filter((m) => m.street === 0 && m.kind === 'raise').length, limpers = s.log.filter((m) => m.street === 0 && m.kind === 'call').length
  /** 有效筹码（大盲数）：我和最深的对手里较小的那个 */
  const deep = Math.min(me.from, Math.max(...s.players.flatMap((p, i) => (i !== seat && live(p) ? [p.from] : [0])))) / s.big
  if (!s.street && !raises && deep > 11) {
    // 按位置开池：后面人越少打得越宽
    const open = players === 2 ? (l.owe ? 0.82 : 0.42) : wait === 0 ? 0.13 : wait <= 1 ? 0.46 : wait === 2 ? 0.42 : wait === 3 ? 0.3 : wait === 4 ? 0.23 : wait === 5 ? 0.19 : 0.155
    const range = limpers && players > 2 ? open * 0.62 : open
    if (rank < range * (0.92 + rng() * 0.16) || (bonus && rng() < 0.75)) return raise(s, seat, l, s.big * ((players === 2 ? 2.4 : 2.6) + limpers))
    if (!l.owe) return { type: 'check' }
    return (limpers && rank < range * 1.7) || (l.owe < s.big && rank < 0.62) ? { type: 'call' } : { type: 'fold' }
  }
  const x = simulate(s, seat, s.street ? 1100 : 900, rng, 'sharp', reads), m = x.rivals.length, eq = equityOf(x)
  const last = lastToAct(s, seat), river = s.street === 3
  if (!s.street && raises && deep > 11) {
    // 面对加注：最好的牌再加，能实现赔率的跟，刚好不够跟的同花牌偶尔拿来诈唬，其余弃掉
    const suited = me.cards[0]![0] === me.cards[1]![0], small = players === 2, value = raises === 1 ? (small ? 0.12 : 0.05) : raises === 2 ? (small ? 0.045 : 0.022) : 0.01
    const need = l.owe / (pot + l.owe + bonus), real = clamp((last ? 0.92 : 0.8) + (suited ? 0.05 : 0) - (m - 1) * 0.02, 0.6, 1), good = eq * real - need
    const to = l.target * (last ? 3 : 3.7) - (raises > 1 ? l.target * 1.2 : 0)
    if (rank < value * (0.85 + rng() * 0.3)) return raise(s, seat, l, to > l.max * 0.4 ? l.max : to)
    if (good > 0.01 || (raises > 1 && rank < value * 2)) return { type: 'call' }
    if (raises === 1 && l.canRaise && ((suited && good > -0.09 && rng() < 0.2) || (bonus && rng() < 0.35))) return raise(s, seat, l, to)
    return l.owe ? { type: 'fold' } : { type: 'check' }
  }
  /** 眼下的牌力名次，决定被反加注时能不能扛住 */
  const strength = x.table[comboOf(codeOf(me.cards[0]!), codeOf(me.cards[1]!))]!
  const reach = Math.max(...x.rivals.map((i) => s.players[i]!.bet + s.players[i]!.stack)), top = Math.min(l.max, reach)

  // 跟注或过牌：还有后续下注时，中等牌很难兑现全部胜率，位置差更难
  const settled = river || me.stack <= l.owe || x.rivals.every((i) => !s.players[i]!.stack)
  const keep = settled ? 1 : clamp((last ? 0.97 : 0.86) - (m - 1) * 0.03 + Math.max(0, eq - 0.6) * 0.5, 0.7, 1.05)
  const options: Array<{ action: HoldemAction; ev: number }> = [{ action: stay(l), ev: eq * keep * (prizeOf(s, seat) + bonus) - l.owe }]
  if (l.owe) options.push({ action: { type: 'fold' }, ev: 0 })
  if (l.canRaise) {
    const order = Array.from({ length: COMBOS }, (_, k) => k).filter((k) => x.table[k]! >= 0).sort((a, b) => x.table[b]! - x.table[a]!)
    const base = pot + l.owe, sizes = new Set<number>()
    const wanted = [0.33, 0.55, 0.8, 1.2].map((f) => l.target + base * f)
    for (const to of wanted) sizes.add(clamp(Math.round(to / s.small) * s.small, Math.min(l.min, top), top) >= top * 0.62 ? top : clamp(Math.round(to / s.small) * s.small, l.min, top))
    // 筹码不深，或者已经投进去不少时，才考虑直接全下
    if (top - me.bet <= base * 1.9 || (!s.street && deep <= 14)) sizes.add(top)
    for (const to of sizes) if (to > s.high) options.push({ action: to >= top ? raise(s, seat, l, l.max) : { type: 'raise', to }, ev: raiseValue(s, seat, x, order, to, { pot, bonus, strength, river, last, reads, eq }) })
  }
  // 期望接近的选择随机混着用：诈唬和价值下注才分不出来
  const best = Math.max(...options.map((o) => o.ev)), heat = Math.max(s.big * 0.25, pot * 0.018)
  const odds = options.map((o) => Math.exp((o.ev - best) / heat)), total = odds.reduce((a, b) => a + b, 0)
  let r = rng() * total, choice = options[0]!.action
  for (let i = 0; i < options.length; i++) { r -= odds[i]!; if (r <= 0) { choice = options[i]!.action; break } }
  // 只用好牌下注会被人看穿：没有摊牌价值的牌按比例拿来诈唬，尺寸和价值下注一样。对手越爱跟，诈唬越少
  if (s.street && l.canRaise && m <= 2 && eq < 0.42) {
    const sticky = Math.max(...x.rivals.map((i) => reads[i]!.sticky)), often = clamp(1.7 - sticky, 0.15, 1) * (last ? 1.2 : 0.85) * (m === 1 ? 1 : 0.4)
    const size = l.target + (pot + l.owe) * (rng() < 0.5 ? 0.55 : 0.8)
    if (choice.type === 'check' && rng() < 0.42 * often) return raise(s, seat, l, size)
    // 被下注时只拿听牌反加注：被跟了也还有机会
    if (choice.type === 'fold' && !river && strength > 0.5 && rng() < 0.12 * often) return raise(s, seat, l, size)
  }
  return choice
}

/** 加注到 to 的期望：每一局模拟里，牌够好的对手才跟；没人跟就直接收池 */
function raiseValue(s: HoldemState, seat: Seat, x: Sample, order: number[], to: number, k: { pot: number; bonus: number; strength: number; river: boolean; last: boolean; reads: Read[]; eq: number }): number {
  const me = s.players[seat]!, m = x.rivals.length, cost = to - me.bet, shove = to >= me.bet + me.stack
  /** 对手为了不被白白偷走要守住的比例；实际上大家都比这个数更爱跟一点 */
  const guard = k.pot / (k.pot + cost)
  const bars: number[] = [], traps: number[] = [], adds: number[] = [], bets: number[] = []
  x.rivals.forEach((i, j) => {
    const p = s.players[i]!
    let part = guard * (m === 1 ? 1.4 : 1.25)
    if (!s.street && (shove || p.stack + p.bet <= to)) part = callShove(Math.min(to, p.bet + p.stack) / s.big) * (m > 2 ? 0.8 : 1)
    // 已经投进去大半的人不太会弃
    else if (p.stack + p.bet <= to) part = Math.max(part, clamp(1 - (p.stack / (k.pot + cost)) * 0.8, 0.3, 0.9))
    part = clamp(part * k.reads[i]!.sticky, 0.05, 0.97)
    bars[j] = p.stack ? cutoff(x.weights[j]!, x.table, order, part) : -1
    traps[j] = p.stack + p.bet > to && !k.river ? cutoff(x.weights[j]!, x.table, order, part * 0.14) : 2
    adds[j] = Math.min(p.stack, Math.max(0, to - p.bet))
    bets[j] = p.bet
  })
  let value = 0
  for (let t = 0; t < x.n; t++) {
    let gain = k.pot, ties = 1, matched = 0, trapped = false, met = false
    for (let j = 0; j < m; j++) {
      const now = x.now[t * m + j]!
      if (now < bars[j]!) continue
      met = true
      gain += adds[j]!
      matched = Math.max(matched, bets[j]! + adds[j]!)
      if (now >= traps[j]!) trapped = true
      const v = x.score[t * m + j]!
      if (v > x.mine[t]!) ties = 0
      else if (ties && v === x.mine[t]!) ties++
    }
    if (!met) { value += k.pot + k.bonus; continue }
    const paid = Math.max(0, Math.min(to, matched) - me.bet)
    // 碰上再加注，牌不够硬就只能放弃
    if (trapped && !shove && k.strength < 0.93) { value -= paid; continue }
    value += (ties ? (gain + paid) / ties + (ties === 1 ? k.bonus : 0) : 0) - paid
  }
  value /= Math.max(1, x.n)
  // 没牌硬偷的风险比模型里大：对手的跟注范围估不准
  const thin = k.eq < 0.35 ? 0.2 : 0.12
  return value - cost * thin - (shove ? cost * 0.04 : 0)
}
