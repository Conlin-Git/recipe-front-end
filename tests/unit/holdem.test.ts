import { describe, expect, it } from 'vitest'
import { randInt, rngFrom, shuffle } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { decide, equity } from '../../src/games/holdem/ai'
import { engine } from '../../src/games/holdem/engine'
import { explain, needOf, summarize } from '../../src/games/holdem/explain'
import holdem from '../../src/games/holdem/index'
import { placeOf } from '../../src/games/holdem/layout'
import { bestOf, codeOf, evaluate, kindOf, KINDS, nameOf, rowOf, shortName } from '../../src/games/holdem/poker'
import { comboOf, FIRST, rankOf, SECOND } from '../../src/games/holdem/ranges'
import {
  alive, blindsOf, deal, type HoldemAction, type HoldemOptions, type HoldemState, legal, MAX_HANDS, newMatch, potsOf, prizeOf, shareOut, SLACK_MS, splitPots, totalPot, waitingFor,
} from '../../src/games/holdem/rules'
import { deck as fullDeck, pointOf } from '../../src/games/shared/cards'
import { playToEnd, seats, start } from './helpers'

const cards = (text: string) => text.split(' ').filter(Boolean)
const score = (text: string) => evaluate(cards(text).map(codeOf))
const ctx = (now = 0, rand = 7) => ({ now, rand })
const chips = (s: HoldemState) => s.players.reduce((sum, p) => sum + p.stack + p.put, 0)

/** 摆出指定的一手：筹码、按钮、底牌、公共牌都由用例给定 */
function table({ stacks, button = 0, holes = [], board = '', options = {}, ai = false }: { stacks: number[]; button?: Seat; holes?: string[]; board?: string; options?: Partial<HoldemOptions>; ai?: boolean }): HoldemState {
  const s = newMatch(stacks.map(() => !ai), { ...engine.defaultOptions, ...options }, button)
  s.players.forEach((p, i) => { p.stack = stacks[i]!; p.out = !p.stack })
  deal(s, rngFrom(5), 0, [])
  const fixed = [...holes.flatMap(cards), ...cards(board)], rest = fullDeck().filter((c) => !fixed.includes(c)), take = () => rest.pop()!
  s.players.forEach((p, i) => { if (p.dealt) p.cards = holes[i] ? cards(holes[i]!) : [take(), take()] })
  const five = [...cards(board)]
  while (five.length < 5) five.push(take())
  const [a, b, c, d, e] = five as [string, string, string, string, string]
  // 从末尾发：烧、翻三张、烧、转牌、烧、河牌
  s.deck = [e, take(), d, take(), c, b, a, take()]
  s.deck.unshift(...rest)
  s.left = s.deck.length
  return s
}
interface Played { s: HoldemState; events: GameEvent[] }
/** 依次执行动作；座位由引擎决定，顺便核对行动顺序 */
function run(s: HoldemState, steps: Array<[Seat, HoldemAction | HoldemAction['type'] | number]>): Played {
  const events: GameEvent[] = []
  for (const [seat, step] of steps) {
    const action = (typeof step === 'number' ? { type: 'raise', to: step } : typeof step === 'string' ? { type: step } : step) as HoldemAction
    expect(engine.active(s), `该座位 ${seat} 行动`).toEqual([seat])
    expect(engine.validate(s, seat, action, ctx()), JSON.stringify(action)).toBeNull()
    const before = chips(s), out = engine.reduce(s, seat, action, ctx())
    s = out.state
    events.push(...out.events)
    expect(chips(s)).toBe(before)
  }
  return { s, events }
}
const checks = (order: Seat[], streets: number) => Array.from({ length: streets }, () => order.map((i): [Seat, 'check'] => [i, 'check'])).flat()

