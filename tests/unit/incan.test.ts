import { describe, expect, it } from 'vitest'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent, Seat } from '../../src/games/core/types'
import { buildDeck, engine } from '../../src/games/incan/engine'
import { explain } from '../../src/games/incan/explain'
import incan from '../../src/games/incan/index'
import { endText, gemsLeft, GEMS, insiders, percent, relicPoints, relicPrize, relicsHidden, RELIC_VALUE, relicValue, risk, ROUNDS, totalOf, trapLeft, TRAPS, unseen, type Card, type Choice, type IncanAction, type IncanState, type Tile, type Trap } from '../../src/games/incan/rules'
import { openPicks } from '../../src/games/shared/simultaneous'
import { playToEnd, seats, start } from './helpers'

const gem = (value: number, left = 0): Tile => ({ kind: 'gem', value, left })
const trap = (t: Trap): Tile => ({ kind: 'trap', trap: t, left: 0 })
const relic = (id: number, left = 1): Tile => ({ kind: 'relic', id, left })
const card = (t: Tile): Card => { const { left: _, ...rest } = t; return rest as Card }
/**
 * 摆一个局面：path 是已经翻开的，next 是接下来依次会翻到的牌。
 * 牌堆里没指定的牌按真实牌库补齐，张数和概率都与真实对局一致。
 */
function table(n: number, path: Tile[], next: Tile[], patch: Partial<IncanState> = {}): IncanState {
  const base = structuredClone(start(engine, n).state), merged = { ...base, path, ...patch }
  const rest = unseen(merged)
  for (const t of next) { const at = rest.findIndex((c) => JSON.stringify(c) === JSON.stringify(card(t))); expect(at, `牌库里没有 ${JSON.stringify(t)}`).toBeGreaterThanOrEqual(0); rest.splice(at, 1) }
  const deck = [...rest, ...next.map(card).reverse()]
  return { ...merged, deck, deckLeft: deck.length, picks: openPicks(n, insiders(merged)) }
}
/** 洞里的人依次提交选择，返回揭晓后的局面和揭晓那一步的事件 */
function choose(s: IncanState, picks: Record<Seat, Choice>, rand = 7, now = 0): { state: IncanState; events: GameEvent[] } {
  let state = s, events: GameEvent[] = []
  for (const [seat, type] of Object.entries(picks)) {
    expect(engine.validate(state, Number(seat), { type }, { rand, now })).toBeNull()
    ;({ state, events } = engine.reduce(state, Number(seat), { type }, { rand, now }))
  }
  return { state, events }
}
const all = (n: number, type: Choice) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, type])) as Record<Seat, Choice>
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0)

describe('印加宝藏：牌库与开局', () => {
  it('31 张：15 张宝石、5 种陷阱各 3 张、本轮 1 件遗物；移除的陷阱不回来', () => {
    const deck = buildDeck(rngFrom(1), 2, ['fire', 'fire', 'snake'])
    expect(deck).toHaveLength(31 - 3)
    expect(deck.flatMap((c) => (c.kind === 'gem' ? [c.value] : [])).sort((a, b) => a - b)).toEqual([...GEMS])
    expect(TRAPS.map((t) => deck.filter((c) => c.kind === 'trap' && c.trap === t).length)).toEqual([2, 3, 3, 3, 1])
    expect(deck.filter((c) => c.kind === 'relic')).toEqual([{ kind: 'relic', id: 1 }])
    // 前几轮没翻到的遗物跟着一起洗
    const more = buildDeck(rngFrom(1), 4, ['fire'], [0, 2])
    expect(more).toHaveLength(31 - 1 + 2)
    expect(more.flatMap((c) => (c.kind === 'relic' ? [c.id] : [])).sort()).toEqual([0, 2, 3])
  })
  it('开局全员在洞里，已经翻好第一张并平分', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { state } = start(engine, 5, {}, seed)
      expect([state.round, state.path.length, state.deck.length, state.deckLeft]).toEqual([1, 1, 30, 30])
      expect(engine.active(state)).toEqual([0, 1, 2, 3, 4])
      const first = state.path[0]!
      expect(state.hand).toEqual(Array(5).fill(first.kind === 'gem' ? Math.floor(first.value / 5) : 0))
      expect(first.left).toBe(first.kind === 'gem' ? first.value % 5 : first.kind === 'relic' ? 1 : 0)
    }
  })
})

