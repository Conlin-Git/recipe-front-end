import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty } from '../../src/games/core/types'
import { cardNamed, cardOf, CARDS, COVERS, GUILD_POOL, PLACES, POOL, SHAPE, T, TOKENS, wonderNamed, WONDERS } from '../../src/games/duel/data'
import { engine } from '../../src/games/duel/engine'
import { explain, summarize } from '../../src/games/duel/explain'
import { cardQuote, dealAge, isOpen, legal, openSlots, quote, scoresOf, sellGain, statsOf, tally, wonderQuote, type City, type DuelAction, type DuelState } from '../../src/games/duel/rules'
import { playToEnd, seats, start } from './helpers'

const C = (...names: string[]) => names.map((n) => { const id = cardNamed(n); if (id < 0) throw new Error(`没有这张牌：${n}`); return id })
const W = (name: string) => wonderNamed(name)
const city = (patch: Partial<City> = {}): City => ({ coins: 7, cards: [], wonders: [], tokens: [], pairs: [], ...patch })
const unbuilt = (...names: string[]) => names.map((n) => ({ id: W(n), under: null }))
const built = (...names: string[]) => names.map((n) => ({ id: W(n), under: 0 }))
/** 时代 age 的局面：把 front 依次放在最下面一行（都能拿），其余位置放同一时代的填充牌；only 为真时牌阵上只剩 front */
function game(front: string[], patch: Partial<DuelState> = {}, { age = 1, only = false }: { age?: 1 | 2 | 3; only?: boolean } = {}): DuelState {
  const base = structuredClone(start(engine, 2).state)
  const last = SHAPE[age].length - 1, bottom = PLACES[age].flatMap((p, i) => (p.row === last ? [i] : []))
  const board = PLACES[age].map((p) => (only ? null : { card: POOL[age][0]!, up: p.up }))
  front.forEach((name, k) => { board[bottom[k]!] = { card: C(name)[0]!, up: true } })
  return { ...base, phase: 'play', age, turn: 0, starter: 0, draft: { round: 1, offer: [] }, board, cities: [city(), city()], tokens: [0, 1, 2, 5, 6], box: [3, 4, 7, 8, 9], ...patch }
}
/** 填充牌可能和要找的同名，取最靠下、能拿到的那张 */
const slotOf = (s: DuelState, name: string) => s.board.findLastIndex((b) => b?.card === C(name)[0])
const why = (s: DuelState, action: unknown, seat = s.turn) => engine.validate(s, seat, action as DuelAction, { rand: 1, now: 0 })
const go = (s: DuelState, action: DuelAction, rand = 1) => {
  expect(why(s, action)).toBeNull()
  return engine.reduce(s, s.turn, action, { rand, now: 0 })
}
const build = (s: DuelState, name: string, rand = 1) => go(s, { type: 'build', slot: slotOf(s, name) }, rand).state
const raise = (s: DuelState, wonder: string, name: string, rand = 1) => go(s, { type: 'wonder', slot: slotOf(s, name), wonder: W(wonder) }, rand).state
const RICH = 60

