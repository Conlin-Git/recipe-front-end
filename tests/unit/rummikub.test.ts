import { describe, expect, it } from 'vitest'
import { rngFrom, shuffle } from '../../src/games/core/rng'
import type { Difficulty, Seat } from '../../src/games/core/types'
import { think } from '../../src/games/rummikub/ai'
import { engine, settle } from '../../src/games/rummikub/engine'
import { explain, summarize } from '../../src/games/rummikub/explain'
import module from '../../src/games/rummikub/index'
import { indexInRack, indexInSet, layRack, layTable } from '../../src/games/rummikub/layout'
import { arrange, isJoker, numOf, openingPoints, playedTiles, readSet, type RummiAction, type RummiOptions, type RummiState, splitOverlap, sumPips, takeFrom, tileOf, TILES, totalsOf } from '../../src/games/rummikub/rules'
import { readySets, solve } from '../../src/games/rummikub/solver'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 0 }
const J1 = 104, J2 = 105
/** 'r5' 红 5、'b12' 蓝 12、'k1' 黑 1、'o3' 橙 3；结尾加 ' 表示第二副；J、Q 是两张百搭 */
const t = (code: string) => (code === 'J' ? J1 : code === 'Q' ? J2 : tileOf('rbko'.indexOf(code[0]!), Number.parseInt(code.slice(1), 10), code.endsWith("'") ? 1 : 0))
const T = (codes: string) => (codes ? codes.split(' ').map(t) : [])
const good = (codes: string) => { const set = readSet(T(codes)); return set.ok ? set : null }
const why = (codes: string) => { const set = readSet(T(codes)); return set.ok ? null : set.why }

/** 按给定桌面与手牌摆一个局面，其余的牌全部进牌池；pool 给出时只留这些 */
function setup(hands: string[], table: string[] = [], extra: Partial<RummiState> = {}, options: Partial<RummiOptions> = {}): RummiState {
  const own = hands.map(T), sets = table.map(T), used = new Set([...own.flat(), ...sets.flat()])
  const pool = extra.pool ?? Array.from({ length: TILES }, (_, i) => i).filter((x) => !used.has(x))
  return { ...start(engine, hands.length, options).state, first: 0, turn: 0, turns: 5, hands: own, counts: own.map((h) => h.length), table: sets, opened: hands.map(() => true), ...extra, pool, left: pool.length }
}
const reject = (s: RummiState, seat: Seat, action: unknown, now = 0) => engine.validate(s, seat, action as RummiAction, { ...ctx, now })
function act(s: RummiState, seat: Seat, action: RummiAction, now = 0) {
  expect(reject(s, seat, action, now)).toBeNull()
  return engine.reduce(s, seat, action, { ...ctx, now })
}
const lay = (...sets: string[]): RummiAction => ({ type: 'play', table: sets.map(T) })
const allTiles = (s: RummiState) => [...s.hands.flat(), ...s.pool, ...s.table.flat()].sort((a, b) => a - b)
const DECK = Array.from({ length: TILES }, (_, i) => i)

describe('开局', () => {
  it('106 张编号不重复，每人 14 张，其余进牌池；先手随机', () => {
    const firsts = new Set<number>()
    for (const n of [2, 3, 4]) for (let seed = 1; seed <= 20; seed++) {
      const { state } = start(engine, n, {}, seed)
      expect(state.counts).toEqual(Array(n).fill(14))
      expect(state.left).toBe(106 - 14 * n)
      expect(allTiles(state)).toEqual(DECK)
      expect(state.opened).toEqual(Array(n).fill(false))
      if (n === 4) firsts.add(state.turn)
    }
    expect(firsts.size).toBe(4)
  })
  it('每色每数字各两张，外加两张百搭', () => {
    const count = new Map<string, number>()
    for (const id of DECK) { const key = isJoker(id) ? 'J' : `${Math.floor((id % 52) / 13)}-${numOf(id)}`; count.set(key, (count.get(key) ?? 0) + 1) }
    expect(count.size).toBe(53)
    expect([...count.values()].every((v) => v === 2)).toBe(true)
  })
  it('房规取值不对时退回默认', () => {
    const s = engine.init(seats(2), 1, { rounds: 9, limit: -3 }, 0)
    expect(s.options).toEqual({ rounds: 1, limit: 0 })
    expect(engine.init(seats(2), 1, null as unknown as RummiOptions, 0).options).toEqual({ rounds: 1, limit: 0 })
  })
})