describe('印加宝藏：平分', () => {
  it('宝石由洞里的人平分，余数留在牌上；回营的人分不到', () => {
    const { state } = choose(table(4, [trap('fire')], [gem(11)], { inside: [true, true, false, true], hand: [2, 0, 0, 5] }), { 0: 'go', 1: 'go', 3: 'go' })
    expect(state.hand).toEqual([5, 3, 0, 8])
    expect(state.path.at(-1)).toEqual(gem(11, 2))
  })
  it('不够分时全部留在牌上', () => {
    const { state } = choose(table(6, [trap('fire')], [gem(4)], { hand: Array(6).fill(0) }), all(6, 'go'))
    expect(state.hand).toEqual(Array(6).fill(0))
    expect(state.path.at(-1)).toEqual(gem(4, 4))
  })
  it('多人同时回营平分全部残留，除不尽的继续留在路上，再连同手上的一起落袋', () => {
    const s = table(5, [gem(9, 4), gem(14, 4), gem(4, 3)], [trap('snake')], { hand: [3, 4, 3, 3, 3], camp: [10, 0, 0, 0, 0] })
    const { state, events } = choose(s, { 0: 'back', 1: 'back', 2: 'back', 3: 'go', 4: 'go' })
    // 残留 11 颗，三人各 3 颗，剩 2 颗留在离洞口最近的牌上
    expect(state.camp).toEqual([10 + 3 + 3, 4 + 3, 3 + 3, 0, 0])
    expect(state.hand).toEqual([0, 0, 0, 3, 3])
    expect(state.path.slice(0, 3).map((t) => t.left)).toEqual([2, 0, 0])
    expect(state.inside).toEqual([false, false, false, true, true])
    expect(engine.active(state)).toEqual([3, 4])
    expect(events.find((e) => e.type === 'home')).toMatchObject({ seats: [0, 1, 2], each: 3 })
  })
  it('残留少于回营人数时谁也分不到，原样留着', () => {
    const { state } = choose(table(4, [gem(5, 1)], [trap('snake')], { hand: [1, 1, 1, 1] }), { 0: 'back', 1: 'back', 2: 'go', 3: 'go' })
    expect(state.camp).toEqual([1, 1, 0, 0])
    expect(state.path[0]!.left).toBe(1)
  })
  it('独自回营拿走全部残留', () => {
    const { state } = choose(table(3, [gem(5, 2), gem(11, 2)], [trap('snake')], { hand: [4, 4, 4] }), { 0: 'go', 1: 'back', 2: 'go' })
    expect(state.camp).toEqual([0, 8, 0])
    expect(gemsLeft(state.path)).toBe(0)
  })
})

