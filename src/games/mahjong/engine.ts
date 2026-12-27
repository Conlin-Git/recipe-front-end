import type { GameEngine } from '../core/types'
import { rngFrom, shuffle } from '../core/rng'
import { defaults, normalize, type RoomOptions } from './settings'
import { choices, discardable, nameOf, quads, remaining, scoreText, seats, sortHand, suit, winds, winning, type Action, type Player, type State } from './rules'
import { exhausted, kongScore, playing, settle } from './settlement'
import { bot } from './bot'

const order = (i: number) => [1, 2, 3].map(d => (i + d) % 4)
const remove = (p: Player, tile: number) => p.hand.splice(p.hand.indexOf(tile), 1)
function draw(s: State, i: number, supplement = false) {
  if (!remaining(s)) return exhausted(s)
  if (!supplement) s.kong = null
  s.turn = i
  s.drawn = (supplement ? s.wall.splice(remaining(s) - 1, 1)[0] : s.wall.shift())!
  const player = s.players[i]!
  player.passed = 0
  player.hand.push(s.drawn)
  s.draws[i]!++
  s.phase = 'play'
  s.pending = [i]
}

function begin(s: State) {
  if (s.options.region === 'sichuan' && s.options.ding) {
    s.phase = 'lack'
    s.pending = [...seats]
  } else draw(s, 0)
}

function exchange(s: State, rand: number) {
  const preset = ['random', 'right', 'across', 'left'].indexOf(s.options.direction)
  const d = preset || 1 + rand % 3
  s.direction = d
  for (const i of seats) {
    const p = s.players[i]!
    for (const t of s.swaps[i]!) remove(p, t)
    p.received = s.swaps[(i + 4 - d) % 4]!
    p.hand.push(...p.received)
    sortHand(p.hand)
  }
  s.note = '换给' + ['', '下家', '对家', '上家'][d]
  s.swaps.fill(null)
  begin(s)
}

function advance(s: State, from: number) {
  if (s.phase !== 'end') draw(s, order(from).find(i => playing(s).includes(i))!)
}

function kong(s: State, i: number, kind: 'added' | 'hidden' | 'kong', tile: number, from: number | null) {
  const p = s.players[i]!
  if (kind === 'added') {
    const meld = p.melds.find(m => m.kind === 'pong' && m.tiles[0] === tile)!
    meld.kind = 'added'
    meld.tiles.push(tile)
  } else {
    for (let j = 0; j < (kind === 'hidden' ? 4 : 3); j++) remove(p, tile)
    p.melds.push({ kind, tiles: [tile, tile, tile, tile] })
  }
  s.note = winds[i] + ({ added: '补杠', hidden: '暗杠', kong: '明杠' }[kind]) + (kind === 'hidden' ? '' : nameOf(tile))
  sortHand(p.hand)
  s.last = null
  kongScore(s, i, kind, from)
  draw(s, i, true)
}

function resolve(s: State) {
  const { seat: from, tile, rob } = s.last!
  const priority = order(from)
  const claims = priority.filter(i => s.replies[i]?.type === 'hu')
  if (claims.length) {
    const winners = s.options.multiple ? claims : claims.slice(0, 1)
    settle(s, winners, false)
    advance(s, winners[winners.length - 1]!)
  } else if (rob) kong(s, from, 'added', tile, null)
  else {
    const seat = priority.find(i => ['kong', 'pong'].includes(s.replies[i]?.type ?? ''))
      ?? priority.find(i => s.replies[i]?.type === 'chi')
    if (seat === undefined) return advance(s, from)
    const p = s.players[seat]!, a = s.replies[seat]!
    s.players[from]!.river.pop()
    if (p.melds.length === 3 && p.melds.every(m => m.kind !== 'hidden')) p.cover = from
    if (a.type === 'kong') return kong(s, seat, 'kong', tile, from)
    const tiles = a.type === 'chi' ? [a.start, a.start + 1, a.start + 2] : [tile, tile, tile]
    const kind = a.type === 'chi' ? 'chi' : 'pong'
    p.melds.push({ kind, tiles })
    const used = tiles.slice()
    used.splice(used.indexOf(tile), 1)
    used.forEach(t => remove(p, t))
    s.note = winds[seat] + (kind === 'chi' ? '吃' : '碰') + nameOf(tile)
    s.turn = seat
    s.last = null
    s.kong = null
    s.phase = 'play'
    s.pending = [seat]
  }
}

function offer(s: State, i: number, tile: number, rob: boolean) {
  const p = s.players[i]!
  remove(p, tile)
  sortHand(p.hand)
  s.drawn = null
  if (!rob) p.river.push(tile)
  s.last = { seat: i, tile, rob }
  s.note = winds[i] + (rob ? '准备补杠' : '打出') + nameOf(tile)
  s.phase = 'reply'
  s.replies.fill(null)
  s.pending = order(i).filter(j => choices(s, j).length)
  if (!s.pending.length) resolve(s)
}

export function nextGhost(t: number) {
  if (t < 27) return t % 9 === 8 ? t - 8 : t + 1
  return t === 30 ? 27 : t === 33 ? 31 : t + 1
}

