import { describe, expect, it } from 'vitest'
import { castOf, evilOf, needOf, type Role, ROLES, ROUNDS, sizeOf } from '../../src/games/avalon/data'
import { engine } from '../../src/games/avalon/engine'
import { explain, summarize } from '../../src/games/avalon/explain'
import game from '../../src/games/avalon/index'
import { type AvalonAction, type AvalonOptions, type AvalonState, isEvil, type Mark, questsOf, sightOf, tallyOf } from '../../src/games/avalon/rules'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { openPicks } from '../../src/games/shared/simultaneous'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1000 }
const SIZES = [5, 6, 7, 8, 9, 10]
const FIVE: Role[] = ['merlin', 'percival', 'loyal', 'morgana', 'assassin']
const viewers = (n: number): Array<Seat | null> => [...Array.from({ length: n }, (_, i) => i), null]
/** 摆好身份，0 号当队长 */
function setup(roles: Role[], extra: Partial<AvalonState> = {}): AvalonState {
  const s = start(engine, roles.length, {}, 3).state
  return { ...s, roles: [...roles], leader: 0, ...extra }
}
function act(s: AvalonState, seat: Seat, action: AvalonAction, c = ctx) {
  expect(engine.validate(s, seat, action, c), JSON.stringify(action)).toBeNull()
  return engine.reduce(s, seat, action, c)
}
const reject = (s: AvalonState, seat: Seat, action: unknown, c = ctx) => engine.validate(s, seat, action as AvalonAction, c)
/** 队长派人，然后按 yes 名单投票 */
function propose(s: AvalonState, team: Seat[], yes: Seat[] = s.roles.map((_, i) => i)) {
  let next = act(s, s.leader, { type: 'team', seats: team }).state, events: GameEvent[] = []
  s.roles.forEach((_, seat) => { const r = act(next, seat, { type: 'vote', ok: yes.includes(seat) }); next = r.state; events = r.events })
  return { state: next, events }
}
/** 一整轮任务：全票通过，fails 名单里的人出失败 */
function mission(s: AvalonState, team: Seat[], fails: Seat[] = []) {
  let next = propose(s, team).state, events: GameEvent[] = []
  for (const seat of [...team].sort((a, b) => a - b)) { const r = act(next, seat, { type: 'card', ok: !fails.includes(seat) }); next = r.state; events = r.events }
  return { state: next, events }
}

