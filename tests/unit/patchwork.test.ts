/** 拼布艺术：数据自检、行动顺序、买布与指示物、放置、收入、皮补丁、7×7、终局，以及 AI 自对弈。 */
import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, Seat } from '../../src/games/core/types'
import patchwork from '../../src/games/patchwork'
import { CELLS, END, INCOME_AT, LEATHER, LEATHER_AT, PATCHES, SIZE, TINY } from '../../src/games/patchwork/data'
import { engine } from '../../src/games/patchwork/engine'
import { explain, outcome, summarize } from '../../src/games/patchwork/explain'
import { FABRICS } from '../../src/games/patchwork/fabrics'
import { outline, U } from '../../src/games/patchwork/outline'
import { advanceBy, buyReason, canFit, emptyOf, gridOf, incomeOf, offers, scoreOf, sewnCells, turnOf, type PwAction, type PwState, type Sewn } from '../../src/games/patchwork/rules'
import { snake, spiral } from '../../src/games/patchwork/track'
import { poses, regions } from '../../src/games/shared/polyomino'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 1, now: 0 }
const fresh = (seed = 1): PwState => start(engine, 2, {}, seed).state
const go = (s: PwState, seat: Seat, a: PwAction) => { expect(engine.validate(s, seat, a, ctx)).toBeNull(); return engine.reduce(s, seat, a, ctx) }
const refuse = (s: PwState, seat: Seat, a: unknown) => { const reason = engine.validate(s, seat, a as PwAction, ctx); expect(reason).toMatch(/[\u4e00-\u9fa5]/); return reason }
const ADVANCE: PwAction = { type: 'advance' }
const buy = (pick: number, row = 0, col = 0, turn = 0, flipped = false): PwAction => ({ type: 'buy', pick, turn, flipped, row, col })
/** 用皮补丁把指定的格子垫满，直接造出想要的局面 */
const pad = (test: (row: number, col: number) => boolean): Sewn[] => Array.from({ length: CELLS }, (_, i) => ({ id: LEATHER, turn: 0, flipped: false, row: Math.floor(i / SIZE), col: i % SIZE })).filter((p) => test(p.row, p.col))
interface Seed { at?: [number, number]; buttons?: [number, number]; sewn?: [Sewn[], Sewn[]]; ring?: number[]; top?: Seat; leathers?: number[]; square?: Seat | null; first?: Seat | null; holding?: Seat | null }
function table({ at = [0, 0], buttons = [5, 5], sewn = [[], []], ...rest }: Seed = {}): PwState {
  return { ...fresh(), top: 0, leathers: LEATHER_AT.filter((x) => x > Math.max(...at)), ...rest, players: [0, 1].map((i) => ({ at: at[i]!, buttons: buttons[i]!, sewn: sewn[i]! })) }
}
/** 有收入的布，摆在角落里只为提供收入 */
const earning = (id: number, row = 0, col = 0): Sewn => ({ id, turn: 0, flipped: false, row, col })
const byIncome = (n: number) => PATCHES.find((p) => p.income === n)!.id

