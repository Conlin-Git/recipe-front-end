// @vitest-environment jsdom
/** 用户拍板的几条：炸弹克星猜错要报号、输的人不能靠断线让方块对战作废、打字上限、联机不列大模型开关、大师档要真比普通强。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { rngFrom } from '../../src/games/core/rng'
import type { Difficulty, GameEngine } from '../../src/games/core/types'
import codenames from '../../src/games/codenames'
import { engine as relay, kind, left, pair, unpack, type State as Relay } from '../../src/games/relay/engine'
import RelayView from '../../src/games/relay/View.vue'
import { crossCheck, DuelLog, type Audit } from '../../src/games/tetris/duelProof'
import { drive } from '../../src/games/tetris/bot'
import { engine as blocks, reportOf, SETTLE, type Action, type State as Duel } from '../../src/games/tetris/engine'
import { holeOf } from '../../src/games/tetris/net'
import { STEP, Tetris } from '../../src/games/tetris/sim'
import { Duel as Player } from '../../src/games/tetris/versus'
import type { RoomConnection } from '../../src/games/core/connection'
import { engine as burrow } from '../../src/games/burrow/engine'
import { engine as tidebag } from '../../src/games/tidebag/engine'
import { engine as tinfort, valueAt, worths } from '../../src/games/tinfort/engine'
import { engine as typing } from '../../src/games/typing/engine'
import { topSpeed } from '../../src/games/typing/texts'
import { seats, start } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('../../src/design-system/sound', () => ({ play: vi.fn(), vibrate: vi.fn() }))
vi.mock('../../src/components/games/GameLeaderboard.vue', () => ({ default: { render: () => null } }))
let app: App | undefined
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => { app?.unmount(); app = undefined; document.body.replaceChildren(); vi.unstubAllGlobals() })
const ctx = { rand: 1, now: 0 }
const flush = async () => { for (let i = 0; i < 10; i++) { await Promise.resolve(); await nextTick() } }

describe('炸弹克星：配错要报号', () => {
  /** 开局标记走完，轮到 0 号；找一对配不上又不是红线的 */
  function missed(): { before: Relay; after: Relay; own: number; target: number } {
    let s = start(relay, 3, { mission: 1 } as any, 4).state as Relay
    while (s.marking) s = relay.reduce(s, s.turn, relay.ai(relay.view!(s, s.turn), s.turn, 'normal', rngFrom(1)), ctx).state
    for (const own of left(s, 0)) for (const target of left(s, 1)) {
      if (s.wires[target]!.known || kind(s.wires[own]!.value) === kind(s.wires[target]!.value) || relay.validate(s, 0, pair(own, target), ctx)) continue
      return { before: s, after: relay.reduce(s, 0, pair(own, target), ctx).state, own, target }
    }
    throw new Error('没找到')
  }
  it('全桌都听到报的是几，号码留在桌上', async () => {
    const { before, after, own } = missed(), k = kind(before.wires[own]!.value)
    expect(after.news).toContain(`1 号报 ${k}，未匹配`)
    for (const who of [1, 2, null]) expect(relay.view!(after, who).said).toEqual([[k], [], []])
    // 除了报出来的号码，别的还是看不到
    expect(relay.view!(after, 2).wires[own]!.value).toBe(-1)
    const session = shallowReactive<any>({ mode: 'online', state: relay.view!(after, 2), mySeat: 2, active: [after.turn], isMyTurn: false, players: seats(3).map((p) => ({ ...p, id: String(p.seat), avatar: null, connected: true })), result: null, busy: false, dispatch() {}, onEvents: () => () => {} })
    const host = document.body.appendChild(document.createElement('div'))
    app = createApp(RelayView, { session, conn: null }); app.mount(host); await nextTick()
    expect(host.querySelector('.said')!.textContent!.replace(/\s+/g, ' ')).toContain(`1号 ${k}`)
    session.state = relay.view!(before, 2); await nextTick()
    expect(host.querySelector('.said')).toBeNull()
  })
  it('这个号码剪掉一根就不再挂着，不管是谁剪的', () => {
    const { after, own } = missed(), v = after.wires[own]!.value
    const mate = after.wires.findIndex((w) => w.owner === 1 && !w.cut && w.value === v)
    const s: Relay = JSON.parse(JSON.stringify(after))
    const i = mate >= 0 ? mate : s.wires.findIndex((w) => w.owner === 1 && !w.cut)
    s.wires[i]!.value = v; s.turn = 1
    expect(relay.validate(s, 1, pair(i, own), ctx)).toBeNull()
    expect(relay.reduce(s, 1, pair(i, own), ctx).state.said![0]).toEqual([])
  })
  it('AI 听得见：队友报过的号码自己也有，就去配他那一架', () => {
    let s = start(relay, 3, { mission: 1 } as any, 38).state as Relay
    while (s.marking) s = relay.reduce(s, s.turn, relay.ai(relay.view!(s, s.turn), s.turn, 'normal', rngFrom(1)), ctx).state
    s = relay.reduce(s, 0, pair(2, 12), ctx).state
    const go = (t: Relay) => { const [mine, target] = unpack((relay.ai(relay.view!(t, 1), 1, 'hard', () => 0) as { at: number }).at); return { same: kind(s.wires[mine]!.value) === s.said![0]![0], from: s.wires[target]!.owner } }
    expect(s.turn).toBe(1)
    expect(go(s)).toEqual({ same: true, from: 0 })
    expect(go({ ...s, said: undefined }).from).toBe(2)
  })
})