describe('印加宝藏：遗物', () => {
  it('独自回营拿走路上的全部遗物', () => {
    const s = table(3, [relic(0), gem(5, 2)], [trap('snake')], { hand: [1, 1, 1] })
    const { state } = choose(s, { 0: 'go', 1: 'go', 2: 'back' })
    expect(state.relics).toEqual([[], [], [{ id: 0, points: 5 }]])
    expect(state.path[0]!.left).toBe(0)
    expect(totalOf(state, 2)).toBe(1 + 2 + 5)
    // 就算路上摆了两件，也都归他
    const two = choose({ ...s, path: [relic(0), relic(1), gem(5, 2)] }, { 0: 'go', 1: 'go', 2: 'back' }).state
    expect(two.relics[2]).toEqual([{ id: 0, points: 5 }, { id: 1, points: 5 }])
  })
  it('两人同时回营，遗物留下；之后有人独自回营才带走', () => {
    const s = table(3, [relic(0), gem(5, 2)], [gem(1), trap('snake')], { hand: [1, 1, 1] })
    const a = choose(s, { 0: 'back', 1: 'back', 2: 'go' }).state
    expect(a.relics).toEqual([[], [], []])
    expect(a.path[0]).toEqual(relic(0))
    const b = choose(a, { 2: 'back' })
    expect(b.state.relics[2]).toEqual([{ id: 0, points: 5 }])
    expect(b.state.round).toBe(2)
  })
  it('前 3 件各 5 分，第 4 件起 10 分', () => {
    expect([1, 2, 3, 4, 5].map(relicPoints)).toEqual([5, 5, 5, 10, 10])
    for (const [taken, points] of [[2, 5], [3, 10], [4, 10]] as const) {
      const owned = Array.from({ length: taken }, (_, id) => ({ id, points: relicPoints(id + 1) }))
      const { state } = choose(table(3, [relic(4)], [trap('snake')], { round: 5, relics: [owned, [], []], hand: [0, 0, 0] }), { 0: 'go', 1: 'back', 2: 'go' })
      expect(state.relics[1]).toEqual([{ id: 4, points }])
    }
  })
  const relicIds = (cards: readonly Card[]) => cards.flatMap((c) => (c.kind === 'relic' ? [c.id] : [])).sort()
  it('没翻到的留在牌堆里进下一轮；翻出来没人带走的、被带走的都不再出现', () => {
    // 遗物还埋着就全员回营
    const missed = choose(table(3, [gem(5, 2)], [], { hand: [1, 1, 1] }), all(3, 'back')).state
    expect([missed.round, missed.carried]).toEqual([2, [0]])
    expect(relicIds([...missed.deck, ...missed.path])).toEqual([0, 1])
    expect([...missed.deck, ...missed.path]).toHaveLength(32)
    // 翻出来了，两人以上同时回营没人拿走
    const lost = choose(table(3, [relic(0), gem(5, 2)], [], { hand: [1, 1, 1] }), all(3, 'back')).state
    expect([lost.carried, relicIds([...lost.deck, ...lost.path])]).toEqual([[], [1]])
    // 塌方时也一样：路上的移除，埋着的留下
    const fall = choose(table(3, [relic(1), trap('fire')], [trap('fire')], { round: 3, carried: [0, 1], hand: [1, 1, 1] }), all(3, 'go')).state
    expect([fall.round, fall.carried, relicIds([...fall.deck, ...fall.path])]).toEqual([4, [0, 2], [0, 2, 3]])
    // 独自带走的归玩家
    const taken = choose(table(3, [relic(0), gem(5, 2)], [], { inside: [false, true, false], hand: [0, 1, 0] }), { 1: 'back' }).state
    expect([taken.relics[1]!.map((r) => r.id), relicIds([...taken.deck, ...taken.path])]).toEqual([[0], [1]])
  })
  it('整局里：翻开过的遗物不再回牌堆，没翻开的不会凭空消失', () => {
    let most = 0
    for (let seed = 40; seed < 46; seed++) {
      const shown = new Set<number>()
      let last: number[] = []
      playToEnd(engine, 5, { seeds: 1, seedFrom: seed, check: (now) => {
        const buried = relicIds(now.deck), path = relicIds(now.path)
        expect(buried).toEqual(relicsHidden(now))
        path.forEach((id) => shown.add(id))
        expect(buried.filter((id) => shown.has(id))).toEqual([])
        expect(last.filter((id) => !buried.includes(id) && !path.includes(id))).toEqual([])
        last = buried
        most = Math.max(most, buried.length + path.length)
      } })
    }
    // 确实有遗物留到了后面几轮
    expect(most).toBeGreaterThan(1)
  })
  it('路上不止一件时，第 4 件起按 10 分算', () => {
    const owned = [0, 1].map((id) => ({ id, points: 5 }))
    const s = table(3, [relic(2), relic(3)], [trap('snake')], { round: 4, carried: [2], relics: [owned, [], []], hand: [0, 0, 0] })
    expect(relicPrize(s)).toBe(15)
    expect(choose(s, { 0: 'go', 1: 'back', 2: 'go' }).state.relics[1]).toEqual([{ id: 2, points: 5 }, { id: 3, points: 10 }])
  })
  it('留下来的遗物算进剩余张数，塌方概率跟着降；更新前开的局没有这个字段也能接着玩', () => {
    const s = table(3, [trap('snake')], [], { round: 3, carried: [0, 1] })
    expect(s.deckLeft).toBe(32)
    expect(risk(s).chance).toBe(2 / 32)
    expect(risk(engine.view!(s, 0)).chance).toBe(2 / 32)
    const { carried: _, ...old } = table(3, [gem(5, 2)], [], { round: 3, carried: [], hand: [1, 1, 1] })
    expect(unseen(old)).toHaveLength(old.deckLeft)
    for (const level of ['easy', 'normal', 'hard'] as Difficulty[]) expect(engine.validate(old, 0, engine.ai(engine.view!(old, 0), 0, level, rngFrom(1)), { rand: 1, now: 0 })).toBeNull()
    expect(choose(old, all(3, 'back')).state).toMatchObject({ round: 4, carried: [2] })
  })
})