describe('33 块布的数据', () => {
  it('数量、数值范围与形状大小', () => {
    expect(PATCHES).toHaveLength(33)
    PATCHES.forEach((p, i) => {
      expect(p.id).toBe(i)
      expect(p.cells.length).toBeGreaterThanOrEqual(2); expect(p.cells.length).toBeLessThanOrEqual(8)
      expect(p.price).toBeGreaterThanOrEqual(0); expect(p.price).toBeLessThanOrEqual(10)
      expect(p.time).toBeGreaterThanOrEqual(1); expect(p.time).toBeLessThanOrEqual(6)
      expect(p.income).toBeGreaterThanOrEqual(0); expect(p.income).toBeLessThanOrEqual(3)
      for (const v of [p.price, p.time, p.income]) expect(Number.isInteger(v)).toBe(true)
    })
    expect(PATCHES[TINY]).toMatchObject({ price: 2, time: 1, income: 0 })
    expect(PATCHES.filter((p) => p.cells.length === 2)).toHaveLength(1)
  })
  it('每块布连成一片，33 个形状旋转翻面后也互不相同', () => {
    const keys = PATCHES.map((p) => {
      const on = new Set(p.cells.map(([r, c]) => `${r},${c}`))
      expect(on.size).toBe(p.cells.length)
      expect(regions(SIZE, SIZE, (r, c) => (on.has(`${r},${c}`) ? 1 : null))).toHaveLength(1)
      return poses(p.cells).map((x) => [...x.cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]).join('|')).sort()[0]
    })
    expect(new Set(keys).size).toBe(33)
  })
  it('越大的布通常越贵或越费时，收入 3 的稀少', () => {
    const cost = (low: number, high: number) => { const list = PATCHES.filter((p) => p.cells.length >= low && p.cells.length <= high); return list.reduce((n, p) => n + p.price + p.time, 0) / list.length }
    expect(cost(4, 5)).toBeGreaterThan(cost(2, 3)); expect(cost(6, 8)).toBeGreaterThan(cost(4, 5))
    const rich = PATCHES.filter((p) => p.income === 3)
    expect(rich.length).toBeGreaterThan(0); expect(rich.length).toBeLessThanOrEqual(5)
    for (const p of rich) expect(p.price + p.time).toBeGreaterThanOrEqual(13)
    // 两床被子一共 162 格，布的总面积要差不多够用
    const total = PATCHES.reduce((n, p) => n + p.cells.length, 0)
    expect(total).toBeGreaterThan(150); expect(total).toBeLessThan(185)
  })
  it('布料名字各不相同，外加一块皮补丁', () => { expect(FABRICS).toHaveLength(LEATHER + 1); expect(new Set(FABRICS.map((f) => f.name)).size).toBe(LEATHER + 1) })
})

describe('开局', () => {
  it('随机一圈布，指示物停在两格小块后面', () => {
    const orders = new Set<string>(), firsts = new Set<number>()
    for (let seed = 1; seed <= 30; seed++) {
      const s = fresh(seed)
      expect([...s.ring].sort((a, b) => a - b)).toEqual(PATCHES.map((p) => p.id))
      expect(s.ring.at(-1)).toBe(TINY)
      expect(s.players).toEqual([0, 1].map(() => ({ at: 0, buttons: 5, sewn: [] })))
      expect(engine.active(s)).toEqual([s.top])
      expect(engine.score!(s, 0)).toBe(5 - 162)
      orders.add(s.ring.join()); firsts.add(s.top)
    }
    expect(orders.size).toBe(30); expect(firsts.size).toBe(2)
  })
})

describe('轮到谁', () => {
  it('落后的人行动，不论座位', () => { expect(turnOf(table({ at: [7, 3] }))).toBe(1); expect(turnOf(table({ at: [3, 7] }))).toBe(0) })
  it('同格时后到的人先动', () => {
    const [short] = PATCHES.filter((p) => p.time === 3 && p.price <= 5)
    const s = table({ at: [2, 5], ring: [short!.id, 1, 2, 3], buttons: [10, 10], top: 1 })
    const { state } = go(s, 0, buy(0))
    expect(state.players.map((p) => p.at)).toEqual([5, 5])
    expect(state.top).toBe(0); expect(engine.active(state)).toEqual([0])
    expect(refuse(state, 1, ADVANCE)).toContain('轮到')
  })
  it('还落后就连续行动，超过对手才换人', () => {
    let s = table({ at: [0, 9], buttons: [20, 5], ring: [TINY, PATCHES.find((p) => p.time === 2)!.id, 3, 4, 5] })
    s = go(s, 0, buy(0)).state
    expect(engine.active(s)).toEqual([0])
    s = go(s, 0, buy(0, 3, 0)).state
    expect(engine.active(s)).toEqual([0])
    s = go(s, 0, ADVANCE).state
    expect(s.players[0]!.at).toBe(10); expect(engine.active(s)).toEqual([1])
  })
})

