// @vitest-environment jsdom
/** 便条墙：带版本号的刷新（没变就不动列表、旧后端照旧）；拖动时的摆动只加在被拖的那一张上，停稳后不再要帧，落点不变。 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import * as api from '../../src/api/life'
import type { Note } from '../../src/api/life'
import { hang, still } from '../../src/components/life/noteSwing'
import WallPage from '../../src/views/life/WallPage.vue'

vi.mock('../../src/api/life', async (load) => ({
  real: await load<object>(),
  listNotes: vi.fn(), createNote: vi.fn(), deleteNote: vi.fn(), likeNote: vi.fn(), moveNote: vi.fn(),
  batchDeleteNotes: vi.fn(), batchRestoreNotes: vi.fn(), getNoteTrash: vi.fn(),
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace: vi.fn() }) }))

const note = (id: number, over: Partial<Note> = {}): Note => ({
  id, text: `便条${id}`, color: 'yellow', emoji: '', x: 10, y: 10, rotate: 3, likes: 0, liked: false, mine: true, author: '小明', avatar: null, created_at: '2026-12-01T10:00:00', ...over,
})
let app: App | null = null
let host: HTMLElement
let calm = false
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); await nextTick() }
const noteEl = (id: number) => host.querySelector<HTMLElement>(`.note[data-id="${id}"]`)!
const asked = () => vi.mocked(api.listNotes).mock.calls.map(([v]) => v || '')
const poll = async () => { vi.advanceTimersByTime(20_000); await settle() }
/** 服务端：墙没变且带对了版本号就回一句没变 */
const server = { notes: [] as Note[], version: 'v1' as string | undefined }
async function open(version: string | undefined = 'v1') {
  Object.assign(server, { notes: [note(1), note(2)], version })
  vi.mocked(api.listNotes).mockImplementation((async (v = '') => (server.version && v === server.version ? { unchanged: true, version: v } : { admin: false, notes: structuredClone(server.notes), ...(server.version ? { version: server.version } : {}) })) as typeof api.listNotes)
  host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => h(WallPage) })
  app.mount(host)
  await settle()
}
const fire = (el: HTMLElement, type: string, x: number, y = 0) => { el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y })); return settle() }

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  calm = false
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: calm && q.includes('reduced-motion') }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  Element.prototype.setPointerCapture = () => {}
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 160 })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const w = this.classList.contains('board') ? 1184 : 184
    return { left: 0, top: 0, right: w, bottom: w, width: w, height: w } as DOMRect
  })
})
afterEach(() => { app?.unmount(); app = null; still(); document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('带版本号的刷新', () => {
  it('定时刷新带上版本号；没变时现有的列表一动不动，变了才换', async () => {
    await open()
    const before = noteEl(1)
    before.dataset.touched = '1'
    await poll()
    expect(asked()).toEqual(['', 'v1'])
    expect(noteEl(1)).toBe(before)
    expect(host.querySelectorAll('.note')).toHaveLength(2)
    Object.assign(server, { notes: [note(1, { text: '改过了' }), note(2), note(3)], version: 'v2' })
    await poll()
    expect(noteEl(1).textContent).toContain('改过了')
    expect(noteEl(3)).toBeTruthy()
    await poll()
    expect(asked()).toEqual(['', 'v1', 'v1', 'v2'])
  })
  it('旧后端不给版本号：每次都不带参数，和以前一样整份更新', async () => {
    await open('')
    server.version = undefined
    server.notes = [note(1, { text: '新内容' })]
    await poll()
    await poll()
    expect(asked()).toEqual(['', '', ''])
    expect(noteEl(1).textContent).toContain('新内容')
  })
  it('服务端读不到版本时给空串：不存、下次也不带参数', async () => {
    await open()
    Object.assign(server, { notes: [note(1)], version: 'v2' })
    vi.mocked(api.listNotes).mockResolvedValueOnce({ admin: false, notes: [note(1)], version: '' })
    await poll()
    await poll()
    await poll()
    expect(asked()).toEqual(['', 'v1', '', 'v2'])
  })
  it('离开这一页（退出登录、换账号都会离开）再回来，从完整的开始', async () => {
    await open()
    await poll()
    app!.unmount()
    vi.mocked(api.listNotes).mockClear()
    await open()
    expect(asked()).toEqual([''])
  })
  it('满 5 分钟拿一次完整的，然后接着用版本号', async () => {
    await open()
    for (let i = 0; i < 16; i++) await poll()
    expect(asked().slice(1)).toEqual([...Array(14).fill('v1'), '', 'v1'])
  })
  it('自己点赞、移动、揭掉之后，下一次刷新拿完整的', async () => {
    await open()
    vi.mocked(api.likeNote).mockResolvedValue({ liked: true, likes: 1 })
    noteEl(1).querySelector<HTMLElement>('.heart')!.click()
    await poll()
    await poll()
    expect(asked()).toEqual(['', '', 'v1'])
    await fire(noteEl(2), 'pointerdown', 5)
    await fire(noteEl(2), 'pointermove', 305)
    await fire(noteEl(2), 'pointerup', 305)
    await poll()
    expect(asked().at(-1)).toBe('')
    host.querySelector<HTMLElement>('[aria-label="揭掉"]')!.click()
    await settle()
    ;[...document.querySelectorAll<HTMLElement>('[role=dialog] button')].find((b) => b.textContent!.trim() === '揭掉')!.click()
    await settle()
    expect(api.deleteNote).toHaveBeenCalledWith(1)
    await poll()
    expect(asked().at(-1)).toBe('')
  })
  it('方向键挪动没存上：下一次刷新回到原位，不会因为“没变”一直错着', async () => {
    await open()
    vi.mocked(api.moveNote).mockRejectedValue(new Error('断网'))
    noteEl(1).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await settle()
    expect(noteEl(1).style.left).toContain('(0.12 ')
    await poll()
    expect(noteEl(1).style.left).toContain('(0.1 ')
  })
  it('拖动途中来的新列表没有写进去，就不能记下它的版本号', async () => {
    await open()
    await fire(noteEl(1), 'pointerdown', 5)
    Object.assign(server, { notes: [note(1), note(2), note(3)], version: 'v2' })
    await poll()
    expect(noteEl(3)).toBeNull()
    await fire(noteEl(1), 'pointerup', 5)
    await poll()
    expect(noteEl(3)).toBeTruthy()
  })
  it('请求地址：没有版本号时和以前完全一样', async () => {
    const { listNotes } = (api as unknown as { real: typeof api }).real
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    const seen: string[] = []
    vi.stubGlobal('fetch', async (url: string) => { seen.push(url); return { status: 200, ok: true, json: async () => ({ code: 0, data: {} }) } })
    await listNotes()
    await listNotes('a b')
    expect(seen).toEqual(['/api/v1/life/notes', '/api/v1/life/notes?v=a%20b'])
  })
})

describe('便条的重量', () => {
  const angle = (el: HTMLElement) => parseFloat(el.style.rotate || '0')
  it('往右拖下摆落在左边；松手后左右晃过，停稳后样式清空、不再要帧', async () => {
    await open()
    vi.mocked(api.moveNote).mockResolvedValue(undefined)
    const el = noteEl(1)
    await fire(el, 'pointerdown', 5)
    for (let x = 5; x <= 405; x += 20) { await fire(el, 'pointermove', x); vi.advanceTimersByTime(16) }
    expect(angle(el)).toBeGreaterThan(4)
    expect(angle(noteEl(2))).toBe(0)
    await fire(el, 'pointerup', 405)
    const seen: number[] = []
    for (let i = 0; i < 200; i++) { vi.advanceTimersByTime(16); seen.push(angle(el)) }
    expect(Math.min(...seen)).toBeLessThan(-1)
    expect(Math.max(...seen.map(Math.abs))).toBeLessThan(25)
    expect([el.style.rotate, el.style.translate]).toEqual(['', ''])
    const ask = vi.spyOn(globalThis, 'requestAnimationFrame')
    vi.advanceTimersByTime(2000)
    expect(ask).not.toHaveBeenCalled()
  })
  it('保存的落点只由指针决定，和有没有摆动无关', async () => {
    const saved: unknown[] = []
    for (const quiet of [false, true]) {
      calm = quiet
      await open()
      vi.mocked(api.moveNote).mockImplementation(async (...args) => { saved.push(args) })
      await fire(noteEl(1), 'pointerdown', 20, 30)
      for (const x of [120, 300, 523]) { await fire(noteEl(1), 'pointermove', x, x / 2); vi.advanceTimersByTime(16) }
      expect(!!noteEl(1).style.rotate).toBe(!quiet)
      await fire(noteEl(1), 'pointerup', 523, 261)
      app!.unmount(); app = null
      document.body.innerHTML = ''
    }
    expect(saved).toEqual([[1, 50.3, 23.2], [1, 50.3, 23.2]])
  })
  it('还没晃停又拿起来：先摆正再量位置', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    const swing = hang(el)
    swing.pull(200)
    vi.advanceTimersByTime(64)
    swing.drop()
    expect(el.style.rotate).not.toBe('')
    still(el)
    expect([el.style.rotate, el.style.translate]).toEqual(['', ''])
    vi.advanceTimersByTime(500)
    expect(el.style.rotate).toBe('')
  })
  it('拿着不动时停掉循环，再动接着摆；离开页面时全部收掉', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    const swing = hang(el), ask = vi.spyOn(globalThis, 'requestAnimationFrame')
    swing.pull(120)
    vi.advanceTimersByTime(4000)
    ask.mockClear()
    vi.advanceTimersByTime(1000)
    expect(ask).not.toHaveBeenCalled()
    swing.pull(-120)
    vi.advanceTimersByTime(48)
    expect(angle(el)).toBeLessThan(0)
    still()
    expect(el.style.rotate).toBe('')
  })
})
