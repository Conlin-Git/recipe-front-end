// @vitest-environment jsdom
/** 聚会、棋类和掌机、放映室的界面：新房规怎么操作、怎么提示，以及只能在界面里修的几处。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App, type Component } from 'vue'

const sounds = vi.hoisted(() => [] as string[])
const media = vi.hoisted(() => ({ hosts: [] as unknown[] }))
const scores = vi.hoisted(() => ({ settle: vi.fn(), draft: vi.fn(), leave: vi.fn() }))
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: (name: string) => { sounds.push(name) }, vibrate: () => {}, audioContext: () => ({}), duck: () => {}, chargeTone: () => ({ set() {}, stop() {} }) }))
vi.mock('../../src/api/party', () => ({ askSoup: vi.fn(), generateSoup: vi.fn(), listSoups: async () => [], revealSoup: vi.fn(), getUndercoverWords: vi.fn() }))
vi.mock('../../src/games/core/rtc', () => ({ rtcSupported: () => true, StreamHost: class { constructor(...args: unknown[]) { media.hosts.push(args) } dispose() {} }, StreamViewer: class { dispose() {} send() {} } }))
vi.mock('../../src/api/rooms', () => ({ getLeaderboard: async () => ({ items: [] }) }))
vi.mock('../../src/utils/scoreBox', () => ({ draftScore: scores.draft, leaveWithScore: scores.leave, newScoreId: () => 'run', settleScore: scores.settle }))
import { createPinia } from 'pinia'
import { toastState } from '../../src/composables/useToast'
import AvalonView from '../../src/games/avalon/View.vue'
import type { Role } from '../../src/games/avalon/data'
import { engine as avalon } from '../../src/games/avalon/engine'
import type { AvalonState } from '../../src/games/avalon/rules'
import CodenamesView from '../../src/games/codenames/View.vue'
import { clueGiver, engine as codenames } from '../../src/games/codenames/engine'
import { engine as draw } from '../../src/games/draw/engine'
import JumpView from '../../src/games/jump/View.vue'
import { JumpWorld } from '../../src/games/jump/world'
import NesView from '../../src/games/nes/View.vue'
import SoupView from '../../src/games/soup/View.vue'
import { engine as soup } from '../../src/games/soup/engine'
import UndercoverView from '../../src/games/undercover/View.vue'
import { engine as undercover, speaker, type UndercoverState } from '../../src/games/undercover/engine'
import WatchView from '../../src/games/watch/View.vue'
import WheelView from '../../src/games/wheel/View.vue'
import { engine as wheel, type WheelState } from '../../src/games/wheel/engine'
import XiangqiView from '../../src/games/xiangqi/View.vue'
import { engine as xiangqi } from '../../src/games/xiangqi/engine'
import { seats, start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
let app: App | null = null
const drop = () => { app?.unmount(); app = null; document.body.replaceChildren() }
beforeEach(() => { sounds.length = media.hosts.length = 0; toastState.list.length = 0 })
afterEach(() => { drop(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
const text = () => document.body.textContent!.replace(/\s+/g, ' ')
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(label))
const type = async (value: string) => { const box = document.querySelector<HTMLInputElement>('input.input')!; box.value = value; box.dispatchEvent(new Event('input')); await nextTick() }
const submit = async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); await flush() }

/** 坐到一桌上：turn(新局面, 事件) 往下走一步 */
async function sit(view: Component, state: any, mySeat: number | null, { n = 4, over = {}, room = {}, players = [] as any[] } = {}) {
  const heard: Array<(events: any[], state: any, before: any) => void> = []
  const people = Array.from({ length: n }, (_, seat) => ({ seat, id: `u:${seat}`, name: `玩家${seat}`, avatar: null, kind: 'human', difficulty: 'normal', connected: true, autopilot: false, away: null, ...players[seat] }))
  const session: any = shallowReactive({ mode: 'online', state, players: people, mySeat, active: [], isMyTurn: false, result: null, busy: false, dispatch: vi.fn(), onEvents: (fn: any) => { heard.push(fn); return () => {} }, ...over })
  const conn = { room: shallowReactive({ you: `u:${mySeat ?? 9}`, info: { host: 'u:0', gagged: [], ...room } }), clockOffset: 0, now: () => Date.now(), onRelay: () => () => {}, on: () => () => {}, relay: () => true }
  app = createApp({ render: () => h(view, { session, conn }) })
  app.use(createPinia())
  app.mount(document.body.appendChild(document.createElement('div')))
  await flush()
  return { session, sent: session.dispatch.mock.calls as any[][], turn: async (next: any, events: any[] = []) => { const before = session.state; session.state = next; heard.forEach((fn) => fn(events, next, before)); await flush() } }
}

