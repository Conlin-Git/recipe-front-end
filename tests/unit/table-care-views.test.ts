// @vitest-environment jsdom
/** 新桌游的牌桌：复盘全明牌真的亮牌、实时观战照样盖着；换局说清楚结果；按钮和标题不误导人。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, reactive, type App, type Component } from 'vue'
import type { ReplayData } from '../../src/games/core/session'
import { ReplaySession } from '../../src/games/core/session'
import { rngFrom } from '../../src/games/core/rng'
import type { GameModule } from '../../src/games/core/registry'
import type { PlayerInfo } from '../../src/games/core/types'
import guandanGame from '../../src/games/guandan'
import { engine as guandan, redealt } from '../../src/games/guandan/engine'
import Guandan from '../../src/games/guandan/View.vue'
import lanternsGame from '../../src/games/lanterns'
import { signs, type State as Lamps } from '../../src/games/lanterns/engine'
import Lanterns from '../../src/games/lanterns/View.vue'
import { engine as tidebag, CHANCE, FREEZE, THREE } from '../../src/games/tidebag/engine'
import Tidebag from '../../src/games/tidebag/View.vue'
import tinfortGame from '../../src/games/tinfort'
import Tinfort from '../../src/games/tinfort/View.vue'
import { engine as valley } from '../../src/games/valley/engine'
import Valley from '../../src/games/valley/View.vue'
import werewolfGame from '../../src/games/werewolf'
import type { State as Village } from '../../src/games/werewolf/engine'
import Werewolf from '../../src/games/werewolf/View.vue'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: vi.fn() }))
let app: App | undefined
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => { app?.unmount(); app = undefined; document.body.replaceChildren(); vi.unstubAllGlobals() })

const people = (n: number): PlayerInfo[] => seats(n).map(p => ({ ...p, id: String(p.seat), avatar: null, difficulty: 'normal', connected: true, autopilot: false }))
async function mount(view: Component, session: unknown) {
  const host = document.body.appendChild(document.createElement('div'))
  app = createApp(view, { session, conn: null })
  app.mount(host)
  await nextTick()
  const click = async (selector: string) => { host.querySelector<HTMLButtonElement>(selector)!.click(); await nextTick() }
  return { host, click, text: () => host.textContent!.replace(/\s+/g, ' ') }
}
/** 实时的一桌：state 可以故意给没脱敏的，界面自己也不能亮出来 */
function live(state: any, n: number, seat: number | null, active = [0], mode: 'online' | 'local' = 'online') {
  const dispatch = vi.fn()
  return { dispatch, session: reactive({ players: people(n), state, mode, mySeat: seat, active, isMyTurn: seat !== null && active.includes(seat), busy: false, result: null, dispatch, onEvents: () => () => {} }) }
}
/** 让 AI 真的走几步，用真的复盘会话打开 */
function replay(module: GameModule, n: number, seed: number, steps: number, options: object = {}) {
  const { engine } = module, rng = rngFrom(seed), log: ReplayData['log'] = []
  let s = engine.init(seats(n), seed, { ...engine.defaultOptions, ...options }, 0)
  while (!engine.result(s) && log.length < steps) {
    const active = engine.active(s), seat = active[Math.floor(rng() * active.length)]!
    const entry = { seat, action: engine.ai(JSON.parse(JSON.stringify(engine.view ? engine.view(s, seat) : s)), seat, 'normal', rng), rand: Math.floor(rng() * 2 ** 32), now: log.length }
    log.push(entry)
    s = engine.reduce(s, seat, entry.action, entry).state
  }
  return new ReplaySession(module, { players: people(n), seed, options, startedAt: 0, log })
}