describe('顺子', () => {
  it('同色连续 3 张以上，点数按面值相加', () => {
    expect(good('r3 r4 r5')).toMatchObject({ kind: 'run', points: 12 })
    expect(good('b1 b2 b3 b4 b5 b6 b7 b8 b9 b10 b11 b12 b13')).toMatchObject({ kind: 'run', points: 91 })
    expect(why('r3 r4')).toBe('还差一张')
    expect(why('r3')).toBe('还差两张')
  })
  it('1 不能接在 13 后面，断开、乱序、混色、重复都不行', () => {
    expect(why('r12 r13 r1')).toBe('1 不能接在 13 后面')
    expect(why('r1 r12 r13')).toBe('1 不能接在 13 后面')
    expect(why('r3 r4 r6')).toBe('中间断开了')
    expect(why('r5 r4 r3')).toBe('要从小到大排')
    expect(why('r3 b4 r5')).toBe('颜色、数字都不同')
    expect(why("r3 r4 r4' r5")).toBe('数字重复')
  })
  it('百搭在开头、中间、末尾，代表的数字由位置决定', () => {
    expect(good('J r5 r6')).toMatchObject({ kind: 'run', points: 15, cells: [{ num: 4 }, { num: 5 }, { num: 6 }] })
    expect(good('r5 J r7')).toMatchObject({ points: 18, cells: [{ num: 5 }, { num: 6, color: 0 }, { num: 7 }] })
    expect(good('r5 r6 J')).toMatchObject({ points: 18 })
  })
  it('两张百搭：相邻、两端、隔开', () => {
    expect(good('r5 J Q r8')).toMatchObject({ kind: 'run', points: 26 })
    expect(good('J r5 r6 Q')).toMatchObject({ kind: 'run', points: 22 })
    expect(good('r5 J r7 Q')).toMatchObject({ kind: 'run', points: 26 })
    expect(why('J Q')).toBe('还差一张')
  })
  it('端点上的百搭不能变成 0 或 14', () => {
    expect(why('J r1 r2')).toBe('百搭放不到 1 前面')
    expect(why('J Q r2 r3')).toBe('百搭放不到 1 前面')
    expect(why('r12 r13 J')).toBe('百搭放不到 13 后面')
    expect(why('r11 r12 J Q')).toBe('百搭放不到 13 后面')
    expect(good('J r2 r3')).toMatchObject({ points: 6 })
    expect(good('r11 r12 J')).toMatchObject({ points: 36 })
  })
})

describe('刻子', () => {
  it('同数字不同颜色 3 或 4 张', () => {
    expect(good('r7 b7 k7')).toMatchObject({ kind: 'group', points: 21 })
    expect(good('r7 b7 k7 o7')).toMatchObject({ kind: 'group', points: 28 })
    expect(why("r7 b7 r7'")).toBe('颜色重复')
    expect(why('r7 b7')).toBe('还差一张')
    expect(why("r7 r7'")).toBe('颜色重复')
  })
  it('百搭补缺的颜色；四色齐了不能再加', () => {
    expect(good('r7 b7 k7 J')).toMatchObject({ kind: 'group', points: 28, cells: [{ color: 0 }, { color: 1 }, { color: 2 }, { num: 7, color: 3 }] })
    expect(good('r7 J b7')).toMatchObject({ kind: 'group', points: 21, cells: [{}, { num: 7, color: null }, {}] })
    expect(good('r7 b7 J Q')).toMatchObject({ kind: 'group', points: 28 })
    expect(why('r7 b7 k7 o7 J')).toBe('同数字最多 4 张')
    expect(why('r7 b7 k7 J Q')).toBe('同数字最多 4 张')
  })
  it('一张数字牌配两张百搭：顺子、刻子都说得通时按点数高的算', () => {
    expect(good('r5 J Q')).toMatchObject({ kind: 'run', points: 18 })
    expect(good('J r5 Q')).toMatchObject({ kind: 'run', points: 15 })
    expect(good('J Q r5')).toMatchObject({ kind: 'group', points: 15 })
    expect(good('r13 J Q')).toMatchObject({ kind: 'group', points: 39 })
    expect(good('J Q r1')).toMatchObject({ kind: 'group', points: 3 })
  })
})

describe('摆牌辅助', () => {
  it('自动排成说得通的顺序', () => {
    expect(arrange(T('r5 r3 r4'))).toEqual(T('r3 r4 r5'))
    expect(arrange(T('J r7 r5'))).toEqual(T('r5 J r7'))
    expect(arrange(T('r13 J r12'))).toEqual(T('J r12 r13'))
    expect(arrange(T('J Q r8 r5'))).toEqual(T('r5 J Q r8'))
    expect(readSet(arrange(T('J r1 r2')))).toMatchObject({ ok: true, points: 6 })
    expect(readSet(arrange(T('k7 J r7'))).ok).toBe(true)
    // 位置本来就说得通时不改动
    expect(arrange(T('J r5 r6'))).toEqual(T('J r5 r6'))
  })
  it('排不成时也不丢牌', () => {
    const rng = rngFrom(5)
    for (let i = 0; i < 400; i++) { const ids = shuffle(rng, DECK).slice(0, 1 + (i % 9)); expect([...arrange(ids)].sort((a, b) => a - b)).toEqual([...ids].sort((a, b) => a - b)) }
  })
  it('拿走中间的牌会断成两段；多放一张重叠的会拆成两条', () => {
    expect(takeFrom(T('r3 r4 r5 r6 r7'), new Set(T('r5')))).toEqual([T('r3 r4'), T('r6 r7')])
    expect(takeFrom(T('r3 r4 r5'), new Set(T('r3')))).toEqual([T('r4 r5')])
    expect(takeFrom(T('r7 b7 k7 o7'), new Set(T('b7')))).toEqual([T('r7 k7 o7')])
    expect(takeFrom(T('r7 b7 k7'), new Set(T('r7 b7 k7')))).toEqual([])
    expect(splitOverlap(T("r4 r5 r6 r7 r8 r6'"))).toEqual([T('r4 r5 r6'), T("r6' r7 r8")])
    expect(splitOverlap(T("r4 r5 r6 r7 r5'"))).toBeNull()
  })
})

