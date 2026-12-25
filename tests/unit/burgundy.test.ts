import { describe, expect, it } from 'vitest'
import { chooseAction } from '../../src/games/burgundy/ai'
import module from '../../src/games/burgundy'
import { AREA, BLACK_COUNT, CENTER, DEPOT_SLOTS, FIRST, GRID, KINDS, LANDS, PHASE_BONUS, SHIP_TWO, TILES, describe as explain, type Kind } from '../../src/games/burgundy/data'
import { explain as narrate } from '../../src/games/burgundy/explain'
import { adjustCost, cloisterScore, draft, engine, fitReason, legalActions, seatOf, type BurgundyAction, type BurgundyState, type Player } from '../../src/games/burgundy/engine'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 0 }
const tile = (kind: Kind, sub = 0, nth = 0) => TILES.findIndex((t, i) => t.kind === kind && t.sub === sub && i >= FIRST[kind] && TILES.slice(FIRST[kind], i).filter((x) => x.sub === sub).length === nth)
/** 掷完骰、轮到某人行动的局面，可直接改写后使用 */
function ready(players = 2, edit: (s: BurgundyState, p: Player) => void = () => {}) {
  let s = start(engine, players).state
  s = draft(engine.reduce(s, s.order[0]!, { type: 'roll' }, ctx).state)
  const seat = seatOf(s), p = s.players[seat]!
  p.land = 0; p.workers = 0; p.silver = 0; p.goods = [0, 0, 0, 0, 0, 0]; p.dice = [1, 1]
  edit(s, p)
  return { s, seat, p }
}
const act = (s: BurgundyState, seat: number, a: BurgundyAction) => { expect(engine.validate(s, seat, a, ctx)).toBeNull(); return engine.reduce(s, seat, a, ctx) }
const land = LANDS[0]!
/** 第一张领地中央旁边某种颜色的空格 */
const beside = (kind: Kind) => GRID.adjacent[CENTER]!.find((c) => land.kinds[c] === kind)!

