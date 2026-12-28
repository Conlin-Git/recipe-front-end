/** 新桌游与麻将的裁判和 AI：公开信息已经排除的走法不再走，换轮、换局时说清楚发生了什么。 */
import { describe, expect, it } from 'vitest'
import { engine as guandan, type State as Guandan } from '../../src/games/guandan/engine'
import { label, rank } from '../../src/games/guandan/cards'
import guandanGame from '../../src/games/guandan'
import { engine as lanterns } from '../../src/games/lanterns/engine'
import { pattern } from '../../src/games/mahjong/rules'
import { normalize, type RoomOptions } from '../../src/games/mahjong/settings'
import { engine as relay, kind, type State as Relay } from '../../src/games/relay/engine'
import { rngFrom } from '../../src/games/core/rng'
import type { Move } from '../../src/games/shared/round'
import tidebagGame from '../../src/games/tidebag'
import { engine as tidebag, FREEZE, THREE } from '../../src/games/tidebag/engine'
import { playToEnd, seats, start } from './helpers'

const ctx = { rand: 7, now: 1 }

describe('炸弹克星的 AI', () => {
  it('右边紧挨着的 5 已经公开，大师就不会再拿 8 去配它左边那根', () => {
    const s = start(relay, 2, { mission: 1 }).state
    const wire = (owner: number, value: number, known = false) => ({ owner, rack: owner, value, known, cut: false })
    // 1 号那架写着 4 ? 5 ? 12：第一个问号只能是 4 或 5，第二个才可能是 8
    s.wires = [wire(0, 80), wire(0, 80), wire(1, 40, true), wire(1, 40), wire(1, 50, true), wire(1, 80), wire(1, 120, true)]
    Object.assign(s, { marking: false, detector: [false, false], tools: [] })
    for (let k = 0; k < 8; k++) {
      const a = relay.ai(relay.view!(s, 0), 0, 'hard', rngFrom(k))
      expect([a.type, Math.floor(a.at / 100) % 100]).toEqual(['cut', 5])
    }
  })
  it('整局自对弈里，没有一次单探测违反这一架已经公开的顺序', () => {
    let guesses = 0
    for (const n of [2, 4]) for (let seed = 1; seed <= 25; seed++) {
      let s = start(relay, n, { mission: 1 }, seed).state
      const rng = rngFrom(seed)
      while (!relay.result(s)) {
        const p = relay.active(s)[0]!, a = relay.ai(relay.view!(s, p), p, 'hard', rng)
        if (a.type === 'cut' && a.at % 100 === 0) {
          const v = s.wires[Math.floor(a.at / 10000)]!.value, j = Math.floor(a.at / 100) % 100, t = s.wires[j]!
          const shown = s.wires.map((w, i) => ({ ...w, i })).filter(w => w.rack === t.rack && (w.cut || w.known))
          if (!t.known) {
            guesses++
            expect(v).toBeGreaterThanOrEqual(shown.filter(w => w.i < j).at(-1)?.value ?? 0)
            expect(v).toBeLessThanOrEqual(shown.find(w => w.i > j)?.value ?? 999)
          }
        }
        s = relay.reduce(s, p, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    expect(guesses).toBeGreaterThan(100)
  })
})

describe('合作局里的轻松档队友', () => {
  it('炸弹克星：不拿不符的线去配已经公开的号码；只剩这种走法时仍然走得动', () => {
    const wrong = (s: Relay, a: Move) => {
      const t = s.wires[Math.floor(a.at / 100) % 100]!
      return a.type === 'cut' && a.at % 100 === 0 && t.known && kind(t.value) !== kind(s.wires[Math.floor(a.at / 10000)]!.value)
    }
    let cuts = 0
    for (let seed = 1; seed <= 40; seed++) {
      let s = start(relay, 4, {}, seed).state
      const rng = rngFrom(seed)
      while (!relay.result(s)) {
        const p = relay.active(s)[0]!, a = relay.ai(relay.view!(s, p), p, 'easy', rng)
        if (a.type === 'cut') cuts++
        expect(wrong(s, a), `种子 ${seed}`).toBe(false)
        s = relay.reduce(s, p, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    expect(cuts).toBeGreaterThan(50)
    const s = start(relay, 2, {}).state
    Object.assign(s, { marking: false, detector: [false, false], tools: [] })
    s.wires = [[0, 20], [0, 30], [1, 40], [1, 50]].map(([owner, value]) => ({ owner: owner!, rack: owner!, value: value!, known: owner === 1, cut: false }))
    const a = relay.ai(relay.view!(s, 0), 0, 'easy', rngFrom(3))
    expect(relay.validate(s, 0, a, ctx)).toBeNull()
  })
  it('灯会密语：标明或推得出来的灯送对楼，不花力气的错不犯', () => {
    let known = 0
    for (let seed = 1; seed <= 60; seed++) {
      let s = start(lanterns, 3, seed % 2 ? {} : { extVersion: 1, xTwinNote: true, xWishBonus: 2 }, seed).state
      const rng = rngFrom(seed)
      while (!lanterns.result(s)) {
        const p = s.turn, a = lanterns.ai(lanterns.view!(s, p), p, 'easy', rng)
        if (a.type === 'light' || a.type === 'bonus') {
          const notes = s.notes[p]!, mark = notes[Math.floor(a.at / 3)]!
          const can = mark >= 0 ? [mark] : [0, 1, 2].filter(x => !notes.includes(x))
          if (can.length === 1) known++
          expect(can, `种子 ${seed}`).toContain(a.at % 3)
        }
        s = lanterns.reduce(s, p, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
    }
    expect(known).toBeGreaterThan(20)
  })
  it('出手照旧合法，各种人数和扩展玩法都能打到底', () => {
    for (const n of [2, 5]) {
      playToEnd(relay, n, { difficulty: 'easy', options: { mission: 3, extVersion: 1, xDoubleReport: true, xPriorityRow: true } })
      playToEnd(lanterns, n, { difficulty: 'easy', options: { extVersion: 1, xTwinNote: true, xWishBonus: 1 } })
    }
  })
})

describe('7 连翻换轮', () => {
  function table() {
    const { state: s } = start(tidebag, 3)
    Object.assign(s, { dealing: 0, cursor: 0, turn: 0, lap: 2, rows: [[2], [6], [7]], status: ['', '停牌', '停牌'], effects: [], trash: [], scores: [0, 0, 0] })
    return s
  }
  it('发完下一轮的牌，桌上仍写着上一轮的结算；没人动手之前 AI 也等一等', () => {
    const s = table()
    s.pile = [3, 4, 5, 2]
    const next = tidebag.reduce(s, 0, { type: 'hit', at: 0 }, ctx).state
    expect(next.lap).toBe(3)
    expect(next.rows.map(r => r.length)).toEqual([1, 1, 1])
    expect(next.news).toBe('第 2 轮结算 · 最高 7 分')
    const wait = tidebagGame.aiDelay!(next)
    expect(wait).toBeGreaterThanOrEqual(1500)
    const later = tidebag.reduce({ ...next, pile: [9] }, next.turn, { type: 'hit', at: 0 }, ctx).state
    expect(later.news).toContain('翻出 9')
    expect(tidebagGame.aiDelay!(later)).toBeLessThan(wait)
  })
  it.each([[FREEZE, '冻结'], [THREE, '连翻三张']])('新一轮第一张就是指向牌（%i）时也看得到', card => {
    const s = table()
    s.pile = [3, 4, card, 2]
    const next = tidebag.reduce(s, 0, { type: 'hit', at: 0 }, ctx).state
    expect(next.effects).toHaveLength(1)
    expect(next.news).toContain('第 2 轮结算')
  })
  it('集齐七张、并列加赛都说出来；整场结束的原因不变', () => {
    const s = table()
    s.rows[0] = [0, 1, 2, 3, 4, 5]
    s.pile = [10, 11, 12, 6]
    expect(tidebag.reduce(s, 0, { type: 'hit', at: 0 }, ctx).state.news).toContain('1 号集齐七张！')
    const tie = table()
    tie.scores = [0, 200, 199]
    tie.pile = [3, 4, 5, 2]
    expect(tidebag.reduce({ ...tie, rows: [[2], [6], [7]] }, 0, { type: 'hit', at: 0 }, ctx).state.news).toContain('全员加赛')
    const over = table()
    over.scores = [0, 0, 195]
    over.pile = [2]
    const end = tidebag.reduce(over, 0, { type: 'hit', at: 0 }, ctx).state
    expect([end.end?.reason, end.news]).toEqual(['第 2 轮结算 · 最高 202 分', '第 2 轮结算 · 最高 202 分'])
  })
})

describe('掼蛋升级赛换局', () => {
  /** 打到下一局刚发完牌：头游、同伴的名次由 places 定 */
  function redeal(places: number[], seed: number) {
    const s = start(guandan, 4, { match: true }).state, last = places.length === 1 ? (places[0]! + 2) % 4 : places.at(-1)!
    s.places = places.length === 1 ? places : places.slice(0, -1)
    s.hands = [0, 1, 2, 3].map(i => (s.places.includes(i) ? [] : i === last ? [0] : [5, 6]))
    s.turn = last
    return guandan.reduce(s, last, { type: 'play', at: 0, cards: [0] }, { rand: seed, now: 0 }).state
  }
  const find = (places: number[], ok: (s: Guandan) => boolean) => {
    for (let seed = 1; seed < 3000; seed++) { const s = redeal(places, seed); if (ok(s)) return s }
    throw new Error('没有找到合适的发牌')
  }
  it('单贡说出谁把哪张给了谁，张数和牌面都对得上', () => {
    const s = find([0, 1, 2], x => x.returns.length === 1)
    const [to, from] = s.returns[0]!, card = /进贡 (\S+) 给/.exec(s.news)![1]!
    expect(s.news).toContain('1 号头游，同伴第 3 名，升 2 级')
    expect(s.news).toContain(`${from! + 1} 号进贡 ${card} 给 ${to! + 1} 号`)
    expect(s.hands[to!]!.map(label)).toContain(card)
    expect(s.hands[to!]).toHaveLength(28)
  })
  it('双贡两张都说；还贡之后结算和进贡仍在，领出前 AI 多等一会儿', () => {
    let s = find([0], x => x.returns.length === 2)
    expect(s.news.match(/进贡/g)).toHaveLength(2)
    const report = s.news, wait = guandanGame.aiDelay!(s)
    expect(wait).toBeGreaterThanOrEqual(1500)
    while (s.returns.length) {
      const p = s.turn, a = guandan.ai(guandan.view!(s, p), p, 'normal', () => 0)
      s = guandan.reduce(s, p, a, ctx).state
      expect(s.news.startsWith(report)).toBe(true)
      expect(s.news).toContain(`${p + 1} 号已还贡`)
      // 还了哪张只有当事两家知道
      expect(s.news.slice(report.length)).not.toContain(label(a.cards![0]!))
    }
    expect(guandanGame.aiDelay!(s)).toBe(wait)
    s = guandan.reduce(s, s.turn, guandan.ai(guandan.view!(s, s.turn), s.turn, 'normal', () => 0), ctx).state
    expect(s.news).not.toContain('头游')
    expect(guandanGame.aiDelay!(s)).toBeLessThan(wait)
  })
  it('抗贡说明原因；第一局和单局不用等', () => {
    const s = find([0, 1, 2], x => !x.returns.length)
    expect(s.news).toContain('升 2 级 · 两张大王抗贡')
    expect(s.hands[3]!.filter(c => rank(c) === 14)).toHaveLength(2)
    for (const match of [true, false]) expect(guandanGame.aiDelay!(start(guandan, 4, { match }).state)).toBeLessThan(1000)
  })
})

describe('广东麻将叠加计番的七对', () => {
  const p = (hand: number[]) => ({ hand, received: [], melds: [], river: [], lack: null, win: null, wins: 0, passed: 0, cover: null, score: 0 })
  const score = (hand: number[], o: Partial<RoomOptions> = {}, seat = 1) => pattern(p(hand), normalize({ region: 'guangdong', cap: 8, ...o }), undefined, seat)
  const pairs = [0, 0, 2, 2, 4, 4, 10, 10, 20, 20]
  it.each([[31, 1, '四张红中'], [28, 1, '四张门风'], [27, 1, '四张东风'], [27, 0, '东家的四张东风']])('%i：%s 是两对，不算刻子', (tile, seat) => {
    expect(score([...pairs, tile, tile, tile, tile], {}, seat)).toMatchObject({ tags: ['豪华七对×1'], fan: 3 })
  })
  it('四张、四张加一对也凑不成大小三元、小四喜', () => {
    const tags = (hand: number[], o = {}) => score(hand, o)!.tags.join()
    const small = [31, 31, 31, 31, 32, 32, 32, 32, 33, 33], winds = [27, 27, 27, 27, 28, 28, 28, 28, 29, 29, 29, 29, 30, 30]
    expect(tags([...small, 0, 0, 1, 1])).toBe('豪华七对×2,混一色')
    expect(tags([...small, 33, 33, 1, 1])).toBe('豪华七对×3,混一色')
    expect(tags(winds)).toBe('豪华七对×3,字一色')
    expect(tags([...small, 0, 0, 1, 1], { gdScoring: 'best' })).toBe('豪华七对×2')
  })
  it('赖子多、同一手也能拆成四组一对时取大的：三元刻照算', () => {
    // 中中中 发发发 一一 二二 三三 加两张赖子：碰碰胡、混一色、两副三元刻，比七对大
    const hand = [32, 32, 32, 33, 33, 33, 0, 0, 1, 1, 2, 2, 31, 31]
    expect(score(hand, { ghost: 'red', hardWin: false })).toMatchObject({ tags: ['碰碰胡', '混一色', '三元刻×2'], fan: 6 })
    expect(score(hand, { ghost: 'red', hardWin: false, gdScoring: 'best' })).toMatchObject({ tags: ['混碰'], scale: 4 })
  })
  it('真有刻子的牌一番不少，四川七对不变', () => {
    expect(score([0, 1, 2, 3, 4, 5, 10, 11, 12, 20, 20, 31, 31, 31])!.tags).toEqual(['三元刻×1'])
    expect(score([31, 31, 31, 32, 32, 32, 33, 33, 0, 1, 2, 3, 4, 5])!.tags).toEqual(['混一色', '小三元'])
    expect(score([27, 27, 27, 28, 28, 28, 0, 1, 2, 3, 4, 5, 6, 6])!.tags).toEqual(['混一色', '门风', '圈风'])
    expect(pattern(p([0, 0, 0, 0, 3, 3, 7, 7, 9, 9, 10, 10, 11, 11]), normalize({ ding: false }))!.tags).toEqual(['龙七对'])
  })
})

it('掼蛋和 7 连翻的状态依旧可以存进度：没有 undefined', () => {
  for (const [engine, n, options] of [[guandan, 4, { match: true }], [tidebag, 3, {}]] as const) {
    const s = (engine as typeof guandan).init(seats(n), 5, options as never, 0)
    expect(JSON.parse(JSON.stringify(s))).toEqual(s)
  }
})
