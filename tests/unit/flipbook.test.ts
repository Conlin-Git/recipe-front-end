// @vitest-environment jsdom
/** 名局翻页书与四季桌布：最后十步怎么取、长图怎么排、照不出盘面时怎么退，以及结算弹窗里的入口。 */
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, shallowReactive } from 'vue'
import { rngFrom } from '../../src/games/core/rng'
import type { ReplayData } from '../../src/games/core/session'
import type { PlayerInfo } from '../../src/games/core/types'

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: () => {}, playAt: () => {}, vibrate: () => {} }))
vi.mock('../../src/design-system/motion', async (load) => ({ ...(await load<object>()), celebrate: async () => {} }))
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })) })
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.replaceChildren() })

const people = (n: number): PlayerInfo[] => Array.from({ length: n }, (_, seat) => ({ seat, id: `u:${seat}`, name: seat ? ['', '小麦', '阿橘', '团子'][seat]! : '康林', avatar: null, kind: seat ? 'ai' : 'human', difficulty: 'easy', connected: true, autopilot: false }))
/** AI 自己下完一局五子棋，留下日志 */
async function gomoku() {
  const module = (await import('../../src/games/gomoku/index')).default as any, { engine } = module, players = people(2), log: ReplayData['log'] = [], rng = rngFrom(5)
  let state = engine.init(players as never, 3, engine.defaultOptions, 0)
  for (let i = 0; !engine.result(state) && i < 300; i++) { const seat = engine.active(state)[0]!, action = engine.ai(state, seat, 'easy', rng), ctx = { rand: i, now: i }; log.push({ seat, action, ...ctx }); state = engine.reduce(state, seat, action, ctx).state }
  return { module, players, state, result: engine.result(state)!, data: { players, seed: 3, options: engine.defaultOptions, startedAt: 0, log } as ReplayData }
}

describe('最后十步', () => {
  it('取最后十步，盘面是那一步之后的样子，解说拿的是那一步之前的局面', async () => {
    const { lastSteps } = await import('../../src/utils/flipbook'), g = await gomoku(), end = g.data.log.length
    const count = (s: any) => s.board.flat().filter(Boolean).length, seen: number[] = []
    const steps = lastSteps(g.module, g.data, (state, seat) => { seen.push(count(state)); return `座位 ${seat}` })!
    expect(steps.map((s) => s.n)).toEqual(Array.from({ length: 10 }, (_, i) => end - 9 + i))
    expect(steps.map((s) => count(s.state))).toEqual(steps.map((s) => s.n))
    expect(seen).toEqual(steps.map((s) => s.n - 1))
    expect(steps.at(-1)).toMatchObject({ seat: g.data.log.at(-1)!.seat, text: `座位 ${g.data.log.at(-1)!.seat}`, view: null })
  })
  it('步数不够就有几步收几步；没有解说写「第 N 步」', async () => {
    const { lastSteps } = await import('../../src/utils/flipbook'), g = await gomoku(), end = g.data.log.length
    expect(lastSteps(g.module, g.data, () => undefined, 999)).toHaveLength(end)
    expect(lastSteps(g.module, g.data, () => undefined, 2)!.map((s) => s.text)).toEqual([`第 ${end - 1} 步`, `第 ${end} 步`])
  })
  it('没有步骤、重放走不到终局，都不能冒充最后十步', async () => {
    const { lastSteps } = await import('../../src/utils/flipbook'), g = await gomoku()
    expect(lastSteps(g.module, { ...g.data, log: [] }, () => '')).toBeNull()
    expect(lastSteps(g.module, { ...g.data, log: g.data.log.slice(0, -1) }, () => '')).toBeNull()
    expect(lastSteps(g.module, { ...g.data, log: [g.data.log[0]!, ...g.data.log] }, () => '')).toBeNull()
  })
})