describe('双城奇观：数据与牌阵', () => {
  it('三个时代的张数、去牌与行会数', () => {
    expect([POOL[1].length, POOL[2].length, POOL[3].length, GUILD_POOL.length, WONDERS.length, TOKENS.length]).toEqual([23, 23, 20, 7, 12, 10])
    const gone = new Set<number>()
    for (let seed = 0; seed < 40; seed++) for (const age of [1, 2, 3] as const) {
      const ids = dealAge(age, rngFrom(seed)).map((b) => b.card!)
      expect(new Set(ids).size).toBe(20)
      expect(ids.filter((id) => cardOf(id).guild)).toHaveLength(age === 3 ? 3 : 0)
      expect(ids.every((id) => cardOf(id).age === age)).toBe(true)
      if (age === 1) POOL[1].filter((id) => !ids.includes(id)).forEach((id) => gone.add(id))
    }
    // 去掉的 3 张是随机的
    expect(gone.size).toBeGreaterThan(18)
  })
  it('每条连锁标记恰好一给一收，前后时代递进', () => {
    const gives = CARDS.filter((c) => c.link), takes = CARDS.filter((c) => c.from)
    expect(gives).toHaveLength(17)
    expect(takes.map((c) => c.from).sort()).toEqual(gives.map((c) => c.link).sort())
    for (const t of takes) expect(gives.find((g) => g.link === t.from)!.age).toBeLessThan(t.age)
  })
  it('各时代的行数、背面行与遮挡关系', () => {
    expect(SHAPE[1].map((r) => r.length)).toEqual([2, 3, 4, 5, 6])
    expect(SHAPE[2].map((r) => r.length)).toEqual([6, 5, 4, 3, 2])
    expect(SHAPE[3].map((r) => r.length)).toEqual([2, 3, 4, 2, 4, 3, 2])
    for (const age of [1, 2, 3] as const) {
      expect(PLACES[age]).toHaveLength(20)
      expect(PLACES[age].every((p) => p.up === (p.row % 2 === 0))).toBe(true)
      const last = SHAPE[age].length - 1
      PLACES[age].forEach((p, i) => expect(COVERS[age][i]!.length === 0).toBe(p.row === last))
    }
    // 时代 I 每张被两张压着；时代 II 两端只被一张压着
    expect(COVERS[1].slice(0, 14).every((c) => c.length === 2)).toBe(true)
    expect(COVERS[2].slice(0, 6).map((c) => c.length)).toEqual([1, 2, 2, 2, 2, 1])
    // 时代 III：第 3 行 5–8、第 4 行 9–10、第 5 行 11–14
    expect(COVERS[3].slice(5, 9)).toEqual([[9], [9], [10], [10]])
    expect(COVERS[3].slice(9, 11)).toEqual([[11, 12], [13, 14]])
    expect(COVERS[3].slice(11, 15)).toEqual([[15], [15, 16], [16, 17], [17]])
  })
  it('被压住的不能拿；两张都拿走后才露出，背面牌随即翻开', () => {
    let s = game(['采木场', '泥塘', '采石场', '玻璃坊', '造纸坊', '警卫塔'])
    expect(openSlots(s)).toEqual([14, 15, 16, 17, 18, 19])
    expect(why(s, { type: 'sell', slot: 9 })).toContain('压着')
    s = go(s, { type: 'sell', slot: 14 }).state
    expect(isOpen(s, 9)).toBe(false)
    expect(s.board[9]!.up).toBe(false)
    const { state, events } = go(s, { type: 'sell', slot: 15 })
    expect(state.board[9]!.up).toBe(true)
    expect(events.find((e) => e.type === 'flip')).toMatchObject({ slots: [9] })
    expect(openSlots(state)).toEqual([9, 16, 17, 18, 19])
  })
})

describe('双城奇观：选奇迹', () => {
  it('一轮选 1、2、1，第二轮换人先选，最后一座自动归位', () => {
    let s = start(engine, 2, {}, 5).state
    const first = s.starter, order: number[] = []
    const offer = s.draft.offer
    for (let i = 0; i < 6; i++) { order.push(s.turn); s = go(s, { type: 'pick', wonder: s.draft.offer[0]! }, i + 7).state; if (i === 2) expect(s.draft.offer.some((id) => offer.includes(id))).toBe(false) }
    expect(order).toEqual([first, 1 - first, 1 - first, 1 - first, first, first])
    expect(s.cities.map((c) => c.wonders.length)).toEqual([4, 4])
    expect(new Set(s.cities.flatMap((c) => c.wonders.map((w) => w.id))).size).toBe(8)
    expect([s.phase, s.age, s.turn]).toEqual(['play', 1, first])
    expect(s.cities.map((c) => c.coins)).toEqual([7, 7])
  })
})

