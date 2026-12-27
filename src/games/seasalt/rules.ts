/** 规则：计分与一局的流程。这里的函数直接改传进来的状态，由 engine 先复制好再交给它们；AI 推演也用同一套。 */
import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { CARDS, COLOR_NAME, COLORS, FACTOR, type Group, isCard, K, KIND_NAME, kindOf, LADDER, MERMAIDS, PAIR_NAME, type PairKind, pairKind, TOTAL, UNIT } from './data'

export interface SeaOptions { quick: boolean; extVersion?: 1; xTide?: boolean; xEarlyCall?: boolean }
export type Phase = 'draw' | 'choose' | 'dig' | 'act' | 'rest' | 'over'
export type Tally = Record<Group | 'bonus', number>
/** stop 立刻停；last 最后机会；void 牌堆摸空作废；drain 连续作废到上限，按牌面分结算；mermaid 集齐美人鱼 */
export type How = 'stop' | 'last' | 'void' | 'drain' | 'mermaid'
export interface Recap { early?: boolean; how: How; caller: Seat | null; success: boolean | null; gains: Tally[] }
export interface SeaState {
  tideUsed?: boolean
  early?: boolean
  options: SeaOptions
  goal: number
  /** 第几局，作废的也算 */
  round: number
  /** 到现在为止连续作废了几局 */
  voids: number
  starter: Seat
  turn: Seat
  phase: Phase
  /** 末尾是牌堆顶 */
  deck: number[]
  left: number
  /** 两个弃牌堆，末尾是堆顶 */
  piles: number[][]
  /** 摸上来还没决定留哪张的两张，只有行动者看得到 */
  drawn: number[]
  hands: number[][]
  counts: number[]
  /** 每人打出的对子 */
  table: number[][][]
  /** known[我][他]：我确切知道在他手里的牌（他从弃牌堆拿走的，或从我这里偷走的） */
  known: number[][][]
  call: 'stop' | 'last' | null
  caller: Seat | null
  /** 最后机会里还没走完那一个回合的人，第一个正在走 */
  queue: Seat[]
  totals: number[]
  tally: Tally[]
  recap: Recap | null
  humans: boolean[]
  ready: boolean[]
  restUntil: number
  winners: Seat[]
}
export type SeaAction =
  | { type: 'draw' }
  | { type: 'take'; pile: number; tide?: boolean }
  | { type: 'keep'; card: number; pile: number }
  | { type: 'pair'; cards: number[]; target?: Seat | null }
  | { type: 'dig'; card: number }
  | { type: 'stop' } | { type: 'last' } | { type: 'end' }
  | { type: 'ready' } | { type: 'next' }
type Events = GameEvent[] | null

export const CALL_AT = 7
/** 连续第几次摸空时不再作废，改按牌面分结算 */
export const DRAIN_AT = 3
/** 一整场最多多少局，到了就按累计分定胜负 */
export const ROUND_CAP = 40
export const REST_MS = 25_000
export const goalOf = (n: number, quick: boolean) => (quick ? [20, 18, 15] : [40, 35, 30])[Math.min(Math.max(n, 2), 4) - 2]!
export const blank = (): Tally => ({ pair: 0, set: 0, mult: 0, mermaid: 0, bonus: 0 })
export const sumOf = (t: Tally) => t.pair + t.set + t.mult + t.mermaid + t.bonus

// ---------------- 计分 ----------------

