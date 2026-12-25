// @vitest-environment jsdom
/** 跳一跳：跳过的台子换成当季物件，超过自己最好成绩时一起撒花；手感、判定、计分和随机顺序都不变。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'

const system = vi.hoisted(() => ({ reduced: false }))
vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: system.reduced, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } }) })
const api = vi.hoisted(() => ({ board: vi.fn(), settle: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, chargeTone: () => ({ set() {}, stop() {} }) }))
vi.mock('../../src/api/rooms', () => ({ getLeaderboard: api.board }))
vi.mock('../../src/utils/scoreBox', () => ({ draftScore() {}, leaveWithScore() {}, newScoreId: () => 'run', settleScore: api.settle }))

import { setLively } from '../../src/design-system/lively'
import { setSeason, SEASONS, type SeasonPref } from '../../src/design-system/season'
import { SOUVENIRS } from '../../src/games/jump/souvenirs'
import { JumpWorld } from '../../src/games/jump/world'

// 这里测的是平时换季；过年那几天换不了季，另有用例。不然到了那几天跑测试会挂
vi.mock('../../src/design-system/festival', async (load) => ({ ...(await load<object>()), springOf: () => null }))

/* eslint-disable @typescript-eslint/no-explicit-any */
let images = 0, rolls = 0, frames: Array<(t: number) => void> = []
const context = () => new Proxy({} as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : k === 'drawImage' ? () => { images++ } : String(k).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k as string] = v; return true } })
beforeEach(() => {
  images = rolls = 0
  frames = []
  system.reduced = false
  setLively('normal')
  let seed = 1
  vi.spyOn(Math, 'random').mockImplementation(() => { rolls++; seed = (seed * 16807) % 2147483647; return seed / 2147483647 })
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => frames.push(fn)); vi.stubGlobal('cancelAnimationFrame', () => {})
  HTMLCanvasElement.prototype.getContext = context as never
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); setSeason('auto'); localStorage.clear() })

/** 每一步都落在下一块上：off 是离正中心多远 */
function run(season: SeasonPref, hops: number, { best = 0, off = 12 } = {}) {
  setSeason(season)
  const world = new JumpWorld(document.createElement('canvas'), { score() {}, over() {} }) as any
  world.resize(400, 600)
  world.best = best
  const hop = () => { world.jump.to = { x: world.next.x + off, z: world.next.z }; world.land() }
  for (let i = 0; i < hops; i++) hop()
  return { world, hop, trail: world.platforms.map((p: any) => [p.x, p.z, p.r, p.round, p.tone[0]]), draw: () => { images = 0; frames.at(-1)!(16); return images } }
}
const petals = (world: any) => world.particles.filter((p: any) => p.petal)

describe('台子换成当季物件', () => {
  it('四季各有几件，画得出来', () => {
    for (const season of SEASONS) { expect(SOUVENIRS[season].length).toBeGreaterThanOrEqual(3); for (const item of SOUVENIRS[season]) for (const [fill, d, line] of item) { expect(d).toMatch(/^M[-\d.]/); expect(fill || line !== 0).toBeTruthy() } }
  })
  it('只换跳过的：脚下和下一块还是台子，挨着的几件不重样', () => {
    const { world, draw } = run('winter', 5)
    expect(world.platforms.map((p: any) => p.kept?.item ?? null)).toEqual([0, 1, 2, 3, 4, null, null])
    expect(draw()).toBe(5)
  })
  it('没跳出去不算跳过；季节关着时一件也不换', () => {
    const { world, draw } = run('spring', 1)
    world.jump.to = { x: world.current.x + 3, z: world.current.z }; world.land()
    expect(world.platforms.filter((p: any) => p.kept)).toHaveLength(1)
    setSeason('off')
    expect(draw()).toBe(0)
  })
  it('台子的位置、大小、颜色和随机数用量，开不开季节、破不破纪录都一样', () => {
    const plain = run('off', 9), used = rolls
    rolls = 0
    vi.restoreAllMocks()
    let seed = 1
    vi.spyOn(Math, 'random').mockImplementation(() => { rolls++; seed = (seed * 16807) % 2147483647; return seed / 2147483647 })
    const dressed = run('autumn', 9, { best: 3 })
    expect([dressed.trail, rolls, dressed.world.score]).toEqual([plain.trail, used, plain.world.score])
  })
})

describe('超过最好成绩', () => {
  it('超过那一下撒花，一局只有一次；重开之后可以再来', () => {
    const { world, hop } = run('summer', 3, { best: 3 })
    expect(petals(world)).toHaveLength(0) // 追平不算
    hop()
    expect(petals(world)).toHaveLength(4 * 12)
    hop()
    expect(petals(world)).toHaveLength(4 * 12)
    world.reset()
    expect(petals(world)).toHaveLength(0)
    for (let i = 0; i < 4; i++) hop()
    expect(petals(world).length).toBeGreaterThan(0)
  })
  it('不知道以前多少分、安静档、减弱动效时不撒', () => {
    expect(petals(run('summer', 6).world)).toHaveLength(0)
    setLively('quiet')
    expect(petals(run('summer', 6, { best: 2 }).world)).toHaveLength(0)
    setLively('normal'); system.reduced = true
    expect(petals(run('summer', 6, { best: 2 }).world)).toHaveLength(0)
  })
  it('最好成绩从榜单里我的那一行来，这一局打完也记住', async () => {
    api.board.mockResolvedValue({ items: [], me: { score: 41 } })
    api.settle.mockResolvedValue({ ok: true, best: 66, record: true, unlocked: [] })
    const { createPinia } = await import('pinia'), seen: any[] = [], own = Object.getOwnPropertyDescriptor(JumpWorld.prototype, 'reset')!.value
    vi.spyOn(JumpWorld.prototype, 'reset').mockImplementation(function (this: any) { if (!seen.includes(this)) seen.push(this); own.call(this) })
    const View = (await import('../../src/games/jump/View.vue')).default
    const app = createApp({ render: () => h(View as any, { conn: null, meta: { id: 'jump', name: '跳一跳' }, rules: [] }) })
    app.use(createPinia())
    app.mount(document.body.appendChild(document.createElement('div')))
    const flush = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick() } }
    await flush()
    expect(seen[0].best).toBe(41)
    seen[0].events.over(50, 9)
    await flush()
    expect(seen[0].best).toBe(66)
    app.unmount()
  })
})
