import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { DOMINOES, TERRAINS } from '../../src/games/kingdomino/data'
import { engine } from '../../src/games/kingdomino/engine'
import { explain, gainOf, summarize } from '../../src/games/kingdomino/explain'
import { acresOf } from '../../src/games/kingdomino/fields'
import { canPlace, cellsOf, gridOf, inHand, seatOf, spotProblem, spotsFor, tally, withTile, type KdAction, type KdOptions, type KdState, type Kingdom, type Laid } from '../../src/games/kingdomino/rules'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 1, now: 0 }
const open = (players: number, options: Partial<KdOptions> = {}, seed = 1) => start(engine, players, options, seed).state
const go = (s: KdState, action: KdAction) => { const seat = seatOf(s)!; expect(engine.validate(s, seat, action, ctx)).toBeNull(); return engine.reduce(s, seat, action, ctx) }
const why = (s: KdState, action: unknown, seat = seatOf(s) ?? 0) => engine.validate(s, seat, action as KdAction, ctx)
const land = (...tiles: Array<[id: number, row: number, col: number, turn: number]>): Kingdom => ({ tiles: tiles.map(([id, row, col, turn]): Laid => ({ id, row, col, turn })), dropped: [] })
const RULES = { size: 5, middle: true, harmony: true }
/** 轮到座位 0 拼 id 号，王国是 k */
function holding(id: number, k: Kingdom, extra: Partial<KdState> = {}): KdState {
  const s = open(2)
  return { ...s, round: 2, row: [{ id, seat: 0 }, ...[45, 46, 47].map((x) => ({ id: x, seat: 1 }))], next: [1, 2, 3, 4].map((x) => ({ id: x, seat: null })), step: 0, stage: 'place', kingdoms: [k, land()], ...extra }
}
/** 最后一块刚拼完：直接给出两座王国，看结算 */
const ended = (kingdoms: Kingdom[], extra: Partial<KdState> = {}): KdState => ({ ...open(kingdoms.length), row: [], next: [], deck: [], deckLeft: 0, step: 0, stage: 'over', kingdoms, ...extra })
/** 一路按 AI 走，记录每一步 */
function record(players: number, seed: number, options: Partial<KdOptions> = {}, difficulty: Difficulty = 'easy') {
  const rng = rngFrom(seed * 31), steps: Array<{ before: KdState; seat: number; action: KdAction; events: GameEvent[]; after: KdState }> = []
  let s = open(players, options, seed)
  while (!engine.result(s)) {
    const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, difficulty, rng), next = engine.reduce(s, seat, action, ctx)
    steps.push({ before: s, seat, action, events: next.events, after: next.state })
    s = next.state
  }
  return { steps, final: s }
}

describe('多米诺王国：桌景的田野', () => {
  it('每拼一块长出一片，两半是那块地的两种地形；已经长出来的不挪地方', () => {
    const one = acresOf(land([13, 0, 1, 0])), two = acresOf(land([13, 0, 1, 0], [48, 1, 0, 1]))
    expect(acresOf(land())).toEqual([])
    expect(one.map((x) => TERRAINS[x.kind])).toEqual(['麦田', '森林'])
    expect(two.slice(0, 2)).toEqual(one)
    expect(two.slice(2).map((x) => TERRAINS[x.kind])).toEqual(['麦田', '矿山'])
  })
  it('大王国拼满 24 块也各有各的位置', () => {
    const acres = acresOf(land(...Array.from({ length: 24 }, (_, i): [number, number, number, number] => [i + 1, i, 1, 0])))
    expect(new Set(acres.map((x) => x.d)).size).toBe(48)
  })
})

describe('多米诺王国：48 块地块', () => {
  it('编号连续，每种地形的格数正确，共 96 格', () => {
    expect(DOMINOES.map((d) => d.id)).toEqual(Array.from({ length: 48 }, (_, i) => i + 1))
    const cells = Array<number>(6).fill(0)
    for (const d of DOMINOES) for (const h of d.halves) cells[h.kind]!++
    expect(Object.fromEntries(TERRAINS.map((name, i) => [name, cells[i]]))).toEqual({ 麦田: 26, 森林: 22, 湖泊: 18, 草地: 14, 沼泽: 10, 矿山: 6 })
    expect(cells.reduce((a, b) => a + b, 0)).toBe(96)
  })
  it('整张表逐块核对', () => {
    const text = DOMINOES.map((d) => d.halves.map((h) => 'WFLGSM'[h.kind] + (h.crowns || '')).join('-')).join(' ')
    expect(text).toBe('W-W W-W F-F F-F F-F F-F L-L L-L L-L G-G G-G S-S W-F W-L W-G W-S F-L F-G W1-F W1-L W1-G W1-S W1-M F1-W F1-W F1-W F1-W F1-L F1-G L1-W L1-W L1-F L1-F L1-F L1-F W-G1 L-G1 W-S1 G-S1 M1-W W-G2 L-G2 W-S2 G-S2 M2-W S-M2 S-M2 W-M3')
  })
})

