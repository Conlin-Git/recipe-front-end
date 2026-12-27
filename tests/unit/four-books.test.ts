import { describe, expect, it } from 'vitest'
import { start, playToEnd } from './helpers'
import { move } from '../../src/games/shared/round'
import { engine as flip, deck, CHANCE, DOUBLE, FREEZE, THREE, points } from '../../src/games/tidebag/engine'
import { engine as relay, pair, alone, ready } from '../../src/games/relay/engine'
import { engine as climb, routes, top } from '../../src/games/ridge/engine'
import { engine as nature, total } from '../../src/games/valley/engine'
import { blank, landscape, legal, board } from '../../src/games/valley/land'
import { allowed, value } from '../../src/games/valley/animals'

const ctx = { rand: 123, now: 25 }
function deal() {
  const { state: s } = start(flip, 3)
  s.dealing = 0
  s.cursor = s.turn = 0
  s.rows = [[2], [6], [7]]
  s.status = ['', '', '']
  s.effects = []
  s.trash = []
  return s
}
describe('7 连翻', () => {
  it('牌数准确，零参与七连，翻倍只算数字', () => {
    const all = deck()
    expect(all).toHaveLength(94)
    for (let i = 0; i <= 12; i++) expect(all.filter((n) => n === i)).toHaveLength(i || 1)
    expect(points([0, 1, 2, 3, 4, 5, 6, DOUBLE, 13, 17])).toBe(21 * 2 + 12 + 15)
  })
  it('抽到相同数字先消耗机会，下一次重复才爆牌', () => {
    const s = deal()
    s.rows[0]!.push(CHANCE)
    s.pile = [2, 2]
    const t = flip.reduce(s, 0, move('hit'), ctx).state
    expect(t.rows[0]).toEqual([2])
    expect(t.trash).toEqual([CHANCE, 2])
    t.turn = 0
    expect(flip.reduce(t, 0, move('hit'), ctx).state.status[0]).toBe('爆牌')
  })
  it('连翻途中冻结留到第三张后处理；爆牌立即取消待处理的冻结', () => {
    const s = deal()
    s.effects = [{ owner: 0, card: THREE }]
    s.cursor = 1
    s.pile = [5, 8, FREEZE]
    const t = flip.reduce(s, 0, move('target', 1), ctx).state
    expect(t.rows[1]).toEqual([6, 8, 5])
    expect(t.effects).toEqual([{ owner: 1, card: FREEZE }])
    const u = flip.reduce(t, 1, move('target', 1), ctx).state
    expect(u.status[1]).toBe('冻结')
    expect(u.turn).toBe(2)
    s.pile = [5, 6, FREEZE]
    const out = flip.reduce(s, 0, move('target', 1), ctx).state
    expect(out.effects).toHaveLength(0)
    expect(out.pile).toEqual([5])
  })
  it('连翻时额外的第二次机会须转让他人，不能补回自己刚用掉的那张', () => {
    const s = deal()
    s.rows[0]!.push(CHANCE)
    s.pile = [4, 2, CHANCE]
    s.effects = [{ owner: 0, card: THREE }]
    const t = flip.reduce(s, 0, move('target', 0), ctx).state
    expect(flip.validate(t, 0, move('target', 0), ctx)).toBeTruthy()
    expect(flip.validate(t, 0, move('target', 1), ctx)).toBeNull()
  })
  it('集齐七张结束整轮，200 分按全员总分决胜', () => {
    const s = deal()
    s.scores = [181, 199, 0]
    s.rows[0] = [0, 1, 2, 3, 4, 5]
    s.pile = [6]
    const t = flip.reduce(s, 0, move('hit'), ctx).state
    expect(t.scores).toEqual([217, 205, 7])
    expect(t.end?.winners).toEqual([0])
  })
  it('耗尽时只洗弃牌，牌堆对所有人隐藏', () => {
    const s = deal()
    s.pile = []
    s.trash = [9, 10]
    const t = flip.reduce(s, 0, move('hit'), ctx).state
    expect(flip.view!(t, null).pile).toEqual([-1])
    expect([...t.rows[0]!, ...t.pile].sort((a, b) => a - b)).toEqual([2, 9, 10])
  })
})

