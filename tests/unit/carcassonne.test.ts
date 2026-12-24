import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { ART, spotOf } from '../../src/games/carcassonne/art'
import { MEN, QUICK_TOTAL, START, STEP, TILE_TOTAL, TURNED, TYPES, typeIndex, type FeatKind } from '../../src/games/carcassonne/data'
import { engine } from '../../src/games/carcassonne/engine'
import { explain, outlookOf, outlookText, spotNote, summarize } from '../../src/games/carcassonne/explain'
import game from '../../src/games/carcassonne/index'
import { boardOf, canPlace, castles, claimable, claimProblem, closed, closings, finals, freeMen, menIn, rim, spotProblem, spotsFor, totalOf, type CcAction, type CcState, type Group, type Man, type Placed } from '../../src/games/carcassonne/rules'
import { playToEnd, seats, start } from './helpers'

const CTX = { rand: 0, now: 0 }
/** 一块地：[类型, 列, 行, 顺时针转几下] */
type Lay = [id: string, x: number, y: number, r?: number]
/** 手工拼局面，顺便检查每条接缝都对得上 */
function lay(...list: Lay[]): Placed[] {
  let out: Placed[] = []
  for (const [id, x, y, r = 0] of list) {
    if (out.length) expect(spotProblem(out, typeIndex(id), { x, y, r }), `${id}@${x},${y}r${r}`).toBeNull()
    // 棋盘分析按数组缓存，每一步都要是新数组
    out = [...out, { t: typeIndex(id), x, y, r, seat: out.length ? 0 : null }]
  }
  return out
}
const ZERO = () => ({ city: 0, road: 0, cloister: 0, field: 0 })
function table(tiles: Placed[], over: Partial<CcState> = {}): CcState {
  const players = over.players ?? 2
  return { noFarmers: false, quick: false, players, tiles, men: [], points: Array.from({ length: players }, ZERO), deck: [], left: 0, dropped: [], hand: null, turn: 0, stage: 'tile', ...over }
}
const featAt = (tiles: Placed[], i: number, kind: FeatKind, nth = 0) => TYPES[tiles[i]!.t]!.feats.flatMap((f, k) => (f.kind === kind ? [k] : []))[nth]!
/** 第 i 块上、棋盘方向 h 这半边所在的草地 */
const meadow = (tiles: Placed[], i: number, h: number) => boardOf(tiles).of[i]![TURNED[tiles[i]!.t]![tiles[i]!.r]!.half[h]!]!
const groupAt = (tiles: Placed[], i: number, kind: FeatKind, nth = 0): Group => { const b = boardOf(tiles); return b.groups[b.of[i]![featAt(tiles, i, kind, nth)]!]! }
const man = (tiles: Placed[], seat: number, tile: number, kind: FeatKind, nth = 0): Man => ({ seat, tile, feat: featAt(tiles, tile, kind, nth) })
const act = (s: CcState, a: CcAction) => { expect(engine.validate(s, s.turn, a, CTX)).toBeNull(); return engine.reduce(s, s.turn, a, CTX) }

describe('终局升旗', () => {
  it('没有闭合的城时升在起始块那座城上；闭合一座就升一面，不升在没修完的城上', () => {
    const open = lay(['D', 0, 0])
    expect(castles(open)).toEqual([[0, featAt(open, 0, 'city')]])
    // 两块盖子对着盖，合成一座小城；右边那块的城还敞着
    const shut = lay(['D', 0, 0], ['E', 0, -1, 2], ['D', 1, 0])
    expect(castles(shut)).toHaveLength(1)
    const [tile, feat] = castles(shut)[0]!
    expect(closed(boardOf(shut).groups[boardOf(shut).of[tile]![feat]!]!)).toBe(true)
  })
})

