/** 情书规则：发牌、出牌结算、局末比牌。都直接改传入的状态，由引擎负责先复制；AI 推演也用同一份规则。 */
import { shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { BARON, COUNTESS, DECK, goalOf, GUARD, KING, MAID, PRIEST, PRINCE, PRINCESS } from './data'

export interface LoveOptions { fast: boolean; extVersion?: number; xOpenSearch?: boolean; xScout?: boolean }
/** 弃牌区里的一张：play 自己打出，drop 被王子弃掉，out 出局时亮出 */
export interface Discard { card: number; how: 'play' | 'drop' | 'out' }
export interface Player {
  /** 视图里别人的手牌为空数组，张数看 count */
  hand: number[]
  count: number
  out: boolean
  /** 侍女保护中，自己下个回合开始时解除 */
  safe: boolean
  pile: Discard[]
}
/** 本局的公开行动记录，界面回顾与 AI 推理用；不含任何秘密 */
export interface Move {
  second?: number
  shown?: number
  scout?: boolean
  seat: Seat
  card: number
  /** 没有可选目标而无效时为 null */
  target: Seat | null
  guess: number | null
  /** 卫兵猜中没有 */
  hit: boolean | null
  /** 男爵比输的人，打平为 null */
  loser: Seat | null
  /** 被王子弃掉的牌 */
  drop: number | null
}
/** last 其余人都出局；high 点数最大；sum 点数相同、弃牌和更大；tie 完全相同，都得 */
export type Win = 'last' | 'high' | 'sum' | 'tie'
export interface Recap {
  winners: Seat[]
  how: Win
  /** 牌堆摸空时存活者亮出的手牌；其余为 null */
  hands: Array<number | null>
  sums: number[]
}
export interface LoveState {
  search?: boolean[]
  scout?: boolean
  options: LoveOptions
  /** 赢得整场需要的徽章数 */
  goal: number
  /** 第几局，从 1 开始 */
  scoutPeek?: { viewer: Seat; target: Seat; round: number; card: number }
  round: number
  /** 牌堆，末尾先摸；视图里始终为空，张数看 left */
  deck: number[]
  left: number
  /** 开局暗弃的那张，视图里始终为 null；还在不在看 buried */
  aside: number | null
  buried: boolean
  /** 两人局开局明弃的 3 张 */
  open: number[]
  players: Player[]
  badges: number[]
  /** 徽章是怎么来的，按座位 */
  gains: Array<Record<Win, number>>
  /** 各自让几个对手出局 */
  kills: number[]
  turn: Seat
  /** known[a][b]：a 确切知道 b 手里有这张牌。视图里只留自己知道的，以及 shown 里的人知道自己的那张 */
  known: Array<Array<number | null>>
  /** shown[a]：确切看过 a 现在这张手牌的人（神父、男爵、国王换来的）。只有 a 自己看得到 */
  shown: Seat[][]
  log: Move[]
  /** rest：一局结束，等大家看完结果 */
  phase: 'play' | 'rest' | 'over'
  recap: Recap | null
  /** 真人座位：局间只等他们确认，AI 不用 */
  humans: boolean[]
  ready: boolean[]
  /** 局间最晚等到什么时候；只有一位真人时不限时，为 0 */
  restUntil: number
  winners: Seat[]
}
export type LoveAction =
  | { type: 'play'; card: number; target?: Seat | null; guess?: number | null; second?: number; scout?: boolean }
  /** 看完上一局的结果了 */
  | { type: 'ready' }
  /** 局间到点，不再等没确认的人 */
  | { type: 'next' }
export type Play = Extract<LoveAction, { type: 'play' }>

type Events = GameEvent[] | null
export const REST_MS = 15_000

export const alive = (s: Pick<LoveState, 'players'>): Seat[] => s.players.flatMap((p, i) => (p.out ? [] : [i]))
export const needsTarget = (card: number) => card === GUARD || card === PRIEST || card === BARON || card === PRINCE || card === KING
/** 这张牌现在能指定谁；空数组表示没有合法目标，打出无效果。王子永远可以指定自己 */
export function targetsOf(s: Pick<LoveState, 'players'>, seat: Seat, card: number): Seat[] {
  if (!needsTarget(card)) return []
  return s.players.flatMap((p, i) => (p.out ? [] : i === seat ? (card === PRINCE ? [i] : []) : p.safe ? [] : [i]))
}
/** 手里有国王或王子时必须打女伯爵 */
export const mustCountess = (hand: readonly number[]) => hand.includes(COUNTESS) && (hand.includes(KING) || hand.includes(PRINCE))
export const sumOf = (p: Player) => p.pile.reduce((sum, d) => sum + d.card, 0)
/** 从 from 的下家起，第一位满足条件的座位 */
export function nextFrom(from: Seat, n: number, ok: (seat: Seat) => boolean): Seat {
  for (let i = 1; i <= n; i++) { const seat = (from + i) % n; if (ok(seat)) return seat }
  return from
}
/** 局间还在等谁：没确认的真人；没有真人时由下一局的先手代为继续 */
export function waitingFor(s: LoveState): Seat[] {
  const humans = s.humans.flatMap((h, i) => (h ? [i] : []))
  return humans.length ? humans.filter((i) => !s.ready[i]) : [starterOf(s)]
}
/** 上一局胜者先手；多人同得时取出牌顺序里先轮到的那位 */
export const starterOf = (s: LoveState) => (s.recap ? nextFrom(s.turn, s.players.length, (i) => s.recap!.winners.includes(i)) : s.turn)

export function newMatch(kinds: Array<'human' | 'ai'>, options: LoveOptions): LoveState {
  const n = kinds.length
  return {
    options, goal: goalOf(n, options.fast), round: 0, deck: [], left: 0, aside: null, buried: false, open: [], players: [],
    badges: kinds.map(() => 0), gains: kinds.map(() => ({ last: 0, high: 0, sum: 0, tie: 0 })), kills: kinds.map(() => 0),
    turn: 0, known: [], shown: [], log: [], phase: 'play', recap: null, humans: kinds.map((k) => k === 'human'), ready: [], restUntil: 0, winners: [],
  }
}

export function deal(s: LoveState, starter: Seat, rng: () => number, events: Events) {
  const n = s.badges.length, deck = shuffle(rng, DECK)
  delete s.scoutPeek
  s.round++
  if (s.search) s.search = s.badges.map(() => true)
  s.aside = deck.pop()!
  s.buried = true
  s.open = n === 2 ? deck.splice(-3) : []
  s.players = s.badges.map(() => ({ hand: [deck.pop()!], count: 1, out: false, safe: false, pile: [] }))
  s.deck = deck
  s.known = s.badges.map(() => Array<number | null>(n).fill(null))
  s.shown = s.badges.map(() => [])
  s.log = []
  s.phase = 'play'
  s.recap = null
  s.ready = s.badges.map(() => false)
  s.restUntil = 0
  events?.push({ type: 'deal', round: s.round, starter })
  begin(s, starter, events)
}
/** 轮到 seat：解除保护，摸一张 */
function begin(s: LoveState, seat: Seat, events: Events) {
  s.turn = seat
  s.players[seat]!.safe = false
  take(s, seat, events)
}
function take(s: LoveState, seat: Seat, events: Events) {
  const from = s.deck.length ? 'deck' : 'aside'
  const card = s.deck.pop() ?? s.aside
  // 牌堆空、暗弃牌也用掉了：一局只会在牌堆空时结束，走不到这里，留作保险
  if (card === null) return
  if (from === 'aside') { s.aside = null; s.buried = false }
  const p = s.players[seat]!
  p.hand.push(card)
  p.count = p.hand.length
  s.left = s.deck.length
  events?.push({ type: 'draw', seat, card, from })
}
/** 让 seat 手里那张牌不再为人所知 */
function forget(s: LoveState, seat: Seat) {
  for (const row of s.known) row[seat] = null
  s.shown[seat] = []
}
function see(s: LoveState, viewer: Seat, seat: Seat, card: number) {
  s.known[viewer]![seat] = card
  if (!s.shown[seat]!.includes(viewer)) s.shown[seat]!.push(viewer)
}
/** 出局：亮出剩下的手牌放进弃牌区 */
function eliminate(s: LoveState, seat: Seat, by: Seat, events: Events) {
  const p = s.players[seat]!, card = p.hand[0] ?? null
  for (const c of p.hand) p.pile.push({ card: c, how: 'out' })
  p.hand = []
  p.count = 0
  p.out = true
  p.safe = false
  forget(s, seat)
  if (by !== seat) s.kills[by]!++
  events?.push({ type: 'out', seat, by, card })
}

/** 打出一张并结算，然后轮到下一位或结束这一局。now 用于局间计时 */
export function play(s: LoveState, seat: Seat, a: Play, now: number, events: Events) {
  delete s.scoutPeek
  const me = s.players[seat]!, card = a.card
  const target = targetsOf(s, seat, card).length ? a.target! : null
  me.hand.splice(me.hand.indexOf(card), 1)
  me.count = me.hand.length
  me.pile.push({ card, how: 'play' })
  // 别人知道的正是打出去的这张：剩下的是什么就不知道了
  for (const row of s.known) if (row[seat] === card) row[seat] = null
  s.shown[seat] = s.shown[seat]!.filter((v) => s.known[v]![seat] !== null)
  const move: Move = { seat, card, target, guess: card === GUARD && target !== null ? a.guess! : null, hit: null, loser: null, drop: null }
  s.log.push(move)
  events?.push({ type: 'play', seat, card, target, guess: move.guess })

  if (card === PRINCESS) eliminate(s, seat, seat, events)
  else if (card === MAID && a.scout) {
    move.scout = true
    // 只保留到下家出牌，漏收一次性事件时也能在本席快照恢复。
    s.scoutPeek = { viewer: seat, target: nextFrom(seat, s.players.length, i => !s.players[i]!.out), round: s.round, card: s.deck.at(-1)! }
    events?.push({ type: 'scout', seat, card: s.deck.at(-1)! })
  }
  else if (card === MAID) { me.safe = true; events?.push({ type: 'shield', seat }) }
  else if (needsTarget(card) && target === null) events?.push({ type: 'fizzle', seat, card })
  else if (target !== null) {
    const foe = s.players[target]!
    if (card === GUARD) {
      if (a.second !== undefined && s.search?.[seat]) {
        s.search = s.search.map((ok, i) => i === seat ? false : ok)
        move.second = a.second
        move.shown = me.hand[0]!
        for (let i = 0; i < s.players.length; i++) if (i !== seat) see(s, i, seat, move.shown)
        events?.push({ type:'public', seat, card:move.shown })
      }
      move.hit = foe.hand[0] === a.guess || (move.second !== undefined && foe.hand[0] === move.second)
      events?.push({ type: 'guess', seat, target, guess: a.guess, hit: move.hit, ...(move.second ? { second:move.second } : {}) })
      if (move.hit) eliminate(s, target, seat, events)
    } else if (card === PRIEST) {
      see(s, seat, target, foe.hand[0]!)
      events?.push({ type: 'peek', seat, target, card: foe.hand[0]! })
    } else if (card === BARON) {
      const mine = me.hand[0]!, theirs = foe.hand[0]!
      move.loser = mine === theirs ? null : mine < theirs ? seat : target
      see(s, seat, target, theirs)
      see(s, target, seat, mine)
      events?.push({ type: 'duel', seat, target, mine, theirs, loser: move.loser })
      if (move.loser !== null) eliminate(s, move.loser, move.loser === seat ? target : seat, events)
    } else if (card === PRINCE) {
      const drop = foe.hand.pop()!
      foe.count = foe.hand.length
      foe.pile.push({ card: drop, how: 'drop' })
      move.drop = drop
      forget(s, target)
      events?.push({ type: 'drop', seat: target, by: seat, card: drop })
      if (drop === PRINCESS) eliminate(s, target, seat, events)
      else take(s, target, events)
    } else {
      const gave = me.hand[0]!, got = foe.hand[0]!
      me.hand[0] = got
      foe.hand[0] = gave
      // 旁人知道的牌跟着换了主人
      for (const row of s.known) [row[seat], row[target]] = [row[target]!, row[seat]!]
      s.known[seat]![seat] = s.known[target]![target] = null
      const third = (list: Seat[]) => list.filter((v) => v !== seat && v !== target)
      ;[s.shown[seat], s.shown[target]] = [third(s.shown[target]!), third(s.shown[seat]!)]
      see(s, seat, target, gave)
      see(s, target, seat, got)
      events?.push({ type: 'swap', seat, target, gave, got })
    }
  }

  const left = alive(s)
  if (left.length < 2 || !s.deck.length) return finishRound(s, left, now, events)
  begin(s, nextFrom(seat, s.players.length, (i) => !s.players[i]!.out), events)
}

function finishRound(s: LoveState, left: Seat[], now: number, events: Events) {
  const sums = s.players.map(sumOf)
  let how: Win = 'last', winners = left
  if (left.length > 1) {
    const top = Math.max(...left.map((i) => s.players[i]!.hand[0]!))
    winners = left.filter((i) => s.players[i]!.hand[0] === top)
    how = 'high'
    if (winners.length > 1) {
      const most = Math.max(...winners.map((i) => sums[i]!))
      winners = winners.filter((i) => sums[i] === most)
      how = winners.length > 1 ? 'tie' : 'sum'
    }
  }
  for (const i of winners) { s.badges[i]!++; s.gains[i]![how]++ }
  s.recap = { winners, how, hands: s.players.map((p) => (how === 'last' ? null : p.hand[0] ?? null)), sums }
  s.winners = winners.filter((i) => s.badges[i]! >= s.goal)
  s.phase = s.winners.length ? 'over' : 'rest'
  // 只有一位真人时由他自己决定什么时候继续；人多才限时，免得等掉线的人
  s.restUntil = s.phase === 'rest' && s.humans.filter(Boolean).length > 1 ? now + REST_MS : 0
  events?.push({ type: 'round', winners, how })
}
