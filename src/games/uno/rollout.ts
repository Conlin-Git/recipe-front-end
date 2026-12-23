/**
 * hard 难度的推演：把看不见的牌随机发给对手（尊重他们接不上的颜色），
 * 用简化规则快速打完很多局，统计每个候选动作的胜率。只使用公开信息与自己的手牌。
 */
import type { Seat } from '../core/types'
import { COLORS, DECK, type UnoAction, type UnoState } from './model'

/** 牌编码为整数：颜色 × 16 + 牌面；牌面 0–9、10 跳过、11 反转、12 +2、13 变色、14 变色 +4；变色牌颜色位为 4 */
const FACES = '0123456789SRDWF'
const SKIP = 10, REVERSE = 11, PLUS2 = 12, WILD = 13, PLUS4 = 14
const encode = (id: string) => ('rygbw'.indexOf(id[0]!) << 4) | FACES.indexOf(id[1]!)

interface Sim {
  hands: number[][]
  deck: number[]
  pile: number[]
  color: number
  face: number
  turn: number
  dir: number
  pending: number
  stack: boolean
  swap: boolean
  playDrawn: boolean
  drawUntil: boolean
}
const tally = [0, 0, 0, 0, 0]
function count(hand: number[]) {
  tally[0] = tally[1] = tally[2] = tally[3] = tally[4] = 0
  for (let i = 0; i < hand.length; i++) tally[hand[i]! >> 4]!++
}
function commonColor(hand: number[]) {
  count(hand)
  let best = 0
  for (let c = 1; c < 4; c++) if (tally[c]! > tally[best]!) best = c
  return best
}
function fits(s: Sim, card: number) {
  const face = card & 15
  if (s.pending) return s.stack && (face === PLUS4 || (face === PLUS2 && s.face === PLUS2))
  return card >= 64 || card >> 4 === s.color || (face === s.face && s.face < WILD)
}
const step = (s: Sim, k: number) => { const n = s.hands.length; s.turn = (((s.turn + s.dir * k) % n) + n) % n }
function draw(s: Sim, hand: number[], n: number, rng: () => number) {
  for (let i = 0; i < n; i++) {
    if (!s.deck.length) {
      if (!s.pile.length) return
      s.deck = s.pile
      s.pile = []
      mix(s.deck, rng)
    }
    hand.push(s.deck.pop()!)
  }
}
function mix(list: number[], rng: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)), t = list[i]!
    list[i] = list[j]!
    list[j] = t
  }
}
/** 打出 hand[at]；返回是否出完 */
function put(s: Sim, at: number, color: number, target: number, rng: () => number): boolean {
  const me = s.turn, hand = s.hands[me]!, card = hand[at]!, face = card & 15
  hand[at] = hand[hand.length - 1]!
  hand.pop()
  s.pile.push(card)
  s.face = face
  s.color = card >= 64 ? color : card >> 4
  if (!hand.length) return true
  if (s.swap && face === 7) {
    let to = target
    if (to < 0) for (let i = 0; i < s.hands.length; i++) if (i !== me && (to < 0 || s.hands[i]!.length < s.hands[to]!.length)) to = i
    s.hands[me] = s.hands[to]!
    s.hands[to] = hand
  } else if (s.swap && face === 0) {
    const n = s.hands.length
    s.hands = s.hands.map((_, i) => s.hands[(((i - s.dir) % n) + n) % n]!)
  }
  if (face === REVERSE) { s.dir = -s.dir; step(s, s.hands.length === 2 ? 2 : 1) } else if (face === SKIP) step(s, 2)
  else {
    step(s, 1)
    if (face === PLUS2 || face === PLUS4) {
      s.pending += face === PLUS2 ? 2 : 4
      if (!s.stack) { draw(s, s.hands[s.turn]!, s.pending, rng); s.pending = 0; step(s, 1) }
    }
  }
  return false
}
/** 贪心策略：先甩同色多、分值高的牌，变色牌最后用 */
function choose(s: Sim, hand: number[], rng: () => number): number {
  let best = -1, top = -1
  count(hand)
  const t0 = tally[0]!, t1 = tally[1]!, t2 = tally[2]!, t3 = tally[3]!
  for (let i = 0; i < hand.length; i++) {
    const card = hand[i]!
    if (!fits(s, card)) continue
    const c = card >> 4, face = card & 15
    const v = (c === 4 ? 0 : 4 + (c === 0 ? t0 : c === 1 ? t1 : c === 2 ? t2 : t3) + (face > 9 ? 5 : face * 0.3)) + rng() * 3
    if (v > top) { top = v; best = i }
  }
  return best
}
function turn(s: Sim, rng: () => number): boolean {
  const hand = s.hands[s.turn]!
  const at = choose(s, hand, rng)
  if (at >= 0) return put(s, at, commonColor(hand), -1, rng)
  if (s.pending) { draw(s, hand, s.pending, rng); s.pending = 0; step(s, 1); return false }
  const before = hand.length
  do draw(s, hand, 1, rng)
  while (s.drawUntil && s.deck.length && !fits(s, hand[hand.length - 1]!))
  if (hand.length > before && s.playDrawn && fits(s, hand[hand.length - 1]!)) return put(s, hand.length - 1, commonColor(hand), -1, rng)
  step(s, 1)
  return false
}

