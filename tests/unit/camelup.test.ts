// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive } from 'vue'
import { setLively } from '../../src/design-system/lively'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { ticketValue } from '../../src/games/camelup/ai'
import { engine } from '../../src/games/camelup/engine'
import { explain } from '../../src/games/camelup/explain'
import game from '../../src/games/camelup/index'
import { hop, legBranches, legOdds, raceOdds } from '../../src/games/camelup/odds'
import {
  advance, BLACK, crossed, diceLeft, encode, FINISH, finalDeltas, finalHand, nextTicket, PALE, RACERS, ranking, SPACES, spaceOf, START_COINS, ticketDelta,
  type CamelAction, type CamelState, type FinalBet, type Tile,
} from '../../src/games/camelup/rules'
import View from '../../src/games/camelup/View.vue'
import { playToEnd, seats, start } from './helpers'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

const [RED, YELLOW, GREEN, BLUE, WHITE] = RACERS
/** 按 { 格号: 从下到上的骆驼 } 摆一条赛道 */
const lay = (map: Record<number, number[]>) => Array.from({ length: FINISH + 1 }, (_, i) => map[i] ?? [])
const SPREAD = { 1: [RED], 3: [YELLOW], 5: [GREEN], 7: [BLUE], 9: [WHITE] }
const table = (n: number, map: Record<number, number[]>, patch: Partial<CamelState> = {}, crazy = false): CamelState => ({ ...structuredClone(start(engine, n, { crazy }).state), track: lay(map), turn: 0, ...patch })
/** 除了 camel，其余骰子都已掷出：下一次摇必定是它 */
const only = (...left: number[]) => RACERS.filter((c) => !left.includes(c)).map((camel) => ({ camel, value: 1 }))
const go = (s: CamelState, action: CamelAction, rand = 1, seat = s.turn) => {
  expect(engine.validate(s, seat, action, { rand, now: 0 })).toBeNull()
  return engine.reduce(s, seat, action, { rand, now: 0 })
}
const why = (s: CamelState, action: unknown, seat = s.turn) => engine.validate(s, seat, action as CamelAction, { rand: 1, now: 0 })
/** 摇出指定的骆驼和点数 */
function roll(s: CamelState, camel: number, value: number) {
  for (let rand = 0; rand < 5000; rand++) {
    const out = go(s, { type: 'roll' }, rand), e = out.events[0]!
    if (e.camel === camel && e.value === value) return out
  }
  throw new Error('摇不出这个结果')
}
const coins = (s: CamelState) => s.players.map((p) => p.coins)
const types = (events: GameEvent[]) => events.map((e) => e.type)
const balanced = (s: CamelState) => s.players.forEach((p) => {
  expect(p.coins).toBeGreaterThanOrEqual(0)
  expect(START_COINS + Object.values(p.ledger).reduce((a, b) => a + b, 0)).toBe(p.coins)
})

describe('骆驼大赛：开局', () => {
  it('五只骆驼都在 1–3 格，每人 3 枚金币', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = start(engine, 4, {}, seed)
      expect(state.track.slice(1, 4).flat().sort()).toEqual([...RACERS])
      expect(coins(state)).toEqual([3, 3, 3, 3])
      expect(state.turn).toBeLessThan(4)
    }
  })
  it('疯狂骆驼从赛道另一端出发，不计名次', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = start(engine, 2, { crazy: true }, seed)
      expect(state.track.slice(14, 17).flat().sort()).toEqual([BLACK, PALE])
      expect(ranking(state.track)).toHaveLength(5)
      expect(diceLeft(state)).toEqual([0, 1, 2, 3, 4, BLACK])
    }
  })
})