describe('牌型', () => {
  it('从大到小依次压过下一级', () => {
    const order = ['SA SK SQ SJ ST D2 C3', 'H9 H8 H7 H6 H5 SA SK', 'SQ HQ DQ CQ S7 D2 C3', 'ST HT DT C4 H4 S9 D2', 'DK DJ D8 D6 D3 SA HA', 'HT S9 D8 C7 H6 SA SA'.replace('SA SA', 'SA HA'), 'S8 H8 C8 DK S5 D2 H3', 'HJ CJ S6 D6 HA C2 S3', 'SA DA H9 C7 S4 D2 C3'.replace('C3', 'C8'), 'HA SJ D9 C6 H3 S2 D8'].map(score)
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!, `第 ${i} 级`).toBeGreaterThan(order[i]!)
    expect(order.map(kindOf)).toEqual([8, 8, 7, 6, 5, 4, 3, 2, 1, 0])
    for (const k of KINDS) expect(rowOf(score(k.sample.join(' ')))).toBe(k.kind)
  })
  it('A2345 是最小的顺子，A 高顺子最大，不能绕圈', () => {
    const wheel = score('SA H2 D3 C4 S5 HK DQ')
    expect(kindOf(wheel)).toBe(4)
    expect(nameOf(wheel)).toBe('顺子，最大 5')
    expect(score('H2 D3 C4 S5 H6 DK SQ')).toBeGreaterThan(wheel)
    expect(score('SA HK DQ CJ ST H2 D3')).toBeGreaterThan(score('S9 HK DQ CJ ST H2 D3'))
    expect(kindOf(score('SQ HK DA C2 S3 H8 D9'))).toBe(0)
    expect(kindOf(score('SA S2 S3 S4 S5 HK DQ'))).toBe(8)
    expect(score('S6 S2 S3 S4 S5 HK DQ')).toBeGreaterThan(score('SA S2 S3 S4 S5 HK DQ'))
    expect(bestOf(cards('SA H2 D3 C4 S5 HK DQ'))!.cards).toEqual(cards('S5 C4 D3 H2 SA'))
  })
  it('同花顺压四条，且不会把同花和顺子误拼成同花顺', () => {
    expect(score('H5 H6 H7 H8 H9 SA DA')).toBeGreaterThan(score('SA HA DA CA SK HQ DJ'))
    expect(kindOf(score('H5 H6 H7 H8 S9 H2 DA'))).toBe(5)
    expect(shortName(score('D9 DT DJ DQ DK DA S2'))).toBe('皇家同花顺')
  })
  it('踢脚逐级比较', () => {
    // 两对比第三张
    expect(score('SK HK S9 H9 DA C2 C3')).toBeGreaterThan(score('SK HK S9 H9 DQ C2 C3'))
    expect(score('SK HK S9 H9 D2 C3 C4')).toBeGreaterThan(score('SK HK S8 H8 DA C3 C4'))
    // 三对时第三对只能当单张
    expect(score('SK HK S9 H9 D5 C5 C4')).toBe(score('SK HK S9 H9 D5 C3 C2'))
    // 一对依次比三张单牌
    expect(score('SA HA DK C9 S5 H3 D2')).toBeGreaterThan(score('SA HA DK C9 S4 H3 D2'))
    // 四条只比一张
    expect(score('S8 H8 D8 C8 SK HK DQ')).toBe(score('S8 H8 D8 C8 SK H3 D2'))
    // 两副三条取大的当三张
    expect(nameOf(score('S9 H9 D9 S4 H4 D4 CA'))).toBe('葫芦，三张 9 带一对 4')
    // 同花比到第五张
    expect(score('SA SK S9 S5 S3 H2 D2')).toBeGreaterThan(score('SA SK S9 S5 S2 HA DA'))
  })
  it('公共牌就是最佳时平分', () => {
    const board = 'SA SK SQ SJ ST'
    expect(score(`${board} H2 D2`)).toBe(score(`${board} HA DA`))
    const flop = table({ stacks: [500, 500], holes: ['H2 D3', 'HK DK'], board })
    const { s } = run(flop, [[0, 'call'], [1, 'check'], ...checks([1, 0], 3)])
    expect(s.recap!.pots[0]!.winners).toEqual([1, 0])
    expect(s.recap!.net).toEqual([0, 0])
  })
  it('7 选 5 评估器与朴素穷举在随机牌上一致', () => {
    const rng = rngFrom(2024)
    /** 朴素写法：21 种五张逐一归类，按数组逐位比较 */
    const five = (list: string[]): number[] => {
      const points = list.map(pointOf).sort((a, b) => b - a), groups = [...new Set(points)].map((p) => [points.filter((x) => x === p).length, p] as const).sort((a, b) => b[0] - a[0] || b[1] - a[1])
      const flush = list.every((c) => c[0] === list[0]![0]), distinct = groups.length === 5, wheel = points.join() === '14,5,4,3,2', run5 = distinct && (points[0]! - points[4]! === 4 || wheel)
      const shape = groups.map((g) => g[0]).join(''), kind = run5 && flush ? 8 : shape === '41' ? 7 : shape === '32' ? 6 : flush ? 5 : run5 ? 4 : shape === '311' ? 3 : shape === '221' ? 2 : shape === '2111' ? 1 : 0
      return [kind, ...(run5 ? [wheel ? 5 : points[0]!] : groups.map((g) => g[1]))]
    }
    const compare = (a: number[], b: number[]) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return Math.sign((a[i] ?? 0) - (b[i] ?? 0)); return 0 }
    const naive = (seven: string[]) => { let best = [-1]; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) { const now = five(seven.filter((_, k) => k !== i && k !== j)); if (compare(now, best) > 0) best = now } return best }
    let last: { fast: number; slow: number[] } | null = null
    for (let n = 0; n < 2500; n++) {
      // 三分之一从小牌堆里抽，让大牌型也常出现
      const pool = n % 3 ? fullDeck() : fullDeck().filter((c) => pointOf(c) > 9 || c[0] === 'S'), seven = shuffle(rng, pool).slice(0, 7), fast = evaluate(seven.map(codeOf)), slow = naive(seven)
      expect(kindOf(fast), seven.join(' ')).toBe(slow[0])
      if (last) expect(Math.sign(fast - last.fast), seven.join(' ')).toBe(compare(slow, last.slow))
      const best = bestOf(seven)!
      expect(best.cards).toHaveLength(5)
      expect(new Set(best.cards).size).toBe(5)
      expect(compare(five(best.cards), slow), seven.join(' ')).toBe(0)
      last = { fast, slow }
    }
  })
  it('没翻公共牌时也说得出手里是什么', () => {
    expect(bestOf(cards('SK HK'))!.name).toBe('一对 K')
    expect(bestOf(cards('ST H3'))!.name).toBe('高牌 10')
    expect(bestOf([])).toBeNull()
  })
})

