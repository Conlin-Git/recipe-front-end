/** 解说、提示、得分构成、悔棋、复盘视角、引导锚点与素材清单。 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GAMES } from '../../src/games/catalog'
import { isCustom, loadGame, type Explained, type GameModule, type HintTarget } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import { LocalSession, rebuild, ReplaySession } from '../../src/games/core/session'
import type { PlayerInfo } from '../../src/games/core/types'
import { engine as undercover } from '../../src/games/undercover/engine'
import { scanAssets } from '../../vite.game-assets'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = async (id: string) => (await loadGame(id as never)) as GameModule
const people = (n: number): PlayerInfo[] => Array.from({ length: n }, (_, seat) => ({ seat, id: `local:${seat}`, name: `P${seat}`, avatar: null, kind: seat ? 'ai' : 'human', difficulty: 'easy', connected: true, autopilot: false }))
const SEATS: Record<string, number> = { gomoku: 2, azul: 3, machikoro: 3, splendor: 3, uno: 4, codenames: 4, monopoly: 4, burgundy: 2, catan: 3, lasvegas: 4, camelup: 5, nimmt: 5, incan: 5, loveletter: 4, davinci: 4, xiangqi: 2, kingdomino: 3, rummikub: 3, mahjong: 4, kittens: 4, patchwork: 2, forsale: 5, seasalt: 4, holdem: 5, ticket: 4, avalon: 7, lostcities: 2, doudizhu: 3, wingspan: 3, carcassonne: 3, duel: 2 }

/** 自对弈到结束，把每一步交给 visit */
function selfPlay(m: GameModule, n: number, seed: number, visit: (state: any, seat: number, action: any) => void, limit = 2500) {
  const { engine } = m, rng = rngFrom(seed * 131)
  let state = engine.init(seats(n), seed, engine.defaultOptions, 0)
  for (let step = 0; !engine.result(state) && step < limit; step++) {
    const active = engine.active(state), seat = active[Math.floor(rng() * active.length)]!
    const view = engine.view ? engine.view(state, seat) : state
    const action = engine.ai(JSON.parse(JSON.stringify(view)), seat, 'easy', rng)
    visit(view, seat, action)
    state = engine.reduce(state, seat, action, { rand: Math.floor(rng() * 2 ** 32), now: step * 1000 }).state
  }
  return state
}
function check(e: Explained) {
  expect(e.text.length).toBeGreaterThan(1)
  expect(`${e.text}${e.why ?? ''}`).not.toMatch(/undefined|NaN|null|\[object/)
  for (const t of e.targets ?? []) if (typeof t !== 'string') for (const v of [(t as Exclude<HintTarget, string>).x, t.y, t.w, t.h]) { expect(v).toBeGreaterThanOrEqual(-0.1); expect(v).toBeLessThanOrEqual(1.1) }
}

describe('动作解说', () => {
  it.each(Object.entries(SEATS))('%s：玩家视角下每一种动作都说得清楚', async (id, n) => {
    const m = await load(id), kinds = new Set<string>()
    for (const seed of [1, 2, 3]) selfPlay(m, n, seed, (state, seat, action) => { kinds.add(action.type); check(m.explain!(state, seat, action)) })
    expect(m.hint).toBe(true)
    expect(kinds.size).toBeGreaterThan(0)
  })
  it('UNO 与大富翁里平时少见的动作也有说明', async () => {
    const uno = await load('uno'), mono = await load('monopoly')
    const s = uno.engine.init(seats(3), 1, uno.engine.defaultOptions, 0)
    for (const a of [{ type: 'wait' }, { type: 'catch' }, { type: 'uno' }, { type: 'challenge' }, { type: 'pass' }, { type: 'color', color: 'r' }]) { check(uno.explain!({ ...s, open: 1 }, 0, a)); check(uno.explain!(s, 0, a)) }
    const p = mono.engine.init(seats(3), 1, mono.engine.defaultOptions, 0)
    for (const type of ['build', 'sell', 'mortgage', 'redeem']) check(mono.explain!(p, 0, { type, at: 1 }))
    for (const type of ['bail', 'pardon', 'accept', 'reject', 'bankrupt', 'end']) check(mono.explain!(p, 0, { type }))
  })
})

describe('终局得分构成', () => {
  it.each(['azul', 'burgundy', 'catan', 'monopoly', 'splendor', 'lasvegas', 'camelup', 'nimmt', 'incan', 'loveletter', 'davinci', 'kingdomino', 'rummikub', 'mahjong', 'kittens', 'patchwork', 'forsale', 'seasalt', 'holdem', 'ticket', 'lostcities', 'doudizhu', 'wingspan', 'carcassonne', 'duel'])('%s：各项相加等于总分', async (id) => {
    const m = await load(id)
    for (const seed of [4, 5, 6]) {
      const end = selfPlay(m, SEATS[id]!, seed, () => {})
      const { scores } = m.engine.result(end)!
      const rows = m.summarize!(end).breakdown!.filter((r) => !r.plain)
      seats(SEATS[id]!).forEach(({ seat }) => {
        const out = id === 'monopoly' && end.players[seat].out
        if (!out) expect(rows.reduce((sum, r) => sum + r.values[seat]!, 0), `座位 ${seat}`).toBe(scores![seat])
      })
    }
  })
  it('更新前开始的对局缺少分项记录时也能给出明细', async () => {
    const azul = await load('azul'), burgundy = await load('burgundy')
    const a = selfPlay(azul, 2, 7, () => {}), b = selfPlay(burgundy, 2, 7, () => {})
    for (const board of a.boards) delete board.lost
    for (const p of b.players) delete p.tally
    const sum = (rows: any[], seat: number) => rows.filter((r) => !r.plain).reduce((n, r) => n + r.values[seat], 0)
    for (const seat of [0, 1]) { expect(sum(azul.summarize!(a).breakdown!, seat)).toBe(a.boards[seat].score); expect(sum(burgundy.summarize!(b).breakdown!, seat)).toBe(b.players[seat].vp) }
  })
})

describe('单机悔棋与提示', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  /** 等到轮到真人 */
  async function myTurn(s: LocalSession) { for (let i = 0; i < 400 && !s.isMyTurn && !s.result; i++) await vi.advanceTimersByTimeAsync(700) }
  async function open(id: string, n = 2) { const m = await load(id); const s = new LocalSession(id, m, people(n), m.engine.defaultOptions); await myTurn(s); return { m, s } }
  const plain = (v: unknown) => JSON.parse(JSON.stringify(v))

  it('回到操作之前，重掷骰子点数不变', async () => {
    const { s } = await open('machikoro')
    const before = plain(s.state), logged = s.replay.log.length
    expect(s.canUndo).toBe(false)
    s.dispatch({ type: 'roll', dice: 1 })
    const dice = plain(s.state.dice)
    expect(s.canUndo).toBe(true)
    const epoch = s.epoch
    s.undo()
    expect([plain(s.state), s.replay.log.length, s.epoch, s.canUndo]).toEqual([before, logged, epoch + 1, false])
    s.dispatch({ type: 'roll', dice: 1 })
    expect(plain(s.state.dice)).toEqual(dice)
    s.dispose()
  })
  it('AI 已经走过几步时一并撤销，之后的复盘仍与实际一致', async () => {
    const { m, s } = await open('azul', 3)
    const mine = plain(s.state)
    const first = m.engine.ai(s.state, 0, 'easy', rngFrom(1))
    s.dispatch(first)
    await myTurn(s)
    expect(plain(s.state)).not.toEqual(mine)
    s.undo()
    expect(plain(s.state)).toEqual(mine)
    expect(s.isMyTurn).toBe(true)
    s.dispatch(m.engine.ai(s.state, 0, 'hard', rngFrom(2)))
    await myTurn(s)
    const last = rebuild(m, s.replay).at(-1)
    expect(m.engine.view!(last, 0)).toEqual(plain(s.state))
    s.dispose()
  })
  it('撤销时 AI 正在思考，旧局面算出的动作不会落下来', async () => {
    const { m, s } = await open('splendor')
    const mine = plain(s.state)
    s.dispatch(m.engine.ai(s.state, 0, 'easy', rngFrom(3)))
    s.undo()
    await vi.advanceTimersByTimeAsync(5000)
    expect(plain(s.state)).toEqual(mine)
    s.dispose()
  })
  it('提示给出合法动作且不改变局面；没轮到时不提示', async () => {
    for (const id of ['gomoku', 'splendor', 'machikoro']) {
      const { m, s } = await open(id)
      const before = plain(s.state), action = await s.suggest()
      expect(m.engine.validate(s.state, 0, action, { rand: 0, now: 0 }), id).toBeNull()
      expect(plain(s.state)).toEqual(before)
      s.dispatch(action)
      if (!s.isMyTurn) expect(await s.suggest()).toBeNull()
      s.dispose()
    }
  })
})

