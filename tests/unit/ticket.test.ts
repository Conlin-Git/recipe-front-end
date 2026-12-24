// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive } from 'vue'
import { setLively } from '../../src/design-system/lively'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEvent } from '../../src/games/core/types'
import { CITIES, COLORS, DECK, KINDS, LOCO, LONGEST_BONUS, MAP_H, MAP_W, otherEnd, PER_COLOR, POINTS, TICKETS, TOUCH, TRACKS } from '../../src/games/ticket/data'
import { engine } from '../../src/games/ticket/engine'
import { explain } from '../../src/games/ticket/explain'
import { labelAt, labelSize, labelText, nearest, SHAPES } from '../../src/games/ticket/geometry'
import { connected, longest, path } from '../../src/games/ticket/graph'
import game from '../../src/games/ticket/index'
import { claimReason, FLUSH, isMade, MARKET, ownedBy, payments, spend, sum, takeReason, TRAINS, type RailAction, type RailState } from '../../src/games/ticket/rules'
import View from '../../src/games/ticket/View.vue'
import { playToEnd, seats, start } from './helpers'

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

const CTX = { rand: 12345, now: 0 }
const RED = 0, BLUE = 1
const city = (name: string) => CITIES.findIndex((c) => c.name === name)
/** 两城之间的线路编号，双轨取第一条 */
const link = (a: string, b: string) => { const t = TRACKS.find((x) => (x.a === city(a) && x.b === city(b)) || (x.a === city(b) && x.b === city(a))); if (!t) throw new Error(`没有 ${a}–${b}`); return t.id }
const hand = (cards: Partial<Record<number, number>>) => Array.from({ length: KINDS }, (_, i) => cards[i] ?? 0)
type Draft = { -readonly [K in keyof RailState]: RailState[K] }
/** 开局选完票、轮到 0 号，再按需要改局面；张数字段自动对齐 */
function board(players: number, change: (s: Draft) => void = () => {}, options = {}): RailState {
  let s = start(engine, players, options).state
  for (const seat of engine.active(s)) s = engine.reduce(s, seat, { type: 'keep', tickets: s.players[seat]!.offer!.slice(0, 2) }, CTX).state
  const draft = JSON.parse(JSON.stringify(s)) as Draft
  draft.turn = 0
  change(draft)
  draft.deckLeft = draft.deck.length
  draft.pileLeft = draft.pile.length
  for (const p of draft.players) { p.cards = sum(p.hand!); p.ticketCount = p.tickets!.length; p.offerCount = p.offer?.length ?? 0 }
  return draft
}
const why = (s: RailState, action: unknown, seat = s.turn) => engine.validate(s, seat, action as RailAction, CTX)
function act(s: RailState, action: RailAction, seat = s.turn, rand = CTX.rand) { expect(why(s, action, seat)).toBeNull(); return engine.reduce(s, seat, action, { rand, now: 0 }) }
const go = (s: RailState, action: RailAction, seat = s.turn) => act(s, action, seat).state
/** 场上所有车厢牌的总数，任何时候都不该变 */
const cardsIn = (s: RailState) => s.deck.length + sum(s.discard) + s.market.filter((c) => c !== null).length + sum(s.players.map((p) => sum(p.hand!)))