describe('复盘的全明牌', () => {
  it('灯会密语：每盏灯都亮出图案，没标过的也看得见', async () => {
    const session = replay(lanternsGame, 3, 5, 6)
    session.index = 2
    const { host } = await mount(Lanterns, session), s = session.state as Lamps
    const shown = [...host.querySelectorAll('.paper')].map(p => p.textContent!.trim())
    expect(shown).toEqual(s.hands.flatMap((row, i) => row.map((x, j) => signs[x >= 0 ? x : s.notes[i]![j]!])))
    expect(shown).not.toContain('？')
    expect(host.querySelector('.paper:enabled')).toBeNull()
  })
  it('狼人杀：每个人都写出身份，指认和离场照样看得到', async () => {
    const session = replay(werewolfGame, 6, 5, 9)
    session.index = 9
    const { host } = await mount(Werewolf, session), s = session.state as Village
    const lines = [...host.querySelectorAll('.person small')].map(p => p.textContent!)
    expect(s.phase).toBe('talk')
    lines.forEach((line, i) => expect(line).toContain(s.roles[i]))
    const accused = s.suspicion.findIndex((x, i) => x >= 0 && s.alive[i])
    expect(lines[accused]).toContain(`疑 ${s.suspicion[accused]! + 1} 号`)
    if (s.alive.includes(false)) expect(lines[s.alive.indexOf(false)]).toContain('离场')
  })
  it('掼蛋：手牌区摆出 1 号座的牌，不再写手牌保密；换视角就换成那位的', async () => {
    const session = replay(guandanGame, 4, 5, 8)
    session.index = 4
    const { host, text } = await mount(Guandan, session)
    const cards = () => [...host.querySelectorAll<HTMLElement>('.held')].map(n => Number(n.dataset.card)).sort((a, b) => a - b)
    const hand = (i: number) => [...session.states[4].hands[i]].sort((a: number, b: number) => a - b)
    expect(cards()).toEqual(hand(0))
    expect(text()).not.toContain('手牌保密')
    expect(host.querySelector('.round-actions')).toBeNull()
    session.seat = 2
    await nextTick()
    expect(cards()).toEqual(hand(2))
  })
})

describe('实时观战什么都不亮', () => {
  it.each(['online', 'local'] as const)('%s：就算收到没脱敏的局面，灯、身份、手牌也不出现', async mode => {
    const lamps = lanternsGame.engine.init(seats(3), 5, {}, 0)
    let table = await mount(Lanterns, live(lamps, 3, null, [0], mode).session)
    expect([...table.host.querySelectorAll('.paper')].every(p => p.textContent!.trim() === '？')).toBe(true)
    app!.unmount()
    const village = werewolfGame.engine.init(seats(6), 5, {}, 0)
    table = await mount(Werewolf, live(village, 6, null, [0], mode).session)
    expect([...table.host.querySelectorAll('.person small')].map(p => p.textContent!.trim())).toEqual(Array(6).fill('在场'))
    expect(table.host.querySelector('.identity:disabled')).toBeTruthy()
    app!.unmount()
    const s = guandan.init(seats(4), 5, guandan.defaultOptions, 0)
    table = await mount(Guandan, live(s, 4, null, [0], mode).session)
    expect(table.host.querySelector('.held,[data-card]')).toBeNull()
    expect(table.text()).toContain('手牌保密')
  })
  it('入座的人打牌时也只看得到自己该看的', async () => {
    const lamps = lanternsGame.engine.init(seats(3), 5, {}, 0)
    let table = await mount(Lanterns, live(lamps, 3, 0).session)
    expect([...table.host.querySelectorAll('.own .paper')].every(p => p.textContent!.trim() === '？')).toBe(true)
    app!.unmount()
    table = await mount(Werewolf, live(werewolfGame.engine.init(seats(6), 5, {}, 0), 6, 0).session)
    expect([...table.host.querySelectorAll('.person small')].every(p => p.textContent!.trim() === '在场')).toBe(true)
  })
})