describe('前进', () => {
  it.each([[0, 0, 1], [0, 4, 5], [10, 16, 7], [20, 20, 1]])('自己在 %i、对手在 %i：走 %i 格得同样多的纽扣', (mine, other, steps) => {
    const s = table({ at: [mine, other], top: 0 })
    expect(advanceBy(s, 0)).toBe(steps)
    const { state } = go(s, 0, ADVANCE)
    expect(state.players[0]).toMatchObject({ at: other + 1, buttons: 5 + steps })
    expect(state.ring).toEqual(s.ring)
  })
  it('没有布买得起或放得下时只能前进', () => {
    const dear = PATCHES.filter((p) => p.price >= 7).map((p) => p.id)
    const poor = table({ buttons: [1, 5], ring: dear })
    for (const pick of [0, 1, 2]) { expect(refuse(poor, 0, buy(pick))).toContain('还差'); expect(buyReason(poor, 0, pick)).toContain('还差') }
    expect(engine.validate(poor, 0, ADVANCE, ctx)).toBeNull()
    const full = table({ buttons: [40, 5], sewn: [pad((r, c) => (r + c) % 2 === 0), []] })
    for (const pick of [0, 1, 2]) expect(refuse(full, 0, buy(pick, 1, 1))).toContain('放得下')
    for (const level of ['easy', 'normal', 'hard'] as Difficulty[]) for (const s of [poor, full]) expect(engine.ai(s, 0, level, rngFrom(3))).toEqual(ADVANCE)
  })
})

describe('指示物与布圈', () => {
  it('买走第几块，指示物就移到那里，跳过的排到队尾', () => {
    const cheap = PATCHES.filter((p) => p.price <= 3).map((p) => p.id).slice(0, 6), [a, b, c, d, e, f] = cheap
    const s = table({ ring: cheap, buttons: [30, 30] })
    expect(offers(s)).toEqual([a, b, c])
    expect(go(s, 0, buy(0)).state.ring).toEqual([b, c, d, e, f])
    expect(go(s, 0, buy(1)).state.ring).toEqual([c, d, e, f, a])
    expect(go(s, 0, buy(2)).state.ring).toEqual([d, e, f, a, b])
  })
  it('与「一圈布加一个会走的指示物」逐步对照，包括绕圈和不足 3 块', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = rngFrom(seed)
      let s = table({ buttons: [999, 999] })
      /** 对照模型：circle 固定不动，买走的位置挖空，peg 是指示物所在的位置 */
      const circle: Array<number | null> = [...s.ring]
      let peg = -1
      while (s.ring.length) {
        const ahead: number[] = []
        for (let step = 1; step <= circle.length && ahead.length < 3; step++) { const at = (((peg + step) % circle.length) + circle.length) % circle.length; if (circle[at] !== null) ahead.push(at) }
        expect(offers(s)).toEqual(ahead.map((at) => circle[at]))
        expect(offers(s)).toHaveLength(Math.min(3, s.ring.length))
        const pick = Math.floor(rng() * ahead.length)
        if (ahead.length < 3) expect(refuse({ ...s, players: s.players.map((p) => ({ ...p, at: 0, sewn: [] })), holding: null }, s.top, buy(ahead.length))).toContain('三块')
        // 只对照布圈：每步都换一床空被子、回到起点
        s = { ...s, holding: null, players: s.players.map((p) => ({ ...p, at: 0, buttons: 999, sewn: [] })) }
        s = go(s, s.top, buy(pick)).state
        peg = ahead[pick]!
        circle[peg] = null
      }
      expect(offers(s)).toEqual([])
      expect(engine.validate({ ...s, players: s.players.map((p) => ({ ...p, at: 0 })), holding: null }, s.top, ADVANCE, ctx)).toBeNull()
    }
  })
  it('付钱、缝布、前进都算在同一步里', () => {
    const p = PATCHES[4]!, s = table({ ring: [4, 1, 2, 3], buttons: [9, 5] })
    const { state, events } = go(s, 0, buy(0, 2, 3, 1, true))
    expect(state.players[0]).toEqual({ at: p.time, buttons: 9 - p.price, sewn: [{ id: 4, turn: 1, flipped: true, row: 2, col: 3 }] })
    expect(events.map((e) => e.type)).toEqual(['buy', 'move'])
    expect(emptyOf(state.players[0]!)).toBe(81 - 4)
  })
})