describe('地图与数据', () => {
  it('24 城、42–50 条线路，长度 1–6，双轨成对', () => {
    expect(CITIES).toHaveLength(24)
    expect(new Set(CITIES.map((c) => c.name)).size).toBe(24)
    expect(new Set(CITIES.map((c) => c.short)).size).toBe(24)
    expect(TRACKS.length).toBeGreaterThanOrEqual(42)
    expect(TRACKS.length).toBeLessThanOrEqual(50)
    TRACKS.forEach((t, i) => {
      expect(t.id).toBe(i)
      expect(t.a).toBeGreaterThanOrEqual(0)
      expect(t.b).toBeGreaterThanOrEqual(0)
      expect(t.a).not.toBe(t.b)
      expect(t.len).toBeGreaterThanOrEqual(1)
      expect(t.len).toBeLessThanOrEqual(6)
      if (t.twin !== null) { const w = TRACKS[t.twin]!; expect([w.twin, w.a, w.b, w.len]).toEqual([t.id, t.a, t.b, t.len]) }
    })
    for (let len = 1; len <= 6; len++) expect(TRACKS.some((t) => t.len === len), `没有长度 ${len} 的线路`).toBe(true)
    expect(TRACKS.some((t) => t.color === null)).toBe(true)
    expect(TRACKS.some((t) => t.twin !== null)).toBe(true)
    // 除了双轨，两城之间不重复连线
    const pairs = TRACKS.filter((t) => t.twin === null || t.twin > t.id).map((t) => [t.a, t.b].sort((x, y) => x - y).join())
    expect(new Set(pairs).size).toBe(pairs.length)
  })
  it('全图连通，每城至少通两座城，拿掉任意一城或任意一段都不断开', () => {
    const reach = (skipCity: number, skip: Set<number>) => {
      const from = skipCity === 0 ? 1 : 0, seen = new Set([from]), stack = [from]
      while (stack.length) { const c = stack.pop()!; for (const t of TOUCH[c]!) { const v = otherEnd(TRACKS[t]!, c); if (!skip.has(t) && v !== skipCity && !seen.has(v)) { seen.add(v); stack.push(v) } } }
      return seen.size
    }
    expect(reach(-1, new Set())).toBe(24)
    CITIES.forEach((c, i) => {
      expect(new Set(TOUCH[i]!.map((t) => otherEnd(TRACKS[t]!, i))).size, c.name).toBeGreaterThanOrEqual(2)
      expect(reach(i, new Set()), `拿掉${c.name}`).toBe(23)
    })
    // 去掉任意一段仍连通，等价于任意两城都有两条不重合的路
    for (const t of TRACKS) expect(reach(-1, new Set([t.id, ...(t.twin === null ? [] : [t.twin])])), `拿掉线路 ${t.id}`).toBe(24)
  })
  it('五色总长接近，牌的张数对得上', () => {
    const totals = COLORS.map((c) => sum(TRACKS.filter((t) => t.color === c).map((t) => t.len)))
    expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(2)
    for (const c of COLORS) expect(DECK.filter((x) => x === c)).toHaveLength(PER_COLOR)
    expect(DECK).toHaveLength(114)
  })
  it('车票分值等于最短路长度，另有少量长线', () => {
    expect(TICKETS).toHaveLength(30)
    expect(new Set(TICKETS.map((t) => [t.a, t.b].sort((x, y) => x - y).join())).size).toBe(30)
    for (const t of TICKETS) {
      expect(path(t.a, t.b, (x) => TRACKS[x]!.len)!.cost, `车票 ${t.id}`).toBe(t.points)
      if (t.long) expect(t.points).toBeGreaterThanOrEqual(15)
      else expect(t.points).toBeLessThan(15)
    }
    expect(TICKETS.filter((t) => t.long)).toHaveLength(6)
  })
  it('槽位数等于长度；城市名在各种缩放下互不重叠、不出图；点哪条就是哪条', () => {
    SHAPES.forEach((s, id) => {
      expect(s.slots).toHaveLength(TRACKS[id]!.len)
      expect(nearest(s.mid.x, s.mid.y, 30)).toBe(id)
    })
    expect(nearest(20, 780, 30)).toBeNull()
    for (const scale of [0.13, 0.17, 0.2, 0.21, 0.24, 0.28, 0.3, 0.312, 0.335, 0.38, 0.6, 1]) {
      const { font, mode } = labelSize(scale)
      expect(font * scale, `缩放 ${scale}`).toBeGreaterThanOrEqual(11)
      const boxes = CITIES.map((c, i) => { const n = labelText(i, mode).length, p = labelAt(i, font, mode); return { name: c.name, l: p.x - (n * font) / 2, r: p.x + (n * font) / 2, t: p.y - font / 2, b: p.y + font / 2 } })
      for (const [i, a] of boxes.entries()) {
        if (mode === 'full') { expect(a.l, a.name).toBeGreaterThanOrEqual(-6); expect(a.r, a.name).toBeLessThanOrEqual(MAP_W + 6); expect(a.t, a.name).toBeGreaterThanOrEqual(-6); expect(a.b, a.name).toBeLessThanOrEqual(MAP_H + 10) }
        for (const b of boxes.slice(i + 1)) expect(Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0, `${a.name} 和 ${b.name} 重叠，缩放 ${scale}`).toBe(false)
      }
    }
  })
})

describe('开局', () => {
  it('每人 30 节车厢、4 张牌、3 张车票（一张长线），至少留 2 张，同时选', () => {
    for (const n of [2, 3, 4, 5]) {
      const { state } = start(engine, n)
      expect(engine.active(state)).toEqual(Array.from({ length: n }, (_, i) => i))
      expect(state.market.filter((c) => c !== null)).toHaveLength(MARKET)
      for (const p of state.players) { expect(p.trains).toBe(TRAINS); expect(p.cards).toBe(4); expect(p.offer).toHaveLength(3); expect(p.offer!.filter((t) => TICKETS[t]!.long)).toHaveLength(1) }
      expect(cardsIn(state)).toBe(DECK.length)
    }
    const { state } = start(engine, 3)
    const mine = state.players[1]!.offer!
    expect(why(state, { type: 'keep', tickets: [mine[0]] }, 1)).toContain('至少留下 2 张')
    expect(why(state, { type: 'deck' }, 1)).toContain('先决定')
    expect(why(state, { type: 'keep', tickets: [mine[0], mine[0]] }, 1)).not.toBeNull()
    expect(why(state, { type: 'keep', tickets: [mine[0], state.players[0]!.offer![0]] }, 1)).not.toBeNull()
    const next = go(state, { type: 'keep', tickets: mine.slice(0, 2) }, 1)
    expect(engine.active(next)).toEqual([0, 2])
    expect(why(next, { type: 'keep', tickets: mine.slice(0, 2) }, 1)).toContain('已经选好')
  })
  it('退回的普通票放到牌堆底，长线不再回到牌堆', () => {
    const { state } = start(engine, 2)
    const offer = state.players[0]!.offer!, long = offer.find((t) => TICKETS[t]!.long)!, short = offer.filter((t) => t !== long)
    const a = go(state, { type: 'keep', tickets: [long, short[0]!] }, 0)
    expect(a.pile[0]).toBe(short[1])
    expect(a.pile).toHaveLength(state.pile.length + 1)
    const b = go(state, { type: 'keep', tickets: short }, 0)
    expect(b.pile).toEqual(state.pile)
  })
  it('房规可以改车厢数，乱填按标准来', () => {
    expect(start(engine, 2, { trains: 20 }).state.players[0]!.trains).toBe(20)
    for (const bad of [-5, 3, 2.5, NaN, 'x', null]) expect(engine.init(seats(2), 1, { trains: bad as number }, 0).players[0]!.trains).toBe(TRAINS)
  })
})