describe('破冰', () => {
  const s = setup(['r9 b9 k9 r1 r2 r3', 'b1 b2'], ['o1 o2 o3'], { opened: [false, true] })
  it('29 分不够，30 分可以', () => {
    const near = setup(['r2 r3 r4 r5 b5 k5 o5 b1', 'b1'], [], { opened: [false, false] })
    expect(openingPoints([], [T('r2 r3 r4'), T('r5 b5 k5 o5')])).toBe(29)
    expect(reject(near, 0, lay('r2 r3 r4', 'r5 b5 k5 o5'))).toBe('破冰要满 30 分，还差 1 分')
    const enough = setup(['r9 r10 r11 b1', 'b1'], [], { opened: [false, false] })
    expect(openingPoints([], [T('r9 r10 r11')])).toBe(30)
    expect(act(enough, 0, lay('r9 r10 r11')).state.opened).toEqual([true, false])
  })
  it('百搭按它代表的数字算破冰分，摆的位置不同分数也不同', () => {
    const s = setup(['r9 r10 J b5', 'b1'], [], { opened: [false, false] })
    expect(reject(s, 0, lay('J r9 r10'))).toBe('破冰要满 30 分，还差 3 分')
    expect(reject(s, 0, lay('r9 r10 J'))).toBeNull()
  })
  it('破冰时不能接、拆或挪动桌面上已有的牌', () => {
    expect(reject(s, 0, lay('o1 o2 o3', 'r9 b9 k9', 'r1 r2 r3'))).toBeNull()
    // 桌面上的 1 拿去配自己的牌
    const mixed = setup(['r9 b9 k9 r1 b1 o4', 'b2'], ['o1 o2 o3'], { opened: [false, true] })
    expect(reject(mixed, 0, lay('o1 o2 o3 o4', 'r9 b9 k9'))).toBe('破冰前不能动桌面上已有的牌')
    const steal = setup(['r9 b9 k9 r1 b1', 'b2'], ['o1 o2 o3 o4'], { opened: [false, true] })
    expect(reject(steal, 0, lay('o2 o3 o4', 'r1 b1 o1', 'r9 b9 k9'))).toBe('破冰前不能动桌面上已有的牌')
    const joker = setup(['r9 b9 k9 r1', 'b2'], ['J o2 o3 o4'], { opened: [false, true] })
    expect(reject(joker, 0, lay('o2 o3 o4 J', 'r9 b9 k9'))).toBe('破冰前不能动桌面上已有的牌')
  })
  it('桌面上原有的牌不算进破冰分', () => {
    expect(openingPoints(s.table, [T('o1 o2 o3'), T('r9 b9 k9')])).toBe(27)
    expect(reject(s, 0, lay('o1 o2 o3', 'r9 b9 k9'))).toContain('还差 3 分')
  })
})

describe('重组桌面', () => {
  const table = ['r3 r4 r5 r6', 'b7 k7 o7']
  const s = setup(['r7 b3 k3 b1', 'o1'], table)
  it('拆开重组后每组合法、守恒，就可以提交', () => {
    const { state, events } = act(s, 0, lay('r4 r5 r6 r7', 'b7 k7 o7', 'r3 b3 k3'))
    expect(state.hands[0]).toEqual(T('b1'))
    expect(state.counts[0]).toBe(1)
    expect(state.turn).toBe(1)
    expect(state.marks[0]!.sort()).toEqual(T('r7 b3 k3').sort())
    expect(allTiles(state)).toEqual(DECK)
    expect(events[0]).toMatchObject({ type: 'play', seat: 0, opening: false })
    expect((events[0]!.moved as number[]).sort()).toEqual(T('r3 r4 r5 r6').sort())
  })
  it('少一张、把桌面的牌收回手里都拒绝', () => {
    expect(reject(s, 0, lay('r3 r4 r5', 'b7 k7 o7'))).toBe('桌面上的牌不能收走，少了红 6')
    expect(reject(s, 0, lay('r4 r5 r6 r7', 'b7 k7 o7'))).toContain('不能收走')
    expect(reject(s, 0, { type: 'play', table: [] })).toContain('不能收走')
  })
  it('多一张、重复、别人的牌都拒绝', () => {
    expect(reject(s, 0, lay('r3 r4 r5 r6 r7 r8', 'b7 k7 o7'))).toBe('红 8不在你手里')
    expect(reject(s, 0, lay('r3 r4 r5 r6 r7', 'r7 b7 k7 o7'))).toBe('同一张牌出现了两次')
    expect(reject(s, 0, lay('r3 r4 r5 r6', 'b7 k7 o7', 'o1 b1 r1'))).toContain('不在你手里')
  })
  it('一张都没打、有不成立的组都拒绝', () => {
    expect(reject(s, 0, lay(...table))).toBe('至少要从手里打出 1 张')
    expect(reject(s, 0, lay('r3 r4 r5', 'r6 r7', 'b7 k7 o7'))).toBe('有一组还不成立：还差一张')
    expect(reject(s, 0, lay('r3 r4 r5 r6 r7', 'b7 k7 o7', 'b1'))).toBe('有一组还不成立：还差两张')
    expect(reject(s, 0, lay('r3 r4', 'r5 r6 r7', 'b7 k7', 'o7'))).toBe('有 3 组还不成立')
  })
  it('没轮到、对局结束不能动', () => {
    expect(reject(s, 1, { type: 'draw' })).toBe('还没轮到你')
    expect(reject({ ...s, phase: 'over' }, 0, { type: 'draw' })).toBe('对局已经结束')
  })
})