describe('地形块表', () => {
  // 规则给的清单：代号、张数、上右下左、盾牌数
  const TABLE: Array<[string, number, string, number]> = [
    ['A', 2, 'FFRF', 0], ['B', 4, 'FFFF', 0], ['C', 1, 'CCCC', 1], ['D', 4, 'CRFR', 0], ['E', 5, 'CFFF', 0], ['F', 2, 'FCFC', 1], ['G', 1, 'FCFC', 0], ['H', 3, 'CFCF', 0],
    ['I', 2, 'CCFF', 0], ['J', 3, 'CRRF', 0], ['K', 3, 'CFRR', 0], ['L', 3, 'CRRR', 0], ['M', 2, 'CFFC', 1], ['N', 3, 'CFFC', 0], ['O', 2, 'CRRC', 1], ['P', 3, 'CRRC', 0],
    ['Q', 1, 'CCFC', 1], ['R', 3, 'CCFC', 0], ['S', 2, 'CCRC', 1], ['T', 1, 'CCRC', 0], ['U', 8, 'RFRF', 0], ['V', 9, 'FFRR', 0], ['W', 4, 'FRRR', 0], ['X', 1, 'RRRR', 0],
  ]
  it('24 种 72 张，张数、四边、盾牌与清单一致', () => {
    expect(TYPES).toHaveLength(24)
    expect(TILE_TOTAL).toBe(72)
    expect(TYPES.map((t) => [t.id, t.count, t.edges.map((e) => 'CRF'[e]).join(''), t.feats.filter((f) => f.shield).length])).toEqual(TABLE)
    expect(TYPES[START]!.id).toBe('D')
  })
  it('城和路的数目：相连的算一座，三岔四岔把路断开', () => {
    const n = (id: string, kind: FeatKind) => TYPES[typeIndex(id)]!.feats.filter((f) => f.kind === kind).length
    for (const id of 'CDEFGJKLMNOPQRST') expect(n(id, 'city'), id).toBe(1)
    for (const id of 'HI') expect(n(id, 'city'), id).toBe(2)
    for (const id of 'ADJKOPSTUV') expect(n(id, 'road'), id).toBe(1)
    for (const id of 'LW') expect(n(id, 'road'), id).toBe(3)
    expect(n('X', 'road')).toBe(4)
    for (const id of 'AB') expect(n(id, 'cloister'), id).toBe(1)
  })
  it('每条边、每个半边恰好归一个特征', () => {
    for (const t of TYPES) {
      t.edges.forEach((e, s) => {
        expect(t.feats.filter((f) => f.kind !== 'field' && f.sides.includes(s)).map((f) => f.kind), `${t.id} 边 ${s}`).toEqual(e === 0 ? ['city'] : e === 1 ? ['road'] : [])
        for (const h of [2 * s, 2 * s + 1]) expect(t.feats.filter((f) => f.halves.includes(h)), `${t.id} 半边 ${h}`).toHaveLength(e === 0 ? 0 : 1)
      })
    }
  })
  it('旋转后的边：顺时针转一下，上边变成右边', () => {
    TYPES.forEach((t, i) => {
      for (let r = 0; r < 4; r++) for (let s = 0; s < 4; s++) {
        expect(TURNED[i]![r]!.edges[(s + r) % 4], `${t.id} 转 ${r}`).toBe(t.edges[s])
        expect(TURNED[i]![r]!.half[(2 * (s + r)) % 8]).toBe(t.feats.findIndex((f) => f.halves.includes(2 * s)))
      }
      // turns 说的是转几下算不同：转过这么多下，四边必须和原来一样
      expect(TURNED[i]![t.turns % 4]!.edges).toEqual(t.edges)
    })
    expect(TURNED[typeIndex('J')]!.map((x) => x.edges.map((e) => 'CRF'[e]).join(''))).toEqual(['CRRF', 'FCRR', 'RFCR', 'RRFC'])
  })
  it('每个特征都有米宝的位置，互相隔得开；画面轮廓齐全', () => {
    TYPES.forEach((t, i) => {
      expect(ART[i]!.spots, t.id).toHaveLength(t.feats.length)
      t.feats.forEach((f, k) => expect(!!ART[i]!.shapes[k]).toBe(f.kind !== 'cloister'))
      ART[i]!.spots.forEach(([x, y], a) => ART[i]!.spots.forEach(([u, v], b) => { if (a < b) expect(Math.hypot(x - u, y - v), `${t.id} ${a}-${b}`).toBeGreaterThan(20) }))
    })
    expect(spotOf(typeIndex('E'), 0, 1)).toEqual([87, 50])
  })
})

