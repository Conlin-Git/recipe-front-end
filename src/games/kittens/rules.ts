/** 炸弹猫规则：状态、开局、结算。纯逻辑，随机与时间都由外面传进来。 */
import { randInt, shuffle } from '../core/rng'
import type { GameEvent, Seat } from '../core/types'
import { CARDS, idsOf, isBomb, type Kind, kindOf, WANTED } from './data'

/** 否决窗口 */
export const WINDOW = 3500
/** 保留常量兼容旧调用，未全员放弃时不得提前结算 */
export const SLACK = 0
/** 比截止时间晚这么多才来结算，说明房主切了后台或刚悔棋：再给一次完整的窗口，每个窗口只补一次 */
export const LATE = 1200
/** 桌上不止一位真人时，被索取的人最多想这么久 */
export const GIVE_MS = 20_000
const HAND = 7
const LOG = 40

type Rng = () => number
export interface KittensOptions {
  extVersion?: 1
  xBroadcast?: boolean
  xBottomDraw?: 0 | 1 | 2
  /** 快速局：开局暗中移走三分之一的牌 */
  quick: boolean
}
/** 一次可以被否决的行动 */
export type Move = 'attack' | 'favor' | 'shuffle' | 'skip' | 'future' | 'pair' | 'triple' | 'five'
export interface Pending {
  broadcast?: boolean
  seat: Seat
  what: Move
  cards: number[]
  target: Seat | null
  /** 三张点名要的牌，或五张组合要从弃牌堆拿的牌 */
  want: Kind | null
  /** 依次打出的否决；张数为单数时这次行动无效 */
  nopes: Array<{ seat: Seat; card: number }>
  until: number
  /** 按座位：表示过不否决。只有自己看得到自己的 */
  passed: boolean[]
  renewed: boolean
}
/** 公开发生过的事，最多留 40 条 */
export interface LogEntry {
  seat: Seat
  type: Move | 'draw' | 'defuse' | 'bury' | 'out'
  cards: number[]
  target: Seat | null
  want: Kind | null
  /** 没被否决 */
  ok: boolean
  /** 索取、偷牌、点名有没有拿到；不涉及时为 null */
  hit: boolean | null
  nopes: number
}
export interface KittensState {
  bottom?: number[]
  publicTop?: number | null
  hands: number[][]
  counts: number[]
  /** 末尾是牌堆顶 */
  deck: number[]
  left: number
  /** 弃牌堆，末尾最新 */
  pile: number[]
  /** 移出游戏的牌：开局多出来的，和炸过的炸弹猫。所有人都看得到，快速局暗中移走的不能放这里 */
  gone: number[]
  /** 快速局开局暗中移走的牌，视图里始终为空数组，张数看 missing；没开就没有这两项 */
  away?: number[]
  missing?: number
  alive: boolean[]
  /** 出局顺序 */
  outs: Seat[]
  turn: Seat
  /** 当前玩家还要进行几个回合，含正在进行的这个 */
  turns: number
  /** 这些回合是不是被攻击来的：决定再打攻击时要不要累加 */
  attacked: boolean
  phase: 'play' | 'nope' | 'give' | 'bury' | 'over'
  pending: Pending | null
  /** 索取已生效，等 target 挑一张给 seat */
  ask: { seat: Seat; target: Seat; until: number | null } | null
  /** 刚拆掉、等着塞回去的炸弹猫 */
  bomb: number | null
  /** 按座位：这位玩家确切知道的牌堆内容，下标 0 是最上面一张，不知道的是 null */
  known: Array<Array<number | null>>
  /** 桌上的真人数 */
  humans: number
  log: LogEntry[]
  stats: { defused: number[]; noped: number[]; played: number[] }
}
export type KittensAction =
  | { type: 'play'; broadcast?: boolean; cards: number[]; target?: Seat | null; want?: Kind | null }
  | { type: 'draw'; bottom?: boolean }
  /** on：按下时桌上已有几张否决。用来识别「和别人同时按」 */
  | { type: 'nope'; card: number; on: number }
  | { type: 'pass'; on: number }
  | { type: 'settle' }
  | { type: 'give'; card: number }
  | { type: 'bury'; at: number }
export type PlayAction = Extract<KittensAction, { type: 'play' }>

// ---------------- 查询 ----------------