describe('骆驼大赛：移动', () => {
  it('背着上面的骆驼一起走，下面的留在原地', () => {
    const s = table(2, { 2: [RED, YELLOW, GREEN], 5: [BLUE], 9: [WHITE] })
    const { state } = roll(s, YELLOW, 2)
    expect(state.track[2]).toEqual([RED])
    expect(state.track[4]).toEqual([YELLOW, GREEN])
  })
  it('落到有骆驼的格子，整叠放到最上面', () => {
    const { state } = roll(table(2, { 2: [RED, YELLOW], 5: [BLUE, GREEN], 9: [WHITE] }), RED, 3)
    expect(state.track[5]).toEqual([BLUE, GREEN, RED, YELLOW])
  })
  it('走得更远的领先，同格时靠上的领先', () => {
    expect(ranking(lay({ 2: [RED, YELLOW], 5: [BLUE, GREEN], 9: [WHITE] }))).toEqual([WHITE, GREEN, BLUE, YELLOW, RED])
    expect(ranking(lay({ 4: [RED, BLACK, YELLOW, PALE], 3: [GREEN, BLUE, WHITE] }))).toEqual([YELLOW, RED, WHITE, BLUE, GREEN])
  })
  it('绿洲：板主得 1 枚，再走 1 格并叠到最上面', () => {
    const s = table(3, { 2: [RED, YELLOW], 6: [BLUE], 8: [GREEN], 9: [WHITE] }, { tiles: [null, { at: 5, kind: 1 }, null] })
    const { state, events } = roll(s, RED, 3)
    expect(state.track[6]).toEqual([BLUE, RED, YELLOW])
    expect(coins(state)).toEqual([4, 4, 3])
    expect(types(events)).toEqual(['roll', 'walk', 'trap', 'walk'])
  })
  it('沙漠：退 1 格，那里有骆驼就垫到最下面', () => {
    const tiles: CamelState['tiles'] = [null, { at: 5, kind: -1 }]
    const { state } = roll(table(2, { 2: [RED, YELLOW], 4: [BLUE, GREEN], 9: [WHITE] }, { tiles }), RED, 3)
    expect(state.track[4]).toEqual([RED, YELLOW, BLUE, GREEN])
    expect(coins(state)).toEqual([4, 4])
    // 只走 1 点又被退回原格：垫到留在原地的骆驼下面
    const back = roll(table(2, { 4: [BLUE, RED, YELLOW], 8: [GREEN], 9: [WHITE] }, { tiles }), RED, 1).state
    expect(back.track[4]).toEqual([RED, YELLOW, BLUE])
  })
  it('自己踩到自己的地形板也拿 1 枚', () => {
    expect(coins(roll(table(2, SPREAD, { tiles: [{ at: 2, kind: 1 }, null] }), RED, 1).state)).toEqual([5, 3])
  })
  it('疯狂骆驼逆行，背着身上的骆驼走，绿洲沙漠按自己的方向算，越过终点线后都记在 0', () => {
    const track = lay({ 10: [WHITE, BLACK, RED], 8: [YELLOW], 6: [GREEN], 2: [PALE], 4: [BLUE] })
    expect(advance(track, [], BLACK, 2)).toMatchObject({ to: 8, unit: [BLACK, RED] })
    expect(advance(track, [], BLACK, 2).track[8]).toEqual([YELLOW, BLACK, RED])
    expect(advance(track, [{ at: 9, kind: 1 }], BLACK, 1).track[8]).toEqual([YELLOW, BLACK, RED])
    expect(advance(track, [{ at: 9, kind: -1 }], BLACK, 1).track[10]).toEqual([BLACK, RED, WHITE])
    expect(advance(track, [], PALE, 1)).toMatchObject({ from: 2, to: 1 })
    expect(advance(track, [], PALE, 3)).toMatchObject({ from: 2, to: 0, owner: null })
    expect(advance(lay({ 1: [PALE, RED] }), [], PALE, 1).track[0]).toEqual([PALE, RED])
  })
  /** 摇很多次灰骰子，统计每种颜色朝上时真正走的是哪只 */
  const greyMoves = (map: Record<number, number[]>) => {
    const s = table(2, map, { dice: only() }, true), seen = { [BLACK]: new Set<number>(), [PALE]: new Set<number>() }
    s.dice = s.dice.slice(0, 4)
    for (let rand = 0; rand < 400; rand++) {
      const { events } = go(s, { type: 'roll' }, rand), [rolled, walk] = [events[0]!, events[1]!]
      if (rolled.camel < BLACK) continue
      seen[rolled.camel as typeof BLACK | typeof PALE].add(walk.camels[0])
      expect(rolled.mover ?? rolled.camel).toBe(walk.camels[0])
    }
    return [[...seen[BLACK]], [...seen[PALE]]]
  }
  it('灰骰子的两条例外：一只直接压着另一只，必动上面那只；只有一只驮着参赛骆驼，必动它；其余看颜色', () => {
    const rest = { 1: [GREEN], 3: [BLUE], 7: [WHITE] }
    // 只有一只驮着人
    expect(greyMoves({ ...rest, 12: [BLACK, RED], 14: [PALE], 9: [YELLOW] })).toEqual([[BLACK], [BLACK]])
    expect(greyMoves({ ...rest, 12: [BLACK], 14: [RED, PALE, YELLOW] })).toEqual([[PALE], [PALE]])
    // 同一摞里隔着参赛骆驼：下面那只驮着人，上面那只没有
    expect(greyMoves({ ...rest, 12: [BLACK, RED, YELLOW, PALE] })).toEqual([[BLACK], [BLACK]])
    // 直接叠着：不管上面那只驮没驮人，都动上面那只
    expect(greyMoves({ ...rest, 12: [BLACK, PALE], 9: [RED, YELLOW] })).toEqual([[PALE], [PALE]])
    expect(greyMoves({ ...rest, 12: [PALE, BLACK, RED], 9: [YELLOW] })).toEqual([[BLACK], [BLACK]])
    // 都没驮、都驮着、压在参赛骆驼上面：看颜色
    expect(greyMoves({ ...rest, 12: [BLACK], 14: [PALE], 9: [RED, YELLOW] })).toEqual([[BLACK], [PALE]])
    expect(greyMoves({ ...rest, 12: [BLACK, RED], 14: [PALE, YELLOW] })).toEqual([[BLACK], [PALE]])
    expect(greyMoves({ ...rest, 12: [BLACK, RED, PALE, YELLOW] })).toEqual([[BLACK], [PALE]])
    expect(greyMoves({ ...rest, 12: [RED, BLACK], 14: [YELLOW, PALE] })).toEqual([[BLACK], [PALE]])
  })
  it('灰骰子每赛段只出黑白其中一只，仍然是掷满 5 颗结束', () => {
    let s = table(2, { 1: [RED, YELLOW, GREEN, BLUE, WHITE], 16: [BLACK], 15: [PALE] }, {}, true)
    for (let i = 0; i < 4; i++) s = go(s, { type: 'roll' }, i * 77 + 5).state
    expect([s.leg, s.dice.length, diceLeft(s).length]).toEqual([1, 4, 2])
    expect(s.dice.filter((d) => d.camel >= BLACK).length).toBeLessThanOrEqual(1)
    s = go(s, { type: 'roll' }, 9).state
    expect([s.leg, s.dice.length]).toEqual([2, 0])
  })
})