describe('草地连通', () => {
  it('局面一：直路把左右两片草地隔开', () => {
    const t = lay(['U', 0, 0], ['U', 0, 1])
    expect(meadow(t, 0, 2)).toBe(meadow(t, 1, 3))
    expect(meadow(t, 0, 7)).toBe(meadow(t, 1, 6))
    expect(meadow(t, 0, 2)).not.toBe(meadow(t, 0, 7))
    expect(boardOf(t).groups.filter((g) => g.kind === 'field')).toHaveLength(2)
  })
  it('局面二：绕过路的尽头，两侧连成一片', () => {
    // 修道院门口的路到此为止，路两边的草地从修道院背后连起来
    const t = lay(['A', 0, 0], ['U', 0, 1])
    expect(meadow(t, 1, 2)).toBe(meadow(t, 1, 7))
    expect(boardOf(t).groups.filter((g) => g.kind === 'field')).toHaveLength(1)
  })
  it('局面三：绕过城，城两边的草地从下面连通，并且只接触一座城', () => {
    const t = lay(['E', 0, 0, 1], ['E', 1, 0, 3], ['B', 0, 1], ['B', 1, 1])
    expect(meadow(t, 0, 6)).toBe(meadow(t, 1, 2))
    const g = boardOf(t).groups[meadow(t, 0, 6)]!
    expect(g.cities).toHaveLength(1)
    expect(closed(boardOf(t).groups[g.cities[0]!]!)).toBe(true)
  })
  it('局面四：横贯的城把上下草地隔开，封口后从城的两头绕过去连通', () => {
    const alone = lay(['G', 0, 0], ['F', 1, 0])
    expect(meadow(alone, 0, 0)).not.toBe(meadow(alone, 0, 4))
    expect(boardOf(alone).groups[meadow(alone, 0, 0)]!.cities).toEqual(boardOf(alone).groups[meadow(alone, 0, 4)]!.cities)
    const t = lay(['G', 0, 0], ['E', 1, 0, 3])
    // 城帽外侧的草地自己是一整片，但和横贯那块只隔着城边，还没有接上
    expect(meadow(t, 1, 0)).toBe(meadow(t, 1, 4))
    expect(meadow(t, 0, 0)).not.toBe(meadow(t, 0, 4))
    const wrapped = lay(['G', 0, 0], ['E', 1, 0, 3], ['B', 1, -1], ['B', 0, -1], ['B', 1, 1], ['B', 0, 1])
    expect(meadow(wrapped, 0, 0)).toBe(meadow(wrapped, 0, 4))
  })
  it('局面五：十字路口的四个角互不相通', () => {
    const t = lay(['X', 0, 0])
    expect(new Set([meadow(t, 0, 0), meadow(t, 0, 2), meadow(t, 0, 4), meadow(t, 0, 6)]).size).toBe(4)
    expect([meadow(t, 0, 7), meadow(t, 0, 1), meadow(t, 0, 3), meadow(t, 0, 5)]).toEqual([meadow(t, 0, 0), meadow(t, 0, 2), meadow(t, 0, 4), meadow(t, 0, 6)])
    // 上面接一座修道院：左上角和右上角从修道院背后连上，下面两个角仍然分开
    const u = lay(['X', 0, 0], ['A', 0, -1])
    expect(meadow(u, 0, 0)).toBe(meadow(u, 0, 1))
    expect(meadow(u, 0, 3)).not.toBe(meadow(u, 0, 6))
  })
  it('局面六：弯路围成一圈，圈里圈外是两片', () => {
    // V 是下左弯：四块转成一个环
    const t = lay(['V', 0, 0, 3], ['V', 1, 0, 0], ['V', 1, 1, 1], ['V', 0, 1, 2])
    const inner = [meadow(t, 0, 3), meadow(t, 1, 5), meadow(t, 2, 7), meadow(t, 3, 1)]
    expect(new Set(inner).size).toBe(1)
    const outer = [meadow(t, 0, 0), meadow(t, 1, 0), meadow(t, 2, 4), meadow(t, 3, 4)]
    expect(new Set(outer).size).toBe(1)
    expect(inner[0]).not.toBe(outer[0])
  })
  it('局面七：城外三岔口，城下的两角相连，路下的两角分开', () => {
    const t = lay(['L', 0, 0])
    expect(meadow(t, 0, 2)).toBe(meadow(t, 0, 7))
    expect(meadow(t, 0, 3)).not.toBe(meadow(t, 0, 6))
    expect(boardOf(t).groups[meadow(t, 0, 2)]!.cities).toHaveLength(1)
    expect(boardOf(t).groups[meadow(t, 0, 3)]!.cities).toHaveLength(0)
  })
  it('局面八：城门的路把门外草地分成左右两片，都挨着城', () => {
    const t = lay(['T', 0, 0], ['U', 0, 1])
    expect(meadow(t, 1, 2)).not.toBe(meadow(t, 1, 7))
    for (const h of [2, 7]) expect(boardOf(t).groups[meadow(t, 1, h)]!.cities).toHaveLength(1)
  })
})

describe('放地形块', () => {
  it('要挨着已有的块，所有接触的边都要吻合', () => {
    const t = lay(['D', 0, 0])
    expect(spotProblem(t, typeIndex('U'), { x: 1, y: 0, r: 1 })).toBeNull()
    expect(spotProblem(t, typeIndex('U'), { x: 1, y: 0, r: 0 })).toContain('边对不上')
    expect(spotProblem(t, typeIndex('U'), { x: 2, y: 0, r: 1 })).toContain('挨着')
    expect(spotProblem(t, typeIndex('U'), { x: 1, y: 1, r: 1 })).toContain('挨着')
    expect(spotProblem(t, typeIndex('U'), { x: 0, y: 0, r: 1 })).toContain('已经有')
    // 弯路把路引向下方，只有上边是路的朝向接得上
    const u = lay(['D', 0, 0], ['U', 1, 0, 1], ['V', 2, 0, 0])
    expect(spotsFor(u, typeIndex('U')).some((p) => p.x === 2 && p.y === 1 && p.r === 0)).toBe(true)
    expect(spotsFor(u, typeIndex('B')).some((p) => p.x === 2 && p.y === 1)).toBe(false)
  })
  it('枚举结果与逐格逐方向硬查一致，看起来一样的方向只列一次', () => {
    const [end] = playToEnd(engine, 3, { seeds: 1, seedFrom: 5, difficulty: 'easy' })
    const tiles = end!.tiles.slice(0, 40)
    TYPES.forEach((t, i) => {
      const got = new Set(spotsFor(tiles, i).map((p) => `${p.x},${p.y},${p.r}`)), want = new Set<string>()
      for (const { x, y } of rim(tiles)) for (let r = 0; r < 4; r++) if (!spotProblem(tiles, i, { x, y, r })) want.add(`${x},${y},${r % t.turns}`)
      expect(got).toEqual(want)
      expect(canPlace(tiles, i)).toBe(want.size > 0)
    })
  })
  it('哪儿都放不下就弃掉重摸；牌堆摸空直接终局', () => {
    const tiles = lay(['X', 0, 0]), C = typeIndex('C'), V = typeIndex('V'), B = typeIndex('B')
    expect(canPlace(tiles, C)).toBe(false)
    expect(canPlace(tiles, B)).toBe(false)
    const s = table(tiles, { hand: V, deck: [C, B, V, C], left: 4 })
    const placed = act(s, { type: 'place', x: 0, y: -1, r: 0 })
    const next = act(placed.state, { type: 'skip' })
    // 放下弯路后仍然没有城边；修道院这时有草边可接
    expect(next.state.dropped).toEqual([C])
    expect(next.state).toMatchObject({ hand: B, left: 2, turn: 1, stage: 'tile' })
    expect(next.events.filter((e) => e.type === 'drop').map((e) => e.t)).toEqual([C])
    const end = engine.reduce({ ...placed.state, deck: [C, C], left: 2 }, 0, { type: 'skip' }, CTX)
    expect(end.state).toMatchObject({ stage: 'over', hand: null, left: 0, dropped: [C, C] })
    expect(engine.result(end.state)).not.toBeNull()
  })
})

