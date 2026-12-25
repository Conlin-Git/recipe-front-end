// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createApp, h, shallowReactive } from 'vue'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { engine } from '../../src/games/uno/engine'
import game from '../../src/games/uno/index'
import { DECK, faceOf, pointsOf, type UnoAction, type UnoOptions, type UnoState } from '../../src/games/uno/model'
import { playToEnd, seats, start } from './helpers'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {} }))

const ctx = { rand: 7, now: 0 }
/** 按给定手牌与顶牌摆一个局面，剩余的牌全部进摸牌堆（末尾为堆顶） */
function setup(hands: string[][], top: string, extra: Partial<UnoState> = {}, options: Partial<UnoOptions> = {}, onTop: string[] = []): UnoState {
  const used = new Set([...hands.flat(), top, ...onTop])
  const deck = [...DECK.filter((id) => !used.has(id)), ...[...onTop].reverse()]
  return {
    ...start(engine, hands.length, options).state,
    hands, counts: hands.map((h) => h.length), deck, left: deck.length, pile: [top], color: top[0] as UnoState['color'],
    turn: 0, dir: 1, phase: 'play', pending: 0, drawn: null, open: null, waits: 0, four: null, turns: 0, ...extra,
  }
}
const reject = (s: UnoState, seat: number, action: unknown) => engine.validate(s, seat, action as UnoAction, ctx)
function act(s: UnoState, seat: number, action: UnoAction) {
  expect(reject(s, seat, action)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
const total = (s: UnoState) => [...s.hands.flat(), ...s.deck, ...s.pile].sort()

describe('开局', () => {
  it('标准 108 张，编号不重复', () => {
    expect(DECK).toHaveLength(108)
    expect(new Set(DECK).size).toBe(108)
    const faces = DECK.reduce<Record<string, number>>((m, id) => ({ ...m, [faceOf(id)]: (m[faceOf(id)] ?? 0) + 1 }), {})
    expect(faces).toEqual({ 0: 4, 1: 8, 2: 8, 3: 8, 4: 8, 5: 8, 6: 8, 7: 8, 8: 8, 9: 8, S: 8, R: 8, D: 8, W: 4, F: 4 })
  })
  it('首张功能牌按官方规则处理，变色 +4 不会成为首张', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed < 400; seed++) {
      const s = start(engine, 4, {}, seed).state
      const face = faceOf(s.pile[0]!)
      seen.add(face)
      expect(face).not.toBe('F')
      expect(total(s)).toEqual([...DECK].sort())
      const sizes = [...s.counts].sort()
      if (face === 'D') { expect(sizes).toEqual([7, 7, 7, 9]); expect(s.counts[(s.turn + 3) % 4]).toBe(9) } else expect(sizes).toEqual([7, 7, 7, 7])
      expect(s.phase).toBe(face === 'W' ? 'color' : 'play')
      expect(s.dir).toBe(face === 'R' ? -1 : 1)
    }
    for (const face of ['S', 'R', 'D', 'W']) expect(seen).toContain(face)
  })
  it('首张变色由先手选色后再出牌', () => {
    const s = setup([['r5a', 'b1a'], ['g1a']], 'wWa', { phase: 'color', color: null })
    expect(reject(s, 0, { type: 'play', card: 'r5a' })).toContain('选择颜色')
    const next = act(s, 0, { type: 'color', color: 'b' }).state
    expect(next).toMatchObject({ color: 'b', turn: 0, phase: 'play' })
    expect(reject(next, 0, { type: 'play', card: 'r5a' })).not.toBeNull()
  })
})