describe('骆驼大赛：押注票与赛段结算', () => {
  it('票按 5 / 3 / 2 从大到小拿，拿光就不能再拿', () => {
    let s = table(2, SPREAD)
    for (const value of [5, 3, 2]) { expect(nextTicket(s, WHITE)).toBe(value); s = go(s, { type: 'bet', camel: WHITE }).state }
    expect(s.players.map((p) => p.bets.map((b) => b.value))).toEqual([[5, 2], [3]])
    expect(why(s, { type: 'bet', camel: WHITE })).toContain('拿光')
    expect(nextTicket(s, RED)).toBe(5)
  })
  it('带疯狂骆驼时每色四张 5 / 3 / 2 / 2，同一个人可以拿走两张 2；AI 也会去拿第四张', () => {
    let s = table(2, { 1: [RED], 2: [YELLOW], 3: [GREEN], 4: [BLUE], 12: [WHITE], 15: [BLACK], 16: [PALE] }, {}, true)
    for (const value of [5, 3, 2]) { expect(nextTicket(s, WHITE)).toBe(value); s = go(s, { type: 'bet', camel: WHITE }).state }
    // 剩一张 2 元票，白骆驼几乎必定第一，比摇骰子的 1 枚划算（终局牌都用完了，不会改去押终局）
    const spent = { ...s, finals: { win: [0, 1].flatMap((seat) => RACERS.map((camel) => ({ seat, camel, delta: null }))), lose: [] } }
    for (const level of ['normal', 'hard'] as const) expect(engine.ai(engine.view!(spent, s.turn), s.turn, level, rngFrom(3))).toEqual({ type: 'bet', camel: WHITE })
    s = go(go(s, { type: 'roll' }).state, { type: 'bet', camel: WHITE }).state
    expect(s.players.map((p) => p.bets.map((b) => b.value))).toEqual([[5, 2, 2], [3]])
    expect(why(s, { type: 'bet', camel: WHITE })).toContain('拿光')
  })
  it('押中第一得票面，押中第二每张得 1，其余每张扣 1；然后全部收回，从下家开始', () => {
    expect([5, 3, 2].map((value) => ticketDelta({ camel: WHITE, value }, WHITE, BLUE))).toEqual([5, 3, 2])
    expect([5, 3, 2].map((value) => ticketDelta({ camel: BLUE, value }, WHITE, BLUE))).toEqual([1, 1, 1])
    expect([5, 3, 2].map((value) => ticketDelta({ camel: RED, value }, WHITE, BLUE))).toEqual([-1, -1, -1])
    const s = table(3, SPREAD, { dice: only(RED), turn: 1, tiles: [{ at: 12, kind: 1 }, null, null] })
    s.players[0]!.bets = [{ camel: WHITE, value: 5 }, { camel: RED, value: 5 }]
    s.players[1]!.bets = [{ camel: BLUE, value: 5 }, { camel: WHITE, value: 3 }]
    s.players[2]!.bets = [{ camel: GREEN, value: 5 }, { camel: GREEN, value: 3 }]
    const { state, events } = go(s, { type: 'roll' })
    expect(coins(state)).toEqual([3 + 5 - 1, 3 + 1 + 1 + 3, 3 - 2])
    expect([state.leg, state.turn, state.dice, state.tiles]).toEqual([2, 2, [], [null, null, null]])
    expect(state.players.every((p) => !p.bets.length)).toBe(true)
    expect(state.last).toMatchObject({ leg: 1, first: WHITE, second: BLUE, coins: coins(state) })
    expect(types(events).slice(2)).toEqual(['leg', ...Array(6).fill('ticket'), 'reset'])
    balanced(state)
  })
  it('金币不低于 0，先收后付，免掉的部分记进调整项', () => {
    const s = table(2, SPREAD, { dice: only(RED), turn: 1 })
    s.players[0]!.coins = 1
    s.players[0]!.ledger.leg = -2
    s.players[0]!.bets = [{ camel: RED, value: 5 }, { camel: GREEN, value: 5 }, { camel: YELLOW, value: 5 }]
    const a = go(s, { type: 'roll' }).state
    expect([a.players[0]!.coins, a.players[0]!.ledger.waived]).toEqual([0, 2])
    balanced(a)
    s.players[0]!.bets.push({ camel: BLUE, value: 5 }, { camel: WHITE, value: 5 })
    const b = go(s, { type: 'roll' }).state
    expect([b.players[0]!.coins, b.players[0]!.ledger.waived]).toEqual([4, 0])
  })
})

