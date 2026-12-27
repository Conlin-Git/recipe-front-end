import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { CARDS, cardOf, GOLD, NOBLES, nobleOf } from './cards'
import { canClaim, bonusOf, GOAL, HAND_LIMIT, pointsOf, quote, RESERVE_LIMIT, type SplendorAction, type SplendorState, sum, takeCount } from './model'

/** 连续这么多轮没有人买卡就按当前分数结算，防止无限互相拿放筹码 */
const STALL_ROUNDS = 20

const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n
const eligible = (s: SplendorState, seat: Seat) => {
  const bonus = bonusOf(s.players[seat]!)
  return s.nobles.filter((id) => nobleOf(id).cost.every((n, c) => bonus[c]! >= n))
}
function stuck(s: SplendorState, seat: Seat) {
  const p = s.players[seat]!
  if (takeCount(s.bank)) return false
  if (p.reserved.length < RESERVE_LIMIT && (s.left.some(Boolean) || s.table.some((row) => row.some(Boolean)))) return false
  const bonus = bonusOf(p)
  return ![...s.table.flat(), ...p.reserved.map((r) => r.id)].some((id) => id && quote(p.gems, bonus, cardOf(id)).ok)
}

function checkTake(s: SplendorState, colors: unknown): string | null {
  if (!Array.isArray(colors) || !colors.length || colors.length > 3 || !colors.every((c) => isIndex(c, 5))) return '请选择要拿的宝石'
  const list = colors as number[]
  if (list.some((c) => !s.bank[c])) return '这种宝石已经拿完了'
  if (list.length === 2 && list[0] === list[1]) return s.bank[list[0]!]! >= 4 ? null : '同色拿两颗，要求这种颜色至少还有 4 颗'
  if (new Set(list).size !== list.length) return '只能拿三颗不同色，或两颗同色'
  const need = takeCount(s.bank)
  return list.length === need ? null : `需要拿 ${need} 颗不同颜色的宝石`
}

/** 回合收尾：超过上限先弃筹码，再接待贵族，最后换人或终局。直接修改传入的草稿。 */
function settle(s: SplendorState, events: GameEvent[]) {
  const p = s.players[s.turn]!
  if (sum(p.gems) > HAND_LIMIT) { s.phase = 'discard'; return }
  const guests = eligible(s, s.turn)
  if (guests.length > 1) { s.phase = 'noble'; s.choice = guests; return }
  if (guests.length) welcome(s, guests[0]!, events)
  advance(s, events)
}
function welcome(s: SplendorState, id: string, events: GameEvent[]) {
  s.nobles = s.nobles.filter((n) => n !== id)
  s.players[s.turn]!.nobles.push(id)
  events.push({ type: 'noble', seat: s.turn, id })
}
function advance(s: SplendorState, events: GameEvent[]) {
  const n = s.players.length
  s.phase = 'main'
  s.choice = []
  if (!s.final && pointsOf(s.players[s.turn]!) >= GOAL) { s.final = true; events.push({ type: 'final', seat: s.turn }) }
  s.turn = (s.turn + 1) % n
  if (s.turn === s.start) { if (s.final) s.over = true; else s.round++ }
  if (s.passes >= n || s.idle >= n * STALL_ROUNDS) s.over = true
}
function refill(s: SplendorState, level: number, slot: number) {
  s.table[level]![slot] = s.decks[level]!.pop() ?? null
  s.left[level] = s.decks[level]!.length
}
/** 从桌面拿走一张并补牌，返回它的位置 */
function takeFromTable(s: SplendorState, id: string) {
  const level = cardOf(id).level - 1
  const slot = s.table[level]!.indexOf(id)
  refill(s, level, slot)
  return { level, slot }
}
const clone = (s: SplendorState): SplendorState => ({
  ...s,
  bank: [...s.bank], left: [...s.left], nobles: [...s.nobles], choice: [...s.choice],
  decks: s.decks.map((d) => [...d]), table: s.table.map((r) => [...r]),
  players: s.players.map((p) => ({ ...p, gems: [...p.gems], cards: [...p.cards], nobles: [...p.nobles], reserved: p.reserved.map((r) => ({ ...r })) })),
})