describe('方块对战：漏收攻击', () => {
  const SEED = 23
  /** 打 until 毫秒然后撒手，直到 stop；heed 之前收到的对手攻击照收，之后的一律没收到 */
  function run(seat: number, until: number, stop: number, foe: Audit['out'] = [], heed = Infinity) {
    const game = new Tetris(SEED, true), log = new DuelLog(game), out: Audit['out'] = []
    game.onAttack = (lines, t) => { out.push({ t, lines }) }
    const move = drive(game, 60); let seq = 0
    for (let t = STEP; t <= stop && !game.dead; t += STEP) {
      while (foe[seq] && foe[seq]!.t + 100 <= t) { const a = foe[seq++]!; if (a.t < heed) game.input({ t, junk: a.lines, seq, hole: holeOf(SEED, seat, seq) }) }
      if (t < until && t % 20 === 0) move(t)
      game.advance(t)
    }
    return { game, out, report: reportOf(game), trace: log.save() }
  }
  const fresh = () => ({ ...blocks.init(seats(2), SEED, {}, 0), verified: true }) as Duel
  const act = (s: Duel, seat: number, a: Action) => { const c = { rand: 1, now: 300_000 }; expect(blocks.validate(s, seat, a, c)).toBeNull(); return blocks.reduce(s, seat, a, c).state }
  const dead = (r: ReturnType<typeof run>): Action => ({ type: 'dead', me: r.report, foe: null, trace: r.trace })
  const alive = (r: ReturnType<typeof run>): Action => ({ type: 'alive', me: r.report, foe: null, trace: r.trace })

  it('输的人断线漏收了攻击，照样判输，不作废', () => {
    const strong = run(0, 40_000, 40_000)
    expect(strong.out.length).toBeGreaterThan(0)
    // 他打 5 秒就撒手，最后几批攻击都没收到
    const weak = run(1, 5_000, 200_000, strong.out, 0)
    expect(weak.game.dead).toBe(true)
    const winner = run(0, weak.report.ms + 1000, Math.ceil((weak.report.ms + 1000) / STEP) * STEP)
    expect(winner.game.dead).toBe(false)
    expect(winner.out.filter((b) => b.t + 1500 <= weak.report.ms).length, '真的有漏收的').toBeGreaterThan(0)
    const end = act(act(fresh(), 1, dead(weak)), 0, alive(winner))
    expect(end.over).toMatchObject({ winners: [0] })
    expect(end.over!.unranked).toBeUndefined()
  })
  it('赢的人漏收了攻击，不知道他本来撑不撑得住，还是不计胜负', () => {
    const loser = run(0, 30_000, 200_000)
    expect(loser.game.dead).toBe(true)
    const lucky = run(1, loser.report.ms + 500, Math.ceil((loser.report.ms + 500) / STEP) * STEP, loser.out, 0)
    expect(loser.out.length).toBeGreaterThan(0); expect(lucky.game.dead).toBe(false)
    expect(act(act(fresh(), 0, dead(loser)), 1, alive(lucky)).over).toMatchObject({ winners: [], unranked: true })
  })
  it('赢家断线回来，对手报完就走了：照随局面发来的记录补齐漏收的攻击，正常判赢', () => {
    vi.useFakeTimers(); vi.setSystemTime(1_800_000_000_000)
    try {
      const opened = Date.now(), loser = run(0, 30_000, 200_000)
      const lines = loser.out.reduce((n, b) => n + b.lines, 0)
      expect(lines).toBeGreaterThan(0)
      let s = { ...blocks.init(seats(2), SEED, {}, opened), verified: true } as Duel
      vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} })
      // 对手已经不在：一条消息都不会再来
      const conn = { status: { phase: 'open' }, now: () => Date.now(), onRelay: () => () => {}, relay: () => true } as unknown as RoomConnection
      const mine = new Player({ conn, seat: 1, foe: 'u:1', seed: SEED, startAt: s.startAt }), move = drive(mine.game, 60)
      for (let t = 0; t < s.startAt - opened + loser.report.ms + 200; t += 20) { vi.advanceTimersByTime(20); if (t > 4000 && t % 40 === 0) move(mine.elapsed()); mine.tick() }
      s = blocks.reduce(s, 0, dead(loser), { rand: 1, now: Date.now() }).state
      expect(mine.verdict(s), '先把漏的收下').toBeNull()
      vi.advanceTimersByTime(20); mine.tick()
      const a = mine.verdict(s)!, c = { rand: 1, now: Date.now() }
      expect(a.type).toBe('alive'); expect(blocks.validate(s, 1, a, c)).toBeNull()
      const end = blocks.reduce(s, 1, a, c).state
      expect(end.over).toMatchObject({ winners: [1] }); expect(end.over!.unranked).toBeUndefined()
      mine.dispose()
    } finally { vi.useRealTimers() }
  })
  it('对手顶死后不交记录就离开，不能算赢；没人顶死时离开仍是认输', () => {
    const s = act(fresh(), 0, dead(run(0, 5_000, 200_000)))
    expect(act(s, 1, { type: 'quit' }).over).toMatchObject({ winners: [], unranked: true })
    const early = act(fresh(), 1, { type: 'quit' })
    expect(act(early, 0, alive(run(0, 3_000, 3_000))).over).toMatchObject({ winners: [0] })
  })
  it('被房主请出去的不算认输，这局不计胜负；复盘也是同一个结果', () => {
    const s = act(fresh(), 1, { type: 'quit', ousted: true })
    expect(s.over).toEqual({ winners: [], unranked: true, reason: '有一方被请出房间，本局不计胜负' })
    expect(blocks.result(s)).toMatchObject({ unranked: true })
    // 对手刚顶死，房主就把人踢了，也一样
    expect(act(act(fresh(), 0, dead(run(0, 5_000, 200_000))), 1, { type: 'quit', ousted: true }).over).toMatchObject({ winners: [], unranked: true })
  })
  it('只有「没收到」算漏收；凭空多出来、数目不对的仍是坏记录', () => {
    const sender: Audit = { ms: 9000, out: [{ t: 100, lines: 2 }, { t: 5000, lines: 1 }], received: [] }
    const got = (...received: Audit['received']) => crossCheck({ ms: 9000, out: [], received }, sender)
    const first = { seq: 1, t: 200, lines: 2, sync: false }
    expect(got(first, { seq: 2, t: 5100, lines: 1, sync: false })).toBe('ok')
    expect(got(first)).toBe('missed'); expect(got()).toBe('missed')
    expect(got({ ...first, lines: 4 })).toBe('bad'); expect(got(first, { seq: 3, t: 6000, lines: 1, sync: false })).toBe('bad')
  })
  it('顶死后多等一会儿断线的对手', () => {
    const s = act(fresh(), 1, dead(run(1, 5_000, 200_000)))
    expect(SETTLE).toBe(10_000)
    expect(blocks.deadline!(s)).toMatchObject({ at: 300_000 + SETTLE, seat: 0, action: { type: 'settle' } })
  })
})