describe('封面和长图', () => {
  it('发给别人看的封面写名字，不写「你赢了」；平局、没有赢家、一队人都写得对', async () => {
    const { winLine } = await import('../../src/utils/flipbook')
    const table = (names: string[], wins: number[]) => names.map((name, seat) => ({ player: { ...people(1)[0]!, seat, name }, win: wins.includes(seat) }))
    expect(winLine(table(['康林', '小麦'], [0]))).toBe('康林获胜')
    expect(winLine(table(['你', '小麦'], [0]))).toBe('你赢了')
    expect(winLine(table(['康林', '小麦'], [0, 1]))).toBe('平局')
    expect(winLine(table(['康林', '小麦'], []))).toBe('这一局结束了')
    expect(winLine(table(['甲', '乙', '丙', '丁', '戊'], [0, 1, 2, 3]))).toBe('甲、乙、丙等 4 人获胜')
    expect(winLine(table(['康林'], [0]))).toBe('康林获胜')
  })
  it('封面占一行，后面两页一行，落单的最后一页占一行；不重叠、不出界，一张画布装得下', async () => {
    const { layPages, SHEET_W } = await import('../../src/utils/flipbook')
    for (let n = 1; n <= 11; n++) for (const cover of [true, false]) {
      const { spots, height } = layPages(n, cover)
      expect(spots).toHaveLength(n)
      for (const [i, a] of spots.entries()) {
        expect(a.x >= 0 && a.x + a.w <= SHEET_W && a.y + a.h <= height).toBe(true)
        for (const b of spots.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
      }
      // iPhone 的画布最多约 1677 万像素
      expect(SHEET_W * height).toBeLessThan(16_000_000)
    }
    const eleven = layPages(11).spots
    expect([eleven[0]!.w > eleven[1]!.w * 2, eleven[1]!.y === eleven[2]!.y, eleven[9]!.y === eleven[10]!.y]).toEqual([true, true, true])
    expect(layPages(4).spots[3]!.w).toBe(layPages(4).spots[0]!.w)
  })
  it('照相前把媒体查询按当前窗口算死，别的规则原样留着', async () => {
    const { flattenMedia } = await import('../../src/utils/boardShot')
    const css = '.a{color:red}@media (max-width:767px){.a{color:blue}}@media (width>=768px) and (hover:hover){.b{top:0}}@container x (min-width:1px){.c{left:0}}@supports (a:b){.d{e:f}}'
    expect(flattenMedia(css, (q) => q === '(max-width:767px)')).toBe('.a{color:red}@media all{.a{color:blue}}@media not all{.b{top:0}}@container x (min-width:1px){.c{left:0}}@supports (a:b){.d{e:f}}')
  })
})

describe('翻页书弹窗', () => {
  /** jsdom 没有画布：给一支什么都不画的笔，只看流程 */
  function pencil() {
    const said: string[] = []
    const c: any = new Proxy({}, { get: (t: any, k) => k in t ? t[k] : k === 'measureText' ? (s: string) => ({ width: s.length * 20 }) : k === 'fillText' ? (s: string) => { said.push(s) } : /Gradient/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}, set: (t, k, v) => { t[k] = v; return true } })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(c)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => { setTimeout(() => done(new Blob(['x'], { type: 'image/jpeg' })), 5) })
    HTMLImageElement.prototype.decode = async () => {}
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    return said
  }
  async function openBook(more: object = {}) {
    const FlipBook = (await import('../../src/components/games/FlipBook.vue')).default, { gameById } = await import('../../src/games/catalog'), g = await gomoku(), close = vi.fn()
    const session = { mode: 'online', state: g.state, players: g.players, mySeat: 0, active: [], isMyTurn: false, result: g.result, busy: false, dispatch() {}, onEvents: () => () => {} }
    const ranking = g.players.map((p) => ({ ...p, win: g.result.winners.includes(p.seat) }))
    const app = createApp({ render: () => h(FlipBook as never, { meta: gameById('gomoku'), module: g.module, view: defineComponent(() => () => h('div')), session, ranking, load: async () => g.data, say: () => '走了一步', onClose: close, ...more }) })
    app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
    const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('.dialog button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent)!.includes(text))
    return { app, close, button, page: () => document.querySelector<HTMLImageElement>('.volume img.sheet')?.alt, ready: () => vi.waitFor(() => { if (!button('存长图') || document.querySelector('.doing')) throw new Error('还没做完') }, { timeout: 5000 }) }
  }
  it('照不出盘面也出得来一整本：封面加十页大字，左右键能翻，到头不动', async () => {
    const said = pencil(), b = await openBook()
    await b.ready()
    expect(document.querySelector('.pager')!.textContent).toContain('1 / 11')
    expect(b.page()).toContain('封面：《五子棋》')
    expect(said.filter((s) => s === '走了一步')).toHaveLength(10)
    const press = async (key: string) => { document.dispatchEvent(new KeyboardEvent('keydown', { key })); await nextTick() }
    await press('ArrowLeft')
    expect(b.page()).toContain('封面')
    await press('ArrowRight')
    expect(b.page()).toMatch(/^第 \d+ 步，.+走了一步$/)
    for (let i = 0; i < 20; i++) await press('ArrowRight')
    expect(document.querySelector('.pager')!.textContent).toContain('11 / 11')
    b.app.unmount()
  })
  it('日志没取到、没有权限取：只收封面和终局两页，并说明原因', async () => {
    pencil()
    for (const [load, note] of [[() => Promise.reject(new Error('断网')), '没有取到'], [undefined, '登录后']] as const) {
      const b = await openBook({ load })
      await b.ready()
      expect(document.querySelector('.pager')!.textContent).toContain('1 / 2')
      expect(document.querySelector('.note')!.textContent).toContain(note)
      b.app.unmount()
    }
  })
  it('点取消就停，做好的几页还在，接着画能画完', async () => {
    pencil()
    const b = await openBook(), made = () => document.querySelector<HTMLElement>('.bar b')!.style.transform
    await vi.waitFor(() => { if (!b.page()) throw new Error('封面还没好') }, { interval: 1 })
    b.button('取消')!.click(); await nextTick()
    const had = made()
    expect(had).not.toBe('scaleX(1)')
    await new Promise((r) => setTimeout(r, 80))
    expect([made(), !!b.button('存长图'), !!b.button('取消')]).toEqual([had, true, false])
    b.button('接着画')!.click(); await nextTick()
    await b.ready()
    expect(made()).toBe('scaleX(1)')
    b.app.unmount()
  })
  it('画布都拿不到：说一声，可以再试，不白屏', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const b = await openBook()
    await vi.waitFor(() => { if (!b.button('再试一次')) throw new Error('还没停下') })
    expect(document.querySelector('.dialog')!.textContent).toContain('没有画出来')
    b.app.unmount()
  })
})