/** 按种类、按颜色数张数；白色排在最后一格，只有美人鱼是白色 */
export interface Bag { k: number[]; c: number[] }
/** 计分在推演里要调用几十万次，常用的序号和表先取成本模块的常量 */
const KIND_AT = CARDS.map((x) => x.k), COLOR_AT = CARDS.map((x) => x.c)
const { crab: CRAB, boat: BOAT, fish: FISH, swimmer: SWIMMER, shark: SHARK, shell: SHELL, octopus: OCTOPUS, penguin: PENGUIN, sailor: SAILOR, lighthouse: LIGHTHOUSE, shoal: SHOAL, colony: COLONY, captain: CAPTAIN, mermaid: MERMAID } = K
const { shell: SHELLS, octopus: OCTOPI, penguin: PENGUINS, sailor: SAILORS } = LADDER, HUES = COLORS.length
export const put = (bag: Bag, id: number) => { bag.k[KIND_AT[id]!]!++; bag.c[COLOR_AT[id]!]!++ }
export const pull = (bag: Bag, id: number) => { bag.k[KIND_AT[id]!]!--; bag.c[COLOR_AT[id]!]!-- }
export function bagOf(cards: readonly number[]): Bag {
  const bag: Bag = { k: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], c: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }
  for (const id of cards) put(bag, id)
  return bag
}
/** 对子数：同一张牌只会进一个对子，单出来的不算 */
export const pairsIn = ({ k }: Bag) => (k[CRAB]! >> 1) + (k[BOAT]! >> 1) + (k[FISH]! >> 1) + Math.min(k[SWIMMER]!, k[SHARK]!)
const setsIn = ({ k }: Bag) => SHELLS[k[SHELL]!]! + OCTOPI[k[OCTOPUS]!]! + PENGUINS[k[PENGUIN]!]! + SAILORS[k[SAILOR]!]!
const EACH = { boat: FACTOR.lighthouse.each, fish: FACTOR.shoal.each, penguin: FACTOR.colony.each, sailor: FACTOR.captain.each }
const multIn = ({ k }: Bag) => k[LIGHTHOUSE]! * k[BOAT]! * EACH.boat + k[SHOAL]! * k[FISH]! * EACH.fish + k[COLONY]! * k[PENGUIN]! * EACH.penguin + k[CAPTAIN]! * k[SAILOR]! * EACH.sailor
/** 每张美人鱼依次取张数最多的颜色，美人鱼自己算白色牌。逐个挑最大的，不整体排序 */
function mermaidIn({ k, c }: Bag) {
  let sum = 0, used = 0
  for (let n = k[MERMAID]!; n > 0; n--) {
    let best = -1
    for (let i = 0; i < HUES; i++) if (!(used & (1 << i)) && (best < 0 || c[i]! > c[best]!)) best = i
    used |= 1 << best
    sum += c[best]!
  }
  return sum
}
/** 花色奖励：最多的那种颜色有几张，白色也算 */
export function bonusIn({ c }: Bag) { let top = 0; for (let i = 0; i < HUES; i++) if (c[i]! > top) top = c[i]!; return top }
export const pointsIn = (bag: Bag) => pairsIn(bag) + setsIn(bag) + multIn(bag) + mermaidIn(bag)

export interface Line { group: Group; label: string; detail: string; points: number }
export interface Score { parts: Tally; points: number; bonus: number; bonusColor: string; lines: Line[] }
/** 完整的牌面分与构成，给界面和结算用；parts.bonus 只在最后机会里才会真的拿到 */
export function scoreOf(cards: readonly number[]): Score {
  const bag = bagOf(cards), { k, c } = bag, lines: Line[] = []
  const add = (group: Group, label: string, detail: string, points: number) => { if (points) lines.push({ group, label, detail, points }) }
  for (const kind of ['crab', 'boat', 'fish'] as const) { const n = k[K[kind]]! >> 1; add('pair', PAIR_NAME[kind], `${n} 对`, n) }
  const hunts = Math.min(k[K.swimmer]!, k[K.shark]!)
  add('pair', '泳者鲨鱼', `${hunts} 对`, hunts)
  for (const kind of ['shell', 'octopus', 'penguin', 'sailor'] as const) { const n = k[K[kind]]!; add('set', KIND_NAME[kind], `${n} ${UNIT[kind]}`, LADDER[kind][n]!) }
  for (const kind of ['lighthouse', 'shoal', 'colony', 'captain'] as const) {
    if (!k[K[kind]]) continue
    const { of, each } = FACTOR[kind], n = k[K[of]]!
    add('mult', KIND_NAME[kind], `${n} ${UNIT[of]}${KIND_NAME[of]}`, n * each)
  }
  const order = c.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n || a.i - b.i)
  for (let i = 0; i < k[K.mermaid]!; i++) { const top = order[i]; if (top?.n) add('mermaid', k[K.mermaid]! > 1 ? `美人鱼 ${i + 1}` : '美人鱼', `${COLOR_NAME[COLORS[top.i]!]} ${top.n} 张`, top.n) }
  const parts: Tally = { pair: pairsIn(bag), set: setsIn(bag), mult: multIn(bag), mermaid: mermaidIn(bag), bonus: bonusIn(bag) }
  return { parts, points: parts.pair + parts.set + parts.mult + parts.mermaid, bonus: parts.bonus, bonusColor: order[0]?.n ? COLOR_NAME[COLORS[order[0].i]!] : '', lines }
}
/** 一个人的全部牌：手里的加上打出去的 */
export const cardsOf = (s: Pick<SeaState, 'hands' | 'table'>, seat: Seat): number[] => [...s.hands[seat]!, ...s.table[seat]!.flat()]
export const pointsOf = (s: Pick<SeaState, 'hands' | 'table'>, seat: Seat) => pointsIn(bagOf(cardsOf(s, seat)))