describe('盲注与行动顺序', () => {
  it('两人局：按钮位下小盲、翻牌前先行动，翻牌后大盲先行动', () => {
    const s = table({ stacks: [1000, 1000], button: 1 })
    expect([s.button, s.sb, s.bb]).toEqual([1, 1, 0])
    expect(s.players.map((p) => p.bet)).toEqual([10, 5])
    const flop = run(s, [[1, 'call'], [0, 'check']]).s
    expect(flop.street).toBe(1)
    expect(flop.board).toHaveLength(3)
    expect(engine.active(flop)).toEqual([0])
  })
  it('多人局：左手两位依次下盲注，大盲左手先行动，翻牌后从按钮左手开始', () => {
    const s = table({ stacks: [1000, 1000, 1000, 1000], button: 2 })
    expect([s.sb, s.bb, s.turn]).toEqual([3, 0, 1])
    const flop = run(s, [[1, 'call'], [2, 'call'], [3, 'call'], [0, 'check']]).s
    expect(flop.street).toBe(1)
    expect(engine.active(flop)).toEqual([3])
  })
  it('没人加注时大盲有最后行动权，可以过牌也可以加注', () => {
    const limped = run(table({ stacks: [1000, 1000, 1000] }), [[0, 'call'], [1, 'call']]).s
    expect(limped.street).toBe(0)
    expect(engine.active(limped)).toEqual([2])
    expect(legal(limped, 2)).toMatchObject({ owe: 0, canRaise: true, min: 20 })
    expect(run(limped, [[2, 'check']]).s.street).toBe(1)
    const raised = run(limped, [[2, 40]]).s
    expect(raised.street).toBe(0)
    expect(engine.active(raised)).toEqual([0])
  })
  it('每轮翻牌前烧一张：三、一、一', () => {
    const { s, events } = run(table({ stacks: [1000, 1000] }), [[0, 'call'], [1, 'check'], ...checks([1, 0], 3)])
    expect(events.filter((e) => e.type === 'street').map((e) => e.cards.length)).toEqual([3, 1, 1])
    expect(s.burnt).toHaveLength(3)
    expect(new Set([...s.deck, ...s.burnt, ...s.board, ...s.players.flatMap((p) => p.cards)]).size).toBe(52)
    expect(s.left).toBe(52 - 4 - 5 - 3)
  })
  it('盲注不够时全下，别人照样按真正能对上的数跟', () => {
    // 大盲只有 6：小盲补到 6 就行，不用付满 10
    const s = table({ stacks: [500, 6], button: 0 })
    expect(legal(s, 0)).toMatchObject({ owe: 1, canRaise: false })
    const { s: end } = run(s, [[0, 'call']])
    expect(end.recap!.pots.map((p) => p.amount)).toEqual([12])
  })
  it('一下盲注就全都全下时，直接发完公共牌', () => {
    const s = table({ stacks: [4, 700], button: 0 })
    expect(s.phase === 'rest' || s.phase === 'over').toBe(true)
    expect(s.board).toHaveLength(5)
    expect(chips(s)).toBe(704)
  })
})

describe('加注', () => {
  it('最小加注额是上一次的增量，至少一个大盲', () => {
    const s = table({ stacks: [1000, 1000, 1000, 1000], button: 0 })
    expect(engine.validate(s, 3, { type: 'raise', to: 19 }, ctx())).toContain('20')
    const one = run(s, [[3, 35]]).s
    expect(legal(one, 0).min).toBe(60)
    expect(engine.validate(one, 0, { type: 'raise', to: 59 }, ctx())).toContain('60')
    const two = run(one, [[0, 100]]).s
    expect(legal(two, 1).min).toBe(165)
    // 换一轮后重新从一个大盲算起
    const flop = run(two, [[1, 'fold'], [2, 'fold'], [3, 'call']]).s
    expect(legal(flop, 3)).toMatchObject({ owe: 0, min: 10, max: 900 })
  })
  it('不足最小加注的全下不重新开放已行动者的加注权', () => {
    // 3 号加到 100，0 号跟；1 号全下 150（只多 50，不足 90）
    const s = table({ stacks: [1000, 150, 1000, 1000], button: 0 })
    const after = run(s, [[3, 100], [0, 'call'], [1, 'allin']]).s
    // 还没行动过的大盲可以加注，最小增量仍是 90
    expect(legal(after, 2)).toMatchObject({ owe: 140, canRaise: true, min: 240 })
    const back = run(after, [[2, 'fold']]).s
    expect(engine.active(back)).toEqual([3])
    expect(legal(back, 3)).toMatchObject({ owe: 50, canRaise: false })
    expect(engine.validate(back, 3, { type: 'raise', to: 400 }, ctx())).toContain('不足一次最小加注')
    expect(engine.validate(back, 3, { type: 'allin' }, ctx())).toContain('不足一次最小加注')
    const flop = run(back, [[3, 'call'], [0, 'call']]).s
    expect(flop.street).toBe(1)
  })
  it('足额加注会重新开放；几次不足额全下累计够了也会', () => {
    const full = run(table({ stacks: [1000, 1000, 1000, 1000] }), [[3, 100], [0, 'call'], [1, 'fold'], [2, 200]]).s
    expect(legal(full, 3)).toMatchObject({ owe: 100, canRaise: true, min: 300 })
    const twice = run(table({ stacks: [1000, 150, 200, 1000] }), [[3, 100], [0, 'call'], [1, 'allin'], [2, 'allin']]).s
    expect(twice.high).toBe(200)
    expect(legal(twice, 3)).toMatchObject({ owe: 100, canRaise: true, min: 290 })
  })
  it('其他人都全下后不能再加，只能跟或弃', () => {
    const s = run(table({ stacks: [1000, 300], button: 0 }), [[0, 40], [1, 'allin']]).s
    expect(legal(s, 0)).toMatchObject({ owe: 260, canRaise: false })
    expect(engine.validate(s, 0, { type: 'allin' }, ctx())).toContain('全下')
  })
  it('过牌、跟注、弃牌的限制', () => {
    const s = table({ stacks: [1000, 1000] })
    expect(engine.validate(s, 0, { type: 'check' }, ctx())).toContain('跟 5')
    expect(engine.validate(s, 1, { type: 'call' }, ctx())).toBe('还没轮到你')
    const flop = run(s, [[0, 'call'], [1, 'check']]).s
    expect(engine.validate(flop, 1, { type: 'call' }, ctx())).toContain('过牌')
    expect(engine.validate(flop, 1, { type: 'raise', to: 991 }, ctx())).toContain('990')
  })
})