describe('闭合计分', () => {
  it('只有两块的小城得 4 分，米宝随即收回', () => {
    const tiles = lay(['E', 0, 0]), s = table(tiles, { hand: typeIndex('E'), men: [man(tiles, 0, 0, 'city')], deck: [typeIndex('B')], left: 1 })
    const a = act(s, { type: 'place', x: 0, y: -1, r: 2 })
    expect(a.state.stage).toBe('man')
    expect(a.state.points[0]!.city).toBe(0)
    const b = act(a.state, { type: 'skip' })
    expect(b.state.points[0]).toEqual({ ...ZERO(), city: 4 })
    expect(b.state.men).toHaveLength(0)
    expect(b.events.find((e) => e.type === 'close')).toMatchObject({ kind: 'city', points: 4, winners: [0] })
  })
  it('刚派上去就闭合：当场得分，当场收回', () => {
    const tiles = lay(['E', 0, 0]), s = table(tiles, { hand: typeIndex('E'), deck: [typeIndex('B')], left: 1 })
    const a = act(s, { type: 'place', x: 0, y: -1, r: 2 }), b = act(a.state, { type: 'claim', feat: 0 })
    expect(b.state.points[0]!.city).toBe(4)
    expect(freeMen(b.state, 0)).toBe(MEN)
  })
  it('盾牌每面加 2 分', () => {
    const tiles = lay(['F', 0, 0], ['E', 1, 0, 3], ['E', -1, 0, 1])
    expect(closings(tiles, [man(tiles, 1, 0, 'city')])).toMatchObject([{ points: 8, winners: [1] }])
  })
  it('四面整座城配四个城帽：5 块 + 1 盾 = 12 分', () => {
    const tiles = lay(['C', 0, 0], ['E', 0, -1, 2], ['E', 1, 0, 3], ['E', 0, 1, 0], ['E', -1, 0, 1])
    expect(closings(tiles, [man(tiles, 0, 0, 'city')])[0]).toMatchObject({ points: 12, winners: [0] })
  })
  it('路两头到路口就闭合，每块 1 分；路口的其他方向不受影响', () => {
    const tiles = lay(['W', 0, 0], ['U', 1, 0, 1], ['W', 2, 0, 1])
    const done = closings(tiles, [man(tiles, 0, 1, 'road')])
    expect(done).toHaveLength(1)
    expect(done[0]).toMatchObject({ points: 3, winners: [0], group: { kind: 'road' } })
  })
  it('两人米宝一样多：各得全分，都收回', () => {
    // 两座各有主人的城，被中间一块连成一座并同时闭合
    const tiles = lay(['E', 0, 0, 1], ['B', 0, 1], ['B', 1, 1], ['B', 2, 1], ['E', 2, 0, 3])
    const s = table(tiles, { hand: typeIndex('G'), men: [man(tiles, 0, 0, 'city'), man(tiles, 1, 4, 'city')], deck: [typeIndex('B')], left: 1 })
    const a = act(s, { type: 'place', x: 1, y: 0, r: 0 })
    // 城已经有主，只剩草地能占
    expect(claimProblem(a.state, 0, 0)).toContain('已经有米宝')
    const b = act(a.state, { type: 'skip' })
    expect(b.state.points.map((p) => p.city)).toEqual([6, 6])
    expect(b.state.men).toHaveLength(0)
  })
  it('合并两座已有米宝的城：多的一方独得，少的一方空手收回', () => {
    // 右边那座城是两块连成的，1 号玩家有两个米宝
    const tiles = lay(['E', 0, 0, 1], ['B', 0, 1], ['B', 1, 1], ['B', 2, 1], ['G', 2, 0], ['E', 3, 0, 3])
    const men = [man(tiles, 0, 0, 'city'), man(tiles, 1, 4, 'city'), man(tiles, 1, 5, 'city')]
    const s = table(tiles, { hand: typeIndex('G'), men, deck: [typeIndex('B')], left: 1 })
    const b = act(act(s, { type: 'place', x: 1, y: 0, r: 0 }).state, { type: 'skip' })
    expect(b.state.points.map((p) => p.city)).toEqual([0, 8])
    expect([freeMen(b.state, 0), freeMen(b.state, 1)]).toEqual([MEN, MEN])
  })
  it('绕成一圈的路：同一块只算一次', () => {
    const ring = lay(['V', 0, 0, 3], ['V', 1, 0, 0], ['V', 1, 1, 1], ['V', 0, 1, 2])
    expect(closings(ring, [man(ring, 1, 0, 'road')])).toMatchObject([{ points: 4, winners: [1] }])
    // 从三岔口出去绕一圈又回到同一个路口：路口那块有两个头在这条路上，仍只算一块
    const loop = lay(['W', 0, 0, 3], ['V', 1, 0, 0], ['V', 1, 1, 1], ['V', 0, 1, 2])
    const road = boardOf(loop).groups.find((g) => g.kind === 'road' && g.open === 0)!
    expect(road.nodes.filter(([i]) => i === 0)).toHaveLength(2)
    expect(road.tiles).toHaveLength(4)
    expect(closings(loop, [{ seat: 0, tile: 3, feat: 0 }])[0]!.points).toBe(4)
  })
  it('同一块的两段城墙属于同一座城时，也只算一块', () => {
    // H 上下两座城，从右边绕一圈连成一座
    const t = lay(['H', 0, 0], ['N', 0, -1, 2], ['N', 1, -1, 3], ['G', 1, 0, 1], ['N', 1, 1, 0], ['N', 0, 1, 1])
    const g = groupAt(t, 0, 'city')
    expect(g.id).toBe(groupAt(t, 0, 'city', 1).id)
    expect(g.tiles).toHaveLength(6)
    expect(g.nodes).toHaveLength(7)
  })
  it('没人占的闭合处不给任何人加分', () => {
    const s = table(lay(['E', 0, 0], ['E', 0, -1, 2]), { stage: 'man', deck: [typeIndex('B')], left: 1 })
    const b = act(s, { type: 'skip' })
    expect(b.state.points.map(totalOf)).toEqual([0, 0])
    expect(b.events.find((e) => e.type === 'close')).toMatchObject({ winners: [], men: [] })
  })
  it('修道院被别人补满：九格齐了得 9 分，算在主人头上', () => {
    const near: Lay[] = [['B', 1, 0], ['B', 1, 1], ['B', 0, 1], ['B', -1, 1], ['B', -1, 0], ['B', -1, -1], ['B', 0, -1]]
    const tiles = lay(['B', 0, 0], ...near)
    expect(groupAt(tiles, 0, 'cloister').open).toBe(1)
    const s = table(tiles, { turn: 1, hand: typeIndex('E'), men: [man(tiles, 0, 0, 'cloister')], deck: [typeIndex('B')], left: 1 })
    const b = act(act(s, { type: 'place', x: 1, y: -1, r: 0 }).state, { type: 'skip' })
    expect(b.state.points.map((p) => p.cloister)).toEqual([9, 0])
    expect(freeMen(b.state, 0)).toBe(MEN)
  })
  it('自己填进九宫格正中也能立刻得 9 分', () => {
    const tiles = lay(['B', 0, 0], ['B', 1, 0], ['B', 2, 0], ['B', 2, 1], ['B', 2, 2], ['B', 1, 2], ['B', 0, 2], ['B', 0, 1])
    const s = table(tiles, { hand: typeIndex('B'), deck: [typeIndex('B')], left: 1 })
    const a = act(s, { type: 'place', x: 1, y: 1, r: 0 }), b = act(a.state, { type: 'claim', feat: 0 })
    expect(b.state.points[0]!.cloister).toBe(9)
  })
})