describe('摸牌、过与收局', () => {
  it('摸一张后轮到下家；牌池有牌时不能过', () => {
    const s = setup(['b1', 'o1', 'k1'], [], { pool: T('r1 r2') })
    expect(reject(s, 0, { type: 'pass' })).toContain('摸一张')
    const { state, events } = act(s, 0, { type: 'draw' })
    expect(state).toMatchObject({ turn: 1, left: 1, counts: [2, 1, 1] })
    expect(state.hands[0]).toEqual(T('b1 r2'))
    expect(state.fresh).toEqual([t('r2'), null, null])
    expect(events[0]).toMatchObject({ type: 'draw', tile: t('r2') })
  })
  it('牌池空了只能过；连续各过一次才结束，中间有人出牌重新数', () => {
    let s = setup(['b1 b2', 'o3 o13', 'k1 r9'], ['o4 o5 o6'], { pool: [] })
    expect(reject(s, 0, { type: 'draw' })).toContain('牌池空了')
    s = act(s, 0, { type: 'pass' }).state
    s = act(s, 1, lay('o3 o4 o5 o6')).state
    expect(s.passes).toBe(0)
    s = act(s, 2, { type: 'pass' }).state
    s = act(s, 0, { type: 'pass' }).state
    expect(engine.result(s)).toBeNull()
    s = act(s, 1, { type: 'pass' }).state
    // 剩 3、13、10 点：0 号最少，别人各扣比他多出的 10、7 点
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [17, -10, -7], reason: expect.stringContaining('多出的点数') })
    expect(engine.active(s)).toEqual([])
  })
  it('摸走最后一张不算过', () => {
    let s = setup(['b1', 'o3'], [], { pool: T('r1') })
    s = act(s, 0, { type: 'draw' }).state
    s = act(s, 1, { type: 'pass' }).state
    expect(s.phase).toBe('play')
    expect(act(s, 0, { type: 'pass' }).state.phase).toBe('over')
  })
  it('剩牌点数相同并列获胜，平分输家多出的点数，总和为 0', () => {
    let s = setup(['b5', 'o5', 'J', 'k4 r3'], [], { pool: [] })
    for (const seat of [0, 1, 2, 3]) s = act(s, seat, { type: 'pass' }).state
    // 多出 25、2 点，27 分两人分：先手 14，另一位 13
    expect(engine.result(s)).toMatchObject({ winners: [0, 1], scores: [14, 13, -25, -2] })
    let even = setup(['b5', 'o5'], [], { pool: [] })
    for (const seat of [0, 1]) even = act(even, seat, { type: 'pass' }).state
    expect(engine.result(even)).toMatchObject({ winners: [0, 1], scores: [0, 0] })
  })
  it('出完手牌立刻结束，百搭留在手里算 30 分', () => {
    const { state, events } = act(setup(['r7', 'J b2', 'k13 o1'], ['r4 r5 r6']), 0, lay('r4 r5 r6 r7'))
    expect(engine.result(state)).toMatchObject({ winners: [0], scores: [46, -32, -14] })
    expect(events.map((e) => e.type)).toEqual(['play', 'round'])
    expect(engine.active(state)).toEqual([])
  })
  it('计分零和：随机剩牌、任意赢家与先手', () => {
    const rng = rngFrom(3)
    for (let i = 0; i < 300; i++) {
      const n = 2 + (i % 3), pips = Array.from({ length: n }, () => Math.floor(rng() * 60)), least = Math.min(...pips)
      const winners = pips.flatMap((p, seat) => (p === least ? [seat] : [])), scores = settle(pips, winners, i % n)
      expect(scores.reduce((a, b) => a + b, 0)).toBe(0)
      pips.forEach((p, seat) => { if (!winners.includes(seat)) expect(scores[seat]).toBe(least - p) })
    }
  })
})