describe('复盘', () => {
  it('能取到每一步的动作，并按指定玩家的视角脱敏', async () => {
    const m = await load('uno'), log: any[] = []
    let state = m.engine.init(seats(3), 9, m.engine.defaultOptions, 0)
    for (let i = 0; i < 12 && !m.engine.result(state); i++) {
      const seat = m.engine.active(state)[0]!, action = m.engine.ai(m.engine.view!(state, seat), seat, 'easy', rngFrom(i)), ctx = { rand: i * 77, now: i }
      log.push({ seat, action, ...ctx }); state = m.engine.reduce(state, seat, action, ctx).state
    }
    const r = new ReplaySession(m, { players: people(3), seed: 9, options: m.engine.defaultOptions, startedAt: 0, log })
    expect([r.index, r.entry]).toEqual([12, log[11]])
    expect(r.state.hands.every((h: string[]) => h.length > 0)).toBe(true)
    r.seat = 1
    expect([r.mySeat, r.state.hands[0], r.state.hands[2]]).toEqual([1, [], []])
    expect(r.state.hands[1].length).toBeGreaterThan(0)
    expect(r.isMyTurn).toBe(false)
    r.seat = null; r.index = 0
    expect(r.entry).toBeNull()
  })
})

describe('新手引导', () => {
  const dir = join(process.cwd(), 'src/games')
  it.each(GAMES.filter((g) => g.id !== 'nes').map((g) => g.id))('%s：有速览，且每一步都有对应锚点', async (id) => {
    const m = await loadGame(id)
    const guide = m.guide!
    expect(guide.goal.length).toBeGreaterThan(5)
    expect(guide.flow).toHaveLength(3)
    expect(guide.tour.length).toBeGreaterThanOrEqual(2)
    const source = readdirSync(join(dir, id)).filter((f) => f.endsWith('.vue')).map((f) => readFileSync(join(dir, id, f), 'utf8')).join('\n')
    guide.tour.forEach((_, i) => expect(source).toContain(`data-tour="step-${i + 1}"`))
    expect(source).not.toContain(`data-tour="step-${guide.tour.length + 1}"`)
    if (!isCustom(m)) expect(m.rules.length).toBeGreaterThanOrEqual(3)
  })
})

