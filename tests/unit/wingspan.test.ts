// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive } from 'vue'
import { setLively } from '../../src/design-system/lively'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { ANY, BIRDS, birdOf, BONUSES, EGG_COST, GOAL_POINTS, GOALS, KINDS, TIERS, TURNS } from '../../src/games/wingspan/data'
import { engine } from '../../src/games/wingspan/engine'
import { explain, summarize } from '../../src/games/wingspan/explain'
import {
  cheapest, goalCount, goalPoints, lacking, owed, perches, sum, tally, type Perch, type Side, type WingAction, type WingOptions, type WingState,
} from '../../src/games/wingspan/rules'
import { opLong, opShort, powerLong } from '../../src/games/wingspan/text'
import View from '../../src/games/wingspan/View.vue'
import { playToEnd, seats, start } from './helpers'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

const id = (name: string) => { const b = BIRDS.find((x) => x.name === name); if (!b) throw new Error(`没有这种鸟：${name}`); return b.id }
const bird = (name: string, extra: Partial<Perch> = {}): Perch => ({ card: id(name), eggs: 0, tucked: 0, stored: 0, used: false, ...extra })
const ctx = (rand = 7) => ({ rand, now: 0 })
interface Setup { rows?: Perch[][]; hand?: string[]; food?: number[]; other?: Partial<Side>; state?: Partial<WingState>; players?: number; options?: Partial<WingOptions> }
/** 摆一个轮到座位 0 行动的局面 */
function table({ rows = [[], [], []], hand = [], food = [0, 0, 0, 0, 0], other = {}, state = {}, players = 2, options = {} }: Setup = {}): WingState {
  const s = start(engine, players, options, 3).state
  const blank: Side = { food: [0, 0, 0, 0, 0], hand: [], bonus: [], offer: [], rows: [[], [], []], goals: [], left: 8 }
  const base: WingState = {
    ...s, phase: 'play', first: 0, turn: 0, picks: { who: [], done: s.sides.map(() => false), value: s.sides.map(() => null) },
    sides: s.sides.map((_, i) => (i ? { ...blank, ...(i === 1 ? other : {}) } : { ...blank, rows, hand: hand.map(id), food })),
    tray: [40, 41, 42], tower: [0, 1, 2, 3, 4], deck: Array.from({ length: 20 }, (_, i) => i + 1), discard: [], goals: [4, 5, 6, 12],
  }
  return { ...base, ...state }
}
const why = (s: WingState, a: unknown, seat = 0) => engine.validate(s, seat, a as WingAction, ctx())
function act(s: WingState, a: WingAction, seat = 0, rand = 7): { state: WingState; events: GameEvent[] } {
  expect(why(s, a, seat)).toBeNull()
  return engine.reduce(s, seat, a, ctx(rand))
}
const go = (s: WingState, ...actions: WingAction[]) => actions.reduce((x, a) => act(x, a).state, s)
const activate = (row: number, skip: number[] = []): WingAction => ({ type: 'act', row, skip })
const PASS: WingAction = { type: 'pass' }
const take = (die: number, food: number): WingAction => ({ type: 'dice', take: [{ die, food }] })
const levels: Difficulty[] = ['easy', 'normal', 'hard']

describe('鸟卡数据', () => {
  it('48 种，不重名，数值都在规定范围', () => {
    expect(BIRDS).toHaveLength(48)
    expect(new Set(BIRDS.map((b) => b.name)).size).toBe(48)
    BIRDS.forEach((b, i) => {
      expect(b.id).toBe(i + 1)
      expect(b.homes.length).toBeGreaterThanOrEqual(1)
      expect(new Set(b.homes).size).toBe(b.homes.length)
      expect(b.homes.every((h) => h >= 0 && h <= 2)).toBe(true)
      expect(b.cost.length).toBeLessThanOrEqual(3)
      expect(b.cost.every((f) => f === ANY || (f >= 0 && f <= 4))).toBe(true)
      expect(b.points).toBeGreaterThanOrEqual(0)
      expect(b.points).toBeLessThanOrEqual(9)
      expect(b.eggs).toBeGreaterThanOrEqual(1)
      expect(b.eggs).toBeLessThanOrEqual(6)
      expect(b.span).toBeGreaterThan(10)
      expect(b.span).toBeLessThan(300)
      expect(b.when !== null).toBe(b.tint === 'pink')
    })
  })
  it('栖息地、巢型、费用、技能颜色分布均衡', () => {
    for (const home of [0, 1, 2]) { const n = BIRDS.filter((b) => b.homes.includes(home)).length; expect(n).toBeGreaterThanOrEqual(18); expect(n).toBeLessThanOrEqual(26) }
    for (const nest of ['bowl', 'hole', 'ground', 'deck']) expect(BIRDS.filter((b) => b.nest === nest).length).toBeGreaterThanOrEqual(8)
    for (const food of [0, 1, 2, 3, 4]) expect(BIRDS.filter((b) => b.cost.includes(food)).length).toBeGreaterThanOrEqual(5)
    const pink = BIRDS.filter((b) => b.tint === 'pink').length
    expect(pink).toBeGreaterThanOrEqual(4)
    expect(pink).toBeLessThanOrEqual(5)
    expect(BIRDS.filter((b) => b.tint === 'brown').length).toBeGreaterThanOrEqual(24)
    // 三个食物的鸟分更高，一个食物的更低
    const mean = (n: number) => { const l = BIRDS.filter((b) => b.cost.length === n); return sum(l.map((b) => b.points)) / l.length }
    expect(mean(3)).toBeGreaterThan(mean(2))
    expect(mean(2)).toBeGreaterThan(mean(1))
  })
  it('每种技能都有短说明和长说明', () => {
    for (const b of BIRDS) for (const text of [opShort(b.op), opLong(b.op), powerLong(b)]) { expect(text).not.toMatch(/undefined|NaN|null/); expect(text.length).toBeGreaterThan(2) }
    for (const b of BIRDS) expect(opShort(b.op).length, b.name).toBeLessThanOrEqual(13)
    expect(new Set(BONUSES.map((b) => b.name)).size).toBe(BONUSES.length)
    expect(GOALS.length).toBeGreaterThanOrEqual(12)
  })
})