describe('双城奇观：付款', () => {
  const q = (mine: City, rival: City, name: string) => cardQuote(mine, statsOf(mine), statsOf(rival), cardOf(C(name)[0]!))
  it('单价是 2 加对手原料与加工牌的产量，任选产出和奇迹不算', () => {
    const rival = city({ cards: C('采石场', '岩架采石场', '商队驿站', '广场'), wonders: built('大灯塔') })
    expect(q(city(), rival, '浴场')).toMatchObject({ total: 5, trade: 5, coins: 0, buy: [0, 0, 1, 0, 0] })
    expect(q(city(), rival, '药房').total).toBe(2)
    expect(q(city(), city({ cards: C('玻璃坊', '吹玻璃坊') }), '药房').total).toBe(4)
  })
  it('料库和海关让单价固定为 1；造价里的金币另算', () => {
    const rival = city({ cards: C('岩架采石场', '玻璃坊', '造纸坊') })
    expect(q(city({ cards: C('石料库') }), rival, '城墙').total).toBe(2)
    expect(q(city({ cards: C('海关') }), rival, '商队驿站')).toMatchObject({ total: 4, coins: 2, trade: 2 })
  })
  it('任选产出顶掉最贵的一份，减免再顶掉余下最贵的', () => {
    // 学院 石木玻玻：对手产 2 石 1 玻 → 石 4、木 2、玻 3
    const rival = city({ cards: C('岩架采石场', '玻璃坊') })
    expect(q(city(), rival, '学院').total).toBe(4 + 2 + 3 + 3)
    expect(q(city({ cards: C('商队驿站') }), rival, '学院')).toMatchObject({ total: 8, buy: [1, 0, 0, 2, 0] })
    expect(q(city({ cards: C('商队驿站', '广场') }), rival, '学院').total).toBe(5)
    expect(q(city({ cards: C('商队驿站'), wonders: built('大灯塔') }), rival, '学院').total).toBe(6)
  })
  it('石工只减民政，建筑学只减奇迹，各减最贵的 2 份', () => {
    const rival = city({ cards: C('岩架采石场') })
    const mason = city({ tokens: [T.masonry] }), builder = city({ tokens: [T.building], wonders: unbuilt('金字塔') })
    expect(q(mason, rival, '市政厅')).toMatchObject({ total: 4 + 2 + 2, buy: [2, 0, 1, 0, 0] })
    expect(q(mason, rival, '城墙').total).toBe(8)
    expect(wonderQuote(builder, statsOf(builder), statsOf(rival), W('金字塔')).total).toBe(2 + 4)
    expect(q(builder, rival, '市政厅').total).toBe(16)
  })
  it('和穷举出来的最低价一致', () => {
    const rng = rngFrom(42), n = (k: number) => Math.floor(rng() * k)
    /** 逐份枚举：每份缺口选择买、用任选产出或用减免 */
    const brute = (need: number[], prices: number[], raw: number, fine: number, waive: number): number => {
      const r = need.findIndex((x) => x > 0)
      if (r < 0) return 0
      const rest = need.map((x, i) => (i === r ? x - 1 : x))
      let best = prices[r]! + brute(rest, prices, raw, fine, waive)
      if (r < 3 && raw) best = Math.min(best, brute(rest, prices, raw - 1, fine, waive))
      if (r >= 3 && fine) best = Math.min(best, brute(rest, prices, raw, fine - 1, waive))
      if (waive) best = Math.min(best, brute(rest, prices, raw, fine, waive - 1))
      return best
    }
    for (let i = 0; i < 300; i++) {
      const stats = (fixed: boolean) => ({ ...statsOf(city()), makes: [n(3), n(3), n(3), n(2), n(2)], raw: n(3), fine: n(3), fixed: [0, 1, 2, 3, 4].map(() => fixed && n(4) === 0) })
      const mine = stats(true), rival = stats(false), cost = [n(4), n(4), n(4), n(3), n(3)], waive = n(2) * 2
      const got = quote(mine, rival, 0, cost, waive)
      expect(got.total).toBe(brute(cost.map((c, r) => Math.max(0, c - mine.makes[r]!)), got.prices, mine.raw, mine.fine, waive))
    }
  })
  it('钱不够不能建，会说明还差多少', () => {
    const s = game(['石料库'], { cities: [city({ coins: 2 }), city()] })
    expect(why(s, { type: 'build', slot: slotOf(s, '石料库') })).toBe('要付 3 金，还差 1 金')
  })
  it('有连锁标记就免费；城市规划每次再得 4 金', () => {
    const s = game(['养马场'], { cities: [city({ coins: 0, cards: C('马厩') }), city()] }, { age: 2 })
    expect(build(s, '养马场').cities[0]!.coins).toBe(0)
    const plan = { ...s, cities: [city({ coins: 0, cards: C('马厩'), tokens: [T.planning] }), city()] }
    expect(build(plan, '养马场').cities[0]!.coins).toBe(4)
    // 花钱建的不给
    const paid = { ...s, cities: [city({ coins: 9, tokens: [T.planning] }), city()] }
    expect(build(paid, '养马场').cities[0]!.coins).toBe(5)
  })
  it('经济：对手只收走买资源的那部分钱', () => {
    const s = game(['商队驿站'], { cities: [city({ coins: 10 }), city({ coins: 0, tokens: [T.economy] })] }, { age: 2 })
    expect(build(s, '商队驿站').cities.map((c) => c.coins)).toEqual([4, 4])
  })
  it('弃牌得 2 金加黄卡数，弃牌公开', () => {
    const s = game(['采木场'], { cities: [city({ cards: C('酒馆', '石料库') }), city()] })
    expect(sellGain(statsOf(s.cities[0]!))).toBe(4)
    const next = go(s, { type: 'sell', slot: slotOf(s, '采木场') }).state
    expect(next.cities[0]!.coins).toBe(11)
    expect(engine.view!(next, 1).discard).toEqual(C('采木场'))
    expect(next.turn).toBe(1)
  })
  it('时代 III 商业牌按自己城里的数量给钱，含自己和已建奇迹', () => {
    const run = (name: string, c: Partial<City>) => { const s = game([name], { cities: [city({ coins: RICH, ...c }), city()] }, { age: 3 }); const cost = cardQuote(s.cities[0]!, statsOf(s.cities[0]!), statsOf(s.cities[1]!), cardOf(C(name)[0]!)).total; return build(s, name).cities[0]!.coins - RICH + cost }
    expect(run('商会', { cards: C('玻璃坊', '造纸坊') })).toBe(6)
    expect(run('港口', { cards: C('采木场', '砖厂', '泥塘') })).toBe(6)
    expect(run('军需库', { cards: C('警卫塔') })).toBe(1)
    expect(run('灯塔', { cards: C('酒馆') })).toBe(2)
    expect(run('竞技场', { wonders: built('金字塔', '巨像') })).toBe(4)
  })
})