describe('谁是卧底', () => {
  const T = Date.now(), ctx = { rand: 5, now: T }
  const deal = (options = {}) => { const s = undercover.init(seats(6), 1, { ...undercover.defaultOptions, blank: true, blankGuess: true, ...options }, T); return undercover.reduce({ ...s, roles: ['civilian', 'civilian', 'civilian', 'civilian', 'undercover', 'blank'] }, 0, { type: 'words', civilian: '饺子', undercover: '包子' }, ctx).state }
  /** 白板刚被投出 */
  const caught = (): UndercoverState => { let s = deal(); while (s.phase === 'describe') s = undercover.reduce(s, speaker(s)!, { type: 'say', text: '好吃' }, ctx).state; for (let i = 0; i < 6; i++) s = undercover.reduce(s, i, { type: 'vote', target: i === 5 ? 0 : 5 }, ctx).state; return s }

  it('说漏了自己的词：当场提醒、不发出去，写好的话留着；说出去轮到别人才清空', async () => {
    let s = deal()
    while (speaker(s) === 5) s = undercover.reduce(s, 5, { type: 'say', text: '好吃' }, ctx).state
    const me = speaker(s)!, word = undercover.view!(s, me).mine!
    const { sent, turn } = await sit(UndercoverView, undercover.view!(s, me), me, { n: 6 })
    const box = () => document.querySelector<HTMLInputElement>('input.input')
    await type(`过年吃${word}`); await submit()
    expect([sent.length, box()!.value, toastState.list.map((t) => t.text)]).toEqual([0, `过年吃${word}`, ['描述里不能出现你的词']])
    await type('过年常吃'); await submit()
    expect([sent, box()!.value]).toEqual([[[{ type: 'say', text: '过年常吃' }]], '过年常吃'])
    const next = undercover.reduce(s, me, { type: 'say', text: '过年常吃' }, ctx)
    await turn(undercover.view!(next.state, me), next.events)
    expect(box()).toBeNull()
    // 下一轮又轮到我：不留上次说过的话
    await turn(undercover.view!({ ...s, round: 2 }, me))
    expect(box()!.value).toBe('')
  })
  it('白板被投出：只有他能猜，别人看到在等什么；倒计时照常走', async () => {
    const s = caught()
    const { sent } = await sit(UndercoverView, undercover.view!(s, 5), 5, { n: 6 })
    expect(text()).toContain('你被投出去了，还能猜一次平民词')
    expect(Number(document.querySelector('.status .num')!.textContent)).toBeGreaterThan(20)
    await type('饺子'); await submit()
    button('不猜了')!.click()
    expect(sent).toEqual([[{ type: 'guess', text: '饺子' }], [{ type: 'pass' }]])
    drop()
    for (const seat of [0, null]) {
      await sit(UndercoverView, undercover.view!(s, seat), seat, { n: 6 })
      expect([text().includes('玩家5是白板，正在猜平民词'), document.querySelector('form'), !!button('不猜了')]).toEqual([true, null, false])
      drop()
    }
  })
  it('禁言的白板不能打字，但能放弃，不会卡住全桌', async () => {
    const { sent } = await sit(UndercoverView, undercover.view!(caught(), 5), 5, { n: 6, room: { gagged: ['u:5'] } })
    expect([document.querySelector('form'), document.querySelector('.hush')!.textContent]).toEqual([null, '禁言中，不能打字'])
    button('不猜了')!.click()
    expect(sent).toEqual([[{ type: 'pass' }]])
  })
  it('结束时说清楚谁赢了：白板独赢、只剩白板、卧底和白板全部出局', async () => {
    const s = caught(), hint = async (state: UndercoverState) => { await sit(UndercoverView, undercover.view!(state, 0), 0, { n: 6 }); const said = document.querySelector('.status strong')!.textContent; drop(); return said }
    const hit = undercover.reduce(s, 5, { type: 'guess', text: '饺子' }, ctx).state, miss = undercover.reduce(s, 5, { type: 'guess', text: '馒头' }, ctx).state
    expect(await hint(hit)).toBe('玩家5猜中了平民词，白板独赢')
    expect(await hint(miss)).toBe('玩家5猜的是「馒头」，没猜中')
    expect(await hint(undercover.reduce(s, 5, { type: 'pass' }, ctx).state)).toBe('玩家5是白板，没有猜')
    expect(await hint({ ...hit, phase: 'over' })).toBe('白板猜中了平民词，独自获胜')
    const end = (alive: boolean[], winner: 'civilian' | 'undercover') => hint({ ...s, phase: 'over', winner, alive })
    expect(await end([true, true, true, true, false, false], 'civilian')).toBe('卧底和白板全部出局，平民获胜')
    expect(await end([true, false, false, false, false, true], 'undercover')).toBe('白板藏到了最后')
    expect(await end([true, true, false, false, true, true], 'undercover')).toBe('卧底和白板藏到了最后')
  })
})