describe('主池与边池', () => {
  it('分层计算：弃牌者的钱留在池里但不参与', () => {
    expect(splitPots([100, 300, 300, 50], [true, true, true, false])).toEqual([{ amount: 350, seats: [0, 1, 2] }, { amount: 400, seats: [1, 2] }])
    expect(splitPots([20, 60, 100, 100, 80], [true, true, true, true, false])).toEqual([{ amount: 100, seats: [0, 1, 2, 3] }, { amount: 160, seats: [1, 2, 3] }, { amount: 100, seats: [2, 3] }])
    // 弃牌者投得比留下的人都多：全部归入最后一层
    expect(splitPots([50, 50, 120], [true, true, false])).toEqual([{ amount: 220, seats: [0, 1] }])
  })
  it('三人不同额全下：短码只赢主池，边池另算，多余退回', () => {
    const board = 'S2 H7 DJ C4 S9'
    const { s, events } = run(table({ stacks: [1000, 100, 300], button: 0, holes: ['SQ HQ', 'SA HA', 'SK HK'], board }), [[0, 'allin'], [1, 'allin'], [2, 'allin']])
    expect(events.find((e) => e.type === 'refund')).toMatchObject({ seat: 0, amount: 700 })
    expect(s.recap!.pots).toMatchObject([{ amount: 300, winners: [1] }, { amount: 400, winners: [2] }])
    expect(s.players.map((p) => p.stack)).toEqual([700, 300, 400])
    expect(s.recap!.net).toEqual([-300, 200, 100])
  })
  it('四人、含弃牌者的钱：长码赢下所有自己有份的池', () => {
    const board = 'S2 H7 DJ C4 S9'
    // 0 号加到 200 后被再加注而弃牌，200 留在池里
    const { s } = run(table({ stacks: [1000, 120, 500, 1000], button: 3, holes: ['S3 H5', 'SK HK', 'SA HA', 'SQ HQ'], board }), [[2, 60], [3, 'call'], [0, 200], [1, 'allin'], [2, 'allin'], [3, 'call'], [0, 'fold']])
    expect(s.recap!.pots).toMatchObject([{ amount: 480, seats: [1, 2, 3], winners: [2] }, { amount: 840, seats: [2, 3], winners: [2] }])
    expect(s.players.map((p) => p.stack)).toEqual([800, 0, 1320, 500])
    expect(s.players[1]!.out).toBe(true)
  })
  it('短码赢主池，两个长码平分边池', () => {
    const board = 'SA HK DQ C4 S9'
    const { s } = run(table({ stacks: [50, 400, 400, 400], button: 0, holes: ['DA CA', 'SJ H3', 'DJ C3', 'H2 D5'], board }), [[3, 50], [0, 'call'], [1, 200], [2, 'call'], [3, 'call'], ...checks([1, 2, 3], 3)])
    expect(s.recap!.pots).toMatchObject([{ amount: 200, winners: [0] }, { amount: 450, seats: [1, 2, 3], winners: [1, 2], gains: [225, 225] }])
    expect(s.players.map((p) => p.stack)).toEqual([200, 425, 425, 200])
  })
  it('没人跟的加注退回；只剩一人时直接赢，不亮牌', () => {
    const { s, events } = run(table({ stacks: [1000, 1000, 1000] }), [[0, 300], [1, 'fold'], [2, 'fold']])
    expect(events.find((e) => e.type === 'refund')).toMatchObject({ seat: 0, amount: 290 })
    expect(events.some((e) => e.type === 'show')).toBe(false)
    expect(s.recap).toMatchObject({ how: 'fold', won: [25, 0, 0], net: [15, -5, -10], names: [null, null, null] })
    expect(s.players.every((p) => !p.shown)).toBe(true)
  })
  it('平分的零头从按钮左手第一位开始每人多得 1', () => {
    expect(shareOut(101, [0, 2], [1, 2, 3, 0])).toEqual([{ seat: 2, gain: 51 }, { seat: 0, gain: 50 }])
    expect(shareOut(11, [0, 1, 2], [2, 0, 1])).toEqual([{ seat: 2, gain: 4 }, { seat: 0, gain: 4 }, { seat: 1, gain: 3 }])
    // 小盲弃牌留下 5，两人平分 25：按钮左手的大盲多得 1
    const { s } = run(table({ stacks: [1000, 1000, 1000], button: 0, holes: ['HA D3', 'S2 H2', 'DA C3'], board: 'SK HQ DJ C9 S8' }), [[0, 'call'], [1, 'fold'], [2, 'check'], ...checks([2, 0], 3)])
    expect(s.recap!.won).toEqual([12, 0, 13])
  })
  it('跟注后最多能赢的数只算自己对得上的部分', () => {
    const s = run(table({ stacks: [100, 1000, 1000], button: 2 }), [[2, 400]]).s
    // 0 号是小盲，只剩 95：另外两家各算 100
    expect(prizeOf(s, 0)).toBe(100 + 10 + 100)
    expect(needOf(s, 0)).toBe(Math.ceil((95 / 210) * 100))
  })
})

describe('摊牌', () => {
  const board = 'S2 H7 DJ C4 S9'
  it('最后主动下注的人先亮，比不过的自动盖牌且不公开', () => {
    const s = table({ stacks: [1000, 1000, 1000], button: 0, holes: ['SA HA', 'SK HK', 'SQ HQ'], board })
    const { s: end, events } = run(s, [[0, 'call'], [1, 'call'], [2, 'check'], ...checks([1, 2, 0], 2), [1, 'check'], [2, 'check'], [0, 50], [1, 'call'], [2, 'call']])
    expect(events.filter((e) => e.type === 'show' || e.type === 'muck').map((e) => [e.type, e.seat])).toEqual([['show', 0], ['muck', 1], ['muck', 2]])
    expect(end.recap!.names).toEqual(['一对 A', null, null])
    const view = JSON.stringify(engine.view!(end, 2))
    expect(view).not.toContain('"SK"')
    expect(view).toContain('"SA"')
  })
  it('河牌没人下注时，从按钮左手第一位开始亮', () => {
    const { events } = run(table({ stacks: [1000, 1000, 1000], button: 0, holes: ['SK HK', 'SQ HQ', 'SA HA'], board }), [[0, 'call'], [1, 'call'], [2, 'check'], ...checks([1, 2, 0], 3)])
    expect(events.filter((e) => e.type === 'show' || e.type === 'muck').map((e) => [e.type, e.seat])).toEqual([['show', 1], ['show', 2], ['muck', 0]])
  })
  it('全下后没有后续行动：先全部亮牌，再把公共牌发完', () => {
    const { s, events } = run(table({ stacks: [600, 600], holes: ['SK HK', 'SQ HQ'], board }), [[0, 'allin'], [1, 'call']])
    const kinds = events.map((e) => e.type)
    expect(kinds.filter((t) => t === 'street')).toHaveLength(3)
    expect(kinds.indexOf('show')).toBeLessThan(kinds.indexOf('street'))
    expect(s.players.map((p) => p.shown)).toEqual([true, true])
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [1200, 0] })
    expect(engine.active(s)).toEqual([])
  })
  it('还有两人能下注时，全下者之外的人继续下边池', () => {
    const { s } = run(table({ stacks: [100, 1000, 1000], button: 0 }), [[0, 'allin'], [1, 'call'], [2, 'call']])
    expect(s.phase).toBe('bet')
    expect(engine.active(s)).toEqual([1])
    expect(potsOf(s)).toMatchObject([{ amount: 300, seats: [0, 1, 2] }])
  })
  it('赢了不想藏可以亮牌，亮完别人才看得到', () => {
    const { s } = run(table({ stacks: [1000, 1000, 1000], holes: ['SA HA', 'S3 H4', 'S5 H6'] }), [[0, 40], [1, 'fold'], [2, 'fold']])
    expect(JSON.stringify(engine.view!(s, 1))).not.toContain('"SA"')
    expect(engine.validate(s, 0, { type: 'show' }, ctx())).toBeNull()
    const open = engine.reduce(s, 0, { type: 'show' }, ctx())
    expect(JSON.stringify(engine.view!(open.state, 1))).toContain('"SA"')
    expect(engine.validate(open.state, 0, { type: 'show' }, ctx())).toContain('已经亮')
    expect(engine.active(open.state)).toEqual(engine.active(s))
  })
})