export const aliveSeats = (s: KittensState): Seat[] => s.alive.flatMap((a, i) => (a ? [i] : []))
export function nextAlive(s: KittensState, from: Seat): Seat {
  const n = s.alive.length
  for (let i = 1; i <= n; i++) if (s.alive[(from + i) % n]) return (from + i) % n
  return from
}
/** 牌堆里还有几张炸弹猫：每炸掉一人少一张，所以总比存活人数少 1；正拿在手里等着塞回的不算。快速局移走的牌里没有炸弹，照样算得准 */
export const bombsIn = (s: KittensState) => Math.max(0, aliveSeats(s).length - 1 - (s.phase === 'bury' ? 1 : 0))
/** 牌堆里从上数第 depth + 1 张是炸弹猫的概率；seat 给了就算上他自己知道的 */
export function bombOdds(s: KittensState, seat: Seat | null, depth = 0): number {
  if (depth >= s.left) return 0
  const known = seat === null ? (s.publicTop != null ? [s.publicTop] : []) : s.known[seat] ?? []
  const it = known[depth]
  if (it !== null && it !== undefined) return isBomb(it) ? 1 : 0
  const sure = known.filter((c) => c !== null)
  const hidden = s.left - sure.length
  return hidden > 0 ? Math.min(1, Math.max(0, (bombsIn(s) - sure.filter((c) => isBomb(c!)).length) / hidden)) : 0
}
/** 最近一次打牌的人：否决窗口里他不用表态 */
export const lastActor = (p: Pending): Seat => p.nopes.at(-1)?.seat ?? p.seat
export const standing = (p: Pending) => p.nopes.length % 2 === 0
export const waiting = (s: KittensState): Seat[] => (s.pending ? aliveSeats(s).filter((i) => i !== lastActor(s.pending!) && !s.pending!.passed[i]) : [])
/** 可以被索取、偷牌的人 */
export const targetsOf = (s: KittensState, seat: Seat): Seat[] => aliveSeats(s).filter((i) => i !== seat && s.counts[i]! > 0)
/** 这几张牌合起来是什么行动；不成立时返回原因 */
export function moveOf(cards: number[]): { what: Move } | { why: string } {
  const kinds = cards.map(kindOf), first = kinds[0]!
  if (cards.length === 1) {
    if (first === 'defuse') return { why: '拆弹不用主动打，摸到炸弹猫时会自动用掉' }
    if (first === 'nope') return { why: '否决要等有人出牌时才能用' }
    if (first.startsWith('cat-')) return { why: '单张猫牌没有效果，要和别的牌凑成组合再打' }
    return { what: first as Move }
  }
  // 组合只看牌名，不执行牌面效果：行动牌、否决、拆弹都能拿来凑
  if (cards.length < 4) return kinds.every((k) => k === first) ? { what: cards.length === 2 ? 'pair' : 'triple' } : { why: '两张或三张一起打，必须是同名牌' }
  if (cards.length === 4) return { why: '四张凑不成组合：要么两三张同名，要么五张各不相同' }
  if (cards.length > 5) return { why: '一次最多打五张牌' }
  return new Set(kinds).size === 5 ? { what: 'five' } : { why: '五张一起打，每张都要不同名' }
}
/** 弃牌堆里有哪几种牌，五张组合从里面挑。炸过的炸弹猫直接移出游戏，不会在里面 */
export const pileKinds = (s: KittensState): Kind[] => WANTED.filter((kind) => s.pile.some((c) => kindOf(c) === kind))
/** 现在打出攻击，下家要连续进行几个回合：被攻击的人把剩下的回合数加 2 一起推走 */
export const attackTurns = (s: KittensState) => (s.attacked ? s.turns : 0) + 2
export const needsTarget = (what: Move) => what === 'favor' || what === 'pair' || what === 'triple'

// ---------------- 开局 ----------------

export function newGame(kinds: Array<'human' | 'ai'>, rng: Rng, quick = false): KittensState {
  const n = kinds.length
  const bombs = idsOf('bomb'), defuses = idsOf('defuse')
  const rest = shuffle(rng, CARDS.map((_, id) => id).filter((id) => !bombs.includes(id) && !defuses.includes(id)))
  const hands = kinds.map((_, i) => [...rest.splice(-HAND), defuses[i]!])
  // 两人局只放回 2 张拆弹，其余人数全部放回
  const spare = defuses.slice(n), back = n === 2 ? spare.slice(0, 2) : spare
  const pool = quick ? shuffle(rng, [...rest, ...back]) : [...rest, ...back], away = quick ? pool.splice(0, Math.floor(pool.length / 3)) : []
  // 不开快速局时，洗牌前的顺序要和以前一样，旧对局才能照原样复盘
  const deck = shuffle(rng, quick ? [...pool, ...bombs.slice(0, n - 1)] : [...rest, ...bombs.slice(0, n - 1), ...back])
  const zero = () => Array<number>(n).fill(0)
  return {
    hands, counts: hands.map((h) => h.length), deck, left: deck.length, pile: [], gone: [...bombs.slice(n - 1), ...spare.slice(back.length)],
    alive: Array<boolean>(n).fill(true), outs: [], turn: randInt(rng, n), turns: 1, attacked: false,
    phase: 'play', pending: null, ask: null, bomb: null, known: kinds.map(() => []), humans: kinds.filter((k) => k === 'human').length,
    log: [], stats: { defused: zero(), noped: zero(), played: zero() }, ...(quick ? { away, missing: away.length } : {}),
  }
}

