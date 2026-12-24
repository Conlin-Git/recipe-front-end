// @vitest-environment jsdom
/** 被禁言的人玩要打字的联机游戏：输入框换成说明，轮到他时牌局照样能往下走；不打字的按钮照常。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App, type Component } from 'vue'

vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.mock('../../src/api/party', () => ({ askSoup: vi.fn(), generateSoup: vi.fn(), listSoups: async () => [], revealSoup: vi.fn(), getUndercoverWords: vi.fn() }))
vi.mock('../../src/games/draw/ink', () => ({ W: 800, H: 600, PAPER: '#fff', eraserSize: (n: number) => n, Ink: class { strokes = []; reset() {} resize() {} dispose() {} end() {} } }))
import CodenamesView from '../../src/games/codenames/View.vue'
import { clueGiver, clueProblem, engine as codenames } from '../../src/games/codenames/engine'
import { WORDS } from '../../src/games/codenames/words'
import DrawView from '../../src/games/draw/View.vue'
import { drawerOf, engine as draw } from '../../src/games/draw/engine'
import SoupView from '../../src/games/soup/View.vue'
import { engine as soup } from '../../src/games/soup/engine'
import UndercoverView from '../../src/games/undercover/View.vue'
import { engine as undercover, speaker } from '../../src/games/undercover/engine'
import { seats } from './helpers'

/** 服务端替禁言的人写的话，见后端 app/realtime/hub.py */
const SAY = '（禁言中，没有发言）', CLUE = '禁言中'
const ctx = { rand: 5, now: 1000 }
let app: App | null = null
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.unstubAllGlobals() })

/* eslint-disable @typescript-eslint/no-explicit-any */
async function sit(view: Component, state: any, mySeat: number, gagged: string[] | undefined, mode = 'online') {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const players = Array.from({ length: 4 }, (_, seat) => ({ seat, id: `u:${seat}`, name: `玩家${seat}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false }))
  const dispatch = vi.fn(), session = { mode, state, players, mySeat, active: [], isMyTurn: true, result: null, busy: false, dispatch, onEvents: () => () => {} }
  const room = shallowReactive({ you: `u:${mySeat}`, info: { host: 'u:0', gagged } })
  app = createApp({ render: () => h(view, { session, conn: { room, clockOffset: 0, now: () => 1000, onRelay: () => () => {}, on: () => () => {}, relay: () => true } }) })
  app.mount(document.body.appendChild(document.createElement('div')))
  await nextTick()
  return { dispatch, room }
}
const typing = () => document.querySelectorAll('input.input, textarea.input').length
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(label))
const hush = () => document.querySelector('.hush')?.textContent ?? ''

const words = () => undercover.reduce(undercover.init(seats(4), 1, undercover.defaultOptions, 0), 0, { type: 'words', civilian: '饺子', undercover: '馄饨' }, ctx).state
const picture = () => draw.reduce(draw.init(seats(4), 1, draw.defaultOptions, 0), 0, { type: 'choose', index: 0 }, ctx).state
const bowl = () => soup.reduce(soup.init(seats(4), 1, {}, 0), 0, { type: 'pick', puzzle: { id: 'a', title: '汤', surface: '有人死了', level: '简单' } }, ctx).state

describe('禁言中', () => {
  it('谁是卧底：轮到他就跳过，引擎认这句话；解除后马上能打字', async () => {
    const s = words(), me = speaker(s)!
    const { dispatch, room } = await sit(UndercoverView, undercover.view!(s, me), me, [`u:${me}`])
    expect([typing(), hush()]).toEqual([0, '禁言中，不能打字'])
    button('跳过发言')!.click()
    expect(dispatch.mock.calls).toEqual([[{ type: 'say', text: SAY }]])
    expect(undercover.validate(s, me, { type: 'say', text: SAY }, ctx)).toBeNull()
    expect(speaker(undercover.reduce(s, me, { type: 'say', text: SAY }, ctx).state)).not.toBe(me)
    room.info = { ...room.info, gagged: [] }; await nextTick()
    expect([typing(), hush()]).toEqual([1, ''])
  })
  it('你画我猜：猜题的只看，画手照常选词和跳过', async () => {
    const s = picture(), artist = drawerOf(s), guesser = (artist + 1) % 4
    await sit(DrawView, draw.view!(s, guesser), guesser, [`u:${guesser}`])
    expect([typing(), hush()]).toEqual([0, '禁言中，不能打字，看大家猜吧'])
    app!.unmount(); document.body.replaceChildren()
    const { dispatch } = await sit(DrawView, draw.view!(s, artist), artist, [`u:${artist}`])
    button('跳过')!.click()
    expect([hush(), dispatch.mock.calls]).toEqual(['', [[{ type: 'giveup' }]]])
  })
  it('海龟汤：不能提问，照样能投票看汤底', async () => {
    const { dispatch } = await sit(SoupView, bowl(), 1, ['u:1'])
    expect([typing(), hush()]).toEqual([0, '禁言中，不能打字。可以看大家问，也能投票看汤底'])
    button('看汤底')!.click(); await nextTick()
    expect(dispatch.mock.calls).toEqual([[{ type: 'giveup' }]])
  })
  it('行动代号：队长的词固定写成「禁言中」，数字自己选，一定过得了规则', async () => {
    const s = codenames.init(seats(4), 1, codenames.defaultOptions, 0), me = clueGiver(s)!
    const { dispatch } = await sit(CodenamesView, codenames.view!(s, me), me, [`u:${me}`])
    expect([typing(), hush()]).toEqual([0, '禁言中，不能打字'])
    document.querySelector<HTMLButtonElement>('[aria-label="增加"]')!.click(); await nextTick()
    button('给出')!.click(); await nextTick()
    expect(dispatch.mock.calls).toEqual([[{ type: 'clue', word: CLUE, count: 3 }]])
    // 词库里没有一个词会和它撞上
    for (let i = 0; i < WORDS.length; i += 25) expect(clueProblem({ ...s, words: WORDS.slice(i, i + 25) }, CLUE, 3)).toBeNull()
  })
})

describe('没被禁言', () => {
  it.each([['别人被禁言', ['u:9']], ['旧后端不给名单', undefined]])('%s：输入框都在', async (_, gagged) => {
    const s = words(), me = speaker(s)!, c = codenames.init(seats(4), 1, codenames.defaultOptions, 0), captain = clueGiver(c)!, p = picture(), guesser = (drawerOf(p) + 1) % 4
    for (const [view, state, seat] of [[UndercoverView, undercover.view!(s, me), me], [DrawView, draw.view!(p, guesser), guesser], [SoupView, bowl(), 1], [CodenamesView, codenames.view!(c, captain), captain]] as const) {
      await sit(view, state, seat, gagged)
      expect([typing(), hush()]).toEqual([1, ''])
      app!.unmount(); document.body.replaceChildren()
    }
  })
})