describe('谁是卧底发词', () => {
  it('任何入座的人都能发词，先到的算数', () => {
    const s = undercover.init(seats(4), 1, undercover.defaultOptions, 0), ctx = { rand: 1, now: 0 }, words = { type: 'words' as const, civilian: '饺子', undercover: '包子' }
    expect(undercover.validate(s, 2, words, ctx)).toBeNull()
    const next = undercover.reduce(s, 2, words, ctx).state
    expect(next.phase).toBe('describe')
    expect(undercover.validate(next, 0, words, ctx)).toBe('已经发过词了')
  })
})

describe('可替换素材清单', () => {
  const root = mkdtempSync(join(tmpdir(), 'assets-'))
  afterEach(() => rmSync(root, { recursive: true, force: true }))
  it('按不带扩展名的路径收录图片，内容变了地址就变，忽略其他文件', () => {
    expect(scanAssets(root)).toEqual({})
    const dir = join(root, 'public/game-assets/monopoly/deeds')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'g0-0.webp'), 'a'); writeFileSync(join(dir, '.gitkeep'), ''); writeFileSync(join(dir, 'note.txt'), 'x')
    const first = scanAssets(root)
    expect(Object.keys(first)).toEqual(['monopoly/deeds/g0-0'])
    expect(first['monopoly/deeds/g0-0']).toMatch(/^\/game-assets\/monopoly\/deeds\/g0-0\.webp\?v=[0-9a-f]{8}$/)
    writeFileSync(join(dir, 'g0-0.webp'), 'b')
    expect(scanAssets(root)['monopoly/deeds/g0-0']).not.toBe(first['monopoly/deeds/g0-0'])
  })
})