describe('印加宝藏：新版遗物房规', () => {
  const fixed = (s: IncanState): IncanState => ({ ...s, options: { ...s.options, fixed: true } })
  it('分值跟着遗物走，和第几件被带走无关；仍要独自回营', () => {
    const owned = [0, 1, 3].map((id) => ({ id, points: RELIC_VALUE[id]! }))
    const s = fixed(table(3, [relic(2), relic(4)], [trap('snake')], { round: 5, carried: [2], relics: [owned, [], []], hand: [0, 0, 0] }))
    expect(relicPrize(s)).toBe(8 + 12)
    const { state, events } = choose(s, { 0: 'go', 1: 'back', 2: 'go' })
    expect(state.relics[1]).toEqual([{ id: 2, points: 8 }, { id: 4, points: 12 }])
    expect(events.find((e) => e.type === 'home')!.relics.map((r: { points: number }) => r.points)).toEqual([8, 12])
    expect(totalOf(state, 1)).toBe(20)
    expect(choose(s, { 0: 'back', 1: 'back', 2: 'go' }).state.relics).toEqual([owned, [], []])
    expect(explain(s, 1, { type: 'back' }).why).toContain('20 分')
  })
  it('第 1 到 5 轮依次洗入 5、7、8、10、12 分的那件', () => {
    expect([...RELIC_VALUE]).toEqual([5, 7, 8, 10, 12])
    for (let round = 1; round <= ROUNDS; round++) expect(buildDeck(rngFrom(1), round, []).flatMap((c) => (c.kind === 'relic' ? [RELIC_VALUE[c.id]] : []))).toEqual([RELIC_VALUE[round - 1]])
  })
  it('没开、旧局没有这个字段时仍按先后计分；开关收到怪值也只变成开或关', () => {
    const base = table(3, [relic(4)], [trap('snake')], { round: 5, hand: [0, 0, 0] }), old = { ...base, options: { limit: 0 } }
    for (const s of [base, old]) { expect(relicPrize(s)).toBe(5); expect(relicValue(s, 4, 4)).toBe(10) }
    expect(start(engine, 3).state.options.fixed).toBe(false)
    for (const v of [undefined, null, 0, 'x', [], {}]) expect(typeof engine.init(seats(3), 5, { limit: 0, fixed: v } as never, 0).options.fixed).toBe('boolean')
  })
  it('开关只影响遗物的分值：同一个种子、同样的选择，翻出的牌和宝石都一样', () => {
    const a = playToEnd(engine, 5, { seeds: 1, seedFrom: 9, difficulty: 'easy' })[0]!, b = playToEnd(engine, 5, { seeds: 1, seedFrom: 9, difficulty: 'easy', options: { fixed: true } })[0]!
    expect(b.camp).toEqual(a.camp)
    expect(b.relics.map((l) => l.map((r) => r.id))).toEqual(a.relics.map((l) => l.map((r) => r.id)))
  })
  it('3 到 8 人、三档难度都能打完，遗物分等于牌面分之和', () => {
    for (let n = 3; n <= 8; n++) for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) for (const s of playToEnd(engine, n, { seeds: difficulty === 'hard' ? 1 : 4, seedFrom: n * 10, difficulty, options: { fixed: true }, check: conserved })) {
      for (const r of s.relics.flat()) expect(r.points).toBe(RELIC_VALUE[r.id])
      const rows = incan.summarize(s).breakdown!.filter((row) => !row.plain)
      expect(s.camp.map((_, seat) => sum(rows.map((row) => row.values[seat]!)))).toEqual(engine.result(s)!.scores)
    }
  })
  it('AI 按新分值估：路上摆着 12 分的圣杯时，比旧规则的 5 分更愿意独自回营', () => {
    const old = table(3, [relic(4), trap('fire'), trap('snake'), trap('rock'), gem(1)], [], { round: 5, inside: [false, true, false], hand: [0, 1, 0], camp: [14, 4, 14] })
    // 拿走圣杯就反超，拿 5 分的还差一截
    expect(engine.ai(engine.view!(fixed(old), 1), 1, 'hard', rngFrom(3))).toEqual({ type: 'back' })
    expect(engine.ai(engine.view!(old, 1), 1, 'hard', rngFrom(3))).toEqual({ type: 'go' })
    const risky = table(3, [relic(4), ...TRAPS.map(trap), gem(1)], [], { round: 5, inside: [false, true, false], hand: [0, 6, 0], camp: [9, 9, 9] })
    const backs = (s: IncanState) => Array.from({ length: 200 }, (_, i) => engine.ai(engine.view!(s, 1), 1, 'normal', rngFrom(i))).filter((a) => a.type === 'back').length
    expect(backs(fixed(risky))).toBeGreaterThan(backs(risky) + 40)
  })
})

describe('印加宝藏：复盘视角', () => {
  it('别人的暗选不说是深入还是回营，两种选择说法一样；自己的照常说', () => {
    const s = table(3, [relic(0), trap('fire'), gem(5, 2)], [gem(7)], { hand: [1, 1, 1] })
    const [go, back] = (['go', 'back'] as const).map((type) => explain(engine.view!(s, 1), 0, { type }, 1))
    expect(go).toEqual(back)
    expect(go!.targets ?? []).toEqual([])
    const late = choose(s, { 1: 'go', 2: 'go' }).state
    expect(explain(engine.view!(late, 1), 0, { type: 'go' }, 1)).toEqual(explain(engine.view!(late, 1), 0, { type: 'back' }, 1))
    expect(explain(s, 0, { type: 'back' }).text).toBe('回营地')
  })
})