describe('骆驼大赛：地形板', () => {
  it('不能放第 1 格、有骆驼的格子、别人的板子上或旁边', () => {
    const s = table(3, SPREAD, { tiles: [null, { at: 12, kind: 1 }, null] })
    expect(why(s, { type: 'tile', at: 1, kind: 1 })).toContain('第 1 格')
    expect(why({ ...s, track: lay({ 5: [...RACERS] }) }, { type: 'tile', at: 1, kind: 1 })).toContain('第 1 格')
    expect(why(s, { type: 'tile', at: 3, kind: 1 })).toContain('有骆驼')
    expect(why(s, { type: 'tile', at: 12, kind: -1 })).toContain('已经有')
    for (const at of [11, 13]) expect(why(s, { type: 'tile', at, kind: 1 })).toContain('紧挨着')
    for (const at of [2, 10, 14, 16]) expect(why(s, { type: 'tile', at, kind: -1 })).toBeNull()
  })
  it('自己的板子可以挪到旁边，也可以原地翻面，但不能原样不动', () => {
    const s = table(2, SPREAD, { tiles: [{ at: 12, kind: 1 }, null] })
    expect(go(s, { type: 'tile', at: 13, kind: 1 }).state.tiles[0]).toEqual({ at: 13, kind: 1 })
    expect(go(s, { type: 'tile', at: 12, kind: -1 }).state.tiles[0]).toEqual({ at: 12, kind: -1 })
    expect(why(s, { type: 'tile', at: 12, kind: 1 })).toContain('一样')
  })
  it('连着一整圈都只动地形板后必须做别的，比赛不会原地打转', () => {
    let s = table(2, SPREAD)
    s = go(s, { type: 'tile', at: 12, kind: 1 }).state
    s = go(s, { type: 'tile', at: 15, kind: 1 }).state
    expect(why(s, { type: 'tile', at: 12, kind: -1 })).toContain('一圈')
    s = go(s, { type: 'bet', camel: RED }).state
    expect(why(s, { type: 'tile', at: 15, kind: -1 })).toBeNull()
  })
})