describe('多局', () => {
  it('打满 3 局累计总分，先手逐局顺延，局间等真人确认', () => {
    let s = setup(['r7', 'b2 b3', 'k13'], ['r4 r5 r6'], {}, { rounds: 3 })
    s = act(s, 0, lay('r4 r5 r6 r7'), 1000).state
    expect(s).toMatchObject({ phase: 'rest', round: 1 })
    expect(engine.result(s)).toBeNull()
    expect(engine.active(s)).toEqual([0, 1, 2])
    expect(reject(s, 0, { type: 'draw' })).toContain('先开始下一局')
    s = act(s, 1, { type: 'ready' }).state
    expect(reject(s, 1, { type: 'ready' })).toContain('等其他人')
    s = act(s, 0, { type: 'ready' }).state
    s = act(s, 2, { type: 'ready' }).state
    expect(s).toMatchObject({ phase: 'play', round: 2, turn: 1, first: 1, table: [], counts: [14, 14, 14], opened: [false, false, false] })
    expect(allTiles(s)).toEqual(DECK)
    s = act({ ...s, hands: [T('b5'), T('r7'), T('k9')], counts: [1, 1, 1], table: [T('r4 r5 r6')], opened: [true, true, true] }, 1, lay('r4 r5 r6 r7')).state
    for (const seat of [0, 1, 2]) s = act(s, seat, { type: 'ready' }).state
    expect(s).toMatchObject({ round: 3, turn: 2 })
    s = act({ ...s, hands: [T('b5'), T('o1'), T('r7')], counts: [1, 1, 1], table: [T('r4 r5 r6')], opened: [true, true, true] }, 2, lay('r4 r5 r6 r7')).state
    // 18 / -5 / -13，-5 / 14 / -9，-5 / -1 / 6
    expect(engine.result(s)).toMatchObject({ winners: [0, 1], scores: [8, 8, -16] })
    expect(s.rounds).toHaveLength(3)
    const own = summarize(s).breakdown!.filter((row) => !row.plain)
    expect(own.map((row) => row.label)).toEqual(['第 1 局得分', '第 2 局得分', '第 3 局得分'])
  })
  it('多位真人时到点自动开下一局，提前不行；只有一位真人时一直等', () => {
    const s = act(setup(['r7', 'b2'], ['r4 r5 r6'], {}, { rounds: 3 }), 0, lay('r4 r5 r6 r7'), 1000).state
    const due = engine.deadline!(s)!
    expect(due.action).toEqual({ type: 'next' })
    expect(reject(s, due.seat, due.action, due.at - 5000)).toContain('一点时间')
    expect(act(s, due.seat, due.action, due.at).state).toMatchObject({ phase: 'play', round: 2 })
    const alone = act({ ...setup(['r7', 'b2'], ['r4 r5 r6'], {}, { rounds: 3 }), humans: [true, false] }, 0, lay('r4 r5 r6 r7'), 1000).state
    expect(engine.deadline!(alone)).toBeNull()
    expect(engine.active(alone)).toEqual([0])
    expect(act(alone, 0, { type: 'ready' }).state.phase).toBe('play')
  })
})

describe('限时', () => {
  it('到点自动摸一张，桌面保持回合开始时的样子；没到点不能提交', () => {
    const s = engine.init(seats(3), 4, { rounds: 1, limit: 60 }, 5000), due = engine.deadline!(s)!
    expect(due.at).toBeGreaterThanOrEqual(65_000)
    expect(due.seat).toBe(s.turn)
    expect(reject(s, s.turn, { type: 'timeout' }, due.at - 2000)).toBe('时间还没到')
    const { state, events } = act(s, s.turn, due.action, due.at)
    expect(state.table).toEqual(s.table)
    expect(state.counts[s.turn]).toBe(15)
    expect(state.turn).toBe((s.turn + 1) % 3)
    expect(state.dueAt).toBeGreaterThan(due.at + 59_000)
    expect(events[0]).toMatchObject({ type: 'draw', late: true })
  })
  it('牌池空时到点自动过；不限时没有截止时间', () => {
    const s = setup(['b1', 'o1'], [], { pool: [], dueAt: 1000 }, { limit: 60 })
    expect(act(s, 0, { type: 'timeout' }, 1000).events[0]).toMatchObject({ type: 'pass', late: true })
    const free = start(engine, 2).state
    expect(engine.deadline!(free)).toBeNull()
    expect(reject(free, free.turn, { type: 'timeout' }, 9e12)).toBe('时间还没到')
  })
})