describe('静态数据', () => {
  it('板块总数、各类数量与黑市数量', () => {
    const count = (k: Kind) => TILES.filter((t) => t.kind === k).length
    expect(TILES).toHaveLength(164)
    expect(KINDS.map(count)).toEqual([56, 26, 28, 26, 16, 12])
    expect(Object.values(BLACK_COUNT).reduce((a, b) => a + b)).toBe(40)
    // 四人局五个阶段加起始城堡正好用完普通板块
    for (const k of KINDS) {
      const perPhase = DEPOT_SLOTS.flat().filter((x) => x === k).length
      expect(perPhase * 5 + (k === 'castle' ? 4 : 0) + BLACK_COUNT[k]).toBe(count(k))
    }
    for (let i = 0; i < TILES.length; i++) expect(explain(i).text.length).toBeGreaterThan(4)
  })
  it('每张领地的颜色与骰点构成一致，相邻格子点数不同', () => {
    for (const l of LANDS) {
      expect(KINDS.map((k) => l.byKind[k].length)).toEqual([12, 6, 6, 6, 4, 3])
      expect([1, 2, 3, 4, 5, 6].map((n) => l.dice.filter((d) => d === n).length)).toEqual([6, 6, 6, 6, 6, 7])
      expect([l.kinds[CENTER], l.dice[CENTER]]).toEqual(['castle', 6])
      for (const r of l.regions) expect(r.length).toBeLessThanOrEqual(8)
      GRID.adjacent.forEach((list, i) => list.forEach((n) => expect(l.dice[n]).not.toBe(l.dice[i])))
    }
  })
})
describe('规则', () => {
  it('工人调整骰点时 1 和 6 相连，能力提供免费 ±1 或每人调 2 点', () => {
    const p = { know: [] as number[] } as Player
    expect([adjustCost(p, 1, 6, 'sell'), adjustCost(p, 6, 2, 'sell'), adjustCost(p, 1, 4, 'sell'), adjustCost(p, 3, 3, 'take')]).toEqual([1, 2, 3, 0])
    expect(adjustCost({ ...p, know: [11] }, 1, 6, 'take')).toBe(0)
    expect(adjustCost({ ...p, know: [11] }, 1, 6, 'sell')).toBe(1)
    expect(adjustCost({ ...p, know: [7] }, 1, 4, 'sell')).toBe(2)
    expect(adjustCost({ ...p, know: [7, 8] }, 1, 4, 'building')).toBe(1)
  })
  it('放置要同色、同点、相邻，同城区不能重复建筑', () => {
    const at = beside('building')
    const { s, seat, p } = ready(2, (_, me) => { me.store = [tile('building', 5), tile('mine'), -1]; me.dice = [land.dice[at]!, 1] })
    expect(engine.validate(s, seat, { type: 'place', die: 0, slot: 1, at }, ctx)).toMatch('颜色')
    const far = land.byKind.building.find((c) => GRID.adjacent[c]!.every((n) => p.cells[n] === -1))!
    expect(engine.validate(s, seat, { type: 'place', die: 0, slot: 0, at: far }, ctx)).toMatch('挨着')
    const wrong = draft(s); wrong.players[seat]!.dice = [(land.dice[at]! % 6) + 1, 1]
    expect(engine.validate(wrong, seat, { type: 'place', die: 0, slot: 0, at }, ctx)).toMatch('工人')
    wrong.players[seat]!.workers = 1
    expect(engine.reduce(wrong, seat, { type: 'place', die: 0, slot: 0, at }, ctx).state.players[seat]!.workers).toBe(0)
    const next = act(s, seat, { type: 'place', die: 0, slot: 0, at }).state
    expect([next.players[seat]!.cells[at], next.players[seat]!.silver]).toEqual([tile('building', 5), 2])
    const q = next.players[seat]!
    const same = land.regions[land.regionOf[at]!]!.find((c) => q.cells[c] === -1 && GRID.adjacent[c]!.some((n) => q.cells[n] !== -1))!
    expect(fitReason(q, tile('building', 5, 1), same)).toMatch('同样的建筑')
    expect(fitReason({ ...q, know: [0] }, tile('building', 5, 1), same)).toBeNull()
    expect(fitReason(q, tile('building', 7), same)).toBeNull()
  })
  it('填满区域得面积分加阶段分，首位与次位填满颜色另有奖励', () => {
    for (const phase of [0, 3]) {
      const { s, seat } = ready(3, (st, me) => {
        st.phase = phase
        // 矿场全部填好只差最后一格
        const mines = land.byKind.mine
        mines.slice(1).forEach((c, i) => { me.cells[c] = FIRST.mine + i })
        GRID.adjacent[mines[0]!]!.forEach((c) => { if (me.cells[c] === -1 && land.kinds[c] !== 'mine') me.cells[c] = tile('ship') })
        me.store = [FIRST.mine + 5, -1, -1]
        me.dice = [land.dice[mines[0]!]!, 1]
      })
      const size = land.regions[land.regionOf[land.byKind.mine[0]!]!]!.length
      const done = act(s, seat, { type: 'place', die: 0, slot: 0, at: land.byKind.mine[0]! }).state
      expect(done.players[seat]!.vp).toBe(AREA[size]! + PHASE_BONUS[phase]! + 6)
      expect(done.players[seat]!.bonus).toEqual([{ kind: 'mine', big: true }])
      const second = draft(s); second.finished.mine = [(seat + 1) % 3]
      expect(act(second, seat, { type: 'place', die: 0, slot: 0, at: land.byKind.mine[0]! }).state.players[seat]!.vp).toBe(AREA[size]! + PHASE_BONUS[phase]! + 3)
    }
    expect(AREA.slice(1)).toEqual([1, 3, 6, 10, 15, 21, 28, 36])
  })
  it('卖货：数量 × 人数系数，另得 1 银；骰点必须对上货物', () => {
    for (const [n, rate] of [[2, 2], [3, 3], [4, 4]] as const) {
      const { s, seat } = ready(n, (_, me) => { me.goods = [0, 0, 3, 1, 0, 0]; me.dice = [3, 1] })
      expect(engine.validate(s, seat, { type: 'sell', die: 1, good: 2 }, ctx)).toMatch('工人')
      const p = act(s, seat, { type: 'sell', die: 0, good: 2 }).state.players[seat]!
      expect([p.vp, p.silver, p.goods[2], p.sold[2], p.goods[3]]).toEqual([3 * rate, 1, 0, 3, 1])
    }
  })
  it('同片牧场里相同动物再计一次', () => {
    const pen = land.regions.find((r) => land.kinds[r[0]!] === 'pasture' && r.length > 2)!
    const at = pen.find((c) => GRID.adjacent[c]!.some((n) => pen.includes(n)))!, old = GRID.adjacent[at]!.find((c) => pen.includes(c))!
    const { s, seat } = ready(2, (_, me) => { me.cells[old] = tile('pasture', 1, 4); me.store = [tile('pasture', 1, 0), tile('pasture', 2, 0), -1]; me.dice = [land.dice[at]!, 1] })
    expect(act(s, seat, { type: 'place', die: 0, slot: 0, at }).state.players[seat]!.vp).toBe(2 + 4)
    expect(act(s, seat, { type: 'place', die: 0, slot: 1, at }).state.players[seat]!.vp).toBe(2)
  })
  it('城堡连锁：额外动作不看骰点，可以接着触发建筑与船', () => {
    const castle = land.byKind.castle.find((c) => c !== CENTER)!
    const { s, seat } = ready(2, (st, me) => {
      me.cells[GRID.adjacent[castle]![0]!] = tile('mine')
      me.cells[GRID.adjacent[land.byKind.ship[0]!]![0]!] = tile('mine')
      me.store = [tile('castle'), tile('building', 6), tile('ship')]
      me.dice = [land.dice[castle]!, 1]
      st.depots.forEach((d) => { d.goods = [] })
      st.depots[3]!.goods = [1, 1, 4]
    })
    const a = act(s, seat, { type: 'place', die: 0, slot: 0, at: castle }).state
    expect(a.pending).toEqual([{ type: 'castle' }])
    expect(engine.validate(a, seat, { type: 'end' }, ctx)).toMatch('连锁')
    expect(engine.validate(a, seat, { type: 'workers', die: 1 }, ctx)).toMatch('连锁')
    // 用额外动作放市政厅，市政厅再放船，船去搬货
    const hall = legalActions(a, seat).find((x) => x.type === 'place' && x.slot === 1)!
    const b = act(a, seat, hall).state
    expect(b.pending).toEqual([{ type: 'place' }])
    const c = act(b, seat, legalActions(b, seat).find((x) => x.type === 'place' && x.slot === 2)!).state
    expect(c.pending).toEqual([{ type: 'ship' }])
    expect(engine.validate(c, seat, { type: 'ship', depot: 0 }, ctx)).toMatch('没有')
    const d = act(c, seat, { type: 'ship', depot: 3 }).state
    expect([d.pending.length, d.players[seat]!.goods, d.depots[3]!.goods, d.players[seat]!.pos]).toEqual([0, [0, 2, 0, 0, 1, 0], [], 1])
    expect(d.players[seat]!.used).toEqual([true, false])
  })
  it('船最多装 3 种货，装不下的留在仓库', () => {
    const at = land.byKind.ship[0]!
    const { s, seat } = ready(2, (st, me) => { me.cells[GRID.adjacent[at]![0]!] = tile('mine'); me.store = [tile('ship'), -1, -1]; me.dice = [land.dice[at]!, 1]; me.goods = [1, 1, 0, 0, 0, 0]; st.depots[0]!.goods = [0, 2, 3, 3] })
    const next = act(act(s, seat, { type: 'place', die: 0, slot: 0, at }).state, seat, { type: 'ship', depot: 0 }).state
    expect(next.players[seat]!.goods).toEqual([2, 1, 0, 2, 0, 0])
    expect(next.depots[0]!.goods).toEqual([2])
  })
  it('黑市每回合一次、花 2 银；暂存区满时必须先丢一块', () => {
    const { s, seat } = ready(2, (_, me) => { me.silver = 4; me.store = [0, 1, 2] })
    const t = s.black[0]!
    expect(engine.validate(s, seat, { type: 'buy', tile: t, drop: null }, ctx)).toMatch('满了')
    const next = act(s, seat, { type: 'buy', tile: t, drop: 1 }).state
    expect([next.players[seat]!.silver, next.players[seat]!.store, next.black[0]]).toEqual([2, [0, t, 2], -1])
    expect(engine.validate(next, seat, { type: 'buy', tile: next.black[1]!, drop: 0 }, ctx)).toMatch('只能买一块')
    expect(engine.validate(s, seat, { type: 'buy', tile: s.depots[0]!.tiles[0]!, drop: 0 }, ctx)).toMatch('黑市')
  })
  it('航线靠前的人下一轮先行动，同一格后到的在上面', () => {
    const { s } = ready(3, (st) => { st.players.forEach((p, i) => { p.pos = [1, 2, 1][i]!; p.stamp = [9, 3, 12][i]!; p.used = [true, true]; p.silver = 0 }); st.turn = 2 })
    const seat = seatOf(s), last = draft(s)
    last.players[seat]!.used = [true, false]
    expect(act(last, seat, { type: 'workers', die: 1 }).state.order).toEqual([1, 2, 0])
  })
  it('同分时空格多的胜，空格也相同就行动顺序靠后的胜', () => {
    const over = (filled: number[]) => {
      const s = draft(start(engine, 3).state)
      s.step = 'over'; s.order = [2, 0, 1]
      s.players.forEach((p, i) => { p.vp = i === 2 ? 90 : 100; p.cells = p.cells.map((_, c) => (c < filled[i]! ? 0 : -1)) })
      return engine.result(s)!
    }
    expect(over([20, 30, 5])).toMatchObject({ winners: [0], reason: expect.stringContaining('17 格空地') })
    expect(over([30, 20, 5]).winners).toEqual([1])
    expect(over([20, 20, 5]).winners).toEqual([1])
  })
  it('最后一轮放船也算先后：平局比的是放完以后的行动顺序', () => {
    const { s } = ready(2, (st) => {
      st.phase = 4; st.round = 4; st.turn = 1
      st.players.forEach((p) => { p.used = [true, true]; p.goods = [0, 0, 0, 0, 0, 0]; p.silver = p.workers = 0; p.vp = 50 })
      const [front, behind] = [st.players[st.order[0]!]!, st.players[st.order[1]!]!]
      front.pos = 1; behind.pos = 2; front.stamp = 5; behind.stamp = 6  // 后手这一轮放了船，已经超过先手
    })
    const [front, behind] = s.order as [number, number]
    const done = act(s, behind, { type: 'end' }).state
    expect(done.step).toBe('over')
    expect(done.order).toEqual([behind, front])
    expect(engine.result(done)!.winners).toEqual([front])
  })
  it('船货说明：装不下先装数量多的；双桅写明是哪两个仓库', () => {
    const ship = tile('ship'), text = module.rules.flatMap((r) => r.items).join('')
    expect(explain(ship).text).toMatch(/3 种.*数量多/)
    expect(text).toMatch(/最多存 3 种.*数量多/)
    expect(explain(FIRST.cloister + SHIP_TWO).text).toMatch(/下一号/)
    const { s, seat } = ready(2, (st, me) => { me.know = [SHIP_TWO]; st.pending = [{ type: 'ship' }]; st.depots.forEach((d) => { d.goods = [] }); st.depots[5]!.goods = [1]; st.depots[0]!.goods = [2, 2] })
    expect(narrate(s, seat, { type: 'ship', depot: 5 }).text).toBe('从 6 号和 1 号仓库搬走 3 块货物')
    const after = act(s, seat, { type: 'ship', depot: 5 }).state
    expect(after.players[seat]!.goods.reduce((x, y) => x + y, 0)).toBe(3)
    s.players[seat]!.know = []
    expect(narrate(s, seat, { type: 'ship', depot: 5 }).text).toBe('从 6 号仓库搬走 1 块货物')
  })
  it('终局修道院按规则书计分：卖出过的货物每种 3 分、动物每种 4 分、每块货物 1 分、每枚颜色奖励 2 分', () => {
    const { p } = ready(2, (_, me) => { me.sold = [4, 3, 0, 1, 0, 0]; me.cells[0] = tile('pasture', 0); me.cells[1] = tile('pasture', 3); me.cells[2] = tile('pasture', 3, 1); me.bonus = [{ kind: 'mine', big: true }] })
    expect([14, 23, 24, 25].map((k) => cloisterScore({ ...p, know: [k] }))).toEqual([9, 8, 8, 2])
    expect([14, 23, 24, 25].map((k) => explain(FIRST.cloister + k).text.match(/\d+/)![0])).toEqual(['3', '4', '1', '2'])
  })
  it('挡住格式错误与越权的动作', () => {
    const { s, seat } = ready()
    const bad = [null, {}, { type: 'x' }, { type: 'take', die: 5, tile: 0, drop: null }, { type: 'take', die: 0, tile: 'a', drop: null }, { type: 'take', die: 0, tile: 9999, drop: null }, { type: 'place', die: 0, slot: 0, at: 99 }, { type: 'place', die: 0, slot: 9, at: 1 }, { type: 'sell', die: 0, good: -1 }, { type: 'sell', die: 0, good: 1.5 }, { type: 'ship', depot: 0 }, { type: 'workers', die: -1 }, { type: 'skip' }]
    for (const a of bad) expect(engine.validate(s, seat, a as unknown as BurgundyAction, ctx), JSON.stringify(a)).toBeTruthy()
    expect(engine.validate(s, 1 - seat, { type: 'end' }, ctx)).toMatch('没轮到')
  })
  it('视图不泄露牌堆与以后阶段的货物', () => {
    const s = start(engine, 4).state, v = engine.view!(s, 0)
    expect(Object.values(v.decks).flat()).toEqual([])
    expect([v.blackDeck, v.piles[0]!.length, v.piles.slice(1).flat()]).toEqual([[], 5, []])
  })
})
describe('AI', () => {
  it('每种人数 × 三档难度自对弈都能结束，板块不重复', () => {
    for (const n of [2, 3, 4]) for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const finals = playToEnd(engine, n, {
        seeds: difficulty === 'hard' ? 2 : 4, seedFrom: n * 10, difficulty, options: { land: n === 3 ? 'each' : 'same' },
        check: (s) => {
          const all = [...s.players.flatMap((p) => [...p.cells, ...p.store]), ...s.depots.flatMap((d) => d.tiles), ...s.black, ...Object.values(s.decks).flat(), ...s.blackDeck].filter((t) => t !== -1)
          expect(new Set(all).size).toBe(all.length)
          for (const p of s.players) { expect(Math.min(p.workers, p.silver)).toBeGreaterThanOrEqual(0); expect(p.goods.filter(Boolean).length).toBeLessThanOrEqual(3) }
        },
      })
      for (const s of finals) { expect(s.phase).toBe(4); expect(s.final).toHaveLength(n) }
    }
  })
  it('难度分明：hard 明显强于 normal，normal 明显强于 easy', () => {
    const duel = (a: Difficulty, b: Difficulty, games: number) => {
      let wins = 0
      for (let seed = 1; seed <= games; seed++) {
        const rng = rngFrom(seed * 101), level = seed % 2 ? [a, b] : [b, a]
        let s = engine.init(seats(2), seed, engine.defaultOptions, 0)
        while (!engine.result(s)) { const seat = engine.active(s)[0]!; s = engine.reduce(s, seat, chooseAction(engine.view!(s, seat), seat, level[seat]!, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
        if (level[engine.result(s)!.winners[0]!] === a) wins++
      }
      return wins / games
    }
    expect(duel('hard', 'easy', 8)).toBeGreaterThanOrEqual(0.9)
    expect(duel('hard', 'normal', 8)).toBeGreaterThanOrEqual(0.75)
    expect(duel('normal', 'easy', 10)).toBeGreaterThanOrEqual(0.8)
  })
})