describe('印加宝藏：塌方', () => {
  const s = table(4, [trap('spider'), gem(17, 1), gem(9, 1)], [trap('spider')], { hand: [6, 6, 6, 0], inside: [true, true, true, false], camp: [20, 0, 3, 11] })
  it('第 2 张同种陷阱：洞里的人未落袋清零，已落袋不受影响，这种陷阱少 1 张，进入下一轮', () => {
    const { state, events } = choose(s, { 0: 'go', 1: 'go', 2: 'go' })
    expect(state.camp).toEqual([20, 0, 3, 11])
    expect(state.removed).toEqual(['spider'])
    expect(state.log[0]).toMatchObject({ end: 'collapse', trap: 'spider', depth: 4, gains: [0, 0, 0, 0], lost: [6, 6, 6, 0], left: 2 })
    expect(state.round).toBe(2)
    expect(state.inside).toEqual([true, true, true, true])
    expect([...state.deck, ...state.path].filter((c) => c.kind === 'trap' && c.trap === 'spider')).toHaveLength(2)
    // 少了 1 张蜘蛛，多了第 1 轮没翻到的那件遗物
    expect([...state.deck, ...state.path]).toHaveLength(31 - 1 + 1)
    expect(events.map((e) => e.type)).toEqual(['pick', 'reveal', 'flip', 'collapse', 'end', 'round', 'flip'])
    expect(events.find((e) => e.type === 'collapse')).toMatchObject({ trap: 'spider', seats: [0, 1, 2], lost: [6, 6, 6, 0] })
  })
  it('同一步回营的人先落袋，不受随后的塌方影响', () => {
    const { state } = choose(s, { 0: 'back', 1: 'go', 2: 'go' })
    expect(state.camp).toEqual([20 + 6 + 2, 0, 3, 11])
    expect(state.log[0]!.lost).toEqual([0, 6, 6, 0])
  })
  it('不同种的陷阱各出现一张不会塌方', () => {
    const { state } = choose(table(3, [trap('spider'), trap('snake'), trap('mummy'), trap('rock')], [trap('fire')], { hand: [0, 0, 0] }), all(3, 'go'))
    expect([state.round, state.path.length, state.removed]).toEqual([1, 5, []])
  })
  it('移除会累积：同一种塌方两次后只剩 1 张，再也凑不成一对', () => {
    const again = table(3, [trap('fire')], [trap('fire')], { removed: ['fire'], round: 2, hand: [1, 1, 1] })
    const { state } = choose(again, all(3, 'go'))
    expect(state.removed).toEqual(['fire', 'fire'])
    expect([...state.deck, ...state.path].filter((c) => c.kind === 'trap' && c.trap === 'fire')).toHaveLength(1)
    expect(risk(table(3, [trap('fire')], [], { removed: ['fire', 'fire'], hand: [0, 0, 0] })).chance).toBe(0)
  })
  it('塌方概率等于已出现陷阱在牌堆里的剩余张数除以剩余张数', () => {
    expect(risk(table(3, [gem(5, 2)], [])).chance).toBe(0)
    expect(risk(table(3, [gem(5, 2), trap('snake'), trap('rock')], []))).toMatchObject({ bad: 4, chance: 4 / 28 })
    expect(risk(table(3, [trap('snake')], [], { removed: ['snake'] }))).toMatchObject({ bad: 1, chance: 1 / 29 })
    expect([percent(0), percent(0.004), percent(1 / 7)]).toEqual(['0%', '不到 1%', '14%'])
  })
})