describe('开局', () => {
  const s = start(engine, 3, {}, 5).state, [a, b, c] = s.sides[0]!.hand, bonus = s.sides[0]!.offer[0]!
  it('发 5 张鸟、五种食物各 1、2 张奖励卡、3 张明牌；3–4 人用两副', () => {
    for (const p of s.sides) { expect(p.hand).toHaveLength(5); expect(p.food).toEqual([1, 1, 1, 1, 1]); expect(p.offer).toHaveLength(2) }
    expect(s.tray).toHaveLength(3)
    expect(s.deck).toHaveLength(96 - 15 - 3)
    expect(start(engine, 2).state.deck).toHaveLength(48 - 10 - 3)
    expect(new Set(s.goals).size).toBe(4)
    expect(engine.active(s)).toEqual([0, 1, 2])
  })
  it('一共只能留 5 件，而且必须是发到的', () => {
    expect(why(s, { type: 'keep', birds: [a, b], foods: [0, 1, 2], bonus })).toBeNull()
    expect(why(s, { type: 'keep', birds: [], foods: [0, 1, 2, 3, 4], bonus })).toBeNull()
    expect(why(s, { type: 'keep', birds: s.sides[0]!.hand, foods: [], bonus })).toBeNull()
    expect(why(s, { type: 'keep', birds: [a, b, c], foods: [0, 1, 2], bonus })).toContain('一共留 5 件')
    expect(why(s, { type: 'keep', birds: [a, a], foods: [0, 1, 2], bonus })).toBeTruthy()
    expect(why(s, { type: 'keep', birds: [s.sides[1]!.hand[0]], foods: [0, 1, 2, 3], bonus })).toContain('发给你的')
    expect(why(s, { type: 'keep', birds: [a, b], foods: [0, 1, 2], bonus: s.sides[1]!.offer[0] })).toContain('奖励卡')
    expect(why(s, activate(0))).toBeTruthy()
  })
  it('全员选完才一起结算，没留下的进弃牌堆', () => {
    let x = act(s, { type: 'keep', birds: [a!, b!], foods: [0, 3, 4], bonus }).state
    expect(x.phase).toBe('open')
    expect(engine.active(x)).toEqual([1, 2])
    expect(why(x, { type: 'keep', birds: [a, b], foods: [0, 3, 4], bonus })).toContain('已经选好')
    for (const seat of [1, 2]) x = act(x, { type: 'keep', birds: [], foods: [0, 1, 2, 3, 4], bonus: x.sides[seat]!.offer[1]! }, seat).state
    expect(x.phase).toBe('play')
    expect(x.sides[0]).toMatchObject({ hand: [a, b], food: [1, 0, 0, 1, 1], bonus: [bonus], offer: [] })
    expect(x.discard).toHaveLength(3 + 5 + 5)
    expect(engine.active(x)).toEqual([x.first])
  })
})

describe('打出鸟卡的费用', () => {
  it('食物：直接抵、任意、2 换 1，不能少付或多付', () => {
    expect(owed([0, ANY], [1, 0, 1, 0, 0])).toBe(0)
    expect(owed([0], [0, 0, 2, 0, 0])).toBe(0)
    expect(owed([0], [0, 0, 1, 1, 0])).toBe(0)
    expect(owed([0], [0, 0, 1, 0, 0])).toBe(1)
    expect(owed([0], [2, 0, 0, 0, 0])).toBe(-1)
    expect(owed([4, 4, ANY], [0, 3, 0, 0, 1])).toBe(0)
    expect(cheapest([0, ANY], [1, 0, 0, 2, 0])).toEqual([1, 0, 0, 1, 0])
    expect(cheapest([4], [0, 3, 0, 0, 0])).toEqual([0, 2, 0, 0, 0])
    expect(cheapest([4, 4], [0, 3, 0, 0, 0])).toBeNull()
    expect(lacking([4, 4], [0, 3, 0, 0, 0])).toBe(1)
    expect(lacking([4], [0, 0, 0, 0, 1])).toBe(0)
  })
  it('默认付法永远合法，付不起时一定说得出差几个', () => {
    const rng = rngFrom(9)
    for (let i = 0; i < 600; i++) {
      const cost = birdOf(1 + Math.floor(rng() * KINDS)).cost, have = Array.from({ length: 5 }, () => Math.floor(rng() * 3)), pay = cheapest(cost, have)
      expect(pay !== null).toBe(lacking(cost, have) === 0)
      if (pay) { expect(owed(cost, pay)).toBe(0); expect(pay.every((n, f) => n <= have[f]!)).toBe(true) }
    }
  })
  it('第 1–5 只付 0/1/1/2/2 颗蛋，栖息地要对，满了不能放', () => {
    expect(EGG_COST).toEqual([0, 1, 1, 2, 2])
    for (let n = 0; n < 5; n++) {
      const row = Array.from({ length: n }, () => bird('喜鹊', { eggs: 1 })), s = table({ rows: [row, [], []], hand: ['大山雀'], food: [1, 0, 0, 0, 0] }), need = EGG_COST[n]!
      const eggs = Array.from({ length: need }, (_, i) => i), a: WingAction = { type: 'play', card: id('大山雀'), row: 0, food: [1, 0, 0, 0, 0], eggs }
      if (need) expect(why(s, { ...a, eggs: eggs.slice(1) })).toContain(`${need} 颗蛋`)
      const x = act(s, a).state
      expect(x.sides[0]!.rows[0]).toHaveLength(n + 1)
      expect(sum(x.sides[0]!.rows[0]!.map((p) => p.eggs))).toBe(n - need)
      expect(x.sides[0]).toMatchObject({ food: [0, 0, 0, 0, 0], hand: [], left: 7 })
    }
    const s = table({ rows: [Array.from({ length: 5 }, () => bird('喜鹊', { eggs: 2 })), [], [bird('白鹭')]], hand: ['大山雀'], food: [1, 0, 0, 0, 0] })
    const a = { type: 'play', card: id('大山雀'), food: [1, 0, 0, 0, 0], eggs: [] }
    expect(why(s, { ...a, row: 0 })).toContain('满了')
    expect(why(s, { ...a, row: 2 })).toContain('不住在这里')
    expect(why(s, { ...a, row: 1, food: [0, 0, 0, 0, 0] })).toContain('没付够')
    expect(why(table({ rows: [[bird('喜鹊')], [], []], hand: ['大山雀'], food: [1, 0, 0, 0, 0] }), { ...a, row: 0, eggs: [0] })).toContain('差 1 颗蛋')
    expect(why(table({ rows: [[bird('喜鹊', { eggs: 1 }), bird('乌鸫', { eggs: 1 }), bird('乌鸫')], [], []], hand: ['大山雀'], food: [1, 0, 0, 0, 0] }), { ...a, row: 0, eggs: [0, 0] })).toContain('没有这么多蛋')
  })
})