describe('多米诺王国：开局与轮次', () => {
  it.each([[2, false, 24, 4, 6, 5], [3, false, 36, 3, 12, 5], [4, false, 48, 4, 12, 5], [2, true, 48, 4, 12, 7]])('%i 人（大王国 %s）用 %i 块，每轮 %i 块，共 %i 轮', (players, grand, total, each, rounds, size) => {
    const s = open(players, { grand })
    expect([s.next.length + s.deck.length, s.next.length, s.rounds, s.size, s.deckLeft]).toEqual([total, each, rounds, size, total - each])
    expect(new Set([...s.deck, ...s.next.map((x) => x.id)]).size).toBe(total)
    const { steps, final } = record(players, 3, { grand })
    // 每块都选一次、拼（或弃）一次
    expect(steps.filter((x) => x.action.type === 'pick')).toHaveLength(total)
    expect(steps.filter((x) => x.action.type !== 'pick')).toHaveLength(total)
    expect(steps.flatMap((x) => x.events).filter((e) => e.type === 'flip' && e.ids.length)).toHaveLength(rounds - 1)
    for (const k of final.kingdoms) expect(k.tiles.length + k.dropped.length).toBe(total / players)
  })
  it('双人大王国只对 2 人生效', () => {
    for (const n of [3, 4]) expect(open(n, { grand: true }).size).toBe(5)
  })
  it('第一轮顺序随机，2 人各两个国王，其余各一个', () => {
    expect([...open(2).opening].sort()).toEqual([0, 0, 1, 1])
    expect([...open(3).opening].sort()).toEqual([0, 1, 2])
    expect([...open(4).opening].sort()).toEqual([0, 1, 2, 3])
    expect(new Set(Array.from({ length: 30 }, (_, i) => open(4, {}, i + 1).opening.join())).size).toBeGreaterThan(8)
  })
  it('每一列都按编号从小到大', () => {
    for (const { after } of record(4, 5).steps) for (const line of [after.row, after.next]) expect(line.map((x) => x.id)).toEqual([...line.map((x) => x.id)].sort((a, b) => a - b))
  })
  it('下一轮的行动顺序由选的编号决定，2 人各两个国王也一样', () => {
    let s = open(2)
    s = { ...s, opening: [0, 1, 1, 0] }
    const ids = s.next.map((x) => x.id)
    // 依次选第 4、1、3、2 块
    for (const i of [3, 0, 2, 1]) s = go(s, { type: 'pick', id: ids[i]! }).state
    expect(s.row).toEqual([{ id: ids[0], seat: 1 }, { id: ids[1], seat: 0 }, { id: ids[2], seat: 1 }, { id: ids[3], seat: 0 }])
    expect([s.round, s.stage, inHand(s)]).toEqual([2, 'place', ids[0]])
    const order: number[] = []
    while (s.round === 2) {
      order.push(seatOf(s)!)
      s = go(s, engine.ai(engine.view!(s, seatOf(s)!), seatOf(s)!, 'normal', rngFrom(1))).state
      if (s.round === 2) { expect(s.stage).toBe('pick'); expect(seatOf(s)).toBe(order.at(-1)); s = go(s, { type: 'pick', id: s.next.find((x) => x.seat === null)!.id }).state }
    }
    expect(order).toEqual([1, 0, 1, 0])
  })
  it('先拼再选；已经有国王的、不在这一列的都不能选', () => {
    const s = holding(1, land())
    expect(why(s, { type: 'pick', id: 2 })).toContain('先把手上的地块拼进王国')
    const after = go(s, { type: 'place', row: 0, col: 1, turn: 0 }).state
    expect([after.stage, seatOf(after)]).toEqual(['pick', 0])
    expect(why(after, { type: 'place', row: 0, col: 3, turn: 0 })).toContain('选地块')
    expect(why(after, { type: 'pick', id: 40 })).toContain('没有这块地')
    const taken = go(after, { type: 'pick', id: 2 }).state
    expect([taken.step, seatOf(taken), taken.stage]).toEqual([1, 1, 'place'])
    expect(why({ ...taken, stage: 'pick' }, { type: 'pick', id: 2 })).toContain('已经有国王')
    expect(why(taken, { type: 'drop' }, 0)).toBe('还没轮到你')
  })
  it.each([2, 3, 4])('%i 人：最后一轮只拼不选', (players) => {
    const { steps, final } = record(players, 7), kings = players === 3 ? 3 : 4, tail = steps.slice(-kings)
    expect(tail.every((x) => x.action.type !== 'pick' && !x.before.next.length)).toBe(true)
    expect(steps.at(-kings - 1)!.action.type).toBe('pick')
    expect(tail.at(-1)!.events.at(-1)).toEqual({ type: 'over' })
    expect([engine.active(final), final.stage]).toEqual([[], 'over'])
    expect(why(final, { type: 'drop' }, 0)).toBe('对局已经结束')
  })
})