const MAX_STEPS = 260
/** 返回每个候选动作 rounds 局的收益总和（赢一局约为 1）。各候选用同一批发牌，减少运气差异 */
export function simulate(s: UnoState, seat: Seat, options: UnoAction[], rounds: number, rng: () => number): number[] {
  const seen = new Set([...s.hands[seat]!, ...s.pile])
  const hidden = DECK.filter((id) => !seen.has(id)).map(encode)
  const mine = s.hands[seat]!
  const lacks = s.lacks.map((c) => (c ? COLORS.indexOf(c) : -1))
  const total = options.map(() => 0)
  const pile = s.pile.slice(0, -1).map(encode)
  const top = encode(s.pile.at(-1)!)
  const base = { face: top & 15, color: s.color ? COLORS.indexOf(s.color) : 0, dir: s.dir, pending: s.pending, stack: s.options.stack, swap: s.options.swap, playDrawn: s.options.playDrawn, drawUntil: s.options.drawUntil }
  for (let r = 0; r < rounds; r++) {
    mix(hidden, rng)
    const pool = [...hidden]
    const dealt = s.counts.map((want, i) => {
      if (i === seat) return []
      const hand: number[] = []
      while (hand.length < want && pool.length) {
        let card = pool.pop()!
        // 最近接不上的颜色大概率仍然没有：换一张再发
        if (card >> 4 === lacks[i] && pool.length && rng() < 0.85) {
          const j = Math.floor(rng() * pool.length), other = pool[j]!
          pool[j] = card
          card = other
        }
        hand.push(card)
      }
      return hand
    })
    options.forEach((action, k) => {
      const sim: Sim = { ...base, turn: seat, deck: [...pool], pile: [...pile], hands: dealt.map((h, i) => (i === seat ? mine.map(encode) : [...h])) }
      let over = false
      if (action.type === 'play') over = put(sim, mine.indexOf(action.card), action.color ? COLORS.indexOf(action.color) : 0, action.target ?? -1, rng)
      else if (action.type === 'draw' && sim.pending) { draw(sim, sim.hands[seat]!, sim.pending, rng); sim.pending = 0; step(sim, 1) } else if (action.type === 'draw') { draw(sim, sim.hands[seat]!, 1, rng); step(sim, 1) } else step(sim, 1)
      if (over) { total[k]! += 1; return }
      for (let i = 0; i < MAX_STEPS; i++) {
        const who = sim.turn
        if (turn(sim, rng)) { total[k]! += who === seat ? 1 : -0.012 * Math.min(12, sim.hands[seat]!.length); break }
      }
    })
  }
  return total
}
