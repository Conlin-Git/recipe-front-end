// @vitest-environment jsdom
/** 页面预加载：和真正的跳转共用一次下载、失败不出声且能补救、没登录不弹登录框、省流量时不做空闲预取。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, type RouteRecordRaw } from 'vue-router'

const page = { render: () => null }
let mod: typeof import('../../src/router/prefetch')
const net = (value: unknown) => Object.defineProperty(navigator, 'connection', { configurable: true, value })
beforeEach(async () => { vi.resetModules(); mod = await import('../../src/router/prefetch') })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'connection') })

function site(load: () => Promise<unknown>) {
  const lost = vi.fn(async () => page)
  const routes = mod.shareRoutes([{ path: '/', component: page }, { path: '/kitchen', component: load }, { path: '/:p(.*)*', name: 'not-found', component: lost }] as RouteRecordRaw[])
  const router = createRouter({ history: createMemoryHistory(), routes })
  mod.usePrefetch(router)
  return { router, lost }
}

describe('预加载一个页面', () => {
  it('重复调用只下载一次；跳转接着用同一次下载，样式没到不会先露面', async () => {
    let arrive!: (p: unknown) => void
    const load = vi.fn(() => new Promise((ok) => { arrive = ok }))
    const { router } = site(load)
    await router.push('/')
    void mod.prefetch('/kitchen'); void mod.prefetch('/kitchen?tab=1')
    const going = router.push('/kitchen')
    await new Promise((r) => setTimeout(r))
    expect(load).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.path).toBe('/')
    arrive(page); await going
    expect(router.currentRoute.value.path).toBe('/kitchen')
    await mod.prefetch('/kitchen')
    expect(load).toHaveBeenCalledTimes(1)
  })
  it('游戏界面没下载成功：只有进这一款时才换新页面，别的游戏和页面不受影响', () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: page }, { path: '/games/:kind', name: 'game', component: page }] })
    mod.brokenGames.add('wingspan')
    expect(['/games/wingspan?room=ABCDEF', '/games/uno', '/'].map((to) => mod.prefetchFailed(router.resolve(to)))).toEqual([true, false, false])
  })
  it('整页重开时，要带去对话页的问题不会丢，而且只取回一次', async () => {
    const { stashDraft, useUiStore } = await import('../../src/stores/ui')
    stashDraft('番茄炒蛋先放哪个？')
    setActivePinia(createPinia())
    expect(useUiStore().draft).toBe('番茄炒蛋先放哪个？')
    setActivePinia(createPinia())
    expect(useUiStore().draft).toBe('')
  })
  it('失败安静忽略，记下来等跳转时补救；没有的地址不去下载「页面不存在」', async () => {
    const { router, lost } = site(async () => { throw new TypeError('Failed to fetch dynamically imported module') })
    await expect(mod.prefetch('/kitchen')).resolves.toBeUndefined()
    expect(mod.prefetchFailed(router.resolve('/kitchen'))).toBe(true)
    expect(mod.prefetchFailed(router.resolve('/'))).toBe(false)
    await mod.prefetch('/uploads/a.png')
    expect(lost).not.toHaveBeenCalled()
  })
  it('只认站内链接，按到链接里面的图标也算', async () => {
    const load = vi.fn(async () => page)
    site(load)
    document.body.innerHTML = '<a id="out" href="https://example.com/kitchen">x</a><a id="blank" href="/kitchen" target="_blank">x</a><a id="file" href="/kitchen" download>x</a><button id="btn">x</button><a href="/kitchen"><i id="in">x</i></a>'
    for (const id of ['out', 'blank', 'file', 'btn']) mod.prefetchLink(document.getElementById(id))
    mod.prefetchLink(document); mod.prefetchLink(null)
    expect(load).not.toHaveBeenCalled()
    mod.prefetchLink(document.getElementById('in'))
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe('空闲预取', () => {
  const tasks = () => [vi.fn(async () => {}), vi.fn(async () => { throw new Error('断了一下') }), vi.fn(async () => {})]
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('requestIdleCallback', undefined) })
  it('先让首页忙完，再一个接一个来，中间失败也接着走', async () => {
    const list = tasks()
    mod.warmUp(list, () => true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(list[0]).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(850)
    expect(list.map((t) => t.mock.calls.length)).toEqual([1, 0, 0])
    await vi.advanceTimersByTimeAsync(2000)
    expect(list.map((t) => t.mock.calls.length)).toEqual([1, 1, 1])
    expect(vi.getTimerCount()).toBe(0)
  })
  it.each([[{ saveData: true }], [{ effectiveType: '2g' }], [{ effectiveType: 'slow-2g' }]])('省流量或慢速网络 %o 时不做', async (value) => {
    net(value)
    const list = tasks()
    mod.warmUp(list, () => true)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(list[0]).not.toHaveBeenCalled()
  })
  it('离开首页就停，回来再接着', async () => {
    const list = tasks()
    let home = true
    mod.warmUp(list, () => home)
    await vi.advanceTimersByTimeAsync(1850)
    home = false
    await vi.advanceTimersByTimeAsync(5000)
    expect(list[1]).not.toHaveBeenCalled()
    home = true
    mod.warmUp(list.slice(1), () => home)
    await vi.advanceTimersByTimeAsync(5000)
    expect(list[2]).toHaveBeenCalledTimes(1)
  })
})

it('没登录时预加载要登录的页面：不弹登录框，也不跳走', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":0,"data":null}')))
  localStorage.clear()
  setActivePinia(createPinia())
  const { router } = await import('../../src/router')
  const { useUiStore } = await import('../../src/stores/ui')
  const { prefetch } = await import('../../src/router/prefetch')
  await prefetch('/life/ambience')
  expect(useUiStore().authOpen).toBe(false)
  expect(router.currentRoute.value.path).toBe('/')
  await router.push('/life/ambience').catch(() => {})
  expect(useUiStore().authOpen).toBe(true)
}, 20_000)

it('预加载失败过的页面，点进去时用新页面打开，同一个地址只补救一次', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  sessionStorage.clear()
  const assign = vi.fn(), { host, protocol, origin, href } = location
  vi.stubGlobal('location', { host, protocol, origin, href, pathname: '/', search: '', hash: '', replace: () => {}, assign })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  setActivePinia(createPinia())
  const { router } = await import('../../src/router')
  const { prefetch, shareLoad } = await import('../../src/router/prefetch')
  const load = vi.fn(() => Promise.reject(new Error('Unable to preload CSS for /assets/x.css')))
  router.addRoute({ path: '/flaky', component: shareLoad(load) as never })
  await prefetch('/flaky')
  await router.push('/flaky').catch(() => {})
  await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('/flaky'))
  expect(load).toHaveBeenCalledTimes(1)
  await router.push('/flaky').catch(() => {})
  expect(assign).toHaveBeenCalledTimes(1)
  vi.restoreAllMocks(); sessionStorage.clear()
}, 20_000)