describe('三种激活行动的档位', () => {
  const fill = (n: number) => Array.from({ length: n }, () => bird('乌鸫'))
  it('按该排鸟数递增，5 只与 4 只同档', () => {
    expect(TIERS).toEqual([[1, 1, 2, 2, 3], [2, 2, 3, 3, 4], [1, 1, 2, 2, 3]])
    for (const row of [0, 1, 2]) for (let n = 0; n <= 5; n++) {
      const rows = [0, 1, 2].map((r) => (r === row ? fill(n) : r === (row + 1) % 3 ? [bird('环颈雉')] : [])), x = act(table({ rows }), activate(row)).state
      expect(x.wait).toMatchObject({ kind: ['dice', 'eggs', 'cards'][row], seat: 0, left: TIERS[row]![Math.min(n, 4)] })
      expect(x.sides[0]!.left).toBe(7)
    }
  })
  it('没有鸟能放蛋时不能下蛋', () => {
    expect(why(table(), activate(1))).toContain('还没有鸟')
    expect(why(table({ rows: [[bird('金雕', { eggs: 1 })], [], []] }), activate(1))).toContain('窝都满了')
  })
  it('下蛋不超过容量，可以少下', () => {
    const s = act(table({ rows: [[], [bird('金雕'), bird('云雀', { eggs: 3 })], []] }), activate(1)).state
    expect(s.wait).toMatchObject({ kind: 'eggs', left: 3 })
    expect(why(s, { type: 'eggs', at: [5, 5] })).toContain('放不下')
    expect(why(s, { type: 'eggs', at: [5, 6, 6] })).toContain('放不下')
    expect(why(s, { type: 'eggs', at: [7] })).toContain('没有鸟')
    expect(why(s, { type: 'eggs', at: [5, 6, 6, 6] })).toContain('最多')
    const x = act(s, { type: 'eggs', at: [5, 6] }).state
    expect(x.sides[0]!.rows[1]!.map((p) => p.eggs)).toEqual([1, 4])
    expect(x.turn).toBe(1)
  })
  it('抽卡：拿明牌后本回合不补，回合结束补满', () => {
    const s = act(table({ rows: [[], [], fill(2)] }), activate(2)).state
    const x = act(s, { type: 'card', from: 1 }).state
    expect(x.sides[0]!.hand).toEqual([41])
    expect(x.tray).toEqual([40, 0, 42])
    expect(why(x, { type: 'card', from: 1 })).toContain('没有明牌')
    const y = act(x, { type: 'card', from: 3 }).state
    expect(y.sides[0]!.hand).toHaveLength(2)
    expect(y.tray.every(Boolean)).toBe(true)
  })
})

describe('骰塔', () => {
  it('拿走的离开骰塔，拿空立刻重掷 5 颗，剩下的次数继续', () => {
    const s = act(table({ rows: [Array.from({ length: 4 }, () => bird('乌鸫')), [], []], state: { tower: [3, 2] } }), activate(0)).state
    const x = act(s, { type: 'dice', take: [{ die: 0, food: 3 }, { die: 1, food: 2 }] })
    expect(x.state.tower).toHaveLength(5)
    expect(x.events.map((e) => e.type)).toEqual(['food', 'roll'])
    expect(x.state.wait).toMatchObject({ kind: 'dice', left: 1 })
    expect(x.state.sides[0]!.food).toEqual([0, 0, 1, 1, 0])
  })
  it('二选一的面可以当虫或种子', () => {
    const s = act(table({ state: { tower: [5, 3] } }), activate(0)).state
    expect(why(s, take(0, 2))).toContain('不是这种食物')
    expect(act(s, take(0, 0)).state.sides[0]!.food[0]).toBe(1)
    expect(act(s, take(0, 1)).state.sides[0]!.food[1]).toBe(1)
    expect(why(s, { type: 'dice', take: [{ die: 0, food: 0 }, { die: 1, food: 3 }] })).toContain('最多')
    expect(why(s, take(4, 0))).toContain('没有这颗')
  })
  it('全都一样才能重掷，只剩 1 颗也算；重掷后不占拿取次数', () => {
    expect(why(act(table({ state: { tower: [3, 3, 2] } }), activate(0)).state, { type: 'reroll' })).toContain('全都一样')
    for (const tower of [[3], [4, 4, 4]]) {
      const s = act(table({ state: { tower } }), activate(0)).state, x = act(s, { type: 'reroll' }).state
      expect(x.tower).toHaveLength(5)
      expect(x.wait).toMatchObject({ kind: 'dice', left: 1 })
    }
    expect(why(table({ state: { tower: [3] } }), { type: 'reroll' })).toBeTruthy()
  })
})

describe('激活顺序与跳过', () => {
  const rows = [[bird('白头鹎'), bird('乌鸫'), bird('大斑啄木鸟'), bird('大山雀')], [], []]
  it('先拿基础收获，再从右到左触发棕色技能，白色不触发', () => {
    let x = act(table({ rows }), activate(0))
    expect(x.events.some((e) => e.type === 'power')).toBe(false)
    x = act(x.state, { type: 'dice', take: [{ die: 0, food: 0 }, { die: 1, food: 1 }, { die: 2, food: 2 }] })
    expect(x.events.filter((e) => e.type === 'power').map((e) => e.at.col)).toEqual([3])
    expect(x.state).toMatchObject({ wait: { kind: 'food', at: { row: 0, col: 3 } }, spot: { row: 0, col: 3 } })
    x = act(x.state, { type: 'food', food: 1 })
    expect(x.events.filter((e) => e.type === 'power').map((e) => e.at.col)).toEqual([2, 0])
    expect(x.state.sides[0]).toMatchObject({ food: [1, 2, 2, 0, 0] })
    expect(x.state.sides[0]!.rows[0]!.map((p) => p.stored)).toEqual([0, 0, 1, 0])
    expect(x.state.turn).toBe(1)
  })
  it('自动技能可以事先设成跳过，要选择的技能可以当场不用', () => {
    let s = act(table({ rows }), activate(0, [0, 2])).state
    s = go(s, { type: 'dice', take: [{ die: 0, food: 0 }] })
    expect(s.wait).toMatchObject({ kind: 'dice', left: 2 })
    s = go(s, PASS, PASS)
    expect(s.sides[0]!.food).toEqual([1, 0, 0, 0, 0])
    expect(s.sides[0]!.rows[0]![2]!.stored).toBe(0)
    expect(s.turn).toBe(1)
    expect(why(table({ rows }), activate(0, [1]))).toContain('没有可以跳过')
    expect(why(table({ rows }), activate(0, [4]))).toContain('没有可以跳过')
  })
})

/** 只激活一只鸟：基础收获先放弃 */
const solo = (name: string, row: number, opt: Setup & { eggs?: number; more?: Perch[] } = {}) => {
  const rows: Perch[][] = [[], [], []]
  rows[row] = [bird(name, { eggs: opt.eggs ?? 0 }), ...(opt.more ?? [])]
  const s = act(table({ ...opt, rows }), activate(row, (opt.more ?? []).flatMap((p, i) => (birdOf(p.card).tint === 'brown' ? [i + 1] : [])))).state
  return s.wait && !s.wait.at ? act(s, PASS) : { state: s, events: [] as GameEvent[] }
}
const cast = (name: string, row: number, opt: Setup & { spot?: Perch[][] } = {}) =>
  act(table({ food: [3, 3, 3, 3, 3], ...opt, rows: opt.spot ?? [[], [], []], hand: [name, ...(opt.hand ?? [])] }), { type: 'play', card: id(name), row, food: cheapest(birdOf(id(name)).cost, [3, 3, 3, 3, 3])!, eggs: [] })

