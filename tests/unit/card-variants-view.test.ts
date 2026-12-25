// @vitest-environment jsdom
/** 新房规的界面：该出现的按钮和提示在，演出走得完，没开时一点都不多。 */
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { type Component, createApp, h, shallowReactive } from 'vue'
import type { GameEvent } from '../../src/games/core/types'
import { engine as ddz } from '../../src/games/doudizhu/engine'
import { type DdzState, nextOf } from '../../src/games/doudizhu/rules'
import DdzView from '../../src/games/doudizhu/View.vue'
import { engine as holdem } from '../../src/games/holdem/engine'
import type { HoldemState } from '../../src/games/holdem/rules'
import HoldemView from '../../src/games/holdem/View.vue'
import { engine as kittens } from '../../src/games/kittens/engine'
import KittensView from '../../src/games/kittens/View.vue'
import { engine as nimmt } from '../../src/games/nimmt/engine'
import type { NimmtState } from '../../src/games/nimmt/rules'
import NimmtView from '../../src/games/nimmt/View.vue'
import { openPicks } from '../../src/games/shared/simultaneous'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.hoisted(() => {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } })
  // jsdom 不排版：给个够大的尺寸，不然都当成极矮的横屏复盘
  for (const [key, value] of [['clientWidth', 900], ['clientHeight', 700]] as const) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value })
})
const sounds: string[] = []
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (name: string) => { sounds.push(name) }, vibrate: () => {} }))

