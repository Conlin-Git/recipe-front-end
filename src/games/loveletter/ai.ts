/**
 * 情书 AI，只看自己座位的视图。
 * easy：随手打一张、随便猜；normal：打小留大，按没露面的张数猜，记得住看过的牌；
 * hard：先按每个人的行为推断手牌，再把没露面的牌随机发很多遍、每种打法都推演到局末，选胜率最高的，
 *       什么时候该躲（侍女）、该拼（男爵）、该逼人弃牌（王子）都由推演得出。
 */
import { pick, randInt, shuffle } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { infer, unseen } from './belief'
import { BARON, COUNTESS, GUARD, GUESSES, KING, MAID, PRINCE, PRINCESS } from './data'
import { type LoveAction, type LoveState, mustCountess, play, type Play, type Player, targetsOf } from './rules'

type Rng = () => number

export function decide(s: LoveState, seat: Seat, difficulty: Difficulty, rng: Rng): LoveAction {
  if (s.phase !== 'play') return { type: 'ready' }
  const action = difficulty === 'easy' ? careless(s, seat, rng) : difficulty === 'normal' ? habit(s, seat, rng) : master(s, seat, rng)
  if (action.card === GUARD && action.target != null && s.search?.[seat] && s.known[seat]![action.target] === null) {
    const odds = infer(s, seat).odds[action.target]!
    const second = GUESSES.filter(c => c !== action.guess).sort((a,b) => odds[b]! - odds[a]!)[0]!
    if (odds[second]! > 0) return { ...action, second }
  }
  if (s.scout && action.card === MAID && s.left > 1 && s.players[seat]!.hand.includes(GUARD)) return { ...action, scout:true }
  return action
}

const make = (card: number, target: Seat | null = null, guess: number | null = null): Play => (target === null ? { type: 'play', card } : guess === null ? { type: 'play', card, target } : { type: 'play', card, target, guess })

/** 随手打：只避开打出公主 */
function careless(s: LoveState, seat: Seat, rng: Rng): Play {
  const { hand } = s.players[seat]!
  const card = mustCountess(hand) ? COUNTESS : pick(rng, hand.filter((c) => c !== PRINCESS))
  const all = targetsOf(s, seat, card), foes = all.filter((t) => t !== seat)
  if (!all.length) return make(card)
  return make(card, pick(rng, foes.length ? foes : all), card === GUARD ? pick(rng, GUESSES) : null)
}

/** 常规打法，也是推演时每个人的打法：能稳赢就稳赢，否则打小留大 */
function habit(s: LoveState, seat: Seat, rng: Rng): Play {
  const { hand } = s.players[seat]!
  if (mustCountess(hand)) return make(COUNTESS)
  const know = s.known[seat]!, a = hand[0]!, b = hand[1]!
  const open: Seat[] = []
  for (let i = 0; i < s.players.length; i++) { const p = s.players[i]!; if (i !== seat && !p.out && !p.safe) open.push(i) }
  // 先打乱：几个人条件一样时随机挑，不总落到座位号最小的人
  const foes = shuffle(rng, open)
  // 知道对方是什么：能直接淘汰就动手
  for (const t of foes) {
    const c = know[t]
    if (c === null || c === undefined) continue
    if (c !== GUARD && (a === GUARD || b === GUARD)) return make(GUARD, t, c)
    if (c === PRINCESS && (a === PRINCE || b === PRINCE)) return make(PRINCE, t)
    if ((a === BARON && b > c) || (b === BARON && a > c)) return make(BARON, t)
  }
  let card = Math.min(a, b)
  const kept = Math.max(a, b)
  // 男爵配侍女：先躲一轮，别拿小牌去拼
  if (card === BARON && kept === MAID) card = MAID
  if (card === PRINCE && !foes.length && kept === KING) card = KING
  if (card === GUARD || card === BARON || card === PRINCE || card === KING || card === 2) {
    if (!foes.length) return card === PRINCE ? make(PRINCE, seat) : make(card)
    // 男爵不找已知比自己大的，王子不帮已知牌小的人换牌
    let pool = foes
    if (card === BARON) { const safe = foes.filter((t) => !(know[t]! >= kept)); if (safe.length) pool = safe }
    if (card === PRINCE || card === 2) { const fresh = foes.filter((t) => know[t] === null); if (fresh.length) pool = fresh }
    // 徽章最多的人优先
    let target = pool[randInt(rng, pool.length)]!
    for (const t of pool) if (s.badges[t]! > s.badges[target]!) target = t
    return make(card, target, card === GUARD ? guessAt(s, seat, rng) : null)
  }
  return make(card)
}
/** 按没露面的张数猜，张数多的更可能；同样多时随机 */
function guessAt(s: LoveState, seat: Seat, rng: Rng): number {
  const left = unseen(s, seat)
  let best = 2, top = -1
  for (const c of GUESSES) { const v = left[c]! + rng() * 0.9; if (v > top) { top = v; best = c } }
  return best
}

// ---------------- 大师：推演 ----------------

/** 逐轮淘汰：每轮再推演这么多局，只留下胜率靠前的一部分 */
const STAGES = [70, 130, 240]