export const engine: GameEngine<SplendorState, SplendorAction> = {
  defaultOptions: {},
  init(players, seed, options) {
    const commission = options?.extVersion === 1 && (options.xCommission === 2 || options.xCommission === 3) ? options.xCommission : 0
    const rng = rngFrom(seed)
    const n = players.length
    const decks = [1, 2, 3].map((level) => shuffle(rng, CARDS.filter((c) => c.level === level).map((c) => c.id)))
    const table = decks.map((deck) => deck.splice(-4))
    const each = n === 2 ? 4 : n === 3 ? 5 : 7
    const start = randInt(rng, n)
    return {
      ...(options?.extVersion === 1 && options.xShowcase === true ? { showcase: true } : {}),
      players: players.map(() => ({ ...(commission ? { commission, selfBought: 0 } : {}), gems: [0, 0, 0, 0, 0, 0], cards: [], reserved: [], nobles: [] })),
      bank: [each, each, each, each, each, 5],
      decks, left: decks.map((d) => d.length), table,
      nobles: shuffle(rng, NOBLES.map((x) => x.id)).slice(0, n + 1),
      start, turn: start, round: 1, phase: 'main', choice: [], final: false, over: false, idle: 0, passes: 0,
    }
  },
  active: (s) => (s.over ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.over) return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (seat !== s.turn) return '还没轮到你'
    const p = s.players[seat]!
    if (s.phase === 'discard') {
      if (action.type !== 'discard') return `筹码超过 ${HAND_LIMIT} 个，先放回多余的`
      const { gems } = action
      if (!Array.isArray(gems) || gems.length !== 6 || !gems.every((g) => isIndex(g, 100))) return '请选择要放回的筹码'
      if (gems.some((g, i) => g > p.gems[i]!)) return '放回的筹码比你手里的还多'
      const extra = sum(p.gems) - HAND_LIMIT
      return sum(gems) === extra ? null : `需要正好放回 ${extra} 个`
    }
    if (s.phase === 'noble') return action.type === 'noble' && s.choice.includes(action.id) ? null : '请选择一位来访的贵族'
    if (action.type === 'take') return checkTake(s, action.colors)
    if (action.type === 'reserve') {
      if (p.reserved.length >= RESERVE_LIMIT) return `最多保留 ${RESERVE_LIMIT} 张`
      if ('card' in action) return typeof action.card === 'string' && s.table.some((row) => row.includes(action.card)) ? null : '这张卡已经不在桌面上'
      return isIndex(action.level, 3) ? (s.left[action.level] ? null : '这一级牌堆已经空了') : '请选择要保留的卡'
    }
    if (action.type === 'buy') {
      if (typeof action.card !== 'string' || !(s.table.some((row) => row.includes(action.card)) || p.reserved.some((r) => r.id === action.card))) return '这张卡现在买不了'
      const { ok, gap } = quote(p.gems, bonusOf(p), cardOf(action.card))
      if (action.showcase !== undefined && typeof action.showcase !== 'boolean') return '请选择是否领取展柜宝石'
      if (ok && action.showcase && !canClaim(s, seat, action.card)) return '只有直接买展柜卡且付款后银行有同色宝石时才能领取'
      return ok ? null : `还差 ${gap} 颗宝石`
    }
    if (action.type === 'pass') return stuck(s, seat) ? null : '还有可以做的行动，不能跳过'
    return '现在不能这样做'
  },
  reduce(state, seat, action) {
    const s = clone(state)
    const p = s.players[seat]!
    const events: GameEvent[] = []
    if (action.type === 'discard') {
      action.gems.forEach((g, i) => { p.gems[i]! -= g; s.bank[i]! += g })
      events.push({ type: 'discard', seat, gems: [...action.gems] })
      settle(s, events)
      return { state: s, events }
    }
    if (action.type === 'noble') {
      welcome(s, action.id, events)
      advance(s, events)
      return { state: s, events }
    }
    s.passes = action.type === 'pass' ? s.passes + 1 : 0
    s.idle++
    if (action.type === 'take') {
      for (const c of action.colors) { p.gems[c]!++; s.bank[c]!-- }
      events.push({ type: 'take', seat, colors: [...action.colors] })
    } else if (action.type === 'reserve') {
      const gold = s.bank[GOLD]! > 0
      if (gold) { p.gems[GOLD]!++; s.bank[GOLD]!-- }
      if ('card' in action) {
        const from = takeFromTable(s, action.card)
        p.reserved.push({ id: action.card, level: from.level + 1, secret: false })
        events.push({ type: 'reserve', seat, card: action.card, gold, ...from })
      } else {
        const id = s.decks[action.level]!.pop()!
        s.left[action.level]!--
        p.reserved.push({ id, level: action.level + 1, secret: true })
        events.push({ type: 'reserve', seat, card: id, gold, level: action.level, slot: null })
      }
    } else if (action.type === 'buy') {
      const { pay } = quote(p.gems, bonusOf(p), cardOf(action.card))
      pay.forEach((g, i) => { p.gems[i]! -= g; s.bank[i]! += g })
      const held = p.reserved.findIndex((r) => r.id === action.card)
      if (held >= 0) p.reserved.splice(held, 1)
      const from = held >= 0 ? { level: cardOf(action.card).level - 1, slot: null } : takeFromTable(s, action.card)
      p.cards.push(action.card)
      if (held >= 0 && p.commission) p.selfBought = (p.selfBought ?? 0) + 1
      const award = held >= 0 && p.commission && p.selfBought === p.commission
      if (action.showcase) {
        const color = cardOf(action.card).color
        s.bank[color]!--
        p.gems[color]!++
      }
      s.idle = 0
      events.push({ type: 'buy', seat, card: action.card, pay, ...(action.showcase ? { showcase: true } : {}), ...(award ? { commission: true } : {}), held: held >= 0 ? held : null, ...from })
    } else events.push({ type: 'pass', seat })
    settle(s, events)
    return { state: s, events }
  },
  result(s) {
    if (!s.over) return null
    const scores = s.players.map(pointsOf)
    const top = Math.max(...scores)
    const leaders = scores.flatMap((v, i) => (v === top ? [i] : []))
    const fewest = Math.min(...leaders.map((i) => s.players[i]!.cards.length))
    const winners = leaders.filter((i) => s.players[i]!.cards.length === fewest)
    const reason = winners.length > 1 ? `同为 ${top} 分、${fewest} 张发展卡，并列第一`
      : leaders.length > 1 ? `同为 ${top} 分，发展卡更少（${fewest} 张）者胜`
      : `${top} 分，用了 ${fewest} 张发展卡`
    return { winners, scores, reason: s.final ? reason : `长时间没有人买卡，按分数结算：${reason}` }
  },
  view: (s, seat) => ({
    ...s,
    decks: [[], [], []],
    players: s.players.map((p, i) => (i === seat ? p : { ...p, reserved: p.reserved.map((r) => (r.secret ? { ...r, id: null } : r)) })),
  }),
  viewEvents: (events, seat) => events.map((e) => (e.type === 'reserve' && e.slot === null && e.seat !== seat ? { ...e, card: null } : e)),
  score: (s, seat) => pointsOf(s.players[seat]!),
  ai(s, seat, difficulty, rng) {
    const action = decide(s, seat, difficulty, rng)
    return action.type === 'buy' && canClaim(s, seat, action.card) ? { ...action, showcase: true } : action
  },
}