describe('出牌', () => {
  it('同色、同牌面、变色牌能出，其余不能', () => {
    const s = setup([['r1a', 'b5a', 'g2a', 'wWa'], ['g1a']], 'r5a')
    expect(reject(s, 0, { type: 'play', card: 'r1a' })).toBeNull()
    expect(reject(s, 0, { type: 'play', card: 'b5a' })).toBeNull()
    expect(reject(s, 0, { type: 'play', card: 'g2a' })).toContain('对不上')
    expect(reject(s, 0, { type: 'play', card: 'wWa' })).toContain('颜色')
    expect(reject(s, 0, { type: 'play', card: 'g1a' })).toContain('不在你手里')
    expect(reject(s, 1, { type: 'play', card: 'g1a' })).toBe('还没轮到你')
    expect(act(s, 0, { type: 'play', card: 'wWa', color: 'g' }).state).toMatchObject({ color: 'g', turn: 1 })
  })
  it('反转换方向，两人时等于跳过；跳过越过一人', () => {
    const three = setup([['rRa', 'r1a', 'r2a'], ['g1a'], ['g2a']], 'r5a')
    expect(act(three, 0, { type: 'play', card: 'rRa' }).state).toMatchObject({ dir: -1, turn: 2 })
    const two = setup([['rRa', 'rSa', 'r2a'], ['g1a']], 'r5a')
    const after = act(two, 0, { type: 'play', card: 'rRa' }).state
    expect(after.turn).toBe(0)
    expect(act(setup([['rSa', 'r1a', 'r2a'], ['g1a'], ['g2a']], 'r5a'), 0, { type: 'play', card: 'rSa' }).state.turn).toBe(2)
  })
  it('叠加：+2 可接 +2 与 +4，+4 只能接 +4，认罚摸累计张数并跳过', () => {
    let s = setup([['rDa', 'r1a', 'r2a'], ['gDa', 'g5a', 'g6a'], ['wFa', 'g2a', 'g3a'], ['bDa', 'b1a', 'b2a']], 'r5a')
    s = act(s, 0, { type: 'play', card: 'rDa' }).state
    expect(s).toMatchObject({ pending: 2, turn: 1 })
    expect(reject(s, 1, { type: 'play', card: 'g5a' })).toContain('摸 2 张')
    s = act(s, 1, { type: 'play', card: 'gDa' }).state
    s = act(s, 2, { type: 'play', card: 'wFa', color: 'b' }).state
    expect(s).toMatchObject({ pending: 8, turn: 3 })
    expect(reject(s, 3, { type: 'play', card: 'bDa' })).toContain('+4')
    s = act(s, 3, { type: 'draw' }).state
    expect(s).toMatchObject({ pending: 0, turn: 0 })
    expect(s.counts[3]).toBe(11)
  })
  it('关闭叠加：下一位立即罚摸并跳过', () => {
    const s = act(setup([['rDa', 'r1a', 'r2a'], ['gDa', 'g5a'], ['g2a', 'g3a']], 'r5a', {}, { stack: false }), 0, { type: 'play', card: 'rDa' }).state
    expect(s).toMatchObject({ pending: 0, turn: 2 })
    expect(s.counts[1]).toBe(4)
  })
})