describe('隐藏信息', () => {
  it('别人的手牌、牌池、摸到的牌都不下发，观战者一张也看不到', () => {
    for (const rounds of [1, 3]) playToEnd(engine, 3, {
      seeds: 2, options: { rounds }, check: (s) => {
        for (const seat of [0, 1, 2, null]) {
          const view = engine.view!(s, seat), text = JSON.stringify(view)
          expect(view.pool).toEqual([])
          expect(view.left).toBe(s.pool.length)
          expect(view.counts).toEqual(s.hands.map((h) => h.length))
          s.hands.forEach((h, i) => { expect(view.hands[i]).toEqual(i === seat ? h : []); if (i !== seat) expect(view.fresh[i]).toBeNull() })
          // 整份 JSON 里除了自己手牌和桌面，不该出现第三处成串的牌
          expect(text.includes(JSON.stringify(s.pool).slice(1, -1)) && s.pool.length > 3).toBe(false)
        }
      },
    })
  })
  it('摸牌事件只有本人看得到是什么牌', () => {
    const { state, events } = act(setup(['b1', 'o1', 'k1'], [], { pool: T('r1 r2') }), 0, { type: 'draw' })
    expect(engine.viewEvents!(events, 0, state)[0]).toMatchObject({ tile: t('r2') })
    for (const seat of [1, 2, null]) expect(JSON.stringify(engine.viewEvents!(events, seat, state))).not.toContain(`"tile":${t('r2')}`)
  })
})

describe('畸形动作', () => {
  it('一律返回原因，不抛错', () => {
    const s = setup(['r7 b1', 'o1'], ['r4 r5 r6']), rest = { ...s, phase: 'rest' as const }
    const holes: unknown[] = []
    holes[3] = 1
    const odd = [null, undefined, 1, 'play', [], {}, { type: 'fly' }, { type: 'play' }, { type: 'play', table: null }, { type: 'play', table: 'x' }, { type: 'play', table: {} }, { type: 'play', table: [1] }, { type: 'play', table: [[]] },
      { type: 'play', table: [null] }, { type: 'play', table: [['1', 2, 3]] }, { type: 'play', table: [[1.5, 2, 3]] }, { type: 'play', table: [[-1, 2, 3]] }, { type: 'play', table: [[106, 2, 3]] }, { type: 'play', table: [[NaN, 2, 3]] }, { type: 'play', table: [holes] },
      { type: 'play', table: Array(9999).fill([1, 2, 3]) }, { type: 'play', table: [Array(9999).fill(1)] }, { type: 'timeout' }, { type: 'ready' }, { type: 'next' }, { type: 'pass' }]
    for (const action of odd) for (const state of [s, rest]) for (const seat of [0, 1]) {
      if (state === rest && (action as { type?: string } | null)?.type === 'ready') continue
      const reason = reject(state, seat, action)
      expect(typeof reason, JSON.stringify(action)?.slice(0, 60)).toBe('string')
      expect(reason).toMatch(/[\u4e00-\u9fa5]/)
    }
    for (const seat of [-1, 2, 0.5, NaN, null]) expect(reject(s, seat as Seat, { type: 'draw' })).toBe('你不在这局里')
  })
})

