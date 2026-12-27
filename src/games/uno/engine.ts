import { randInt, rngFrom, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { decide } from './ai'
import { canChoose, canRecolor, cardName, type Color, colorOf, DECK, faceOf, isColor, isWild, nextSeat, mustPlay, playable, pointsOf, type UnoAction, type UnoOptions, type UnoState } from './model'

const HAND = 7
/** 回合数上限，正常对局远远用不到，只防止换牌规则下无限循环 */
export const MAX_TURNS = 1500
export const MAX_WAITS = 2

type Rng = () => number
const clone = (s: UnoState): UnoState => ({ ...s, hands: s.hands.map((h) => [...h]), counts: [...s.counts], deck: [...s.deck], pile: [...s.pile], lacks: [...s.lacks], scores: [...s.scores] })

/** 摸 n 张；牌堆空时把弃牌堆（除顶牌）洗回。两堆都空就摸到多少算多少。 */
function draw(s: UnoState, seat: Seat, n: number, rng: Rng, events: GameEvent[]): string[] {
  const got: string[] = []
  while (got.length < n) {
    if (!s.deck.length) {
      if (s.pile.length < 2) break
      s.deck = shuffle(rng, s.pile.slice(0, -1))
      s.pile = s.pile.slice(-1)
      events.push({ type: 'shuffle' })
    }
    got.push(s.deck.pop()!)
  }
  s.hands[seat]!.push(...got)
  sync(s)
  return got
}
function sync(s: UnoState) { s.counts = s.hands.map((h) => h.length); s.left = s.deck.length }

/** 轮到下一位；steps = 2 表示跳过一人 */
function pass(s: UnoState, steps = 1) {
  s.turn = nextSeat(s, s.turn, steps)
  s.phase = 'play'
  s.drawn = null
  s.turns++
}
function penalize(s: UnoState, seat: Seat, n: number, rng: Rng, events: GameEvent[], why: string) {
  const cards = draw(s, seat, n, rng, events)
  s.lacks[seat] = null
  events.push({ type: 'draw', seat, count: cards.length, cards, why })
}
function finish(s: UnoState, winner: Seat | null) {
  const points = s.hands.map((h) => h.reduce((sum, id) => sum + pointsOf(id), 0))
  const total = points.reduce((a, b) => a + b, 0)
  s.winner = winner
  s.halted = winner === null
  if (s.halted) s.haltReason = s.turns >= MAX_TURNS ? 'turnLimit' : 'blocked'
  s.open = null
  // 正常获胜收下其他人的剩牌点数；卡死时手牌点数最少者胜，收下差额
  const least = Math.min(...points)
  s.scores = points.map((p, i) => (winner === null ? (p === least ? total - p : 0) : i === winner ? total : 0))
}

const hasTurnAction = new Set(['play', 'draw', 'chooseDraw', 'pass', 'color', 'challenge'])

export const engine: GameEngine<UnoState, UnoAction, UnoOptions> = {
  defaultOptions: { stack: true, swap: false, playDrawn: true, drawUntil: false, challenge: false },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const n = players.length
    const deck = shuffle(rng, DECK)
    const hands = players.map(() => deck.splice(-HAND))
    // 首张不能是变色 +4：放回去重新洗
    while (faceOf(deck.at(-1)!) === 'F') deck.splice(0, deck.length, ...shuffle(rng, deck))
    const first = deck.pop()!
    const dealer = randInt(rng, n)
    const s: UnoState = {
      ...(options.extVersion === 1 && (options.xColorGate === 3 || options.xColorGate === 6) ? {gate:options.xColorGate} : {}),
      ...(options.extVersion === 1 && !options.drawUntil && (options.xDrawChoice === 1 || options.xDrawChoice === 2) ? {choices:players.map(() => options.xDrawChoice!)} : {}),
      options: { stack: !!options.stack, swap: !!options.swap, playDrawn: !!options.playDrawn, drawUntil: !!options.drawUntil, challenge: !!options.challenge },
      hands, counts: [], deck, left: 0, pile: [first], color: isWild(first) ? null : (colorOf(first) as Color),
      turn: dealer, dir: 1, phase: 'play', pending: 0, drawn: null, open: null, waits: 0, four: null,
      lacks: players.map(() => null), turns: 0, stuck: 0, winner: null, halted: false, scores: players.map(() => 0),
    }
    sync(s)
    const face = faceOf(first)
    s.turn = nextSeat(s, dealer)
    // 首张是功能牌：跳过与 +2 作用于先手；反转由发牌者先出、方向相反；变色由先手选色
    if (face === 'S') s.turn = nextSeat(s, dealer, 2)
    if (face === 'R') { s.dir = -1; s.turn = dealer }
    if (face === 'D') { draw(s, s.turn, 2, rng, []); s.turn = nextSeat(s, s.turn) }
    if (face === 'W') s.phase = 'color'
    return s
  },
  active: (s) => (s.winner !== null || s.halted ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.winner !== null || s.halted) return '对局已经结束'
    if (!action || typeof action !== 'object') return '动作格式不正确'
    if (!Number.isInteger(seat) || seat < 0 || seat >= s.hands.length) return '座位不对'
    // 喊牌与抓人不受回合限制
    if (action.type === 'uno') return s.open === seat ? null : s.counts[seat] === 1 ? '已经来不及了，或已经喊过了' : '打到只剩一张时才需要喊'
    if (action.type === 'catch') return s.open === null ? '现在没有人漏喊 UNO' : s.open === seat ? '不能抓自己，快喊 UNO' : null
    if (seat !== s.turn) return '还没轮到你'
    if (s.phase === 'choice') return action.type === 'keep' && (action.index === 0 || action.index === 1) ? null : '从两张中留一张'
    if (action.type === 'chooseDraw') return canChoose(s, seat) ? null : '仅普通摸牌且牌堆至少两张时可用'
    if (action.type === 'wait') return s.open !== null && s.waits < MAX_WAITS ? null : '现在不能等待'
    if (s.phase === 'color') return action.type === 'color' ? (isColor(action.color) ? null : '请选择一种颜色') : '首张是变色牌，请先选择颜色'
    if (action.type === 'color') return '现在不需要选颜色'
    if (action.type === 'challenge') {
      if (!s.options.challenge) return '这局没有开启质疑'
      return s.four && s.pending ? null : '只能质疑刚打出的变色 +4'
    }
    if (action.type === 'pass') return s.phase === 'drawn' ? null : '先摸一张牌才能跳过'
    if (action.type === 'draw') return s.phase === 'drawn' ? '这回合已经摸过牌了' : mustPlay(s, seat) ? '牌堆已空，请打出手中可出的牌' : null
    if (action.type !== 'play') return '现在不能这样做'
    const { card } = action
    if (typeof card !== 'string' || !s.hands[seat]!.includes(card)) return '这张牌不在你手里'
    if (s.phase === 'drawn' && card !== s.drawn) return '只能打出刚摸到的那张'
    if (!playable(s, card)) {
      if (s.pending) return s.options.stack ? `要接 ${faceOf(s.pile.at(-1)!) === 'F' ? '+4' : '+2 或 +4'}，否则摸 ${s.pending} 张` : `先摸 ${s.pending} 张`
      return '颜色和牌面都对不上'
    }
    if (canRecolor(s, card) && action.color !== undefined && !isColor(action.color)) return '请选择合法颜色'
    if (isWild(card) && !isColor(action.color)) return '请选择要变成的颜色'
    if (s.options.swap && faceOf(card) === '7' && s.counts[seat]! > 1) {
      const t = action.target
      if (!Number.isInteger(t) || t! < 0 || t! >= s.hands.length || t === seat) return '请选择和谁换手牌'
    }
    return null
  },
  reduce(state, seat, action, ctx) {
    const s = clone(state)
    const rng = rngFrom(ctx.rand)
    const events: GameEvent[] = []
    const done = () => {
      if (s.winner === null && !s.halted && s.turns >= MAX_TURNS) finish(s, null)
      return { state: s, events }
    }

    if (action.type === 'uno') { s.open = null; events.push({ type: 'uno', seat }); return done() }
    if (action.type === 'wait') { s.waits++; return done() }
    if (action.type === 'catch') {
      const target = s.open!
      s.open = null
      events.push({ type: 'catch', seat, target })
      penalize(s, target, 2, rng, events, 'catch')
      return done()
    }
    if (hasTurnAction.has(action.type)) { s.open = null; s.waits = 0 }

    if (action.type === 'color') {
      s.color = action.color
      s.phase = 'play'
      events.push({ type: 'color', seat, color: action.color })
      return done()
    }
    if (action.type === 'challenge') {
      const { by, guilty } = s.four!
      const total = s.pending
      s.pending = 0
      s.four = null
      events.push({ type: 'challenge', seat, target: by, success: !!guilty })
      // 质疑成功：出牌者自己摸，质疑者照常行动；失败：质疑者多摸 2 张并失去回合
      if (guilty) penalize(s, by, total, rng, events, 'challenge')
      else { penalize(s, seat, total + 2, rng, events, 'challenge'); pass(s) }
      return done()
    }
    if (action.type === 'chooseDraw') {
      s.phase = 'choice'
      s.choices = s.choices!.map((left,i) => i === seat ? left - 1 : left)
      s.preview = s.deck.slice(-2).reverse()
      events.push({ type:'chooseDraw', seat })
      return done()
    }
    if (action.type === 'draw' || action.type === 'keep') {
      if (action.type === 'keep') {
        const pair = s.deck.splice(-2).reverse()
        s.deck.unshift(pair[1-action.index]!)
        s.deck.push(pair[action.index]!)
        delete s.preview
      }
      s.four = null
      if (s.pending) {
        const n = s.pending
        s.pending = 0
        penalize(s, seat, n, rng, events, 'penalty')
        pass(s)
        return done()
      }
      const canPlay = s.hands[seat]!.some((c) => playable(s, c))
      const cards: string[] = []
      do {
        const [card] = draw(s, seat, 1, rng, events)
        if (!card) break
        cards.push(card)
      } while (s.options.drawUntil && !canPlay && !playable(s, cards.at(-1)!))
      // 只记公开可见的行为：摸了牌，多半接不上当前颜色
      s.lacks[seat] = s.color
      events.push({ type: 'draw', seat, count: cards.length, cards, why: 'turn' })
      const last = cards.at(-1)
      if (last && s.options.playDrawn && playable(s, last)) { s.phase = 'drawn'; s.drawn = last } else pass(s)
      s.stuck = cards.length ? 0 : s.stuck + 1
      if (s.stuck >= s.hands.length && !s.hands.some(hand => hand.some(card => playable(s, card)))) finish(s, null)
      return done()
    }
    if (action.type === 'pass') { pass(s); events.push({ type: 'pass', seat }); return done() }

    // ---- 出牌 ----
    const { card } = action
    const face = faceOf(card)
    const before = s.hands[seat]!
    const color = s.color
    // 有同色可出却打 +4 才算违规；叠加时同色牌里只有 +2 能出
    const guilty = face === 'F' && before.some((c) => c !== card && colorOf(c) === color && playable(s, c))
    s.hands[seat] = before.filter((c) => c !== card)
    s.pile.push(card)
    s.color = isWild(card) || (canRecolor(s, card) && action.color) ? action.color! : (colorOf(card) as Color)
    s.stuck = 0
    if (s.lacks[seat] === s.color && !isWild(card)) s.lacks[seat] = null
    sync(s)
    events.push({ type: 'play', seat, card, color: s.color })
    const out = !s.counts[seat]

    s.four = null
    if (face === 'D' || face === 'F') {
      s.pending += face === 'D' ? 2 : 4
      events.push({ type: 'plus', seat, n: face === 'D' ? 2 : 4, total: s.pending, target: nextSeat(s, seat) })
      if (face === 'F' && s.options.challenge && !out) s.four = { by: seat, guilty }
    }
    if (out) {
      // 最后一张是 +2 / +4：下一位仍要摸，计入得分
      if (s.pending) { const n = s.pending; s.pending = 0; penalize(s, nextSeat(s, seat), n, rng, events, 'penalty') }
      finish(s, seat)
      events.push({ type: 'win', seat })
      return done()
    }
    if (s.options.swap && face === '7') {
      const target = action.target!
      ;[s.hands[seat], s.hands[target]] = [s.hands[target]!, s.hands[seat]!]
      s.lacks[seat] = s.lacks[target] = null
      sync(s)
      events.push({ type: 'swap', seat, target })
    }
    if (s.options.swap && face === '0') {
      const old = s.hands
      s.hands = old.map((_, i) => old[nextSeat(s, i, -1)]!)
      s.lacks = s.lacks.map(() => null)
      sync(s)
      events.push({ type: 'rotate', dir: s.dir })
    }
    // 自己打到剩 1 张才需要喊；换牌换来的 1 张不算
    if (before.length === 2 && s.counts[seat] === 1) {
      if (action.uno === true) events.push({ type: 'uno', seat })
      else s.open = seat
    }

    if (face === 'R') {
      s.dir = s.dir === 1 ? -1 : 1
      events.push({ type: 'reverse', seat, dir: s.dir })
      // 两人时反转等于跳过
      pass(s, s.hands.length === 2 ? 2 : 1)
    } else if (face === 'S') {
      events.push({ type: 'skip', seat, target: nextSeat(s, seat) })
      pass(s, 2)
    } else {
      pass(s)
      // 不能叠加也不能质疑时没有选择余地，直接罚摸并跳过
      if (s.pending && !s.options.stack && !s.four) {
        const n = s.pending
        s.pending = 0
        penalize(s, s.turn, n, rng, events, 'penalty')
        pass(s)
      }
    }
    return done()
  },
  result(s) {
    if (s.winner === null && !s.halted) return null
    if (s.winner !== null) return { winners: [s.winner], scores: s.scores, reason: `${cardName(s.pile.at(-1)!)}收尾，收下其他人剩牌共 ${s.scores[s.winner]} 分` }
    const top = Math.max(...s.scores)
    return { winners: s.scores.flatMap((v, i) => (v === top ? [i] : [])), scores: s.scores, reason: s.haltReason === 'turnLimit' ? '达到 ' + MAX_TURNS + ' 回合上限，手牌点数最少者胜' : '无牌可摸也无牌可出，手牌点数最少者胜' }
  },
  view: (s, seat) => ({
    ...s,
    deck: [],
    ...(s.preview ? {preview: s.turn === seat ? s.preview : []} : {}),
    hands: s.hands.map((h, i) => (i === seat ? h : [])),
    drawn: s.turn === seat ? s.drawn : null,
    four: s.four && { by: s.four.by, guilty: s.four.by === seat ? s.four.guilty : null },
  }),
  viewEvents: (events, seat) => events.map((e) => (e.type === 'draw' && e.seat !== seat ? { ...e, cards: null } : e)),
  score: (s, seat) => (s.winner !== null || s.halted ? s.scores[seat]! : `${s.counts[seat]}张`),
  ai: decide,
}