describe('摸牌', () => {
  it('摸到能出的可以立即出或留下，且只能出那一张', () => {
    const s = act(setup([['g1a', 'g2a', 'b5a'], ['g3a']], 'r5a', {}, {}, ['r9a']), 0, { type: 'draw' }).state
    expect(s).toMatchObject({ phase: 'drawn', drawn: 'r9a', turn: 0 })
    expect(reject(s, 0, { type: 'play', card: 'b5a' })).toContain('刚摸到')
    expect(reject(s, 0, { type: 'draw' })).not.toBeNull()
    expect(act(s, 0, { type: 'pass' }).state).toMatchObject({ turn: 1, phase: 'play', drawn: null })
    expect(act(s, 0, { type: 'play', card: 'r9a' }).state.pile.at(-1)).toBe('r9a')
  })
  it('摸到不能出的自动过；关闭立即出时也自动过', () => {
    expect(act(setup([['g1a', 'g2a'], ['g3a']], 'r5a', {}, {}, ['b9a']), 0, { type: 'draw' }).state).toMatchObject({ turn: 1, phase: 'play' })
    expect(act(setup([['g1a', 'g2a'], ['g3a']], 'r5a', {}, { playDrawn: false }, ['r9a']), 0, { type: 'draw' }).state).toMatchObject({ turn: 1, phase: 'play' })
  })
  it('一直摸到能出', () => {
    const s = act(setup([['g1a', 'g2a'], ['g3a']], 'r5a', {}, { drawUntil: true }, ['b9a', 'y1a', 'g7a', 'r3a']), 0, { type: 'draw' }).state
    expect(s.counts[0]).toBe(6)
    expect(s.drawn).toBe('r3a')
  })
  it('牌堆空时洗回弃牌堆并保留顶牌；两堆皆空可以过，转满一圈按点数结算', () => {
    const base = setup([['g1a', 'g2a'], ['g3a', 'b9a']], 'r5a')
    const s = act({ ...base, deck: [], left: 0, pile: ['y1a', 'y2a', 'r5a'] }, 0, { type: 'draw' }).state
    expect(s.pile).toEqual(['r5a'])
    expect(s.counts[0]! + s.left).toBe(4)
    let dry: UnoState = { ...base, deck: [], left: 0 }
    dry = act(dry, 0, { type: 'draw' }).state
    expect(dry).toMatchObject({ turn: 1, halted: false })
    dry = act(dry, 1, { type: 'draw' }).state
    expect(engine.result(dry)).toMatchObject({ winners: [0] })
    expect(engine.active(dry)).toEqual([])
  })
})

describe('喊 UNO', () => {
  const base = () => setup([['r1a', 'g2a'], ['r3a', 'g3a', 'b1a'], ['g4a', 'g5a']], 'r5a')
  it('忘喊时任何人都能抓，被抓摸 2 张；自己可以抢先补喊', () => {
    const s = act(base(), 0, { type: 'play', card: 'r1a' }).state
    expect(s.open).toBe(0)
    expect(reject(s, 0, { type: 'catch' })).toContain('不能抓自己')
    const caught = act(s, 2, { type: 'catch' })
    expect(caught.state.counts[0]).toBe(3)
    expect(caught.state).toMatchObject({ open: null, turn: 1 })
    const called = act(s, 0, { type: 'uno' }).state
    expect(called).toMatchObject({ open: null, turn: 1 })
    expect(reject(called, 2, { type: 'catch' })).not.toBeNull()
  })
  it('出牌时一并喊出就不能抓；下一位行动后窗口关闭', () => {
    expect(act(base(), 0, { type: 'play', card: 'r1a', uno: true }).state.open).toBeNull()
    const s = act(act(base(), 0, { type: 'play', card: 'r1a' }).state, 1, { type: 'play', card: 'r3a' }).state
    expect(s.open).toBeNull()
    expect(reject(s, 2, { type: 'catch' })).not.toBeNull()
    expect(reject(s, 0, { type: 'uno' })).not.toBeNull()
  })
  it('等待只能用有限次，不会卡住对局', () => {
    let s = act(base(), 0, { type: 'play', card: 'r1a' }).state
    s = act(act(s, 1, { type: 'wait' }).state, 1, { type: 'wait' }).state
    expect(reject(s, 1, { type: 'wait' })).not.toBeNull()
    expect(reject(base(), 0, { type: 'wait' })).not.toBeNull()
  })
})

