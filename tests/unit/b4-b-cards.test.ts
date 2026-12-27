import { describe, expect, it } from 'vitest'
import { engine as cats } from '../../src/games/kittens/engine'
import { idsOf } from '../../src/games/kittens/data'
import { engine as sea } from '../../src/games/seasalt/engine'
import { CARDS } from '../../src/games/seasalt/data'
import { engine as rummi } from '../../src/games/rummikub/engine'
import { start, playToEnd } from './helpers'

const opts = { extVersion: 1, xBottomDraw: 2, xBroadcast: true, xEarlyCall: true, xTide: true, xSoftOpen: 24, xReserveSet: true } as const
const ctx = { now: 20, rand: 12 }
const ids = (kind: string) => CARDS.flatMap((c, i) => c.kind === kind ? [i] : [])
describe('手牌扩展', () => {
  it('预报被否决不泄漏，生效后只公开第一张，底摸保持前三张', () => {
    const { state: s } = start(cats, 2, opts)
    s.turn = 0
    s.deck = idsOf('skip').slice(0, 4)
    s.left = 4
    s.hands = [[idsOf('future')[0]!], [idsOf('nope')[0]!]]
    const plan = { type: 'play', cards: s.hands[0]!, broadcast: true } as const
    expect(cats.validate(s, 0, plan, ctx)).toBeNull()
    expect(cats.validate({ ...s, left: 3 }, 0, plan, ctx)).toBeTruthy()
    const pending = cats.reduce(s, 0, plan, ctx).state
    const veto = cats.reduce(pending, 1, { type: 'nope', card: s.hands[1]![0]!, on: 0 }, ctx).state
    const settle = { type: 'settle' } as const
    expect(cats.reduce(veto, 0, settle, { ...ctx, now: veto.pending!.until }).state.publicTop).toBeNull()
    const a = cats.reduce(pending, 0, settle, { ...ctx, now: pending.pending!.until })
    expect(a.state.known[0]).toEqual([...s.deck].reverse())
    expect(a.state.known[1]).toEqual([s.deck[3]])
    expect(cats.viewEvents!(a.events, null, a.state).find(e => e.type === 'peek')).toMatchObject({ cards: null, publicTop: s.deck[3] })
    const b = cats.reduce(a.state, 0, { type: 'draw', bottom: true }, ctx).state
    expect(b.hands[0]).toEqual([s.deck[0]])
    expect(b.publicTop).toBe(s.deck[3])
    expect(b.known[0]).toEqual([...s.deck].reverse().slice(0, 3))
    expect(cats.validate({ ...b, left: 1 }, 1, { type: 'draw', bottom: true }, ctx)).toBeTruthy()
  })
  it('底摸炸弹照常拆弹，回埋清除预报，攻击仍有余回合', () => {
    const { state: s } = start(cats, 2, opts)
    s.turn = 0
    s.turns = 2
    s.deck = [idsOf('bomb')[0]!, idsOf('skip')[0]!]
    s.left = 2
    s.publicTop = s.deck[1]!
    const a = cats.reduce(s, 0, { type: 'draw', bottom: true }, ctx).state
    expect(a.phase).toBe('bury')
    const b = cats.reduce(a, 0, { type: 'bury', at: 1 }, ctx).state
    expect(b).toMatchObject({ turn: 0, turns: 1, publicTop: null, bottom: [1, 2] })
  })
  it('赶潮遇四美人鱼立即胜利，正常双拿直接过回合', () => {
    const { state: s } = start(sea, 2, opts)
    const action = { type: 'take', pile: 0, tide: true } as const
    s.turn = 0
    s.piles = [[ids('mermaid')[3]!], [ids('crab')[0]!]]
    expect(sea.validate(s, 0, { ...action, pile: 1 }, ctx)).toBeTruthy()
    const a = sea.reduce(s, 0, action, ctx).state
    expect(a).toMatchObject({ tideUsed: true, counts: [2, 0], turn: 1, phase: 'draw' })
    s.hands[0] = ids('mermaid').slice(0, 3)
    const b = sea.reduce(s, 0, action, ctx).state
    expect(b.winners).toEqual([0])
    expect(b.piles[1]).toEqual(s.piles[1])
  })
  it('抢先喊停 6 比 6 输，普通 7 比 7 赢', () => {
    for (const seven of [false, true]) {
      const { state: s } = start(sea, 2, opts)
      s.turn = 0
      s.phase = 'act'
      s.piles = [[], []]
      s.deck = []
      s.left = 0
      const cards = [...ids('shell').slice(0, 4), ...(seven ? ids('crab').slice(0, 2) : [])]
      s.hands = [cards, [...cards]]
      s.counts = [cards.length, cards.length]
      expect(sea.validate(s, 0, { type: 'last' }, ctx)).toBeNull()
      expect(!!sea.validate(s, 0, { type: 'stop' }, ctx)).toBe(!seven)
      const a = sea.reduce(s, 0, { type: 'last' }, ctx).state
      const b = sea.reduce(a, 1, { type: 'end' }, ctx).state
      expect(b.recap?.success).toBe(seven)
    }
  })
  it('试摆破冰锁住实体组，下一回合解绑但只能新建，超时无新锁', () => {
    const { state: s } = start(rummi, 2, { ...opts, limit: 60 })
    s.hands = [[7, 8, 9, 10], [6, 59, 60, 61, 62]]
    s.counts = [4, 5]
    s.opened[1] = true
    s.turn = 0
    const action = { type: 'play' as const, table: [[7, 8, 9]], reserve: 0 }
    expect(rummi.validate(s, 0, action, ctx)).toBeNull()
    expect(rummi.validate(s, 0, { ...action, reserve: 99 }, ctx)).toBeTruthy()
    const a = rummi.reduce(s, 0, action, ctx).state
    expect(a.restricted?.[0]).toBe(true)
    expect(rummi.validate(a, 1, { type: 'play', table: [[6, 7, 8, 9]] }, ctx)).toBeTruthy()
    expect(rummi.validate(a, 1, { type: 'play', table: [[7, 8, 61], [59, 60, 9]] }, ctx)).toBeTruthy()
    const b = rummi.reduce(a, 1, { type: 'timeout' }, { ...ctx, now: 70000 }).state
    expect(b.locks).toEqual([])
    expect(b.reserves).toEqual([false, true])
    expect(rummi.validate(b, 0, { type: 'play', table: [[7, 8, 9, 10]] }, ctx)).toBeTruthy()
    expect(rummi.reduce(b, 0, { type: 'draw' }, ctx).state.restricted?.[0]).toBe(false)
  })
  it('兼容旧房间，三档 AI 能正常结束', () => {
    const legacy = { ...opts, extVersion: undefined }
    expect(start(cats, 3, legacy)).toEqual(start(cats, 3))
    expect(start(sea, 3, legacy)).toEqual(start(sea, 3))
    expect(start(rummi, 3, legacy)).toEqual(start(rummi, 3))
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      playToEnd(cats, 4, { difficulty, options: opts, seeds: 2 })
      playToEnd(sea, 3, { difficulty, options: { ...opts, quick: true }, seeds: 1 })
      playToEnd(rummi, 3, { difficulty, options: opts, seeds: 1 })
    }
  })
})
