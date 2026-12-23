// @vitest-environment jsdom
/** 对局外壳：终局演出期间离开不再弹结算、不再响；UNO 牌堆不被复盘手牌的样式缩小。 */
import { readFileSync } from 'node:fs'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, shallowReactive } from 'vue'

const play = vi.hoisted(() => vi.fn())
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play, vibrate: () => {} }))
// jsdom 没有 matchMedia
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
vi.mock('../../src/design-system/motion', async (load) => ({ ...(await load<object>()), celebrate: async () => {} }))

describe('终局结算', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }); play.mockClear() })
  afterEach(() => { vi.useRealTimers(); document.body.replaceChildren() })

  async function open() {
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default
    const { gameById } = await import('../../src/games/catalog')
    const module = (await import('../../src/games/gomoku/index')).default
    const players = [0, 1].map((seat) => ({ seat, id: `local:${seat}`, name: `P${seat}`, avatar: null, kind: seat ? 'ai' : 'human', difficulty: 'easy', connected: true, autopilot: false }))
    const session = shallowReactive({
      mode: 'local', state: module.engine.init(players as never, 1, module.engine.defaultOptions as never, 0), players, result: null as unknown, mySeat: 0,
      active: [0], isMyTurn: false, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {},
    })
    const app = createApp({ render: () => h(GameTable as never, { meta: gameById('gomoku'), module: { ...module, guide: undefined }, view: defineComponent(() => () => h('div')), session, conn: null }) })
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    await nextTick()
    return { app, session }
  }
  const jingles = () => play.mock.calls.filter(([name]) => name === 'win' || name === 'lose')

  it('留在桌上：演出放完弹出结算并响一声', async () => {
    const { app, session } = await open()
    session.result = { winners: [0] }
    await nextTick()
    expect(jingles()).toHaveLength(0)
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(jingles()).toEqual([['win']])
    expect(document.body.textContent).toContain('你赢了')
    app.unmount()
  })
  it('刚结束就离开：不再响', async () => {
    const { app, session } = await open()
    session.result = { winners: [1] }
    await nextTick()
    app.unmount()
    vi.advanceTimersByTime(5000)
    expect(jingles()).toHaveLength(0)
  })
})

it('UNO 牌堆用到的类名，没有哪条规则会去改它里面 span 的宽度', () => {
  const source = readFileSync('src/games/uno/View.vue', 'utf8')
  const deck = source.match(/class="deck" :class="\{([^}]+)\}"/)![1]!
  const names = ['deck', ...deck.split(',').map((part) => part.split(':')[0]!.trim())]
  expect(names).toContain('open')
  for (const name of names.filter((n) => n !== 'deck')) expect(source).not.toMatch(new RegExp(`\\.${name} span\\s*\\{`))
})