describe('房规', () => {
  it('7 指定换手牌，0 按方向传手牌', () => {
    const s = setup([['r7a', 'r1a', 'r2a'], ['g1a'], ['b1a', 'b2a']], 'r5a', {}, { swap: true })
    expect(reject(s, 0, { type: 'play', card: 'r7a' })).toContain('换手牌')
    expect(reject(s, 0, { type: 'play', card: 'r7a', target: 0 })).not.toBeNull()
    expect(act(s, 0, { type: 'play', card: 'r7a', target: 1 }).state.hands).toEqual([['g1a'], ['r1a', 'r2a'], ['b1a', 'b2a']])
    const zero = setup([['r0a', 'r1a', 'r2a'], ['g1a'], ['b1a', 'b2a']], 'r5a', {}, { swap: true })
    expect(act(zero, 0, { type: 'play', card: 'r0a' }).state.hands).toEqual([['b1a', 'b2a'], ['r1a', 'r2a'], ['g1a']])
    expect(act({ ...zero, dir: -1 }, 0, { type: 'play', card: 'r0a' }).state.hands).toEqual([['g1a'], ['b1a', 'b2a'], ['r1a', 'r2a']])
  })
  it('质疑 +4：有同色可出则对方摸 4，否则质疑者摸 6 并失去回合', () => {
    const options = { challenge: true }
    const guilty = act(setup([['wFa', 'r1a', 'g1a'], ['b1a', 'b2a'], ['b3a']], 'r5a', {}, options), 0, { type: 'play', card: 'wFa', color: 'b' }).state
    expect(guilty).toMatchObject({ turn: 1, pending: 4 })
    const won = act(guilty, 1, { type: 'challenge' }).state
    expect(won.counts).toEqual([6, 2, 1])
    expect(won).toMatchObject({ turn: 1, pending: 0, color: 'b' })
    const clean = act(setup([['wFa', 'g1a', 'g2a'], ['b1a', 'b2a'], ['b3a']], 'r5a', {}, options), 0, { type: 'play', card: 'wFa', color: 'b' }).state
    const lost = act(clean, 1, { type: 'challenge' }).state
    expect(lost.counts).toEqual([2, 8, 1])
    expect(lost.turn).toBe(2)
    // 有没有违规只有出牌者自己知道
    expect(JSON.stringify(engine.view!(guilty, 1))).toBe(JSON.stringify(engine.view!({ ...guilty, four: { by: 0, guilty: false } }, 1)))
    expect(reject(act(setup([['wFa', 'r1a', 'g1a'], ['b1a', 'b2a']], 'r5a'), 0, { type: 'play', card: 'wFa', color: 'b' }).state, 1, { type: 'challenge' })).toContain('没有开启')
  })
  it('出完即胜，得分为他人手牌点数；以 +2 收尾时下一位仍要摸', () => {
    const s = act(setup([['r1a'], ['g5a', 'gSa'], ['wWa']], 'r5a'), 0, { type: 'play', card: 'r1a' }).state
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [75, 0, 0] })
    const plus = act(setup([['rDa'], ['g5a'], ['wWa']], 'r5a', {}, {}, ['b3a', 'b4a']), 0, { type: 'play', card: 'rDa' }).state
    expect(plus.counts).toEqual([0, 3, 1])
    expect(engine.result(plus)!.scores).toEqual([62, 0, 0])
    expect(['r0a', 'r9a', 'gSa', 'wFa'].map(pointsOf)).toEqual([0, 9, 20, 50])
  })
})

it('格式错误的动作一律拒绝，不抛异常', () => {
  const s = setup([['r1a', 'r7a', 'wWa'], ['g1a', 'g2a']], 'r5a', {}, { swap: true })
  for (const bad of [null, undefined, 1, 'play', [], {}, { type: 'x' }, { type: 'play' }, { type: 'play', card: 3 }, { type: 'play', card: ['r1a'] }, { type: 'play', card: 'wWa', color: 'w' }, { type: 'play', card: 'wWa', color: 1 }, { type: 'play', card: 'r7a', target: '1' }, { type: 'play', card: 'r7a', target: 9 }, { type: 'color', color: 'r' }, { type: 'challenge' }, { type: 'pass' }]) expect(reject(s, 0, bad), JSON.stringify(bad)).toEqual(expect.any(String))
  for (const seat of [-1, 9, null]) expect(reject(s, seat as number, { type: 'uno' })).toEqual(expect.any(String))
})