it('打字：古诗词放宽到 400 字/分，代码仍是 260 WPM，再快照样退回', () => {
  expect([topSpeed('poem'), topSpeed('code')]).toEqual([400, 260])
  const s = typing.init(seats(2), 1, { mode: 'poem', seconds: 60 }, 0), at = { rand: 1, now: s.endAt }
  const done = (n: number) => typing.validate(s, 0, { type: 'finish', correct: n, keys: n, wrong: 0 }, at)
  expect([done(261), done(400), done(401)]).toEqual([null, null, '这个速度不太像人类'])
  const c = typing.init(seats(2), 1, { mode: 'code', seconds: 60 }, 0)
  expect(typing.validate(c, 0, { type: 'finish', correct: 1300, keys: 1300, wrong: 0 }, at)).toBeNull()
  expect(typing.validate(c, 0, { type: 'finish', correct: 1305, keys: 1305, wrong: 0 }, at)).toBeTruthy()
})

it('行动代号：大模型开关只在自己玩时列出来，开联机房不带过去', async () => {
  expect(codenames.options!.find((f) => f.key === 'llm')).toMatchObject({ soloOnly: true })
  const [{ default: Setup }, { gameById }, { useAuthStore }] = await Promise.all([import('../../src/components/games/GameSetup.vue'), import('../../src/games/catalog'), import('../../src/stores/auth')])
  const pinia = createPinia(); setActivePinia(pinia); useAuthStore().token = 't'
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }); await router.push('/')
  const create = vi.fn(), solo = vi.fn()
  app = createApp({ render: () => h(Setup as never, { meta: gameById('codenames'), module: codenames, onCreate: create, onSolo: solo }) })
  app.use(pinia).use(router).mount(document.body.appendChild(document.createElement('div'))); await flush()
  const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)
  const button = (t: string) => [...document.querySelectorAll<HTMLElement>('button,[role=radio]')].find((b) => b.textContent!.trim().startsWith(t))!
  const panel = async () => { if (!$('[data-option=seconds]')) { $('.house')!.click(); await flush() } }
  const shut = async () => { button('就这样')?.click(); await vi.waitFor(() => { if ($('[role=dialog]')) throw new Error('还没关') }, { timeout: 3000, interval: 20 }) }
  await panel()
  const row = $('[data-option=llm]')!
  ;(row.matches('[role=switch]') ? row : row.querySelector<HTMLElement>('[role=switch]') ?? row).click(); await flush()
  await shut()
  $<HTMLFormElement>('form')!.requestSubmit(); await flush()
  expect(solo.mock.calls[0]![0].options.llm).toBe(true)
  button('和朋友联机')!.click(); await flush(); await panel()
  expect($('[data-option=seconds]')).toBeTruthy(); expect($('[data-option=llm]')).toBeNull()
  await shut()
  $<HTMLFormElement>('form')!.requestSubmit(); await flush()
  expect(create.mock.calls[0]![0].options.llm).toBeFalsy()
})