describe('双城奇观：行会', () => {
  it('建成时按双方较多的一方给钱，终局也按较多的一方计分', () => {
    const rich = city({ coins: 0, cards: C('酒馆', '石料库', '泥料库', '采木场', '泥塘', '玻璃坊', '剧场') })
    const run = (name: string) => { const s = game([name], { cities: [city({ coins: RICH }), rich] }, { age: 3 }); const cost = cardQuote(s.cities[0]!, statsOf(s.cities[0]!), statsOf(rich), cardOf(C(name)[0]!)).total; const next = build(s, name); return [next.cities[0]!.coins - RICH + cost, tally(next, 0).guild] }
    expect(run('商人行会')).toEqual([3, 3])
    expect(run('船主行会')).toEqual([3, 3])
    expect(run('法官行会')).toEqual([1, 1])
    expect(run('科学家行会')).toEqual([0, 0])
  })
  it('建筑师每座奇迹 2 分、放贷人每 3 金 1 分，都不给钱', () => {
    const s = game([], { cities: [city({ coins: 4, cards: C('建筑师行会', '放贷人行会') }), city({ coins: 20, wonders: built('金字塔', '巨像', '大灯塔') })] }, { age: 3 })
    expect(tally(s, 0).guild).toBe(6 + 6)
    const b = game(['建筑师行会'], { cities: [city({ coins: RICH }), city({ wonders: built('金字塔') })] }, { age: 3 })
    expect(build(b, '建筑师行会').cities[0]!.coins).toBe(RICH - 10)
  })
})