/** 手里能打出的对子，每种只列一组，按编号取前两张：桌面上的牌照样计分，打哪两张都一样 */
export function pairsOf(hand: readonly number[]): Array<{ kind: PairKind; cards: number[] }> {
  const by = (k: number) => hand.filter((id) => KIND_AT[id] === k).sort((a, b) => a - b)
  const out: Array<{ kind: PairKind; cards: number[] }> = []
  const same = (kind: PairKind, k: number) => { const list = by(k); if (list.length > 1) out.push({ kind, cards: list.slice(0, 2) }) }
  same('crab', CRAB)
  same('boat', BOAT)
  same('fish', FISH)
  const swimmer = by(SWIMMER)[0], shark = by(SHARK)[0]
  if (swimmer !== undefined && shark !== undefined) out.push({ kind: 'hunt', cards: [swimmer, shark] })
  return out
}
/** 最后机会里已经亮出手牌、不能再被偷的人：喊的人，和走完最后一个回合的人。船对多走的那个回合走完才算 */
export const isSafe = (s: Pick<SeaState, 'call' | 'queue'>, seat: Seat) => s.call === 'last' && !s.queue.includes(seat)
/** 能被偷的对手：手里有牌，而且还没亮出来 */
export const preyOf = (s: Pick<SeaState, 'counts' | 'call' | 'queue'>, seat: Seat): Seat[] => s.counts.flatMap((n, i) => (i !== seat && n > 0 && !isSafe(s, i) ? [i] : []))
/** 弃掉的那张能放哪几堆：有空堆时只能放空堆 */
export function openPiles(s: Pick<SeaState, 'piles'>): number[] {
  const empty = s.piles.flatMap((p, i) => (p.length ? [] : [i]))
  return empty.length ? empty : s.piles.map((_, i) => i)
}
export const tidePile = (s: SeaState) => s.options.xTide && !s.tideUsed ? (s.round - 1) % 2 : -1
export const canTide = (s: SeaState) => s.phase === 'draw' && tidePile(s) >= 0 && s.piles.every(p => p.length)
export const canEarly = (s: SeaState, seat: Seat) => !!s.options.xEarlyCall && s.phase === 'act' && s.turn === seat && !s.call && pointsOf(s, seat) === 6
export const canCall = (s: SeaState, seat: Seat) => s.phase === 'act' && s.turn === seat && s.call === null && pointsOf(s, seat) >= CALL_AT
/** 下一局的先手：结束这一局的人的下家。喊停的按喊的人算，作废或摸空按最后行动的人算 */
export const nextStarter = (s: Pick<SeaState, 'caller' | 'turn' | 'totals'>): Seat => ((s.caller ?? s.turn) + 1) % s.totals.length
/** 局间还在等谁：没确认的真人；一个真人都没有时由下一局的先手代为继续 */
export function waitingFor(s: SeaState): Seat[] {
  const humans = s.humans.flatMap((h, i) => (h ? [i] : []))
  return humans.length ? humans.filter((i) => !s.ready[i]) : [nextStarter(s)]
}

// ---------------- 流程 ----------------