it('视图里搜不到别人的手牌与牌堆，摸牌事件也不带牌面', () => {
  const secret = (s: UnoState, seat: number | null) => {
    const text = JSON.stringify(engine.view!(s, seat))
    for (const id of [...s.deck, ...s.hands.flatMap((h, i) => (i === seat ? [] : h))]) expect(text.includes(`"${id}"`), id).toBe(false)
    expect(JSON.parse(text).counts).toEqual(s.hands.map((h) => h.length))
  }
  const [final] = playToEnd(engine, 4, { seeds: 1, options: { swap: true, challenge: true, drawUntil: true }, check: (s) => { for (const seat of [0, 1, 2, 3, null]) secret(s, seat) } })
  expect(final).toBeTruthy()
  const { state, events } = act(setup([['g1a', 'g2a'], ['g3a']], 'r5a', {}, {}, ['r9a']), 0, { type: 'draw' })
  expect(JSON.stringify(engine.viewEvents!(events, 1, state))).not.toContain('r9a')
  expect(JSON.stringify(engine.viewEvents!(events, 0, state))).toContain('r9a')
  expect(engine.view!(state, 1).drawn).toBeNull()
})

describe('自对弈', () => {
  const full = [...DECK].sort().join()
  // 每一步都跑，用字符串比较代替逐项断言
  const conserve = (s: UnoState) => {
    if (total(s).join() !== full || s.left !== s.deck.length || s.counts.join() !== s.hands.map((h) => h.length).join()) throw new Error(`牌张不守恒：${JSON.stringify(s)}`)
  }
  const RULES: Array<Partial<UnoOptions>> = [{}, { stack: false, swap: true }, { challenge: true, drawUntil: true, playDrawn: false }, { swap: true, challenge: true, drawUntil: true }]
  for (let n = 2; n <= 8; n++) it(`${n} 人 × 三档难度 × 各种房规都能打完，牌张守恒`, () => {
    RULES.forEach((options, i) => {
      for (const difficulty of ['easy', 'normal'] as const) playToEnd(engine, n, { seeds: 3, seedFrom: i * 10 + 1, difficulty, options, check: conserve })
      // hard 每步推演上千局，每种人数轮流覆盖两组房规
      if (i % 2 === n % 2) playToEnd(engine, n, { seeds: 1, seedFrom: i + n, difficulty: 'hard', options, check: conserve })
    })
  })

  /** 一名 hero 对一桌 foe，轮换座位，返回胜率 */
  function duel(hero: Difficulty, foe: Difficulty, n: number, games: number) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 31 + 7), me = g % n
      let s = engine.init(seats(n), g + 1, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const seat = s.turn
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, seat === me ? hero : foe, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      if (s.winner === me) wins++
    }
    return wins / games
  }
  it('三档难度强弱分明', () => {
    expect(duel('hard', 'easy', 2, 60)).toBeGreaterThan(0.65)
    expect(duel('normal', 'easy', 2, 600)).toBeGreaterThan(0.6)
    expect(duel('hard', 'easy', 4, 60)).toBeGreaterThan(0.34)
  }, 15_000)
  it('普通档开 7-0：换完手牌会变多就先出别的，变少或只剩它能出时照出', () => {
    const many = ['b1a', 'b2a', 'b3a', 'b4a', 'b5a'], think = (hands: string[][], extra: Partial<UnoState> = {}, options: Partial<UnoOptions> = { swap: true }) =>
      new Set(Array.from({ length: 12 }, (_, i) => { const s = setup(hands, 'r5a', extra, options), a = engine.ai(engine.view!(s, 0), 0, 'normal', rngFrom(i)); expect(reject(s, 0, a)).toBeNull(); return a.type === 'play' ? a.card : a.type }))
    // 手里 3 张，最少的对手有 5 张：出 7 会从 2 张换成 5 张
    expect(think([['r7a', 'r1a', 'g2a'], many, [...many.slice(0, 4), 'b6a', 'b8a']])).toEqual(new Set(['r1a']))
    // 0 会接到上家的牌；变色牌也比白送手牌强
    expect(think([['r0a', 'r1a', 'g2a'], ['y1a'], many])).toEqual(new Set(['r1a']))
    expect(think([['r0a', 'wWa', 'g2a'], ['y1a'], many])).toEqual(new Set(['wWa']))
    // 反向时上家是另一边
    expect(think([['r0a', 'wWa', 'g2a'], ['y1a'], many], { dir: -1 })).toEqual(new Set(['r0a']))
    // 换回来更少，或者没有别的能出
    expect(think([['r7a', 'r1a', 'g2a', 'g3a'], many, ['y1a', 'y2a']])).toEqual(new Set(['r7a']))
    expect(think([['r7a', 'g1a', 'g2a'], many, many.map((c) => c.replace('a', 'b'))])).toEqual(new Set(['r7a']))
    expect(think([['r7a', 'r1a', 'g2a'], many, ['y1a', 'y2a', 'y3a']], {}, { swap: false })).toEqual(new Set(['r7a']))
    // 最后一张是 7 或 0，直接赢
    expect(think([['r7a'], many])).toEqual(new Set(['r7a']))
  })
  it('规则弹窗里 7-0、一直摸、喊 UNO 的说法和引擎一致', () => {
    const swap = { swap: true }, many = ['b1a', 'b2a', 'b3a']
    // 打 7、打 0 以后自己手里还是 1 张：也要喊
    expect(act(setup([['r7a', 'g1a'], ['y1a'], many], 'r5a', {}, swap), 0, { type: 'play', card: 'r7a', target: 1 }).state.open).toBe(0)
    expect(act(setup([['r0a', 'g1a'], many, ['y1a']], 'r5a', {}, swap), 0, { type: 'play', card: 'r0a' }).state.open).toBe(0)
    // 换回来不止 1 张就不用；被换到只剩 1 张的人、从 3 张打到 2 张再换来 1 张的人都不用
    expect(act(setup([['r7a', 'g1a'], many, ['y1a']], 'r5a', {}, swap), 0, { type: 'play', card: 'r7a', target: 1 }).state).toMatchObject({ open: null, counts: [3, 1, 1] })
    expect(act(setup([['r7a', 'g1a', 'g2a'], ['y1a'], many], 'r5a', {}, swap), 0, { type: 'play', card: 'r7a', target: 1 }).state).toMatchObject({ open: null, counts: [1, 2, 3] })
    // 最后一张是 7 或 0：直接赢，不换
    for (const card of ['r7a', 'r0a']) expect(act(setup([[card], many, ['y1a']], 'r5a', {}, swap), 0, { type: 'play', card }).state).toMatchObject({ winner: 0, hands: [[], many, ['y1a']] })
    // 一直摸：手里有牌能出还选择摸，只摸 1 张；没有才摸到能出为止
    const until = { drawUntil: true, playDrawn: true }, top = ['g1a', 'g2a', 'r3a']
    expect(act(setup([['r1a', 'y1a'], many], 'r5a', {}, until, top), 0, { type: 'draw' }).state.counts[0]).toBe(3)
    expect(act(setup([['y1a', 'y2a'], many], 'r5a', {}, until, top), 0, { type: 'draw' }).state.counts[0]).toBe(5)
    const text = JSON.stringify(game.rules)
    for (const word of ['7-0 换牌', '一直摸', '只摸 1 张', '直接赢']) expect(text).toContain(word)
  })
  it('hard 单步远低于 1.5 秒', () => {
    const s = setup([['r1a', 'r2a', 'r3a', 'rSa', 'rRa', 'wWa', 'wFa', 'b5a'], ...Array.from({ length: 7 }, (_, i) => [`g${i + 1}a`, `y${i + 1}a`, `b${i + 1}b`])], 'r5a')
    const t = performance.now()
    engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(1))
    expect(performance.now() - t).toBeLessThan(1000)
  })
})