describe('双城奇观：奇迹', () => {
  it('第 7 座建成后，剩下的那座作废', () => {
    const s = game(['采木场', '泥塘'], { cities: [city({ coins: RICH, wonders: [...built('巨像', '大灯塔', '大图书馆'), ...unbuilt('金字塔')] }), city({ coins: RICH, wonders: [...built('宙斯神像', '大竞技场', '狮身人面像'), ...unbuilt('空中花园')] })] })
    const { state, events } = go(s, { type: 'wonder', slot: slotOf(s, '采木场'), wonder: W('金字塔') })
    expect(events.some((e) => e.type === 'cap')).toBe(true)
    expect(why(state, { type: 'wonder', slot: slotOf(state, '泥塘'), wonder: W('空中花园') })).toContain('作废')
    expect(legal(state).some((a) => a.type === 'wonder')).toBe(false)
  })
  it('再动一次：同一人接着走；牌阵拿光时失效', () => {
    const cities = () => [city({ coins: RICH, wonders: unbuilt('狮身人面像') }), city()]
    const s = game(['采木场', '泥塘'], { cities: cities() })
    expect(raise(s, '狮身人面像', '采木场').turn).toBe(0)
    const end = game(['采木场'], { cities: cities(), pawn: 2 }, { only: true })
    const { state, events } = go(end, { type: 'wonder', slot: slotOf(end, '采木场'), wonder: W('狮身人面像') })
    expect(events.some((e) => e.type === 'lapse')).toBe(true)
    expect([state.age, state.phase, state.turn, state.again]).toEqual([2, 'first', 1, false])
  })
  it('神学让之后建的奇迹都能再动一次，本来就有的不叠加', () => {
    const s = game(['采木场', '泥塘', '采石场'], { cities: [city({ coins: RICH, tokens: [T.theology], wonders: unbuilt('金字塔', '狮身人面像') }), city()] })
    expect(raise(s, '金字塔', '采木场').turn).toBe(0)
    const twice = build(raise(s, '狮身人面像', '采木场'), '泥塘')
    expect(twice.turn).toBe(1)
  })
  it('亚壁古道：自己得 3 金，对手失 3 金，不足扣完', () => {
    const s = game(['采木场'], { cities: [city({ coins: 20, wonders: unbuilt('亚壁古道') }), city({ coins: 2 })] })
    const next = raise(s, '亚壁古道', '采木场')
    expect(next.cities.map((c) => c.coins)).toEqual([20 - 10 + 3, 0])
  })
  it('陵墓从弃牌里免费建一张并触发效果；没有弃牌就跳过', () => {
    const cities = () => [city({ coins: RICH, cards: C('抄写室'), wonders: unbuilt('摩索拉斯陵墓') }), city()]
    const s = game(['采木场'], { cities: cities(), discard: C('图书馆', '酿酒坊') })
    const pickOne = raise(s, '摩索拉斯陵墓', '采木场')
    expect([pickOne.phase, pickOne.turn]).toEqual(['revive', 0])
    expect(why(pickOne, { type: 'revive', card: C('采木场')[0]! })).toContain('没有这张')
    const pair = go(pickOne, { type: 'revive', card: C('图书馆')[0]! }).state
    expect([pair.phase, pair.discard]).toEqual(['token', C('酿酒坊')])
    const gold = go(pickOne, { type: 'revive', card: C('酿酒坊')[0]! }).state
    expect(gold.cities[0]!.coins).toBe(pickOne.cities[0]!.coins + 6)
    expect(gold.turn).toBe(1)
    const none = raise(game(['采木场'], { cities: cities() }), '摩索拉斯陵墓', '采木场')
    expect([none.phase, none.turn]).toEqual(['play', 1])
  })
  it('毁掉对手指定颜色的一张，进弃牌堆；没有目标就跳过', () => {
    const s = game(['采木场'], { cities: [city({ coins: RICH, wonders: unbuilt('宙斯神像', '大竞技场') }), city({ cards: C('砖厂', '玻璃坊', '剧场') })] })
    const zeus = raise(s, '宙斯神像', '采木场')
    expect([zeus.phase, zeus.razing, zeus.pawn]).toEqual(['raze', 'brown', 1])
    expect(why(zeus, { type: 'raze', card: C('玻璃坊')[0]! })).toBeTruthy()
    const after = go(zeus, { type: 'raze', card: C('砖厂')[0]! }).state
    expect([after.cities[1]!.cards, after.discard, after.turn]).toEqual([C('玻璃坊', '剧场'), C('砖厂'), 1])
    expect(raise(s, '大竞技场', '采木场').razing).toBe('gray')
    const none = raise({ ...s, cities: [s.cities[0]!, city()] }, '宙斯神像', '采木场')
    expect([none.phase, none.turn, none.pawn]).toEqual(['play', 1, 1])
  })
  it('大图书馆：从没用上的标记里抽 3 选 1，只有选的人看得到', () => {
    const s = game(['采木场'], { cities: [city({ coins: RICH, wonders: unbuilt('大图书馆') }), city()] })
    const pickOne = raise(s, '大图书馆', '采木场')
    expect([pickOne.phase, pickOne.drawn.length]).toEqual(['library', 3])
    expect(pickOne.drawn.every((t) => s.box.includes(t))).toBe(true)
    expect(engine.view!(pickOne, 0).drawn).toEqual(pickOne.drawn)
    expect([engine.view!(pickOne, 1).drawn, engine.view!(pickOne, null).drawn]).toEqual([[], []])
    expect(engine.view!(pickOne, 1).box).toEqual(s.box)
    const outside = s.box.find((t) => !pickOne.drawn.includes(t))!
    expect(why(pickOne, { type: 'token', token: outside })).toBeTruthy()
    const next = go(pickOne, { type: 'token', token: pickOne.drawn[0]! }).state
    expect([next.cities[0]!.tokens, next.box.length, next.drawn, next.turn]).toEqual([[pickOne.drawn[0]], 4, [], 1])
  })
})

