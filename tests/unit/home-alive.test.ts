// @vitest-environment jsdom
/** 首页活起来的几处：磁贴画面跟着真实数据变、上次玩的游戏、方糖串门、热闹程度总闸。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'

const m = vi.hoisted(() => { const s = { calm: false, play: vi.fn() }; Object.assign(globalThis, { matchMedia: (q: string) => ({ matches: s.calm && q.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }) }); return s })
vi.mock('../../src/design-system/sound', async (load) => ({ ...(await load<object>()), play: m.play, vibrate: () => {} }))

let app: App | null = null
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }
const go = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await flush() }
const $ = <T extends Element>(s: string) => document.querySelector<T>(s)
function mount(component: Component, props: Record<string, unknown>) { setActivePinia(createPinia()); app = createApp({ render: () => h(component, props) }); app.mount(document.body.appendChild(document.createElement('div'))) }
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); m.calm = false; m.play.mockClear()
  Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  Element.prototype.animate = function () { return { finished: new Promise(() => {}), cancel() {} } } as never
})
afterEach(() => { app?.unmount(); app = null; vi.useRealTimers(); vi.restoreAllMocks(); document.body.replaceChildren() })

describe('磁贴里的小场景', () => {
  it('没玩过就画一把牌；玩过换成那款的封面；中途换了只认最后一次', async () => {
    const Scene = (await import('../../src/components/home/TileScene.vue')).default, props = reactive({ scene: 'games', game: null as string | null })
    mount(Scene, props); await flush()
    expect([!!$('.scene svg'), !!$('.scene img')]).toEqual([true, false])
    props.game = 'camelup'; await nextTick(); props.game = 'azul'
    await vi.dynamicImportSettled(); await flush()
    expect($('.scene img')!.getAttribute('src')).toContain('azul')
  })
  it('志愿台的柱子按真实数量长高，一所都没有时一样矮', async () => {
    const Scene = (await import('../../src/components/home/TileScene.vue')).default, props = reactive({ scene: 'gaokao', tiers: [0, 0, 0] })
    mount(Scene, props); await flush()
    const tall = () => [...document.querySelectorAll('.bar')].map((b) => Number(b.getAttribute('height')))
    expect(tall()).toEqual([24, 24, 24])
    props.tiers = [2, 4, 0]; await flush()
    expect(tall()).toEqual([50, 76, 24])
  })
  it('菜谜没猜盖着锅盖问号，猜完掀开', async () => {
    const Scene = (await import('../../src/components/home/TileScene.vue')).default, props = reactive({ scene: 'kitchen', solved: false })
    mount(Scene, props); await flush()
    const shut = $('.scene')!.innerHTML
    props.solved = true; await flush()
    expect($('.scene')!.innerHTML).not.toBe(shut)
  })
  it('上次玩的游戏：存的内容坏了、游戏下架了都当没有', async () => {
    const { lastGame, playedGame } = await import('../../src/utils/lastGame')
    expect(lastGame()).toBeNull()
    playedGame('catan'); expect(lastGame()).toBe('catan')
    for (const bad of ['"nope"', '{', '3', '"__proto__"']) { localStorage.setItem('fz_last_game', bad); expect(lastGame()).toBeNull() }
  })
  it('上次玩的游戏只认本人：换个账号登录、退出登录都看不到', async () => {
    const { lastGame, playedGame } = await import('../../src/utils/lastGame'), { useAuthStore } = await import('../../src/stores/auth'), auth = useAuthStore()
    const as = (sub: string) => { auth.token = `x.${btoa(JSON.stringify({ sub, exp: 4e9 }))}.x` }
    as('1'); playedGame('catan'); expect(lastGame()).toBe('catan')
    as('2'); expect(lastGame()).toBeNull()
    auth.token = ''; expect(lastGame()).toBeNull()
    as('1'); expect(lastGame()).toBe('catan')
  })
})

describe('方糖串门', () => {
  async function open(season = 'winter') {
    const Roam = (await import('../../src/components/home/Roam.vue')).default, done = vi.fn(), caught = vi.fn(), figure = document.body.appendChild(document.createElement('button')), spot = document.body.appendChild(document.createElement('button'))
    vi.useFakeTimers()
    mount(Roam, { figure, spot, season, onDone: done, onCaught: caught }); await flush()
    return { done, caught }
  }
  it('玩够了自己回来，不到十秒，全程不出声', async () => {
    const { done, caught } = await open()
    await go(9500)
    expect([done.mock.calls, caught.mock.calls.length, m.play.mock.calls.length]).toEqual([[[true]], 0, 0])
  })
  it('页面一滚就收：小景滚走了，不悬在原地', async () => {
    const { done } = await open()
    await go(2000)
    document.body.dispatchEvent(new Event('scroll'))
    expect(done.mock.calls).toEqual([[false]])
  })
  it('按需下载不写成「条件 ? import(A) : import(B)」：打包后会合并，其中一个的样式表永远不下载', () => {
    const files = import.meta.glob('../../src/**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).length).toBeGreaterThan(300)
    expect(Object.entries(files).filter(([, text]) => /\?\s*(\(\)\s*=>\s*)?import\([^)]*\)\s*:\s*(\(\)\s*=>\s*)?import\(/.test(text)).map(([file]) => file)).toEqual([])
  })
  it('一动就惊回来，只惊一次；切到后台直接收', async () => {
    const { done, caught } = await open('summer')
    await go(2000)
    for (let i = 0; i < 3; i++) window.dispatchEvent(new Event('pointermove'))
    await go(400)
    expect([caught.mock.calls.length, done.mock.calls]).toEqual([1, [[false]]])
    app!.unmount(); vi.useRealTimers()
    const again = await open('spring')
    Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange'))
    expect(again.done.mock.calls).toEqual([[false]])
  })
})

describe('热闹程度', () => {
  it('记在本机，坏数据当标准；安静档和减弱动效都不放自己动的东西', async () => {
    localStorage.setItem('fz_lively', 'loud')
    const l = await import('../../src/design-system/lively')
    expect([l.lively.value, l.ambient()]).toEqual(['normal', true])
    l.installLively()
    l.setLively('quiet'); await flush()
    expect([l.ambient(), document.documentElement.dataset.lively, localStorage.getItem('fz_lively')]).toEqual([false, 'quiet', 'quiet'])
    l.setLively('lively'); m.calm = true
    expect(l.ambient()).toBe(false)
  })
  it('手机快没电又没在充：临时安静，插上电恢复原来那档', async () => {
    const battery = Object.assign(new EventTarget(), { level: 0.15, charging: false })
    vi.stubGlobal('navigator', { getBattery: async () => battery })
    const l = await import('../../src/design-system/lively')
    l.setLively('lively'); l.installLively(); await flush()
    expect([l.lively.value, l.livelyPref.value]).toEqual(['quiet', 'lively'])
    battery.charging = true; battery.dispatchEvent(new Event('chargingchange')); await flush()
    expect(l.lively.value).toBe('lively')
    vi.unstubAllGlobals()
  })
})