const ctx = (now = 0, rand = 7) => ({ now, rand })
/** 坐到 seat 号（null 是观战），界面收到的和联机时一样 */
async function sit(engine: any, View: Component, first: any, { seat = 0, mode = 'online' }: { seat?: number | null; mode?: string } = {}) {
  vi.useFakeTimers()
  Element.prototype.animate = (() => ({ finished: Promise.resolve(), cancel() {} })) as never
  sounds.length = 0
  const listeners = new Set<any>(), sent: any[] = [], turn = (s: any) => ({ active: engine.active(s), isMyTurn: engine.active(s).includes(seat) && mode !== 'replay' })
  // 全明牌复盘时外壳给的是没脱敏的局面
  const look = (s: any) => (mode === 'replay' && seat === null ? s : engine.view(s, seat))
  const session: any = shallowReactive({
    mode, state: look(first), mySeat: seat, result: null, busy: false, ...turn(first), dispatch: (a: any) => { sent.push(a) }, onEvents(fn: any) { listeners.add(fn); return () => listeners.delete(fn) },
    players: Array.from({ length: (first.hands ?? first.players).length }, (_, i) => ({ seat: i, id: `p${i}`, name: `玩家${i}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false })),
  })
  const errors: unknown[] = [], app = createApp({ render: () => h(View, { session, conn: null }) })
  app.config.errorHandler = (e) => { errors.push(e) }
  const warn = vi.spyOn(console, 'warn').mockImplementation((...a) => { errors.push(a.join(' ')) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await vi.advanceTimersByTimeAsync(4000)
  onTestFinished(() => { app.unmount(); document.body.replaceChildren(); warn.mockRestore(); vi.useRealTimers() })
  let full = first
  return {
    sent, errors, text: () => document.body.textContent ?? '', find: (q: string) => document.querySelector<HTMLElement>(q),
    get state() { return full },
    async go(who: number, action: any, wait = 6000, c = ctx()) {
      expect(engine.validate(full, who, action, c)).toBeNull()
      const out = engine.reduce(full, who, action, c) as { state: any; events: GameEvent[] }, before = session.state
      full = out.state
      Object.assign(session, { result: engine.result(full), state: look(full), ...turn(full) })
      listeners.forEach((fn) => fn(engine.viewEvents ? engine.viewEvents(out.events, seat, full) : out.events, session.state, before))
      await vi.advanceTimersByTimeAsync(wait)
    },
  }
}

describe('斗地主加倍', () => {
  const crowned = (options = {}, seed = 6): DdzState => { const s = ddz.init(seats(3), seed, { ...ddz.defaultOptions, double: true, ...options }, 0); return ddz.reduce(s, s.turn, { type: 'bid', value: 3 }, ctx()).state }
  it('三个人都有加倍、不加倍两个按钮；选完等别人，翻开后标在各人身上', async () => {
    const first = crowned(), lord = first.landlord!, t = await sit(ddz, DdzView, first)
    expect([...document.querySelectorAll('.acts [data-act]')].map((x) => x.textContent!.trim())).toEqual(['不加倍', '加倍 ×2'])
    expect(t.text()).toContain('要加倍吗')
    t.find('[data-act="double-1"]')!.click()
    expect(t.sent).toEqual([{ type: 'double', on: true }])
    await t.go(1, { type: 'double', on: false }, 800)
    // 别人选了什么不说，只说选好了
    expect(t.find('[data-zone="1"]')!.textContent).toBe('选好了')
    await t.go(0, { type: 'double', on: true }, 800)
    expect(t.find('.status .tip')!.textContent).toContain('你选了加倍，等 玩家2')
    expect(t.find('.twice')).toBeNull()
    await t.go(2, { type: 'double', on: false })
    expect(document.querySelectorAll('.twice')).toHaveLength(1)
    expect(t.find('.self .twice')!.textContent).toBe('×2')
    expect(t.find('.mid')!.dataset.tip).toContain('和地主之间')
    expect(t.state.phase).toBe('play')
    expect(t.find('[data-act="play"]')).not.toBeNull()
    expect([lord, t.state.turn]).toEqual([lord, lord])
    expect(sounds).toEqual(expect.arrayContaining(['pop', 'tick', 'stamp']))
    expect(t.errors).toEqual([])
  })
  it('小结里写出每个人按几倍算', async () => {
    const base = crowned(), lord = base.landlord!, [a, b] = [nextOf(lord), nextOf(nextOf(lord))], hands = [0, 1, 2].map((i) => (i === lord ? ['S3'] : i === a ? ['S5', 'H5'] : ['SK', 'HK']))
    const t = await sit(ddz, DdzView, { ...base, phase: 'play', turn: lord, hands, counts: hands.map((x) => x.length), stakes: { ...openPicks<boolean>(3), done: [true, true, true], value: [0, 1, 2].map((i) => i !== b) }, moves: [0, 1, 2].map((seat, i) => ({ seat, cards: [`D${'467'[i]}`] })) })
    await t.go(lord, { type: 'play', cards: ['S3'] })
    const shares = Object.fromEntries([...document.querySelectorAll('.recap li')].map((li) => [li.querySelector('.name')!.textContent, li.querySelector('.share')!.textContent]))
    const name = (i: number) => (i === 0 ? '你' : `玩家${i}`)
    expect(shares).toEqual({ [name(lord)]: expect.stringMatching(/^加倍 · (12 加 6|6 加 12) 倍$/), [name(a)]: '加倍 · 和地主 12 倍', [name(b)]: '和地主 6 倍' })
    expect(t.errors).toEqual([])
  })
  it('没开时定下地主就直接出牌，界面里没有加倍', async () => {
    const s = ddz.init(seats(3), 6, ddz.defaultOptions, 0), t = await sit(ddz, DdzView, s)
    await t.go(s.turn, { type: 'bid', value: 3 })
    expect(t.state.phase).toBe('play')
    expect(t.find('[data-act^="double"]')).toBeNull()
    expect(document.querySelector('.ddz')!.textContent).not.toContain('加倍')
  })
})

describe('牛头王两头接', () => {
  const setup = (rows: number[][], hands: number[][], options = {}): NimmtState => ({ ...nimmt.init(seats(hands.length), 3, { limit: 66, lean: false, both: true, ...options }, 0), rows, hands, seen: rows.flat(), picks: openPicks<number>(hands.length) })
  const row = (r: number) => [...document.querySelectorAll(`[data-row="${r}"] .cell:not(.trap)`)].map((c) => c.querySelector('.nimmt-card svg')?.getAttribute('aria-label')?.split('，')[0] ?? null)
  it('选中能接左边的牌：预告在最左边空出一格，说明是左边', async () => {
    const t = await sit(nimmt, NimmtView, setup([[20, 24], [50], [60], [90]], [[18, 95], [30, 31], [32, 33]]))
    t.find('.hand [data-card="18"]')!.click()
    await vi.advanceTimersByTimeAsync(50)
    expect(t.find('.tip p')!.textContent).toBe('18 现在会接到第 1 行左边，是第 3 张')
    expect(row(0)).toEqual(['18', '20', '24', null, null])
    expect(t.find('[data-row="0"] [data-cell="0"] .preview')).not.toBeNull()
    expect(t.errors).toEqual([])
  })
  it('接左边、左边第 6 张、接右边一起演，演完和真实局面一致', async () => {
    const t = await sit(nimmt, NimmtView, setup([[20, 24], [50, 51, 52, 53, 54], [70], [90]], [[18, 95], [49, 31], [72, 33]]))
    await t.go(0, { type: 'play', card: 18 }, 300)
    await t.go(1, { type: 'play', card: 49 }, 300)
    await t.go(2, { type: 'play', card: 72 }, 12_000)
    expect(t.state.rows).toEqual([[18, 20, 24], [49], [70, 72], [90]])
    expect([0, 1, 2, 3].map(row)).toEqual([['18', '20', '24', null, null], ['49', null, null, null, null], ['70', '72', null, null, null], ['90', null, null, null, null]])
    expect(sounds).toEqual(expect.arrayContaining(['card', 'stamp']))
    expect(t.errors).toEqual([])
  })
  it('没开时提示和以前一样', async () => {
    const t = await sit(nimmt, NimmtView, setup([[20, 24], [50], [60], [90]], [[18, 95], [30, 31], [32, 33]], { both: false }))
    expect(t.text()).not.toContain('两头接')
    t.find('.hand [data-card="95"]')!.click()
    await vi.advanceTimersByTimeAsync(50)
    expect(t.find('.tip p')!.textContent).toBe('95 现在会接到第 4 行，是第 2 张')
    t.find('.hand [data-card="18"]')!.click()
    await vi.advanceTimersByTimeAsync(50)
    expect(t.find('.tip p')!.textContent).toContain('比四行都小')
  })
})

describe('德州 72 赏金', () => {
  it('拿着 7 和 2 时提醒；赢了以后亮牌、收钱、小结写清楚', async () => {
    const s = JSON.parse(JSON.stringify(holdem.init(seats(3), 5, { ...holdem.defaultOptions, bounty: true }, 0))) as HoldemState, me = s.turn
    s.players[me]!.cards = ['S7', 'H2']
    const t = await sit(holdem, HoldemView, s, { seat: me })
    expect(t.find('.verdict')!.textContent).toContain('独赢有赏金')
    await t.go(me, { type: 'raise', to: 40 })
    await t.go(t.state.turn, { type: 'fold' })
    await t.go(t.state.turn, { type: 'fold' }, 12_000)
    expect(t.find('.after')!.textContent).toContain('72 赏金：每人赔你一个大盲，共 20')
    expect(t.state.players[me].shown).toBe(true)
    expect(sounds).toEqual(expect.arrayContaining(['sparkle', 'success']))
    expect(t.errors).toEqual([])
  })
})

describe('炸弹猫快速局', () => {
  const first = () => kittens.init(seats(3), 4, { quick: true }, 0)
  it('只说少了几张；对局里点开记录也看不到是哪些，全明牌复盘才列出来', async () => {
    const t = await sit(kittens, KittensView, first())
    expect(t.find('[data-deck]')!.dataset.tip).toContain('开局移走了 9 张')
    t.find('[data-pile]')!.click()
    await vi.advanceTimersByTimeAsync(20)
    expect(t.find('.play-log .away')!.textContent).toContain('谁都不知道是哪些')
    expect(document.querySelectorAll('.play-log .away .pics > span')).toHaveLength(0)
    expect(t.errors).toEqual([])
  })
  it.each([[null, 9], [1, 0]])('复盘视角 %s：列出 %i 张', async (seat, count) => {
    const t = await sit(kittens, KittensView, first(), { seat, mode: 'replay' })
    t.find('[data-pile]')!.click()
    await vi.advanceTimersByTimeAsync(20)
    expect(document.querySelectorAll('.play-log .away .pics > span')).toHaveLength(count)
  })
})