describe('海龟汤', () => {
  const ctx = { rand: 1, now: 0 }, puzzle = { id: 'a', title: '汤', surface: '有人死了', level: '简单' }
  const bowl = (n: number, yes: number[]) => yes.reduce((s, seat) => soup.reduce(s, seat, { type: 'giveup' }, ctx).state, soup.reduce(soup.init(seats(n), 1, {}, 0), 0, { type: 'pick', puzzle }, ctx).state)
  it('曾经投过票的玩家被托管，旧票数过半也必须先同步，再重新判断', async () => {
    const asked = bowl(5, [0, 1, 2])
    const { sent, turn } = await sit(SoupView, asked, 1, { n: 5, players: [{ autopilot: true }] })
    expect(sent).toEqual([[{ type: 'gone', seats: [0] }]])
    expect(button('揭晓汤底')).toBeUndefined()
    await turn(soup.reduce(asked, 1, { type: 'gone', seats: [0] }, ctx).state)
    expect(button('再想想')?.textContent).toContain('2/3')
  })
  it('之前掉线的玩家已回桌，不能按旧人数提前揭晓', async () => {
    const old = { ...bowl(4, [0, 1]), gone: [3] }
    const { sent, turn } = await sit(SoupView, old, 0)
    expect(sent).toEqual([[{ type: 'gone', seats: [] }]])
    expect(button('揭晓汤底')).toBeUndefined()
    await turn({ ...old, gone: [] })
    expect(button('再想想')?.textContent).toContain('2/3')
  })
  it('上一条消息还在等待确认时玩家回座，不再发送过时的离席名单', async () => {
    vi.useFakeTimers()
    const { sent, session } = await sit(SoupView, bowl(4, [0]), 0, { players: [{}, { autopilot: true }], over: { busy: true } })
    session.players = session.players.map((p: any) => ({ ...p, autopilot: false })); session.busy = false
    await vi.advanceTimersByTimeAsync(200)
    expect(sent).toEqual([])
  })
  it('有人走了：第一个同意的人报一声，人回来就撤掉；没人走、还没人同意都不报', async () => {
    const { sent, session, turn } = await sit(SoupView, bowl(4, []), 0, { n: 4, players: [{}, { autopilot: true }, {}, {}] })
    expect(sent).toEqual([])
    const asked = bowl(4, [0])
    await turn(asked)
    expect(sent).toEqual([[{ type: 'gone', seats: [1] }]])
    const told = soup.reduce(asked, 0, { type: 'gone', seats: [1] }, ctx).state
    await turn(told)
    expect(sent).toHaveLength(1)
    session.players = session.players.map((p: any) => ({ ...p, autopilot: false })); await flush()
    expect(sent.at(-1)).toEqual([{ type: 'gone', seats: [] }])
    drop()
    const calm = await sit(SoupView, bowl(4, [0]), 0)
    expect(calm.sent).toEqual([])
    drop()
    // 别人已经在管了，我不用再报
    const second = await sit(SoupView, bowl(4, [0, 1]), 1, { players: [{}, {}, {}, { connected: false }] })
    expect(second.sent).toEqual([])
  })
})