describe('骆驼大赛：终局', () => {
  it('押对的按先后得 8 / 5 / 3 / 2 / 1，之后都是 1；押错扣 1', () => {
    const bets = (...camels: number[]): FinalBet[] => camels.map((camel, seat) => ({ seat, camel, delta: null }))
    expect(finalDeltas(bets(RED, BLUE, RED, RED, RED, WHITE, RED, RED, RED), RED)).toEqual([8, -1, 5, 3, 2, -1, 1, 1, 1])
    expect(finalDeltas([], RED)).toEqual([])
  })
  it('有骆驼越线立即结束：先结赛段再翻终局押注，不再开新赛段', () => {
    const s = table(3, { 1: [RED], 3: [YELLOW], 14: [GREEN], 15: [BLUE, WHITE] }, { tiles: [null, null, { at: 10, kind: 1 }] })
    s.players[0]!.bets = [{ camel: WHITE, value: 5 }]
    s.players[1]!.bets = [{ camel: BLUE, value: 5 }, { camel: GREEN, value: 5 }]
    s.finals = { win: [{ seat: 1, camel: BLUE, delta: null }, { seat: 0, camel: WHITE, delta: null }, { seat: 2, camel: WHITE, delta: null }], lose: [{ seat: 2, camel: RED, delta: null }] }
    const { state, events } = roll(s, BLUE, 2)
    expect(state.track[FINISH]).toEqual([BLUE, WHITE])
    expect(coins(state)).toEqual([3 + 1 + 5 + 8, 3 + 1 - 1 - 1, 3 + 5 + 8])
    expect([state.over, state.leg, engine.active(state)]).toEqual([true, 1, []])
    const order = types(events)
    expect(order).toEqual(['roll', 'walk', 'leg', 'ticket', 'ticket', 'ticket', 'finish', 'reveal', 'reveal', 'reveal', 'reveal'])
    expect(engine.result(state)).toMatchObject({ winners: [0], scores: [17, 2, 16] })
    expect(engine.result(state)!.reason).toContain('白骆驼夺冠，红骆驼垫底')
    expect(state.finals.win.map((b) => b.delta)).toEqual([-1, 8, 5])
    expect(why(state, { type: 'roll' }, 0)).toBe('对局已经结束')
    balanced(state)
  })
  it('靠绿洲多走的一格也能越线；第 16 格本身还没到终点', () => {
    const map = { 1: [RED], 3: [YELLOW], 4: [GREEN], 5: [BLUE], 14: [WHITE] }
    expect(roll(table(2, map), WHITE, 2).state.over).toBe(false)
    expect(roll(table(2, map), WHITE, 3).state.over).toBe(true)
    expect(roll(table(2, map, { tiles: [null, { at: 16, kind: 1 }] }), WHITE, 2).state).toMatchObject({ over: true, players: [{ coins: 4 }, { coins: 4 }] })
  })
  it('疯狂骆驼逆行越过终点线，比赛也立即结束，被背过线的参赛骆驼算最落后', () => {
    const map = { 1: [GREEN], 2: [BLACK, RED, YELLOW], 7: [BLUE], 9: [WHITE], 15: [PALE] }
    expect(roll(table(2, map, {}, true), BLACK, 1).state).toMatchObject({ over: false })
    const s = table(2, map, {}, true)
    s.finals = { win: [{ seat: 1, camel: WHITE, delta: null }], lose: [{ seat: 0, camel: GREEN, delta: null }, { seat: 1, camel: RED, delta: null }] }
    const { state, events } = roll(s, BLACK, 3)
    expect(state.track[0]).toEqual([BLACK, RED, YELLOW])
    expect(ranking(state.track)).toEqual([WHITE, BLUE, GREEN, YELLOW, RED])
    expect([state.over, engine.active(state)]).toEqual([true, []])
    expect(types(events)).toEqual(['roll', 'walk', 'leg', 'finish', 'reveal', 'reveal', 'reveal'])
    expect(coins(state)).toEqual([3 + 1 - 1, 3 + 8 + 8])
    expect(engine.result(state)!.reason).toContain('白骆驼夺冠，红骆驼垫底')
    balanced(state)
  })
  it('终局押注两堆合起来先收后付：没有金币的人押错的先翻开，也不会少扣', () => {
    const s = table(2, { 1: [RED], 3: [YELLOW], 5: [GREEN], 7: [BLUE], 16: [WHITE] }, { turn: 1 })
    s.players[0]!.coins = 0
    s.players[0]!.ledger.leg = -3
    s.finals = { win: [{ seat: 0, camel: BLUE, delta: null }], lose: [{ seat: 0, camel: YELLOW, delta: null }, { seat: 0, camel: RED, delta: null }] }
    const { state, events } = roll(s, WHITE, 1)
    expect([state.players[0]!.coins, state.players[0]!.ledger.waived]).toEqual([8 - 2, 0])
    expect(events.filter((e) => e.type === 'reveal').map((e) => e.coins)).toEqual([0, 0, 6])
    balanced(state)
    // 收入不够扣的部分仍然免掉
    s.finals.lose.pop()
    const poor = roll(s, WHITE, 1).state
    expect([poor.players[0]!.coins, poor.players[0]!.ledger.waived]).toEqual([0, 2])
    balanced(poor)
  })
  it('每种颜色整局只能押一次，冠军堆和垫底堆合起来算', () => {
    let s = table(2, SPREAD)
    s = go(s, { type: 'final', camel: RED, pile: 'win' }).state
    s = go(s, { type: 'final', camel: RED, pile: 'lose' }).state
    expect(why(s, { type: 'final', camel: RED, pile: 'lose' })).toContain('押过')
    expect(finalHand(s, 0)).toEqual([YELLOW, GREEN, BLUE, WHITE])
    expect(why(s, { type: 'final', camel: YELLOW, pile: 'win' })).toBeNull()
  })
  it('金币相同并列获胜', () => {
    const s = table(3, { 1: [RED], 3: [YELLOW], 5: [GREEN], 7: [BLUE], 16: [WHITE] })
    s.players[1]!.coins = 4
    s.players[1]!.ledger.pyramid = 1
    expect(engine.result(roll(s, WHITE, 1).state)).toMatchObject({ winners: [0, 1], scores: [4, 4, 3] })
  })
})

describe('骆驼大赛：隐藏信息与格式', () => {
  it('终局押注的颜色只有本人看得到，张数和先后公开；结束后全部亮出', () => {
    let s = table(3, SPREAD)
    const events: GameEvent[] = []
    for (const [camel, pile] of [[RED, 'win'], [BLUE, 'win'], [GREEN, 'lose']] as const) { const out = go(s, { type: 'final', camel, pile }); s = out.state; events.push(...out.events) }
    for (const seat of [0, 1, 2, null]) {
      const v = engine.view!(s, seat)
      expect(v.finals.win.map((b) => b.seat)).toEqual([0, 1])
      for (const b of [...v.finals.win, ...v.finals.lose]) expect(b.camel === null).toBe(b.seat !== seat)
      for (const e of engine.viewEvents!(events, seat, s)) expect(e.camel === null).toBe(e.seat !== seat)
      // 除了 finals 之外也不能从别处推出颜色
      const hidden = { ...s, finals: { win: s.finals.win.map((b) => (b.seat === seat ? b : { ...b, camel: WHITE })), lose: s.finals.lose.map((b) => (b.seat === seat ? b : { ...b, camel: WHITE })) } }
      expect(JSON.stringify(engine.view!(hidden, seat))).toBe(JSON.stringify(v))
    }
    expect(engine.view!({ ...s, over: true }, null).finals.win[0]!.camel).toBe(RED)
  })
  it('任意畸形动作都返回原因，不抛错', () => {
    const s = table(2, SPREAD)
    const junk = [null, undefined, 0, 'roll', [], {}, { type: 'x' }, { type: null }, { type: 'bet' }, { type: 'bet', camel: 1.5 }, { type: 'bet', camel: -1 }, { type: 'bet', camel: BLACK }, { type: 'bet', camel: '1' }, { type: 'bet', camel: [1] },
      { type: 'tile' }, { type: 'tile', at: 2 }, { type: 'tile', at: 0, kind: 1 }, { type: 'tile', at: 17, kind: 1 }, { type: 'tile', at: 2.5, kind: 1 }, { type: 'tile', at: 2, kind: 0 }, { type: 'tile', at: '2', kind: 1 }, { type: 'tile', at: NaN, kind: 1 },
      { type: 'final' }, { type: 'final', camel: 0 }, { type: 'final', camel: 0, pile: 'constructor' }, { type: 'final', camel: null, pile: 'win' }, { type: 'final', camel: 5, pile: 'win' }]
    for (const a of junk) expect(typeof why(s, a), JSON.stringify(a)).toBe('string')
    expect(why(s, { type: 'roll' }, 1)).toBe('还没轮到你')
  })
})

