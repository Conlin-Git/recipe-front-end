/** 达芬奇密码引擎：抽牌、猜牌、插牌、亮牌。事件里只写公开信息，所以不需要 viewEvents。 */
import { rngFrom, randInt, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { think } from './ai'
import { relayColor, arrange, COLOR_NAMES, COLORS, conceal, gapsFor, handSize, hiddenCount, JOKER, rankOf, type Color, type DavinciAction, type DavinciOptions, type DavinciState, type Tile } from './rules'

const copy = (s: DavinciState): DavinciState => ({
  ...s, rows: s.rows.map((row) => row.map((t) => ({ ...t }))), pool: [[...s.pool[0]], [...s.pool[1]]], left: [...s.left], ready: [...s.ready],
  drawn: s.drawn && { ...s.drawn }, out: [...s.out], log: [...s.log],
})
const inRange = (value: unknown, size: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < size

function nextTurn(s: DavinciState) {
  s.drawn = null
  s.streak = 0
  s.turns++
  do s.turn = (s.turn + 1) % s.rows.length; while (s.out.includes(s.turn))
  s.phase = s.left[0] + s.left[1] ? 'draw' : 'guess'
}
function insert(s: DavinciState, at: number, events: GameEvent[]) {
  const tile = s.drawn!
  s.rows[s.turn]!.splice(at, 0, tile)
  s.drawn = null
  events.push({ type: 'insert', seat: s.turn, k: tile.k, c: tile.c, at, up: tile.up })
}
/** 有人的牌全亮了就出局；只剩一人时结束并返回 true */
function knock(s: DavinciState, seat: Seat, events: GameEvent[]): boolean {
  if (hiddenCount(s.rows[seat]!)) return false
  s.out.push(seat)
  events.push({ type: 'out', seat })
  if (s.rows.length - s.out.length > 1) return false
  // 赢的那一刻手边还有刚抽的牌：直接归位，局面完整
  if (s.drawn) insert(s, gapsFor(s.rows[s.turn]!, s.drawn).at(-1)!, events)
  s.phase = 'over'
  s.streak = 0
  events.push({ type: 'over', seat: s.rows.findIndex((_, i) => !s.out.includes(i)) })
  return true
}
/**
 * 把刚抽的牌放回牌列，结束回合。
 * 有百搭时数字牌也可能有几个位置可选，一律单独选位置：如果只在有得选时才停下来问，等于告诉大家他手里有百搭。
 */
function settle(s: DavinciState, events: GameEvent[]) {
  if (!s.drawn) return nextTurn(s)
  if (s.options.joker) { s.phase = 'place'; return }
  insert(s, gapsFor(s.rows[s.turn]!, s.drawn)[0]!, events)
  nextTurn(s)
}
function expose(s: DavinciState, at: number, events: GameEvent[]) {
  const tile = s.rows[s.turn]![at]!
  tile.up = true
  events.push({ type: 'reveal', seat: s.turn, k: tile.k, c: tile.c, n: tile.n })
  if (!knock(s, s.turn, events)) nextTurn(s)
}

export const engine: GameEngine<DavinciState, DavinciAction, DavinciOptions> = {
  defaultOptions: { joker: false },

  init(players, seed, options) {
    const rng = rngFrom(seed), joker = !!options.joker, hand = handSize(players.length)
    const deck = shuffle(rng, COLORS.flatMap((c) => Array.from({ length: joker ? 13 : 12 }, (_, n) => ({ c, n }))))
    const size = (t: { c: Color; n: number | null }) => (t.n === JOKER ? 99 : rankOf(t.c, t.n!))
    const rows = players.map((_, seat) => deck.slice(seat * hand, (seat + 1) * hand).map((t, i): Tile => ({ k: seat * hand + i, ...t, up: false })).sort((a, b) => size(a) - size(b)))
    const dealt = players.length * hand
    const pool = COLORS.map((c) => deck.slice(dealt).filter((t) => t.c === c).map((t) => t.n)) as [number[], number[]]
    return {
      ...(options.extVersion === 1 && options.xColorRelay === true ? { relay:true } : {}),
      ...(options.extVersion === 1 && (options.xDecoy === 1 || options.xDecoy === 2) ? { decoys: players.map(() => options.xDecoy!) } : {}),
      options: { joker }, rows, pool, left: [pool[0].length, pool[1].length], phase: joker ? 'ready' : 'draw', ready: players.map(() => !joker),
      turn: randInt(rng, players.length), drawn: null, streak: 0, turns: 0, dealt, out: [], log: [],
    }
  },

  active: (s) => (s.phase === 'over' ? [] : s.phase === 'ready' ? s.ready.flatMap((done, seat) => (done ? [] : [seat])) : [s.turn]),

  validate(s, seat, action) {
    const a = action as DavinciAction | null
    if (!a || typeof a !== 'object') return '动作格式不正确'
    if (s.phase === 'over') return '对局已经结束'
    if (!s.rows[seat]) return '你不在这局里'
    if (s.phase === 'ready') {
      if (a.type !== 'ready') return '等所有人摆好牌再开始'
      if (s.ready[seat]) return '你已经就绪，等其他人'
      const row = s.rows[seat]!, need = row.filter((t) => t.n === JOKER).length
      if (!Array.isArray(a.at) || a.at.length !== need) return need ? '先给百搭牌选好位置' : '你没有百搭牌要摆'
      return a.at.every((at) => inRange(at, row.length)) && new Set(a.at).size === need ? null : '百搭牌的位置不对'
    }
    if (s.out.includes(seat)) return '你已经出局，可以继续观看'
    if (seat !== s.turn) return '还没轮到你'
    const row = s.rows[seat]!
    switch (a.type) {
      case 'draw':
        if (s.phase !== 'draw') return s.drawn ? '这回合已经抽过了' : '现在不用抽牌'
        if (a.c !== 0 && a.c !== 1) return '先选黑牌还是白牌'
        return s.left[a.c] ? null : `${COLOR_NAMES[a.c]}牌抽完了，换另一种颜色`
      case 'guess': {
        if (s.phase !== 'guess') return s.phase === 'draw' ? '先抽一块牌再猜' : s.phase === 'place' ? '先把刚抽的牌插进牌列' : '先选一块自己的暗牌亮出'
        if (!inRange(a.to, s.rows.length)) return '没有这位玩家'
        if (a.to === seat) return '不能猜自己的牌'
        if (s.out.includes(a.to)) return '这位玩家的牌已经全部亮出'
        const target = s.rows[a.to]!
        if (!inRange(a.at, target.length)) return '没有这块牌'
        if (target[a.at]!.up) return '这块牌已经亮出来了'
        if (relayColor(s) !== null && relayColor(s) !== target[a.at]!.c) return '黑白接力必须换色，或选择停手'
        if (a.n === JOKER && !s.options.joker) return '这局没有百搭牌'
        return inRange(a.n, 13) ? null : '数字要在 0 到 11 之间'
      }
      case 'stop': return s.phase !== 'guess' ? '现在不能停手' : s.streak ? null : '至少要猜一次'
      case 'place': return s.phase !== 'place' ? '现在不用插牌' : inRange(a.at, row.length + 1) && gapsFor(row, s.drawn!).includes(a.at) ? null : '放在这里就不是从小到大了'
      case 'showDrawn': return s.phase === 'reveal' && s.drawn ? null : '当前不能亮新牌'
      case 'reveal':
        if (s.phase !== 'reveal') return '现在不用亮牌'
        return !inRange(a.at, row.length) ? '没有这块牌' : row[a.at]!.up ? '这块牌已经亮出来了' : null
      case 'ready': return '已经开局了'
      default: return '动作格式不正确'
    }
  },

  reduce(state, seat, a) {
    const s = copy(state), events: GameEvent[] = []
    switch (a.type) {
      case 'ready':
        s.rows[seat] = arrange(s.rows[seat]!, a.at)
        s.ready[seat] = true
        events.push({ type: 'ready', seat })
        if (s.ready.every(Boolean)) { s.phase = 'draw'; events.push({ type: 'start', seat: s.turn }) }
        break
      case 'draw': {
        const n = s.pool[a.c].pop()!
        s.left[a.c]--
        s.drawn = { k: s.dealt++, c: a.c, n, up: false }
        s.phase = 'guess'
        events.push({ type: 'draw', seat, k: s.drawn.k, c: a.c })
        break
      }
      case 'guess': {
        const tile = s.rows[a.to]![a.at]!, ok = tile.n === a.n
        s.log.push({ seat, to: a.to, k: tile.k, c: tile.c, n: a.n, ok, dealt: s.dealt })
        if (ok) s.streak++
        events.push({ type: 'guess', seat, to: a.to, k: tile.k, c: tile.c, n: a.n, ok, streak: s.streak })
        if (ok) { tile.up = true; knock(s, a.to, events); break }
        if (s.drawn) {
          if (s.decoys?.[seat] && hiddenCount(s.rows[seat]!)) { s.phase = 'reveal'; break }
          s.drawn.up = true
          events.push({ type: 'flip', seat, k: s.drawn.k, c: s.drawn.c, n: s.drawn.n })
          settle(s, events)
          break
        }
        // 没抽牌：自己选一块亮出，只剩一块时没得选，直接亮
        const mine = s.rows[seat]!
        if (hiddenCount(mine) === 1) expose(s, mine.findIndex((t) => !t.up), events)
        else s.phase = 'reveal'
        break
      }
      case 'stop': events.push({ type: 'stop', seat }); settle(s, events); break
      case 'place': insert(s, a.at, events); nextTurn(s); break
      case 'showDrawn':
        s.drawn!.up = true
        events.push({ type: 'flip', seat, k: s.drawn!.k, c: s.drawn!.c, n: s.drawn!.n })
        settle(s, events)
        break
      case 'reveal': {
        if (!s.drawn) { expose(s, a.at, events); break }
        const tile = s.rows[seat]![a.at]!
        tile.up = true
        s.decoys = s.decoys!.map((v, i) => i === seat ? v - 1 : v)
        events.push({ type: 'reveal', seat, k: tile.k, c: tile.c, n: tile.n, decoy: true })
        // 即使刚亮出了最后一块旧暗牌，新抽牌仍在手，不能淘汰。
        settle(s, events)
        break
      }
    }
    return { state: s, events }
  },

  result(s) {
    if (s.phase !== 'over') return null
    const scores = s.rows.map(hiddenCount), winner = s.rows.findIndex((_, seat) => !s.out.includes(seat))
    return { winners: [winner], scores, reason: `其他人的牌全部亮出，赢家还有 ${scores[winner]} 块没被猜出` }
  },

  ai: think,
  view: conceal,
  score: (s, seat) => hiddenCount(s.rows[seat]!) || (s.turn === seat && s.drawn && !s.drawn.up ? 1 : '出局'),
}