it('样式名不和 Tailwind 会把东西藏起来的工具类重名', () => {
  // 炸弹克星曾把没公开的线叫 hidden，撞上全站的 .hidden { display: none }，队友的线一根都看不见
  const files = import.meta.glob('../../src/**/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const clash = Object.entries(files).flatMap(([file, text]) => {
    const template = text.slice(text.indexOf('<template>'), text.lastIndexOf('</template>'))
    const plain = [...template.matchAll(/(?<![:\w-])class="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/))
    const bound = [...template.matchAll(/:class="([^"]*)"/g)].flatMap((m) => [...m[1]!.matchAll(/[{,]\s*'?([\w-]+)'?\s*(?=[:,}])/g)].map((x) => x[1]!))
    return [...plain, ...bound].filter((c) => ['hidden', 'invisible', 'collapse'].includes(c)).map((c) => `${file} ${c}`)
  })
  expect(Object.keys(files).length).toBeGreaterThan(300)
  expect(clash).toEqual([])
})

describe('大师档', () => {
  function duel(engine: GameEngine<any, any, any>, n: number, games: number, options: object = {}) {
    let won = 0
    for (let g = 0; g < games; g++) {
      const master = g % n, rng = rngFrom(g * 7919 + 5)
      let s = engine.init(seats(n), 300 + g, { ...engine.defaultOptions, ...options }, 0)
      while (!engine.result(s)) {
        const p = engine.active(s)[0]!, level: Difficulty = p === master ? 'hard' : 'normal'
        const a = engine.ai(engine.view ? engine.view(s, p) : s, p, level, rng)
        expect(engine.validate(s, p, a, ctx)).toBeNull()
        s = engine.reduce(s, p, a, { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state
      }
      const { winners } = engine.result(s)!
      if (winners.includes(master)) won += 1 / winners.length
    }
    return won / games
  }
  // 种子固定，结果每次一样；门槛留了余量，大样本胜率写在提交说明里
  it('铁皮前线：不再输给普通档', () => { expect(duel(tinfort, 2, 24)).toBeGreaterThan(0.58) })
  it('铁皮前线：一次算完的地块分和逐格算的一样', () => {
    const rng = rngFrom(9)
    let linked = 0
    for (let g = 0; g < 400; g++) {
      const s = { ...start(tinfort, 2, { extVersion: 1, xSupplyChain: 2 } as any, 1).state, units: Array.from({ length: 16 }, () => Math.floor(rng() * 7) - 3) }
      const each = s.units.map((_, i) => valueAt(s, i))
      expect(worths(s)).toEqual(each)
      linked += each.filter((v) => v > 3).length
    }
    expect(linked).toBeGreaterThan(50)
  })
  it('7 连翻、萝卜接力：三人局明显高过三分之一', () => {
    expect(duel(tidebag, 3, 300)).toBeGreaterThan(0.37)
    expect(duel(burrow, 3, 300)).toBeGreaterThan(0.37)
  })
  it('7 连翻：只看得见的牌，牌堆顺序换了也不改主意', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s: any = start(tidebag, 3, {}, seed).state, p = tidebag.active(s)[0]!
      const other = { ...s, pile: [...s.pile].reverse() }
      expect(tidebag.ai(tidebag.view!(s, p), p, 'hard', rngFrom(1))).toEqual(tidebag.ai(tidebag.view!(other, p), p, 'hard', rngFrom(1)))
    }
  })
})