describe('派米宝', () => {
  it('相连的特征上已有米宝就不能放，别处照样可以', () => {
    const tiles = lay(['U', 0, 0], ['U', 0, 1]), s = table(tiles, { stage: 'man', men: [man(tiles, 1, 0, 'road')] })
    expect(claimProblem(s, 0, 0)).toContain('路上已经有米宝')
    expect(claimable(s, 0)).toEqual([1, 2])
    expect(engine.validate(s, 0, { type: 'claim', feat: 0 }, CTX)).toContain('已经有米宝')
  })
  it('经过刚放的这块才连上的，也算已经有人', () => {
    // 最右边的路口有一条路朝左，已经有主；中间一放才和左边连成一条
    const tiles = lay(['W', 0, 0, 3], ['V', 0, -1, 3], ['U', 1, -1, 1], ['V', 2, -1, 0], ['W', 2, 0, 1])
    const west = TURNED[tiles[4]!.t]![tiles[4]!.r]!.side[3]!
    const s = table(tiles, { hand: typeIndex('U'), men: [{ seat: 1, tile: 4, feat: west }] })
    expect(boardOf(tiles).groups[boardOf(tiles).of[4]![west]!]!.tiles).toEqual([4])
    const a = act(s, { type: 'place', x: 1, y: 0, r: 1 })
    expect([...groupAt(a.state.tiles, 5, 'road').tiles].sort()).toEqual([0, 4, 5])
    expect(claimProblem(a.state, 0, 0)).toContain('已经有米宝')
  })
  it('草地同样看整片：隔着好几块也算有人', () => {
    const tiles = lay(['B', 0, 0], ['B', 1, 0], ['B', 2, 0], ['B', 3, 0]), s = table(tiles, { stage: 'man', men: [man(tiles, 1, 0, 'field')] })
    expect(claimable(s, 0)).toEqual([0])
    expect(claimProblem(s, 0, 1)).toContain('草地上已经有米宝')
  })
  it('每人 7 个，用完就跳过这一步；收回来的以后的回合才能用', () => {
    const tiles = lay(['E', 0, 0], ['B', 1, 0], ['B', 2, 0], ['B', 3, 0], ['B', 4, 0], ['B', 5, 0], ['B', 6, 0])
    const men = [man(tiles, 0, 0, 'city'), ...[1, 2, 3, 4, 5, 6].map((i) => man(tiles, 0, i, 'cloister'))]
    const U = typeIndex('U'), s = table(tiles, { hand: typeIndex('E'), men, deck: [U, U, U], left: 3 })
    expect(freeMen(s, 0)).toBe(0)
    // 这一放会让城闭合、收回一个米宝，但本回合不再询问
    const a = act(s, { type: 'place', x: 0, y: -1, r: 2 })
    expect(a.state).toMatchObject({ turn: 1, stage: 'tile' })
    expect(a.state.points[0]!.city).toBe(4)
    expect(freeMen(a.state, 0)).toBe(1)
    // 对手走完，轮回来就能派了
    const b = act(a.state, { type: 'place', ...spotsFor(a.state.tiles, U)[0]! }), c = act(b.state, { type: 'skip' })
    const d = act(c.state, { type: 'place', ...spotsFor(c.state.tiles, U)[0]! })
    expect(d.state).toMatchObject({ turn: 0, stage: 'man' })
    expect(claimable(d.state, 0).length).toBeGreaterThan(0)
  })
  it('房规「不放农夫」：草地不能占；只有草地能占时直接跳过', () => {
    const tiles = lay(['U', 0, 0]), s = table(tiles, { noFarmers: true, hand: typeIndex('U'), men: [man(tiles, 1, 0, 'road')], deck: [typeIndex('U')], left: 1 })
    const a = act(s, { type: 'place', x: 0, y: 1, r: 0 })
    expect(a.state).toMatchObject({ turn: 1, stage: 'tile' })
    expect(claimProblem({ ...s, stage: 'man' }, 0, 1)).toContain('不放农夫')
  })
})