describe('双城奇观：军事', () => {
  it('罚金各侧各一次，一次跨过两格一起罚，不足扣完', () => {
    const s = game(['警卫塔', '马厩'], { pawn: 2, cities: [city(), city({ coins: 7 })] })
    const once = build(s, '警卫塔')
    expect([once.pawn, once.cities[1]!.coins, once.fines]).toEqual([3, 5, [[true, true], [false, true]]])
    // 被推回去再推过来，不再罚第二次
    const again = build({ ...once, turn: 0, pawn: 2 }, '马厩')
    expect([again.pawn, again.cities[1]!.coins]).toEqual([3, 5])
    const jump = build(game(['禁卫营'], { pawn: 4, turn: 1, cities: [city({ coins: 1 }), city({ coins: 8 })] }, { age: 3 }), '禁卫营')
    expect([jump.pawn, jump.cities[0]!.coins]).toEqual([1, 1])
    const both = build(game(['禁卫营'], { pawn: -3, turn: 1, cities: [city({ coins: 4 }), city({ coins: 8 })] }, { age: 3 }), '禁卫营')
    expect([both.pawn, both.cities[0]!.coins, both.fines[0]]).toEqual([-6, 0, [false, false]])
  })
  it('推到首都立刻获胜，分数低也排在前面', () => {
    const s = game(['禁卫营'], { pawn: 7, cities: [city({ coins: 8 }), city({ coins: 90, cards: C('宫殿', '花园') })] }, { age: 3 })
    const next = build(s, '禁卫营')
    expect([next.pawn, next.phase]).toEqual([9, 'over'])
    const r = engine.result(next)!
    expect(r.winners).toEqual([0])
    expect(r.reason).toContain('军事胜利')
    expect(r.scores![0]).toBeLessThan(r.scores![1]!)
    expect(engine.active(next)).toEqual([])
    expect(why(next, { type: 'sell', slot: 0 })).toBe('对局已经结束')
  })
  it('战略只给之后新建的军事牌加盾，奇迹的盾不加', () => {
    const cities = () => [city({ coins: RICH, tokens: [T.strategy], wonders: unbuilt('巨像') }), city()]
    const s = game(['警卫塔', '马厩'], { cities: cities() })
    expect(build(s, '警卫塔').pawn).toBe(2)
    expect(raise(s, '巨像', '警卫塔').pawn).toBe(2)
    // 拿到标记之前建的不补
    const late = { ...s, cities: [city({ coins: RICH, cards: C('警卫塔') }), city()], phase: 'token' as const, tokens: [T.strategy, null, null, null, null] }
    expect(go(late, { type: 'token', token: T.strategy }).state.pawn).toBe(0)
  })
})

describe('双城奇观：科技', () => {
  it('凑成一对就选一个盘上的发展标记，每种符号只有一次', () => {
    const s = game(['图书馆'], { cities: [city({ coins: RICH, cards: C('抄写室') }), city()] }, { age: 2 })
    const t = build(s, '图书馆')
    expect([t.phase, t.turn, t.cities[0]!.pairs]).toEqual(['token', 0, [0]])
    expect(why(t, { type: 'sell', slot: 0 })).toContain('发展标记')
    expect(why(t, { type: 'token', token: T.law })).toContain('不在盘上')
    const next = go(t, { type: 'token', token: T.farming }).state
    expect([next.tokens, next.cities[0]!.coins, next.turn]).toEqual([[null, 1, 2, 5, 6], t.cities[0]!.coins + 6, 1])
    // 已经用过的符号、盘上没有标记时，都不再停下来选
    expect(build({ ...s, cities: [city({ coins: RICH, cards: C('抄写室'), pairs: [0] }), city()] }, '图书馆').phase).toBe('play')
    expect(build({ ...s, tokens: [null, null, null, null, null] }, '图书馆').phase).toBe('play')
  })
  it('六种不同立刻获胜；法律单独算一种', () => {
    const five = C('抄写室', '药剂师', '工坊', '药房', '学院')
    const s = game(['大学'], { cities: [city({ coins: RICH, cards: five }), city()] }, { age: 3 })
    const next = build(s, '大学')
    expect(next.end).toEqual({ how: 'science', winner: 0 })
    expect(engine.result(next)!.reason).toContain('科技胜利')
    const law = go({ ...s, phase: 'token', tokens: [T.law, 1, null, null, null] }, { type: 'token', token: T.law }).state
    expect(law.end).toEqual({ how: 'science', winner: 0 })
    const viaLibrary = go({ ...s, phase: 'library', drawn: [T.law, 4, 7] }, { type: 'token', token: T.law }).state
    expect(viaLibrary.end!.how).toBe('science')
  })
})