describe('印加宝藏：轮次与结局', () => {
  it('全员回营，本轮结束；残留的零头不带到下一轮', () => {
    const { state } = choose(table(3, [gem(11, 2)], [], { hand: [3, 3, 3] }), all(3, 'back'))
    expect(state.log[0]).toMatchObject({ end: 'home', gains: [3, 3, 3], lost: [0, 0, 0], left: 2, depth: 1 })
    expect([state.round, state.path.length]).toEqual([2, 1])
  })
  it('牌翻完还没塌：剩下的人一起走出来，照常平分残留', () => {
    const s = { ...table(3, [gem(5, 2)], [], { hand: [1, 1, 1] }), deck: [card(gem(7))], deckLeft: 1 }
    const { state } = choose(s, all(3, 'go'))
    expect(state.log[0]).toMatchObject({ end: 'empty', gains: [4, 4, 4], left: 0 })
    expect(state.round).toBe(2)
    // 只剩一个人时，遗物也归他
    const alone = { ...table(3, [relic(0)], [], { inside: [false, true, false], hand: [0, 2, 0] }), deck: [card(gem(7))], deckLeft: 1 }
    expect(choose(alone, { 1: 'go' }).state).toMatchObject({ camp: [0, 9, 0], relics: [[], [{ id: 0, points: 5 }], []] })
  })
  const finale = (camp: number[], relics: IncanState['relics']) => choose(table(3, [trap('fire')], [], { round: 5, camp, relics, hand: [0, 0, 0] }), all(3, 'back')).state
  it('第 5 轮结束后宝石加遗物分最高者胜', () => {
    const s = finale([20, 18, 3], [[], [{ id: 0, points: 5 }], []])
    expect(engine.result(s)).toMatchObject({ winners: [1], scores: [20, 23, 3] })
    expect(engine.active(s)).toEqual([])
    expect(engine.validate(s, 0, { type: 'go' }, { rand: 1, now: 0 })).toBe('对局已经结束')
  })
  it('同分比遗物件数，再同则并列', () => {
    expect(engine.result(finale([20, 15, 20], [[], [{ id: 0, points: 5 }], []]))).toMatchObject({ winners: [1], scores: [20, 20, 20] })
    expect(engine.result(finale([20, 20, 3], [[], [], []]))).toMatchObject({ winners: [0, 1] })
    expect(engine.result(finale([0, 0, 0], [[], [], []]))!.winners).toEqual([0, 1, 2])
  })
  it('每步限时：截止时间随翻牌更新，到点没选的依次按继续深入处理', () => {
    expect(engine.deadline!(start(engine, 3).state)).toBeNull()
    for (const limit of [15, 30]) {
      expect(engine.deadline!(engine.init(seats(3), 5, { limit }, 1_000_000))!.at).toBeGreaterThanOrEqual(1_000_000 + limit * 1000)
      let s = { ...table(3, [gem(5, 2)], [gem(7)], { hand: [1, 1, 1] }), options: { limit }, dueAt: 1_000_000 + limit * 1000 }
      const first = engine.deadline!(s)!
      expect(first).toMatchObject({ seat: 0, action: { type: 'go' } })
      expect(first.at).toBeGreaterThanOrEqual(1_000_000 + limit * 1000)
      s = engine.reduce(s, 0, { type: 'back' }, { rand: 1, now: 1_001_000 }).state
      expect(engine.deadline!(s)).toMatchObject({ seat: 1, at: first.at })
      for (let i = 0; i < 2; i++) { const due = engine.deadline!(s)!; expect(engine.validate(s, due.seat, due.action, { rand: 2, now: due.at })).toBeNull(); s = engine.reduce(s, due.seat, due.action, { rand: 2, now: due.at }).state }
      expect(s.inside).toEqual([false, true, true])
      expect(engine.deadline!(s)!.at).toBeGreaterThanOrEqual(first.at + limit * 1000)
    }
    for (const limit of [7, 'x', null]) expect(engine.init(seats(3), 5, { limit } as never, 0).options.limit).toBe(0)
  })
})

describe('印加宝藏：不泄露秘密', () => {
  const everyone = [0, 1, 2, 3, null]
  it('别人的选择在揭晓前看不到：选深入还是回营，其他人的画面一模一样', () => {
    const s = start(engine, 4, {}, 3).state
    for (const actor of [0, 2]) {
      const [go, back] = (['go', 'back'] as const).map((type) => engine.reduce(s, actor, { type }, { rand: 9, now: 0 }))
      expect(go!.events).toEqual(back!.events)
      for (const seat of everyone) {
        const [a, b] = [go!, back!].map(({ state }) => JSON.stringify(engine.view!(state, seat)))
        if (seat === actor) expect(a).not.toBe(b)
        else expect(a).toBe(b)
        expect(engine.view!(go!.state, seat).picks.done[actor]).toBe(true)
      }
    }
  })
  it('牌堆的内容和顺序不下发，只有张数：换一种顺序，所有人的画面都一样', () => {
    const s = start(engine, 4, {}, 8).state, turned = { ...s, deck: [...s.deck].reverse() }
    for (const seat of everyone) {
      const v = engine.view!(s, seat)
      expect(v.deck).toEqual([])
      expect(v.deckLeft).toBe(s.deck.length)
      expect(JSON.stringify(v)).toBe(JSON.stringify(engine.view!(turned, seat)))
    }
  })
  it('一整局里，事件只提到已经翻开的牌，画面里从不出现牌堆和别人的暗选', () => {
    const rng = rngFrom(77)
    let s = start(engine, 5, {}, 21).state
    while (!engine.result(s)) {
      const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, 'normal', rng)
      const { state, events } = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 })
      const flips = events.filter((e) => e.type === 'flip')
      expect(flips.length).toBeLessThanOrEqual(2)
      if (flips.length) expect(state.path.at(-1)).toMatchObject(card(flips.at(-1)!.tile))
      if (!events.some((e) => e.type === 'reveal')) expect(events).toEqual([{ type: 'pick', seat }])
      for (const who of [0, 1, 2, 3, 4, null]) {
        const v = engine.view!(state, who)
        expect(v.deck).toEqual([])
        v.picks.value.forEach((x, i) => { if (i !== who) expect(x).toBeNull() })
      }
      s = state
    }
  })
  it('AI 只看公开信息：牌堆顺序不同，给出的选择相同', () => {
    const s = table(4, [trap('fire'), gem(11, 3), relic(0), gem(13, 1)], [], { hand: [5, 5, 5, 5] }), turned = { ...s, deck: [...s.deck].reverse() }
    for (const level of ['easy', 'normal', 'hard'] as Difficulty[]) for (let i = 0; i < 6; i++) expect(engine.ai(engine.view!(s, 1), 1, level, rngFrom(i))).toEqual(engine.ai(engine.view!(turned, 1), 1, level, rngFrom(i)))
  })
})