/** 规则书上灰骰子的两条例外，照原文另写一遍，拿来对照 */
function greyCamel(track: number[][], color: number) {
  const other = color === BLACK ? PALE : BLACK, above = (c: number) => { const pile = track[spaceOf(track, c)]!; return pile.slice(pile.indexOf(c) + 1) }
  if (above(BLACK)[0] === PALE) return PALE
  if (above(PALE)[0] === BLACK) return BLACK
  const carries = (c: number) => above(c).some((x) => x < BLACK)
  return carries(color) || !carries(other) ? color : other
}
/** 用规则引擎随机掷完一个赛段，统计第一、第二和落脚次数 */
function sample(s: CamelState, rounds: number, seed: number) {
  const rng = rngFrom(seed), first = Array(5).fill(0), second = Array(5).fill(0), hits = Array(FINISH + 1).fill(0)
  for (let i = 0; i < rounds; i++) {
    let track = s.track
    const bag = diceLeft(s)
    for (let n = 5 - s.dice.length; n > 0 && !crossed(track); n--) {
      const die = bag.splice(Math.floor(rng() * bag.length), 1)[0]!
      const move = advance(track, s.tiles, die === BLACK ? greyCamel(track, rng() < 0.5 ? PALE : BLACK) : die, 1 + Math.floor(rng() * 3))
      if (move.stop) hits[move.stop] += 1 / rounds
      track = move.track
    }
    const order = ranking(track)
    first[order[0]!] += 1 / rounds
    second[order[1]!] += 1 / rounds
  }
  return { first, second, hits }
}
const near = (a: number[], b: number[], gap: number) => a.forEach((v, i) => expect(Math.abs(v - b[i]!), `第 ${i} 项 ${v} 与 ${b[i]}`).toBeLessThan(gap))
const POSITIONS: Array<[string, CamelState]> = [
  ['开局散开', table(2, SPREAD)],
  ['叠在一起还有地形板', table(3, { 4: [RED, YELLOW, GREEN], 5: [BLUE, WHITE] }, { tiles: [{ at: 6, kind: -1 }, { at: 8, kind: 1 }, null] })],
  ['只剩两颗骰子', table(2, { 4: [RED, YELLOW], 6: [GREEN, BLUE, WHITE] }, { dice: only(RED, GREEN) })],
  ['随时可能冲线', table(2, { 11: [RED], 13: [YELLOW, GREEN], 14: [BLUE, WHITE] }, { tiles: [{ at: 16, kind: 1 }, null] })],
  ['疯狂骆驼', table(2, { 4: [RED, BLACK, YELLOW], 6: [GREEN, PALE], 7: [BLUE], 3: [WHITE] }, { tiles: [{ at: 9, kind: -1 }, { at: 2, kind: 1 }] }, true)],
  ['两只疯狂骆驼直接叠着', table(2, { 3: [RED, YELLOW], 5: [GREEN, BLUE], 6: [WHITE], 7: [BLACK, PALE] }, { dice: only(WHITE, BLUE) }, true)],
  ['只有一只疯狂骆驼驮着人', table(2, { 5: [GREEN], 7: [BLACK, RED], 6: [PALE], 8: [WHITE, BLUE], 4: [YELLOW] }, { tiles: [{ at: 3, kind: -1 }, null] }, true)],
  ['疯狂骆驼随时可能逆行冲线', table(2, { 1: [YELLOW], 2: [BLACK, RED], 3: [WHITE, PALE], 6: [GREEN], 7: [BLUE] }, {}, true)],
]