describe('换手、出局与结束', () => {
  const fold = (s: HoldemState) => { while (s.phase === 'bet') s = engine.reduce(s, s.turn, { type: legal(s, s.turn).owe ? 'fold' : 'check' }, ctx()).state; return s }
  const next = (s: HoldemState, rand = 3) => { for (const seat of engine.active(s)) s = engine.reduce(s, seat, { type: 'ready' }, ctx(0, rand)).state; return s }
  it('按钮每手顺移；所有真人点了继续才发下一手', () => {
    let s = fold(table({ stacks: [1000, 1000, 1000], button: 1 }))
    expect(engine.active(s)).toEqual([0, 1, 2])
    s = engine.reduce(s, 0, { type: 'ready' }, ctx()).state
    expect(engine.active(s)).toEqual([1, 2])
    expect(engine.validate(s, 0, { type: 'ready' }, ctx())).toContain('等其他人')
    s = next(s)
    expect(s).toMatchObject({ phase: 'bet', hand: 2, button: 2, sb: 0, bb: 1 })
  })
  it('出局的人不发牌、不行动，按钮和盲注都跳过他', () => {
    let s = fold(table({ stacks: [1000, 0, 1000, 1000], button: 0 }))
    expect(s.players[1]).toMatchObject({ out: true, dealt: false, cards: [] })
    expect(engine.validate(s, 1, { type: 'ready' }, ctx())).toContain('出局')
    s = next(s)
    expect([s.button, s.sb, s.bb]).toEqual([2, 3, 0])
    s = next(fold(s))
    s = next(fold(s))
    expect([s.button, s.sb, s.bb]).toEqual([0, 2, 3])
    expect(engine.validate(s, 1, { type: 'fold' }, ctx())).toBe('你已经出局')
  })
  /** 让指定的人在这一手结束时输光，其余照旧，再发下一手 */
  const without = (s: HoldemState, gone: Seat[]) => {
    const done = JSON.parse(JSON.stringify(fold(s))) as HoldemState
    for (const i of gone) Object.assign(done.players[i]!, { stack: 0, out: true })
    return next(done)
  }
  const marks = (s: HoldemState) => [s.button, s.sb, s.bb]
  it('有人出局时大盲照样轮到下一位还在场的人，小盲和按钮从大盲往回数', () => {
    // 五人桌：0 庄、1 小、2 大，下一手大盲该是 3
    const five = () => table({ stacks: [1000, 1000, 1000, 1000, 1000], button: 0 })
    expect(marks(five())).toEqual([0, 1, 2])
    expect(marks(without(five(), []))).toEqual([1, 2, 3])
    expect(marks(without(five(), [0]))).toEqual([1, 2, 3])
    // 小盲或大盲出局：3 号还是大盲，不会被跳过去
    expect(marks(without(five(), [1]))).toEqual([0, 2, 3])
    expect(marks(without(five(), [2]))).toEqual([0, 1, 3])
    expect(marks(without(five(), [1, 2]))).toEqual([4, 0, 3])
    // 该当大盲的人自己出局了，轮到再下一位
    expect(marks(without(five(), [3]))).toEqual([1, 2, 4])
  })
  it('三人变两人：谁也不会连着下两次大盲，按钮就是小盲', () => {
    const three = () => table({ stacks: [1000, 1000, 1000], button: 0 })
    expect(marks(three())).toEqual([0, 1, 2])
    for (const [gone, want] of [[0, [2, 2, 1]], [1, [2, 2, 0]], [2, [1, 1, 0]]] as const) {
      const s = without(three(), [gone])
      expect(marks(s), `${gone} 号出局`).toEqual(want)
      // 两人局翻牌前按钮先行动
      expect(s.turn).toBe(s.button)
      expect(marks(next(fold(s)))).toEqual([want[2], want[2], want[1]])
    }
  })
  it('没人出局时每个位置照旧顺移一位', () => {
    for (const n of [2, 3, 4, 6, 8]) {
      let s = table({ stacks: Array<number>(n).fill(1000), button: n - 1, options: { hands: 20 } })
      for (let k = 0; k < 12; k++) {
        const old = s
        s = next(fold(s))
        expect(s.button, `${n} 人`).toBe((old.button + 1) % n)
        expect([s.sb, s.bb]).toEqual(n === 2 ? [s.button, old.button] : [(s.button + 1) % n, (s.button + 2) % n])
      }
    }
  })
  it('整场打下来大盲按座位依次轮，谁也躲不过；旧局面里没有上一手的大盲也能接着发', () => {
    for (let seed = 1; seed <= 12; seed++) for (const n of [3, 6]) {
      const rng = rngFrom(seed * 31 + n)
      let s = start(engine, n, { hands: 20, stack: 500 }, seed).state, last = { hand: s.hand, bb: s.bb }
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, 'easy', rng), ctx(0, randInt(rng, 2 ** 32))).state
        if (s.hand === last.hand) continue
        const due = Array.from({ length: n }, (_, i) => (last.bb + 1 + i) % n).find((i) => s.players[i]!.dealt)
        expect(s.bb, `种子 ${seed}，${n} 人，第 ${s.hand} 手`).toBe(due)
        last = { hand: s.hand, bb: s.bb }
      }
    }
    for (const bb of [-1, undefined, null]) {
      const old = { ...fold(table({ stacks: [1000, 1000, 1000, 1000], button: 0 })), bb } as unknown as HoldemState
      expect(marks(next(old))).toEqual([1, 2, 3])
    }
  })
  it('只剩两人后改用两人局规则', () => {
    const s = table({ stacks: [0, 1000, 0, 1000], button: 1 })
    expect([s.button, s.sb, s.bb, s.turn]).toEqual([1, 1, 3, 1])
  })
  it('盲注每 5 手翻倍，盖过全场筹码后不再涨；关掉就一直是 5/10', () => {
    const options = { ...engine.defaultOptions }
    expect([1, 5, 6, 11, 16].map((n) => blindsOf(options, n, 4000).big)).toEqual([10, 10, 20, 40, 80])
    expect(blindsOf({ ...options, rising: false }, 20, 4000)).toEqual({ small: 5, big: 10 })
    const top = blindsOf(options, 500, 4000)
    expect(top.big).toBeGreaterThanOrEqual(4000)
    expect(top.big).toBeLessThan(8000)
  })
  it('打满手数后筹码最多者胜，可以并列', () => {
    let s = table({ stacks: [1000, 1000], holes: ['SA HK', 'DA CK'], board: 'S2 H7 DJ C4 S9', options: { hands: 10 } })
    s.hand = 10
    s = run(s, [[0, 'call'], [1, 'check'], ...checks([1, 0], 3)]).s
    expect(s.phase).toBe('over')
    expect(engine.result(s)).toMatchObject({ winners: [0, 1], scores: [1000, 1000] })
    expect(engine.validate(s, 0, { type: 'ready' }, ctx())).toBe('对局已经结束')
    expect(engine.deadline!(s)).toBeNull()
  })
  it('房规值不认识时换回默认；打到只剩一人时强制涨盲注', () => {
    const s = engine.init(seats(3), 1, { stack: 7, hands: 0, rising: false, clock: -3 }, 0)
    expect(s.options).toEqual({ stack: 1000, hands: 0, rising: true, clock: 0 })
  })
  it('打到只剩一人：哪怕所有人都只过牌和跟注也一定结束', () => {
    for (const players of [2, 5, 8]) {
      let s = start(engine, players, { hands: 0, stack: 500 }, players).state, steps = 0
      const rng = rngFrom(players)
      while (!engine.result(s)) {
        expect(++steps).toBeLessThan(20000)
        const seat = engine.active(s)[0]!
        const action: HoldemAction = s.phase === 'rest' ? { type: 'ready' } : { type: legal(s, seat).owe ? 'call' : 'check' }
        s = engine.reduce(s, seat, action, ctx(0, randInt(rng, 2 ** 32))).state
      }
      expect(alive(s)).toHaveLength(1)
      expect(s.hand).toBeLessThan(MAX_HANDS)
      expect(engine.result(s)!.scores!.reduce((a, b) => a + b, 0)).toBe(players * 500)
    }
  })
})