describe('每一种技能', () => {
  it('gain 拿固定食物', () => { expect(solo('白头鹎', 0).state.sides[0]!.food).toEqual([0, 0, 1, 0, 0]) })
  it('pick 几种里选一个', () => {
    const { state } = solo('大山雀', 1)
    expect(why(state, { type: 'food', food: 3 })).toContain('不能选')
    expect(act(state, { type: 'food', food: 1 }).state.sides[0]!.food).toEqual([0, 1, 0, 0, 0])
  })
  it('die 任意、限定食物、直接储粮；塔里没有就跳过', () => {
    expect(act(solo('寿带', 0).state, take(4, 4)).state.sides[0]!.food[4]).toBe(1)
    const { state } = solo('黑鸢', 1)
    expect(why(state, take(0, 0))).toContain('拿不了')
    expect(act(state, take(3, 3)).state.sides[0]!.food[3]).toBe(1)
    const fish = act(solo('普通翠鸟', 2).state, take(3, 3)).state
    expect(fish.sides[0]!.rows[2]![0]!.stored).toBe(1)
    expect(fish.sides[0]!.food[3]).toBe(0)
    const none = solo('普通翠鸟', 2, { state: { tower: [0, 1] } })
    expect(none.state.wait).toBeNull()
    expect(none.events.some((e) => e.type === 'none')).toBe(true)
  })
  it('sweep 收走全部该食物，二选一的面也算；收空则重掷', () => {
    const x = cast('乌鸫', 0, { state: { tower: [0, 5, 3, 0] } }).state
    expect(x.sides[0]!.food[0]).toBe(3 - 1 + 3)
    expect(x.tower).toEqual([3])
    expect(cast('乌鸫', 0, { state: { tower: [0, 5] } }).state.tower).toHaveLength(5)
  })
  /** 从 1 开始找一个随机数，让重掷出来的 5 颗满足条件 */
  const luck = (s: WingState, a: WingAction, ok: (tower: number[]) => boolean) => {
    for (let rand = 1; rand < 5000; rand++) { const e = act(s, a, 0, rand).events.find((x) => x.type === 'roll'); if (e && ok(e.faces)) return rand }
    throw new Error('没找到合适的随机数')
  }
  const REROLL: WingAction = { type: 'reroll' }
  it('die 限定食物：没有要的、但剩下的全都一样时，可以先重掷再看', () => {
    for (const tower of [[0], [4, 4, 4]]) {
      const { state } = solo('普通翠鸟', 2, { state: { tower } })
      expect(state).toMatchObject({ tower, wait: { kind: 'dice', left: 1, only: [3], stash: true } })
      expect(why(state, take(0, tower[0]!))).toContain('拿不了')
      // 不想掷也可以放弃，骰塔不动
      expect(act(state, PASS).state).toMatchObject({ wait: null, tower })
      const hit = act(state, REROLL, 0, luck(state, REROLL, (t) => t.includes(3))).state
      expect(hit.wait).toMatchObject({ kind: 'dice', only: [3] })
      expect(act(hit, take(hit.tower.indexOf(3), 3)).state.sides[0]!.rows[2]![0]!.stored).toBe(1)
      // 掷完还是没有：技能到此为止，轮到下家
      const miss = act(state, REROLL, 0, luck(state, REROLL, (t) => !t.includes(3) && new Set(t).size > 1))
      expect(miss.state).toMatchObject({ wait: null, turn: 1 })
      expect(miss.state.tower).toHaveLength(5)
      expect(miss.events.map((e) => e.type)).toContain('none')
    }
    // 掷出来又全都一样：还能再掷
    const { state } = solo('黑鸢', 1, { state: { tower: [2] } })
    expect(act(state, REROLL, 0, luck(state, REROLL, (t) => new Set(t).size === 1 && t[0]! < 3)).state.wait).toMatchObject({ kind: 'dice', only: [3, 4] })
  })
  it('重掷只由传入的随机数决定，同样的输入得到同样的骰面', () => {
    const { state } = solo('普通翠鸟', 2, { state: { tower: [0] } })
    for (let rand = 1; rand < 20; rand++) expect(act(state, REROLL, 0, rand)).toEqual(act(state, REROLL, 0, rand))
  })
  it('喜鹊可以重复限定食物的技能来重掷', () => {
    const x = solo('喜鹊', 0, { more: [bird('黑鸢')], state: { tower: [1, 1] } }).state
    expect(x.wait).toMatchObject({ kind: 'echo', cols: [1] })
    expect(act(x, { type: 'echo', col: 1 }).state.wait).toMatchObject({ kind: 'dice', only: [3, 4] })
  })
  it('sweep 没有要的、但剩下的全都一样时，问要不要先重掷再收', () => {
    const s = cast('乌鸫', 0, { state: { tower: [3, 3] } }).state, use: WingAction = { type: 'use' }
    expect(s).toMatchObject({ tower: [3, 3], wait: { kind: 'use', op: { do: 'sweep' } } })
    expect(act(s, PASS).state).toMatchObject({ wait: null, tower: [3, 3], turn: 1 })
    const hit = act(s, use, 0, luck(s, use, (t) => t.filter((f) => f === 0 || f === 5).length === 2)).state
    expect(hit.sides[0]!.food[0]).toBe(3 - 1 + 2)
    expect(hit.tower).toHaveLength(3)
    const miss = act(s, use, 0, luck(s, use, (t) => !t.some((f) => f === 0 || f === 5) && new Set(t).size > 1)).state
    expect(miss).toMatchObject({ wait: null, turn: 1 })
    expect(miss.sides[0]!.food[0]).toBe(2)
    // 塔里有要的就直接收，剩下几面不同时照旧跳过
    expect(cast('乌鸫', 0, { state: { tower: [3, 2] } }).state.wait).toBeNull()
  })
  it('AI 遇到可以先重掷的限定食物：三档都会重掷，不卡住', () => {
    for (const level of levels) for (const start of [solo('普通翠鸟', 2, { state: { tower: [0] } }).state, solo('黑鸢', 1, { state: { tower: [2, 2] } }).state]) {
      const a = engine.ai(engine.view!(start, 0), 0, level, rngFrom(3))
      expect(a, level).toEqual(REROLL)
      let s = act(start, a).state
      for (let guard = 0; s.wait && s.turn === 0; guard++) { expect(guard).toBeLessThan(20); s = act(s, engine.ai(engine.view!(s, 0), 0, level, rngFrom(guard + 1)), 0, guard + 1).state }
      expect(s.turn).toBe(1)
    }
  })
  it('egg 在自己身上下蛋，满了就停', () => {
    expect(solo('珠颈斑鸠', 1, { eggs: 1 }).state.sides[0]!.rows[1]![0]!.eggs).toBe(2)
    const full = act(table({ rows: [[], [bird('珠颈斑鸠', { eggs: 3 })], []] }), activate(1))
    expect(full.state.sides[0]!.rows[1]![0]!.eggs).toBe(3)
    expect(full.state.turn).toBe(1)
  })
  it('eggs 选鸟下蛋，限定巢型时星型也算', () => {
    const { state } = solo('戴胜', 1, { more: [bird('云雀'), bird('大杜鹃')] })
    expect(state.wait).toMatchObject({ kind: 'eggs', left: 1, nest: 'hole' })
    expect(why(state, { type: 'eggs', at: [6] })).toContain('巢型')
    expect(act(state, { type: 'eggs', at: [7] }).state.sides[0]!.rows[1]![2]!.eggs).toBe(1)
    expect(solo('大杜鹃', 1).state.wait).toMatchObject({ kind: 'eggs', nest: null })
  })
  it('brood 同巢型每只各下 1 蛋，不超容量', () => {
    const x = cast('红腹锦鸡', 0, { spot: [[], [bird('云雀', { eggs: 4 }), bird('环颈雉'), bird('麻雀'), bird('大杜鹃')], []] }).state.sides[0]!
    expect(x.rows[1]!.map((p) => p.eggs)).toEqual([4, 1, 0, 1])
    expect(x.rows[0]![0]!.eggs).toBe(1)
  })
  it('draw 从牌堆自动抽，或者明牌任选', () => {
    expect(solo('黑水鸡', 2).state.sides[0]!.hand).toEqual([20])
    expect(act(solo('反嘴鹬', 2).state, { type: 'card', from: 0 }).state.sides[0]!.hand).toEqual([40])
  })
  it('sift 抽 2 弃 1，不能不弃', () => {
    const { state } = solo('白鹭', 2)
    expect(state.sides[0]!.hand).toEqual([20, 19])
    expect(why(state, PASS)).toContain('必须弃')
    expect(why(state, { type: 'cards', cards: [20, 19] })).toContain('需要弃 1')
    const x = act(state, { type: 'cards', cards: [19] }).state
    expect(x.sides[0]!.hand).toEqual([20])
    expect(x.discard).toContain(19)
  })
  it('tuck 垫手牌并拿附赠；手牌空时自动跳过', () => {
    const draw = act(solo('麻雀', 1, { hand: ['金雕'] }).state, { type: 'cards', cards: [id('金雕')] }).state.sides[0]!
    expect(draw.rows[1]![0]!.tucked).toBe(1)
    expect(draw.hand).toEqual([20])
    expect(act(solo('蓝喉蜂虎', 1, { hand: ['金雕'] }).state, { type: 'cards', cards: [id('金雕')] }).state.sides[0]!.rows[1]![0]).toMatchObject({ tucked: 1, eggs: 1 })
    expect(act(solo('家燕', 2, { hand: ['金雕'] }).state, { type: 'cards', cards: [id('金雕')] }).state.sides[0]!.food[0]).toBe(1)
    const none = solo('麻雀', 1)
    expect(none.state.wait).toBeNull()
    expect(none.state.turn).toBe(1)
    expect(why(solo('麻雀', 1, { hand: ['金雕'] }).state, { type: 'cards', cards: [id('雕鸮')] })).toContain('不在你手里')
  })
  it('flock 垫牌堆顶；要付食物的先问', () => {
    expect(solo('普通楼燕', 0).state.sides[0]!.rows[0]![0]!.tucked).toBe(1)
    const { state } = solo('大天鹅', 2, { food: [0, 1, 0, 0, 0] })
    expect(state.wait).toMatchObject({ kind: 'use' })
    const x = act(state, { type: 'use' }).state.sides[0]!
    expect(x.rows[2]![0]!.tucked).toBe(2)
    expect(x.food[1]).toBe(0)
    expect(solo('大天鹅', 2).state.wait).toBeNull()
  })
  it('store 储粮；付食物的可以不用', () => {
    expect(solo('大斑啄木鸟', 0).state.sides[0]!.rows[0]![0]!.stored).toBe(1)
    const { state } = solo('星鸦', 0, { food: [0, 1, 0, 0, 0] })
    expect(act(state, { type: 'use' }).state.sides[0]!.rows[0]![0]!.stored).toBe(2)
    expect(act(state, PASS).state.sides[0]).toMatchObject({ food: [0, 1, 0, 0, 0] })
  })
  it('cast 掷骰储粮，存的数量等于掷出的数量', () => {
    let hits = 0
    for (let r = 1; r <= 40; r++) {
      const s = act(table({ rows: [[], [bird('纵纹腹小鸮')], []] }), activate(1)).state, x = act(s, PASS, 0, r), e = x.events.find((v) => v.type === 'cast')!
      expect(e.hit).toBe((e.faces as number[]).filter((f) => f === 4).length)
      expect(x.state.sides[0]!.rows[1]![0]!.stored).toBe(e.hit)
      hits += e.hit
    }
    expect(hits).toBeGreaterThan(5)
  })
  it('hunt 翼展小于标明值才垫，否则弃掉', () => {
    const small = solo('长耳鸮', 1, { state: { deck: [id('麻雀')] } }).state
    expect(small.sides[0]!.rows[1]![0]!.tucked).toBe(1)
    const big = solo('长耳鸮', 1, { state: { deck: [1, 2, id('大天鹅')] } }).state
    expect(big.sides[0]!.rows[1]![0]!.tucked).toBe(0)
    expect(big.discard).toContain(id('大天鹅'))
  })
  it('share 所有人各得一份，自己多一份；可以不用', () => {
    const food = solo('灰喜鹊', 0, { players: 3 }).state
    expect(act(food, { type: 'use' }).state.sides.map((p) => p.food[2])).toEqual([2, 1, 1])
    expect(act(food, PASS).state.sides.map((p) => p.food[2])).toEqual([0, 0, 0])
    expect(act(solo('绿头鸭', 2, { players: 3 }).state, { type: 'use' }).state.sides.map((p) => p.hand.length)).toEqual([2, 1, 1])
  })
  it('trade 弃 1 蛋换食物或鸟卡；没有蛋就跳过', () => {
    let s = solo('渡鸦', 0, { eggs: 1 }).state
    expect(s.wait).toMatchObject({ kind: 'spend' })
    expect(why(s, { type: 'spend', at: 1 })).toContain('没有蛋')
    s = go(s, { type: 'spend', at: 0 })
    expect(s.wait).toMatchObject({ kind: 'dice', left: 2 })
    expect(s.sides[0]!.rows[0]![0]!.eggs).toBe(0)
    expect(go(solo('小䴙䴘', 2, { eggs: 1 }).state, { type: 'spend', at: 10 }).wait).toMatchObject({ kind: 'cards', left: 2 })
    expect(solo('渡鸦', 0).state.wait).toBeNull()
  })
  it('echo 重复同排另一只棕色鸟，收获归那只鸟；不能互相重复', () => {
    const { state } = solo('喜鹊', 0, { more: [bird('大斑啄木鸟'), bird('乌鸫'), bird('喜鹊')] })
    expect(state.wait).toMatchObject({ kind: 'echo', cols: [1] })
    expect(why(state, { type: 'echo', col: 2 })).toContain('不能重复')
    const x = act(state, { type: 'echo', col: 1 }).state
    expect(x.sides[0]!.rows[0]![1]!.stored).toBe(1)
    expect(x.turn).toBe(1)
    expect(solo('喜鹊', 0, { more: [bird('喜鹊')] }).state.wait).toBeNull()
  })
  it('bonus 抽 2 张奖励卡必须留 1 张', () => {
    const s = cast('绿孔雀', 0).state
    expect(s.sides[0]!.offer).toHaveLength(2)
    expect(why(s, PASS)).toContain('必须留下')
    const x = act(s, { type: 'bonus', card: s.sides[0]!.offer[1]! }).state
    expect(x.sides[0]).toMatchObject({ bonus: [s.sides[0]!.offer[1]], offer: [] })
    expect(x.bonusDeck).toHaveLength(s.bonusDeck.length + 1)
  })
  it('again 只能往同一排再打 1 只，不多扣行动次数；没有打得出的就跳过', () => {
    const s = cast('黄腰柳莺', 0, { hand: ['乌鸫'], spot: [[], [bird('云雀', { eggs: 1 })], []] }).state
    expect(s.wait).toMatchObject({ kind: 'again', row: 0 })
    const a = { type: 'play', card: id('乌鸫'), food: [1, 0, 0, 0, 0], eggs: [5] }
    expect(why(s, { ...a, row: 1 })).toContain('刚才那一排')
    const x = act(s, { ...a, row: 0 } as WingAction).state
    expect(x.sides[0]!.rows[0]).toHaveLength(2)
    expect(x.sides[0]!.left).toBe(7)
    expect(x.turn).toBe(1)
    expect(cast('黄腰柳莺', 0).state.wait).toBeNull()
  })
})