export function newMatch(kinds: Array<'human' | 'ai'>, options: SeaOptions, starter: Seat): SeaState {
  const n = kinds.length, each = <T>(make: () => T) => Array.from({ length: n }, make)
  return {
    options, goal: goalOf(n, options.quick), round: 0, voids: 0, starter, turn: starter, phase: 'draw', deck: [], left: 0, piles: [[], []], drawn: [],
    hands: each(() => []), counts: each(() => 0), table: each(() => []), known: each(() => each(() => [])), call: null, caller: null, queue: [],
    totals: each(() => 0), tally: each(blank), recap: null, humans: kinds.map((k) => k === 'human'), ready: each(() => false), restUntil: 0, winners: [],
  }
}
/** 开一局：洗牌，翻两张各成一个弃牌堆 */
export function deal(s: SeaState, starter: Seat, rng: () => number, events: Events) {
  const deck = shuffle(rng, Array.from({ length: TOTAL }, (_, i) => i)), n = s.totals.length
  s.round++
  if (s.options.xTide) s.tideUsed = false
  if (s.options.xEarlyCall) s.early = false
  s.starter = starter
  s.piles = [[deck.pop()!], [deck.pop()!]]
  s.deck = deck
  s.left = deck.length
  s.drawn = []
  s.hands = s.totals.map(() => [])
  s.counts = s.totals.map(() => 0)
  s.table = s.totals.map(() => [])
  s.known = s.totals.map(() => Array.from({ length: n }, () => []))
  s.call = null
  s.caller = null
  s.queue = []
  s.recap = null
  s.ready = s.totals.map(() => false)
  s.restUntil = 0
  events?.push({ type: 'deal', round: s.round, starter })
  begin(s, starter)
}
/** 一个回合从拿牌开始；牌堆和弃牌堆都空了没得拿，直接进入出对子的阶段 */
function begin(s: SeaState, seat: Seat) {
  s.turn = seat
  s.phase = s.deck.length || s.piles.some((p) => p.length) ? 'draw' : 'act'
}
/** seat 得到一张牌。返回 true 表示集齐四张美人鱼，整场已经结束 */
function gain(s: SeaState, seat: Seat, card: number, events: Events): boolean {
  const hand = s.hands[seat]!
  hand.push(card)
  s.counts[seat] = hand.length
  if (kindOf(card) !== 'mermaid' || hand.filter((id) => kindOf(id) === 'mermaid').length < MERMAIDS) return false
  s.phase = 'over'
  s.drawn = []
  s.winners = [seat]
  s.recap = { how: 'mermaid', caller: seat, success: null, gains: s.totals.map(blank) }
  events?.push({ type: 'mermaids', seat })
  return true
}
function lose(s: SeaState, seat: Seat, card: number) {
  const hand = s.hands[seat]!
  hand.splice(hand.indexOf(card), 1)
  s.counts[seat] = hand.length
}
const forget = (list: number[], card: number) => { const at = list.indexOf(card); if (at >= 0) list.splice(at, 1) }
/** 从弃牌堆拿走的牌所有人都看着，记到每个人的账上 */
const witness = (s: SeaState, seat: Seat, card: number) => { s.known.forEach((row, i) => { if (i !== seat) row[seat]!.push(card) }) }

/** 执行一个已经校验过的动作。rand 只有偷牌和开新局会用到 */
export function step(s: SeaState, seat: Seat, a: SeaAction, rand: number, now: number, events: Events) {
  switch (a.type) {
    case 'draw': {
      const cards = s.deck.splice(-2).reverse()
      s.left = s.deck.length
      // 只剩最后一张：没得选，直接留下
      if (cards.length === 1) { events?.push({ type: 'gain', seat, card: cards[0]!, via: 'deck' }); if (!gain(s, seat, cards[0]!, events)) s.phase = 'act'; return }
      s.drawn = cards
      s.phase = 'choose'
      events?.push({ type: 'draw', seat, cards: [...cards] })
      return
    }
    case 'keep': {
      const drop = s.drawn.find((id) => id !== a.card)!
      s.piles[a.pile]!.push(drop)
      s.drawn = []
      events?.push({ type: 'keep', seat, card: a.card, drop, pile: a.pile })
      if (!gain(s, seat, a.card, events)) s.phase = 'act'
      return
    }
    case 'take': {
      if (a.tide) {
        s.tideUsed = true
        for (const pile of [a.pile, 1 - a.pile]) {
          const card = s.piles[pile]!.pop()!
          witness(s, seat, card)
          events?.push({ type: 'take', seat, card, pile, tide: true })
          if (gain(s, seat, card, events)) return
        }
        step(s, seat, { type: 'end' }, rand, now, events)
        return
      }
      const card = s.piles[a.pile]!.pop()!
      witness(s, seat, card)
      events?.push({ type: 'take', seat, card, pile: a.pile })
      if (!gain(s, seat, card, events)) s.phase = 'act'
      return
    }
    case 'pair': return playPair(s, seat, a.cards, a.target ?? null, rand, events)
    case 'dig': {
      const pile = s.piles.findIndex((p) => p.includes(a.card))
      forget(s.piles[pile]!, a.card)
      witness(s, seat, a.card)
      events?.push({ type: 'dig', seat, card: a.card, pile })
      if (!gain(s, seat, a.card, events)) s.phase = 'act'
      return
    }
    case 'stop':
      s.call = 'stop'
      s.caller = seat
      events?.push({ type: 'call', seat, call: 'stop' })
      return settle(s, 'stop', now, events)
    case 'last':
      if (canEarly(s, seat)) s.early = true
      s.call = 'last'
      s.caller = seat
      s.queue = Array.from({ length: s.totals.length - 1 }, (_, i) => (seat + 1 + i) % s.totals.length)
      events?.push({ type: 'call', seat, call: 'last', ...(s.early ? { early: true } : {}), cards: [...s.hands[seat]!] })
      return begin(s, s.queue[0]!)
    case 'end':
      if (s.call === 'last') {
        events?.push({ type: 'end', seat, cards: [...s.hands[seat]!] })
        s.queue.shift()
        return s.queue.length ? begin(s, s.queue[0]!) : settle(s, 'last', now, events)
      }
      events?.push({ type: 'end', seat })
      if (s.deck.length) return begin(s, (seat + 1) % s.totals.length)
      return settle(s, s.voids + 1 >= DRAIN_AT ? 'drain' : 'void', now, events)
    case 'ready':
      s.ready[seat] = true
      events?.push({ type: 'ready', seat })
      if (s.humans.every((h, i) => !h || s.ready[i])) deal(s, nextStarter(s), rngFrom(rand), events)
      return
    case 'next': return deal(s, nextStarter(s), rngFrom(rand), events)
  }
}

