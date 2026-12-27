/**
 * 三档 AI，都只看自己座位的脱敏局面。
 * 估值：一手牌的价值 = 现在的牌面分 + 以后可能摸到的牌带来的边际分（按没露面的牌数折算）+ 打出对子的效果。
 * 轻松：只看眼前加不加分，到 7 分差不多就停。
 * 普通：按边际分拿牌，用对手得分的上下界决定停不停。
 * 大师：再算上丢出去的牌会便宜谁；估值接近的拿法、弃法，以及「立刻停 / 最后机会 / 再等等」，都补全看不到的牌各推演几十局，比较赢下整场的机会。
 */
import { randInt, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { CARDS, K, TOTAL } from './data'
import { canEarly, canTide, tidePile, type Bag, bagOf, bonusIn, canCall, cardsOf, openPiles, pairsIn, pairsOf, pointsIn, preyOf, pull, put, type SeaAction, type SeaState, step } from './rules'

type Rng = () => number
/** 推演的热路径：先取成本模块的常量 */
const KIND_AT = CARDS.map((x) => x.k), LAST_COMMON = K.octopus, MERMAID = K.mermaid
/** 多一张牌，牌面分立刻加多少 */
function delta(bag: Bag, id: number, base = pointsIn(bag)) { put(bag, id); const d = pointsIn(bag) - base; pull(bag, id); return d }

/** 估值差在这个范围里的走法才值得推演；推演局数；估值折进赢面的比重（只在推演分不出高下时起作用） */
const CLOSE = 3, TIMES = 60, BLEND = 0.01
/** 打出一对的效果大约值几分 */
const EFFECT = 1.15
/** 手里有几张美人鱼时，离直接获胜有多近 */
const CHASE = [0, 0.4, 1.6, 7, 100]
/** 还没露面的牌：不在我手里、桌面、弃牌堆，也不在我确知的别人手里 */
export function unseen(s: SeaState, seat: Seat): number[] {
  const gone = new Uint8Array(TOTAL)
  const mark = (list: readonly number[]) => { for (const id of list) gone[id] = 1 }
  s.hands.forEach(mark)
  s.piles.forEach(mark)
  s.table.forEach((pairs) => pairs.forEach(mark))
  s.known[seat]?.forEach(mark)
  mark(s.drawn)
  return Array.from({ length: TOTAL }, (_, i) => i).filter((id) => !gone[id])
}
/** 价值估计。horizon 是这一局里大约还能看到几张新牌；skip 是刚放进 bag 的那张，不能再摸到一次 */
function worth(bag: Bag, pool: readonly number[], horizon: number, skip = -1): number {
  const base = pointsIn(bag)
  let hope = 0
  for (const id of pool) if (id !== skip) hope += delta(bag, id, base)
  return base + (pool.length ? hope * Math.min(0.5, horizon / pool.length) : 0) + pairsIn(bag) * EFFECT + CHASE[bag.k[MERMAID]!]!
}
/** 多一张牌，长远看值多少 */
function appeal(bag: Bag, id: number, pool: readonly number[], horizon: number, base = worth(bag, pool, horizon)) { put(bag, id); const v = worth(bag, pool, horizon, id) - base; pull(bag, id); return v }

/** 对手手里看得到的部分：打出的对子、最后机会里亮出的手牌、我确知的牌 */
const visible = (s: SeaState, seat: Seat, foe: Seat) => (s.hands[foe]!.length ? cardsOf(s, foe) : [...s.table[foe]!.flat(), ...s.known[seat]![foe]!])
const hiddenIn = (s: SeaState, seat: Seat, foe: Seat) => (s.hands[foe]!.length ? 0 : Math.max(0, s.counts[foe]! - s.known[seat]![foe]!.length))
/**
 * 对手牌面分的估计。low：只算看得到的牌，一定不低于它；high：手里没露面的牌运气好时能到多少（九成情况不超过它）；mean：平均。
 * 每张暗牌按「两张里留更好的」来抽，因为对手多半也是这么挑的。
 */
export function bounds(s: SeaState, seat: Seat, foe: Seat, rng: Rng, times = 40): { low: number; mean: number; high: number } {
  const open = visible(s, seat, foe), hidden = hiddenIn(s, seat, foe), low = pointsIn(bagOf(open))
  if (!hidden) return { low, mean: low, high: low }
  const pool = unseen(s, seat), list: number[] = []
  for (let i = 0; i < times; i++) list.push(pointsIn(guess(open, hidden, shuffle(rng, pool)).bag))
  list.sort((a, b) => a - b)
  return { low, mean: list.reduce((a, b) => a + b, 0) / times, high: list[Math.floor(times * 0.9)]! }
}
/** 从洗好的牌里给一名对手抽暗牌，抽走的从 deck 末尾移除，没挑中的放回开头 */
function guess(open: readonly number[], hidden: number, deck: number[]) {
  const bag = bagOf(open), cards: number[] = []
  for (let i = 0; i < hidden && deck.length; i++) {
    let card = deck.pop()!
    const other = deck.length > 4 ? deck.pop()! : null
    if (other !== null) { const better = delta(bag, other) > delta(bag, card); deck.unshift(better ? card : other); if (better) card = other }
    put(bag, card)
    cards.push(card)
  }
  return { bag, cards }
}

// ---------------- 拿牌与弃牌 ----------------

/** 大约还能看到几张新牌：牌堆越少、分数越高的人越多，这一局剩的时间越短 */
const horizonOf = (s: SeaState) => (s.call ? 1 : Math.min(7, 2 + s.left / (s.totals.length * 3)))
/** 弃牌堆顶是这几张时，后面的人能占多大便宜；离我越近的下家越要紧 */
function exposure(s: SeaState, seat: Seat, tops: readonly number[], pool: readonly number[]): number {
  const n = s.totals.length
  let sum = 0
  for (let i = 1; i < n; i++) {
    const foe = (seat + i) % n
    if (s.call && !s.queue.includes(foe)) continue
    const bag = bagOf(visible(s, seat, foe))
    let best = 0
    for (const id of tops) best = Math.max(best, appeal(bag, id, pool, 3))
    sum += Math.max(0, best - 1) / i
  }
  return sum
}
const topsOf = (piles: readonly number[][]) => piles.flatMap((p) => (p.length ? [p.at(-1)!] : []))

function chooseSource(s: SeaState, seat: Seat, level: Difficulty, rng: Rng): SeaAction {
  const bag = bagOf(cardsOf(s, seat)), tops = s.piles.flatMap((p, pile) => (p.length ? [{ pile, card: p.at(-1)! }] : []))
  if (!s.deck.length && !s.left) return { type: 'take', pile: tops.sort((a, b) => delta(bag, b.card) - delta(bag, a.card))[0]!.pile }
  if (level === 'easy') {
    const good = tops.filter((t) => delta(bag, t.card) > 0)
    return good.length && rng() < 0.5 ? { type: 'take', pile: good[randInt(rng, good.length)]!.pile } : { type: 'draw' }
  }
  const pool = unseen(s, seat), horizon = horizonOf(s), base = worth(bag, pool, horizon), care = level === 'hard' ? 0.35 : 0
  // 摸 2 留 1：两张里更好那张的期望。排序后第 i 名是最好一张的机会随名次线性下降
  const gains = pool.map((id) => appeal(bag, id, pool, horizon, base)).sort((a, b) => b - a), m = gains.length
  let draw = m === 1 ? gains[0]! : 0
  if (m > 1) gains.forEach((g, i) => { draw += (g * 2 * (m - 1 - i)) / (m * (m - 1)) })
  draw -= care ? care * exposure(s, seat, topsOf(s.piles), pool) : 0
  let best: SeaAction = { type: 'draw' }, top = draw
  const options: Array<{ action: SeaAction; value: number }> = [{ action: best, value: draw }]
  for (const { pile, card } of tops) {
    const rest = s.piles.map((p, i) => (i === pile ? p.slice(0, -1) : p))
    const value = appeal(bag, card, pool, horizon, base) - (care ? care * exposure(s, seat, topsOf(rest), pool) : 0)
    options.push({ action: { type: 'take', pile }, value })
    if (value > top) { top = value; best = { type: 'take', pile } }
  }
  if (level === 'hard') return settleBy(s, seat, options, rng, TIMES)
  return best
}
function chooseKeep(s: SeaState, seat: Seat, level: Difficulty, rng: Rng): SeaAction {
  const bag = bagOf(cardsOf(s, seat)), piles = openPiles(s), [a, b] = s.drawn as [number, number]
  if (level === 'easy') {
    const x = delta(bag, a), y = delta(bag, b), card = x === y || rng() < 0.4 ? s.drawn[randInt(rng, 2)]! : x > y ? a : b
    return { type: 'keep', card, pile: piles[randInt(rng, piles.length)]! }
  }
  const pool = unseen(s, seat), horizon = horizonOf(s), base = worth(bag, pool, horizon), care = level === 'hard' ? 0.35 : 0
  let best: SeaAction = { type: 'keep', card: a, pile: piles[0]! }, top = -Infinity
  const options: Array<{ action: SeaAction; value: number }> = []
  for (const [card, drop] of [[a, b], [b, a]] as const) {
    const own = appeal(bag, card, pool, horizon, base)
    for (const pile of piles) {
      const tops = topsOf(s.piles.map((p, i) => (i === pile ? [...p, drop] : p)))
      const value = own - (care ? care * exposure(s, seat, tops, pool) : rng() * 0.01)
      options.push({ action: { type: 'keep', card, pile }, value })
      if (value > top) { top = value; best = { type: 'keep', card, pile } }
    }
  }
  if (level === 'hard') return settleBy(s, seat, options, rng, TIMES)
  return best
}
function chooseDig(s: SeaState, seat: Seat, level: Difficulty, rng: Rng): SeaAction {
  const bag = bagOf(cardsOf(s, seat)), all = s.piles.flat()
  if (level === 'easy') { const good = all.filter((id) => delta(bag, id) > 0); return { type: 'dig', card: (good.length ? good : all)[randInt(rng, (good.length ? good : all).length)]! } }
  const pool = unseen(s, seat), horizon = horizonOf(s), base = worth(bag, pool, horizon)
  let best = all[0]!, top = -Infinity
  for (const id of all) { const v = appeal(bag, id, pool, horizon, base); if (v > top) { top = v; best = id } }
  return { type: 'dig', card: best }
}
/** 该打出哪一对：没有效果的先留着，手里的对子照样计分。鱼和偷牌先来，船放最后，免得少一个回合的信息 */
function choosePair(s: SeaState, seat: Seat, rng: Rng, smart: boolean): SeaAction | null {
  const prey = preyOf(s, seat)
  const list = pairsOf(s.hands[seat]!).filter(({ kind }) => (kind === 'crab' ? s.piles.some((p) => p.length) : kind === 'fish' ? s.left > 0 : kind === 'hunt' ? prey.length > 0 : s.left > 0 || s.piles.some((p) => p.length)))
  if (!list.length) return null
  const order = ['hunt', 'fish', 'crab', 'boat'], pick = smart ? list.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0]! : list[randInt(rng, list.length)]!
  if (pick.kind !== 'hunt') return { type: 'pair', cards: pick.cards }
  // 偷领先的人；分数接近时偷手牌多的；完全一样时随机，不总落到座位号最小的人
  const target = smart ? shuffle(rng, prey).sort((a, b) => s.totals[b]! + s.counts[b]! * 1.2 - s.totals[a]! - s.counts[a]! * 1.2)[0]! : prey[randInt(rng, prey.length)]!
  return { type: 'pair', cards: pick.cards, target }
}

