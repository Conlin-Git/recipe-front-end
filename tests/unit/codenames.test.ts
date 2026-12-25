import { describe, expect, it } from 'vitest'
import { ASSASSIN, clueGiver, engine, NEUTRAL, relate, remaining, UNLIMITED, type CodenamesAction, type CodenamesState, type Color, type Team } from '../../src/games/codenames/engine'
import { ALIASES, LEXICON, THEMES, WORDS } from '../../src/games/codenames/words'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 0 }
const act = (s: CodenamesState, seat: number, action: CodenamesAction) => {
  expect(engine.validate(s, seat, action, ctx)).toBeNull()
  return engine.reduce(s, seat, action, ctx)
}
const find = (s: CodenamesState, color: number, skip = 0) => s.key.map((c, at) => ({ c, at })).filter(({ c, at }) => c === color && !s.open[at])[skip]!.at
/** 4 人局：0/1 是队长，2/3 是队员；统一成红队先手并已给出线索 */
function guessing(count = 2): CodenamesState {
  let seed = 1
  while (start(engine, 4, {}, seed).state.first !== 0) seed++
  return act(start(engine, 4, {}, seed).state, 0, { type: 'clue', word: 'zebra', count }).state
}

describe('词库', () => {
  it('不少于 400 个两到三字的词，主题标签可直接当线索', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(400)
    for (const [word, tags] of Object.entries(LEXICON)) {
      expect(word).toMatch(/^[\u4e00-\u9fa5]{2,3}$/)
      expect(tags.length, word).toBeGreaterThanOrEqual(1)
      expect(tags.length, word).toBeLessThanOrEqual(4)
      expect(new Set(tags).size, word).toBe(tags.length)
    }
    for (const theme of THEMES) expect(theme).toMatch(/^[\u4e00-\u9fa5]{2,6}$/)
    expect(THEMES.filter((t) => t in LEXICON)).toEqual([])
    for (const [clue, themes] of Object.entries(ALIASES)) for (const t of themes) expect(THEMES, `${clue} → ${t}`).toContain(t)
  })
})

describe('开局', () => {
  it('9 / 8 / 7 / 1 分布，词不重复，先手方多一张', () => {
    for (let seed = 1; seed < 20; seed++) {
      const s = start(engine, 6, {}, seed).state
      const count = (c: Color) => s.key.filter((k) => k === c).length
      expect([count(s.first), count((1 - s.first) as Color), count(NEUTRAL), count(ASSASSIN)]).toEqual([9, 8, 7, 1])
      expect(new Set(s.words).size).toBe(25)
      expect(s.turn).toBe(s.first)
      expect(s.seats.map((r) => r.master)).toEqual([true, true, false, false, false, false])
    }
  })
  it('两人局与单人队伍自动由系统出线索', () => {
    const two = start(engine, 2).state
    expect(two.auto).toEqual([true, true])
    expect(two.phase).toBe('guess')
    expect(engine.active(two)).toEqual([two.first])
    const three = start(engine, 3).state
    expect(three.auto).toEqual([false, true])
    expect(three.seats[0]!.master).toBe(true)
    expect(start(engine, 6, { aiSpymaster: true }).state.seats.some((r) => r.master)).toBe(false)
  })
  it('有 AI 座位时由它代系统出线索，只在出线索时看得到身份', () => {
    const s = engine.init(seats(2).map((p) => ({ ...p, kind: p.seat ? 'ai' as const : 'human' as const })), 3, { aiSpymaster: false }, 0)
    expect(s.phase).toBe('clue')
    expect(engine.active(s)).toEqual([1])
    expect(engine.view!(s, 1).key).toEqual(s.key)
    expect(engine.view!(s, 0).key.every((k) => k === null)).toBe(true)
    const next = act(s, 1, engine.ai(engine.view!(s, 1), 1, 'hard', rngFrom(1))).state
    expect(engine.view!(next, 1).key.every((k) => k === null)).toBe(true)
    expect(engine.active(next)).toEqual([next.turn])
  })
  it('队里有真人队员时，AI 队员不抢着翻牌', () => {
    const s = engine.init(seats(6).map((p) => ({ ...p, kind: p.seat === 4 ? 'human' as const : 'ai' as const })), 2, { aiSpymaster: false }, 0)
    const red = { ...s, turn: 0 as Team, phase: 'guess' as const, history: [{ team: 0 as Team, word: '海洋', count: 1, picks: [] }], left: 2 }
    expect(engine.active(red)).toEqual([4])
    expect(engine.active({ ...red, turn: 1 as Team })).toEqual([3])
  })
})