describe('双城奇观：换时代与终局', () => {
  const last = (patch: Partial<DuelState>, age: 1 | 2 | 3 = 1) => { const s = game([age === 3 ? '禁卫营' : age === 2 ? '兵营' : '采木场'], patch, { age, only: true }); return go(s, { type: 'sell', slot: s.board.findIndex((b) => b) }).state }
  it('军事落后的一方决定谁先手；正中时由最后行动的人决定', () => {
    expect([last({ pawn: 1 }).turn, last({ pawn: -1 }).turn, last({ pawn: 0, turn: 1 }).turn, last({ pawn: 0, turn: 0 }).turn]).toEqual([1, 0, 1, 0])
    const s = last({ pawn: 1 })
    expect([s.phase, s.age, s.board.filter((b) => b).length]).toEqual(['first', 2, 20])
    expect(why(s, { type: 'first', seat: 0 }, 0)).toBe('还没轮到你')
    expect(go(s, { type: 'first', seat: 0 }).state).toMatchObject({ phase: 'play', turn: 0 })
  })
  it('文明胜利：各项分数、同分比蓝卡、再同平局', () => {
    const a = city({ coins: 7, cards: C('宫殿', '工坊', '港口'), wonders: built('金字塔'), tokens: [T.maths, T.philosophy] })
    const s = last({ pawn: 4, cities: [a, city({ coins: 2 })] }, 3)
    expect(tally(s, 0)).toEqual({ blue: 7, green: 1, yellow: 3, guild: 0, wonder: 9, token: 6 + 7, coins: 3, war: 5 })
    expect([s.end, engine.result(s)!.scores]).toEqual([{ how: 'civil', winner: 0 }, [41, 0]])
    // 总分 3 : 3，后手有蓝卡
    const blue = last({ cities: [city({ coins: 7 }), city({ coins: 0, cards: C('剧场') })] }, 3)
    expect(scoresOf(blue)).toEqual([3, 3])
    expect(engine.result(blue)).toMatchObject({ winners: [1] })
    expect(engine.result(blue)!.reason).toContain('民政')
    const draw = last({ cities: [city({ coins: 6 }), city({ coins: 9 })] }, 3)
    // 弃掉最后一张得 2 金：8 金与 9 金，2 分对 3 分
    expect(engine.result(draw)!.winners).toEqual([1])
    const even = last({ cities: [city({ coins: 7 }), city({ coins: 9 })] }, 3)
    expect(engine.result(even)).toMatchObject({ winners: [0, 1], scores: [3, 3] })
  })
  it('军事分按位置：1–2 格 2 分，3–5 格 5 分，6–8 格 10 分', () => {
    const war = (pawn: number) => [tally(game([], { pawn }), 0).war, tally(game([], { pawn }), 1).war]
    expect([0, 1, 2, 3, 5, 6, 8, -1, -4, -8].map(war)).toEqual([[0, 0], [2, 0], [2, 0], [5, 0], [5, 0], [10, 0], [10, 0], [0, 2], [0, 5], [0, 10]])
  })
})