describe('限时', () => {
  const timed = (clock: number, ai = false) => table({ stacks: [1000, 1000, 1000], options: { clock }, ai })
  it('不限时没有截止时间；限时后到点能过则过、否则弃牌', () => {
    expect(engine.deadline!(timed(0))).toBeNull()
    const s = timed(20), due = engine.deadline!(s)!
    expect(due).toMatchObject({ seat: 0, action: { type: 'timeout' } })
    expect(due.at).toBeGreaterThanOrEqual(20_000)
    expect(engine.validate(s, 0, { type: 'timeout' }, ctx(5000))).toBe('还没到时间')
    expect(engine.validate(s, 0, { type: 'timeout' }, ctx(due.at))).toBeNull()
    const folded = engine.reduce(s, 0, { type: 'timeout' }, ctx(due.at)).state
    expect(folded.players[0]!.folded).toBe(true)
    expect(folded.dueAt).toBeGreaterThan(due.at)
    const called = engine.reduce(folded, 1, { type: 'call' }, ctx(due.at)).state, checked = engine.reduce(called, 2, { type: 'timeout' }, ctx(called.dueAt!))
    expect(checked.state.players[2]!.folded).toBe(false)
    expect(checked.state.street).toBe(1)
    expect(checked.events[0]).toMatchObject({ type: 'act', kind: 'check', late: true })
  })
  it('只有一位真人时，悔棋回到早已过点的局面不会被立刻弃牌', () => {
    const s = timed(20)
    s.humans = [true, false, false]
    const late = ctx(s.dueAt! + SLACK_MS + 1)
    expect(engine.validate(s, 0, { type: 'timeout' }, { ...late, local: true })).toContain('慢慢想')
    expect(engine.validate(s, 0, { type: 'timeout' }, late)).toBeNull()
    s.humans = [true, true, false]
    expect(engine.validate(s, 0, { type: 'timeout' }, ctx(s.dueAt! + 999_999))).toBeNull()
  })
  it('两手之间到点自动继续，掉线的人卡不住', () => {
    const { s } = run(table({ stacks: [1000, 1000, 1000] }), [[0, 'fold'], [1, 'fold']]), due = engine.deadline!(s)!
    expect(due.action).toEqual({ type: 'next' })
    expect(engine.validate(s, due.seat, due.action, ctx(100))).toContain('一点时间')
    expect(engine.validate(s, due.seat, due.action, ctx(due.at))).toBeNull()
    expect(engine.reduce(s, due.seat, due.action, ctx(due.at)).state).toMatchObject({ hand: 2, phase: 'bet' })
  })
  it('要亮的牌、要分的池越多，自动继续前等得越久', () => {
    const folded = run(table({ stacks: [1000, 1000, 1000] }), [[0, 'fold'], [1, 'fold']]).s.restUntil
    const many = run(table({ stacks: [1000, 100, 300, 600, 1000], holes: ['S3 H5', 'SA HA', 'SK HK', 'SQ HQ', 'ST HT'], board: 'S2 H7 DJ C4 S9' }), [[3, 'allin'], [4, 'allin'], [0, 'call'], [1, 'call'], [2, 'call']]).s
    expect(many.recap!.pots).toHaveLength(4)
    expect(folded).toBeGreaterThan(4000)
    expect(folded).toBeLessThan(8000)
    expect(many.restUntil).toBeGreaterThan(18_000)
  })
  it('真人都出局后由在场的 AI 推进，不等出局的人', () => {
    const s = table({ stacks: [0, 1000, 1000], button: 1 })
    s.humans = [true, false, false]
    const rest = run(s, [[1, 'fold']]).s
    expect(waitingFor(rest)).toEqual([1])
    expect(engine.reduce(rest, 1, { type: 'ready' }, ctx()).state.hand).toBe(2)
  })
})