describe('粉色技能', () => {
  const other = (name: string, row: number, extra: Partial<Perch> = {}) => { const rows: Perch[][] = [[], [], []]; rows[row] = [bird(name, extra)]; return { rows } }
  it('五种时机都会自动结算', () => {
    const forage = go(table({ other: other('夜鹭', 0) }), activate(0), PASS)
    expect(forage.sides[1]!.food[3]).toBe(2)
    const lay = go(table({ rows: [[bird('乌鸫')], [], []], other: other('云雀', 1) }), activate(1), PASS)
    expect(lay.sides[1]!.rows[1]![0]!.eggs).toBe(2)
    const draw = go(table({ other: other('红嘴鸥', 2) }), activate(2), PASS)
    expect(draw.sides[1]!.hand).toHaveLength(1)
    const play = cast('白头鹎', 0, { other: other('北红尾鸲', 0) }).state
    expect(play.sides[1]!.food).toEqual([1, 0, 1, 0, 0])
    const tuck = go(table({ rows: [[], [bird('麻雀')], []], hand: ['金雕'], other: other('牛背鹭', 1) }), activate(1), PASS, { type: 'cards', cards: [id('金雕')] })
    expect(tuck.sides[1]!.rows[1]![0]!.tucked).toBe(2)
  })
  it('自己行动不触发，每轮只触发一次，下一轮恢复', () => {
    const own = go(table({ rows: [[bird('夜鹭')], [], []] }), activate(0), PASS)
    expect(own.sides[0]!.food[3]).toBe(0)
    let s = go(table({ other: other('夜鹭', 0) }), activate(0), PASS)
    expect(s.sides[1]!.rows[0]![0]!.used).toBe(true)
    s = go({ ...s, turn: 0 }, activate(0), PASS)
    expect(s.sides[1]!.food[3]).toBe(2)
    // 把这一轮走完，标记清掉，可以再触发
    s = { ...s, turn: 0, sides: s.sides.map((p, i) => ({ ...p, left: i ? 0 : 1 })) }
    s = go(s, activate(2), PASS)
    expect(s.round).toBe(1)
    expect(s.sides[1]!.rows[0]![0]!.used).toBe(false)
    s = go({ ...s, turn: 0 }, activate(0), PASS)
    expect(s.sides[1]!.food[3]).toBe(4)
  })
  it('没有收获时不算用过', () => {
    const s = go(table({ rows: [[bird('乌鸫')], [], []], other: other('云雀', 1, { eggs: 4 }) }), activate(1), PASS)
    expect(s.sides[1]!.rows[1]![0]!.used).toBe(false)
  })
})