describe('多米诺王国：拼放', () => {
  it('朝向：第一格在左、上、右、下', () => {
    expect([0, 1, 2, 3].map((turn) => cellsOf({ row: 0, col: 1, turn }))).toEqual([[[0, 1], [0, 2]], [[0, 1], [1, 1]], [[0, 2], [0, 1]], [[1, 1], [0, 1]]])
  })
  it('城堡旁边放什么都行，斜着和隔开都不行', () => {
    for (const d of DOMINOES) for (const spot of [{ row: 0, col: 1, turn: 0 }, { row: 1, col: 0, turn: 1 }, { row: 0, col: -2, turn: 2 }, { row: -2, col: 0, turn: 3 }]) expect(spotProblem(gridOf(land(), 5), d.id, spot)).toBeNull()
    const s = holding(48, land())
    expect(why(s, { type: 'place', row: 1, col: 1, turn: 0 })).toContain('挨着')
    expect(why(s, { type: 'place', row: 0, col: 2, turn: 0 })).toContain('挨着')
  })
  it('离开城堡后至少一格要接同种地形', () => {
    // 右边是双麦田：麦田可以接在末端，双森林不行
    const k = land([1, 0, 1, 0])
    expect(why(holding(2, k), { type: 'place', row: 1, col: 2, turn: 0 })).toBeNull()
    expect(why(holding(3, k), { type: 'place', row: 1, col: 2, turn: 0 })).toContain('同样的地形')
    // 麦田配森林：只要麦田那一格挨着就行
    expect(why(holding(13, k), { type: 'place', row: 1, col: 2, turn: 0 })).toBeNull()
    expect(why(holding(13, k), { type: 'place', row: 1, col: 2, turn: 2 })).toContain('同样的地形')
  })
  it('不能盖住城堡和已有地块', () => {
    const s = holding(2, land([1, 0, 1, 0]))
    for (const spot of [{ row: 0, col: 0, turn: 0 }, { row: 0, col: 2, turn: 0 }, { row: -1, col: 1, turn: 1 }]) expect(why(s, { type: 'place', ...spot })).toContain('已经有地块')
  })
  it('先往左铺满再往右，超出 5 格要拒绝', () => {
    // 城堡左边 4 格麦田：宽已经是 5，右边一格都不能再放
    const k = land([1, 0, -2, 0], [2, 0, -4, 0])
    expect(why(holding(15, k), { type: 'place', row: 0, col: 1, turn: 0 })).toContain('超出边界')
    expect(why(holding(15, k), { type: 'place', row: 0, col: 1, turn: 1 })).toContain('超出边界')
    expect(why(holding(15, k), { type: 'place', row: 1, col: 0, turn: 1 })).toBeNull()
    // 左边 3 格时，右边只剩 1 格：竖着能放，横着不行
    const three = land([1, 0, -2, 0], [15, 0, -3, 1])
    expect(why(holding(3, three), { type: 'place', row: 0, col: 1, turn: 1 })).toBeNull()
    expect(why(holding(3, three), { type: 'place', row: 0, col: 1, turn: 0 })).toContain('超出边界')
    // 上下方向同理
    const tall = land([1, -2, 0, 1], [2, -4, 0, 1])
    expect(why(holding(3, tall), { type: 'place', row: 1, col: 0, turn: 0 })).toContain('超出边界')
  })
  it('城堡可以落在王国的角上', () => {
    const s = holding(3, land([4, 0, 1, 0], [5, 0, 3, 0], [6, 1, 0, 1]))
    expect(why(s, { type: 'place', row: 3, col: 0, turn: 1 })).toBeNull()
    expect(why(s, { type: 'place', row: 0, col: -1, turn: 1 })).toContain('超出边界')
  })
  it('能放就不许弃；放不下才能弃，弃掉的不计分也不再圆满', () => {
    expect(why(holding(3, land()), { type: 'drop' })).toContain('不能弃掉')
    // 城堡四周和唯一的麦田都被堵死：换成沼泽接不上
    const boxed = land([3, 0, 1, 0], [4, 1, 0, 0], [5, 0, -2, 0], [6, -1, -1, 0])
    const s = holding(12, boxed)
    expect(canPlace(gridOf(boxed, 5), 12)).toBe(false)
    const { state, events } = go(s, { type: 'drop' })
    expect([state.kingdoms[0]!.dropped, state.kingdoms[0]!.tiles.length, state.stage]).toEqual([[12], 4, 'pick'])
    expect(events).toEqual([{ type: 'drop', seat: 0, id: 12, step: 0 }])
    expect(canPlace(gridOf(boxed, 5), 13)).toBe(true)
  })
  it('列出的放法与逐格枚举完全一致', () => {
    for (const { before, seat } of record(2, 11).steps.filter((x) => x.before.stage === 'place')) {
      const grid = gridOf(before.kingdoms[seat]!, 5), id = inHand(before)!, listed = new Set(spotsFor(grid, id).map((x) => `${x.row},${x.col},${x.turn}`)), [a, b] = DOMINOES[id - 1]!.halves
      for (let row = -5; row <= 5; row++) for (let col = -5; col <= 5; col++) for (let turn = 0; turn < (a.kind === b.kind && a.crowns === b.crowns ? 2 : 4); turn++) expect(listed.has(`${row},${col},${turn}`)).toBe(why(before, { type: 'place', row, col, turn }) === null)
    }
  })
})