describe('摸车厢牌', () => {
  it('普通牌摸两张才结束；拿走明牌马上补', () => {
    const s = board(2, (d) => { d.market = [RED, RED, BLUE, 2, 3] }), before = s.players[0]!.hand![RED]!
    const a = go(s, { type: 'take', slot: 0 })
    expect([a.phase, a.turn]).toEqual(['second', 0])
    expect(a.players[0]!.hand![RED]).toBe(before + 1)
    expect(a.market.filter((c) => c !== null)).toHaveLength(5)
    expect(why(a, { type: 'tickets' })).toContain('再摸一张')
    expect(why(a, { type: 'claim', track: 0, color: 3, locos: 0 })).toContain('再摸一张')
    const b = go(a, { type: 'deck' })
    expect([b.phase, b.turn]).toEqual(['turn', 1])
    expect(b.players[0]!.cards).toBe(s.players[0]!.cards + 2)
    expect(cardsIn(b)).toBe(cardsIn(s))
  })
  it('明牌机车算两张：第一张拿了就结束，不能作为第二张；牌堆摸到的不受限', () => {
    const s = board(2, (d) => { d.market = [LOCO, RED, BLUE, 2, 3]; d.deck = [...d.deck.filter((c) => c !== LOCO), RED, LOCO] })
    const one = go(s, { type: 'take', slot: 0 })
    expect([one.phase, one.turn]).toEqual(['turn', 1])
    const first = go(s, { type: 'deck' })
    expect(first.players[0]!.hand![LOCO]).toBe(s.players[0]!.hand![LOCO]! + 1)
    expect(first.phase).toBe('second')
    expect(why(first, { type: 'take', slot: 0 })).toContain('第二张不能拿')
    expect(why(first, { type: 'take', slot: 1 })).toBeNull()
  })
  it('明牌出现三张机车就全部弃掉重翻', () => {
    const s = board(2, (d) => { d.market = [LOCO, LOCO, RED, BLUE, 2]; d.deck = [...Array(20).fill(BLUE), RED, RED, RED, RED, RED, LOCO] })
    const { state, events } = act(s, { type: 'take', slot: 2 })
    expect(events.filter((e) => e.type === 'flush')).toHaveLength(1)
    expect(state.market).toEqual([RED, RED, RED, RED, RED])
    expect(state.discard[LOCO]).toBe(s.discard[LOCO]! + 3)
    expect(state.market.filter((c) => c === LOCO).length).toBeLessThan(FLUSH)
    expect(cardsIn(state)).toBe(cardsIn(s))
  })
  it('普通牌不够时不重翻也不死循环', () => {
    // 剩下的几乎全是机车：怎么翻都有三张
    const s = board(2, (d) => { d.market = [LOCO, LOCO, RED, BLUE, LOCO]; d.deck = Array(6).fill(LOCO); d.discard = hand({}); d.players[0]!.hand = hand({}); d.players[1]!.hand = hand({ 2: 5 }) })
    const { state, events } = act(s, { type: 'take', slot: 2 })
    expect(events.some((e) => e.type === 'flush')).toBe(false)
    expect(state.market.filter((c) => c === LOCO)).toHaveLength(4)
    // 普通牌刚好够三张：能停下来，牌一张不少
    const tight = board(2, (d) => { d.market = [LOCO, LOCO, RED, RED, RED]; d.deck = [LOCO]; d.discard = hand({ [LOCO]: 6, [BLUE]: 1 }) })
    for (let rand = 0; rand < 60; rand++) { const r = act(tight, { type: 'take', slot: 2 }, 0, rand).state; expect(cardsIn(r)).toBe(cardsIn(tight)) }
  })
  it('牌堆空了洗回弃牌；全空时摸一张就结束', () => {
    const s = board(2, (d) => { d.deck = []; d.discard = hand({ [RED]: 4, [BLUE]: 3 }); d.market = [2, 2, 2, 3, 3] })
    const { state, events } = act(s, { type: 'deck' })
    expect(events[0]).toEqual({ type: 'shuffle', count: 7 })
    expect(sum(state.discard)).toBe(0)
    expect(state.deck).toHaveLength(6)
    const dry = board(2, (d) => { d.deck = []; d.discard = hand({}); d.market = [RED, null, null, LOCO, null] })
    expect(why(dry, { type: 'deck' })).toContain('空了')
    expect(why(dry, { type: 'take', slot: 1 })).toContain('没有牌')
    // 剩下的明牌只有机车，不能当第二张：直接轮到下一位
    const after = go(dry, { type: 'take', slot: 0 })
    expect([after.phase, after.turn]).toEqual(['turn', 1])
  })
})

