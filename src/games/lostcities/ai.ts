/**
 * 失落的城市 AI。只看自己座位的视图。
 * easy：打分带很大的随机，线开得随便，也不管弃的牌对手用不用得上；
 * normal：按经验打分，估算每条线的净赚，少量随机；
 * hard：按经验挑出几个候选，再猜几百种对手手牌和牌堆顺序，双方按经验打完，取平均结果最好的。
 */
import { pick, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { COLORS, colorOf, DECK_SIZE, routeBlock, routeScore, valueOf, type LostAction, type LostState } from './rules'
import { FROM_DECK, Table, TOSS, TUNED, type Weights } from './sim'

/** 轻松档：爱开线、不看对手 */
const CASUAL: Weights = { ...TUNED, open: -14, feed: 0, gift: 0, keep: 0.4, hope: 0.3, skip: 0.15, wager: 0.6, deny: 0, slow: 0 }
/** 普通档：算得准一条线值不值，但不太防对手，偶尔看走眼 */
const STEADY: Weights = { ...TUNED, open: 5, feed: 0.35, gift: 0.1, deny: 0, skip: 0.7 }
/** 逐轮淘汰：每轮推演的局数，只留下成绩靠前的一半；PRIOR 把经验分折算成满意度，候选难分高下时听经验的 */
const STAGES = [240, 480, 900]
const MAX_RIVALS = 7
const PRIOR = 0.05

/** 把视图换成推演用的牌局；对手手牌只放看见过的，其余等抽样 */
export function tableFrom(s: LostState, seat: Seat): Table {
  const t = new Table()
  for (const card of s.hands[seat]!) t.hand[seat * 5 + Math.floor(card / 12)]! |= 1 << card % 12
  for (const card of s.known[1 - seat]!) t.hand[(1 - seat) * 5 + Math.floor(card / 12)]! |= 1 << card % 12
  s.lines.forEach((own, who) => own.forEach((line) => line.forEach((card) => {
    t.lay(who, card)
    const survey = s.surveys?.[who]
    if (survey?.card === card) {
      const i = who * 5 + colorOf(card)
      t.top[i]! += survey.shift
      t.sum[i]! += survey.shift
    }
  })))
  s.piles.forEach((pile, color) => pile.forEach((card) => t.put(color, card)))
  t.left = s.left
  t.turn = seat
  t.tossed = s.tossed ?? -1
  t.stall = s.stall
  return t
}
/** 自己没见过的牌：不在自己手里、桌上、弃牌堆，也不是看着对手拿走的 */
export function unseen(s: LostState, seat: Seat): number[] {
  const seen = new Set([...s.hands[seat]!, ...s.known[1 - seat]!, ...s.lines.flat(2), ...s.piles.flat()])
  return Array.from({ length: DECK_SIZE }, (_, card) => card).filter((card) => !seen.has(card))
}

/** 分差换成满意度：分数要紧，但先保证赢 */
const worth = (gap: number) => Math.tanh(gap / 28) + gap / 160

interface Option { move: number; prior: number }
/** 眼下的全部走法和经验分。noise 让低难度看走眼；careful 时亏本的线和押注不会因为看走眼就放上去 */
function options(t: Table, drawing: boolean, w: Weights, noise = 0, rng: (() => number) | null = null, careful = false): Option[] {
  const n = drawing ? t.rateDraws(w) : t.ratePlays(w)
  return Array.from({ length: n }, (_, i) => {
    const move = t.options[i]!, raw = t.scores[i]!, slip = rng ? (rng() - 0.5) * noise : 0
    return { move, prior: raw + (careful && !drawing && move < TOSS && raw < 0 ? Math.min(0, slip) : slip) }
  }).sort((a, b) => b.prior - a.prior)
}

function search(s: LostState, seat: Seat, rng: () => number): number {
  const base = tableFrom(s, seat), trial = new Table(), drawing = s.step === 'draw'
  let rivals = options(base, drawing, TUNED).slice(0, MAX_RIVALS).map((o) => ({ ...o, sum: 0 }))
  const lead = s.history.reduce((n, r) => n + r.scores[seat]! - r.scores[1 - seat]!, 0), last = s.history.length + 1 >= s.options.rounds
  // 还有后面的局时，眼前的领先没那么要紧
  const carry = last ? lead : lead * 0.3
  const pool = unseen(s, seat), missing = s.counts[1 - seat]! - s.known[1 - seat]!.length
  let rounds = 0
  for (const deals of STAGES) {
    if (rivals.length < 2) break
    for (let i = 0; i < deals; i++) {
      // 每个候选面对同样的牌局，比较才公平
      const deck = shuffle(rng, pool), hidden = deck.splice(0, missing)
      for (const r of rivals) {
        trial.copy(base)
        for (const card of hidden) trial.hand[(1 - seat) * 5 + Math.floor(card / 12)]! |= 1 << card % 12
        trial.deck.set(deck)
        if (drawing) trial.draw(r.move)
        else trial.play(r.move)
        r.sum += worth(trial.finish(seat, TUNED, !drawing) + carry)
      }
    }
    rounds += deals
    const rate = (r: (typeof rivals)[number]) => r.sum / rounds + r.prior * PRIOR
    rivals.sort((a, b) => rate(b) - rate(a))
    // 已经明显落后的不用再比
    const bar = rate(rivals[0]!) - 2.5 / Math.sqrt(rounds)
    rivals = rivals.slice(0, Math.max(2, Math.ceil(rivals.length / 2))).filter((r) => rate(r) >= bar)
  }
  return rivals[0]!.move
}

export function decide(s: LostState, seat: Seat, difficulty: Difficulty, rng: () => number): LostAction {
  if (s.phase !== 'play') return { type: 'ready' }
  const drawing = s.step === 'draw', easy = difficulty === 'easy'
  let move: number
  if (difficulty === 'hard') move = search(s, seat, rng)
  // 轻松档多半想都不想就摸牌堆，偶尔也随手一放
  else if (easy && drawing && rng() < 0.6) move = FROM_DECK
  else {
    const list = options(tableFrom(s, seat), drawing, easy ? CASUAL : STEADY, easy ? (drawing ? 8 : 12) : drawing ? 4 : 11, rng, !easy)
    move = (easy && !drawing && rng() < 0.12 ? pick(rng, list) : list[0]!).move
  }
  if (drawing) return { type: 'draw', from: move === FROM_DECK ? 'deck' : COLORS[move]! }
  if (s.camp || s.surveys) {
    let best = 0, action: LostAction | undefined
    for (const card of s.hands[seat]!) {
      const line = s.lines[seat]![colorOf(card)]!, before = routeScore(s, seat, line)
      if (!before.count) continue
      for (const shift of [undefined, -1, 1]) {
        if (routeBlock(s, seat, card, shift)) continue
        const after = routeScore(s, seat, [...line, card], shift)
        const bonus = after.camp - before.camp
        const safeRaise = card === move && shift === 1 && !s.hands[seat]!.includes(card+1) && (before.times > 1 || s.left <= 8 || valueOf(card) === 9)
        const value = bonus + (safeRaise ? 1 : 0) - (shift ? 0.25 : 0)
        if (value > best) { best = value; action = { type:'play', card, to:'line', ...(shift ? { shift } : {}) } }
      }
    }
    if (action) return action
  }
  return { type: 'play', card: move % TOSS, to: move < TOSS ? 'line' : 'pile' }
}