describe('牌堆空', () => {
  const empty = { deck: [], discard: [] }
  it('弃牌洗回来接着抽', () => {
    const x = solo('黑水鸡', 2, { state: { deck: [], discard: [5, 6, 7] } })
    expect(x.events.some((e) => e.type === 'shuffle')).toBe(true)
    expect(x.state.sides[0]!.hand).toHaveLength(1)
    expect(x.state.discard).toHaveLength(0)
  })
  it('两边都空：抽牌、捕猎、垫牌堆都没有收获，流程照走', () => {
    for (const [name, row] of [['黑水鸡', 2], ['白鹭', 2], ['长耳鸮', 1], ['普通楼燕', 0]] as const) {
      const { state } = solo(name, row, { state: empty })
      expect(state.wait).toBeNull()
      expect(state.turn).toBe(1)
      expect(tally(state.sides[0]!).tucked).toBe(0)
    }
    expect(go(table({ state: { ...empty, tray: [0, 0, 0] } }), activate(2)).turn).toBe(1)
    const s = act(table({ state: { ...empty, tray: [40, 0, 0] }, rows: [[], [], [bird('反嘴鹬'), bird('反嘴鹬')]] }), activate(2, [0, 1])).state
    expect(why(s, { type: 'card', from: 3 })).toContain('空了')
    expect(act(s, { type: 'card', from: 0 }).state.turn).toBe(1)
  })
})

describe('轮次目标', () => {
  it('名次得分，后面的轮更高；并列都拿该名次，后面的名次空出；数量 0 不得分', () => {
    expect(goalPoints(0, [3, 2, 1, 0])).toEqual([4, 2, 1, 0])
    expect(goalPoints(3, [3, 2, 1, 0])).toEqual([8, 5, 2, 0])
    expect(goalPoints(1, [2, 2, 1, 0])).toEqual([5, 5, 1, 0])
    expect(goalPoints(1, [3, 2, 2, 1])).toEqual([5, 3, 3, 0])
    expect(goalPoints(2, [2, 2, 2, 2])).toEqual([6, 6, 6, 6])
    expect(goalPoints(2, [0, 0])).toEqual([0, 0])
    expect(goalPoints(3, [9, 3, 0], 'count')).toEqual([5, 3, 0])
    for (let r = 1; r < 4; r++) expect(GOAL_POINTS[r]![0]).toBeGreaterThan(GOAL_POINTS[r - 1]![0]!)
  })
  it('每种目标都数得对', () => {
    const side = table({ rows: [[bird('白头鹎', { eggs: 4 }), bird('雕鸮')], [bird('大杜鹃', { eggs: 2, tucked: 2 }), bird('麻雀', { eggs: 1 })], [bird('普通翠鸟', { eggs: 1, stored: 3 })]] }).sides[0]!
    const n = Object.fromEntries(GOALS.map((g) => [g.name, goalCount(side, g.goal)]))
    expect(n).toEqual({ 碗巢有蛋: 2, 洞巢有蛋: 3, 地面巢有蛋: 1, 平台巢有蛋: 1, 森林的鸟: 2, 草原的鸟: 2, 湿地的鸟: 1, 森林的蛋: 4, 草原的蛋: 3, 湿地的蛋: 1, 成套蛋: 1, 储粮垫卡: 5, 最长一排: 2, 小型鸟: 3, 大型鸟: 1, 满窝: 2 })
  })
  it('一轮结束：结算、换明牌、先手顺移、行动次数按 8/7/6/5', () => {
    expect(TURNS).toEqual([8, 7, 6, 5])
    const s = table({ rows: [[bird('乌鸫')], [], []], state: { goals: [4, 5, 6, 12] } })
    const last = { ...s, sides: s.sides.map((p, i) => ({ ...p, left: i ? 0 : 1 })) }, x = go(last, activate(2), PASS)
    expect(x).toMatchObject({ round: 1, first: 1, turn: 1, counts: [[1, 0]] })
    expect(x.sides.map((p) => p.goals)).toEqual([[4], [0]])
    expect(x.sides.map((p) => p.left)).toEqual([7, 7])
    expect(x.discard.slice(0, 3).sort()).toEqual([40, 41, 42])
    expect(x.tray.some((c) => [40, 41, 42].includes(c))).toBe(false)
  })
})