// ---------------- 结算（直接改 s，调用方先复制） ----------------

function sync(s: KittensState) { s.counts = s.hands.map((h) => h.length); s.left = s.deck.length }
function note(s: KittensState, seat: Seat, type: LogEntry['type'], more: Partial<LogEntry> = {}) {
  s.log.push({ seat, type, cards: [], target: null, want: null, ok: true, hit: null, nopes: 0, ...more })
  if (s.log.length > LOG) s.log.splice(0, s.log.length - LOG)
}
/** 记得的内容去掉末尾的空位 */
function trim(row: Array<number | null>) { while (row.length && row.at(-1) === null) row.pop(); return row }
function toPile(s: KittensState, seat: Seat, cards: number[]) {
  s.hands[seat] = s.hands[seat]!.filter((c) => !cards.includes(c))
  s.pile.push(...cards)
  sync(s)
}
function startTurn(s: KittensState, seat: Seat, turns: number, attacked: boolean) { s.turn = seat; s.turns = turns; s.attacked = attacked; s.phase = 'play' }
/** 结束一个回合：被攻击时可能还有剩下的 */
function endTurn(s: KittensState) {
  if (s.turns > 1) startTurn(s, s.turn, s.turns - 1, s.attacked)
  else startTurn(s, nextAlive(s, s.turn), 1, false)
}

export function playCards(s: KittensState, seat: Seat, a: PlayAction, now: number, events: GameEvent[]) {
  const what = (moveOf(a.cards) as { what: Move }).what
  toPile(s, seat, a.cards)
  s.stats.played[seat]! += a.cards.length
  s.pending = { ...(a.broadcast ? { broadcast: true } : {}), seat, what, cards: [...a.cards], target: needsTarget(what) ? a.target! : null, want: what === 'triple' || what === 'five' ? a.want! : null, nopes: [], until: now + WINDOW, passed: s.alive.map(() => false), renewed: false }
  s.phase = 'nope'
  events.push({ type: 'play', ...(a.broadcast ? { broadcast: true } : {}), seat, what, cards: [...a.cards], target: s.pending.target, want: s.pending.want })
}
export function playNope(s: KittensState, seat: Seat, card: number, now: number, events: GameEvent[]) {
  const p = s.pending!
  toPile(s, seat, [card])
  s.stats.noped[seat]!++
  p.nopes.push({ seat, card })
  p.until = now + WINDOW
  p.passed = p.passed.map(() => false)
  p.renewed = false
  events.push({ type: 'nope', seat, card, count: p.nopes.length, ok: standing(p) })
}