describe('双城奇观：隐藏信息、畸形动作与自对弈', () => {
  it('背面牌、抽到的标记和去掉的牌都不进视图和事件', () => {
    let s = start(engine, 2, {}, 9).state
    const rng = rngFrom(77)
    let hiddenSeen = 0
    while (!engine.result(s)) {
      const hidden = s.board.flatMap((b, i) => (b && !b.up ? [{ i, card: b.card! }] : []))
      for (const seat of [0, 1, null]) {
        const v = engine.view!(s, seat)
        for (const h of hidden) { expect(v.board[h.i]).toEqual({ card: null, up: false }); hiddenSeen++ }
        if (seat !== s.turn) expect(v.drawn).toEqual([])
        // 除了本来就公开的编号，整份 JSON 里不会多出背面牌的字段
        expect(JSON.stringify(v.board).match(/"card":\d+/g)?.length ?? 0).toBe(s.board.filter((b) => b?.up).length)
      }
      const list = legal(s), a = list[Math.floor(rng() * list.length)]!
      const before = s, { state, events } = engine.reduce(s, s.turn, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 })
      const text = JSON.stringify(engine.viewEvents ? engine.viewEvents(events, 1, state) : events)
      if (before.age === state.age) for (const h of hidden) if (state.board[h.i] && !state.board[h.i]!.up) expect(text).not.toMatch(new RegExp(`"card":${h.card}\\b`))
      expect(text).not.toContain('drawn')
      s = state
    }
    expect(hiddenSeen).toBeGreaterThan(200)
    expect(Object.keys(s)).not.toContain('removed')
  })
  it('任何格式的动作都给中文原因，不抛错', () => {
    const states = [start(engine, 2).state, game(['采木场']), { ...game([]), phase: 'token' as const }, { ...game([]), phase: 'library' as const, drawn: [3, 4, 7] }, { ...game([]), phase: 'raze' as const, razing: 'brown' as const }, { ...game([]), phase: 'revive' as const }, { ...game([]), phase: 'first' as const }]
    const junk = [null, undefined, 0, 'x', [], {}, { type: 1 }, { type: 'constructor' }, { type: 'pick' }, { type: 'pick', wonder: 1.5 }, { type: 'pick', wonder: '0' }, { type: 'build' }, { type: 'build', slot: -1 }, { type: 'build', slot: 99 }, { type: 'build', slot: 1.5 }, { type: 'build', slot: null }, { type: 'sell', slot: '3' }, { type: 'sell', slot: 0 }, { type: 'wonder', slot: 14 }, { type: 'wonder', slot: 14, wonder: 'a' }, { type: 'wonder', slot: 14, wonder: 99 }, { type: 'token' }, { type: 'token', token: null }, { type: 'token', token: -1 }, { type: 'raze' }, { type: 'raze', card: 999 }, { type: 'revive', card: [] }, { type: 'first' }, { type: 'first', seat: 2 }, { type: 'first', seat: null }]
    for (const s of states) for (const a of junk) { const r = why(s, a); expect(typeof r === 'string' && /[\u4e00-\u9fa5]/.test(r), JSON.stringify([s.phase, a, r])).toBe(true) }
    expect(why(states[1]!, { type: 'sell', slot: 14 }, 1)).toBe('还没轮到你')
  })
  it.each(['easy', 'normal', 'hard'] as Difficulty[])('%s 自对弈：每步合法、解说完整、明细相加等于总分', (difficulty) => {
    const bad = /undefined|NaN|null|\[object/
    let last: DuelState | null = null
    const finals = playToEnd(engine, 2, { seeds: difficulty === 'hard' ? 1 : 12, difficulty, check: (s, a) => {
      // check 拿到的是动作之后的局面，解说要用动作之前的
      if (last && !engine.result(last) && engine.validate(last, last.turn, a, { rand: 0, now: 0 }) === null) for (const v of [last, engine.view!(last, 0), engine.view!(last, 1), engine.view!(last, null)]) {
        const e = explain(v, last.turn, a)
        expect(`${e.text}${e.why ?? ''}${e.targets?.join('')}`).not.toMatch(bad)
        expect(e.text.length).toBeGreaterThan(2)
      }
      last = s
    } })
    for (const s of finals) {
      const rows = summarize(s).breakdown!.filter((r) => !r.plain)
      expect([0, 1].map((i) => rows.reduce((n, r) => n + r.values[i]!, 0))).toEqual(engine.result(s)!.scores)
      expect(JSON.stringify(s).length).toBeLessThan(4000)
    }
  })
  it('难度有明显差距，大师单步够快', () => {
    let slowest = 0
    const duel = (a: Difficulty, b: Difficulty, games: number) => {
      let wins = 0
      for (let g = 0; g < games; g++) {
        const rng = rngFrom(g * 977 + 5), seat = g % 2
        let s = engine.init(seats(2), g + 1000, {}, 0)
        while (!engine.result(s)) {
          const t = performance.now(), action = engine.ai(engine.view!(s, s.turn), s.turn, s.turn === seat ? a : b, rng)
          slowest = Math.max(slowest, performance.now() - t)
          s = engine.reduce(s, s.turn, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
        }
        if (engine.result(s)!.winners.includes(seat)) wins++
      }
      return wins / games
    }
    expect(duel('normal', 'easy', 40)).toBeGreaterThanOrEqual(0.75)
    expect(duel('hard', 'easy', 2)).toBe(1)
    expect(duel('hard', 'normal', 6)).toBeGreaterThanOrEqual(0.65)
    expect(slowest).toBeLessThan(1500)
  })
  it('大师会拦住一步制胜：军事和科技都拦', () => {
    // 对手差 2 格，牌阵里有一张 2 盾牌能拿：不拿走就输
    const s = game(['堡垒', '宫殿'], { pawn: -7, cities: [city({ coins: 20 }), city({ coins: 30 })] }, { age: 3, only: true })
    const a = engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(3)) as { slot: number }
    expect(a.slot).toBe(slotOf(s, '堡垒'))
    const five = C('抄写室', '药剂师', '工坊', '药房', '学院')
    const t = game(['大学', '宫殿'], { cities: [city({ coins: 20 }), city({ coins: 30, cards: five })] }, { age: 3, only: true })
    for (const level of ['normal', 'hard'] as Difficulty[]) expect((engine.ai(engine.view!(t, 0), 0, level, rngFrom(4)) as { slot: number }).slot).toBe(slotOf(t, '大学'))
  })
})