export const engine: GameEngine<State, Action, RoomOptions> = {
  defaultOptions: defaults,
  init(players, seed, raw) {
    if (players.length !== 4) throw Error('麻将需要四人，请补齐座位')
    const options = normalize(raw)
    const sc = options.region === 'sichuan'
    const deck = Array.from({ length: sc ? 108 : 136 }, (_, i) => Math.floor(i / 4))
    const wall = shuffle(rngFrom(seed), !sc && options.style === 'short' ? deck.slice(36) : deck)
    const s: State = {
      options, wall, turn: 0, drawn: null, direction: 0, kong: null, last: null,
      indicator: null, horses: [], wonTiles: [], draws: [0, 0, 0, 0], bills: [],
      phase: 'exchange', pending: [...seats], swaps: seats.map(() => null), replies: seats.map(() => null),
      players: seats.map(() => ({
        hand: sortHand(wall.splice(0, 13)), river: [], received: [], melds: [], lack: null, score: 0,
        win: null, wins: 0, passed: 0, cover: null,
      })),
      note: '东家坐庄',
    }
    if (!sc && options.ghost === 'flip') {
      s.indicator = wall.pop()!
      options.jokerTile = nextGhost(s.indicator)
    }
    if (!sc || !options.exchange) begin(s)
    return s
  },
  active: s => s.pending,
  validate(s, i, a) {
    if (!s.pending.includes(i) || !a || typeof a !== 'object') return '现在不能操作'
    const p = s.players[i]!
    if (s.phase === 'exchange') {
      if (a.type !== 'exchange' || !Array.isArray(a.tiles) || a.tiles.length !== 3) return '请选择三张牌'
      const left = p.hand.slice()
      for (const t of a.tiles) {
        if (!left.includes(t) || suit(t) !== suit(a.tiles[0]!)) return '请选择手里同一门的三张牌'
        left.splice(left.indexOf(t), 1)
      }
      return null
    }
    if (s.phase === 'lack') return a.type === 'lack' && [0, 1, 2].includes(a.suit) ? null : '请选择缺哪一门'
    if (s.phase === 'reply') {
      if (a.type === 'pass') return null
      const valid = choices(s, i).some(r => r.type === a.type && (r.type !== 'chi' || (a.type === 'chi' && r.start === a.start)))
      return valid ? null : '不能用这张牌这样操作'
    }
    if (a.type === 'discard') return discardable(s, p, a.tile) ? null : '请打出可选的手牌'
    if (a.type === 'quad' && quads(s, p).includes(a.tile)) return null
    if (a.type === 'hu' && winning(s, i, true)) return null
    return '请选择可用的出牌、杠或胡'
  },
  reduce(state, i, a, ctx) {
    const s = structuredClone(state), p = s.players[i]!
    p.received = []
    s.pending = s.pending.filter(j => j !== i)
    if (a.type === 'exchange') {
      s.swaps[i] = [...a.tiles]
      if (!s.pending.length) exchange(s, ctx.rand)
    } else if (a.type === 'lack') {
      p.lack = a.suit
      if (!s.pending.length) draw(s, 0)
    } else if (a.type === 'discard') offer(s, i, a.tile, false)
    else if (a.type === 'quad') {
      if (p.melds.some(m => m.kind === 'pong' && m.tiles[0] === a.tile)) offer(s, i, a.tile, true)
      else kong(s, i, 'hidden', a.tile, null)
    } else if (s.phase === 'reply') {
      if (a.type !== 'hu') p.passed = winning(s, i)?.points ?? p.passed
      s.replies[i] = a.type === 'chi' ? { type: 'chi', start: a.start } : { type: a.type }
      if (!s.pending.length) resolve(s)
    } else {
      settle(s, [i], true)
      advance(s, i)
    }
    const type = s.wonTiles.length > state.wonTiles.length ? 'win' : state.phase === 'reply' ? 'reply' : a.type
    return { state: s, events: [{ type, seat: i }] }
  },
  view(s, seat) {
    const reveal = s.phase === 'end'
    return {
      ...s, wall: s.wall.map(() => -1), drawn: s.turn === seat ? s.drawn : null,
      replies: s.replies.map((r, i) => i === seat ? r : null),
      swaps: s.swaps.map((r, i) => i === seat ? r : null),
      players: s.players.map((p, i) => {
        if (i === seat || reveal) return p
        const { usedWallLight: _wall, usedCrossSuit: _cross, ...visible } = p
        return {
          ...visible, received: [], hand: p.hand.map(() => -1), passed: 0, lack: s.phase === 'lack' ? null : p.lack,
          melds: p.melds.map(m => m.kind === 'hidden' ? { ...m, tiles: m.tiles.map(() => -1) } : m),
        }
      }),
    }
  },
  result(s) {
    if (s.phase !== 'end') return null
    const scores = s.players.map(p => p.score)
    const winners = seats.filter(i => scores[i] === Math.max(...scores))
    const details = s.players.flatMap((p, i) => p.win ? [winds[i] + ' ' + p.win.tags.join('·') + ' ' + scoreText(p.win) + (p.wins > 1 ? '（共胡' + p.wins + '次）' : '')] : [])
    return { scores, winners: winners.length === 4 ? [] : winners, reason: details.join('，') || s.note }
  },
  score: (s, i) => s.players[i]!.score,
  ai: bot,
}