describe('放置', () => {
  it('旋转、翻面后按实际占的格子判断', () => {
    // 五格 L：左上一格加下面四格
    const id = PATCHES.findIndex((p) => p.cells.join('|') === '0,0|1,0|1,1|1,2|1,3')
    const cells = (turn: number, flipped: boolean) => sewnCells({ id, turn, flipped, row: 0, col: 0 }).map((c) => c.join()).sort()
    expect(cells(0, false)).toEqual(['0,0', '1,0', '1,1', '1,2', '1,3'])
    expect(cells(1, false)).toEqual(['0,0', '0,1', '1,0', '2,0', '3,0'])
    expect(cells(2, false)).toEqual(['0,0', '0,1', '0,2', '0,3', '1,3'])
    expect(cells(0, true)).toEqual(['0,3', '1,0', '1,1', '1,2', '1,3'])
    expect(cells(1, true)).toEqual(['0,0', '1,0', '2,0', '3,0', '3,1'])
    const s = table({ ring: [id, 0, 1, 2], buttons: [20, 5] })
    // 横放宽 4 格，竖放高 4 格：同一个角落一个能放一个不能
    expect(refuse(s, 0, buy(0, 7, 6))).toContain('外面')
    expect(engine.validate(s, 0, buy(0, 5, 7, 1), ctx)).toBeNull()
    expect(refuse(s, 0, buy(0, 6, 7, 1))).toContain('外面')
    expect(engine.validate(s, 0, buy(0, 7, 5), ctx)).toBeNull()
    // 占住 (0,0)：原朝向冲突，翻面后空出那一角
    const blocked = { ...s, players: [{ ...s.players[0]!, sewn: pad((r, c) => r === 0 && c === 0) }, s.players[1]!] }
    expect(refuse(blocked, 0, buy(0))).toContain('重叠')
    expect(engine.validate(blocked, 0, buy(0, 0, 0, 0, true), ctx)).toBeNull()
  })
  it('合法与否同逐格检查一致', () => {
    const sewn = pad((r, c) => (r * 7 + c * 5) % 6 === 0), taken = new Set(sewn.map((p) => `${p.row},${p.col}`))
    for (const id of [3, 8, 16, 25, 31]) {
      const s = table({ ring: [id, 0, 1], buttons: [20, 5], sewn: [sewn, []] })
      let any = false
      for (const flipped of [false, true]) for (let turn = 0; turn < 4; turn++) for (let row = 0; row < 9; row++) for (let col = 0; col < 9; col++) {
        const fine = sewnCells({ id, turn, flipped, row, col }).every(([r, c]) => r < 9 && c < 9 && !taken.has(`${r},${c}`))
        any ||= fine
        expect(engine.validate(s, 0, buy(0, row, col, turn, flipped), ctx) === null).toBe(fine)
      }
      expect(canFit(gridOf(s.players[0]!), id)).toBe(any)
    }
  })
})

describe('收入点', () => {
  const two = byIncome(2), one = byIncome(1)
  it('走过和停在都领，没到不领，离开时不重复领', () => {
    const at = (from: number, other: number) => go(table({ at: [from, other], sewn: [[earning(two)], []], top: 0 }), 0, ADVANCE).state.players[0]!
    expect(at(2, 3)).toMatchObject({ at: 4, buttons: 5 + 2 })
    expect(at(2, 4)).toMatchObject({ at: 5, buttons: 5 + 3 + 2 })
    expect(at(2, 6)).toMatchObject({ at: 7, buttons: 5 + 5 + 2 })
    expect(at(5, 6)).toMatchObject({ at: 7, buttons: 5 + 2 })
  })
  it('一步过两个收入点领两次', () => {
    const { state, events } = go(table({ at: [4, 11], sewn: [[earning(two), earning(one, 4, 0)], []] }), 0, ADVANCE)
    expect(state.players[0]).toMatchObject({ at: 12, buttons: 5 + 8 + 3 * 2 })
    expect(events.filter((e) => e.type === 'income').map((e) => [e.at, e.amount])).toEqual([[5, 3], [11, 3]])
  })
  it('刚买的布也算进这次收入', () => {
    const p = PATCHES[two]!, s = table({ at: [4, 9], buttons: [15, 5], ring: [two, 0, 1] })
    expect(go(s, 0, buy(0)).state.players[0]!.buttons).toBe(15 - p.price + 2)
  })
  it('一共九个收入点，终点也是', () => { expect(INCOME_AT).toEqual([5, 11, 17, 23, 29, 35, 41, 47, 53]); expect(go(table({ at: [52, 53], sewn: [[earning(two)], []], leathers: [] }), 0, ADVANCE).state.players[0]!.buttons).toBe(5 + 1 + 2) })
})