describe('线索校验', () => {
  const s = start(engine, 4, {}, 1).state
  const giver = clueGiver(s)!
  const clue = (word: unknown, count: unknown = 1) => engine.validate(s, giver, { type: 'clue', word, count } as CodenamesAction, ctx)
  it('格式与数字', () => {
    for (const bad of ['海', '一二三四五六七', 'two words', '海洋2', '', ' 海洋', null, 5, {}]) expect(clue(bad), String(bad)).not.toBeNull()
    for (const bad of [-2, 10, 1.5, '2', null, NaN, {}]) expect(clue('zebra', bad), String(bad)).not.toBeNull()
    for (const good of [0, 9, UNLIMITED]) expect(clue('zebra', good)).toBeNull()
  })
  it('不能与未翻开的词相同或互相包含，翻开后可以', () => {
    const word = s.words[0]!
    expect(clue(word)).toContain(word)
    expect(clue(`大${word}`)).toContain(word)
    const three = { ...s, words: ['救护车', ...s.words.slice(1)] }
    expect(engine.validate(three, giver, { type: 'clue', word: '救护', count: 1 }, ctx)).toContain('救护车')
    const opened = { ...s, open: s.open.map((_, at) => at === 0) }
    expect(engine.validate(opened, giver, { type: 'clue', word, count: 1 }, ctx)).toBeNull()
  })
  it('只有本队队长能出线索，畸形动作不会抛错', () => {
    for (const seat of [0, 1, 2, 3, 9]) if (seat !== giver) expect(engine.validate(s, seat, { type: 'clue', word: 'zebra', count: 1 }, ctx)).not.toBeNull()
    for (const bad of [null, {}, 'x', { type: 'flip' }, { type: 'boom' }]) expect(engine.validate(guessing(), 2, bad as never, ctx)).not.toBeNull()
  })
})

describe('翻牌', () => {
  it('猜中己方继续，用完「数字 + 1」次后换边', () => {
    let s = guessing(1)
    expect(s.left).toBe(2)
    s = act(s, 2, { type: 'flip', at: find(s, 0) }).state
    expect([s.turn, s.phase, s.left]).toEqual([0, 'guess', 1])
    expect(remaining(s, 0)).toBe(8)
    s = act(s, 2, { type: 'flip', at: find(s, 0) }).state
    expect([s.turn, s.phase]).toEqual([1, 'clue'])
  })
  it('路人和对方的词都结束回合，后者替对方减一张', () => {
    const s = guessing()
    const neutral = act(s, 2, { type: 'flip', at: find(s, NEUTRAL) }).state
    expect([neutral.turn, neutral.phase, remaining(neutral, 0), remaining(neutral, 1)]).toEqual([1, 'clue', 9, 8])
    const foe = act(s, 2, { type: 'flip', at: find(s, 1) }).state
    expect([foe.turn, remaining(foe, 1)]).toEqual([1, 7])
  })
  it('翻到刺客立即判负', () => {
    const s = guessing()
    const { state, events } = act(s, 2, { type: 'flip', at: find(s, ASSASSIN) })
    expect(engine.result(state)!.winners).toEqual([1, 3])
    expect(engine.active(state)).toEqual([])
    expect(events[0]).toMatchObject({ type: 'flip', color: ASSASSIN })
  })
  it('全部翻开获胜；替对方翻出最后一张则对方获胜', () => {
    let s = guessing(UNLIMITED)
    for (let i = 0; i < 9; i++) s = act(s, 2, { type: 'flip', at: find(s, 0) }).state
    expect(engine.result(s)).toMatchObject({ winners: [0, 2], scores: [9, 0, 9, 0] })
    let t = guessing()
    const blues = t.key.flatMap((c, at) => (c === 1 ? [at] : []))
    t = { ...t, open: t.open.map((_, at) => blues.slice(1).includes(at)) }
    expect(engine.result(act(t, 2, { type: 'flip', at: blues[0]! }).state)!.winners).toEqual([1, 3])
  })
  it('至少翻一张才能收手；队长和对方不能翻', () => {
    let s = guessing()
    expect(engine.validate(s, 2, { type: 'stop' }, ctx)).not.toBeNull()
    for (const seat of [0, 1, 3]) expect(engine.validate(s, seat, { type: 'flip', at: 0 }, ctx)).not.toBeNull()
    const at = find(s, 0)
    s = act(s, 2, { type: 'flip', at }).state
    expect(engine.validate(s, 2, { type: 'flip', at }, ctx)).not.toBeNull()
    expect(act(s, 2, { type: 'stop' }).state.turn).toBe(1)
  })
})