describe('终局清点', () => {
  it('没闭合的路和城每块 1 分，盾 1 分；修道院 1 + 周围块数', () => {
    const tiles = lay(['U', 0, 0], ['U', 0, 1], ['B', 1, 0], ['M', -1, 0])
    const men = [man(tiles, 0, 0, 'road'), man(tiles, 1, 2, 'cloister'), man(tiles, 1, 3, 'city')]
    const got = Object.fromEntries(finals({ tiles, men }).map((d) => [d.group.kind, [d.points, d.winners]]))
    // 修道院周围有两块直路，左边隔一格的城不算
    expect(got).toEqual({ road: [2, [0]], city: [2, [1]], cloister: [3, [1]] })
  })
  it('草地：每座闭合的城 3 分，没闭合的不算', () => {
    const tiles = lay(['E', 0, 0], ['E', 0, -1, 2], ['E', 1, 0, 1], ['B', 0, 1])
    expect(groupAt(tiles, 3, 'field').cities).toHaveLength(2)
    expect(finals({ tiles, men: [man(tiles, 0, 3, 'field')] })).toMatchObject([{ points: 3, winners: [0] }])
  })
  it('一座城被两片草地各算一次；同一片里并列都得', () => {
    // 城门的路把下方草地分成左右，两边都挨着这座闭合的城
    const tiles = lay(['T', 0, 0], ['E', 0, -1, 2], ['E', 1, 0, 3], ['E', -1, 0, 1], ['U', 0, 1])
    expect(groupAt(tiles, 0, 'city').open).toBe(0)
    const left = meadow(tiles, 4, 7), right = meadow(tiles, 4, 2), half = (i: number, h: number) => TURNED[tiles[i]!.t]![tiles[i]!.r]!.half[h]!
    expect(left).not.toBe(right)
    const men: Man[] = [{ seat: 0, tile: 4, feat: half(4, 7) }, { seat: 1, tile: 4, feat: half(4, 2) }]
    expect(finals({ tiles, men }).map((d) => [d.points, d.winners]).sort()).toEqual([[3, [0]], [3, [1]]])
    const both = [...men, { seat: 1, tile: 0, feat: half(0, 5) }]
    expect(menIn(boardOf(tiles), both, left).map((m) => m.seat)).toEqual([0, 1])
    expect(finals({ tiles, men: both }).find((d) => d.group.id === left)).toMatchObject({ points: 3, winners: [0, 1] })
  })
  it('最后一块放完后，终局分加到各人各项里，平分并列', () => {
    const tiles = lay(['U', 0, 0]), s = table(tiles, { stage: 'man', men: [man(tiles, 1, 0, 'road')] })
    const end = act(s, { type: 'skip' }).state
    expect(end.stage).toBe('over')
    expect(end.points[1]).toEqual({ ...ZERO(), road: 1 })
    expect(engine.result(end)).toMatchObject({ winners: [1], scores: [0, 1] })
    expect(engine.result(table(tiles, { stage: 'over' }))).toMatchObject({ winners: [0, 1], scores: [0, 0] })
  })
})