describe('印加宝藏：动作校验', () => {
  it('畸形动作都给中文原因，不抛错', () => {
    const s = start(engine, 3).state
    for (const a of [null, undefined, 0, 1.5, 'go', [], ['go'], {}, { type: null }, { type: 'GO' }, { type: 'stay' }, { type: ['go'] }, { type: 'constructor' }, { choice: 'go' }, () => 0]) {
      for (const seat of [0, 1, 2]) expect(engine.validate(s, seat, a as never, { rand: 1, now: 0 })).toMatch(/[一-龥]/)
    }
    for (const seat of [-1, 3, 1.5, NaN]) expect(engine.validate(s, seat, { type: 'go' }, { rand: 1, now: 0 })).toMatch(/[一-龥]/)
  })
  it('选了不能改；已经回营的人这一轮不能再选', () => {
    const once = engine.reduce(start(engine, 3).state, 1, { type: 'go' }, { rand: 1, now: 0 }).state
    expect(engine.validate(once, 1, { type: 'back' }, { rand: 1, now: 0 })).toContain('已经选好')
    const out = choose(table(3, [gem(5, 2)], [gem(7)], { hand: [1, 1, 1] }), { 0: 'back', 1: 'go', 2: 'go' }).state
    expect(engine.validate(out, 0, { type: 'go' }, { rand: 1, now: 0 })).toContain('已经回营')
  })
})

