// @vitest-environment jsdom
/** 站里有多少人：谁都看得到数字，只有管理员点得开名单；换了账号就收起来。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.hoisted(() => {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} } })
})
const api = vi.hoisted(() => ({ today: {} as Record<string, unknown>, getMembers: vi.fn() }))
vi.mock('../../src/api/life', async (origin) => ({ ...(await origin<object>()), getToday: async () => api.today, getWordle: async () => ({}), getFeaturedNotes: async () => ({ total: 0, notes: [] }), getMascot: async () => ({ level: 1, total: 0, today: 0, mine: 0, next: 10 }), listZines: async () => [], pullSlot: async () => ({}) }))
vi.mock('../../src/api/admin', () => ({ getMembers: api.getMembers }))
vi.mock('../../src/api/chat', async (origin) => ({ ...(await origin<object>()), listConversations: async () => [] }))
vi.mock('../../src/api/gaokao', async (origin) => ({ ...(await origin<object>()), listVolunteers: async () => [] }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, soundOn: { value: false } }))
const { useAuthStore } = await import('../../src/stores/auth')
const { default: HomeView } = await import('../../src/views/home/HomeView.vue')
// 名单是点了才下载的：先备好，不靠等多久
await import('../../src/components/home/MembersDialog.vue')

const jwt = (id: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp: 4e9 }))}.s`
const settle = async () => { for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 4)); await nextTick() } }
const one = (css: string) => document.querySelector<HTMLElement>(css)
const person = (id: number, over = {}) => ({ id, username: `u${id}`, nickname: `第${id}位`, avatar_url: null, created_at: '2026-11-02T10:00:00', muted_until: null, banned: false, admin: false, ...over })
let app: App | null = null
async function open(token = jwt(7)) {
  localStorage.clear()
  const pinia = createPinia(); setActivePinia(pinia)
  const auth = useAuthStore()
  auth.token = token
  app = createApp(HomeView).use(pinia).use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }))
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
  return auth
}
beforeEach(() => { HTMLCanvasElement.prototype.getContext = (() => null) as never; api.today = { rooms: 0, wordle_done: false, note: '', members: 128, admin: false }; api.getMembers.mockReset() })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren() })

it('普通用户只看得到数字：不是按钮，点了也不会去取名单', async () => {
  await open()
  expect(one('.crowd')!.textContent).toBe('已有 128 位亲友')
  expect(one('.crowd')!.tagName).toBe('SPAN')
  one('.crowd')!.click(); await settle()
  expect([one('[role="dialog"]'), api.getMembers.mock.calls.length]).toEqual([null, 0])
})
it('没登录、旧后端没给人数时，不显示数字', async () => {
  await open('')
  expect(one('.crowd')).toBeNull()
  app!.unmount(); document.body.replaceChildren()
  api.today = { rooms: 0, wordle_done: false, note: '' }
  await open()
  expect(one('.foot')!.textContent).not.toContain('位亲友')
})
it('管理员点开看名单，一页一页往下取，不重不漏；换了账号就收起来', async () => {
  api.today.admin = true
  api.getMembers.mockResolvedValueOnce({ total: 3, items: [person(3, { banned: true }), person(2)], next: 2 }).mockResolvedValueOnce({ total: 3, items: [person(1, { admin: true, nickname: null })], next: null })
  const auth = await open()
  expect(one('.crowd')!.tagName).toBe('BUTTON')
  one('.crowd')!.click(); await settle()
  const rows = () => [...document.querySelectorAll('[role="dialog"] li')].map((li) => li.textContent!)
  expect(one('[role="dialog"] h2')!.textContent).toBe('3 位亲友')
  expect(rows()).toEqual(['第3位已停用@u32026/11/2 加入', '第2位@u22026/11/2 加入'])
  one('[role="dialog"] .more')!.click(); await settle()
  expect(api.getMembers.mock.calls).toEqual([[undefined], [2]])
  expect(rows()).toHaveLength(3)
  expect(rows()[2]).toContain('u1管理员')
  expect(one('[role="dialog"] .more')).toBeNull()
  auth.token = jwt(8); await settle()
  expect(one('[role="dialog"]')).toBeNull()
})
it('名单没取到：说明原因，可以重试；翻下一页失败时已经取到的还在', async () => {
  api.today.admin = true
  api.getMembers.mockRejectedValueOnce(new Error('网络断了')).mockResolvedValueOnce({ total: 60, items: [person(60)], next: 60 }).mockRejectedValueOnce(new Error('又断了'))
  await open()
  one('.crowd')!.click(); await settle()
  expect(one('[role="dialog"]')!.textContent).toContain('网络断了')
  one('[role="dialog"] .empty button, [role="dialog"] .ui-button')!.click(); await settle()
  one('[role="dialog"] .more')!.click(); await settle()
  expect(document.querySelectorAll('[role="dialog"] li')).toHaveLength(1)
  expect(one('[role="dialog"] .failed')!.textContent).toBe('又断了')
})