// ---------------- 推演 ----------------

/** 推演专用的复制：只拷会被改动的部分，比 JSON 往返快得多。推演不看 known，直接清空 */
function fork(s: SeaState): SeaState {
  return {
    ...s, deck: [...s.deck], piles: s.piles.map((p) => [...p]), drawn: [...s.drawn], hands: s.hands.map((h) => [...h]), counts: [...s.counts], table: s.table.map((t) => [...t]),
    known: s.known.map((row) => row.map(() => [])), queue: [...s.queue], totals: [...s.totals], tally: s.tally.map((t) => ({ ...t })), ready: [...s.ready],
  }
}
/** 把看不到的牌随机补全，得到一个能一路推演下去的完整局面 */
function imagine(s: SeaState, seat: Seat, pool: readonly number[], rng: Rng): SeaState {
  const copy = fork(s), deck = shuffle(rng, pool)
  for (let foe = 0; foe < s.totals.length; foe++) {
    if (foe === seat || s.hands[foe]!.length) continue
    const sure = s.known[seat]![foe]!
    copy.hands[foe] = [...sure, ...guess([...s.table[foe]!.flat(), ...sure], hiddenIn(s, seat, foe), deck).cards]
  }
  copy.deck = deck
  copy.left = deck.length
  return copy
}
/** 推演时用的快速打法：只看立刻加几分，几乎不花时间 */
function quickMove(s: SeaState, rng: Rng): SeaAction {
  const seat = s.turn
  if (s.phase === 'act') {
    const pair = choosePair(s, seat, rng, true)
    if (pair) return pair
    if (!s.call) {
      const bag = bagOf(cardsOf(s, seat)), points = pointsIn(bag)
      if (points >= 7) {
        const nerve = rng()
        if (points >= 11 + nerve * 6 && s.left > 6) return { type: 'last' }
        if (nerve < 0.3 + (points - 7) * 0.12) return { type: 'stop' }
      }
    }
    return { type: 'end' }
  }
  const bag = bagOf(cardsOf(s, seat)), base = pointsIn(bag)
  const like = (id: number) => delta(bag, id, base) + (bag.k[KIND_AT[id]!]! || KIND_AT[id]! > LAST_COMMON ? 0.3 : 0) + rng() * 0.2
  const best = (list: readonly number[]) => { let top = list[0]!, value = -Infinity; for (const id of list) { const v = like(id); if (v > value) { value = v; top = id } } return top }
  if (s.phase === 'dig') return { type: 'dig', card: best(s.piles.flat()) }
  if (s.phase === 'choose') { const piles = openPiles(s); return { type: 'keep', card: best(s.drawn), pile: piles[randInt(rng, piles.length)]! } }
  const tops = topsOf(s.piles), card = tops.length ? best(tops) : -1
  if (!s.deck.length || (card >= 0 && delta(bag, card, base) >= 2)) return { type: 'take', pile: s.piles[0]!.at(-1) === card ? 0 : 1 }
  return { type: 'draw' }
}
/** 这一局结束后，我赢下整场的机会：过线直接看输赢，没过线按累计分差折算 */
function outlook(s: SeaState, seat: Seat): number {
  if (s.phase === 'over') return s.winners.includes(seat) ? 1 / s.winners.length : 0
  let all = 0
  for (const t of s.totals) all += Math.exp(t / 7)
  return Math.exp(s.totals[seat]! / 7) / all
}
/** 把几种选择放进同一批想象出来的局面里各推演一遍，返回各自平均的赢面 */
function rehearse(s: SeaState, seat: Seat, options: readonly SeaAction[], rng: Rng, times: number): number[] {
  const pool = unseen(s, seat), total = options.map(() => 0)
  for (let i = 0; i < times; i++) {
    const world = imagine(s, seat, pool, rng)
    options.forEach((option, k) => {
      const run = fork(world)
      step(run, seat, option, Math.floor(rng() * 2 ** 32), 0, null)
      for (let guard = 0; guard < 240 && run.phase !== 'rest' && run.phase !== 'over'; guard++) step(run, run.turn, quickMove(run, rng), Math.floor(rng() * 2 ** 32), 0, null)
      total[k]! += outlook(run, seat) / times
    })
  }
  return total
}
/** 估值接近的几种走法，用推演分高下 */
function settleBy(s: SeaState, seat: Seat, options: Array<{ action: SeaAction; value: number }>, rng: Rng, times: number): SeaAction {
  const top = Math.max(...options.map((o) => o.value)), close = options.filter((o) => o.value > top - CLOSE)
  if (close.length === 1) return close[0]!.action
  const odds = rehearse(s, seat, close.map((o) => o.action), rng, times)
  let best = 0, score = -Infinity
  close.forEach((o, i) => { const v = odds[i]! + o.value * BLEND; if (v > score) { score = v; best = i } })
  return close[best]!.action
}
function chooseCall(s: SeaState, seat: Seat, rng: Rng, times: number): SeaAction {
  const odds = rehearse(s, seat, [{ type: 'stop' }, { type: 'last' }, { type: 'end' }], rng, times), top = Math.max(...odds)
  return { type: (['stop', 'last', 'end'] as const)[odds.indexOf(top)]! }
}
/** 普通档：和对手的上下界比 */
function weighCall(s: SeaState, seat: Seat, rng: Rng): SeaAction {
  const bag = bagOf(cardsOf(s, seat)), points = pointsIn(bag), foes = s.totals.flatMap((_, i) => (i === seat ? [] : [bounds(s, seat, i, rng)]))
  const high = Math.max(...foes.map((f) => f.high)), mean = Math.max(...foes.map((f) => f.mean))
  // 对手运气好也追不上，就赌最后机会多拿花色奖励
  if (points >= high && bonusIn(bag) >= 3) return { type: 'last' }
  if (points >= mean - 2 || s.totals[seat]! + points >= s.goal || s.left < s.totals.length * 3) return { type: 'stop' }
  return { type: 'end' }
}

