/** 骆驼大赛引擎。规则函数见 rules.ts，AI 见 ai.ts。 */
import { pick, randInt, rngFrom, rollDie, shuffle } from '../core/rng'
import type { GameEngine, GameEvent, Seat } from '../core/types'
import { choose } from './ai'
import {
  nextStation, holders, advance, BLACK, crossed, diceLeft, encode, FINISH, finalDeltas, finalHand, LEG_ROLLS, mustMove, nameOfCamel, nextTicket, PALE, RACERS, ranking, SIDES, SPACES, START_COINS, ticketDelta, tileReason,
  type CamelAction, type CamelOptions, type CamelState, type Ledger, type Pile, type Player,
} from './rules'

const PILES: Pile[] = ['win', 'lose']
const newPlayer = (): Player => ({ coins: START_COINS, bets: [], ledger: { pyramid: 0, leg: 0, tile: 0, win: 0, lose: 0, waived: 0 } })
/** 记账并改金币：扣到 0 为止，免掉的部分记进 waived。返回实际变动 */
function pay(p: Player, key: Exclude<keyof Ledger, 'waived'>, amount: number): number {
  const real = Math.max(amount, -p.coins)
  p.ledger[key] += amount
  p.ledger.waived += real - amount
  p.coins += real
  return real
}

/** 赛段结算：每个人先收后付，免得刚好没钱时少扣或多扣 */
function settleLeg(s: CamelState, events: GameEvent[]) {
  const [first, second] = ranking(s.track) as [number, number]
  events.push({ type: 'leg', leg: s.leg, first, second })
  const sole = s.exclusive ? holders(s, second) : []
  const items = s.players.flatMap((p, seat) => [
    ...p.bets.map((b) => ({ seat, ...b, delta: ticketDelta(b, first, second) })),
    ...(sole.length === 1 && sole[0] === seat ? [{ seat, camel: second, value: 0, bonus: true, delta: s.exclusive! }] : []),
  ].sort((a, b) => b.delta - a.delta))
    .map((item) => { pay(s.players[item.seat]!, 'leg', item.delta); return { ...item, coins: s.players[item.seat]!.coins } })
  for (const item of items) events.push({ type: 'ticket', ...item })
  s.last = { leg: s.leg, first, second, items, coins: s.players.map((p) => p.coins) }
  for (const p of s.players) p.bets = []
}
/** 终局押注：冠军堆、垫底堆依次按先后翻开。先按账面累加，全部翻完再把欠的免掉，免得没钱的人因为押错的牌先翻开而少扣 */
function settleFinals(s: CamelState, events: GameEvent[]) {
  const order = ranking(s.track), answer = { win: order[0]!, lose: order[order.length - 1]! }
  const book = s.players.map((p) => p.coins)
  events.push({ type: 'finish', winner: answer.win, loser: answer.lose })
  for (const pile of PILES) finalDeltas(s.finals[pile], answer[pile]).forEach((delta, index) => {
    const bet = s.finals[pile][index]!, p = s.players[bet.seat]!
    bet.delta = delta
    p.ledger[pile] += delta
    p.coins = Math.max(0, book[bet.seat]! += delta)
    events.push({ type: 'reveal', pile, index, seat: bet.seat, camel: bet.camel, delta, coins: p.coins })
  })
  s.players.forEach((p, seat) => { p.ledger.waived += p.coins - book[seat]! })
}

function roll(s: CamelState, seat: Seat, rand: number, events: GameEvent[]) {
  const rng = rngFrom(rand)
  const die = pick(rng, diceLeft(s)), value = rollDie(rng, SIDES)
  const camel = die === BLACK ? BLACK + randInt(rng, 2) : die, mover = (die === BLACK ? mustMove(encode(s.track)) : null) ?? camel
  // 骰子照掷出的颜色摆；例外时走的是另一只，另外记下来
  const face = { camel, value, ...(mover === camel ? {} : { mover }) }
  s.dice.push(face)
  pay(s.players[seat]!, 'pyramid', 1)
  events.push({ type: 'roll', seat, ...face })
  const move = advance(s.track, s.tiles, mover, value)
  s.track = move.track
  events.push({ type: 'walk', camels: move.unit, from: move.from, to: move.stop, under: false })
  if (move.owner !== null) {
    const station = s.station === move.stop
    if (station) s.station = 0
    pay(s.players[move.owner]!, 'tile', station ? 2 : 1)
    events.push({ type: 'trap', seat: move.owner, at: move.stop, kind: s.tiles[move.owner]!.kind, ...(station ? { station: true } : {}) })
    events.push({ type: 'walk', camels: move.unit, from: move.stop, to: move.to, under: s.tiles[move.owner]!.kind < 0 })
  }
  s.fresh = 'roll'
  if (crossed(s.track)) {
    // 有骆驼越线：先结本赛段，再结终局押注，不再开新赛段
    settleLeg(s, events)
    settleFinals(s, events)
    s.over = true
  } else if (s.dice.length >= LEG_ROLLS) {
    settleLeg(s, events)
    s.dice = []
    s.tiles = s.tiles.map(() => null)
    s.leg++
    if (s.station !== undefined) s.station = nextStation(s.track)
    s.fresh = 'leg'
    events.push({ type: 'reset', leg: s.leg })
  }
}