/** 每一步都核对的不变量 */
function invariants(s: CcState) {
  expect(s.left).toBe(s.deck.length)
  const used = [...s.tiles.map((p) => p.t), ...s.dropped, ...s.deck, ...(s.hand === null ? [] : [s.hand])]
  expect(used).toHaveLength(s.quick ? QUICK_TOTAL : TILE_TOTAL)
  const board = boardOf(s.tiles)
  for (let seat = 0; seat < s.players; seat++) expect(freeMen(s, seat)).toBeGreaterThanOrEqual(0)
  // 闭合的地方结算后不该还留着米宝
  if (s.stage === 'tile') for (const m of s.men) expect(closed(board.groups[board.of[m.tile]![m.feat]!]!)).toBe(false)
  if (s.hand !== null) expect(canPlace(s.tiles, s.hand)).toBe(true)
  if (s.noFarmers) for (const m of s.men) expect(TYPES[s.tiles[m.tile]!.t]!.feats[m.feat]!.kind).not.toBe('field')
}
/** 用逐半边泛洪重算草地，和并查集的结果对照 */
function flood(tiles: Placed[]) {
  const at = new Map(tiles.map((p, i) => [`${p.x},${p.y}`, i])), id = new Map<string, number>()
  let n = 0
  tiles.forEach((p, i) => TYPES[p.t]!.feats.forEach((f, k) => {
    if (f.kind !== 'field' || id.has(`${i}.${k}`)) return
    const todo: Array<[number, number]> = [[i, k]]
    id.set(`${i}.${k}`, n)
    while (todo.length) {
      const [a, b] = todo.pop()!, q = tiles[a]!
      for (const h0 of TYPES[q.t]!.feats[b]!.halves) {
        const h = (h0 + 2 * q.r) % 8, s = h >> 1, j = at.get(`${q.x + STEP[s]![0]},${q.y + STEP[s]![1]}`)
        if (j === undefined) continue
        const g = TURNED[tiles[j]!.t]![tiles[j]!.r]!.half[((s + 2) % 4) * 2 + (h % 2 ? 0 : 1)]!
        if (!id.has(`${j}.${g}`)) { id.set(`${j}.${g}`, n); todo.push([j, g]) }
      }
    }
    n++
  }))
  return { id, n }
}

describe('整局', () => {
  for (const n of [2, 3, 4, 5]) it(`${n} 人局能打完，牌数、米宝数始终正确`, () => {
    for (const s of playToEnd(engine, n, { seeds: 2, difficulty: 'normal', check: invariants })) {
      expect(s.tiles.length + s.dropped.length).toBe(TILE_TOTAL)
      expect(s.left).toBe(0)
      expect(JSON.stringify(s).length).toBeLessThan(30_000)
    }
  })
  for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) it(`${difficulty} 难度，含房规`, () => {
    for (const s of playToEnd(engine, 3, { seeds: 1, seedFrom: 20, difficulty, options: { noFarmers: true, quick: true }, check: invariants })) {
      expect(s.tiles.length + s.dropped.length).toBe(QUICK_TOTAL)
      expect(s.points.every((p) => p.field === 0)).toBe(true)
    }
    playToEnd(engine, 5, { seeds: 1, seedFrom: 30, difficulty, check: invariants })
  })
  it('打完的大棋盘上，草地分片与逐半边泛洪一致', () => {
    for (const s of playToEnd(engine, 4, { seeds: 3, seedFrom: 50, difficulty: 'normal' })) {
      const { id, n } = flood(s.tiles), board = boardOf(s.tiles), map = new Map<number, number>()
      expect(board.groups.filter((g) => g.kind === 'field')).toHaveLength(n)
      s.tiles.forEach((p, i) => TYPES[p.t]!.feats.forEach((f, k) => { if (f.kind === 'field') { const a = board.of[i]![k]!, b = id.get(`${i}.${k}`)!; expect(map.get(a) ?? b).toBe(b); map.set(a, b) } }))
    }
  })
})

describe('AI', () => {
  const versus = (pair: [Difficulty, Difficulty], games: number) => {
    let wins = 0
    for (let i = 0; i < games; i++) {
      const flip = i % 2, level = flip ? [pair[1], pair[0]] : pair, rng = rngFrom(900 + i)
      let s = engine.init(seats(2), 300 + (i >> 1), engine.defaultOptions, 0)
      while (s.stage !== 'over') s = engine.reduce(s, s.turn, engine.ai(engine.view!(s, s.turn), s.turn, level[s.turn]!, rng), CTX).state
      const { winners } = engine.result(s)!
      wins += winners.length > 1 ? 0.5 : winners[0] === flip ? 1 : 0
    }
    return wins / games
  }
  it('大师明显强过普通，普通明显强过轻松', () => {
    expect(versus(['hard', 'normal'], 12)).toBeGreaterThanOrEqual(0.7)
    expect(versus(['normal', 'easy'], 12)).toBeGreaterThanOrEqual(0.65)
  })
  it('大棋盘上大师单步也在 300ms 以内', () => {
    const cost: number[] = []
    playToEnd(engine, 5, { seeds: 1, seedFrom: 77, difficulty: 'normal', check: (s) => {
      if (s.stage === 'over' || s.tiles.length < 45 || s.tiles.length % 4) return
      const view = engine.view!(s, s.turn), t = performance.now()
      const a = engine.ai(view, s.turn, 'hard', rngFrom(s.tiles.length))
      cost.push(performance.now() - t)
      expect(engine.validate(s, s.turn, a, CTX)).toBeNull()
    } })
    expect(cost.length).toBeGreaterThan(5)
    // 看中位数：机器偶尔被别的程序抢占，不该算到算法头上
    expect(cost.sort((a, b) => a - b)[cost.length >> 1]).toBeLessThan(150)
  })
  it('快没牌时，能立刻得分的机会不会放过', () => {
    const tiles = lay(['F', 0, 0], ['E', 1, 0, 3]), s = table(tiles, { hand: typeIndex('E'), men: [man(tiles, 0, 0, 'city')], left: 1 })
    for (const level of ['normal', 'hard'] as const) expect(engine.ai(s, 0, level, rngFrom(3))).toEqual({ type: 'place', x: -1, y: 0, r: 1 })
  })
})