describe('隐藏信息', () => {
  it('队员和观战者看不到未翻开的身份，队长能看到', () => {
    let s = guessing()
    s = act(s, 2, { type: 'flip', at: find(s, 0) }).state
    for (const seat of [2, 3, null]) {
      const v = engine.view!(s, seat)
      v.key.forEach((k, at) => expect(k).toBe(s.open[at] ? s.key[at] : null))
      expect(remaining(v, 0)).toBe(remaining(s, 0))
    }
    for (const seat of [0, 1]) expect(engine.view!(s, seat).key).toEqual(s.key)
  })
  it('标记只有本队看得到，翻开或换边后清除', () => {
    const s = guessing()
    const at = find(s, 0)
    const { state, events } = act(s, 2, { type: 'mark', at })
    expect(engine.view!(state, 0).marks[2]).toEqual([at])
    for (const seat of [1, 3, null]) { expect(engine.view!(state, seat).marks[2]).toEqual([]); expect(engine.viewEvents!(events, seat, state)).toEqual([]) }
    expect(engine.viewEvents!(events, 0, state)).toHaveLength(1)
    expect(act(state, 2, { type: 'mark', at }).state.marks[2]).toEqual([])
    expect(act(state, 2, { type: 'flip', at }).state.marks[2]).toEqual([])
  })
})

describe('AI', () => {
  it('相关度：标签命中高于沾边，毫不相干为零', () => {
    expect(relate('海洋', '海豚')).toBeGreaterThan(relate('海洋', '老虎'))
    expect(relate('动物园', '老虎')).toBeGreaterThan(5)
    expect(relate('自然', '草原')).toBeGreaterThan(relate('自然', '键盘'))
    expect(relate('zebra', '老虎')).toBe(0)
  })
  it('线索正好是 constructor、toString 这类词：当成没见过的词照常猜，不会出错', () => {
    for (const word of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf']) {
      for (const w of ['老虎', 'constructor']) expect(Number.isFinite(relate(word, w)), word).toBe(true)
      expect(relate(word, '老虎')).toBe(0)
      let s = start(engine, 4, {}, 1).state
      s = act(s, clueGiver(s)!, { type: 'clue', word, count: 2 }).state
      const seat = engine.active(s)[0]!
      for (const level of ['easy', 'normal', 'hard'] as const) expect(engine.validate(s, seat, engine.ai(engine.view!(s, seat), seat, level, rngFrom(3)), ctx)).toBeNull()
    }
  })
  it('每种人数、三档难度都能打完', () => {
    for (const n of [2, 3, 4, 5, 6, 7, 8]) for (const difficulty of ['easy', 'normal', 'hard'] as const) playToEnd(engine, n, { seeds: 4, difficulty, maxSteps: 120 })
    playToEnd(engine, 6, { seeds: 6, options: { aiSpymaster: true }, maxSteps: 120 })
  })
  it('难度越高，翻错的比例越低', () => {
    const misses = (difficulty: Difficulty) => {
      const picks = playToEnd(engine, 4, { seeds: 60, difficulty, maxSteps: 120 }).flatMap((s) => s.history.flatMap((h) => h.picks.map((p) => p.color !== h.team)))
      return picks.filter(Boolean).length / picks.length
    }
    const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map(misses)
    expect(hard!).toBeLessThan(normal!)
    expect(normal!).toBeLessThan(easy! - 0.05)
    expect(hard!).toBeLessThan(0.12)
  })
})