describe('占铁路', () => {
  it('付费组合：和逐一枚举的结果完全一致，多一种少一种都不行', () => {
    const rng = rngFrom(7)
    for (let round = 0; round < 120; round++) {
      const cards = Array.from({ length: KINDS }, () => Math.floor(rng() * 5)), track = Math.floor(rng() * TRACKS.length), { len, color } = TRACKS[track]!
      const s = board(4, (d) => { d.players[0]!.hand = cards })
      for (let locos = 0; locos <= len; locos++) for (const c of [null, ...COLORS]) {
        const plain = len - locos
        const legal = locos <= cards[LOCO]! && (plain === 0 ? c === null : c !== null && (color === null || c === color) && cards[c]! >= plain)
        expect(why(s, { type: 'claim', track, color: c, locos }) === null, `线路 ${track} 颜色 ${c} 机车 ${locos} 手牌 ${cards}`).toBe(legal)
        expect(payments(cards, track).some((p) => p.color === c && p.locos === locos)).toBe(legal)
      }
    }
  })
  it('彩色线路只收本色，灰色不能混色；不够时说清楚差几张', () => {
    const red = link('敦煌', '兰州'), grey = link('青岛', '南京')
    const s = board(4, (d) => { d.players[0]!.hand = hand({ [RED]: 3, [BLUE]: 4, 2: 1, 3: 1 }) })
    expect(why(s, { type: 'claim', track: red, color: BLUE, locos: 0 })).toContain('颜色')
    expect(claimReason(s, 0, red)).toBe('要 4 张红色车厢，还差 1 张红色或彩虹机车')
    expect(why(s, { type: 'claim', track: grey, color: RED, locos: 0 })).toBeNull()
    expect(why(s, { type: 'claim', track: grey, color: 2, locos: 0 })).toContain('不够')
    const poor = board(4, (d) => { d.players[0]!.hand = hand({ 2: 1, 3: 1 }) })
    expect(claimReason(poor, 0, grey)).toContain('还差 1 张')
  })
  it('打出的牌进弃牌堆、扣车厢、立即得分；计分表 1/2/4/7/10/15', () => {
    expect(POINTS.slice(1)).toEqual([1, 2, 4, 7, 10, 15])
    for (let len = 1; len <= 6; len++) {
      const t = TRACKS.find((x) => x.len === len)!, color = t.color ?? RED
      const s = board(4, (d) => { d.players[0]!.hand = hand({ [color]: 6, [LOCO]: 2 }) })
      const r = go(s, { type: 'claim', track: t.id, color: len === 1 ? null : color, locos: 1 })
      expect(r.owner[t.id]).toBe(0)
      expect(r.players[0]!.trains).toBe(TRAINS - len)
      expect(r.players[0]!.score).toBe([1, 2, 4, 7, 10, 15][len - 1])
      expect(engine.score!(r, 0)).toBe(r.players[0]!.score)
      expect(r.players[0]!.hand![LOCO]).toBe(1)
      expect(r.players[0]!.hand![color]).toBe(6 - (len - 1))
      expect(sum(r.discard)).toBe(sum(s.discard) + len)
      expect(r.turn).toBe(1)
      expect(spend(t.id, { color: len === 1 ? null : color, locos: 1 })[LOCO]).toBe(1)
    }
  })
  it('已被占的不能再占；车厢不够不能占', () => {
    const t = link('敦煌', '兰州'), s = board(3, (d) => { d.players[0]!.hand = hand({ [RED]: 8 }); d.owner[t] = 1 })
    expect(why(s, { type: 'claim', track: t, color: RED, locos: 0 })).toContain('已经被')
    expect(why(s, { type: 'claim', track: t, color: RED, locos: 0 })).not.toContain('@')
    const mine = board(3, (d) => { d.players[0]!.hand = hand({ [RED]: 8 }); d.owner[t] = 0 })
    expect(why(mine, { type: 'claim', track: t, color: RED, locos: 0 })).toContain('已经是你的')
    const short = board(3, (d) => { d.players[0]!.hand = hand({ [RED]: 8 }); d.players[0]!.trains = 3 })
    expect(why(short, { type: 'claim', track: t, color: RED, locos: 0 })).toContain('只剩 3 节')
  })
  it('双轨：2–3 人只能用一条，4–5 人两条都行，同一人永远不能占两条', () => {
    const one = link('包头', '北京'), two = TRACKS[one]!.twin!
    for (const n of [2, 3, 4, 5]) {
      const pay = (id: number): RailAction => ({ type: 'claim', track: id, color: TRACKS[id]!.color!, locos: 0 })
      const s = board(n, (d) => { for (const p of d.players) p.hand = hand({ 0: 6, 1: 6, 2: 6, 3: 6, 4: 6 }) })
      const taken = go(s, pay(one))
      expect(why(taken, pay(two), 1) === null, `${n} 人`).toBe(n >= 4)
      const own = board(n, (d) => { d.players[0]!.hand = hand({ 0: 6, 4: 6 }); d.owner[one] = 0 })
      expect(why(own, pay(two))).toContain('不能两条都要')
    }
  })
})