describe('人数与身份', () => {
  it('各人数的阵营人数', () => {
    expect(SIZES.map((n) => [n - evilOf(n), evilOf(n)])).toEqual([[3, 2], [4, 2], [4, 3], [5, 3], [6, 3], [6, 4]])
  })
  it.each([
    [5, ['merlin', 'percival', 'loyal'], ['assassin', 'morgana']],
    [6, ['merlin', 'percival', 'loyal', 'loyal'], ['assassin', 'morgana']],
    [7, ['merlin', 'percival', 'loyal', 'loyal'], ['assassin', 'morgana', 'oberon']],
    [8, ['merlin', 'percival', 'loyal', 'loyal', 'loyal'], ['assassin', 'morgana', 'minion']],
    [9, ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal'], ['assassin', 'morgana', 'minion']],
    [10, ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal'], ['assassin', 'morgana', 'mordred', 'oberon']],
  ] as Array<[number, Role[], Role[]]>)('%i 人的默认配置，每个座位都有机会拿到任何身份', (n, good, evil) => {
    const first = new Set<number>(), merlins = new Set<number>()
    for (let seed = 1; seed <= 80; seed++) {
      const s = start(engine, n, {}, seed).state
      expect([...s.roles].sort()).toEqual([...good, ...evil].sort())
      expect([...s.cast].sort()).toEqual([...good, ...evil].sort())
      expect(s.cut).toEqual([])
      first.add(s.leader); merlins.add(s.roles.indexOf('merlin'))
    }
    expect([first.size, merlins.size]).toEqual([n, n])
  })
  it('房规开关与超额：按 莫甘娜、莫德雷德、奥伯伦 的顺序取，空位补爪牙', () => {
    const of = (n: number, percival: unknown, mordred: unknown, oberon: unknown) => { const s = start(engine, n, { percival, mordred, oberon } as Partial<AvalonOptions>).state; return [s.cast.filter(isEvil), s.cut, s.cast.includes('percival')] }
    expect(of(5, 'on', 'on', 'on')).toEqual([['assassin', 'morgana'], ['mordred', 'oberon'], true])
    expect(of(5, 'off', 'on', 'on')).toEqual([['assassin', 'mordred'], ['oberon'], false])
    expect(of(5, 'off', 'off', 'off')).toEqual([['assassin', 'minion'], [], false])
    expect(of(7, 'auto', 'on', 'auto')).toEqual([['assassin', 'morgana', 'mordred'], ['oberon'], true])
    expect(of(8, 'auto', 'on', 'on')).toEqual([['assassin', 'morgana', 'mordred'], ['oberon'], true])
    expect(of(10, 'off', 'off', 'off')).toEqual([['assassin', 'minion', 'minion', 'minion'], [], false])
    // 布尔值也认；认不出的写法按默认
    expect(of(8, true, false, true)).toEqual([['assassin', 'morgana', 'oberon'], [], true])
    expect(of(10, 3, null, 'x')).toEqual(of(10, 'auto', 'auto', 'auto'))
    // 任意组合：人数对得上，必有梅林和刺客，派西维尔和莫甘娜同进同退
    const choices = ['auto', 'on', 'off'] as const
    for (const n of SIZES) for (const percival of choices) for (const mordred of choices) for (const oberon of choices) {
      const c = castOf(n, { percival, mordred, oberon })
      expect([c.good.length, c.evil.length]).toEqual([n - evilOf(n), evilOf(n)])
      expect(c.good.filter((r) => r === 'merlin')).toHaveLength(1)
      expect(c.evil.filter((r) => r === 'assassin')).toHaveLength(1)
      expect(c.good.includes('percival')).toBe(c.evil.includes('morgana'))
      expect(c.good.every((r) => !isEvil(r)) && c.evil.every(isEvil)).toBe(true)
    }
  })
  it('任务人数表与两张失败的例外', () => {
    const row = (n: number) => Array.from({ length: ROUNDS }, (_, i) => sizeOf(n, i))
    expect(SIZES.map(row)).toEqual([[2, 3, 2, 3, 3], [2, 3, 4, 3, 4], [2, 3, 3, 4, 4], [3, 4, 4, 5, 5], [3, 4, 4, 5, 5], [3, 4, 4, 5, 5]])
    for (const n of SIZES) for (let i = 0; i < ROUNDS; i++) expect(needOf(n, i)).toBe(n >= 7 && i === 3 ? 2 : 1)
  })
})

describe('夜晚视野', () => {
  const all: Role[] = ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal', 'assassin', 'morgana', 'mordred', 'oberon']
  const sees = (role: Role, roles = all, open = false) => sightOf(roles, roles.indexOf(role), open).map((m, i) => [roles[i], m] as [Role, Mark | null]).filter(([, m]) => m)
  it('梅林看到除莫德雷德外的所有坏人，包括奥伯伦', () => { expect(sees('merlin')).toEqual([['assassin', 'evil'], ['morgana', 'evil'], ['oberon', 'evil']]) })
  it('派西维尔看到梅林和莫甘娜，标记完全一样', () => { expect(sees('percival')).toEqual([['merlin', 'merlin'], ['morgana', 'merlin']]) })
  it('忠臣什么都看不到', () => { expect(sees('loyal')).toEqual([]) })
  it('刺客、莫甘娜、莫德雷德互相认识，但看不到奥伯伦', () => {
    expect(sees('assassin')).toEqual([['morgana', 'ally'], ['mordred', 'ally']])
    expect(sees('morgana')).toEqual([['assassin', 'ally'], ['mordred', 'ally']])
    expect(sees('mordred')).toEqual([['assassin', 'ally'], ['morgana', 'ally']])
  })
  it('奥伯伦谁也不认识；爪牙认识其他坏人', () => {
    expect(sees('oberon')).toEqual([])
    const eight: Role[] = ['minion', 'loyal', 'merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin']
    expect(sees('minion', eight)).toEqual([['morgana', 'ally'], ['assassin', 'ally']])
    expect(sees('merlin', eight)).toEqual([['minion', 'evil'], ['morgana', 'evil'], ['assassin', 'evil']])
  })
  it('终局公开后坏人才全部相认，好人的视野不变', () => {
    expect(sees('assassin', all, true)).toEqual([['morgana', 'ally'], ['mordred', 'ally'], ['oberon', 'ally']])
    expect(sees('oberon', all, true)).toEqual([['assassin', 'ally'], ['morgana', 'ally'], ['mordred', 'ally']])
    for (const role of ['merlin', 'percival', 'loyal'] as const) expect(sees(role, all, true)).toEqual(sees(role))
  })
  it('视角里只有自己的身份和自己的视野，看不出同伙的具体身份', () => {
    const s = setup(all)
    s.roles.forEach((role, seat) => {
      const v = engine.view!(s, seat)
      expect(v.roles).toEqual(s.roles.map((r, i) => (i === seat ? r : null)))
      expect(v.marks).toEqual(sightOf(s.roles, seat))
      expect(v.viewer).toBe(seat)
      if (role === 'assassin') expect(JSON.stringify([v.roles, v.marks])).not.toMatch(/morgana|mordred|oberon/)
    })
    expect(engine.view!(s, null)).toMatchObject({ viewer: -1, roles: all.map(() => null), marks: all.map(() => null) })
  })
  it('派西维尔看到的两个人，梅林在前在后各占一半左右', () => {
    let ahead = 0
    for (let seed = 1; seed <= 400; seed++) { const { roles } = start(engine, 7, {}, seed).state; if (roles.indexOf('merlin') < roles.indexOf('morgana')) ahead++ }
    expect(ahead).toBeGreaterThan(160)
    expect(ahead).toBeLessThan(240)
  })
})

describe('组队与表决', () => {
  it('只有队长能派人，人数、重复、越界都挡住', () => {
    const s = setup(FIVE)
    expect(engine.active(s)).toEqual([0])
    expect(reject(s, 1, { type: 'team', seats: [0, 1] })).toContain('队长')
    expect(reject(s, 0, { type: 'team', seats: [0] })).toContain('2 个人')
    expect(reject(s, 0, { type: 'team', seats: [1, 1] })).toContain('两次')
    expect(reject(s, 0, { type: 'team', seats: [0, 5] })).toContain('不在场')
    const next = act(s, 0, { type: 'team', seats: [3, 1] }).state
    expect(next).toMatchObject({ phase: 'vote', team: [1, 3], leader: 0 })
    expect(engine.active(next)).toEqual([0, 1, 2, 3, 4])
  })
  it('过半才通过；通过后只有队员要行动', () => {
    const { state, events } = propose(setup(FIVE), [1, 3], [0, 1, 2])
    expect(state).toMatchObject({ phase: 'quest', team: [1, 3], leader: 0, rejects: 0 })
    expect(state.log).toEqual([{ round: 0, nth: 0, leader: 0, team: [1, 3], votes: [true, true, true, false, false], passed: true, fails: null }])
    expect(engine.active(state)).toEqual([1, 3])
    expect(events.at(-1)).toMatchObject({ type: 'ballot', yes: 3, no: 2, passed: true })
  })
  it.each([6, 8, 10])('%i 人平票算否决，换下一位队长', (n) => {
    const s = { ...start(engine, n).state, leader: n - 1 }, team = Array.from({ length: sizeOf(n, 0) }, (_, i) => i), half = Array.from({ length: n / 2 }, (_, i) => i)
    expect(propose(s, team, half).state).toMatchObject({ phase: 'team', leader: 0, rejects: 1, round: 0, team: [] })
    expect(propose(s, team, [...half, n / 2]).state.phase).toBe('quest')
  })
  it('同一轮连续五次被否决，坏人直接获胜；中间通过一次就清零', () => {
    let s = setup(FIVE)
    for (let i = 0; i < 4; i++) { s = propose(s, [0, 1], [0, 1]).state; expect(s).toMatchObject({ phase: 'team', rejects: i + 1, leader: i + 1 }) }
    const passed = mission(s, [0, 1]).state
    expect(passed).toMatchObject({ rejects: 0, round: 1, leader: 0 })
    s = propose(s, [0, 1], []).state
    expect(s).toMatchObject({ phase: 'over', winner: 'evil', cause: 'rejects', rejects: 5 })
    expect(engine.active(s)).toEqual([])
    expect(engine.result(s)).toMatchObject({ winners: [3, 4], reason: expect.stringContaining('第 1 轮连续 5 次组队被否决') })
  })
  it('不能投两次，也不能在别的阶段投', () => {
    const s = act(act(setup(FIVE), 0, { type: 'team', seats: [0, 1] }).state, 2, { type: 'vote', ok: true }).state
    expect(reject(s, 2, { type: 'vote', ok: false })).toContain('已经投过')
    expect(reject(s, 1, { type: 'card', ok: true })).toContain('没有任务')
    expect(reject(setup(FIVE), 1, { type: 'vote', ok: true })).toContain('不是表决')
  })
})

describe('任务与刺杀', () => {
  it('好人不能出失败，坏人可以选；不在队里的人不能交牌', () => {
    const s = propose(setup(FIVE), [2, 4]).state
    expect(reject(s, 2, { type: 'card', ok: false })).toBe('好人只能出成功')
    expect(reject(s, 4, { type: 'card', ok: false })).toBeNull()
    expect(reject(s, 4, { type: 'card', ok: true })).toBeNull()
    expect(reject(s, 0, { type: 'card', ok: true })).toContain('不在这次的队伍里')
    expect(reject(act(s, 4, { type: 'card', ok: false }).state, 4, { type: 'card', ok: true })).toContain('已经交过')
    for (const role of ['merlin', 'percival', 'loyal'] as const) expect(reject(propose(setup(FIVE), [FIVE.indexOf(role), 4]).state, FIVE.indexOf(role), { type: 'card', ok: false })).toBe('好人只能出成功')
  })
  it('只公布失败张数，交上来的牌随即丢弃，翻牌顺序与座位无关', () => {
    const { state, events } = mission(setup(FIVE), [2, 4], [4])
    expect(state.log.at(-1)).toMatchObject({ fails: 1, passed: true })
    expect(state.cards).toEqual(openPicks(5, []))
    const quest = events.find((e) => e.type === 'quest')!
    expect(quest).toMatchObject({ fails: 1, need: 1, ok: false, team: [2, 4] })
    // 同样一张失败，换另一个坏人出，所有公开结果都一样
    const two = setup(['loyal', 'merlin', 'assassin', 'percival', 'morgana'])
    const a = mission(two, [2, 4], [2]), b = mission(two, [2, 4], [4])
    expect(a.state).toEqual(b.state)
    expect(a.events.filter((e) => e.type === 'quest')).toEqual(b.events.filter((e) => e.type === 'quest'))
  })
  it('7 人及以上第 4 轮要两张失败；5、6 人一张就败', () => {
    const roles = (n: number) => { const c = castOf(n, { percival: 'auto', mordred: 'auto', oberon: 'auto' }); return [...c.evil, ...c.good] }
    for (const n of SIZES) {
      const s = setup(roles(n), { round: 3 }), team = Array.from({ length: sizeOf(n, 3) }, (_, i) => i)
      expect(questsOf(mission(s, team, [0]).state)).toMatchObject([{ fails: 1, ok: n >= 7 }])
      expect(questsOf(mission(s, team, [0, 1]).state)).toMatchObject([{ fails: 2, ok: false }])
    }
  })
  const threeWins = () => { let s = setup(FIVE); for (const team of [[0, 1], [0, 1, 2], [0, 1]]) s = mission(s, team).state; return s }
  it('三次成功后进入刺杀：只公开谁是刺客，刺客仍认得同伙', () => {
    const s = threeWins()
    expect(s).toMatchObject({ phase: 'stab', winner: null })
    expect(tallyOf(s)).toEqual({ good: 3, evil: 0 })
    expect(engine.active(s)).toEqual([4])
    expect(engine.result(s)).toBeNull()
    expect(engine.view!(s, null).roles).toEqual([null, null, null, null, 'assassin'])
    expect(engine.view!(s, 0).roles).toEqual(['merlin', null, null, null, 'assassin'])
    expect(engine.view!(s, 4).marks).toEqual([null, null, null, 'ally', null])
  })
  it('刺中梅林坏人胜，失手好人胜；终局公开全部身份', () => {
    const s = threeWins()
    const hit = act(s, 4, { type: 'stab', seat: 0 }).state, miss = act(s, 4, { type: 'stab', seat: 1 }).state
    expect(hit).toMatchObject({ phase: 'over', winner: 'evil', cause: 'stab', stab: { seat: 4, target: 0, hit: true } })
    expect(engine.result(hit)).toEqual({ winners: [3, 4], reason: '任务 3 比 0，刺客指认P0，正是梅林，坏人获胜。梅林是P0，派西维尔是P1，刺客是P4，莫甘娜是P3。' })
    expect(engine.result(miss)).toMatchObject({ winners: [0, 1, 2], reason: expect.stringContaining('认错了人，好人获胜') })
    for (const v of viewers(5)) expect(engine.view!(miss, v).roles).toEqual(FIVE)
    expect(reject(s, 4, { type: 'stab', seat: 4 })).toContain('自己')
    expect(reject(s, 4, { type: 'stab', seat: 3 })).toContain('同伙')
    expect(reject(s, 3, { type: 'stab', seat: 0 })).toContain('只有刺客')
    expect(reject(s, 4, { type: 'stab', seat: 9 })).toContain('没有这个人')
    expect(reject(hit, 4, { type: 'stab', seat: 1 })).toContain('已经结束')
  })
  /** 7 人局，5 号是刺客、6 号是奥伯伦，已经进入刺杀 */
  const hunted = () => { let s = setup(['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin', 'oberon']); for (const team of [[0, 1], [0, 1, 2], [0, 1, 2]]) s = mission(s, team).state; expect(s.phase).toBe('stab'); return s }
  it('刺杀阶段奥伯伦和其他坏人仍互不认识，终局才公开', () => {
    const s = hunted()
    expect(engine.view!(s, 5).marks).toEqual([null, null, null, null, 'ally', null, null])
    expect(engine.view!(s, 4).marks).toEqual([null, null, null, null, null, 'ally', null])
    expect(engine.view!(s, 6).marks.filter(Boolean)).toEqual([])
    for (const v of viewers(7)) if (v !== 6) expect(engine.view!(s, v).roles[6]).toBeNull()
    const end = act(s, 5, { type: 'stab', seat: 0 }).state
    for (const v of viewers(7)) expect(engine.view!(end, v).roles).toEqual(s.roles)
    expect(engine.view!(end, 5).marks[6]).toBe('ally')
  })
  it('刺客可以误指奥伯伦，好人获胜；校验不透露谁是奥伯伦', () => {
    const s = hunted()
    expect(reject(s, 5, { type: 'stab', seat: 4 })).toContain('同伙')
    // 除了自己和认识的同伙，其他人的校验结果完全一样
    for (const seat of [0, 1, 2, 3, 6]) expect(reject(s, 5, { type: 'stab', seat })).toBeNull()
    const miss = act(s, 5, { type: 'stab', seat: 6 }).state
    expect(miss).toMatchObject({ phase: 'over', winner: 'good', cause: 'stab', stab: { target: 6, hit: false } })
    expect(engine.result(miss)).toMatchObject({ winners: [0, 1, 2, 3], reason: expect.stringContaining('认错了人，好人获胜') })
  })
  it('AI 刺客不偷看：对调奥伯伦和忠臣，选的人不变，也会误指到奥伯伦', () => {
    const s = hunted(), other = { ...s, roles: s.roles.map((r, i) => (i === 6 ? 'loyal' : i === 3 ? 'oberon' : r)) as Role[] }
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const targets = new Set<Seat>()
      for (let seed = 1; seed <= 300; seed++) {
        const a = engine.ai(engine.view!(s, 5), 5, level, rngFrom(seed)), b = engine.ai(engine.view!(other, 5), 5, level, rngFrom(seed))
        expect(b).toEqual(a)
        expect(reject(s, 5, a)).toBeNull()
        if (a.type === 'stab') targets.add(a.seat)
      }
      expect(targets.has(5) || targets.has(4)).toBe(false)
      expect(targets.has(6), level).toBe(true)
    }
  })
  it('三次失败直接结束，没有刺杀', () => {
    let s = setup(FIVE)
    for (const team of [[0, 4], [0, 1, 4], [0, 4]]) s = mission(s, team, [4]).state
    expect(s).toMatchObject({ phase: 'over', winner: 'evil', cause: 'quests', stab: null })
    expect(engine.result(s)).toMatchObject({ winners: [3, 4], reason: expect.stringContaining('任务 0 比 3，坏人获胜') })
    expect(engine.result(s)!.scores).toBeUndefined()
  })
  it('队长每次提案后都往下一位顺移', () => {
    let s = setup(FIVE, { leader: 3 })
    s = mission(s, [0, 1]).state
    expect(s.leader).toBe(4)
    s = propose(s, [0, 1, 2], []).state
    expect(s.leader).toBe(0)
  })
})

describe('隐藏信息', () => {
  const json = (x: unknown) => JSON.stringify(x)
  /** 把 viewer 不该知道的投票和任务牌全部反过来 */
  const scramble = (s: AvalonState, viewer: Seat | null): AvalonState => {
    const flip = <T extends AvalonState['votes']>(p: T): T => ({ ...p, value: p.value.map((v, i) => (v === null || i === viewer ? v : !v)) })
    return { ...s, votes: flip(s.votes), cards: flip(s.cards) }
  }
  /** 在 viewer 眼里分不出区别的换身份方式：两两对调后，他的身份、视野、已公开的刺客都不变 */
  function* swaps(s: AvalonState, viewer: Seat | null): Generator<[AvalonState, Seat, Seat]> {
    const late = s.phase === 'stab', know = (roles: Array<Role | null>) => json([viewer === null ? null : sightOf(roles, viewer), late ? roles.indexOf('assassin') : null])
    for (let i = 0; i < s.roles.length; i++) for (let j = i + 1; j < s.roles.length; j++) {
      if (i === viewer || j === viewer || s.roles[i] === s.roles[j]) continue
      const roles = [...s.roles]
      ;[roles[i], roles[j]] = [roles[j]!, roles[i]!]
      if (know(roles) === know(s.roles)) yield [{ ...s, roles }, i, j]
    }
  }
  const walk = (n: number, seed: number, options: Partial<AvalonOptions>, visit: (before: AvalonState, seat: Seat, action: AvalonAction, c: typeof ctx) => void) => {
    const rng = rngFrom(seed * 31)
    let s = start(engine, n, options, seed).state
    for (let step = 0; !engine.result(s); step++) {
      const active = engine.active(s), seat = active[Math.floor(rng() * active.length)]!, action = engine.ai(engine.view!(s, seat), seat, 'normal', rng), c = { rand: Math.floor(rng() * 2 ** 32), now: step }
      visit(s, seat, action, c)
      s = engine.reduce(s, seat, action, c).state
    }
    return s
  }
  it('逐步检查：换掉还没公开的内容，视角、可行动座位、说明都不变', () => {
    let secrets = 0, swapped = 0
    for (const [n, seed, options] of [[5, 1, {}], [6, 2, {}], [7, 3, {}], [8, 4, {}], [10, 5, {}], [7, 6, { mordred: 'on', oberon: 'off' }]] as Array<[number, number, Partial<AvalonOptions>]>) {
      walk(n, seed, options, (s, seat, action) => {
        for (const viewer of viewers(n)) {
          const seen = engine.view!(s, viewer), base = json(seen)
          const other = scramble(s, viewer)
          if (json(other) !== json(s)) secrets++
          expect(json(engine.view!(other, viewer))).toBe(base)
          expect(engine.active(other)).toEqual(engine.active(s))
          for (const [alt] of swaps(s, viewer)) {
            swapped++
            expect(json(engine.view!(alt, viewer))).toBe(base)
            expect(engine.active(alt)).toEqual(engine.active(s))
          }
          // 解说别人的动作：投什么、出什么都不说，也不谈他的身份
          if (viewer !== seat && (action.type === 'vote' || action.type === 'card')) {
            const say = json(explain(seen, seat, action))
            expect(json(explain(seen, seat, { ...action, ok: !action.ok }))).toBe(say)
            expect(say).not.toMatch(/投同意|投反对|出成功|出失败/)
          }
        }
        // 完整状态（房主、复盘解说）同样不说
        if (action.type === 'vote' || action.type === 'card') expect(json(explain(s, seat, action))).toBe(json(explain(s, seat, { ...action, ok: !action.ok })))
      })
    }
    expect(secrets).toBeGreaterThan(500)
    expect(swapped).toBeGreaterThan(5000)
  })
  it('表决和出任务途中，每个动作的事件与视角都不透露选了什么', () => {
    let checked = 0
    for (const [n, seed] of [[5, 11], [7, 12], [10, 13]] as const) {
      walk(n, seed, {}, (s, seat, action, c) => {
        if (action.type !== 'vote' && action.type !== 'card') return
        const pile = action.type === 'vote' ? s.votes : s.cards
        if (engine.active(s).length < 2) return
        const a = engine.reduce(s, seat, { ...action, ok: true }, c), b = engine.reduce(s, seat, { ...action, ok: false }, c)
        expect(pile.done[seat]).toBe(false)
        for (const viewer of viewers(n)) {
          const see = (r: typeof a) => json([engine.view!(r.state, viewer), engine.viewEvents!(r.events, viewer, r.state)])
          if (viewer !== seat) expect(see(a)).toBe(see(b))
          expect(engine.viewEvents!(a.events, viewer, a.state)).toEqual([{ type: action.type, seat }])
          expect(engine.view!(a.state, viewer)[action.type === 'vote' ? 'votes' : 'cards'].done[seat]).toBe(true)
          checked++
        }
      })
    }
    expect(checked).toBeGreaterThan(300)
  })
  it('任务结束后，坏人里谁出的失败从任何视角、事件、历史里都看不出来', () => {
    const roles: Role[] = ['assassin', 'morgana', 'oberon', 'merlin', 'percival', 'loyal', 'loyal']
    const s = setup(roles, { round: 1 })
    const [a, b, c] = [[0], [1], [2]].map((who) => mission(s, [0, 1, 2], who))
    for (const viewer of viewers(7)) for (const other of [b!, c!]) {
      expect(json(engine.view!(other.state, viewer))).toBe(json(engine.view!(a!.state, viewer)))
      expect(json(engine.viewEvents!(other.events, viewer, other.state)).replace(/"seat":\d/, '')).toBe(json(engine.viewEvents!(a!.events, viewer, a!.state)).replace(/"seat":\d/, ''))
    }
  })
  it('出任务时好人坏人一视同仁：都在等待名单里，看不出谁有得选', () => {
    const s = propose(setup(FIVE), [2, 4]).state
    for (const viewer of [0, 1, null]) {
      const v = engine.view!(s, viewer)
      expect(v.cards).toEqual({ who: [2, 4], done: [false, false, false, false, false], value: [null, null, null, null, null] })
      expect(v.roles.filter(Boolean)).toHaveLength(viewer === null ? 0 : 1)
    }
    expect(engine.active(s)).toEqual([2, 4])
  })
  it('脱敏后的状态再换一个人看，也不会多出信息', () => {
    const s = setup(FIVE)
    expect(engine.view!(engine.view!(s, 0), 1).roles.filter(Boolean)).toEqual([])
    expect(engine.view!(engine.view!(s, 0), 1).marks.filter(Boolean)).toEqual([])
  })
})

describe('限时与托管', () => {
  it('默认不限时；限时只管组队，到点随机派出合法的队伍', () => {
    expect(engine.deadline!(setup(FIVE))).toBeNull()
    expect(start(engine, 5, { seconds: 45 }).state.options.seconds).toBe(0)
    for (const seconds of [90, 180]) {
      const s = { ...start(engine, 8, { seconds }).state }, due = engine.deadline!(s)!
      expect(due).toEqual({ at: seconds * 1000, seat: s.leader, action: { type: 'time' } })
      expect(reject(s, s.leader, { type: 'time' }, { rand: 1, now: seconds * 1000 - 1000 })).toContain('还没到')
      const teams = new Set<string>()
      for (let rand = 1; rand <= 30; rand++) {
        const { state, events } = act(s, s.leader, due.action, { rand, now: due.at })
        expect(state.phase).toBe('vote')
        expect(new Set(state.team).size).toBe(3)
        expect(state.team.every((x) => x >= 0 && x < 8)).toBe(true)
        expect(events[0]).toMatchObject({ type: 'team', auto: true })
        expect(engine.deadline!(state)).toBeNull()
        teams.add(state.team.join())
      }
      expect(teams.size).toBeGreaterThan(10)
      const voted = propose(s, [0, 1, 2], []).state
      expect(engine.deadline!(voted)!.at).toBe(ctx.now + seconds * 1000)
    }
    expect(reject(setup(FIVE), 0, { type: 'time' }, { rand: 1, now: 9e12 })).toContain('没有限时')
  })
  it('随机队伍只由随机数决定，不受身份影响', () => {
    const s = start(engine, 7, { seconds: 90 }).state, c = { rand: 99, now: 90_000 }
    const other = { ...s, roles: [...s.roles].reverse() }
    expect(engine.reduce(s, s.leader, { type: 'time' }, c).state.team).toEqual(engine.reduce(other, other.leader, { type: 'time' }, c).state.team)
  })
  it('任何阶段都能由 AI 接手：每个该行动的座位都给得出合法动作', () => {
    for (const phase of ['team', 'vote', 'quest', 'stab'] as const) {
      const base = setup(FIVE)
      const s = phase === 'team' ? base : phase === 'vote' ? act(base, 0, { type: 'team', seats: [3, 4] }).state : phase === 'quest' ? propose(base, [3, 4]).state : mission(mission(mission(base, [0, 1]).state, [0, 1, 2]).state, [0, 1]).state
      expect(s.phase).toBe(phase)
      for (const seat of engine.active(s)) for (const level of ['easy', 'normal', 'hard'] as const) expect(reject(s, seat, engine.ai(engine.view!(s, seat), seat, level, rngFrom(5)))).toBeNull()
    }
  })
})

describe('健壮性与说明', () => {
  it('畸形动作都给出原因，不抛错', () => {
    const base = setup(FIVE), states = [base, act(base, 0, { type: 'team', seats: [0, 4] }).state, propose(base, [0, 4]).state, mission(mission(mission(base, [0, 1]).state, [0, 1, 2]).state, [0, 1]).state]
    const bad: unknown[] = [null, undefined, 1, 'team', [], {}, { type: null }, { type: 'x' }, { type: 'team' }, { type: 'team', seats: null }, { type: 'team', seats: 'ab' }, { type: 'team', seats: { length: 2 } }, { type: 'team', seats: [0.5, 1] }, { type: 'team', seats: [-1, 0] }, { type: 'team', seats: [null, 1] }, { type: 'team', seats: ['0', '1'] }, { type: 'team', seats: [NaN, 0] }, { type: 'vote' }, { type: 'vote', ok: 1 }, { type: 'vote', ok: 'yes' }, { type: 'card' }, { type: 'card', ok: null }, { type: 'stab' }, { type: 'stab', seat: 1.5 }, { type: 'stab', seat: '0' }, { type: 'stab', seat: null }, { type: 'time' }]
    for (const s of states) for (const seat of [0, 1, 4]) for (const action of bad) expect(typeof reject(s, seat, action), JSON.stringify(action)).toBe('string')
    for (const seat of [-1, 5, 1.5, NaN, null, undefined]) expect(typeof reject(base, seat as Seat, { type: 'team', seats: [0, 1] })).toBe('string')
  })
  it('自己视角和完整状态下，每个动作都说得清楚', () => {
    const kinds = new Set<string>()
    for (const n of [5, 7, 10]) for (const level of ['easy', 'hard'] as const) {
      const rng = rngFrom(n * 7)
      let s = start(engine, n, {}, n).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, view = engine.view!(s, seat), action = engine.ai(view, seat, level, rng)
        kinds.add(action.type)
        for (const from of [view, s, engine.view!(s, null), engine.view!(s, (seat + 1) % n)]) {
          const e = explain(from, seat, action)
          expect(e.text.length).toBeGreaterThan(2)
          expect(`${e.text}${e.why ?? ''}${(e.targets ?? []).join()}`).not.toMatch(/undefined|NaN|null|\[object/)
        }
        expect(explain(view, seat, action).why).toBeTruthy()
        s = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const rows = summarize(s).breakdown!
      expect(rows.every((r) => r.plain && r.values.length === n)).toBe(true)
      expect(engine.result(s)!.reason).toMatch(/获胜。.*梅林是/)
    }
    expect(explain(setup(FIVE), 0, { type: 'time' }).text).toContain('随机')
    expect([...kinds].sort()).toEqual(['card', 'stab', 'team', 'vote'])
  })
  it('模块声明完整', () => {
    expect(game).toMatchObject({ hint: true, undo: true, secrets: true, soloSeats: SIZES })
    expect(game.guide.tour).toHaveLength(3)
    expect(Object.keys(ROLES)).toHaveLength(8)
    expect(game.rules.length).toBeGreaterThan(8)
    // 没有分数可言：玩家条不显示数字，终局也不排名次
    expect(engine.score).toBeUndefined()
    const s = setup(FIVE)
    expect(game.aiDelay(s)).toBeGreaterThan(1000)
    const voting = act(act(s, 0, { type: 'team', seats: [0, 1] }).state, 0, { type: 'vote', ok: true }).state
    expect(game.aiDelay(voting)).toBeLessThan(200)
  })
})

describe('AI 自对弈', () => {
  it.each(SIZES)('%i 人：三档都能打完，动作合法，胜者是整个阵营', (n) => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const s of playToEnd(engine, n, { seeds: 2, difficulty, maxSteps: 400 })) {
      const { winners } = engine.result(s)!
      expect(winners).toEqual(s.roles.flatMap((r, i) => (isEvil(r) === (s.winner === 'evil') ? [i] : [])))
      expect(winners).toHaveLength(s.winner === 'evil' ? evilOf(n) : n - evilOf(n))
    }
  })
  it('各种房规组合与限时也能打完', () => {
    for (const options of [{ percival: 'off' }, { percival: 'off', mordred: 'on', oberon: 'on', seconds: 90 }, { mordred: 'on' }, { oberon: 'on', seconds: 180 }]) for (const n of [5, 8, 10]) playToEnd(engine, n, { seeds: 1, difficulty: 'hard', options, maxSteps: 400 })
  })
  /** good、evil 各用一档，返回好人胜率 */
  function duel(n: number, good: Difficulty, evil: Difficulty, games: number) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 7919 + n)
      let s = start(engine, n, {}, g * 31 + 5).state
      while (!engine.result(s)) {
        const active = engine.active(s), seat = active[Math.floor(rng() * active.length)]!
        s = engine.reduce(s, seat, engine.ai(engine.view!(s, seat), seat, isEvil(s.roles[seat]) ? evil : good, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      if (s.winner === 'good') wins++
    }
    return wins / games
  }
  it('好人方：大师明显强于轻松', () => { for (const n of [5, 8]) expect(duel(n, 'hard', 'normal', 50) - duel(n, 'easy', 'normal', 50)).toBeGreaterThan(0.3) })
  it('坏人方：大师明显强于轻松', () => { for (const n of [5, 8]) expect(duel(n, 'normal', 'easy', 50) - duel(n, 'normal', 'hard', 50)).toBeGreaterThan(0.2) })
  it('同档对战双方都有机会赢', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) { const rate = (duel(5, level, level, 40) + duel(8, level, level, 40)) / 2; expect(rate, level).toBeGreaterThan(0.2); expect(rate, level).toBeLessThan(0.8) }
  })
  it('大师单步不超过 300 毫秒', () => {
    let worst = 0
    playToEnd({ ...engine, ai: (v, seat, d, rng) => { const t = performance.now(), a = engine.ai(v, seat, d, rng); worst = Math.max(worst, performance.now() - t); return a } }, 10, { seeds: 2, difficulty: 'hard' })
    expect(worst).toBeLessThan(300)
  })
})