function playPair(s: SeaState, seat: Seat, cards: number[], target: Seat | null, rand: number, events: Events) {
  const kind = pairKind(cards[0]!, cards[1]!)!
  for (const card of cards) { lose(s, seat, card); for (const row of s.known) forget(row[seat]!, card) }
  s.table[seat]!.push([...cards])
  events?.push({ type: 'pair', seat, cards: [...cards], kind, target })
  const fizzle = () => { events?.push({ type: 'fizzle', seat, kind }) }
  if (kind === 'crab') { if (s.piles.some((p) => p.length)) s.phase = 'dig'; else fizzle() }
  else if (kind === 'boat') { events?.push({ type: 'again', seat }); begin(s, seat) }
  else if (kind === 'fish') {
    const card = s.deck.pop()
    if (card === undefined) return fizzle()
    s.left = s.deck.length
    events?.push({ type: 'gain', seat, card, via: 'fish' })
    gain(s, seat, card, events)
  } else {
    if (target === null) return fizzle()
    const foe = s.hands[target]!, card = foe[randInt(rngFrom(rand), foe.length)]!
    lose(s, target, card)
    // 旁观的人不知道丢的是哪张，原先记得的都不再确定；两名当事人清楚
    s.known.forEach((row, i) => { if (i === seat) forget(row[target]!, card); else if (i !== target) row[target] = [] })
    s.known[target]![seat]!.push(card)
    events?.push({ type: 'steal', seat, target, card })
    gain(s, seat, card, events)
  }
}

/** 结束一局：算分、累计，判断整场是否结束 */
function settle(s: SeaState, how: Exclude<How, 'mermaid'>, now: number, events: Events) {
  const scores = s.totals.map((_, i) => { const bag = bagOf(cardsOf(s, i)); return { pair: pairsIn(bag), set: setsIn(bag), mult: multIn(bag), mermaid: mermaidIn(bag), bonus: bonusIn(bag), points: pointsIn(bag) } })
  const success = how === 'last' ? scores.every((x, i) => i === s.caller || (s.early ? scores[s.caller!]!.points > x.points : scores[s.caller!]!.points >= x.points)) : null
  s.recap = {
    ...(s.early ? { early: true } : {}), how, caller: how === 'stop' || how === 'last' ? s.caller : null, success,
    gains: scores.map((x, i) => {
      if (how === 'void') return blank()
      const wins = how !== 'last' || (i === s.caller) === success, bonus = how === 'last' && (i === s.caller || success) ? x.bonus : 0
      return wins ? { pair: x.pair, set: x.set, mult: x.mult, mermaid: x.mermaid, bonus } : { ...blank(), bonus }
    }),
  }
  s.recap.gains.forEach((g, i) => { const t = s.tally[i]!; t.pair += g.pair; t.set += g.set; t.mult += g.mult; t.mermaid += g.mermaid; t.bonus += g.bonus; s.totals[i] = sumOf(t) })
  s.voids = how === 'void' ? s.voids + 1 : 0
  s.queue = []
  const top = Math.max(...s.totals)
  // 累计同分时，最后一局得分高的人赢，仍相同才并列
  const lead = s.totals.flatMap((t, i) => (t === top ? [i] : [])), late = s.recap.gains.map(sumOf), most = Math.max(...lead.map((i) => late[i]!))
  s.winners = top >= s.goal || s.round >= ROUND_CAP ? lead.filter((i) => late[i] === most) : []
  s.phase = s.winners.length ? 'over' : 'rest'
  // 只有一位真人时由他自己决定什么时候继续；人多才限时，免得一直等掉线的人
  s.restUntil = s.phase === 'rest' && s.humans.filter(Boolean).length > 1 ? now + REST_MS : 0
  events?.push({ type: 'settle', how })
}