describe('多米诺王国：计分', () => {
  it('每片领地分开算，格数 × 皇冠数，没有皇冠为 0', () => {
    // 右边 19 号（麦 1 冠 + 林）与 1 号双麦田连成 3 格 1 冠；左边 20 号的麦田单独一片
    const t = tally(land([1, 0, 1, 0], [19, 1, 1, 0], [20, 0, -2, 2], [3, 1, -1, 0]), RULES)
    const wheat = t.realms.filter((r) => r.kind === 0).map((r) => [r.cells.length, r.crowns, r.points])
    expect(wheat).toEqual(expect.arrayContaining([[3, 1, 3], [1, 1, 1]]))
    expect(wheat).toHaveLength(2)
    expect(t.realms.filter((r) => r.kind === 1).every((r) => r.points === 0)).toBe(true)
    expect([t.terrain, t.total, t.largest, t.crowns]).toEqual([[4, 0, 0, 0, 0, 0], 4, 3, 2])
  })
  it('同一片里的皇冠相加再乘，斜着不算相连', () => {
    // 48 号矿山 3 冠与 45 号矿山 2 冠上下相接
    expect(tally(land([48, 0, 1, 2], [45, 1, 1, 0]), RULES).terrain[5]).toBe(10)
    const diagonal = tally(land([30, 0, 1, 2], [7, 1, 0, 3]), RULES)
    expect(diagonal.realms.filter((r) => r.kind === 2)).toHaveLength(2)
  })
  it('居中：宽高都到 5 且城堡在正中才算，中间有空格也算', () => {
    const cross = land([1, 0, 1, 0], [2, 0, -2, 0], [3, 1, 0, 1], [4, -2, 0, 1])
    expect([tally(cross, RULES).middle, tally(cross, { ...RULES, middle: false }).middle]).toEqual([10, 0])
    // 少一边，没铺到 5
    expect(tally(land([1, 0, 1, 0], [2, 0, -2, 0], [3, 1, 0, 1]), RULES).middle).toBe(0)
    // 宽高都是 5，但城堡偏上一格
    expect(tally(land([1, 0, 1, 0], [2, 0, -2, 0], [3, 1, 0, 1], [13, 3, 0, 2], [14, -1, 0, 0]), RULES).middle).toBe(0)
    // 7×7 里只铺到 5 不算
    expect(tally(cross, { ...RULES, size: 7 }).middle).toBe(0)
  })
  /** 5×5 填满：城堡在中心，24 格分成 12 块横竖拼法（只看计分，不看拼放先后） */
  const FULL: Array<[number, number, number]> = [[-2, -2, 0], [-2, 0, 0], [-2, 2, 1], [-1, -2, 0], [-1, 0, 0], [0, -2, 0], [0, 1, 0], [1, -2, 0], [1, 0, 0], [1, 2, 1], [2, -2, 0], [2, 0, 0]]
  it('圆满：25 格全满才加 5 分', () => {
    const full = land(...FULL.map(([r, c, t], i): [number, number, number, number] => [i + 1, r, c, t]))
    expect(new Set(full.tiles.flatMap((x) => cellsOf(x).map(String))).size).toBe(24)
    expect([tally(full, RULES).harmony, tally(full, RULES).middle, tally(full, RULES).total]).toEqual([5, 10, 15])
    expect(tally(full, { ...RULES, harmony: false }).total).toBe(10)
    expect(tally({ tiles: full.tiles.slice(0, 11), dropped: [12] }, RULES).harmony).toBe(0)
    expect(tally(full, { ...RULES, size: 7 }).harmony).toBe(0)
  })
  const keyed = (k: Kingdom) => { const t = tally(k, RULES); return [t.total, t.largest, t.crowns] }
  it('平分先比最大一片的格数', () => {
    // 3 格 × 1 冠，对三片 1 格 × 1 冠：同为 3 分，后者皇冠更多也没用
    const whole = land([19, 0, 1, 0], [1, 1, 1, 0]), pieces = land([19, 0, 1, 0], [30, 0, -2, 2], [29, 1, 0, 1])
    expect([whole, pieces].map(keyed)).toEqual([[3, 3, 1], [3, 1, 3]])
    expect(engine.result(ended([pieces, whole]))).toMatchObject({ winners: [1], scores: [3, 3], reason: expect.stringContaining('最大的领地') })
  })
  it('最大领地也一样时比皇冠总数，仍相同并列', () => {
    // 2 格 × 1 冠，对 1 格 × 2 冠外加一片没有皇冠的双麦田
    const few = land([24, 0, 1, 2], [13, 1, 1, 0]), many = land([42, 0, 1, 2], [1, 1, 0, 0])
    expect([few, many].map(keyed)).toEqual([[2, 2, 1], [2, 2, 2]])
    expect(engine.result(ended([few, many]))).toMatchObject({ winners: [1], reason: expect.stringContaining('皇冠更多') })
    expect(engine.result(ended([many, few, many]))).toMatchObject({ winners: [0, 2], scores: [2, 2, 2], reason: expect.stringContaining('并列') })
  })
  it('7×7 房规：边界放宽到 7，居中与圆满按 7×7 判断', () => {
    const wide = land([1, 0, 1, 0], [2, 0, 3, 0], [3, 0, -2, 0])
    expect(tally(wide, { ...RULES, size: 7 }).total).toBe(0)
    const s = holding(13, land([1, 0, 1, 0], [2, 0, -2, 0]), { size: 7 })
    expect(why(s, { type: 'place', row: 0, col: 3, turn: 0 })).toBeNull()
    expect(why({ ...s, size: 5 }, { type: 'place', row: 0, col: 3, turn: 0 })).toContain('超出边界')
    expect(why({ ...s, kingdoms: [land([1, 0, 1, 0], [2, 0, 3, 0], [3, 0, -2, 0]), land()] }, { type: 'place', row: 0, col: 5, turn: 0 })).toContain('7×7')
    const cross = land([1, 0, 1, 0], [13, 0, 3, 1], [2, 0, -2, 0], [14, 0, -3, 1], [3, 1, 0, 1], [17, 3, 0, 0], [4, -2, 0, 1], [18, -3, 0, 0])
    expect(tally(cross, { ...RULES, size: 7 }).middle).toBe(10)
    const grand = record(2, 4, { grand: true }, 'hard').final
    for (const k of grand.kingdoms) { const g = gridOf(k, 7); expect(Math.max(g.bottom - g.top, g.right - g.left)).toBeLessThan(7); expect(tally(k, grand).harmony).toBe(k.tiles.length === 24 ? 5 : 0) }
  })
})

