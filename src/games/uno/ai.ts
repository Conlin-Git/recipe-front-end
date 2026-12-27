/**
 * UNO AI。只看自己座位的视图。
 * easy：随机出一张能出的，经常忘喊 UNO；normal：优先甩高分牌、变成手里最多的颜色；
 * hard：按颜色衔接、留变色牌、压制剩牌少的对手逐项打分，并参考别人接不上的颜色。
 */
import { pick, randInt, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { simulate } from './rollout'
import { canChoose, canRecolor, type Color, COLORS, colorOf, faceOf, isWild, nextSeat, playable, pointsOf, type UnoAction, type UnoState } from './model'

const SKILL: Record<Difficulty, { uno: number; catch: number }> = {
  easy: { uno: 0.5, catch: 0.2 }, normal: { uno: 0.85, catch: 0.6 }, hard: { uno: 0.99, catch: 0.97 },
}
/** 逐轮淘汰：每轮推演局数递增，只留下胜率靠前的一半；PRIOR 是经验分折算成胜率的权重 */
const STAGES = [90, 180, 360]
const PRIOR = 0.004
const count = (hand: string[], color: Color | null) => hand.reduce((n, c) => n + Number(colorOf(c) === color), 0)
const bestColor = (hand: string[]) => [...COLORS].sort((a, b) => count(hand, b) - count(hand, a))[0]!
type Play = Extract<UnoAction, { type: 'play' }>

/** 出掉 card 并把颜色定为 color 后，剩余手牌的衔接程度 */
function flow(rest: string[], color: Color, face: string, wild: boolean): number {
  let v = 0
  for (const c of rest) {
    if (isWild(c)) v += 1.6
    else if (colorOf(c) === color) v += 1
    else if (!wild && faceOf(c) === face) v += 0.45
  }
  return v / Math.max(1, rest.length)
}

function score(s: UnoState, seat: Seat, play: Play, danger: number): number {
  const { card } = play
  const face = faceOf(card), wild = isWild(card)
  const color = play.color ?? (colorOf(card) as Color)
  const rest = s.hands[seat]!.filter((c) => c !== card)
  if (!rest.length) return 1000
  const next = nextSeat(s, seat), after = nextSeat(s, seat, 2), previous = nextSeat(s, seat, -1)
  const n = s.counts.length
  const left = s.counts[next]!
  // 下家越接近出完，拦截价值越高
  const heat = left <= 1 ? 9 : left === 2 ? 4.5 : left === 3 ? 2 : 0.8
  let v = flow(rest, color, face, wild) * 7 + pointsOf(card) * (danger <= 2 ? 0.09 : 0.03)
  if (face === 'S') v += heat * 0.9 + (n === 2 ? 3 : 0)
  if (face === 'R') v += n === 2 ? heat * 0.9 + 3 : (Math.min(4, s.counts[previous]!) - Math.min(4, left)) * 1.4
  if (face === 'D') v += heat + 1 + s.pending * 0.3
  if (face === 'F') v += heat * 1.3 + 1.5 + s.pending * 0.3
  // 变色牌留到最后保底；手里还有别的牌时用掉它有代价
  if (wild) v -= rest.length <= 1 ? 5 : danger <= 2 ? 2.5 : face === 'F' ? 7 : 6
  // 下家接不上的颜色优先，跳过类要看再下一位
  const receiver = face === 'S' || (face === 'D' && !s.options.stack) || face === 'F' ? after : next
  if (receiver !== seat && s.lacks[receiver] === color) v += s.counts[receiver]! <= 3 ? 3 : 1.4
  if (s.options.swap && face === '7') v += (rest.length - s.counts[play.target!]!) * 3 - 1
  if (s.options.swap && face === '0') v += (rest.length - s.counts[previous]!) * 3
  return v
}

/** +4 是违规打出的概率：对手手牌越多，越可能藏着同色牌 */
function bluffChance(s: UnoState): number {
  const held = s.counts[s.four!.by]!
  return 1 - 0.76 ** held
}

export function decide(s: UnoState, seat: Seat, difficulty: Difficulty, rng: () => number): UnoAction {
  const skill = SKILL[difficulty]
  const hand = s.hands[seat]!
  if (s.open !== null && s.open !== seat) {
    // 先停顿两拍，给真人留出补喊或抢抓的时间，再决定自己抓不抓
    if (s.waits < 2) return { type: 'wait' }
    if (rng() < skill.catch) return { type: 'catch' }
  }
  if (s.phase === 'choice') {
    const value = (c: string) => (playable(s,c) ? 80 : 0) + (isWild(c) ? 60 : pointsOf(c))
    return { type:'keep', index:value(s.preview![0]!) >= value(s.preview![1]!) ? 0 : 1 }
  }
  if (s.phase === 'color') return { type: 'color', color: difficulty === 'easy' ? pick(rng, COLORS) : bestColor(hand) }

  const cards = (s.phase === 'drawn' ? [s.drawn!] : hand).filter((c) => playable(s, c))
  const giveUp: UnoAction = s.phase === 'drawn' ? { type: 'pass' } : { type: 'draw' }
  if (s.four && s.pending) {
    const p = bluffChance(s)
    const doubt = difficulty === 'hard' ? p > 0.7 && !cards.length && rng() < 0.6 : difficulty === 'normal' ? !cards.length && rng() < p * 0.5 : rng() < 0.2
    if (doubt) return { type: 'challenge' }
  }
  if (!cards.length) return canChoose(s, seat) ? {type:'chooseDraw'} : giveUp

  const others = s.counts.map((_, i) => i).filter((i) => i !== seat)
  const uno = hand.length === 2 && rng() < skill.uno
  const build = (card: string, color: Color, target: Seat): Play => {
    const play: Play = { type: 'play', card }
    if (isWild(card) || canRecolor(s, card)) play.color = color
    if (s.options.swap && faceOf(card) === '7' && hand.length > 1) play.target = target
    if (uno) play.uno = true
    return play
  }
  if (difficulty === 'easy') {
    if (s.phase === 'drawn' && rng() < 0.25) return giveUp
    return build(pick(rng, cards), pick(rng, COLORS), pick(rng, others))
  }
  // 先打乱：剩牌一样多时随机挑，不总落到座位号最小的人
  const fewest = shuffle(rng, others).sort((a, b) => s.counts[a]! - s.counts[b]!)[0]!
  if (difficulty === 'normal') {
    // 7-0 房规：换完手牌会变多的 7、0 排到最后，别把快出完的牌送人
    const gain: Partial<Record<string, Seat>> = s.options.swap && hand.length > 1 ? { 7: fewest, 0: nextSeat(s, seat, -1) } : {}
    const gift = (c: string) => { const from = gain[faceOf(c)]; return from !== undefined && s.counts[from]! >= hand.length }
    const rank = (c: string) => (gift(c) ? -1000 : 0) + (isWild(c) ? (hand.length === 1 ? 99 : -1) : pointsOf(c) + count(hand, colorOf(c) as Color)) + randInt(rng, 2)
    const card = cards.map((c) => ({ c, v: rank(c) })).sort((a, b) => b.v - a.v)[0]!.c
    return build(card, bestColor(hand.filter((c) => c !== card)), fewest)
  }
  const danger = Math.min(...others.map((i) => s.counts[i]!))
  // 开启质疑时，手里有同色可出就不冒险打 +4
  const honest = s.options.challenge && !s.pending ? cards.filter((c) => faceOf(c) !== 'F' || count(hand, s.color) === 0) : cards
  const plays = (honest.length ? honest : cards).flatMap((c) => (isWild(c) || canRecolor(s, c) ? COLORS.map((color) => build(c, color, fewest)) : [build(c, 'r', fewest)]))
  if (hand.length === 1) return plays[0]!
  // 先按经验筛出几个候选，再逐个推演胜率
  const ranked = plays.map((play) => ({ play, v: score(s, seat, play, danger) })).sort((a, b) => b.v - a.v).slice(0, 7)
  let rivals: Array<{ action: UnoAction; prior: number; sum: number; rounds: number }> = ranked.map((r) => ({ action: r.play, prior: r.v * PRIOR, sum: 0, rounds: 0 }))
  if (s.phase === 'drawn' || s.pending) rivals.push({ action: giveUp, prior: 0, sum: 0, rounds: 0 })
  for (const rounds of STAGES) {
    if (rivals.length === 1) break
    simulate(s, seat, rivals.map((r) => r.action), rounds, rng).forEach((v, i) => { rivals[i]!.sum += v; rivals[i]!.rounds += rounds })
    const rate = (r: (typeof rivals)[number]) => r.sum / r.rounds + r.prior
    rivals = rivals.sort((a, b) => rate(b) - rate(a)).slice(0, Math.ceil(rivals.length / 2))
  }
  return rivals[0]!.action
}