function wires() {
  const { state: s } = start(relay, 2)
  s.marking = false
  s.wires = [10, 10, 10, 10, 15, 21, 41, 55].map((value, i) => ({
    owner: i === 0 || i === 5 ? 0 : 1,
    rack: i === 0 || i === 5 ? 0 : 1,
    value,
    known: false,
    cut: false,
  }))
  s.mission = 2
  s.tools = [1]
  return s
}
describe('炸弹克星', () => {
  it('只有自己能见整副手牌，公开黄线不泄露其排序值', () => {
    const s = wires()
    expect(relay.view!(s, null).wires.every((w) => w.value === -1)).toBe(true)
    expect(relay.view!(s, 0).wires[5]!.value).toBe(21)
    const t = relay.reduce(s, 0, pair(0, 6), ctx).state
    expect(t.lives).toBe(1)
    expect(relay.view!(t, null).wires[6]!.value).toBe(1)
    expect(relay.view!(t, 0).wires[6]!.value).toBe(1)
    expect(relay.view!(t, 1).wires[6]!.value).toBe(41)
  })
  it('红线即败；双探测遇一根红线仅处理另一根，成功激活装备', () => {
    const s = wires()
    expect(relay.reduce(s, 0, pair(0, 4), ctx).state.end?.winners).toEqual([])
    expect(relay.validate(s, 0, pair(0, 4, 1), ctx)).toBeNull()
    const pending = relay.reduce(s, 0, pair(0, 4, 1), ctx).state
    // 即使只有一个正确目标，也必须由持线人私下确认后才剪线和激活装备。
    expect(ready(pending)).toEqual([])
    expect(pending.scores).toEqual([0, 0])
    expect(relay.view!(pending, 0).reply).toBeNull()
    expect(relay.view!(pending, 1).reply?.options).toEqual([1])
    expect(relay.validate(pending, 1, move('answer', 4), ctx)).toBeTruthy()
    expect(relay.validate(pending, 1, move('answer', 1), ctx)).toBeNull()
    const t = relay.reduce(pending, 1, move('answer', 1), ctx).state
    expect(t.reply).toBeNull()
    expect(t.wires[4]!.cut).toBe(false)
    expect(t.scores).toEqual([2, 2])
    expect(t.lives).toBe(2)
    expect(t.detector[0]).toBe(false)
    expect(ready(t)).toEqual([1])
    expect(alone(t, 2)).toBe(true)
    expect(relay.validate(t, 1, move('solo', 2), ctx)).toBeNull()
    const u = relay.reduce(t, 1, move('solo', 2), ctx).state
    expect(u.scores).toEqual([4, 4])
    expect(relay.reduce(s, 0, pair(5, 6), ctx).state.scores).toEqual([2, 2])
  })
  it('双中由队友选择，不可重复指同一根或跨架，公开视角隐藏回应', () => {
    const s = wires()
    expect(relay.validate(s, 0, pair(0, 1, 1), ctx)).toBeTruthy()
    expect(relay.validate(s, 0, pair(0, 1, 5), ctx)).toBeTruthy()
    const t = relay.reduce(s, 0, pair(0, 1, 2), ctx).state
    expect(relay.view!(t, 0).reply).toBeNull()
    expect(relay.view!(t, 1).reply?.own).toBe(-1)
    expect(relay.validate(t, 1, move('answer', 3), ctx)).toBeTruthy()
    expect(relay.reduce(t, 1, move('answer', 2), ctx).state.wires[2]!.cut).toBe(true)
  })
  it.each([0, 1, 2, 3])('任务 %i 的 AI 使用脱敏视角到终局', (mission) => {
    playToEnd(relay, 3, { options: { mission }, seeds: 2 })
  })
})
describe('欲罢不能', () => {
  it('以双骰点数决定先手，平局只让最高分玩家重掷', () => {
    expect(start(climb, 2).state.turn).toBe(1)
    expect([1, 3]).toContain(start(climb, 4, {}, 4881).state.turn)
  })
  it('保留双和与仅余一枚白子时的两种选择', () => {
    const { state: s } = start(climb, 2, {}, 2)
    s.dice = [1, 1, 1, 1]
    expect(routes(s)).toEqual([[2, 2]])
    s.progress[7] = 1
    s.progress[8] = 1
    s.dice = [1, 1, 2, 2]
    expect(routes(s)).toEqual(expect.arrayContaining([[2], [4], [3, 3]]))
  })
  it('先登顶再扎营才占道；同时清空对手的该道记录', () => {
    const { state: s } = start(climb, 2, {}, 2)
    s.scores[0] = 2
    s.saved[1]![3] = 2
    s.progress[3] = top(3)
    expect(s.owners[3]).toBe(-1)
    const t = climb.reduce(s, 0, move('camp'), ctx).state
    expect(t.end?.winners).toEqual([0])
    expect(t.saved[1]![3]).toBe(0)
  })
  it('没有可行配对时只撤回本回合的白子', () => {
    const { state: s } = start(climb, 2, {}, 2)
    s.progress[2] = top(2)
    s.progress[3] = top(3)
    s.progress[4] = top(4) - 1
    s.saved[0]![4] = 1
    const t = climb.reduce(s, 0, move('roll'), ctx).state
    expect(t.turn).toBe(1)
    expect(t.progress.every((v) => !v)).toBe(true)
    expect(t.saved[0]![4]).toBe(1)
  })
})
describe('自然和弦', () => {
  it('校验两面版图邻接、堆叠及河流的最短路径', () => {
    const a = blank(false),
      b = blank(true)
    expect(a).toHaveLength(23)
    expect(b).toHaveLength(25)
    expect(board(a).edges[6]).toHaveLength(6)
    for (const c of a.slice(0, 5)) c.stack.push(0)
    expect(landscape(a)[4]).toBe(11)
    for (const c of b.slice(4, 7)) c.stack.push(0)
    expect(landscape(b)[4]).toBe(10)
    b[0]!.stack = [4, 4, 4]
    expect(legal(b[0]!, 4)).toBe(false)
    expect(landscape(b)[1]).toBe(0)
    b[1]!.stack = [4]
    expect(landscape(b)[1]).toBe(8)
  })
  it('图案正确即可在取地形前安置动物，落点不可重复使用', () => {
    const { state: s } = start(nature, 2)
    s.cards[0] = [{ id: 0, count: 0 }]
    s.fields[0]![0]!.stack = [0]
    s.fields[0]![5]!.stack = [2]
    expect(allowed(s.fields[0]!, 0, 0)).toBe(true)
    expect(nature.validate(s, 0, move('settle'), ctx)).toBeNull()
    const t = nature.reduce(s, 0, move('settle'), ctx).state
    expect(value(t.cards[0]![0]!, t.fields[0]!)).toBe(3)
    expect(nature.validate(t, 0, move('settle'), ctx)).toBeTruthy()
    expect(t.scores[0]).toBe(total(t, 0))
  })
  it('单人模式重置全部三组，精灵先选，整组用完才可换卡', () => {
    const { state: s } = start(nature, 1, { spirits: true })
    expect(nature.validate(s, 0, move('draft'), ctx)).toBeTruthy()
    let t = nature.reduce(s, 0, move('spirit', 32), ctx).state
    t = nature.reduce(t, 0, move('draft'), ctx).state
    expect(nature.validate(t, 0, move('end'), ctx)).toBeTruthy()
    for (let i = 0; i < 3; i++) t = nature.reduce(t, 0, move('place', i), ctx).state
    const u = nature.reduce(t, 0, move('replace'), ctx).state
    expect(u.bag).toHaveLength(102)
    expect(u.market[0]).not.toBe(t.market[0])
  })
  it('岛屿面带精灵的四人局可完整复盘', () => {
    playToEnd(nature, 4, { seeds: 1, options: { islands: true, spirits: true } })
  })
})