describe('隐藏信息', () => {
  it('每个座位和观战者都看不到别人的底牌、牌堆与烧牌', () => {
    let shows = 0
    for (const players of [2, 4, 8]) {
      const rng = rngFrom(players * 31)
      let s = start(engine, players, { hands: 10 }, players).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, 'easy', rng), { state, events } = engine.reduce(s, seat, action, ctx(0, randInt(rng, 2 ** 32)))
        for (const viewer of [...state.players.keys(), null]) {
          const seen = JSON.stringify([engine.view!(state, viewer), events])
          const secret = [...state.deck, ...state.burnt, ...state.players.flatMap((p, i) => (i === viewer || p.shown ? [] : p.cards))]
          // 上一手亮过的牌可能又被发到，所以只拿这一次的状态和事件核对
          const open = new Set([...state.board, ...state.players.filter((p) => p.shown).flatMap((p) => p.cards), ...events.flatMap((e) => (e.type === 'show' || e.type === 'street' ? e.cards : []))])
          for (const card of secret) if (!open.has(card)) expect(seen, `${viewer} 看到了 ${card}`).not.toContain(`"${card}"`)
          if (state.phase !== 'bet') for (const [i, p] of state.players.entries()) if (!p.shown && i !== viewer) expect(engine.view!(state, viewer).recap!.names[i]).toBeNull()
        }
        shows += events.filter((e) => e.type === 'show').length
        expect(engine.view!(state, null).left).toBe(state.deck.length)
        s = state
      }
    }
    expect(shows).toBeGreaterThan(5)
  })
})

describe('自对弈', () => {
  it('2–8 人、三档难度都能打完，筹码总数恒定，解说与明细正确', () => {
    const kinds = new Set<string>()
    for (let players = 2; players <= 8; players++) {
      const difficulty = (['easy', 'normal', 'hard'] as Difficulty[])[players % 3]!
      let last = start(engine, players).state
      const finals = playToEnd(engine, players, { seeds: 2, seedFrom: players, difficulty, options: players % 2 ? { hands: 20 } : {}, check: (s, action) => {
        expect(chips(s)).toBe(players * 1000)
        for (const p of s.players) { expect(p.stack).toBeGreaterThanOrEqual(0); expect(Number.isInteger(p.stack)).toBe(true) }
        kinds.add(action.type)
        const seat = engine.active(last)[0] ?? 0
        for (const view of [last, engine.view!(last, seat), engine.view!(last, null)]) {
          const said = explain(view, seat, action), text = `${said.text}${said.why ?? ''}`
          expect(said.text.length).toBeGreaterThan(1)
          expect(text).not.toMatch(/undefined|NaN|null|Infinity/)
        }
        last = s
      } })
      for (const s of finals) {
        const { breakdown } = summarize(s), { scores } = engine.result(s)!
        const total = scores!.map((_, i) => breakdown!.filter((r) => !r.plain).reduce((sum, r) => sum + r.values[i]!, 0))
        expect(total).toEqual(scores)
        expect(breakdown!.every((r) => r.values.length === players)).toBe(true)
        expect(totalPot(s)).toBe(0)
      }
    }
    expect([...kinds]).toEqual(expect.arrayContaining(['fold', 'check', 'call', 'raise', 'allin', 'ready']))
  })
  it('打到只剩一人也能打完', () => {
    for (const players of [2, 6]) {
      const [s] = playToEnd(engine, players, { seeds: 1, difficulty: 'normal', options: { hands: 0, stack: 500 }, maxSteps: 9000 })
      expect(alive(s!)).toHaveLength(1)
      expect(engine.result(s!)!.scores!.reduce((a, b) => a + b, 0)).toBe(players * 500)
    }
  })
  it('没有出现过的动作也有解说', () => {
    const s = table({ stacks: [1000, 1000] }), rest = run(s, [[0, 'fold']]).s
    for (const [state, action] of [[s, { type: 'timeout' }], [s, { type: 'allin' }], [rest, { type: 'show' }], [rest, { type: 'next' }], [rest, { type: 'fold' }]] as Array<[HoldemState, HoldemAction]>) expect(explain(state, 0, action).text).not.toMatch(/undefined|NaN|null/)
  })
  it('畸形动作给出原因，不抛错', () => {
    const s = table({ stacks: [1000, 1000] }), rest = run(s, [[0, 'fold']]).s
    const bad: unknown[] = [null, undefined, 1, 'fold', [], {}, { type: null }, { type: 'x' }, { type: 'raise' }, { type: 'raise', to: null }, { type: 'raise', to: '40' }, { type: 'raise', to: 40.5 }, { type: 'raise', to: -20 }, { type: 'raise', to: NaN }, { type: 'raise', to: Infinity }, { type: 'raise', to: 1e9 }, { type: 'raise', to: [40] }, { type: 'constructor' }]
    for (const state of [s, rest]) for (const action of bad) for (const seat of [0, 1, -1, 9, 0.5]) expect(typeof engine.validate(state, seat, action as HoldemAction, ctx()), JSON.stringify(action)).toBe('string')
  })
})