describe('车票', () => {
  it('抽 3 张至少留 1 张，其余放牌堆底；不足 3 张有几张抽几张', () => {
    const s = board(2), top = s.pile.slice(-3)
    const a = go(s, { type: 'tickets' })
    expect([a.phase, a.turn]).toEqual(['tickets', 0])
    expect(a.players[0]!.offer).toEqual(top)
    expect(why(a, { type: 'keep', tickets: [] })).toContain('至少留下 1 张')
    expect(why(a, { type: 'deck' })).toContain('先决定')
    const b = go(a, { type: 'keep', tickets: [top[1]!] })
    expect(b.pile.slice(0, 2)).toEqual([top[0], top[2]])
    expect(b.pileLeft).toBe(s.pileLeft - 1)
    expect(b.players[0]!.tickets!.at(-1)).toBe(top[1])
    expect(b.turn).toBe(1)
    for (const left of [1, 2]) {
      const few = go(board(2, (d) => { d.pile = d.pile.slice(0, left) }), { type: 'tickets' })
      expect(few.players[0]!.offerCount).toBe(left)
      expect(few.pileLeft).toBe(0)
      expect(go(few, { type: 'keep', tickets: few.players[0]!.offer!.slice(0, 1) }).pileLeft).toBe(left - 1)
    }
    expect(why(board(2, (d) => { d.pile = [] }), { type: 'tickets' })).toContain('抽完')
  })
  it('完成判定：只认自己的线路，绕路也算；抽到时已经连上的也算', () => {
    const ticket = TICKETS.find((t) => t.a === city('北京') && t.b === city('兰州'))!
    const way = [link('北京', '包头'), link('包头', '银川'), link('银川', '兰州')]
    const s = board(4, (d) => { d.players[0]!.tickets = [ticket.id]; for (const t of way.slice(0, 2)) d.owner[t] = 0; d.players[0]!.hand = hand({ [RED]: 3 }) })
    expect(isMade(s, 0, ticket.id)).toBe(false)
    const other = board(4, (d) => { d.owner = [...s.owner]; d.owner[way[2]!] = 1 })
    expect(isMade(other, 0, ticket.id)).toBe(false)
    const { state, events } = act(s, { type: 'claim', track: way[2]!, color: RED, locos: 0 })
    expect(isMade(state, 0, ticket.id)).toBe(true)
    expect(events).toContainEqual({ type: 'made', seat: 0, ticket: ticket.id })
    const late = board(4, (d) => { for (const t of way) d.owner[t] = 0; d.pile = [ticket.id] })
    const kept = act(go(late, { type: 'tickets' }), { type: 'keep', tickets: [ticket.id] })
    expect(kept.events).toContainEqual({ type: 'made', seat: 0, ticket: ticket.id })
  })
})

describe('最长路', () => {
  /** 暴力法：枚举所有「每段只走一次」的走法，不做任何剪枝 */
  function brute(tracks: number[]): number {
    let best = 0
    const walk = (c: number, used: number, length: number) => { best = Math.max(best, length); tracks.forEach((t, i) => { const x = TRACKS[t]!; if (!(used & (1 << i)) && (x.a === c || x.b === c)) walk(otherEnd(x, c), used | (1 << i), length + x.len) }) }
    CITIES.forEach((_, c) => walk(c, 0, 0))
    return best
  }
  const of = (...pairs: Array<[string, string]>) => pairs.map(([a, b]) => link(a, b))
  it('手工例子：直线、分叉、环、环带尾巴、断开、重复经过城市', () => {
    expect(longest([])).toEqual({ length: 0, tracks: [] })
    const line = of(['兰州', '西安'], ['西安', '郑州'], ['郑州', '武汉'])
    expect(longest(line).length).toBe(2 + 2 + 3)
    // 西安分叉：三条腿只能走两条，取最长的两条（4 + 5）
    expect(longest(of(['兰州', '西安'], ['西安', '银川'], ['西安', '重庆'])).length).toBe(9)
    // 环：兰州–银川–西安–兰州，可以整圈走完
    const ring = of(['兰州', '银川'], ['银川', '西安'], ['西安', '兰州'])
    expect(longest(ring).length).toBe(3 + 4 + 2)
    // 环加尾巴：绕完一圈再走出去，西安经过两次
    expect(longest([...ring, link('西安', '郑州')]).length).toBe(11)
    // 环上两条尾巴接在同一座城：进来、绕一圈、出去，全部走到
    expect(longest([...ring, link('西安', '郑州'), link('西安', '重庆')]).length).toBe(16)
    // 不相连的两块不能相加
    expect(longest([...line, link('哈尔滨', '沈阳')]).length).toBe(7)
  })
  it('和暴力法对拍，返回的路线能一笔走完', () => {
    const rng = rngFrom(99)
    for (let round = 0; round < 150; round++) {
      // 从一座城往外长，保证有环有分叉
      const near = new Set([Math.floor(rng() * CITIES.length)]), own = new Set<number>()
      for (let i = 0; i < 9; i++) { const c = [...near][Math.floor(rng() * near.size)]!, t = TOUCH[c]![Math.floor(rng() * TOUCH[c]!.length)]!; own.add(t); near.add(otherEnd(TRACKS[t]!, c)) }
      const list = [...own], got = longest(list)
      expect(got.length).toBe(brute(list))
      expect(new Set(got.tracks).size).toBe(got.tracks.length)
      expect(sum(got.tracks.map((t) => TRACKS[t]!.len))).toBe(got.length)
      const ends = (from: number) => { let c = from; for (const t of got.tracks) { const x = TRACKS[t]!; if (x.a !== c && x.b !== c) return false; c = otherEnd(x, c) } return true }
      const head = TRACKS[got.tracks[0]!]!
      expect(ends(head.a) || ends(head.b)).toBe(true)
    }
  })
})