export function decide(s: SeaState, seat: Seat, level: Difficulty, rng: Rng): SeaAction {
  if (s.phase === 'rest') return { type: 'ready' }
  if (canTide(s)) {
    const mine = cardsOf(s, seat)
    if (pointsIn(bagOf([...mine, ...s.piles.map(p => p.at(-1)!)])) > pointsIn(bagOf(mine))) return { type: 'take', pile: tidePile(s), tide: true }
  }
  if (s.phase === 'draw') return chooseSource(s, seat, level, rng)
  if (s.phase === 'choose') return chooseKeep(s, seat, level, rng)
  if (s.phase === 'dig') return chooseDig(s, seat, level, rng)
  const pair = level === 'easy' && rng() < 0.45 ? null : choosePair(s, seat, rng, level !== 'easy')
  if (pair) return pair
  if (canEarly(s, seat) && (s.left < 4 || s.counts.every((n, i) => i === seat || n + 1 < s.counts[seat]!))) return { type: 'last' }
  if (!canCall(s, seat)) return { type: 'end' }
  if (level === 'easy') return rng() < 0.3 ? { type: 'stop' } : rng() < 0.15 ? { type: 'last' } : { type: 'end' }
  return level === 'hard' ? chooseCall(s, seat, rng, TIMES) : weighCall(s, seat, rng)
}