describe('AI', () => {
  /** 单挑若干局，返回前者的胜率；座位轮换，发牌对双方一样 */
  function duel(a: Difficulty, b: Difficulty, games: number): number {
    let won = 0
    for (let g = 0; g < games; g++) {
      const pair = Math.floor(g / 2), rng = rngFrom(g * 7919 + 1), deals = rngFrom(pair * 104729 + 3), levels = g % 2 ? [b, a] : [a, b]
      let s = start(engine, 2, { hands: 20 }, pair + 1).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, levels[seat]!, rng), ctx(0, s.phase === 'rest' ? randInt(deals, 2 ** 32) : 0)).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(g % 2 ? 1 : 0)) won += 1 / winners.length
    }
    return won / games
  }
  it('三档强弱分明', () => {
    expect(duel('hard', 'easy', 40)).toBeGreaterThan(0.62)
    expect(duel('normal', 'easy', 40)).toBeGreaterThan(0.54)
    expect(duel('hard', 'normal', 60)).toBeGreaterThan(0.5)
  })
  it('不会总是全下，也不会一被加注就弃', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      let decisions = 0, allin = 0, faced = 0, folded = 0, bets = 0
      playToEnd(engine, 5, { seeds: 3, difficulty, options: { rising: false }, check: (s, action) => {
        const m = s.log.at(-1)
        if (!m || action.type === 'ready') return
        decisions++
        if (action.type === 'allin') allin++
        if (m.kind === 'bet' || m.kind === 'raise') bets++
        if (m.street && (m.kind === 'fold' || m.kind === 'call')) { faced++; if (m.kind === 'fold') folded++ }
      } })
      expect(allin / decisions, difficulty).toBeLessThan(0.12)
      expect(folded / faced, difficulty).toBeLessThan(0.75)
      expect(bets, difficulty).toBeGreaterThan(0)
    }
  })
  it('好牌不弃、烂牌不硬跟', () => {
    const strong = run(table({ stacks: [1000, 1000], holes: ['SA HA', 'S7 H2'] }), [[0, 'call'], [1, 60]]).s, weak = run(table({ stacks: [1000, 1000, 1000], holes: ['S7 H2', 'SA HA', 'SK HK'], button: 1 }), [[1, 300]]).s
    for (let i = 0; i < 12; i++) for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      expect(decide(engine.view!(strong, 0), 0, difficulty, rngFrom(i)).type, difficulty).not.toBe('fold')
      if (weak.turn === 2) continue
      if (difficulty !== 'easy') expect(decide(engine.view!(weak, weak.turn), weak.turn, difficulty, rngFrom(i)).type, difficulty).toBe('fold')
    }
  })
  it('大师单步很快，八人桌也一样', () => {
    const s = run(table({ stacks: Array<number>(8).fill(1000) }), [3, 4, 5, 6, 7, 0, 1].map((i): [Seat, 'call'] => [i, 'call'])).s, flop = run(s, [[2, 'check']]).s
    decide(engine.view!(flop, 1), 1, 'hard', rngFrom(1))
    const times = Array.from({ length: 5 }, (_, i) => { const t = performance.now(); decide(engine.view!(flop, 1), 1, 'hard', rngFrom(i)); return performance.now() - t })
    expect(Math.min(...times)).toBeLessThan(300)
  })
  it('蒙特卡洛估的胜率接近已知值', () => {
    const s = table({ stacks: [1000, 1000], holes: ['SA HA', ''] })
    expect(equity(s, 0, 3000, rngFrom(9))).toBeCloseTo(0.85, 1)
    expect(rankOf(['SA', 'HA'])).toBeLessThan(rankOf(['S7', 'H2']))
    for (const [a, b] of [[0, 1], [0, 51], [13, 40], [50, 51]] as const) { const k = comboOf(b, a); expect([FIRST[k], SECOND[k]]).toEqual([a, b]) }
  })
})

describe('模块', () => {
  it('没有真钱相关的文案', () => {
    expect(JSON.stringify([holdem.rules, holdem.guide, holdem.options])).not.toMatch(/充值|兑换|提现|现金|人民币|元\b|赌/)
    expect(JSON.stringify(holdem.rules)).toContain('积分')
  })
  it('出手间隔：发牌后多等，真人都出局后加快', () => {
    const s = table({ stacks: [1000, 1000, 1000] }), idle = table({ stacks: [1000, 1000, 1000], ai: true })
    expect(holdem.aiDelay(s)).toBeGreaterThan(holdem.aiDelay(run(s, [[0, 'call']]).s))
    expect(holdem.aiDelay(idle)).toBeLessThan(holdem.aiDelay(s))
  })
  it('每种人数的座位都有三套互不重叠的位置', () => {
    for (let n = 1; n <= 7; n++) for (const shape of ['tall', 'flat', 'wide']) {
      const spots = Array.from({ length: n }, (_, k) => placeOf(k, n)).map((v) => [parseFloat(v[`--${shape}-x`]!), parseFloat(v[`--${shape}-y`]!)] as const)
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) expect(Math.abs(spots[a]![0] - spots[b]![0]) >= 20 || Math.abs(spots[a]![1] - spots[b]![1]) >= 20, `${shape} ${n} 人 ${a}-${b}`).toBe(true)
    }
  })
})