export const engine: GameEngine<CamelState, CamelAction, CamelOptions> = {
  defaultOptions: { crazy: false },
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const track: number[][] = Array.from({ length: FINISH + 1 }, () => [])
    for (const camel of shuffle(rng, RACERS)) track[rollDie(rng, SIDES)]!.push(camel)
    if (options.crazy) for (const camel of shuffle(rng, [BLACK, PALE])) track[SPACES + 1 - rollDie(rng, SIDES)]!.push(camel)
    return {
      ...(options.extVersion === 1 && options.xDuneWatch === true ? { station: nextStation(track) } : {}),
      ...(options.extVersion === 1 && (options.xSoloTicket === 1 || options.xSoloTicket === 2) ? { exclusive: options.xSoloTicket } : {}),
      crazy: !!options.crazy, track, tiles: players.map(() => null), dice: [], players: players.map(newPlayer), finals: { win: [], lose: [] },
      turn: randInt(rng, players.length), leg: 1, idle: 0, fresh: null, last: null, over: false,
    }
  },
  active: (s) => (s.over ? [] : [s.turn]),
  validate(s, seat, a) {
    if (s.over) return '对局已经结束'
    if (seat !== s.turn) return '还没轮到你'
    if (!a || typeof a !== 'object') return '动作格式不正确'
    const racer = (camel: unknown): camel is number => Number.isInteger(camel) && (camel as number) >= 0 && (camel as number) < RACERS.length
    switch (a.type) {
      case 'roll': return null
      case 'bet':
        if (!racer(a.camel)) return '请选一只参赛骆驼'
        return nextTicket(s, a.camel) === null ? `${nameOfCamel(a.camel)}的押注票已经拿光` : null
      case 'tile': {
        if (!Number.isInteger(a.at) || a.at < 1 || a.at > SPACES) return '请选赛道上的一格'
        if (a.kind !== 1 && a.kind !== -1) return '请选绿洲或沙漠'
        const mine = s.tiles[seat]
        if (mine?.at === a.at && mine.kind === a.kind) return '和现在的位置、朝向一样'
        return tileReason(s, seat, a.at)
      }
      case 'final':
        if (!racer(a.camel)) return '请选一只参赛骆驼'
        if (a.pile !== 'win' && a.pile !== 'lose') return '请选押冠军或押垫底'
        return finalHand(s, seat).includes(a.camel) ? null : `${nameOfCamel(a.camel)}你已经押过了`
      default: return '不支持的动作'
    }
  },
  reduce(state, seat, a, ctx) {
    const s: CamelState = structuredClone(state)
    const events: GameEvent[] = []
    s.fresh = null
    s.idle = a.type === 'tile' ? s.idle + 1 : 0
    switch (a.type) {
      case 'roll': roll(s, seat, ctx.rand, events); break
      case 'bet': {
        const value = nextTicket(s, a.camel)!
        s.players[seat]!.bets.push({ camel: a.camel, value })
        events.push({ type: 'bet', seat, camel: a.camel, value })
        break
      }
      case 'tile':
        events.push({ type: 'tile', seat, at: a.at, kind: a.kind, from: s.tiles[seat]?.at ?? null })
        s.tiles[seat] = { at: a.at, kind: a.kind }
        break
      case 'final':
        s.finals[a.pile].push({ seat, camel: a.camel, delta: null })
        events.push({ type: 'final', seat, pile: a.pile, camel: a.camel })
        break
    }
    // 赛段结束后也从掷出最后一颗骰子的人的下家开始，顺序不变
    if (!s.over) s.turn = (seat + 1) % s.players.length
    return { state: s, events }
  },
  result(s) {
    if (!s.over) return null
    const scores = s.players.map((p) => p.coins), best = Math.max(...scores), order = ranking(s.track)
    return { winners: scores.flatMap((v, seat) => (v === best ? [seat] : [])), scores, reason: `${nameOfCamel(order[0]!)}夺冠，${nameOfCamel(order[order.length - 1]!)}垫底，最多的有 ${best} 枚金币` }
  },
  ai: choose,
  view(s, seat) {
    // 终局押注押的是哪只骆驼，翻牌前只有本人知道
    if (s.over) return s
    const hide = (pile: Pile) => s.finals[pile].map((b) => (b.seat === seat ? b : { ...b, camel: null }))
    return { ...s, finals: { win: hide('win'), lose: hide('lose') } }
  },
  viewEvents: (events, seat) => events.map((e) => (e.type === 'final' && e.seat !== seat ? { ...e, camel: null } : e)),
  score: (s, seat) => s.players[seat]?.coins ?? 0,
}