describe('结算弹窗里的入口', () => {
  it('纪念品收成一组：单机四样都有；没登录的联机游客没有「听听这一局」，翻页书照样给', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const GameTable = (await import('../../src/components/games/GameTable.vue')).default, { gameById } = await import('../../src/games/catalog'), g = await gomoku()
    for (const online of [false, true]) {
      const session = shallowReactive({ mode: online ? 'online' : 'local', state: g.state, players: g.players, result: null as unknown, mySeat: 0, active: [0], isMyTurn: false, busy: false, thinking: null, epoch: 0, canUndo: false, onEvents: () => () => {} })
      const conn = online ? { isHost: true, code: 'ABC', chat: [], status: { phase: 'open' }, room: { you: 'u:0', info: { status: 'finished', round: 1, options: {}, seats: g.players, spectators: [], host: 'u:0' } }, send() {}, on: () => () => {}, onRelay: () => () => {}, relay() {} } : null
      const app = createApp({ render: () => h(GameTable as never, { meta: gameById('gomoku'), module: { ...g.module, guide: undefined }, view: defineComponent(() => () => h('div')), session, conn }) })
      app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
      session.result = { winners: [1] }
      await nextTick(); vi.advanceTimersByTime(1000); await nextTick()
      expect([...document.querySelectorAll('.keepsakes button')].map((b) => b.textContent)).toEqual(online ? ['拍立得', '复盘', '翻页书'] : ['拍立得', '听听这一局', '复盘', '翻页书'])
      app.unmount()
    }
    vi.useRealTimers()
  })
})

describe('四季桌布', () => {
  it('四季的花样都是方方正正的：角是 11 × 11，边宽正好是角的两倍，九宫格才切得准 25%', async () => {
    const { motifs, ROWS } = await import('../../src/design-system/seasonCloth')
    expect(motifs().map((m) => m.season)).toEqual(['spring', 'summer', 'autumn', 'winter'])
    for (const { season, edge, corner } of motifs()) {
      expect([edge.length, corner.length], season).toEqual([ROWS, ROWS])
      expect([...new Set(edge.map((r) => r.length))], season).toEqual([ROWS * 2])
      expect([...new Set(corner.map((r) => r.length))], season).toEqual([ROWS])
      expect([...edge, ...corner].every((r) => /^[.Ab a]+$/.test(r)), season).toBe(true)
    }
  })
  it('季节关掉就没有；同一季只画一次，深浅两套', async () => {
    const { clothOf } = await import('../../src/design-system/seasonCloth')
    let drawn = 0
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => { drawn++; return new Proxy({}, { get: () => () => {}, set: () => true }) as never })
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,x')
    expect(clothOf(null)).toBeUndefined()
    expect(Object.keys(clothOf('winter')!)).toEqual(['--cloth-light', '--cloth-dark'])
    clothOf('winter')
    expect(drawn).toBe(2)
  })
})