describe('掼蛋升级赛换局的小条', () => {
  /** 打完一局、刚发好下一局；轮到 0 号还贡 */
  function next(ok: (s: ReturnType<typeof guandan.init>) => boolean) {
    for (let seed = 1; seed < 3000; seed++) {
      const s = guandan.init(seats(4), 1, { match: true }, 0)
      Object.assign(s, { places: [0, 1], hands: [[], [], [0], [5, 6]], turn: 2 })
      const t = guandan.reduce(s, 2, { type: 'play', at: 0, cards: [0] }, { rand: seed, now: 0 }).state
      if (ok(t)) return t
    }
    throw new Error('没有找到合适的发牌')
  }
  it('写着上局谁赢、升几级、谁进贡了哪张，座位号换成名字；不占按钮的位置，也不挡点击', async () => {
    const s = next(x => x.returns.length === 1 && x.turn === 0), card = /进贡 (\S+) 给/.exec(s.news)![1]!
    const { session, dispatch } = live(guandan.view!(s, 0), 4, 0)
    const { host, click } = await mount(Guandan, session)
    const note = host.querySelector('.report')!
    expect(note.textContent).toContain('你头游，同伴第 3 名，升 2 级')
    expect(note.textContent).toContain(`P3进贡 ${card} 给你`)
    expect(note.closest('.round-actions,.hand')).toBeNull()
    expect(host.querySelectorAll('.choices .act')).toHaveLength(3)
    await click('.hint')
    await click('.confirm')
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'return' }))
  })
  it('第一手牌打出后收起；第一局、单局没有这一条', async () => {
    const s = next(x => !x.returns.length)
    expect(redealt(s)).toBe(true)
    const { session } = live(guandan.view!(s, 0), 4, 0)
    const { host } = await mount(Guandan, session)
    expect(host.querySelector('.report')!.textContent).toContain('抗贡')
    const card = s.hands[0]!.at(-1)!
    session.state = guandan.view!(guandan.reduce(s, 0, { type: 'play', at: 0, cards: [card] }, { rand: 1, now: 0 }).state, 0)
    await nextTick()
    expect(host.querySelector('.report')).toBeNull()
    app!.unmount()
    for (const match of [true, false]) {
      const first = await mount(Guandan, live(guandan.view!(guandan.init(seats(4), 2, { match }, 0), 0), 4, 0).session)
      expect(first.host.querySelector('.report')).toBeNull()
      app!.unmount()
    }
    app = undefined
  })
})

describe('7 连翻的指定按钮', () => {
  function table(card: number, change: (s: ReturnType<typeof tidebag.init>) => void = () => {}) {
    const s = tidebag.init(seats(3), 11, {}, 0)
    Object.assign(s, { dealing: 0, status: ['', '', ''], rows: [[12, 9], [3], [4]], turn: 0, cursor: 0, effects: [{ owner: 0, card }] })
    change(s)
    return live(s, 3, 0, [0], 'local')
  }
  it.each([[FREEZE, '冻结'], [THREE, '连翻三张'], [CHANCE, '第二次机会']])('翻到指向牌（%i）时，大按钮先给别人，不默认给自己', async (card, name) => {
    const { session, dispatch } = table(card)
    const { host, click } = await mount(Tidebag, session)
    expect(host.querySelector('.commit')!.textContent!.trim()).toBe(`${name}给P1`)
    await click('.commit')
    expect(dispatch).toHaveBeenCalledWith({ type: 'target', at: 1 })
  })
  it('只剩自己在场才给自己；想给自己仍可以点桌面上的座位', async () => {
    const alone = table(FREEZE, s => { s.status = ['', '停牌', '爆牌'] })
    const one = await mount(Tidebag, alone.session)
    expect(one.host.querySelector('.commit')!.textContent!.trim()).toBe('冻结给你')
    app!.unmount()
    const { session, dispatch } = table(FREEZE)
    const { click } = await mount(Tidebag, session)
    await click('.seat.pick')
    expect(dispatch).toHaveBeenCalledWith({ type: 'target', at: 0 })
  })
})

it('铁皮前线：标题从第 1 轮数到第 16 轮，打满以后停在 16', async () => {
  const session = replay(tinfortGame, 2, 3, 99)
  expect(session.states).toHaveLength(33)
  const { text } = await mount(Tinfort, session)
  for (const [index, round] of [[0, 1], [1, 1], [2, 2], [31, 16], [32, 16]] as const) {
    session.index = index
    await nextTick()
    expect(text()).toContain(`第 ${round} / 16 轮`)
  }
})

it('自然和弦：选精灵时点开别人的版图，提示怎么回来，回来就能选', async () => {
  const s = valley.init(seats(3), 2, { spirits: true, islands: false }, 0)
  const { session, dispatch } = live(valley.view!(s, 0), 3, 0, [0], 'local')
  const { host, click } = await mount(Valley, session)
  const help = () => host.querySelector('.round-help')!.textContent!.trim()
  expect(help()).toBe('选择一位自然之灵')
  await click('.players button:nth-child(2)')
  expect(host.querySelector('.animal:enabled')).toBeNull()
  expect(help()).toBe('点自己的名字返回')
  await click('.players button:first-child')
  expect(help()).toBe('选择一位自然之灵')
  await click('.animal')
  expect(dispatch).toHaveBeenCalledWith({ type: 'spirit', at: 32 })
})