// ---------------- 界面：桌景和赢下那一刻 ----------------
/** 坐到 0 号，界面收到的和联机时一样；finish 走最后一步 */
/* eslint-disable @typescript-eslint/no-explicit-any */
async function sit(first: UnoState, over: { mode?: 'online' | 'replay'; mySeat?: number | null } = {}) {
  vi.useFakeTimers()
  Element.prototype.animate = (() => ({ finished: Promise.resolve() })) as never
  const seat = over.mySeat === undefined ? 0 : over.mySeat, listeners = new Set<any>()
  const session: any = shallowReactive({
    mode: over.mode ?? 'online', state: engine.view!(first, seat), mySeat: seat, result: null, busy: false, active: [], isMyTurn: false, dispatch() {}, onEvents(fn: any) { listeners.add(fn); return () => listeners.delete(fn) },
    players: first.hands.map((_: unknown, i: number) => ({ seat: i, id: `p${i}`, name: `玩家${i}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false })),
  })
  const View = (await import('../../src/games/uno/View.vue')).default
  const app = createApp({ render: () => h(View as any, { session, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await vi.advanceTimersByTimeAsync(20)
  onTestFinished(() => { app.unmount(); document.body.replaceChildren(); vi.useRealTimers(); localStorage.clear() })
  return {
    session,
    async finish(who: number, action: UnoAction, wait: number) {
      const { state, events } = engine.reduce(first, who, action, ctx), before = session.state
      session.result = engine.result(state)
      session.state = engine.view!(state, seat)
      listeners.forEach((fn: any) => fn(engine.viewEvents ? engine.viewEvents(events, seat, state) : events, session.state, before))
      await vi.advanceTimersByTimeAsync(wait)
      return state
    },
  }
}
const settle = async () => { const { setLively } = await import('../../src/design-system/lively'); return setLively }
describe('最后一张慢慢落下', () => {
  const last = (who: number) => setup([who ? ['g3a', 'g4a'] : ['r7a'], who ? ['r7a'] : ['g3a', 'g4a']], 'r5a', { turn: who })
  it('我打光手牌：牌堆上这一张走慢动作；换下一局就收掉，能重放', async () => {
    const t = await sit(last(0))
    expect(document.querySelector('.uno > .table-scene')).not.toBeNull()
    expect(document.querySelector('.finale')).toBeNull()
    await t.finish(0, { type: 'play', card: 'r7a' }, 30)
    expect(document.querySelector('.finale .tossed:last-of-type [aria-label]')?.getAttribute('aria-label')).toContain('7')
    t.session.result = null
    await vi.advanceTimersByTimeAsync(20)
    expect(document.querySelector('.finale')).toBeNull()
    await t.finish(0, { type: 'play', card: 'r7a' }, 30)
    expect(document.querySelector('.finale')).not.toBeNull()
  })
  it.each([['输了', 1, {}], ['复盘', 0, { mode: 'replay' as const }], ['观战', 0, { mySeat: null }]])('%s不演', async (_, who, over) => {
    const t = await sit(last(who), over)
    await t.finish(who, { type: 'play', card: 'r7a' }, 30)
    expect(document.querySelector('.finale')).toBeNull()
  })
  it('安静档不演', async () => {
    (await settle())('quiet')
    const t = await sit(last(0))
    await t.finish(0, { type: 'play', card: 'r7a' }, 30)
    expect(document.querySelector('.finale')).toBeNull()
    ;(await settle())('normal')
  })
  it('慢动作在结算弹窗之前放完', async () => {
    const { readFileSync } = await import('node:fs')
    const module = (await import('../../src/games/uno/index')).default, source = readFileSync('src/games/uno/View.vue', 'utf8')
    expect(Number(source.match(/animation: last-card ([\d.]+)s/)![1]) * 1000).toBeLessThan(module.outro)
    expect(module.outro).toBeLessThanOrEqual(1500)
  })
})