describe('求解与 AI', () => {
  it('必须同时拆两组才能出牌的局面，大师能找到，普通找不到', () => {
    // 手里只有橙 5：要从红 5-6-7-8 拆出红 5、从蓝 5-6-7-8 拆出蓝 5，两组缺一不可
    const s = setup(['o5 k1', 'r1 r2 b9'], ['r5 r6 r7 r8', 'b5 b6 b7 b8', 'k10 k11 k12'])
    const view = engine.view!(s, 0)
    const move = engine.ai(view, 0, 'hard', rngFrom(1))
    expect(move.type).toBe('play')
    expect(reject(s, 0, move)).toBeNull()
    expect(playedTiles(s.table, (move as { table: number[][] }).table)).toEqual(T('o5'))
    // 无关的黑色顺子原样留着
    expect((move as { table: number[][] }).table).toContainEqual(T('k10 k11 k12'))
    expect(engine.ai(view, 0, 'normal', rngFrom(1)).type).toBe('draw')
    expect(engine.ai(view, 0, 'easy', rngFrom(1)).type).toBe('draw')
  })
  it('普通会拆一组，轻松只接两端', () => {
    const s = setup(["r6' k1", 'r1 r2 b9'], ['r4 r5 r6 r7 r8'])
    const move = engine.ai(engine.view!(s, 0), 0, 'normal', rngFrom(1))
    expect(move.type === 'play' && move.table.every((set) => readSet(set).ok)).toBe(true)
    expect(engine.ai(engine.view!(s, 0), 0, 'easy', rngFrom(1)).type).toBe('draw')
    const end = setup(['r9 k1', 'r1 r2 b9'], ['r4 r5 r6 r7 r8'])
    expect(engine.ai(engine.view!(end, 0), 0, 'easy', rngFrom(1))).toEqual(lay('r4 r5 r6 r7 r8 r9'))
  })
  it('大师在百搭换不来几张牌时先留着，对手快出完时不留', () => {
    const table = ['b3 b4 b5'], many = "r1 r2 b9 b10 b11 k13 o9'"
    const only = (hand: string, foe: string) => { const s = setup([hand, foe], table); return engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(1)).type }
    // 用掉百搭只是把它自己接到顺子上，一张普通牌也没多带出去
    expect(only('J k2 o9', many)).toBe('draw')
    expect(only('J k2 o9', 'r1 r2')).toBe('play')
    // 带出两张普通牌就值得用
    expect(only('J r7 r8 k2', many)).toBe('play')
  })
  it('破冰：张数最多的摆法不够 30 分时，改用点数最高的摆法；桌面上的牌原样不动', () => {
    const s = setup(['r10 b10 k10 r1 r2 r3', 'b1 b2'], ['J o2 o3'], { opened: [false, true] })
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const move = engine.ai(engine.view!(s, 0), 0, level, rngFrom(1))
      expect(reject(s, 0, move)).toBeNull()
      expect(move.type === 'play' && move.table[0]).toEqual(T('J o2 o3'))
    }
    const poor = setup(['r1 r2 r3 b9', 'b1 b2'], [], { opened: [false, true] })
    expect(engine.ai(engine.view!(poor, 0), 0, 'hard', rngFrom(1)).type).toBe('draw')
  })
  it('与暴力枚举的最优解一致', () => {
    /** 枚举所有合法子集再做精确覆盖，慢但不会漏 */
    const brute = (table: number[], hand: number[]) => {
      const all = [...table, ...hand], n = all.length, masks: number[] = [], memo = new Map<number, number>()
      for (let m = 1; m < 1 << n; m++) { const ids = all.filter((_, i) => (m >> i) & 1); if (ids.length >= 3 && readSet(arrange(ids)).ok) masks.push(m) }
      const worth = (m: number) => sumPips(all.filter((_, i) => i >= table.length && (m >> i) & 1)) + all.filter((_, i) => i >= table.length && (m >> i) & 1).length * 1000
      const go = (used: number): number => {
        const known = memo.get(used)
        if (known !== undefined) return known
        let at = 0
        while (at < n && (used >> at) & 1) at++
        if (at === n) return 0
        let best = at >= table.length ? go(used | (1 << at)) : -1
        for (const m of masks) if (!(m & used) && (m >> at) & 1) { const later = go(used | m); if (later >= 0) best = Math.max(best, worth(m) + later) }
        memo.set(used, best)
        return best
      }
      return go(0)
    }
    let playable = 0
    for (let seed = 1; seed <= 160; seed++) {
      const rng = rngFrom(seed), low = Math.floor(rng() * 9), hues = 2 + (seed % 3)
      const cards = shuffle(rng, DECK.filter((x) => isJoker(x) || (numOf(x) > low && numOf(x) <= low + 5 && Math.floor((x % 52) / 13) < hues))).slice(0, 6 + (seed % 6))
      const table = readySets(cards).slice(0, seed % 3).flat(), hand = cards.filter((x) => !table.includes(x)), found = solve(table, hand, { by: 'count' })!
      expect(found.sets.every((set) => readSet(set).ok)).toBe(true)
      expect(found.played.length * 1000 + sumPips(found.played), `种子 ${seed}`).toBe(brute(table, hand))
      if (found.played.length) playable++
    }
    expect(playable).toBeGreaterThan(50)
  })
  it('桌面很大、手牌很多、两张百搭在手时，大师一步仍在限额内且可复现', () => {
    let slowest = 0
    for (let seed = 1; seed <= 8; seed++) {
      const rng = rngFrom(seed * 31), deck = shuffle(rng, DECK.slice(0, 104)), table = readySets(deck.slice(0, 80)), on = new Set(table.flat())
      const hand = [...deck.filter((x) => !on.has(x)).slice(0, 26), J1, J2]
      const s = { ...setup(['b1', 'o1']), hands: [hand, []], counts: [hand.length, 9], table }
      const begin = performance.now(), move = think(s, 0, 'hard')
      slowest = Math.max(slowest, performance.now() - begin)
      expect(reject(s, 0, move)).toBeNull()
      if (seed <= 2) expect(think(s, 0, 'hard')).toEqual(move)
    }
    // 单独跑时最慢约 150ms，门槛放宽是给并行跑全部测试的机器留余地
    expect(slowest).toBeLessThan(900)
  })
  it('各人数、三档难度自对弈到结束：每步合法、牌数守恒、得分零和', () => {
    for (const n of [2, 3, 4]) for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const final of playToEnd(engine, n, {
      seeds: 4, difficulty, check: (s) => { expect(allTiles(s)).toEqual(DECK); expect(s.table.every((set) => readSet(set).ok)).toBe(true) },
    })) {
      const { scores, winners } = engine.result(final)!
      expect(scores!.reduce((a, b) => a + b, 0)).toBe(0)
      expect(winners.length).toBeGreaterThan(0)
      expect(scores).toEqual(totalsOf(final))
    }
  })
  it('三局制也能打完', () => {
    for (const final of playToEnd(engine, 4, { seeds: 3, options: { rounds: 3 } })) {
      expect(final.rounds).toHaveLength(3)
      for (const round of final.rounds) expect(round.scores.reduce((a, b) => a + b, 0)).toBe(0)
      const sums = summarize(final).breakdown!.filter((row) => !row.plain).reduce((acc, row) => acc.map((v, i) => v + row.values[i]!), [0, 0, 0, 0])
      expect(sums).toEqual(engine.result(final)!.scores)
    }
  })
  it('难度有明显强弱', () => {
    const rate = (strong: Difficulty, weak: Difficulty, games: number) => {
      let wins = 0
      for (let i = 0; i < games; i++) {
        const seat = i % 2, rng = rngFrom(i * 101 + 9)
        let s = start(engine, 2, {}, Math.floor(i / 2) + 1).state
        while (!engine.result(s)) { const who = engine.active(s)[0]!; s = engine.reduce(s, who, engine.ai(engine.view!(s, who), who, who === seat ? strong : weak, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
        if (engine.result(s)!.winners.includes(seat)) wins++
      }
      return wins / games
    }
    expect(rate('hard', 'easy', 20)).toBeGreaterThan(0.85)
    expect(rate('hard', 'normal', 24)).toBeGreaterThan(0.7)
    expect(rate('normal', 'easy', 24)).toBeGreaterThan(0.7)
  })
})

describe('解说与模块', () => {
  it('自对弈里的每个动作都有完整文案，完整局面和脱敏局面都能解说', () => {
    const kinds = new Set<string>()
    for (const [n, difficulty] of [[2, 'easy'], [3, 'normal'], [4, 'hard']] as const) for (let seed = 1; seed <= 3; seed++) {
      const rng = rngFrom(seed)
      let s = start(engine, n, { rounds: 3 }, seed).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, difficulty, rng)
        for (const state of [s, engine.view!(s, seat), engine.view!(s, (seat + 1) % n), engine.view!(s, null)]) {
          const told = explain(state, seat, action)
          expect(`${told.text}${told.why ?? ''}${(told.targets ?? []).join()}`).not.toMatch(/undefined|NaN|null|\[object/)
          expect(told.text.length).toBeGreaterThan(0)
        }
        kinds.add(action.type)
        s = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    for (const type of ['timeout', 'next', 'pass', 'draw'] as const) expect(explain(setup(['b1', 'o1']), 0, { type }).text).toBeTruthy()
    expect(kinds).toEqual(new Set(['play', 'draw', 'pass', 'ready']))
  })
  it('解说说清破冰分数、拆了几组', () => {
    const open = explain(setup(['r9 r10 r11 b1', 'o1'], [], { opened: [false, false] }), 0, lay('r9 r10 r11'))
    expect(open.text).toBe('破冰，放下「红 9-11」，共 30 分')
    const split = explain(setup(['o5 k1', 'r1'], ['r5 r6 r7 r8', 'b5 b6 b7 b8']), 0, lay('r6 r7 r8', 'b6 b7 b8', 'r5 b5 o5'))
    expect(split.text).toContain('打出橙 5')
    expect(split.why).toBe('拆开桌面上 2 组重新拼，一次能出 1 张')
    expect(explain(setup(['r7 k1', 'r1'], ['r4 r5 r6']), 0, lay('r4 r5 r6 r7')).why).toContain('不用拆')
  })
  it('模块定义齐全', () => {
    expect(module).toMatchObject({ hint: true, undo: true, secrets: true })
    expect(module.guide.tour).toHaveLength(3)
    expect(module.options.map((o) => o.key)).toEqual(['rounds', 'limit', 'xSoftOpen', 'xReserveSet'])
    const s = start(engine, 2).state
    expect(module.aiDelay(s)).toBeGreaterThan(0)
  })
})

describe('排布', () => {
  const sets = (n: number) => Array.from({ length: n }, (_, i) => [i * 3, i * 3 + 1, i * 3 + 2])
  it('牌多时缩小，框不重叠也不出界', () => {
    const few = layTable(sets(3), 700, 300, { max: 46, min: 30, gap: 8, row: 14 }, true), many = layTable(sets(30), 700, 300, { max: 46, min: 30, gap: 8, row: 14 }, true)
    expect(few.w).toBe(46)
    expect(many.w).toBeLessThan(46)
    for (const plan of [few, many]) {
      const boxes = [...plan.frames, plan.slot!]
      boxes.forEach((a, i) => {
        expect(a.x + a.w).toBeLessThanOrEqual(700)
        for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
      })
    }
  })
  it('窄屏上特别长的顺子折成两行', () => {
    const plan = layTable([Array.from({ length: 13 }, (_, i) => i)], 330, 200, { max: 40, min: 32, gap: 6, row: 10 }, false)
    expect(plan.frames[0]!.w).toBeLessThanOrEqual(330)
    expect(new Set([...plan.tiles.values()].map((p) => p.y)).size).toBe(2)
  })
  it('落点换算成第几张前面', () => {
    const plan = layTable(sets(1), 700, 300, { max: 40, min: 30, gap: 8, row: 14 }, false), box = plan.frames[0]!
    expect(indexInSet(box, 3, plan.w, box.x + 2, box.y + 20)).toBe(0)
    expect(indexInSet(box, 3, plan.w, box.x + box.w - 2, box.y + 20)).toBe(3)
    const rack = layRack(20, 360, 120, { max: 42, min: 30 })
    expect(rack.spots).toHaveLength(20)
    expect(indexInRack(rack, 19, rack.left + 2, 2)).toBe(0)
    expect(indexInRack(rack, 19, 9999, 9999)).toBe(19)
  })
})