describe('收尾与计分', () => {
  const one = link('武汉', '长沙')
  it('有人剩 2 节或更少时，包括他在内每人恰好再走一回合', () => {
    for (const n of [2, 3, 4, 5]) for (const by of [0, n - 1]) {
      let s = board(n, (d) => { d.turn = by; d.players[by]!.trains = 3; d.players[by]!.hand = hand({ [RED]: 3 }) })
      const r = act(s, { type: 'claim', track: one, color: RED, locos: 0 })
      s = r.state
      expect(r.events.some((e) => e.type === 'last')).toBe(true)
      expect([s.lastTurns, s.lastBy]).toEqual([n, by])
      const count = Array<number>(n).fill(0)
      while (!engine.result(s)) { const seat = s.turn; count[seat]!++; s = go(go(s, { type: 'deck' }), { type: 'deck' }) }
      expect(count).toEqual(Array(n).fill(1))
      expect(engine.active(s)).toEqual([])
    }
    // 剩 3 节不触发
    const calm = go(board(2, (d) => { d.players[0]!.trains = 4; d.players[0]!.hand = hand({ [RED]: 3 }) }), { type: 'claim', track: one, color: RED, locos: 0 })
    expect(calm.lastTurns).toBeNull()
  })
  it('终局：完成加分、没完成扣分、最长路并列都得 10 分，四项相加等于总分', () => {
    const near = TICKETS.find((t) => t.a === city('青岛') && t.b === city('厦门'))!, far = TICKETS.find((t) => t.points === 20)!
    const mine = [link('青岛', '南京'), link('南京', '上海'), link('上海', '厦门')], theirs = [link('乌鲁木齐', '库尔勒'), link('格尔木', '库尔勒').valueOf()]
    let s = board(2, (d) => {
      d.players[0]!.tickets = [near.id, far.id]; d.players[1]!.tickets = [far.id]
      for (const t of mine) d.owner[t] = 0
      d.owner[theirs[0]!] = 1; d.owner[link('银川', '包头')] = 1; d.owner[link('银川', '兰州')] = 1
      d.players[0]!.score = 7; d.players[1]!.score = 12; d.lastTurns = 1; d.lastBy = 0
    })
    s = go(go(s, { type: 'deck' }), { type: 'deck' })
    // 我：2+1+3=6；对手：银川两段 3+3=6，另一块 3 节不算
    expect(s.tally!.map((t) => t.longest)).toEqual([6, 6])
    expect(s.tally![0]).toMatchObject({ rail: 7, gained: 6, lost: -20, bonus: LONGEST_BONUS, total: 3, made: [near.id] })
    expect(s.tally![1]).toMatchObject({ rail: 12, gained: 0, lost: -20, bonus: LONGEST_BONUS, total: 2, made: [] })
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [3, 2] })
    expect(engine.score!(s, 0)).toBe(3)
  })
  it('同分比完成票数，再比最长路，还相同就并列', () => {
    const base = board(2), row = (total: number, made: number[], long: number) => ({ rail: 0, gained: 0, lost: 0, bonus: 0, total, made, longest: long, trail: [] })
    const over = (a: ReturnType<typeof row>, b: ReturnType<typeof row>) => engine.result({ ...base, phase: 'over', tally: [a, b] })!
    expect(over(row(50, [1], 9), row(50, [1, 2], 5)).winners).toEqual([1])
    expect(over(row(50, [1], 9), row(50, [2], 5)).winners).toEqual([0])
    expect(over(row(50, [1], 9), row(50, [2], 9)).winners).toEqual([0, 1])
    expect(over(row(51, [], 1), row(50, [2], 9)).winners).toEqual([0])
  })
  it('什么都做不了才能跳过；所有人连着跳过就结束', () => {
    const empty = (d: Draft) => { d.deck = []; d.discard = hand({}); d.market = [null, null, null, null, null]; d.pile = []; for (const p of d.players) p.hand = hand({}) }
    let s = board(3, empty)
    expect(why(board(3), { type: 'pass' })).toContain('不能跳过')
    expect(why(board(3, (d) => { empty(d); d.pile = [0] }), { type: 'pass' })).toContain('车票')
    expect(why(board(3, (d) => { empty(d); d.players[0]!.hand = hand({ [RED]: 1 }) }), { type: 'pass' })).toContain('还能占')
    for (const seat of [0, 1, 2]) { expect(s.turn).toBe(seat); expect(engine.ai(engine.view!(s, seat), seat, 'hard', rngFrom(1))).toEqual({ type: 'pass' }); s = go(s, { type: 'pass' }) }
    expect(engine.result(s)).not.toBeNull()
    // 中间有人能走，跳过计数清零
    let t = board(3, (d) => { empty(d); d.players[1]!.hand = hand({ [RED]: 1 }) })
    t = go(t, { type: 'pass' })
    t = go(t, { type: 'claim', track: one, color: RED, locos: 0 })
    expect(t.passes).toBe(0)
    expect(engine.result(t)).toBeNull()
  })
  it('一直囤牌也会结束：没人占线路时牌和票总会用完', () => {
    let s = board(2), steps = 0
    while (!engine.result(s)) {
      expect(++steps).toBeLessThan(600)
      const slot = s.market.findIndex((_, i) => !takeReason(s, i))
      if (s.phase === 'tickets') s = go(s, { type: 'keep', tickets: s.players[s.turn]!.offer!.slice(0, 1) })
      else if (s.deckLeft + sum(s.discard)) s = go(s, { type: 'deck' })
      else if (slot >= 0) s = go(s, { type: 'take', slot })
      else if (s.pileLeft) s = go(s, { type: 'tickets' })
      else { const a = engine.ai(engine.view!(s, s.turn), s.turn, 'normal', rngFrom(steps)); s = go(s, a) }
    }
  })
})