describe('骆驼大赛：概率推算', () => {
  for (const [name, s] of POSITIONS) it(`枚举与蒙特卡洛一致：${name}`, () => {
    const odds = legOdds(s), mc = sample(s, 40000, 99)
    for (const list of [odds.first, odds.second]) expect(list.reduce((a, b) => a + b)).toBeCloseTo(1, 9)
    near(odds.first, mc.first, 0.012)
    near(odds.second, mc.second, 0.012)
    near(odds.hits, mc.hits, 0.025)
  })
  it('按下一颗骰子拆开再合起来，和整体概率一致', () => {
    for (const [, s] of POSITIONS) {
      const whole = legOdds(s), parts = legBranches(s)
      expect(parts.reduce((n, b) => n + b.p, 0)).toBeCloseTo(1, 9)
      RACERS.forEach((c) => {
        expect(parts.reduce((n, b) => n + b.p * b.first[c]!, 0)).toBeCloseTo(whole.first[c]!, 9)
        expect(parts.reduce((n, b) => n + b.p * b.second[c]!, 0)).toBeCloseTo(whole.second[c]!, 9)
      })
    }
  })
  it('快速走子与规则引擎逐步相同', () => {
    const rng = rngFrom(4242)
    for (let i = 0; i < 3000; i++) {
      let track = start(engine, 2, { crazy: true }, i).state.track
      const cell = encode(track)
      for (let n = 0; n < 12 && !crossed(track); n++) {
        const empty = Array.from({ length: SPACES - 1 }, (_, k) => k + 2).filter((at) => !track[at]!.length)
        const tile: Tile | null = rng() < 0.7 ? { at: empty[Math.floor(rng() * empty.length)]!, kind: rng() < 0.5 ? 1 : -1 } : null
        const kinds = Array(FINISH + 1).fill(0)
        if (tile) kinds[tile.at] = tile.kind
        const camel = Math.floor(rng() * 7), value = 1 + Math.floor(rng() * 3)
        track = advance(track, [tile], camel, value).track
        hop(cell, camel, value, kinds)
        if (track[FINISH]!.length) break
        expect([...cell]).toEqual([...encode(track)])
      }
    }
  })
  it('引擎实际摇出来的结果和推算一致：灰骰子的例外两边用的是同一条', () => {
    const s = table(2, { 5: [GREEN], 7: [BLACK, RED], 6: [PALE], 8: [WHITE, BLUE], 4: [YELLOW] }, {}, true), rng = rngFrom(77), rounds = 20000
    const lead = Array(5).fill(0), odds = legOdds(s)
    for (let i = 0; i < rounds; i++) {
      let now = s
      while (now.leg === 1 && !now.over) now = engine.reduce(now, now.turn, { type: 'roll' }, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      lead[now.last!.first] += 1 / rounds
    }
    near(odds.first, lead, 0.015)
  })
  it('整场模拟和引擎实际跑完一致', () => {
    const s = table(2, { 9: [GREEN, WHITE], 12: [PALE, BLACK, RED], 11: [YELLOW], 13: [BLUE] }, {}, true), rng = rngFrom(78), rounds = 6000
    const win = Array(5).fill(0), lose = Array(5).fill(0), odds = raceOdds(s, 40000, rngFrom(5))
    for (let i = 0; i < rounds; i++) {
      let now = s
      while (!now.over) now = engine.reduce(now, now.turn, { type: 'roll' }, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      const order = ranking(now.track)
      win[order[0]!] += 1 / rounds
      lose[order[4]!] += 1 / rounds
    }
    near(odds.win, win, 0.025)
    near(odds.lose, lose, 0.025)
  })
  it('整场模拟：遥遥领先的夺冠概率接近 1，落在最后的最可能垫底', () => {
    const race = raceOdds(table(2, { 1: [RED], 4: [YELLOW], 5: [GREEN], 6: [BLUE], 16: [WHITE] }), 1000, rngFrom(3))
    expect(race.win[WHITE]).toBeGreaterThan(0.97)
    expect(race.lose[RED]).toBeGreaterThan(0.6)
    expect(race.win.reduce((a, b) => a + b)).toBeCloseTo(1, 9)
  })
  it('一张票的期望按票面、第二名和扣分加权', () => {
    expect(ticketValue({ first: [0.5], second: [0.3] }, 0, 5)).toBeCloseTo(2.5 + 0.3 - 0.2, 9)
  })
})

describe('骆驼大赛：复盘视角', () => {
  it('别人的终局押注不说押的是哪只骆驼，也不高亮它；自己的和公开的动作照常说', () => {
    const s = table(3, SPREAD), action: CamelAction = { type: 'final', camel: WHITE, pile: 'win' }
    expect(explain(s, 0, action).text).toContain('白骆驼')
    const hidden = explain(engine.view!(s, 1), 0, action, 1), all = JSON.stringify(hidden)
    expect(hidden.text).toContain('冠军')
    expect(all).not.toMatch(/白骆驼|data-hand|\d+%/)
    expect(JSON.stringify(explain(engine.view!(s, 1), 0, { ...action, camel: RED }, 1))).toBe(all)
    expect(explain(engine.view!(s, 1), 0, { type: 'bet', camel: WHITE }, 1).text).toContain('白骆驼')
  })
})

describe('骆驼大赛：自对弈', () => {
  const text = (value: unknown) => expect(JSON.stringify(value)).not.toMatch(/undefined|NaN|null/)
  for (const level of ['easy', 'normal', 'hard'] as const) it(`${level}：2–8 人打到结束，账目对得上`, () => {
    for (const n of [2, 3, 4, 5, 6, 7, 8]) {
      const finals = [...playToEnd(engine, n, { seeds: level === 'hard' ? 1 : 3, difficulty: level, check: balanced }), ...(level === 'hard' && ![2, 5, 8].includes(n) ? [] : playToEnd(engine, n, { seeds: 1, seedFrom: 40, difficulty: level, options: { crazy: true }, check: balanced }))]
      for (const s of finals) {
        const { scores, winners } = engine.result(s)!
        expect(winners).toEqual(scores!.flatMap((v, i) => (v === Math.max(...scores!) ? [i] : [])))
        const rows = game.summarize(s).breakdown
        scores!.forEach((score, seat) => expect(rows.reduce((sum, r) => sum + r.values[seat]!, 0)).toBe(score))
      }
    }
  })
  it('解说覆盖每一种动作，完整局面和脱敏局面都不出错', () => {
    const kinds = new Set<string>()
    for (const options of [{ crazy: false }, { crazy: true }]) for (let seed = 1; seed <= 3; seed++) {
      const rng = rngFrom(seed)
      let s = engine.init(seats(4), seed, options, 0)
      while (!engine.result(s)) {
        const seat = s.turn, action = engine.ai(engine.view!(s, seat), seat, seed % 2 ? 'easy' : 'normal', rng)
        kinds.add(action.type)
        for (const view of [s, engine.view!(s, seat), engine.view!(s, null)]) { const e = explain(view, seat, action); text(e); expect(e.text.length).toBeGreaterThan(3); expect(e.why).toBeTruthy() }
        s = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    expect([...kinds].sort()).toEqual(['bet', 'final', 'roll', 'tile'])
  })
  it('大师明显强于轻松与普通', () => {
    expect(duel(['hard', 'easy'], 16)).toBeGreaterThanOrEqual(14)
    expect(duel(['normal', 'easy'], 16)).toBeGreaterThanOrEqual(13)
    expect(duel(['hard', 'normal'], 40)).toBeGreaterThanOrEqual(25)
  })
  it('大师单步不超过 300 毫秒', () => {
    for (const crazy of [false, true]) for (const n of [2, 8]) {
      const { state } = start(engine, n, { crazy }, 5)
      state.players[state.turn]!.bets = [{ camel: RED, value: 5 }]
      engine.ai(state, state.turn, 'hard', rngFrom(1))
      const fresh = { ...state, track: start(engine, n, { crazy }, 6).state.track }, begin = performance.now()
      engine.ai(fresh, fresh.turn, 'hard', rngFrom(2))
      expect(performance.now() - begin).toBeLessThan(300)
    }
  })
})

/** 双人对战若干局，轮换座位，返回第一位的胜场 */
function duel(levels: [Difficulty, Difficulty], games: number): number {
  let wins = 0
  for (let g = 1; g <= games; g++) {
    const rng = rngFrom(g * 31337), me = g % 2
    let s = engine.init(seats(2), g, engine.defaultOptions, 0)
    while (!engine.result(s)) {
      const action = engine.ai(engine.view!(s, s.turn), s.turn, s.turn === me ? levels[0] : levels[1], rng)
      s = engine.reduce(s, s.turn, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
    }
    if (engine.result(s)!.winners.includes(me)) wins++
  }
  return wins
}

/** 把界面摆出来，正等着别人走；改 s 就换成别的时候 */
function bench(state: CamelState, over: object = {}) {
  const s = shallowReactive({ mode: 'local', state, players: state.players.map((_, seat) => ({ seat, id: `p${seat}`, name: `P${seat}`, kind: seat ? 'ai' : 'human', connected: true, avatar: null })), mySeat: 0, active: [1], isMyTurn: false, busy: false, result: null as object | null, dispatch() {}, onEvents: () => () => {}, ...over })
  const app = createApp({ render: () => h(View, { session: s as never, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  return { s, count: async (selector: string) => { await nextTick(); return document.querySelectorAll(selector).length }, close: () => { app.unmount(); document.body.replaceChildren() } }
}
describe('等别人走的时候', () => {
  const dozing = () => [...document.querySelectorAll('.nod')].map((e) => Number(e.closest<HTMLElement>('[data-camel]')?.dataset.camel))
  it('驮得最多的那一头打瞌睡，只有一头；轮到自己、结束、复盘、安静档都睁着眼站好', async () => {
    const t = bench(table(3, { 2: [RED], 4: [GREEN, YELLOW, BLUE], 7: [WHITE] }))
    expect(await t.count('.nod')).toBe(1)
    expect(dozing()).toEqual([GREEN])
    for (const [name, on, off] of [
      ['轮到自己', () => { t.s.isMyTurn = true }, () => { t.s.isMyTurn = false }],
      ['对局结束', () => { t.s.result = { winners: [0] } }, () => { t.s.result = null }],
      ['复盘', () => { t.s.mode = 'replay' }, () => { t.s.mode = 'local' }],
      ['安静档', () => setLively('quiet'), () => setLively('normal')],
    ] as const) {
      on(); expect(await t.count('.nod'), name).toBe(0)
      off(); expect(await t.count('.nod'), `${name}之后`).toBe(1)
    }
    t.close()
  })
  it('都没叠起来时挑走得最慢的；疯骆驼垫在下面也不睡', async () => {
    const t = bench(table(3, SPREAD))
    await t.count('.nod')
    expect(dozing()).toEqual([RED])
    t.close()
    const wild = bench(table(3, { 3: [YELLOW], 5: [BLACK, GREEN, BLUE], 7: [WHITE, RED], 14: [PALE] }, {}, true))
    await wild.count('.nod')
    expect(dozing()).toEqual([WHITE])
    wild.close()
  })
})