describe('聚餐转盘', () => {
  const ctx = (rand: number) => ({ rand, now: 0 })
  const plate = (options = {}, list: Array<[number, string]> = [[0, '火锅'], [1, '日料']]) => list.reduce((s, [seat, value]) => wheel.reduce(s, seat, { type: 'add', text: value }, ctx(1)).state, wheel.init(seats(3), 1, { per: 5, drop: true, ...options }, 0))
  it('能拿掉别人选项的叉只给房主坐的座位', async () => {
    const crosses = async (hostSeat: number, seat: number) => { await sit(WheelView, plate({ hostSeat }), seat, { n: 3 }); const n = document.querySelectorAll('[aria-label^="拿掉"]').length; drop(); return n }
    expect([await crosses(2, 0), await crosses(2, 1), await crosses(2, 2), await crosses(0, 0)]).toEqual([1, 1, 2, 2])
  })
  it('抽到只剩一个：说「只剩 X 了」，转盘停下不能再转', async () => {
    let s: WheelState = plate()
    const { turn } = await sit(WheelView, s, 0, { n: 3 })
    let r = wheel.reduce(s, 0, { type: 'spin' }, ctx(4)); s = r.state
    await turn(s, r.events)
    const hit = s.items.find((i) => i.id === s.spin!.id)!.text, left = s.items.find((i) => i.text !== hit)!.text
    expect(document.querySelector('.verdict')!.textContent).toContain(hit)
    r = wheel.reduce(s, 0, { type: 'spin' }, ctx(9)); s = r.state
    await turn(s, r.events)
    expect(document.querySelector('.verdict')!.textContent).toContain(`只剩 ${left} 了`)
    expect(document.querySelector<HTMLButtonElement>('.go')!.disabled).toBe(true)
    drop()
    // 刚进来的人看到的也一样
    await sit(WheelView, s, null, { n: 3 })
    expect(document.querySelector('.verdict')!.textContent).toContain(`只剩 ${left} 了`)
  })
})

describe('中国象棋', () => {
  it('让子局：棋盘上正好少那几个子，走过以后也不多不少；开局说明让了什么', async () => {
    for (const [odds, count, name] of [['none', 32, ''], ['horse', 31, '红方让左马'], ['horses', 30, '红方让双马'], ['rook', 31, '红方让左车']] as const) {
      let s = start(xiangqi, 2, { odds }).state
      const { turn } = await sit(XiangqiView, s, 0, { n: 2, over: { isMyTurn: true } })
      const men = () => document.querySelectorAll('.man:not(.victim)').length
      expect([men(), document.querySelector('.note')!.textContent!.startsWith(`${name}${name ? '，' : ''}轮到你走`)], odds).toEqual([count, true])
      for (const [from, to] of [[64, 67], [25, 22], [67, 31]]) { const r = xiangqi.reduce(s, s.turn, { type: 'move', from: from!, to: to! }, { rand: 1, now: 0 }); s = r.state; await turn(s, []) }
      expect(men(), odds).toBe(count - 1)
      expect(document.querySelector('.note')!.textContent).not.toContain('让')
      drop()
    }
  })
})