function options(s: LoveState, seat: Seat, odds: number[][], rng: Rng): Play[] {
  const { hand } = s.players[seat]!, out: Play[] = []
  for (const card of new Set(hand)) {
    if (card !== COUNTESS && mustCountess(hand)) continue
    // 打出公主就是认输，手里总有另一张可打
    if (card === PRINCESS) continue
    // 推演打平时取排在前面的，所以对手的先后也要随机
    const targets = shuffle(rng, targetsOf(s, seat, card))
    if (!targets.length) { out.push(make(card)); continue }
    for (const t of targets) {
      if (card !== GUARD) { out.push(make(card, t)); continue }
      const likely = GUESSES.filter((c) => odds[t]![c]! > 0).sort((x, y) => odds[t]![y]! - odds[t]![x]!).slice(0, 4)
      for (const c of likely.length ? likely : [PRINCESS]) out.push(make(card, t, c))
    }
  }
  return out
}

function master(s: LoveState, seat: Seat, rng: Rng): Play {
  const { odds, sees } = infer(s, seat)
  let field = options(s, seat, odds, rng).map((action) => ({ action, value: 0 }))
  if (field.length === 1) return field[0]!.action
  const like = odds.map((row) => row.slice()), pool = unseen(s, seat)
  let runs = 0
  for (const [stage, more] of STAGES.entries()) {
    for (let i = 0; i < more; i++) {
      const world = imagine(s, seat, like, sees, pool, rng)
      for (const f of field) f.value += playout(world, seat, f.action, rng)
    }
    runs += more
    field.sort((x, y) => y.value - x.value)
    // 明显落后的提前出局，把推演留给难分高下的几种打法
    const bar = field[0]!.value - Math.sqrt(runs) * 1.1
    field = field.filter((f, i) => i < (stage ? 3 : 8) && f.value >= bar)
    if (field.length === 1) break
  }
  return field[0]!.action
}

/** 按推断把没露面的牌发一遍，得到一个完整的可能局面 */
function imagine(s: LoveState, me: Seat, odds: number[][], sees: boolean[][], pool: number[], rng: Rng): LoveState {
  const rest = pool.slice(), hands = s.players.map((p, i) => (i === me ? p.hand.slice() : []))
  const order = shuffle(rng, s.players.flatMap((p, i) => (p.out || i === me ? [] : [i])))
  // 确切知道的先发
  order.sort((a, b) => Number(s.known[me]![b] !== null) - Number(s.known[me]![a] !== null))
  for (const i of order) {
    let sum = 0
    const weight = Array<number>(9).fill(0)
    for (let c = 1; c < 9; c++) { weight[c] = rest[c]! > 0 ? (odds[i]![c]! * rest[c]!) / Math.max(1, pool[c]!) : 0; sum += weight[c]! }
    // 前面的人把他可能的牌都拿走了：退回按张数发
    if (sum <= 0) for (let c = 1; c < 9; c++) { weight[c] = Math.max(0, rest[c]!); sum += weight[c]! }
    let r = rng() * sum, card = 1
    for (let c = 1; c < 9; c++) { if (weight[c]! <= 0) continue; card = c; r -= weight[c]!; if (r < 0) break }
    rest[card]!--
    hands[i] = [card]
  }
  const deck: number[] = []
  for (let c = 1; c < 9; c++) for (let k = 0; k < rest[c]!; k++) deck.push(c)
  for (let i = deck.length - 1; i > 0; i--) { const j = randInt(rng, i + 1), t = deck[i]!; deck[i] = deck[j]!; deck[j] = t }
  const aside = s.buried ? deck.pop() ?? null : null
  // 别人之间互相看过的牌，在这个局面里就是他们实际拿着的
  const known = s.known.map((row, a) => row.map((c, b) => (a === me || b === me ? c : sees[a]![b] && hands[b]!.length ? hands[b]![0]! : null)))
  return { ...s, deck, left: deck.length, aside, known, players: s.players.map((p, i) => ({ ...p, hand: hands[i]! })) }
}
const copyPlayer = (p: Player): Player => ({ hand: p.hand.slice(), count: p.count, out: p.out, safe: p.safe, pile: p.pile.slice() })

/** 先走 first，之后每个人都按常规打法走到局末，返回对 me 的价值 */
function playout(world: LoveState, me: Seat, first: Play, rng: Rng): number {
  const s: LoveState = {
    ...world, deck: world.deck.slice(), players: world.players.map(copyPlayer), badges: world.badges.slice(), kills: world.kills.slice(),
    gains: world.gains.map((g) => ({ ...g })), known: world.known.map((row) => row.slice()), shown: world.shown.map(() => []), log: [],
  }
  play(s, me, first, 0, null)
  while (s.phase === 'play') {
    // 自己出局后只剩谁赢的差别，仍走完：要拦住快赢下整场的人
    play(s, s.turn, habit(s, s.turn, rng), 0, null)
  }
  const { winners } = s.recap!
  if (winners.includes(me)) return s.winners.includes(me) ? 1.15 : 1
  // 让别人赢下整场比输掉一局糟
  return s.winners.length ? -0.3 : winners.reduce((v, w) => v - 0.05 * (s.badges[w]! / s.goal), 0)
}
