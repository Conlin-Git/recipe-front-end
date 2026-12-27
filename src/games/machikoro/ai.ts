/** 骰子街 AI。核心是「还要几回合能建完全部地标」的估算：easy 随机，normal 看一步，hard 把之后的发展推演到终局。 */
import { pick, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { CARD, CARDS, MARK, type CardId, type MarkId } from './cards'
import { priceOf, refundOf, canPlus, canReroll, count, goal, has, minor, settle, total, yieldOf, type MachiAction, type MachiState, type Town } from './rules'

const P1 = [0, 1, 1, 1, 1, 1, 1].map((v) => v / 6)
const P2 = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map((v) => v / 36)
const SUMS = 15

/** 与自己买什么无关的外部环境，推演时只算一次 */
interface World {
  rivals: number
  /** 对手们一轮里掷出各点数的期望次数 */
  foeRolls: number[]
  /** 自己掷出各点数时要付给对手的钱 */
  toll: number[]
  publisher: number
  tax: number
  marks: Array<{ id: MarkId; cost: number }>
}
const NONE = Array<number>(SUMS).fill(0)
const BLANK: World = { rivals: 1, foeRolls: NONE, toll: NONE, publisher: 1, tax: 3, marks: [] }
const own = new Float64Array(SUMS + 2), foe = new Float64Array(SUMS + 2)
function worldOf(s: MachiState, seat: Seat): World {
  const foeRolls = Array<number>(SUMS).fill(0), toll = Array<number>(SUMS).fill(0)
  let publisher = 0, tax = 0
  s.towns.forEach((t, i) => {
    if (i === seat) return
    // 有火车站也不一定掷两颗：看对手的城更适合哪种
    const two = has(t, 'station') ? (income(t, BLANK).dice === 2 ? 0.95 : 0.1) : 0
    for (let v = 1; v <= 12; v++) foeRolls[v]! += (P1[v] ?? 0) * (1 - two) + (P2[v] ?? 0) * two
    for (const c of CARDS) {
      const n = count(t, c.id)
      if (!n) continue
      if (c.color === 'red') for (let v = c.lo; v <= c.hi; v++) toll[v]! += n * yieldOf(t, c.id)
      if (c.icon === 'cup' || c.icon === 'bread') publisher += n
    }
    tax += t.coins >= 10 ? Math.floor(t.coins / 2) : 1
  })
  return { rivals: s.towns.length - 1, foeRolls, toll, publisher, tax, marks: goal(s) }
}

/** 一整轮（自己掷一次、对手各掷一次）的期望收入，以及自己该掷几颗 */
function income(t: Town, w: World): { rate: number; dice: 1 | 2; own: number } {
  own.fill(0); foe.fill(0)
  for (const c of CARDS) {
    const n = t.cards[c.id]
    if (!n) continue
    let mine = 0, theirs = 0
    if (c.color === 'purple') {
      mine = c.id === 'stadium' ? w.rivals * 1.8 : c.id === 'tv' ? 4.5 : c.id === 'business' ? 2 : c.id === 'publisher' ? w.publisher * 0.85 : w.tax * 0.8
    } else {
      const y = n * yieldOf(t, c.id)
      if (c.color !== 'red') mine = y
      if (c.color === 'blue') theirs = y
      if (c.color === 'red') theirs = y * 0.8
    }
    for (let v = c.lo; v <= c.hi; v++) { own[v]! += mine; foe[v]! += theirs }
  }
  for (let v = 1; v < SUMS; v++) own[v]! -= w.toll[v]! * 0.8
  const harbor = has(t, 'harbor')
  let one = 0, two = 0, others = 0
  const at = (v: number) => (harbor && v >= 10 ? Math.max(own[v]!, own[v + 2]!) : own[v]!)
  for (let v = 1; v <= 6; v++) one += own[v]! / 6
  for (let v = 2; v <= 12; v++) two += P2[v]! * at(v)
  for (let v = 1; v <= 12; v++) others += w.foeRolls[v]! * foe[v]!
  if (has(t, 'radio')) {
    const a = one, b = two
    one = 0; two = 0
    for (let v = 1; v <= 6; v++) one += Math.max(own[v]!, a) / 6
    for (let v = 2; v <= 12; v++) two += P2[v]! * Math.max(at(v), b)
  }
  if (has(t, 'park')) two *= 1.2
  const dice = has(t, 'station') && two > one ? 2 : 1
  const best = dice === 2 ? two : one
  return { rate: best + others, dice, own: best }
}

const remaining = (t: Town, w: World) => w.marks.filter((m) => !has(t, m.id))
/** 按当前收入粗估还要几回合：每回合最多建一个地标，也受攒钱速度限制 */
function horizon(t: Town, w: World, coins = t.coins): number {
  const left = remaining(t, w)
  if (!left.length) return 0
  const cost = left.reduce((sum, m) => sum + m.cost, 0)
  const rate = Math.max(0.3, income(t, w).rate + (has(t, 'airport') ? 6 : 0))
  return Math.max(left.length, (cost - coins) / rate)
}
const withCard = (t: Town, id: CardId, coins = t.coins): Town => ({ coins: coins - CARD[id].cost, cards: { ...t.cards, [id]: count(t, id) + 1 }, marks: t.marks })
const withMark = (t: Town, id: MarkId, coins = t.coins): Town => ({ coins: coins - MARK[id].cost, cards: t.cards, marks: [...t.marks, id] })

type Buy = { type: 'buy'; card: CardId } | { type: 'build'; mark: MarkId } | { type: 'pass' }
function options(t: Town, w: World, stock: Partial<Record<CardId, number>>, s?: MachiState): Buy[] {
  const list: Buy[] = [{ type: 'pass' }]
  for (const m of remaining(t, w)) if (m.cost <= t.coins) list.push({ type: 'build', mark: m.id })
  for (const c of CARDS) if ((stock[c.id] ?? 0) > 0 && priceOf(s, c.id) <= t.coins && !(c.color === 'purple' && count(t, c.id))) list.push({ type: 'buy', card: c.id })
  return list
}
const applyBuy = (t: Town, b: Buy, s?: MachiState): Town => (b.type === 'buy' ? withCard(t, b.card, t.coins + CARD[b.card].cost - priceOf(s, b.card) + refundOf(s, b.card)) : b.type === 'build' ? withMark(t, b.mark) : has(t, 'airport') ? { ...t, coins: t.coins + 10 } : t)

/** 只看自己、按期望收入推演到建完全部地标，返回用掉的回合数 */
function project(start: Town, w: World, round: number, stock: Partial<Record<CardId, number>>): number {
  let t = start
  const left = { ...stock }
  for (let turn = 1; turn <= 45; turn++) {
    const rate = Math.max(0.3, income(t, w).rate)
    t = { ...t, coins: t.coins + rate }
    const b = normalBuy(round + turn, t, w, left)
    if (b.type === 'buy') left[b.card]!--
    t = applyBuy(t, b)
    if (!remaining(t, w).length) return turn - Math.min(0.99, t.coins / rate)
  }
  return 45 + horizon(t, w)
}

/** 某个点数对我的价值：自己的净收入为主，顺带压低领先的对手 */
function worth(s: MachiState, seat: Seat, sum: number, w: World, spite: number): number {
  const { coins } = settle(s.towns, seat, sum)
  const me = s.towns[seat]!
  let v = coins[seat]! - me.coins
  if (sum === 6) v += (count(me, 'tv') ? 4.5 : 0) + (count(me, 'business') ? 2 : 0)
  if (s.dice.length === 2 && s.dice[0] === s.dice[1] && has(me, 'park') && total(s) === sum - s.plus) v += income(me, w).rate
  if (spite) s.towns.forEach((t, i) => { if (i !== seat) v -= (coins[i]! - t.coins) * spite })
  return v
}

export function chooseAction(s: MachiState, seat: Seat, difficulty: Difficulty, rng: () => number): MachiAction {
  const me = s.towns[seat]!
  const rivals = s.towns.map((_, i) => i).filter((i) => i !== seat)
  if (difficulty === 'easy') return easyAction(s, me, rivals, rng)
  const w = worldOf(s, seat)
  const hard = difficulty === 'hard'
  switch (s.phase) {
    case 'roll': return { type: 'roll', dice: has(me, 'station') ? income(me, w).dice : 1 }
    case 'rolled': {
      const spite = hard ? 0.35 / rivals.length : 0
      const now = worth(s, seat, total(s), w, spite)
      const plus = canPlus(s) ? worth(s, seat, total(s) + 2, w, spite) : -Infinity
      if (canReroll(s)) {
        let expected = income(me, w).own
        if (hard) {
          // 重掷后仍可能加点，也可能掷出两颗相同
          expected = 0
          const p = s.dice.length === 2 ? P2 : P1
          for (let v = 1; v < p.length; v++) if (p[v]) expected += p[v]! * Math.max(worth({ ...s, dice: [v] }, seat, v, w, spite), has(me, 'harbor') && v >= 10 ? worth({ ...s, dice: [v] }, seat, v + 2, w, spite) : -Infinity)
          if (s.dice.length === 2 && has(me, 'park')) expected += income(me, w).rate / 6
        }
        if (Math.max(now, plus) < expected) return { type: 'reroll' }
      }
      return { type: 'keep', plus: plus > now }
    }
    case 'tv': {
      const threat = (i: Seat) => Math.min(5, s.towns[i]!.coins) - (hard ? horizon(s.towns[i]!, worldOf(s, i)) * 0.15 : 0) + s.towns[i]!.coins * 0.001
      return { type: 'tv', target: shuffle(rng, rivals).reduce((a, b) => (threat(b) > threat(a) ? b : a)) }
    }
    case 'trade': {
      const base = income(me, w).rate
      let best: MachiAction = { type: 'notrade' }, score = 0.05
      const mine = (Object.keys(me.cards) as CardId[]).filter(minor)
      // 几家都有想要的牌时随机挑一家，不总找座位号最小的人
      for (const target of shuffle(rng, rivals)) {
        const foeTown = s.towns[target]!
        const foeWorld = hard ? worldOf(s, target) : null
        const foeBase = foeWorld ? income(foeTown, foeWorld).rate : 0
        for (const take of (Object.keys(foeTown.cards) as CardId[]).filter(minor)) for (const give of mine) {
          if (take === give) continue
          const swap = (t: Town, out: CardId, into: CardId): Town => ({ ...t, cards: { ...t.cards, [out]: count(t, out) - 1, [into]: count(t, into) + 1 } })
          let v = income(swap(me, give, take), w).rate - base
          if (foeWorld) v -= (income(swap(foeTown, take, give), foeWorld).rate - foeBase) * 0.4
          if (v > score) { score = v; best = { type: 'trade', target, give, take } }
        }
      }
      return best
    }
    default: {
      const stock = Object.fromEntries(s.piles.map((p) => [p.card, p.left])) as Partial<Record<CardId, number>>
      const round = s.turns / s.towns.length
      if (!hard) return normalBuy(round, me, w, stock, s)
      // 能直接赢就赢
      const left = remaining(me, w)
      if (left.length === 1 && left[0]!.cost <= me.coins) return { type: 'build', mark: left[0]!.id }
      let best: Buy = { type: 'pass' }, score = Infinity
      for (const b of options(me, w, stock, s)) {
        const next = applyBuy(me, b, s)
        const v = project(next, w, round, b.type === 'buy' ? { ...stock, [b.card]: stock[b.card]! - 1 } : stock) + horizon(next, w) * 0.02
        if (v < score - 1e-9) { score = v; best = b }
      }
      return best
    }
  }
}

/** normal：买得起地标就建，否则挑「每块钱带来的收入」最高的建筑，不做长远规划 */
function normalBuy(round: number, me: Town, w: World, stock: Partial<Record<CardId, number>>, s?: MachiState): Buy {
  const affordable = remaining(me, w).filter((m) => m.cost <= me.coins).sort((a, b) => b.cost - a.cost)
  if (affordable.length) return { type: 'build', mark: affordable[0]!.id }
  const base = income(me, w).rate
  let best: Buy = { type: 'pass' }, score = 0
  // 后期收入够用时留钱冲地标
  const next = Math.min(...remaining(me, w).map((m) => m.cost))
  const saving = round > 12 && base * 3 + me.coins >= next
  for (const b of options(me, w, stock, s)) {
    if (b.type !== 'buy' || saving) continue
    const v = (income(withCard(me, b.card), w).rate - base) / Math.sqrt(Math.max(0.5, priceOf(s, b.card) - refundOf(s, b.card)))
    if (v > score + 1e-9) { score = v; best = b }
  }
  return best
}

function easyAction(s: MachiState, me: Town, rivals: Seat[], rng: () => number): MachiAction {
  switch (s.phase) {
    case 'roll': return { type: 'roll', dice: has(me, 'station') && rng() < 0.5 ? 2 : 1 }
    case 'rolled': return canReroll(s) && rng() < 0.3 ? { type: 'reroll' } : { type: 'keep', plus: canPlus(s) && rng() < 0.5 }
    case 'tv': return { type: 'tv', target: pick(rng, rivals) }
    case 'trade': {
      const targets = rivals.filter((i) => (Object.keys(s.towns[i]!.cards) as CardId[]).some(minor))
      if (rng() < 0.4 || !targets.length) return { type: 'notrade' }
      const target = pick(rng, targets)
      return { type: 'trade', target, give: pick(rng, (Object.keys(me.cards) as CardId[]).filter(minor)), take: pick(rng, (Object.keys(s.towns[target]!.cards) as CardId[]).filter(minor)) }
    }
    default: {
      const stock = Object.fromEntries(s.piles.map((p) => [p.card, p.left])) as Partial<Record<CardId, number>>
      const list = options(me, worldOf(s, s.turn), stock, s).filter((b) => b.type !== 'pass')
      return list.length && rng() < 0.8 ? pick(rng, list) : { type: 'pass' }
    }
  }
}
