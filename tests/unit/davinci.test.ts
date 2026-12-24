import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { engine } from '../../src/games/davinci/engine'
import { explain } from '../../src/games/davinci/explain'
import module from '../../src/games/davinci/index'
import { infer } from '../../src/games/davinci/infer'
import { arrange, blockedAt, conceal, gapsFor, hiddenCount, JOKER, rankOf, type Color, type DavinciAction, type DavinciState, type Tile } from '../../src/games/davinci/rules'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 0 }
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard']
/** 牌面速记：b7 黑 7，w0 白 0，b- 黑百搭；大写表示已亮出 */
function parse(code: string): { c: Color; n: number; up: boolean } {
  const color = code[0]!
  return { c: color.toLowerCase() === 'b' ? 0 : 1, n: code.slice(1) === '-' ? JOKER : Number(code.slice(1)), up: color === color.toUpperCase() }
}
/** 按给定牌列摆局面。pool 里靠后的先抽；轮到 0 号 */
function setup(rows: string[], { drawn, pool = [], joker = false, ...extra }: { drawn?: string; pool?: string[]; joker?: boolean } & Partial<Omit<DavinciState, 'drawn' | 'pool'>> = {}): DavinciState {
  let k = 0
  const tile = (code: string): Tile => ({ k: k++, ...parse(code) })
  const table = rows.map((row) => row.split(' ').map(tile)), held = drawn ? tile(drawn) : null
  const stock = pool.map(parse)
  const left = ([0, 1] as const).map((c) => stock.filter((t) => t.c === c).map((t) => t.n)) as [number[], number[]]
  return {
    options: { joker }, rows: table, pool: left, left: [left[0].length, left[1].length], phase: held ? 'guess' : stock.length ? 'draw' : 'guess',
    ready: rows.map(() => true), turn: 0, drawn: held, streak: 0, turns: 0, dealt: k, out: [], log: [], ...extra,
  }
}
const show = (row: Tile[]) => row.map((t) => { const s = `${t.c ? 'w' : 'b'}${t.n === null ? '?' : t.n === JOKER ? '-' : t.n}`; return t.up ? s.toUpperCase() : s }).join(' ')
const reject = (s: DavinciState, seat: Seat, action: unknown) => engine.validate(s, seat, action as DavinciAction, ctx)
function act(s: DavinciState, action: DavinciAction, seat = s.turn) {
  expect(reject(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
const names = (events: GameEvent[]) => events.map((e) => e.type)
/** 数字牌始终从小到大，同数字黑在白左 */
function sorted(row: Tile[]) {
  const ranks = row.filter((t) => t.n !== null && t.n !== JOKER).map((t) => rankOf(t.c, t.n!))
  return ranks.every((r, i) => !i || r > ranks[i - 1]!)
}
/** 逐步走完一局，每一步都交给 visit */
function run(players: number, seed: number, level: Difficulty | Difficulty[], options: object, visit: (s: DavinciState, seat: Seat, action: DavinciAction, next: DavinciState, events: GameEvent[]) => void) {
  const rng = rngFrom(seed * 31 + 5)
  let s = engine.init(seats(players), seed, { joker: false, ...options }, 0)
  while (!engine.result(s)) {
    const active = engine.active(s), seat = active[Math.floor(rng() * active.length)]!
    const action = engine.ai(conceal(s, seat), seat, typeof level === 'string' ? level : level[seat]!, rng)
    const { state, events } = engine.reduce(s, seat, action, ctx)
    visit(s, seat, action, state, events)
    s = state
  }
  return s
}

describe('开局', () => {
  it.each([[2, false], [3, false], [4, false], [2, true], [4, true]] as const)('%i 人，百搭 %s：2–3 人每人 4 块、4 人每人 3 块，从小到大，牌不重不漏', (players, joker) => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = start(engine, players, { joker }, seed).state
      const all = [...s.rows.flat().map((t) => t.c * 13 + t.n!), ...s.pool.flatMap((list, c) => list.map((n) => c * 13 + n))].sort((a, b) => a - b)
      expect(all).toEqual(Array.from({ length: 26 }, (_, i) => i).filter((i) => joker || i % 13 !== JOKER))
      for (const row of s.rows) { expect(row).toHaveLength(players === 4 ? 3 : 4); expect(sorted(row)).toBe(true); expect(row.every((t) => !t.up)).toBe(true) }
      expect(s.left).toEqual([s.pool[0].length, s.pool[1].length])
      // 编号连着发，下一块抽的牌不会和手里的重号
      expect(s.rows.flat().map((t) => t.k).sort((a, b) => a - b)).toEqual(Array.from({ length: s.dealt }, (_, i) => i))
      expect(s.dealt).toBe(players === 4 ? 12 : players * 4)
      expect(s.phase).toBe(joker ? 'ready' : 'draw')
    }
  })
  it('先手随机', () => {
    expect(new Set(Array.from({ length: 40 }, (_, seed) => start(engine, 4, {}, seed).state.turn)).size).toBe(4)
  })
})

describe('排列', () => {
  it('同数字黑在左白在右', () => {
    const row = setup(['b3 w5 b9', 'b0']).rows[0]!
    expect(gapsFor(row, { c: 0, n: 5 })).toEqual([1])
    expect(gapsFor(row, { c: 1, n: 3 })).toEqual([1])
    expect(gapsFor(row, { c: 0, n: 0 })).toEqual([0])
    expect(gapsFor(row, { c: 1, n: 9 })).toEqual([3])
    const s = act(setup(['w5 b9', 'w1 w2'], { drawn: 'b5', pool: ['b1'], streak: 1 }), { type: 'stop' }).state
    expect(show(s.rows[0]!)).toBe('b5 w5 b9')
  })
  it('整局里每一次插牌后都保持有序', () => {
    for (const joker of [false, true]) for (let seed = 1; seed <= 25; seed++) run(3, seed, 'normal', { joker }, (_s, _seat, _a, next) => { for (const row of next.rows) expect(sorted(row)).toBe(true) })
  })
})

describe('抽牌', () => {
  it('按颜色抽最上面一块，只能抽一次，抽了才能猜', () => {
    const s = setup(['b3 w5', 'b8 w9'], { pool: ['b1', 'b7', 'w2'] })
    expect(reject(s, 0, { type: 'guess', to: 1, at: 0, n: 8 })).toContain('先抽')
    expect(reject(s, 0, { type: 'stop' })).not.toBeNull()
    const next = act(s, { type: 'draw', c: 0 }).state
    expect(next.drawn).toMatchObject({ c: 0, n: 7, up: false, k: s.dealt })
    expect(next).toMatchObject({ left: [1, 1], phase: 'guess', dealt: s.dealt + 1 })
    expect(reject(next, 0, { type: 'draw', c: 1 })).toContain('已经抽过')
  })
  it('某种颜色抽空后只能抽另一种', () => {
    const s = setup(['b3 w5', 'b8 w9'], { pool: ['w2'] })
    expect(reject(s, 0, { type: 'draw', c: 0 })).toBe('黑牌抽完了，换另一种颜色')
    expect(act(s, { type: 'draw', c: 1 }).state.left).toEqual([0, 0])
    for (const level of LEVELS) expect(engine.ai(conceal(s, 0), 0, level, rngFrom(1))).toEqual({ type: 'draw', c: 1 })
  })
  it('全部抽完就跳过抽牌', () => {
    const s = act(setup(['b3 w5', 'b8 w9'], { drawn: 'w4' }), { type: 'guess', to: 1, at: 0, n: 7 }).state
    expect(s).toMatchObject({ turn: 1, phase: 'guess', drawn: null })
    expect(reject(s, 1, { type: 'draw', c: 0 })).not.toBeNull()
  })
})

describe('猜牌', () => {
  const base = setup(['b3 w5', 'b8 w9 b11', 'b1 w1'], { drawn: 'w6', pool: ['b2', 'w2'] })
  it('猜中：对方亮牌，可以连猜，停手把新牌暗着插入', () => {
    expect(reject(base, 0, { type: 'stop' })).toBe('至少要猜一次')
    const one = act(base, { type: 'guess', to: 1, at: 0, n: 8 })
    expect(show(one.state.rows[1]!)).toBe('B8 w9 b11')
    expect(one.state).toMatchObject({ turn: 0, phase: 'guess', streak: 1 })
    expect(one.events[0]).toMatchObject({ type: 'guess', ok: true, streak: 1, c: 0, n: 8 })
    const two = act(one.state, { type: 'guess', to: 2, at: 1, n: 1 }).state
    expect(two).toMatchObject({ turn: 0, streak: 2 })
    const done = act(two, { type: 'stop' })
    expect(show(done.state.rows[0]!)).toBe('b3 w5 w6')
    expect(done.state).toMatchObject({ turn: 1, phase: 'draw', streak: 0, drawn: null })
    expect(done.events).toContainEqual({ type: 'insert', seat: 0, k: base.drawn!.k, c: 1, at: 2, up: false })
  })
  it('猜错：新牌亮着插入，回合结束；连猜途中猜错也一样', () => {
    for (const s of [base, act(base, { type: 'guess', to: 1, at: 0, n: 8 }).state]) {
      const { state, events } = act(s, { type: 'guess', to: 1, at: 1, n: 10 })
      expect(show(state.rows[0]!)).toBe('b3 w5 W6')
      expect(state).toMatchObject({ turn: 1, phase: 'draw', streak: 0, drawn: null })
      expect(state.rows[1]![1]!.up).toBe(false)
      expect(names(events)).toEqual(['guess', 'flip', 'insert'])
    }
  })
  it('不能猜自己、亮牌、出局者和不存在的牌', () => {
    const s = setup(['b3 w5', 'B8 w9', 'B1 W1'], { drawn: 'w6', out: [2] })
    expect(reject(s, 0, { type: 'guess', to: 0, at: 0, n: 3 })).toContain('自己')
    expect(reject(s, 0, { type: 'guess', to: 1, at: 0, n: 8 })).toContain('已经亮')
    expect(reject(s, 0, { type: 'guess', to: 2, at: 0, n: 1 })).toContain('全部亮出')
    expect(reject(s, 0, { type: 'guess', to: 1, at: 2, n: 1 })).toContain('没有这块牌')
    expect(reject(s, 0, { type: 'guess', to: 1, at: 1, n: JOKER })).toContain('没有百搭')
    expect(reject(s, 1, { type: 'guess', to: 0, at: 0, n: 1 })).toBe('还没轮到你')
  })
})

describe('牌抽完以后', () => {
  it('猜错要自选一块暗牌亮出', () => {
    const s = setup(['b3 W5 b7', 'b8 w9'])
    const { state, events } = act(s, { type: 'guess', to: 1, at: 0, n: 9 })
    expect(state).toMatchObject({ phase: 'reveal', turn: 0 })
    expect(names(events)).toEqual(['guess'])
    expect(reject(state, 0, { type: 'reveal', at: 1 })).toContain('已经亮')
    expect(reject(state, 0, { type: 'guess', to: 1, at: 0, n: 8 })).toContain('亮出')
    const next = act(state, { type: 'reveal', at: 2 }).state
    expect(show(next.rows[0]!)).toBe('b3 W5 B7')
    expect(next).toMatchObject({ turn: 1, phase: 'guess', out: [] })
  })
  it('猜中可以停手，不插牌', () => {
    const s = act(setup(['b3 b7', 'b8 w9']), { type: 'guess', to: 1, at: 0, n: 8 }).state
    const next = act(s, { type: 'stop' })
    expect(names(next.events)).toEqual(['stop'])
    expect(next.state).toMatchObject({ turn: 1, phase: 'guess' })
  })
  it('只剩一块暗牌时猜错直接亮出并出局', () => {
    const three = act(setup(['B3 w5', 'b8 w9', 'w1']), { type: 'guess', to: 1, at: 0, n: 9 })
    expect(names(three.events)).toEqual(['guess', 'reveal', 'out'])
    expect(three.state).toMatchObject({ out: [0], turn: 1, phase: 'guess' })
    const two = act(setup(['B3 w5', 'b8 w9']), { type: 'guess', to: 1, at: 0, n: 9 }).state
    expect(engine.result(two)).toMatchObject({ winners: [1], scores: [0, 2] })
  })
})

describe('出局与胜负', () => {
  it('全部亮出的人出局，之后轮次跳过他', () => {
    const s = setup(['b3 w5', 'b8', 'b1 w1'], { drawn: 'w6', pool: ['b2', 'w2'] })
    const hit = act(s, { type: 'guess', to: 1, at: 0, n: 8 })
    expect(names(hit.events)).toEqual(['guess', 'out'])
    expect(hit.state.out).toEqual([1])
    expect(engine.score!(hit.state, 1)).toBe('出局')
    const next = act(hit.state, { type: 'stop' }).state
    expect(next.turn).toBe(2)
    expect(reject(next, 1, { type: 'draw', c: 0 })).toContain('出局')
    const again = act(act(next, { type: 'draw', c: 0 }).state, { type: 'guess', to: 0, at: 0, n: 9 }).state
    expect(again.turn).toBe(0)
  })
  it('最后还有暗牌的人获胜，手边的新牌归位并计入', () => {
    const end = act(setup(['b3 W5', 'b8'], { drawn: 'w4', pool: ['b2'] }), { type: 'guess', to: 1, at: 0, n: 8 })
    expect(names(end.events)).toEqual(['guess', 'out', 'insert', 'over'])
    expect(show(end.state.rows[0]!)).toBe('b3 w4 W5')
    expect(engine.result(end.state)).toMatchObject({ winners: [0], scores: [2, 0] })
    expect(engine.active(end.state)).toEqual([])
    expect(reject(end.state, 0, { type: 'stop' })).toBe('对局已经结束')
  })
})

describe('百搭牌', () => {
  const dealt = setup(['b3 w5 b9 w-', 'b1 w2 b4 w8', 'b0 w11 b- w-'], { joker: true, phase: 'ready', ready: [false, false, false], pool: ['b2'] })
  it('开局自选位置，全员就绪才开始', () => {
    expect(engine.active(dealt)).toEqual([0, 1, 2])
    expect(reject(dealt, 0, { type: 'ready', at: [] })).toContain('百搭')
    expect(reject(dealt, 0, { type: 'ready', at: [4] })).not.toBeNull()
    expect(reject(dealt, 1, { type: 'ready', at: [0] })).toContain('没有百搭')
    expect(reject(dealt, 2, { type: 'ready', at: [1, 1] })).not.toBeNull()
    expect(reject(dealt, 0, { type: 'draw', c: 0 })).toContain('摆好')
    let s = act(dealt, { type: 'ready', at: [1] }, 0).state
    expect(show(s.rows[0]!)).toBe('b3 w- w5 b9')
    expect(reject(s, 0, { type: 'ready', at: [0] })).toContain('已经就绪')
    s = act(s, { type: 'ready', at: [3, 0] }, 2).state
    expect(show(s.rows[2]!)).toBe('w- b0 w11 b-')
    expect(engine.active(s)).toEqual([1])
    s = act(s, { type: 'ready', at: [] }, 1).state
    expect(s.phase).toBe('draw')
    expect(engine.active(s)).toEqual([0])
  })
  it('摆牌时看不出谁有百搭：别人只看到颜色，顺序与最终位置无关', () => {
    const s = act(dealt, { type: 'ready', at: [1] }, 0).state
    for (const seat of [1, 2, null]) {
      const row = conceal(s, seat).rows[0]!
      expect(show(row)).toBe('b? b? w? w?')
      expect(row.map((t) => t.k)).toEqual([0, 2, 1, 3])
      expect(show(conceal(dealt, seat).rows[0]!)).toBe(show(row))
    }
  })
  it('抽到百搭可以插在任何位置，数字牌挨着百搭时也能选', () => {
    const wild = act(setup(['b3 w5', 'b8 w9'], { joker: true, drawn: 'b-', pool: ['b2'], streak: 1 }), { type: 'stop' }).state
    expect(wild).toMatchObject({ phase: 'place', turn: 0 })
    for (const at of [0, 1, 2]) expect(show(act(wild, { type: 'place', at }).state.rows[0]!).split(' ')[at]).toBe('b-')
    const near = act(setup(['b3 w- w8', 'b8 w9'], { joker: true, drawn: 'b5', pool: ['b2'], streak: 1 }), { type: 'stop' }).state
    expect(gapsFor(near.rows[0]!, near.drawn!)).toEqual([1, 2])
    expect(reject(near, 0, { type: 'place', at: 0 })).toContain('从小到大')
    expect(reject(near, 0, { type: 'place', at: 3 })).not.toBeNull()
    expect(show(act(near, { type: 'place', at: 2 }).state.rows[0]!)).toBe('b3 w- b5 w8')
    expect(act(near, { type: 'place', at: 1 }).state).toMatchObject({ turn: 1, phase: 'draw', drawn: null })
  })
  it('猜错时先翻开再选位置；没得选也照样要选一下，不暴露手里有没有百搭', () => {
    const { state, events } = act(setup(['b3 w5', 'b8 w9'], { joker: true, drawn: 'w7', pool: ['b2'] }), { type: 'guess', to: 1, at: 0, n: 9 })
    expect(names(events)).toEqual(['guess', 'flip'])
    expect(state).toMatchObject({ phase: 'place', drawn: { up: true, n: 7 } })
    expect(conceal(state, 1).drawn).toMatchObject({ up: true, n: 7 })
    expect(show(act(state, { type: 'place', at: 2 }).state.rows[0]!)).toBe('b3 w5 W7')
  })
  it('可以猜百搭', () => {
    const s = act(setup(['b3 w5', 'b- w9'], { joker: true, drawn: 'w7', pool: ['b2'] }), { type: 'guess', to: 1, at: 0, n: JOKER }).state
    expect(show(s.rows[1]!)).toBe('B- w9')
  })
  it('arrange 与动作里的下标一一对应', () => {
    const row = setup(['b1 w3 b- w-', 'b0']).rows[0]!
    expect(show(arrange(row, [2, 0]))).toBe('w- b1 b- w3')
  })
})

describe('推理', () => {
  it('候选集始终包含真实答案，概率之和为 1', () => {
    for (const joker of [false, true]) for (const players of [2, 3, 4]) for (let seed = 1; seed <= 6; seed++) {
      run(players, seed, LEVELS[seed % 3]!, { joker }, (s) => {
        if (s.phase === 'ready') return
        for (let seat = 0; seat < players; seat++) for (const trust of [1, 0.15]) for (const slot of infer(conceal(s, seat), seat, { trust })) {
          const truth = s.rows[slot.seat]![slot.at]!
          expect(slot.k).toBe(truth.k)
          expect(slot.p[truth.n!]!).toBeGreaterThan(0)
          expect(slot.p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6)
        }
      })
    }
  })
  it('数字盘灰掉的数字不会是真实答案，推理也给 0', () => {
    for (const joker of [false, true]) for (let seed = 1; seed <= 10; seed++) run(3, seed, 'normal', { joker }, (s, seat) => {
      if (s.phase === 'ready') return
      const v = conceal(s, seat)
      for (const slot of infer(v, seat)) {
        const blocks = blockedAt(v, seat, slot.seat, slot.at)
        expect(blocks[s.rows[slot.seat]![slot.at]!.n!]).toBeNull()
        blocks.forEach((why, n) => { if (why) expect(slot.p[n]).toBe(0) })
      }
    })
  })
  it('与逐个枚举的结果一致', () => {
    // 没露面的：黑 2 4 6、白 3 5。1 号三块暗牌黑、白、黑，2 号一块白，剩一块在牌堆
    const known = 'B0 B1 B3 B5 B7 B8 B9 B10 B11 W0 W1 W2 W4 W6 W7 W8 W9 W10 W11'
    const s = conceal(setup([`b0`, 'b2 w3 b6', 'w5', known.replace('B0 ', '')], { pool: ['b4'], out: [3] }), 0)
    const hits: Record<string, number> = {}
    let total = 0
    for (const a of [2, 4, 6]) for (const c of [2, 4, 6]) for (const b of [3, 5]) if (a !== c && rankOf(0, a) < rankOf(1, b) && rankOf(1, b) < rankOf(0, c)) {
      total++
      for (const key of [`0:${a}`, `1:${b}`, `2:${c}`, `3:${8 - b}`]) hits[key] = (hits[key] ?? 0) + 1
    }
    infer(s, 0).forEach((slot, i) => slot.p.forEach((p, n) => expect(p).toBeCloseTo((hits[`${i}:${n}`] ?? 0) / total, 9)))
  })
  it('利用猜错记录：猜过的数字排除，猜的人手里大概没有同色同数', () => {
    const s = setup(['b0 w0', 'b3 b7 b9', 'b5 w6'], { drawn: 'w11', pool: ['b1', 'b2', 'b4', 'b6', 'b8'] })
    const log = [{ seat: 1, to: 2, k: s.rows[2]![0]!.k, c: 0 as Color, n: 7, ok: false, dealt: s.dealt }]
    const at = (state: DavinciState, trust: number, seat: Seat, i: number) => infer(conceal(state, 0), 0, { trust }).filter((x) => x.seat === seat)[i]!.p[7]!
    expect(at({ ...s, log }, 1, 2, 0)).toBe(0)
    expect(at({ ...s, log }, 0.15, 1, 1)).toBeLessThan(at({ ...s, log }, 1, 1, 1) * 0.4)
    expect(at({ ...s, log }, 0.15, 1, 1)).toBeGreaterThan(0)
    // 猜了之后才抽到的牌不受影响
    const later = { ...s, log: [{ ...log[0]!, dealt: s.rows[1]![1]!.k }] }
    expect(infer(conceal(later, 0), 0, { trust: 0.15 }).find((x) => x.seat === 1 && x.at === 1)!.p[7]!).toBeGreaterThan(at({ ...s, log }, 0.15, 1, 1))
  })
})

describe('AI', () => {
  it.each([2, 3, 4])('%i 人三档难度都能打完，有无百搭都行', (players) => {
    for (const difficulty of LEVELS) for (const joker of [false, true]) {
      const finals = playToEnd(engine, players, { seeds: 6, difficulty, options: { joker }, maxSteps: 200 })
      for (const s of finals) {
        const { winners, scores } = engine.result(s)!
        expect(winners).toHaveLength(1)
        expect(s.out).toHaveLength(players - 1)
        expect(scores!.filter((x) => x > 0)).toEqual([scores![winners[0]!]])
      }
    }
  })
  /** hero 轮流坐每个位置，返回胜率 */
  function duel(hero: Difficulty, foe: Difficulty, players: number, games: number) {
    let wins = 0
    for (let i = 0; i < games; i++) {
      const at = i % players
      const s = run(players, 500 + Math.floor(i / players), Array.from({ length: players }, (_, seat) => (seat === at ? hero : foe)), {}, () => {})
      if (engine.result(s)!.winners[0] === at) wins++
    }
    return wins / games
  }
  it('强弱分明：大师、普通远胜轻松，大师胜过普通', () => {
    expect(duel('hard', 'easy', 2, 160)).toBeGreaterThan(0.82)
    expect(duel('normal', 'easy', 2, 160)).toBeGreaterThan(0.82)
    expect(duel('hard', 'normal', 2, 600)).toBeGreaterThan(0.54)
    expect(duel('hard', 'normal', 3, 450)).toBeGreaterThan(0.37)
  })
  it('最吃力的局面单步也在 300 毫秒内', () => {
    let slowest = 0
    for (let seed = 1; seed <= 8; seed++) {
      const rng = rngFrom(seed)
      run(4, seed, 'hard', { joker: true }, (s, seat) => { const v = conceal(s, seat), t = performance.now(); engine.ai(v, seat, 'hard', rng); slowest = Math.max(slowest, performance.now() - t) })
    }
    expect(slowest).toBeLessThan(300)
  })
})

describe('隐藏信息', () => {
  it('别人的暗牌数字与剩余牌内容不出现在任何人的局面和事件里', () => {
    for (const joker of [false, true]) for (const players of [2, 4]) for (let seed = 1; seed <= 6; seed++) {
      run(players, seed, 'normal', { joker }, (_s, _seat, _a, s, events) => {
        for (const seat of [...s.rows.keys(), null]) {
          const v = JSON.parse(JSON.stringify(engine.view!(s, seat))) as DavinciState
          expect(v.pool).toEqual([[], []])
          expect(v.left).toEqual([s.pool[0].length, s.pool[1].length])
          if (s.phase !== 'over') v.rows.forEach((row, i) => row.forEach((t) => { if (i !== seat && !t.up) expect(t.n).toBeNull(); else expect(t.n).not.toBeNull() }))
          if (v.drawn && !v.drawn.up) expect(v.drawn.n === null).toBe(s.turn !== seat)
        }
        // 事件原样发给所有人：带数字的只能是已经亮出的牌，或公开喊出的猜测
        for (const e of events) if ('n' in e && e.type !== 'guess') expect([...s.rows.flat(), s.drawn].find((t) => t?.k === e.k)).toMatchObject({ up: true, n: e.n })
      })
    }
  })
  it('换掉看不见的牌，看到的局面完全一样', () => {
    const a = setup(['b3 w5', 'b7 w9'], { drawn: 'w6', pool: ['b2', 'w2'] }), b = setup(['b3 w5', 'b8 w10'], { drawn: 'w6', pool: ['b1', 'w1'] })
    expect(engine.view!(a, 0)).toEqual(engine.view!(b, 0))
    const c = setup(['b0 w1', 'b7 w9'], { drawn: 'w3', pool: ['b2', 'w2'] })
    expect(engine.view!(a, 1)).toEqual(engine.view!(c, 1))
    // 暗着插牌的事件只有颜色和位置
    const { events } = act({ ...a, streak: 1 }, { type: 'stop' })
    expect(events).toEqual([{ type: 'stop', seat: 0 }, { type: 'insert', seat: 0, k: 4, c: 1, at: 2, up: false }])
  })
  it('抽牌事件不带数字', () => {
    const { events } = act(setup(['b3 w5', 'b8 w9'], { pool: ['b7'] }), { type: 'draw', c: 0 })
    expect(events).toEqual([{ type: 'draw', seat: 0, k: 4, c: 0 }])
  })
})

describe('健壮性', () => {
  const junk = [null, undefined, 0, 'draw', [], {}, { type: 'x' }, { type: null }, { type: 'draw' }, { type: 'draw', c: 2 }, { type: 'draw', c: '0' }, { type: 'draw', c: -1 }, { type: 'ready' }, { type: 'ready', at: 'ab' }, { type: 'ready', at: [0.5] }, { type: 'ready', at: [null] }, { type: 'ready', at: [-1] },
    { type: 'guess' }, { type: 'guess', to: 1 }, { type: 'guess', to: 1.5, at: 0, n: 3 }, { type: 'guess', to: 9, at: 0, n: 3 }, { type: 'guess', to: '1', at: 0, n: 3 }, { type: 'guess', to: 1, at: -1, n: 3 }, { type: 'guess', to: 1, at: 0, n: 13 }, { type: 'guess', to: 1, at: 0, n: 2.5 }, { type: 'guess', to: 1, at: 0, n: null }, { type: 'guess', to: 1, at: 0, n: NaN },
    { type: 'place' }, { type: 'place', at: 99 }, { type: 'place', at: 0.2 }, { type: 'place', at: '1' }, { type: 'reveal' }, { type: 'reveal', at: 99 }, { type: 'reveal', at: null }]
  it('畸形动作一律返回原因，不抛错', () => {
    const place = act(setup(['b3 w- w8', 'b8 w9'], { joker: true, drawn: 'b5', pool: ['b2'], streak: 1 }), { type: 'stop' }).state
    const states = [start(engine, 3, { joker: true }).state, setup(['b3 w5', 'b8 w9'], { drawn: 'w6' }), setup(['b3 w5', 'b8 w9'], { phase: 'reveal' }), place]
    for (const s of states) for (const action of junk) expect(typeof reject(s, 0, action), JSON.stringify(action)).toBe('string')
    const draw = setup(['b3 w5', 'b8 w9'], { pool: ['b2'] })
    for (const action of junk) expect(typeof reject(draw, 0, action)).toBe('string')
    expect(typeof reject(draw, 7, { type: 'draw', c: 0 })).toBe('string')
  })
})

describe('解说与得分构成', () => {
  it('每一步都给出合理的出手间隔', () => {
    for (const joker of [false, true]) run(3, 2, 'normal', { joker }, (s) => { const ms = module.aiDelay(s); expect(ms).toBeGreaterThanOrEqual(s.phase === 'ready' ? 60 : 500); expect(ms).toBeLessThan(2500) })
  })
  it('每个动作都有完整的中文说明，完整局面和脱敏局面都行', () => {
    const seen = new Set<string>()
    for (const joker of [false, true]) for (let seed = 1; seed <= 12; seed++) run(2 + (seed % 3), seed, LEVELS[Math.floor(seed / 3) % 3]!, { joker }, (s, seat, action) => {
      seen.add(action.type)
      for (const state of [s, conceal(s, seat), conceal(s, null)]) {
        const e = explain(state, seat, action)
        expect(`${e.text}${e.why ?? ''}${JSON.stringify(e.targets)}`).not.toMatch(/undefined|NaN|null/)
        expect(e.text.length).toBeGreaterThan(1)
      }
    })
    expect([...seen].sort()).toEqual(['draw', 'guess', 'place', 'ready', 'reveal', 'stop'])
  })
  it('得分构成的非参考行相加等于总分', () => {
    for (const s of playToEnd(engine, 4, { seeds: 6, options: { joker: true } })) {
      const rows = module.summarize(s).breakdown!.filter((row) => !row.plain)
      expect(s.rows.map((_, seat) => rows.reduce((sum, row) => sum + row.values[seat]!, 0))).toEqual(engine.result(s)!.scores)
      expect(s.rows.map(hiddenCount)).toEqual(engine.result(s)!.scores)
    }
  })
})