/** 校验动作；返回给玩家看的原因。动作可能来自别人的浏览器，任何形状都要挡住 */
export function check(s: SeaState, seat: Seat, action: unknown, now: number): string | null {
  if (s.phase === 'over') return '对局已经结束'
  if (!action || typeof action !== 'object') return '动作格式不正确'
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.totals.length) return '座位不对'
  const a = action as Record<string, unknown>
  if (s.phase === 'rest') {
    if (a.type === 'next') return s.restUntil && now >= s.restUntil - 1500 ? null : '再给大家一点时间看结果'
    if (a.type !== 'ready') return '这一局已经结束，先开始下一局'
    return waitingFor(s).includes(seat) ? null : '已经准备好了，等其他人'
  }
  if (a.type === 'ready' || a.type === 'next') return '这一局还没结束'
  if (seat !== s.turn) return '还没轮到你'
  switch (a.type) {
    case 'draw':
      if (s.phase !== 'draw') return s.phase === 'choose' ? '先从摸到的两张里留 1 张' : '这个回合已经拿过牌了'
      return s.deck.length ? null : '牌堆已经空了，拿弃牌堆顶的牌'
    case 'take':
      if (s.phase !== 'draw') return s.phase === 'choose' ? '先从摸到的两张里留 1 张' : '这个回合已经拿过牌了'
      if (a.pile !== 0 && a.pile !== 1) return '没有这个弃牌堆'
      if (a.tide !== undefined && typeof a.tide !== 'boolean') return '请选择是否赶潮'
      if (a.tide && (!canTide(s) || a.pile !== tidePile(s))) return '赶潮从标记堆开始，两堆有牌时每局全桌一次'
      return s.piles[a.pile]!.length ? null : '这个弃牌堆是空的'
    case 'keep':
      if (s.phase !== 'choose') return '现在没有要选的牌'
      if (!isCard(a.card) || !s.drawn.includes(a.card)) return '只能留下刚摸到的两张之一'
      if (a.pile !== 0 && a.pile !== 1) return '另一张要放到一个弃牌堆上'
      return openPiles(s).includes(a.pile) ? null : '有空的弃牌堆时，必须先放到空堆'
    case 'dig':
      if (s.phase !== 'dig') return '打出螃蟹对才能翻弃牌堆'
      return isCard(a.card) && s.piles.some((p) => p.includes(a.card as number)) ? null : '弃牌堆里没有这张牌'
  }
  if (a.type !== 'pair' && a.type !== 'stop' && a.type !== 'last' && a.type !== 'end') return '没有这种操作'
  if (s.phase === 'draw') return '先拿一张牌'
  if (s.phase === 'choose') return '先从摸到的两张里留 1 张'
  if (s.phase === 'dig') return '先从弃牌堆里挑 1 张'
  if (a.type === 'end') return null
  if (a.type !== 'pair') {
    if (s.call) return '已经有人喊了最后机会，走完这一回合就比分'
    const points = pointsOf(s, seat)
    if (canEarly(s, seat)) return a.type === 'last' ? null : '6 分只能喊最后机会'
    return points >= CALL_AT ? null : `现在 ${points} 分，满 ${CALL_AT} 分才能喊`
  }
  const { cards } = a, target = a.target ?? null
  if (!Array.isArray(cards) || cards.length !== 2 || !cards.every((id) => isCard(id) && s.hands[seat]!.includes(id))) return '要从手里选两张牌'
  const kind = pairKind(cards[0] as number, cards[1] as number)
  if (!kind) return '这两张凑不成对子'
  if (kind !== 'hunt') return target === null ? null : `${PAIR_NAME[kind]}不需要指定对手`
  const prey = preyOf(s, seat)
  if (!prey.length) return target === null ? null : '现在没有能偷的对手'
  if (target === null) return '选一名对手'
  if (prey.includes(target as number)) return null
  if (!Number.isInteger(target) || s.counts[target as number] === undefined) return '没有这名对手'
  return target === seat ? '不能偷自己' : target === s.caller ? '他喊了最后机会，手牌不能再被偷' : s.counts[target as number] ? '他走完了最后一个回合，手牌不能再被偷' : '他手里没有牌'
}