describe('多米诺王国：健壮性与隐藏信息', () => {
  it('畸形动作都返回原因，不抛错', () => {
    const bad: unknown[] = [null, undefined, 0, 'pick', [], {}, { type: 'x' }, { type: 'pick' }, { type: 'pick', id: 1.5 }, { type: 'pick', id: '3' }, { type: 'pick', id: 99 }, { type: 'pick', id: null }, { type: 'pick', id: [1] }, { type: 'place' }, { type: 'place', row: 0.5, col: 1, turn: 0 }, { type: 'place', row: 0, col: 1, turn: 4 }, { type: 'place', row: 0, col: 1, turn: -1 }, { type: 'place', row: null, col: 1, turn: 0 }, { type: 'place', row: 1e9, col: 1, turn: 0 }, { type: 'place', row: NaN, col: 1, turn: 0 }, { type: 'place', row: 0, col: Infinity, turn: 0 }, { type: 'place', row: '0', col: 1, turn: 0 }, { type: 'drop', x: 1 }]
    for (const s of [open(3), holding(3, land())]) for (const a of bad) expect(why(s, a), JSON.stringify(a)).toMatch(/[一-龥]/)
  })
  it('牌堆内容不出现在任何视角和事件里，只给剩余张数', () => {
    for (const { after, events } of record(3, 9).steps) {
      const hidden = new Set(after.deck)
      for (const seat of [0, 1, 2, null]) {
        const view = engine.view!(after, seat)
        expect([view.deck, view.deckLeft]).toEqual([[], after.deck.length])
        expect({ ...view, deck: after.deck }).toEqual(after)
        const shown = [...view.row, ...view.next].map((x) => x.id).concat(view.kingdoms.flatMap((k) => [...k.tiles.map((t) => t.id), ...k.dropped]))
        expect(shown.some((id) => hidden.has(id))).toBe(false)
      }
      for (const e of events) for (const id of [...(e.ids ?? []), ...(e.id ? [e.id] : [])]) expect(hidden.has(id)).toBe(false)
    }
  })
  it('AI 不受牌堆影响：只凭脱敏局面做决定', () => {
    const s = open(4, {}, 6), shuffled = { ...s, deck: [...s.deck].reverse() }, seat = seatOf(s)!
    expect(engine.ai(engine.view!(s, seat), seat, 'hard', rngFrom(1))).toEqual(engine.ai(engine.view!(shuffled, seat), seat, 'hard', rngFrom(1)))
  })
  it('解说覆盖每个动作，完整与脱敏局面都通顺；多得的分与实际一致', () => {
    for (const players of [2, 4]) for (const { before, seat, action, events, after } of record(players, 13).steps) {
      for (const s of [before, engine.view!(before, seat), engine.view!(before, null)]) {
        const e = explain(s, seat, action)
        expect(`${e.text}${e.why}${e.targets}`).not.toMatch(/undefined|NaN|null|\[object/)
        expect(e.text.length).toBeGreaterThan(5)
        expect(e.targets!.length).toBeGreaterThan(0)
      }
      if (action.type !== 'place') continue
      const gain = gainOf(before, before.kingdoms[seat]!, inHand(before)!, action).points
      expect([gain, events[0]!.gain]).toEqual([engine.score!(after, seat) as number - (engine.score!(before, seat) as number), gain])
    }
  })
  it('复盘选了别人的视角：选哪块、拼哪里都是公开的，说法和全明牌一样，不会提到牌堆', () => {
    for (const { before, seat, action } of record(3, 5).steps) for (const viewer of [0, 1, 2]) expect(explain(engine.view!(before, viewer), seat, action)).toEqual(explain(before, seat, action))
  })
  it('得分明细：六种地形 + 居中 + 圆满，相加等于总分；关掉房规就不列', () => {
    for (const [players, options] of [[2, {}], [3, {}], [4, { middle: false }], [2, { grand: true, harmony: false }]] as Array<[number, Partial<KdOptions>]>) {
      const s = record(players, 17, options, 'normal').final, rows = summarize(s).breakdown!, counted = rows.filter((r) => !r.plain)
      expect(counted.map((r) => r.label)).toEqual([...TERRAINS, ...(options.middle === false ? [] : ['居中']), ...(options.harmony === false ? [] : ['圆满'])])
      expect(engine.result(s)!.scores).toEqual(s.kingdoms.map((_, i) => counted.reduce((sum, r) => sum + r.values[i]!, 0)))
    }
  })
  it('分数只增不减，玩家条与结算一致', () => {
    const { steps, final } = record(4, 21)
    for (const { before, after } of steps) for (let i = 0; i < 4; i++) expect(engine.score!(after, i)).toBeGreaterThanOrEqual(engine.score!(before, i) as number)
    expect(engine.result(final)!.scores).toEqual([0, 1, 2, 3].map((i) => engine.score!(final, i)))
  })
})

describe('多米诺王国：自对弈', () => {
  const check = (s: KdState) => { for (const k of s.kingdoms) { const g = gridOf(k, s.size); expect(Math.max(g.bottom - g.top, g.right - g.left)).toBeLessThan(s.size) } }
  it.each([2, 3, 4])('%i 人三档难度都能打完', (players) => {
    playToEnd(engine, players, { seeds: 3, difficulty: 'easy', check })
    playToEnd(engine, players, { seeds: 3, difficulty: 'normal', check })
    playToEnd(engine, players, { seeds: 2, difficulty: 'hard', check })
  })
  it('双人大王国、关掉全部房规也能打完', () => {
    playToEnd(engine, 2, { seeds: 2, difficulty: 'normal', options: { grand: true }, check })
    playToEnd(engine, 2, { seeds: 1, difficulty: 'hard', options: { grand: true }, check })
    playToEnd(engine, 3, { seeds: 2, difficulty: 'normal', options: { middle: false, harmony: false }, check })
  })
  /** 座位轮换，返回第一档选手的胜率（并列按人数平分） */
  function duel(strong: Difficulty, weak: Difficulty, players: number, games: number) {
    let won = 0
    for (let g = 0; g < games; g++) {
      const me = g % players, rng = rngFrom(g * 97 + 5)
      let s = engine.init(seats(players), 200 + Math.floor(g / players), engine.defaultOptions, 0)
      while (!engine.result(s)) { const seat = seatOf(s)!; s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, seat === me ? strong : weak, rng), ctx).state }
      const { winners } = engine.result(s)!
      if (winners.includes(me)) won += 1 / winners.length
    }
    return won / games
  }
  it('难度有明显强弱：大师压制轻松和普通，普通胜过轻松', () => {
    expect(duel('hard', 'easy', 2, 16)).toBeGreaterThan(0.85)
    expect(duel('hard', 'normal', 2, 20)).toBeGreaterThan(0.7)
    expect(duel('hard', 'normal', 4, 16)).toBeGreaterThan(0.4)
    expect(duel('normal', 'easy', 2, 60)).toBeGreaterThan(0.6)
  })
  it('大师单步在 300ms 内', () => {
    let slowest = 0
    for (const options of [{}, { grand: true }]) {
      let s = open(2, options, 8)
      while (!engine.result(s)) { const seat = seatOf(s)!, view = engine.view!(s, seat), t = performance.now(), a = engine.ai(view, seat, 'hard', rngFrom(2)); slowest = Math.max(slowest, performance.now() - t); s = engine.reduce(s, seat, a, ctx).state }
    }
    expect(slowest).toBeLessThan(300)
  })
  it('大师会抢掉对手最想要的块', () => {
    // 对手 1 有一大片矿山边的空位，45 号对他值很多；自己拿 45 还是 1 号都差不多时，大师拿走 45
    const s = open(2)
    const state: KdState = { ...s, deck: [], deckLeft: 0, opening: [0, 1, 1, 0], step: 0, stage: 'pick', next: [{ id: 1, seat: null }, { id: 2, seat: null }, { id: 10, seat: null }, { id: 45, seat: null }], kingdoms: [land(), land([46, 0, 1, 0], [47, 1, 1, 0], [23, 0, -2, 0])] }
    expect(engine.ai(engine.view!(state, 0), 0, 'hard', rngFrom(1))).toEqual({ type: 'pick', id: 45 })
  })
})

describe('多米诺王国：王国副本', () => {
  it('withTile 不改原王国', () => {
    const k = Object.freeze({ tiles: Object.freeze([]) as unknown as Laid[], dropped: [] })
    expect(withTile(k, 1, { row: 0, col: 1, turn: 0 }).tiles).toHaveLength(1)
    expect(k.tiles).toHaveLength(0)
  })
})