describe('皮补丁', () => {
  it('第一个到的人拿走并马上放下，后来的人没有', () => {
    const s = table({ at: [24, 25] })
    const first = go(s, 0, ADVANCE)
    expect(first.state).toMatchObject({ holding: 0, leathers: [32, 38, 44, 50] })
    // 位置已经超过对手，但要先由他放完补丁
    expect(engine.active(first.state)).toEqual([0])
    expect(refuse(first.state, 0, ADVANCE)).toContain('皮补丁'); expect(refuse(first.state, 1, ADVANCE)).toContain('轮到')
    const placed = go(first.state, 0, { type: 'leather', row: 8, col: 8 }).state
    expect(placed.holding).toBeNull(); expect(emptyOf(placed.players[0]!)).toBe(80); expect(engine.active(placed)).toEqual([1])
    const second = go(placed, 1, ADVANCE).state
    expect(second.players[1]!.at).toBe(27); expect(second.holding).toBeNull(); expect(second.leathers).toEqual([32, 38, 44, 50])
  })
  it('走过也算，不必正好停在上面', () => { const s = go(table({ at: [23, 30], leathers: [...LEATHER_AT] }), 0, ADVANCE).state; expect(s.players[0]!.at).toBe(31); expect(s.holding).toBe(0) })
  it('只能放在空格上', () => {
    const s = table({ at: [27, 25], holding: 0, sewn: [pad((r) => r === 0), []] })
    expect(refuse(s, 0, { type: 'leather', row: 0, col: 3 })).toContain('盖住')
    expect(engine.validate(s, 0, { type: 'leather', row: 1, col: 3 }, ctx)).toBeNull()
    expect(refuse(table(), 0, { type: 'leather', row: 0, col: 0 })).toContain('没有皮补丁')
  })
  it('被子满了就作废，也不留给别人', () => {
    const { state, events } = go(table({ at: [25, 25], sewn: [pad(() => true), []], square: 0 }), 0, ADVANCE)
    expect(state.holding).toBeNull(); expect(state.leathers).toEqual([32, 38, 44, 50]); expect(engine.active(state)).toEqual([1])
    expect(events.find((e) => e.type === 'leather')).toMatchObject({ wasted: true })
  })
  it('最后一步拿到皮补丁时，放完才结束', () => {
    const long = PATCHES.find((p) => p.time >= 4 && p.price <= 5)!
    let s = go(table({ at: [49, END], ring: [long.id, 0, 1], first: 1, leathers: [50], top: 1 }), 0, buy(0)).state
    expect(s.players[0]!.at).toBe(END); expect(engine.result(s)).toBeNull(); expect(engine.active(s)).toEqual([0])
    s = go(s, 0, { type: 'leather', row: 8, col: 8 }).state
    expect(engine.result(s)).not.toBeNull(); expect(engine.active(s)).toEqual([])
  })
})

describe('7×7 奖励', () => {
  const inner = (r: number, c: number) => r >= 1 && r <= 7 && c >= 2 && c <= 8
  it('填满任意 7×7 立即归第一个人，后面的人没有', () => {
    const almost = pad((r, c) => inner(r, c) && !(r === 4 && c === 5))
    const s = table({ at: [27, 27], holding: 0, sewn: [almost, almost] })
    const { state, events } = go(s, 0, { type: 'leather', row: 4, col: 5 })
    expect(state.square).toBe(0); expect(events.find((e) => e.type === 'square')).toMatchObject({ seat: 0, row: 1, col: 2 })
    expect(scoreOf(state, 0) - scoreOf(s, 0)).toBe(2 + 7)
    const late = go({ ...state, holding: 1 }, 1, { type: 'leather', row: 4, col: 5 })
    expect(late.state.square).toBe(0); expect(late.events.some((e) => e.type === 'square')).toBe(false)
    expect(scoreOf(late.state, 1) - scoreOf(state, 1)).toBe(2)
  })
  it('用布填满同样算，还差一格就不算', () => {
    const hole = (r: number, c: number) => r === 4 && (c === 4 || c === 5)
    const s = table({ ring: [TINY, 1, 2], sewn: [pad((r, c) => inner(r, c) && !hole(r, c)), []] })
    expect(go(s, 0, buy(0, 4, 4)).state.square).toBe(0)
    const less = table({ ring: [TINY, 1, 2], sewn: [pad((r, c) => inner(r, c) && !hole(r, c) && !(r === 1 && c === 2)), []] })
    expect(go(less, 0, buy(0, 4, 4)).state.square).toBeNull()
  })
})