describe('行动代号', () => {
  const init = (seconds: number, now = Date.now()) => codenames.init(seats(4), 1, { ...codenames.defaultOptions, seconds }, now)
  it('限时才显示倒计时；单机停过的时间不算', async () => {
    const chip = async (seconds: number, over = {}) => { const s = init(seconds), me = clueGiver(s)!; await sit(CodenamesView, codenames.view!(s, me), me, { over }); const shown = document.querySelector('.left-time')?.textContent ?? ''; drop(); return shown }
    expect(await chip(0)).toBe('')
    expect(await chip(90)).toBe('90 秒')
    expect(await chip(90, { lag: 60_000 })).toBe('150 秒')
    expect(await chip(90, { mode: 'replay' })).toBe('')
  })
  it('超时说一声发生了什么', async () => {
    const s = init(90, 0), me = clueGiver(s)!, { turn } = await sit(CodenamesView, codenames.view!(s, me), me)
    const r = codenames.reduce(s, 0, { type: 'time' }, { rand: 3, now: 90_000 })
    await turn(codenames.view!(r.state, me), r.events)
    expect(document.querySelector('.tip')!.textContent).toContain('时间到，系统替')
    expect(sounds).toEqual(expect.arrayContaining(['alarm', 'stamp']))
  })
})

describe('阿瓦隆：湖中仙女', () => {
  const ROLES: Role[] = ['loyal', 'percival', 'merlin', 'loyal', 'assassin', 'morgana', 'oberon']
  const ctx = { rand: 7, now: 1000 }
  const table = (): AvalonState => ({ ...avalon.init(seats(7), 3, { ...avalon.defaultOptions, lady: true }, 0), roles: ROLES, leader: 1, phase: 'lady', round: 2, lady: { held: [2, 0], looks: [{ after: 1, by: 2, seat: 0, camp: 'good' }] } })
  const seat = (n: number) => document.querySelector(`[data-seat="${n}"]`)!
  it('拿着它的人点一个人再确认；不能点自己和拿过的人', async () => {
    const s = table(), { sent } = await sit(AvalonView, avalon.view!(s, 0), 0, { n: 7, over: { isMyTurn: true } })
    expect(text()).toContain('用湖中仙女查一个人，结果只有你看得到')
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => !!seat(n).querySelector('button.can'))).toEqual([false, true, false, true, true, true, true])
    expect([...document.querySelectorAll('[data-lady]')].map((el) => el.closest('[data-seat]')!.getAttribute('data-seat'))).toEqual(['0'])
    seat(4).querySelector('button')!.click(); await nextTick()
    document.querySelector<HTMLButtonElement>('[data-act="look"]')!.click()
    expect(sent).toEqual([[{ type: 'look', seat: 4 }]])
  })
  it('查到的结果不直接摆在桌上：自己按住身份卡才看得到，别人什么都看不到', async () => {
    const s = table(), r = avalon.reduce(s, 0, { type: 'look', seat: 4 }, ctx)
    vi.useFakeTimers()
    const after = async (viewer: number | null) => {
      const { turn } = await sit(AvalonView, avalon.view!(s, viewer), viewer, { n: 7 })
      await turn(avalon.view!(r.state, viewer), avalon.viewEvents!(r.events, viewer, r.state))
      await vi.advanceTimersByTimeAsync(4000); await flush()
    }
    await after(0)
    expect(document.querySelector('.id-panel')).toBeNull()
    expect(seat(4).textContent).not.toContain('坏人')
    expect(text()).toContain('按住身份卡，看湖中仙女查到了什么')
    expect([...document.querySelectorAll('[data-lady]')].map((el) => el.closest('[data-seat]')!.getAttribute('data-seat'))).toEqual(['4'])
    document.querySelector('[data-id-card]')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    await vi.advanceTimersByTimeAsync(400); await flush()
    expect(document.querySelector('.id-panel')!.textContent!.replace(/\s+/g, '')).toContain('湖中仙女查到的5玩家4坏人')
    drop()
    for (const viewer of [3, null]) {
      await after(viewer)
      document.querySelector('[data-id-card]')?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
      await vi.advanceTimersByTimeAsync(400); await flush()
      expect(text()).not.toContain('湖中仙女查到的')
      expect(seat(4).textContent).not.toMatch(/好人|坏人/)
      drop()
    }
  })
})