describe('隐藏信息', () => {
  const LEVELS: Difficulty[] = ['normal', 'hard']
  it('对每个座位和观战者：别人的手牌、车票、牌堆都不出现，事件也不泄露', () => {
    for (const n of [2, 4]) {
      const rng = rngFrom(n)
      let s = start(engine, n, {}, n + 3).state
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, a = engine.ai(engine.view!(s, seat), seat, LEVELS[seat % 2]!, rng), r = engine.reduce(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 })
        s = r.state
        for (const who of [null, ...s.players.map((_, i) => i)]) {
          const v = engine.view!(s, who)
          expect(v.deck).toEqual([])
          expect(v.pile).toEqual([])
          expect(v.deckLeft).toBe(s.deck.length)
          expect(v.pileLeft).toBe(s.pile.length)
          v.players.forEach((p, i) => {
            if (i === who) { expect(p).toEqual(s.players[i]); return }
            expect([p.hand, p.offer]).toEqual([null, null])
            if (!s.tally) expect(p.tickets).toBeNull()
            expect([p.cards, p.ticketCount]).toEqual([sum(s.players[i]!.hand!), s.players[i]!.tickets!.length])
          })
          const seen = engine.viewEvents!(r.events as GameEvent[], who, s)
          for (const e of seen) {
            if (e.seat === who) continue
            if (e.type === 'draw') expect(e.card).toBeNull()
            if (e.type === 'offer' || e.type === 'keep') expect(e.tickets).toBeNull()
            expect(e.type).not.toBe('made')
          }
          expect(JSON.stringify([v, seen])).not.toContain('undefined')
        }
      }
    }
  })
  it('公开记录只包含从明牌拿走的牌，绝不包含牌堆摸到的', () => {
    const s = board(2, (d) => { d.market = [RED, BLUE, 2, 3, 4]; d.deck.push(BLUE, BLUE) })
    const a = go(go(s, { type: 'take', slot: 0 }), { type: 'deck' })
    expect(a.players[0]!.seen).toEqual(hand({ [RED]: 1 }))
  })
})

describe('健壮性', () => {
  it('畸形动作都给出中文原因，不抛错', () => {
    const states = [start(engine, 3).state, board(3), go(board(3), { type: 'deck' }), go(board(3), { type: 'tickets' })]
    const odd = [undefined, null, 0, 'deck', [], {}, { type: null }, { type: 'x' }, { type: 'take' }, { type: 'take', slot: -1 }, { type: 'take', slot: 5 }, { type: 'take', slot: 1.5 }, { type: 'take', slot: '1' }, { type: 'claim' }, { type: 'claim', track: 999, color: 0, locos: 0 },
      { type: 'claim', track: 1.2, color: 0, locos: 0 }, { type: 'claim', track: 0, color: 'red', locos: 0 }, { type: 'claim', track: 0, color: 3, locos: -1 }, { type: 'claim', track: 0, color: 3, locos: 99 }, { type: 'claim', track: 0, color: LOCO, locos: 0 }, { type: 'claim', track: 0, locos: 3 }, { type: 'claim', track: 0, color: 3, locos: NaN },
      { type: 'keep' }, { type: 'keep', tickets: null }, { type: 'keep', tickets: 'ab' }, { type: 'keep', tickets: [null, undefined] }, { type: 'keep', tickets: [1.5, 99] }, { type: 'keep', tickets: {} }, { type: 'pass', extra: 1 }]
    for (const s of states) for (const a of odd) for (const seat of [0, s.turn]) expect(why(s, a, seat), JSON.stringify(a)).toMatch(/[\u4e00-\u9fa5]/)
    for (const seat of [-1, 9, 1.5, null]) expect(why(board(3), { type: 'deck' }, seat as number)).toBeTruthy()
    expect(why(board(3), { type: 'deck' }, 1)).toContain('还没轮到你')
  })
})