describe('终点与结算', () => {
  it('前进到终点只按实际走的格数得纽扣', () => {
    const { state } = go(table({ at: [48, END], first: 1, leathers: [] }), 0, ADVANCE)
    expect(state.players[0]).toMatchObject({ at: END, buttons: 5 + 5 }); expect(state.first).toBe(1)
  })
  it('买布超出终点的步数不走，之后不再行动', () => {
    const long = PATCHES.find((p) => p.time === 6 && p.price <= 5)!
    const { state } = go(table({ at: [51, 52], ring: [long.id, 0, 1], leathers: [] }), 0, buy(0))
    expect(state.players[0]!.at).toBe(END); expect(state.first).toBe(0); expect(engine.active(state)).toEqual([1])
    const end = go(state, 1, ADVANCE).state
    expect(end.players[1]).toMatchObject({ at: END, buttons: 6 }); expect(end.first).toBe(0)
    expect(engine.active(end)).toEqual([]); expect(refuse(end, 1, ADVANCE)).toContain('结束')
  })
  const over = (buttons: [number, number], sewn: [Sewn[], Sewn[]], first: Seat, square: Seat | null = null) => table({ at: [END, END], buttons, sewn, first, square, leathers: [] })
  it('剩余纽扣减空格两倍再加奖励', () => {
    const s = over([20, 11], [pad((r) => r < 8), pad((r) => r < 7)], 1, 1), result = engine.result(s)!
    expect(result.scores).toEqual([20 - 18, 11 - 36 + 7]); expect(result.winners).toEqual([0]); expect(result.reason).toContain('20')
  })
  it('同分时先到终点的人胜', () => {
    const quilt = pad((r) => r < 8)
    for (const first of [0, 1]) { const result = engine.result(over([9, 9], [quilt, quilt], first))!; expect(result.winners).toEqual([first]); expect(result.reason).toContain('先到终点') }
  })
})

describe('畸形动作', () => {
  it('都给出中文原因，不抛错', () => {
    const s = table({ buttons: [30, 30] }), holding = table({ at: [27, 20], holding: 0 })
    const bad = [null, undefined, 1, 'advance', [], {}, { type: 'x' }, { type: 'buy' }, { ...buy(0), pick: 3 }, { ...buy(0), pick: -1 }, { ...buy(0), pick: 0.5 }, { ...buy(0), pick: '0' }, { ...buy(0), turn: 4 }, { ...buy(0), turn: null }, { ...buy(0), flipped: 1 }, { ...buy(0), row: -1 }, { ...buy(0), col: 9 }, { ...buy(0), row: 1.5 }, { ...buy(0), row: NaN }, { type: 'leather', row: 0 }, { type: 'leather', row: 9, col: 0 }]
    for (const a of bad) { refuse(s, 0, a); refuse(holding, 0, a) }
    for (const seat of [1, 2, -1, 0.5]) refuse(s, seat, ADVANCE)
  })
})