describe('掌机', () => {
  it('换机种只听房主的；对象自带的名字不会弄崩 2P 的页面', async () => {
    const relays = new Map<string, (data: unknown, from: string) => void>()
    vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {})
    const info = { host: 'u:0', seats: [{ kind: 'human', id: 'u:0' }, { kind: 'human', id: 'u:1' }], spectators: [] }
    const conn = { code: 'AB12', isHost: false, mySeat: 1, chat: [], room: shallowReactive({ you: 'u:1', info }), onRelay: (kind: string, fn: any) => { relays.set(kind, fn); return () => {} }, on: () => () => {}, relay: () => true }
    app = createApp({ render: () => h(NesView as any, { conn, meta: { id: 'nes', name: '小霸王' } }) })
    app.config.warnHandler = () => {}
    app.use(createPinia()); app.mount(document.body.appendChild(document.createElement('div'))); await flush()
    const tell = async (system: unknown, from = 'u:0') => { relays.get('nes-meta')!({ system }, from); await flush() }
    const before = document.body.innerHTML
    for (const odd of ['constructor', 'toString', '__proto__', 5, null, {}, ['sfc']]) await tell(odd)
    await tell('sfc', 'u:2')
    expect(document.body.innerHTML).toBe(before)
    await tell('sfc')
    expect(document.body.innerHTML).not.toBe(before)
  })
})

describe('跳一跳', () => {
  it('分数再高也按 100 万交', async () => {
    const canvas = () => new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : String(k).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k as string] = v; return true } })
    HTMLCanvasElement.prototype.getContext = canvas as never
    vi.stubGlobal('Path2D', class {}); vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {})
    scores.settle.mockResolvedValue({ ok: true, best: 1, record: false, unlocked: [] })
    let world: any
    const reset = JumpWorld.prototype.reset
    vi.spyOn(JumpWorld.prototype, 'reset').mockImplementation(function (this: any) { world = this; reset.call(this) })
    app = createApp({ render: () => h(JumpView as any, { conn: null, meta: { id: 'jump', name: '跳一跳' }, rules: [] }) })
    app.use(createPinia()); app.mount(document.body.appendChild(document.createElement('div'))); await flush()
    world.events.score(1_284_482, 9); world.events.over(1_284_482, 1500); await flush()
    expect([scores.draft.mock.calls.at(-1)![0].score, scores.settle.mock.calls.at(-1)![0].score]).toEqual([1_000_000, 1_000_000])
    world.events.score(5001, 2); world.events.over(5001, 300); await flush()
    expect(scores.settle.mock.calls.at(-1)![0].score).toBe(5001)
  })
})