describe('自对弈', () => {
  const words = (state: RailState, seat: number, a: RailAction) => {
    for (const s of [state, engine.view!(state, seat), engine.view!(state, null)]) {
      const e = explain(s, seat, a), text = `${e.text}${e.why}${e.targets!.join()}`
      expect(text).not.toMatch(/undefined|NaN|null/)
      expect(e.targets!.length).toBeGreaterThan(0)
    }
  }
  for (const n of [2, 3, 4, 5]) it(`${n} 人局三档都能打完，牌数守恒，解说和明细正确`, () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      let before: RailState | null = null
      const finals = playToEnd(engine, n, {
        seeds: 2, seedFrom: n * 10, difficulty, maxSteps: 700,
        check: (s, a) => {
          expect(cardsIn(s)).toBe(DECK.length)
          expect(s.players.every((p, i) => p.trains === TRAINS - sum(ownedBy(s, i).map((t) => TRACKS[t]!.len)))).toBe(true)
          if (before && before.turns <= s.turns && before.phase !== 'setup' && !engine.validate(before, before.turn, a, CTX)) words(before, before.turn, a)
          before = s
        },
      })
      for (const s of finals) {
        const { breakdown } = game.summarize(s), scores = engine.result(s)!.scores!
        scores.forEach((score, seat) => expect(sum(breakdown.filter((r) => !r.plain).map((r) => r.values[seat]!))).toBe(score))
        s.tally!.forEach((t, seat) => { for (const id of s.players[seat]!.tickets!) expect(t.made.includes(id)).toBe(connected(ownedBy(s, seat), TICKETS[id]!.a, TICKETS[id]!.b)) })
      }
    }
  })
  /** 一位主角对其余同档对手，轮换座位；固定种子，不会偶发失败 */
  function duel(hero: Difficulty, foe: Difficulty, players: number, games: number) {
    let wins = 0, slow = 0
    for (let g = 0; g < games; g++) {
      const me = g % players, rng = rngFrom(g * 977 + 5)
      let s = engine.init(seats(players), g + 300, engine.defaultOptions, 0)
      while (!engine.result(s)) {
        const seat = engine.active(s)[0]!, from = performance.now()
        const a = engine.ai(engine.view!(s, seat), seat, seat === me ? hero : foe, rng)
        if (seat === me && g) slow = Math.max(slow, performance.now() - from)
        s = engine.reduce(s, seat, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(me)) wins += 1 / winners.length
    }
    return { rate: wins / games, slow }
  }
  it('大师明显强于轻松，也强于普通；单步够快', () => {
    const a = duel('hard', 'easy', 2, 24), b = duel('hard', 'easy', 4, 16), c = duel('hard', 'normal', 2, 30), d = duel('normal', 'easy', 2, 20)
    expect(a.rate).toBeGreaterThan(0.7)
    expect(b.rate).toBeGreaterThan(0.45)
    expect(c.rate).toBeGreaterThan(0.52)
    expect(d.rate).toBeGreaterThan(0.65)
    expect(Math.max(a.slow, b.slow, c.slow)).toBeLessThan(300)
  })
})

/** 把界面摆出来，正等着别人走；改 s 就换成别的时候 */
function bench(state: RailState, over: object = {}) {
  const s = shallowReactive({ mode: 'local', state, players: state.players.map((_, seat) => ({ seat, id: `p${seat}`, name: `P${seat}`, kind: seat ? 'ai' : 'human', connected: true, avatar: null })), mySeat: 0, active: [1], isMyTurn: false, busy: false, result: null as object | null, dispatch() {}, onEvents: () => () => {}, ...over })
  const app = createApp({ render: () => h(View, { session: s as never, conn: null }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  return { s, count: async (selector: string) => { await nextTick(); return document.querySelectorAll(selector).length }, close: () => { app.unmount(); document.body.replaceChildren() } }
}
describe('等别人走的时候', () => {
  const rails = (own: number[]): RailState => { const s = structuredClone(start(engine, 3).state); s.phase = 'play'; s.turn = 1; own.forEach((id) => { s.owner[id] = 1 }); return s }
  it('最长的那列车冒一缕烟，停在车头上；轮到自己、结束、复盘、安静档都没有烟', async () => {
    const long = TRACKS.reduce((a, b) => (b.len > a.len ? b : a)), short = TRACKS.find((t) => t.len === 1 || t.len === 2)!
    const t = bench(rails([short.id, long.id]))
    expect(await t.count('.puff')).toBe(3)
    const at = document.querySelector('.smoke')!.getAttribute('transform')!, ends = [SHAPES[long.id]!.slots[0]!, SHAPES[long.id]!.slots.at(-1)!].sort((a, b) => a.y - b.y)
    expect(at).toContain(`translate(${ends[0]!.x} ${ends[0]!.y - 11})`)
    for (const [name, on, off] of [
      ['轮到自己', () => { t.s.isMyTurn = true }, () => { t.s.isMyTurn = false }],
      ['对局结束', () => { t.s.result = { winners: [0] } }, () => { t.s.result = null }],
      ['复盘', () => { t.s.mode = 'replay' }, () => { t.s.mode = 'local' }],
      ['安静档', () => setLively('quiet'), () => setLively('normal')],
    ] as const) {
      on(); expect(await t.count('.puff'), name).toBe(0)
      off(); expect(await t.count('.puff'), `${name}之后`).toBe(3)
    }
    t.close()
  })
  it('还没人铺轨：什么都不动', async () => {
    const t = bench(rails([]))
    expect(await t.count('.smoke')).toBe(0)
    t.close()
  })
})
