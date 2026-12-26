// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

const rooms = vi.hoisted(() => vi.fn<() => Promise<object[]>>())
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
vi.mock('../../src/api/rooms', () => ({ listRooms: rooms, getBoardOverview: async () => ({}) }))
vi.mock('../../src/components/games/FanDeckSelector.vue', () => ({ default: { render: () => null } }))
vi.mock('../../src/components/common/BaseDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('../../src/games/core/registry', () => ({ hasModule: () => true, loadGame: async () => ({ view: async () => ({}) }) }))
vi.mock('../../src/design-system/coverFlight', () => ({ takeOff: vi.fn() }))
vi.mock('../../src/router/prefetch', () => ({ brokenGames: new Set(), prefetch: vi.fn() }))

let app: ReturnType<typeof createApp> | null
afterEach(() => {
  app?.unmount()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('大厅慢请求不重叠，后台停止，恢复立即刷新，过期响应和卸载都不再排定刷新', async () => {
  const Hall = (await import('../../src/views/games/GamesHall.vue')).default
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  function hide(value: boolean) {
    hidden.mockReturnValue(value)
    document.dispatchEvent(new Event('visibilitychange'))
  }
  let resolveOld!: (items: object[]) => void
  rooms.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
    .mockResolvedValueOnce([{ kind: 'gomoku', seated: 2 }])
    .mockRejectedValueOnce(new Error('离线')).mockResolvedValue([])
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Hall }] })
  await router.push('/')
  app = createApp({ render: () => h(Hall) })
  app.use(createPinia()).use(router).mount(document.body.appendChild(document.createElement('div')))
  await vi.advanceTimersByTimeAsync(30_000)
  expect(rooms).toHaveBeenCalledTimes(1)
  hide(true)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(rooms).toHaveBeenCalledTimes(1)
  hide(false)
  await vi.advanceTimersByTimeAsync(0)
  expect(rooms).toHaveBeenCalledTimes(2)
  resolveOld([])
  await vi.advanceTimersByTimeAsync(12_000)
  expect(rooms).toHaveBeenCalledTimes(3)
  expect(document.querySelector('.live')?.textContent).toContain('1 桌')
  await vi.advanceTimersByTimeAsync(12_000)
  expect(rooms).toHaveBeenCalledTimes(4)
  expect(document.querySelector('.live')).toBeNull()
  hide(true)
  await vi.advanceTimersByTimeAsync(30_000)
  app.unmount()
  app = null
  hide(false)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(rooms).toHaveBeenCalledTimes(4)
})