describe('放映室', () => {
  const playing = { ended: false, duration: 100, currentTime: 100 }
  async function open(host = true) {
    const relays = new Map<string, (data: any, from: string) => void>(), sent: any[] = []
    for (const [key, get] of [['ended', () => playing.ended], ['duration', () => playing.duration], ['readyState', () => 4]] as const) Object.defineProperty(HTMLMediaElement.prototype, key, { configurable: true, get })
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get: () => playing.currentTime, set: (v: number) => { playing.currentTime = v; playing.ended = false } })
    for (const name of ['play', 'pause', 'load'] as const) HTMLMediaElement.prototype[name] = vi.fn(async () => {}) as never
    Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', { configurable: true, writable: true, value: null })
    const info = shallowReactive({ host: host ? 'u:0' : 'u:1', seats: [{ kind: 'human', id: 'u:0', connected: true, name: '我' }], spectators: [] })
    const conn = shallowReactive({ code: 'AB12', get isHost() { return info.host === 'u:0' }, chat: [], room: shallowReactive({ you: 'u:0', info }), now: () => Date.now(), clockOffset: 0, send: () => true, onRelay: (kind: string, fn: any) => { relays.set(kind, fn); return () => {} }, on: () => () => {}, relay: (_kind: string, data: any) => { sent.push(data); return true } })
    app = createApp({ render: () => h(WatchView as any, { conn, meta: { id: 'watch', name: '放映室' }, rules: [] }) })
    app.config.warnHandler = () => {}
    app.use(createPinia()); app.mount(document.body.appendChild(document.createElement('div'))); await flush()
    return { relays, sent, info, states: () => sent.filter((p) => p.k === 'state').map((p) => p.state) }
  }
  it('播完再点播放：从头开始；没播完还是从停的地方接着', async () => {
    const { states } = await open()
    const box = document.querySelector<HTMLInputElement>('input[aria-label="影音链接"]')!
    box.value = 'https://example.com/a.mp4'; box.dispatchEvent(new Event('input')); await nextTick(); await submit()
    const toggle = async () => { document.querySelector<HTMLButtonElement>('.controls .icon-button')!.click(); await flush() }
    Object.assign(playing, { currentTime: 100, ended: true })
    await toggle()
    expect(states().at(-1)).toMatchObject({ paused: false, position: 0 })
    expect(playing.currentTime).toBeLessThan(1)
    playing.currentTime = 40
    await toggle(); expect(states().at(-1)).toMatchObject({ paused: true, position: 40 })
    await toggle(); expect(states().at(-1)).toMatchObject({ paused: false, position: 40 })
  })
  it('挑共享窗口的工夫里离开了、或者没有控制权了：采集马上停掉，不算开始共享', async () => {
    const track = () => ({ stop: vi.fn(), addEventListener: vi.fn() })
    const start = async (host: boolean) => {
      const tracks = [track(), track()]; let give!: (s: unknown) => void
      vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: { getDisplayMedia: () => new Promise((r) => { give = r }) } }))
      const room = await open(host)
      button('共享标签页')!.click(); await flush()
      return { ...room, tracks, give: async () => { give({ getTracks: () => tracks, getAudioTracks: () => [tracks[0]], getVideoTracks: () => [tracks[1]] }); await flush() } }
    }
    const left = await start(true)
    drop()
    const told = left.sent.length
    await left.give()
    expect([left.tracks.every((t) => t.stop.mock.calls.length === 1), left.sent.length, media.hosts.length]).toEqual([true, told, 0])
    // 别人当房主，他收回了控制权
    const lost = await start(false)
    lost.relays.get('watch')!({ k: 'state', state: { rev: 5, source: null, paused: true, position: 0, at: 0, rate: 1, open: false } }, 'u:1'); await flush()
    await lost.give()
    expect([lost.tracks.every((t) => t.stop.mock.calls.length === 1), media.hosts.length, toastState.list.length]).toEqual([true, 0, 1])
    drop()
    const fine = await start(true)
    await fine.give()
    expect([fine.tracks.some((t) => t.stop.mock.calls.length > 0), media.hosts.length, fine.states().at(-1).source]).toEqual([false, 1, { kind: 'share', by: 'u:0' }])
  })
})

it('你画我猜：画手正画着，别人看到的是「正在画」，没有催他的铃；猜题的人想久了照样能催', async () => {
  const { default: PlayerStrip } = await import('../../src/components/games/PlayerStrip.vue'), { default: game } = await import('../../src/games/draw/index')
  let s = draw.init(seats(3), 1, draw.defaultOptions, 0)
  s = draw.reduce(s, 0, { type: 'choose', index: 0 }, { rand: 1, now: 0 }).state
  expect([game.busy(s), game.busy({ ...s, phase: 'choose' } as never)]).toEqual([{ 0: '正在画' }, {}])
  const players = seats(3).map((p) => ({ ...p, id: `g:${p.seat}`, avatar: null, difficulty: 'normal', connected: true, autopilot: false }))
  const host = document.body.appendChild(document.createElement('div')), app = createApp({ render: () => h(PlayerStrip as never, { players, active: draw.active(s), me: 1, canNudge: true, turnAt: Date.now() - 25_000, busy: game.busy(s) }) })
  app.mount(host)
  const rows = [...host.querySelectorAll('li')].map((li) => [li.textContent!.includes('正在画'), !!li.querySelector('.call')])
  expect(rows).toEqual([[true, false], [false, false], [false, true]])
  app.unmount()
})
