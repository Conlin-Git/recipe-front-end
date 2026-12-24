// @vitest-environment jsdom
/** 骰子街、花砖、璀璨宝石、卡卡颂、拼布、多米诺：桌景铺在最底下；赢了才演，输了、平局、观战、复盘、安静档都不演，换一局能重来。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowReactive, type App, type Component } from 'vue'
import { setLively } from '../../src/design-system/lively'
import { loadGame } from '../../src/games/core/registry'
import { rngFrom } from '../../src/games/core/rng'
import type { GameResult, PlayerInfo } from '../../src/games/core/types'
import { seats } from './helpers'

/* eslint-disable @typescript-eslint/no-explicit-any */
/** 每款演出时页面上多出来的东西 */
const SHOWS = [['machikoro', '.town-street.lit'], ['azul', '.gleam'], ['splendor', '.court'], ['carcassonne', '.pole'], ['patchwork', '.sleeper'], ['kingdomino', '.fire']] as const
const finals = new Map<string, unknown>()
/** 随便下完一局，拿最后的局面当背景 */
async function finalOf(id: string) {
  if (!finals.has(id)) {
    const { engine } = await loadGame(id as never), rng = rngFrom(5)
    let state = engine.init(seats(2), 5, engine.defaultOptions, 0)
    while (!engine.result(state)) { const seat = engine.active(state)[0]!; state = engine.reduce(state, seat, engine.ai(engine.view?.(state, seat) ?? state, seat, 'easy', rng), { rand: Math.floor(rng() * 2 ** 32), now: 0 }).state }
    finals.set(id, state)
  }
  return finals.get(id)
}
const people = (...kinds: Array<PlayerInfo['kind']>) => kinds.map((kind, seat): PlayerInfo => ({ seat, id: `p${seat}`, name: `P${seat}`, avatar: null, kind, difficulty: 'easy', connected: true, autopilot: false }))
const win = (...winners: number[]): GameResult => ({ winners, scores: [1, 0] })

let app: App | null = null
async function table(id: string, over: object = {}) {
  const module = await loadGame(id as never), { default: View } = await module.view() as { default: Component }
  const session = shallowReactive<any>({ mode: 'local', state: await finalOf(id), players: people('human', 'ai'), mySeat: 0, active: [], isMyTurn: false, result: null, busy: false, dispatch() {}, onEvents: () => () => {}, ...over })
  const root = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => h(View, { session, conn: null }) })
  app.config.warnHandler = (message) => { throw new Error(message) }
  app.mount(root)
  const settle = async () => { await nextTick(); await nextTick() }
  await settle()
  return { root, session, settle }
}
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setLively('normal')
})
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; vi.unstubAllGlobals() })

describe.each(SHOWS)('%s 的桌景', (id, show) => {
  it('铺在最底下，不挡点击；赢了演一次，换一局收起来，再赢再演', async () => {
    const { root, session, settle } = await table(id)
    expect(root.querySelectorAll('.table-scene[aria-hidden="true"] svg')).toHaveLength(1)
    expect(root.querySelector(show)).toBeNull()
    for (let round = 0; round < 2; round++) {
      session.result = win(0)
      await settle()
      expect(root.querySelector(show), `第 ${round + 1} 次赢`).not.toBeNull()
      session.result = null
      await settle()
      expect(root.querySelector(show)).toBeNull()
    }
  })
  it.each([
    ['输了', {}, win(1)], ['打平', {}, win(0, 1)], ['复盘', { mode: 'replay' }, win(0)],
    ['联机时别人赢了', { mode: 'online', players: people('human', 'human') }, win(1)], ['观战', { mode: 'online', mySeat: null, players: people('human', 'human') }, win(0)],
  ])('%s不演', async (_, over, result) => {
    const { root, session, settle } = await table(id, over)
    session.result = result
    await settle()
    expect(root.querySelector(show)).toBeNull()
  })
  it('回来看结果、安静档都不演；联机自己赢了要演', async () => {
    const seen = await table(id, { result: win(0) })
    expect(seen.root.querySelector(show)).toBeNull()
    app!.unmount()
    setLively('quiet')
    const quiet = await table(id)
    quiet.session.result = win(0)
    await quiet.settle()
    expect(quiet.root.querySelector(show)).toBeNull()
    app!.unmount()
    setLively('normal')
    const online = await table(id, { mode: 'online', mySeat: 1, players: people('human', 'human') })
    online.session.result = win(1)
    await online.settle()
    expect(online.root.querySelector(show)).not.toBeNull()
  })
})