/** 窗口结束：没被否决就生效 */
export function settle(s: KittensState, now: number, rng: Rng, events: GameEvent[]) {
  const p = s.pending!, ok = standing(p)
  s.pending = null
  s.phase = 'play'
  const entry = { cards: p.cards, target: p.target, want: p.want, ok, nopes: p.nopes.length }
  events.push({ type: 'settle', seat: p.seat, what: p.what, target: p.target, want: p.want, ok, nopes: p.nopes.length })
  if (!ok) { note(s, p.seat, p.what, entry); return }
  switch (p.what) {
    case 'attack': {
      const turns = attackTurns(s), target = nextAlive(s, p.seat)
      startTurn(s, target, turns, true)
      note(s, p.seat, 'attack', { ...entry, target })
      events.push({ type: 'attack', seat: p.seat, target, turns })
      return
    }
    case 'skip': endTurn(s); break
    case 'shuffle':
      if (s.publicTop !== undefined) s.publicTop = null
      s.deck = shuffle(rng, s.deck)
      s.known = s.known.map(() => [])
      events.push({ type: 'shuffle', seat: p.seat })
      break
    case 'future': {
      const top = s.deck.slice(p.broadcast ? -4 : -3).reverse()
      if (p.broadcast) {
        s.publicTop = top[0]!
        for (const row of s.known) row[0] = top[0]!
      }
      s.known[p.seat] = [...top, ...s.known[p.seat]!.slice(top.length)]
      events.push({ type: 'peek', seat: p.seat, cards: top, ...(p.broadcast ? { publicTop: top[0] } : {}) })
      break
    }
    case 'favor':
      // 等待期间对方可能把最后一张否决也打掉了
      if (!s.counts[p.target!]) { note(s, p.seat, 'favor', { ...entry, hit: false }); events.push({ type: 'empty', seat: p.seat, target: p.target }); return }
      s.phase = 'give'
      s.ask = { seat: p.seat, target: p.target!, until: s.humans > 1 ? now + GIVE_MS : null }
      note(s, p.seat, 'favor', { ...entry, hit: true })
      return
    case 'pair': case 'triple': {
      const hand = s.hands[p.target!]!
      const card = p.what === 'pair' ? hand[randInt(rng, hand.length)] : hand.find((c) => kindOf(c) === p.want)
      note(s, p.seat, p.what, { ...entry, hit: card !== undefined })
      if (card === undefined) events.push({ type: p.what === 'pair' ? 'empty' : 'miss', seat: p.seat, target: p.target, want: p.want })
      else moveCard(s, p.target!, p.seat, card, p.what === 'pair' ? 'steal' : 'name', events)
      return
    }
    case 'five': {
      // 出牌时弃牌堆里就有这种牌，否决窗口里弃牌堆只增不减，一定拿得到
      const card = s.pile.find((c) => kindOf(c) === p.want)!
      s.pile = s.pile.filter((c) => c !== card)
      s.hands[p.seat]!.push(card)
      sync(s)
      events.push({ type: 'take', seat: p.seat, card })
      break
    }
  }
  note(s, p.seat, p.what, entry)
}
function moveCard(s: KittensState, from: Seat, to: Seat, card: number, how: 'give' | 'steal' | 'name', events: GameEvent[]) {
  s.hands[from] = s.hands[from]!.filter((c) => c !== card)
  s.hands[to]!.push(card)
  sync(s)
  events.push({ type: 'move', from, to, card, how })
}
export function give(s: KittensState, card: number, events: GameEvent[]) {
  const { seat, target } = s.ask!
  s.ask = null
  s.phase = 'play'
  moveCard(s, target, seat, card, 'give', events)
}

export function drawCard(s: KittensState, events: GameEvent[], bottom = false) {
  const seat = s.turn, card = bottom ? s.deck.shift()! : s.deck.pop()!
  if (bottom) {
    s.bottom![seat]!--
    for (const row of s.known) if (row.length > s.deck.length) { row.pop(); trim(row) }
  } else {
    if (s.publicTop !== undefined) s.publicTop = null
    for (const row of s.known) row.shift()
  }
  s.left = s.deck.length
  if (!isBomb(card)) {
    s.hands[seat]!.push(card)
    sync(s)
    note(s, seat, 'draw')
    events.push({ type: 'draw', ...(bottom ? { bottom } : {}), seat, card })
    endTurn(s)
    return
  }
  const cure = s.hands[seat]!.find((c) => kindOf(c) === 'defuse')
  events.push({ type: 'bomb', ...(bottom ? { bottom } : {}), seat, safe: cure !== undefined })
  if (cure !== undefined) {
    toPile(s, seat, [cure])
    s.stats.defused[seat]!++
    s.bomb = card
    s.phase = 'bury'
    note(s, seat, 'defuse', { cards: [cure] })
    events.push({ type: 'defuse', seat, card: cure })
    return
  }
  // 出局：手牌全部弃掉，这张炸弹猫移出游戏
  const cards = [...s.hands[seat]!]
  toPile(s, seat, cards)
  s.gone.push(card)
  s.alive[seat] = false
  s.outs.push(seat)
  s.known[seat] = []
  note(s, seat, 'out')
  events.push({ type: 'out', seat, cards })
  if (aliveSeats(s).length > 1) startTurn(s, nextAlive(s, seat), 1, false)
  else { s.phase = 'over'; events.push({ type: 'win', seat: aliveSeats(s)[0] }) }
}
/** at：从上往下数第几张，0 是最上面 */
export function bury(s: KittensState, at: number, events: GameEvent[]) {
  const seat = s.turn, bomb = s.bomb!
  if (s.publicTop !== undefined) s.publicTop = null
  s.deck.splice(s.deck.length - at, 0, bomb)
  s.bomb = null
  // 别人不知道塞在哪里，之前看到的位置都不再可靠；自己清楚
  s.known = s.known.map((row, i) => {
    if (i !== seat) return []
    const next = [...row]
    while (next.length < at) next.push(null)
    next.splice(at, 0, bomb)
    return trim(next)
  })
  sync(s)
  note(s, seat, 'bury')
  events.push({ type: 'bury', seat, at })
  endTurn(s)
}