describe('终局', () => {
  const final = (food: number[][], extra: Partial<Side>[] = []) => { const s = table({ state: { phase: 'over' } }); return { ...s, sides: s.sides.map((p, i) => ({ ...p, food: food[i]!, ...extra[i] })) } }
  it('同分比剩余食物，再同则并列', () => {
    expect(engine.result(final([[2, 0, 0, 0, 0], [1, 0, 0, 0, 0]]))!.winners).toEqual([0])
    expect(engine.result(final([[1, 0, 0, 0, 0], [0, 0, 0, 1, 0]]))!.winners).toEqual([0, 1])
    expect(engine.result(final([[9, 0, 0, 0, 0], [0, 0, 0, 0, 0]], [{}, { goals: [1] }]))!.winners).toEqual([1])
  })
  it('六项各算各的', () => {
    const rows = [[bird('白头鹎', { eggs: 2, tucked: 3, stored: 4 })], [], []], s = final([[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], [{ rows, goals: [4, 0, 6, 8], bonus: [1] }])
    expect(tally(s.sides[0]!)).toEqual({ birds: 3, bonus: 2, goals: 18, eggs: 2, stored: 4, tucked: 3, total: 32 })
  })
})

describe('自对弈', () => {
  const seen = new Set<string>()
  const cards = (s: WingState) => s.deck.length + s.discard.length + s.tray.filter(Boolean).length + sum(s.sides.map((p) => p.hand.length + perches(p).length + sum(perches(p).map((x) => x.tucked))))
  function check(s: WingState, a: WingAction) {
    seen.add(a.type)
    expect(cards(s)).toBe(s.sides.length > 2 ? 96 : 48)
    for (const p of s.sides) {
      expect(p.food.every((n) => n >= 0)).toBe(true)
      for (const row of p.rows) expect(row.length).toBeLessThanOrEqual(5)
      for (const x of perches(p)) { expect(x.eggs).toBeGreaterThanOrEqual(0); expect(x.eggs).toBeLessThanOrEqual(birdOf(x.card).eggs) }
    }
    expect(s.tower.length).toBeGreaterThan(0)
  }
  it.each([2, 3, 4])('%i 人局能打完：每人 26 次行动，六项相加等于总分', (n) => {
    for (const difficulty of ['easy', 'normal'] as const) for (const s of playToEnd(engine, n, { seeds: 3, difficulty, check })) {
      expect(s.counts).toHaveLength(4)
      expect(s.sides.every((p) => p.left === 0 && p.goals.length === 4)).toBe(true)
      const { scores } = engine.result(s)!, rows = summarize(s).breakdown!.filter((r) => !r.plain)
      expect(rows).toHaveLength(6)
      scores!.forEach((v, i) => { expect(sum(rows.map((r) => r.values[i]!))).toBe(v); expect(v).toBeGreaterThan(20); expect(v).toBeLessThan(200) })
    }
  })
  it('大师能打完，计数房规也能打完', () => {
    playToEnd(engine, 2, { seeds: 1, difficulty: 'hard', check })
    for (const s of playToEnd(engine, 3, { seeds: 2, options: { goals: 'count' }, check })) for (const p of s.sides) expect(p.goals.every((g) => g <= 5)).toBe(true)
  })
  it('每人主行动次数正好 26', () => {
    const rng = rngFrom(5), n = 3, turns = Array<number>(n).fill(0)
    let s = start(engine, n, {}, 8).state
    while (!engine.result(s)) {
      const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, 'normal', rng)
      if (a.type === 'act' || (a.type === 'play' && s.wait?.kind !== 'again')) turns[seat]!++
      s = act(s, a, seat, Math.floor(rng() * 2 ** 32)).state
    }
    expect(turns).toEqual([26, 26, 26])
  })
  it('自对弈覆盖到全部动作类型', () => {
    playToEnd(engine, 4, { seeds: 3, seedFrom: 40, check })
    expect([...seen].sort()).toEqual(['act', 'bonus', 'card', 'cards', 'dice', 'echo', 'eggs', 'food', 'keep', 'pass', 'play', 'reroll', 'spend', 'use'])
  })
})

describe('AI', () => {
  /** 一位 a 对其余 b，座位轮换 */
  function duel(a: Difficulty, b: Difficulty, games: number, from: number, players = 2) {
    let win = 0, mine = 0, theirs = 0, slowest = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(from + g), at = g % players
      let s = start(engine, players, {}, from + g).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, t = performance.now(), action = engine.ai(engine.view!(s, seat), seat, seat === at ? a : b, rng)
        slowest = Math.max(slowest, performance.now() - t)
        s = engine.reduce(s, seat, action, ctx(Math.floor(rng() * 2 ** 32))).state
      }
      const { winners, scores } = engine.result(s)!
      if (winners.includes(at)) win += 1 / winners.length
      mine += scores![at]!
      theirs += (sum(scores!) - scores![at]!) / (players - 1)
    }
    return { rate: win / games, mine: mine / games, theirs: theirs / games, slowest }
  }
  it('普通胜过轻松，分数在合理区间', () => {
    const r = duel('normal', 'easy', 40, 100)
    expect(r.rate).toBeGreaterThan(0.6)
    expect(r.mine).toBeGreaterThan(75)
    expect(r.mine).toBeLessThan(120)
    expect(r.theirs).toBeGreaterThan(55)
  })
  it('大师明显胜过轻松和普通', () => {
    const easy = duel('hard', 'easy', 6, 300), normal = duel('hard', 'normal', 10, 500)
    expect(easy.rate).toBeGreaterThanOrEqual(0.8)
    expect(normal.rate).toBeGreaterThanOrEqual(0.5)
    expect(normal.mine).toBeGreaterThan(normal.theirs)
  })
})