describe('自对弈', () => {
  const invariants = (s: PwState) => {
    const used = s.players.flatMap((p) => p.sewn.map((x) => x.id)).filter((id) => id !== LEATHER)
    expect([...used, ...s.ring].sort((a, b) => a - b)).toEqual(PATCHES.map((p) => p.id))
    s.players.forEach((p, seat) => {
      expect(p.buttons).toBeGreaterThanOrEqual(0); expect(p.at).toBeLessThanOrEqual(END)
      expect(gridOf(p).filter(Boolean)).toHaveLength(81 - emptyOf(p))
      expect(p.sewn.flatMap(sewnCells)).toHaveLength(81 - emptyOf(p))
      expect(engine.score!(s, seat)).toBe(scoreOf(s, seat))
    })
  }
  it.each(['easy', 'normal', 'hard'] as Difficulty[])('%s：能打完，状态始终自洽', (difficulty) => {
    for (const s of playToEnd(engine, 2, { seeds: difficulty === 'hard' ? 2 : 12, difficulty, check: invariants })) {
      const { scores, winners } = engine.result(s)!, rows = summarize(s).breakdown!.filter((r) => !r.plain)
      expect(winners).toHaveLength(1)
      for (const seat of [0, 1]) expect(rows.reduce((n, r) => n + r.values[seat]!, 0)).toBe(scores![seat])
      expect(s.players.every((p) => p.at === END)).toBe(true); expect(s.first).not.toBeNull()
    }
  })
  it('每个动作都讲得清楚，预告与实际结果一致', () => {
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed)
      let s = fresh(seed)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, a = engine.ai(s, seat, seed % 2 ? 'normal' : 'easy', rng), e = explain(s, seat, a), next = go(s, seat, a).state
        kinds.add(a.type)
        expect(e.text.length).toBeGreaterThan(4); expect(e.why!.length).toBeGreaterThan(4)
        expect(e.text + e.why).not.toMatch(/undefined|NaN|null|\[object/)
        for (const t of e.targets!) if (typeof t !== 'string') for (const v of [t.x, t.y, t.x + t.w, t.y + t.h]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
        expect(outcome(s, seat, a).some((x) => x.includes('接着走'))).toBe(next.holding === null && engine.active(next)[0] === seat)
        s = next
      }
    }
    expect([...kinds].sort()).toEqual(['advance', 'buy', 'leather'])
  })
})

describe('AI 强弱', () => {
  /** 换先手各打一局，返回 a 的胜率和 a 每一步的用时 */
  function duel(a: Difficulty, b: Difficulty, pairs: number) {
    const times: number[] = []
    let wins = 0
    for (let i = 0; i < pairs * 2; i++) {
      const side = i % 2, rng = rngFrom(i + 50)
      let s = engine.init(seats(2), 300 + (i >> 1), {}, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, begin = performance.now(), act = engine.ai(s, seat, seat === side ? a : b, rng)
        if (seat === side) times.push(performance.now() - begin)
        s = engine.reduce(s, seat, act, ctx).state
      }
      if (engine.result(s)!.winners[0] === side) wins++
    }
    return { rate: wins / (pairs * 2), times }
  }
  it('普通明显强于轻松', () => { expect(duel('normal', 'easy', 20).rate).toBeGreaterThanOrEqual(0.75) })
  it('大师明显强于普通与轻松，单步不超过 300 毫秒', () => {
    const normal = duel('hard', 'normal', 5), easy = duel('hard', 'easy', 2)
    expect(normal.rate).toBeGreaterThanOrEqual(0.7); expect(easy.rate).toBeGreaterThanOrEqual(0.75)
    // 平时单步十毫秒上下；机器被别的任务占满时个别步会被挂起，所以看第九成位
    const times = [...normal.times, ...easy.times].sort((x, y) => x - y)
    expect(times[Math.floor(times.length * 0.9)]!).toBeLessThan(300)
  })
})

describe('界面用到的几何', () => {
  it('时间轨 54 格首尾相连、不重复', () => {
    for (const path of [snake(18), spiral(9, 6)]) {
      expect(path).toHaveLength(END + 1); expect(new Set(path.map((c) => c.join())).size).toBe(END + 1)
      for (let i = 1; i < path.length; i++) expect(Math.abs(path[i]![0] - path[i - 1]![0]) + Math.abs(path[i]![1] - path[i - 1]![1])).toBe(1)
    }
  })
  it('布的轮廓面积等于格子数', () => {
    for (const p of PATCHES) {
      const d = outline(p.cells, 0, 0), loops = d.split('Z').filter(Boolean)
      expect(loops).toHaveLength(1)
      const points = [...d.matchAll(/Q(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
      const twice = points.reduce((n, [x, y], i) => { const [a, b] = points[(i + 1) % points.length]!; return n + x! * b! - a! * y! }, 0)
      expect(twice / 2).toBe(p.cells.length * U * U)
    }
  })
  it('模块信息齐全，引导正好三步', () => {
    expect(patchwork.guide.tour).toHaveLength(3); expect(patchwork.guide.flow).toHaveLength(3)
    expect(patchwork).toMatchObject({ hint: true, undo: true }); expect(patchwork.engine.view).toBeUndefined()
    expect(incomeOf(table({ sewn: [[earning(byIncome(3))], []] }).players[0]!)).toBe(3)
  })
})