describe('隐藏信息与容错', () => {
  it('任何人的视角里都没有牌堆内容，只有张数', () => {
    const secret = [typeIndex('C'), typeIndex('X'), typeIndex('Q')]
    const s: CcState = { ...start(engine, 3).state, deck: secret, left: secret.length }
    for (const seat of [0, 1, 2, null]) {
      const v = engine.view!(s, seat)
      expect(v.deck).toEqual([])
      expect(v.left).toBe(3)
      expect(JSON.stringify(v)).not.toContain(JSON.stringify(secret).slice(1, -1))
      // 只差牌堆顺序的两个局面，看到的完全一样
      expect(engine.view!({ ...s, deck: [...secret].reverse() }, seat)).toEqual(v)
    }
  })
  it('事件里只出现已经翻开的牌', () => {
    let s = start(engine, 2, {}, 9).state
    const rng = rngFrom(4)
    for (let i = 0; i < 60 && s.stage !== 'over'; i++) {
      const { state, events } = engine.reduce(s, s.turn, engine.ai(engine.view!(s, s.turn), s.turn, 'easy', rng), CTX)
      const known = [...state.dropped, state.hand, state.tiles[state.tiles.length - 1]!.t]
      for (const e of events) if ('t' in e) expect(known).toContain(e.t)
      expect(events.some((e) => 'deck' in e)).toBe(false)
      s = state
    }
  })
  it('畸形动作一律给中文原因，不抛错', () => {
    const s = start(engine, 2).state, m = { ...s, stage: 'man' as const, hand: null }
    const bad: unknown[] = [null, undefined, 1, 'place', [], {}, { type: 'x' }, { type: 'place' }, { type: 'place', x: 0.5, y: 0, r: 0 }, { type: 'place', x: 1, y: 0, r: 4 }, { type: 'place', x: 1, y: 0, r: -1 }, { type: 'place', x: 1e9, y: 0, r: 0 }, { type: 'place', x: '1', y: 0, r: 0 }, { type: 'place', x: NaN, y: 0, r: 0 }, { type: 'claim' }, { type: 'claim', feat: -1 }, { type: 'claim', feat: 1.5 }, { type: 'claim', feat: 99 }, { type: 'claim', feat: '0' }, { type: 'claim', feat: null }]
    for (const state of [s, m]) for (const a of bad) expect(engine.validate(state, state.turn, a as CcAction, CTX), JSON.stringify(a)).toMatch(/[\u4e00-\u9fa5]/)
    expect(engine.validate(s, 1 - s.turn, { type: 'skip' }, CTX)).toBe('还没轮到你')
    expect(engine.validate(s, s.turn, { type: 'skip' }, CTX)).toContain('先把')
    expect(engine.validate({ ...s, stage: 'over' }, s.turn, { type: 'skip' }, CTX)).toContain('结束')
  })
})

describe('解说与明细', () => {
  it('自对弈里每个动作都有完整文案，脱敏局面也不报错', () => {
    const kinds = new Set<string>()
    for (const n of [2, 5]) {
      let s = start(engine, n, {}, 40 + n).state
      const rng = rngFrom(n)
      while (s.stage !== 'over') {
        const a = engine.ai(engine.view!(s, s.turn), s.turn, 'normal', rng)
        for (const state of [s, engine.view!(s, s.turn), engine.view!(s, null)]) {
          const e = explain(state, s.turn, a), text = JSON.stringify(e)
          expect(text).not.toMatch(/undefined|NaN|null/)
          expect(e.text.length).toBeGreaterThan(3)
          expect(e.targets?.length).toBeGreaterThan(0)
        }
        kinds.add(a.type)
        if (s.stage === 'man') TYPES[s.tiles[s.tiles.length - 1]!.t]!.feats.forEach((_, f) => {
          const note = spotNote(s, f, (x) => `P${x}`)
          expect(note.open).toBe(!claimProblem(s, s.turn, f))
          expect(JSON.stringify(note)).not.toMatch(/undefined|NaN|null/)
        })
        s = engine.reduce(s, s.turn, a, CTX).state
      }
      const rows = summarize(s).breakdown!.filter((r) => !r.plain)
      expect(rows.map((r) => r.label)).toEqual(['城堡', '道路', '修道院', '草地'])
      s.points.forEach((_, seat) => expect(rows.reduce((sum, r) => sum + r.values[seat]!, 0)).toBe(engine.result(s)!.scores![seat]))
    }
    expect([...kinds].sort()).toEqual(['claim', 'place', 'skip'])
  })
  it('预放时说清会不会立即得分', () => {
    const tiles = lay(['E', 0, 0]), name = (n: number) => `P${n}`, s = table(tiles, { hand: typeIndex('E'), men: [man(tiles, 1, 0, 'city')] })
    expect(outlookText(outlookOf(s, 0, { x: 0, y: -1, r: 2 }), 7, name)).toBe('闭合 2 块的城，P1得 4 分')
    const free = { ...s, men: [] }
    expect(outlookText(outlookOf(free, 0, { x: 0, y: -1, r: 2 }), 7, name)).toContain('派米宝上去得 4 分')
    expect(outlookText(outlookOf(free, 0, { x: 1, y: 0, r: 0 }), 7, name)).toBe('')
  })
  it('模块配置齐全', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true })
    expect(game.soloSeats.length).toBeLessThanOrEqual(6)
    expect(game.guide.tour).toHaveLength(3)
    expect(engine.defaultOptions).toEqual({ noFarmers: false, quick: false })
  })
})