describe('隐藏信息', () => {
  it('别人的手牌、奖励卡、开局选择和牌堆都不下发，只给张数', () => {
    const rng = rngFrom(77), n = 3
    let s = start(engine, n, {}, 21).state, steps = 0
    while (!engine.result(s)) {
      const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, 'normal', rng), r = act(s, a, seat, Math.floor(rng() * 2 ** 32))
      s = r.state
      if (engine.result(s)) break
      steps++
      for (const viewer of [0, 1, 2, null]) {
        const v = JSON.parse(JSON.stringify(engine.view!(s, viewer))) as WingState
        expect([...v.deck, ...v.discard, ...v.bonusDeck].every((c) => c === 0)).toBe(true)
        expect(v.deck).toHaveLength(s.deck.length)
        v.sides.forEach((p, i) => {
          expect(p.hand).toHaveLength(s.sides[i]!.hand.length)
          if (i === viewer) { expect(p).toEqual(s.sides[i]); return }
          expect([...p.hand, ...p.bonus, ...p.offer].every((c) => c === 0)).toBe(true)
          expect(v.picks.value[i]).toBeNull()
        })
        for (const e of engine.viewEvents!(r.events, viewer, s)) {
          if (e.type === 'draw' && e.from === 3 && e.seat !== viewer) expect((e.cards as number[]).every((c) => c === 0)).toBe(true)
          // 垫手牌、弃手牌、留奖励卡只说数量
          if (['tuck', 'drop', 'bonus', 'ready'].includes(e.type)) { expect(e).not.toHaveProperty('card'); expect(e).not.toHaveProperty('cards') }
        }
      }
    }
    expect(steps).toBeGreaterThan(100)
    expect(engine.view!(s, null).sides.every((p) => p.hand.every(Boolean) && p.bonus.every(Boolean))).toBe(true)
  })
  it('玩家条的分数在终局前不含奖励卡', () => {
    const s = table({ rows: [[bird('白头鹎')], [], []] }), x = { ...s, sides: s.sides.map((p, i) => (i ? p : { ...p, bonus: [1] })) }
    expect(engine.score!(x, 0)).toBe(3)
    expect(engine.score!({ ...x, phase: 'over' }, 0)).toBe(5)
  })
})

describe('健壮性', () => {
  it('畸形动作都给出原因，不抛错', () => {
    const junk: unknown[] = [null, undefined, 1, 'act', [], {}, { type: null }, { type: 'nope' }]
    const values: unknown[] = [undefined, null, -1, 0.5, 99, '1', [], [null], [1.5], [-1], {}, [{}], [{ die: 0 }], [{ die: 0.5, food: 0 }], Array(50).fill(0), NaN]
    const keys: Record<string, string[]> = { keep: ['birds', 'foods', 'bonus'], play: ['card', 'row', 'food', 'eggs'], act: ['row', 'skip'], dice: ['take'], food: ['food'], eggs: ['at'], card: ['from'], cards: ['cards'], spend: ['at'], echo: ['col'], bonus: ['card'] }
    for (const [type, fields] of Object.entries(keys)) for (const v of values) for (const f of fields) junk.push({ type, [f]: v }, { type, ...Object.fromEntries(fields.map((k) => [k, v])) })
    const rng = rngFrom(4)
    const states: WingState[] = [start(engine, 2, {}, 6).state], kinds = new Set<string>()
    for (const seed of [6, 7, 8, 9]) {
      let s = start(engine, 2, {}, seed).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, 'normal', rng), ctx(Math.floor(rng() * 2 ** 32))).state
        if (s.wait && !kinds.has(s.wait.kind)) { kinds.add(s.wait.kind); states.push(s) }
      }
      if (seed === 9) states.push(s)
    }
    for (const x of states) for (const a of junk) for (const seat of [0, 1, 9]) {
      const reason = why(x, a, seat)
      // 极少数随手写的动作恰好合法（例如一颗都不跳过），那也必须能执行
      if (reason === null) expect(() => engine.reduce(x, seat, a as WingAction, ctx())).not.toThrow()
      else expect(typeof reason).toBe('string')
    }
    expect(kinds.size).toBeGreaterThan(6)
  })
  it('没轮到、对局结束都会拒绝', () => {
    expect(why(table(), activate(0), 1)).toContain('还没轮到')
    expect(why(table({ state: { phase: 'over' } }), activate(0))).toContain('结束')
    expect(why(table(), PASS)).toContain('四种行动')
    expect(why(act(table(), activate(0)).state, activate(1))).toContain('先完成')
  })
  it('解说每一个动作都通顺，完整局面与脱敏局面都不报错', () => {
    for (const level of levels.slice(0, 2)) {
      const rng = rngFrom(31)
      let s = start(engine, 3, {}, 12).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, level, rng)
        for (const v of [s, engine.view!(s, seat), engine.view!(s, (seat + 1) % 3), engine.view!(s, null)]) {
          const e = explain(v, seat, a)
          expect(`${e.text}${e.why ?? ''}${JSON.stringify(e.targets ?? [])}`).not.toMatch(/undefined|NaN|null/)
          expect(e.text.length).toBeGreaterThan(2)
        }
        s = engine.reduce(s, seat, a, ctx(Math.floor(rng() * 2 ** 32))).state
      }
    }
  })
  it('座位数与默认设置', () => {
    for (const n of [2, 3, 4]) expect(engine.init(seats(n), 1, engine.defaultOptions, 0).sides).toHaveLength(n)
    expect(engine.init(seats(2), 1, { goals: 'x' } as unknown as WingOptions, 0).options.goals).toBe('rank')
  })
})

/** 把界面摆出来，正等着别人走；改 s 就换成别的时候 */
function bench(state: WingState, over: object = {}) {
  const s = shallowReactive({ mode: 'local', state, players: state.sides.map((_, seat) => ({ seat, id: `p${seat}`, name: `P${seat}`, kind: seat ? 'ai' : 'human', connected: true, avatar: null })), mySeat: 0, active: [1], isMyTurn: false, busy: false, result: null as object | null, dispatch() {}, onEvents: () => () => {}, ...over })
  const app = createApp({ render: () => h(View, { session: s as never, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  return { s, count: async (selector: string) => { await nextTick(); return document.querySelectorAll(selector).length }, close: () => { app.unmount(); document.body.replaceChildren() } }
}
describe('等别人走的时候', () => {
  const nest = (rows: Perch[][]): WingState => { const s = structuredClone(start(engine, 3).state); s.phase = 'play'; s.turn = 1; s.sides[0]!.rows = rows; s.sides[1]!.rows = [[bird('麻雀')], [], []]; return s }
  const looking = () => [...new Set([...document.querySelectorAll('.cock')].map((e) => e.closest<HTMLElement>('[data-slot]')?.dataset.slot))]
  it('自己的一只鸟歪头张望；轮到自己、结束、复盘、安静档都站好', async () => {
    const t = bench(nest([[bird('麻雀'), bird('乌鸫')], [], [bird('夜鹭')]]))
    // 一只鸟分两层画：垫底的墨线和上面的羽色一起转
    expect(await t.count('.cock')).toBe(2)
    expect(looking()).toEqual(['0'])
    for (const [name, on, off] of [
      ['轮到自己', () => { t.s.isMyTurn = true }, () => { t.s.isMyTurn = false }],
      ['对局结束', () => { t.s.result = { winners: [0] } }, () => { t.s.result = null }],
      ['复盘', () => { t.s.mode = 'replay' }, () => { t.s.mode = 'local' }],
      ['安静档', () => setLively('quiet'), () => setLively('normal')],
    ] as const) {
      on(); expect(await t.count('.cock'), name).toBe(0)
      off(); expect(await t.count('.cock'), `${name}之后`).toBe(2)
    }
    t.close()
  })
  it('自己还没有鸟，或者在看别人的栖息地时不动', async () => {
    const none = bench(nest([[], [], []]))
    expect(await none.count('.cock')).toBe(0)
    none.close()
    const t = bench(nest([[bird('麻雀')], [], []]))
    expect(await t.count('.cock')).toBe(2)
    document.querySelector<HTMLElement>('[data-seat="1"]')!.click()
    expect(await t.count('.cock')).toBe(0)
    t.close()
  })
})