/** 宝石守恒：每轮翻出的宝石 = 落袋 + 手上 + 塌方丢掉 + 留在路上 */
function conserved(s: IncanState) {
  const flipped = sum(s.path.map((t) => (t.kind === 'gem' ? t.value : 0))), log = s.log.at(-1)!
  expect(sum(log.gains) + sum(s.hand) + sum(log.lost) + gemsLeft(s.path)).toBe(flipped)
  expect(sum(s.camp)).toBe(sum(s.log.map((r) => sum(r.gains))))
  expect(s.hand.every((v, seat) => v >= 0 && (s.inside[seat] || v === 0))).toBe(true)
  expect(unseen(s)).toHaveLength(s.deckLeft)
  expect(s.deck).toHaveLength(s.deckLeft)
}
describe('印加宝藏：自对弈', () => {
  it('3 到 8 人、三档难度都能打完，宝石总数守恒，公开信息能推出牌堆里还剩什么', () => {
    for (let n = 3; n <= 8; n++) for (const difficulty of ['easy', 'normal', 'hard'] as Difficulty[]) {
      for (const s of playToEnd(engine, n, { seeds: difficulty === 'hard' ? 3 : 8, seedFrom: n * 10, difficulty, check: conserved })) {
        expect(s.log).toHaveLength(ROUNDS)
        expect(engine.result(s)!.winners.length).toBeGreaterThan(0)
        const { breakdown } = incan.summarize(s)
        const total = s.camp.map((_, seat) => sum(breakdown!.filter((row) => !row.plain).map((row) => row.values[seat]!)))
        expect(total).toEqual(engine.result(s)!.scores)
        expect(s.removed).toHaveLength(s.log.filter((r) => r.end === 'collapse').length)
      }
    }
  })
  it('限时房规下也能打完', () => { playToEnd(engine, 4, { seeds: 3, options: { limit: 15 }, check: (s) => { if (s.phase === 'choose') expect(s.dueAt).not.toBeNull() } }) })
  it('解说：每个动作在完整状态和脱敏状态下都有通顺的文案', () => {
    const texts = new Set<string>()
    for (let n = 3; n <= 8; n++) {
      const rng = rngFrom(n)
      let s = start(engine, n, {}, n).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, action = engine.ai(engine.view!(s, seat), seat, 'normal', rng)
        for (const state of [s, engine.view!(s, seat), engine.view!(s, null)]) for (const a of [action, { type: 'go' }, { type: 'back' }] as IncanAction[]) {
          const e = explain(state, seat, a), text = `${e.text}${e.why}`
          expect(text).not.toMatch(/undefined|NaN|null|Infinity/)
          expect(e.why).toBeTruthy()
          expect(e.targets).toEqual([`.incan [data-act="${a.type}"]`])
          texts.add(text)
        }
        s = engine.reduce(s, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      for (const log of s.log) expect(endText(log)).not.toMatch(/undefined|NaN|null/)
    }
    expect(texts.size).toBeGreaterThan(30)
  })
  it('塌方后停在终局时，移除的那张还摆在路上，剩余张数不重复扣', () => {
    const s = choose(table(3, [trap('fire')], [trap('fire')], { round: 5, hand: [1, 1, 1] }), all(3, 'go')).state
    expect([s.phase, s.removed, trapLeft(s, 'fire')]).toEqual(['over', ['fire'], 1])
  })
})

describe('印加宝藏：AI 强弱', () => {
  /** 一个 level 对其余全是 rest，轮流坐每个位置，并列时平分胜局 */
  function winRate(level: Difficulty, rest: Difficulty, n: number, games: number) {
    let wins = 0
    for (let g = 0; g < games; g++) {
      const rng = rngFrom(g * 7919 + 3), seat = g % n
      let s = start(engine, n, {}, g + 1).state
      while (!engine.result(s)) { const who = engine.active(s)[0]!; s = engine.reduce(s, who, engine.ai(engine.view!(s, who), who, who === seat ? level : rest, rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
      const { winners } = engine.result(s)!
      if (winners.includes(seat)) wins += 1 / winners.length
    }
    return wins / games
  }
  it('四人局：大师对三个轻松、对三个普通都明显占优，普通强过轻松', () => {
    expect(winRate('hard', 'easy', 4, 80)).toBeGreaterThan(0.6)
    expect(winRate('hard', 'normal', 4, 80)).toBeGreaterThan(0.5)
    expect(winRate('normal', 'easy', 4, 300)).toBeGreaterThan(0.36)
  })
  it('普通不会比轻松弱：3 到 8 人一半对一半，普通人均赢得更多；单个轻松混进一桌普通也占不到大便宜', () => {
    for (let n = 3; n <= 8; n++) {
      const won = { normal: 0, easy: 0 }, sat = { normal: 0, easy: 0 }
      for (let g = 0; g < 400; g++) {
        const rng = rngFrom(g * 7919 + n), level = (seat: Seat) => ((seat + g) % 2 ? 'easy' : 'normal')
        let s = start(engine, n, {}, 5000 + g).state
        while (!engine.result(s)) { const who = engine.active(s)[0]!; s = engine.reduce(s, who, engine.ai(engine.view!(s, who), who, level(who), rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
        const { winners } = engine.result(s)!
        for (let seat = 0; seat < n; seat++) { sat[level(seat)]++; if (winners.includes(seat)) won[level(seat)] += 1 / winners.length }
      }
      // 调参前普通的人均胜率只有轻松的 0.4–0.9 倍，现在是 1.4–2.1 倍
      expect(won.normal / sat.normal, `${n} 人`).toBeGreaterThan((won.easy / sat.easy) * 1.2)
      expect(winRate('easy', 'normal', n, 400), `${n} 人里单个轻松`).toBeLessThan(1 / n + 0.09)
    }
  })
  it('大师不会输给普通：5 到 8 人里单个大师混进一桌普通，胜率远高于平均', () => {
    for (let n = 5; n <= 8; n++) expect(winRate('hard', 'normal', n, 60), `${n} 人`).toBeGreaterThan(1.5 / n)
  })
  it('空手时不会回营；没有风险又没什么可捡时继续走', () => {
    const s = table(4, [trap('fire'), trap('snake'), trap('rock')], [], { hand: [0, 0, 0, 0] })
    for (const level of ['easy', 'normal', 'hard'] as Difficulty[]) expect(engine.ai(engine.view!(s, 0), 0, level, rngFrom(1))).toEqual({ type: 'go' })
  })
  it('大师单步远小于 300 毫秒', () => {
    const s = table(8, [gem(17, 1), trap('fire'), gem(13, 5), trap('snake'), relic(0)], [], { hand: Array(8).fill(3) }), at = performance.now()
    for (let i = 0; i < 5; i++) engine.ai(engine.view!(s, 0), 0, 'hard', rngFrom(i))
    expect((performance.now() - at) / 5).toBeLessThan(150)
  })
})
