// @vitest-environment jsdom
/** 亲友手账本：便条拖过书脊、键盘挪动、翻页的纸片、按页取数据、目录与丝带、小红花、撕角、整本管理、手机左右滑。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import * as api from '../../src/api/life'
import type { Note } from '../../src/api/life'
import BaseToast from '../../src/components/common/BaseToast.vue'
import { still } from '../../src/components/life/noteSwing'
import { toastState } from '../../src/composables/useToast'
import WallPage from '../../src/views/life/WallPage.vue'

// 写便条的面板要知道是谁在写
setActivePinia(createPinia())
vi.mock('../../src/api/life', () => ({
  listNotes: vi.fn(), getNotePages: vi.fn(), createNote: vi.fn(), createVoiceNote: vi.fn(), deleteNote: vi.fn(), likeNote: vi.fn(), moveNote: vi.fn(),
  batchDeleteNotes: vi.fn(), batchRestoreNotes: vi.fn(), getNoteTrash: vi.fn(), reportNote: vi.fn(), reportCheckin: vi.fn(),
}))
vi.mock('../../src/api/admin', () => ({ getReports: async () => [], dismissReport: vi.fn(), findAccounts: vi.fn(), muteAccount: vi.fn(), banAccount: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.mock('../../src/composables/useAchievements', () => ({ announceUnlocked: () => {}, trackAct: () => {} }))
const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, replace: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => nav, useRouter: () => nav }))

const note = (id: number, over: Partial<Note> = {}): Note => ({
  id, text: `便条${id}`, color: 'yellow', emoji: '', page: 1, x: 50, y: 20, rotate: 3, likes: 0, liked: false, mine: false, author: '小明', author_id: 1, avatar: null, created_at: '2026-12-01T10:00:00', ...over,
})
const own = (id: number, over: Partial<Note> = {}) => note(id, { mine: true, ...over })

/** 服务端：一本会记事的手账，每改一次版本号加一 */
const server = { notes: [] as Note[], trash: [] as Note[], version: 1, admin: false, latest: null as number | null }
const kept = (id: number) => server.notes.find((n) => n.id === id)!
function serve() {
  const edit = <T>(value: T) => { server.version++; return value }
  vi.mocked(api.listNotes).mockImplementation(async (v = '', at) => {
    const version = `v${server.version}`
    if (v === version) return { unchanged: true, version }
    return { admin: server.admin, version, notes: structuredClone(server.notes.filter((n) => !at || (n.page! >= at.from && n.page! < at.from + at.span))) }
  })
  vi.mocked(api.getNotePages).mockImplementation(async () => {
    const counts: Record<string, number> = {}
    for (const n of server.notes) counts[n.page!] = (counts[n.page!] ?? 0) + 1
    return { total_pages: 100, latest: server.latest, counts }
  })
  vi.mocked(api.moveNote).mockImplementation(async (id, x, y, page) => { Object.assign(kept(id), { x, y }, page ? { page } : {}); edit(0) })
  vi.mocked(api.likeNote).mockImplementation(async (id) => { const n = kept(id); n.liked = !n.liked; n.likes += n.liked ? 1 : -1; return edit({ liked: n.liked, likes: n.likes }) })
  vi.mocked(api.deleteNote).mockImplementation(async (id) => { server.notes = server.notes.filter((n) => n.id !== id); edit(0) })
  vi.mocked(api.batchDeleteNotes).mockImplementation(async (ids) => { const gone = server.notes.filter((n) => ids.includes(n.id)); server.trash.push(...gone); server.notes = server.notes.filter((n) => !ids.includes(n.id)); return edit({ deleted: gone.length, ids: gone.map((n) => n.id) }) })
  vi.mocked(api.batchRestoreNotes).mockImplementation(async (ids) => { const back = server.trash.filter((n) => ids.includes(n.id)); server.notes.push(...back); server.trash = server.trash.filter((n) => !ids.includes(n.id)); return edit({ restored: back.length, ids: back.map((n) => n.id) }) })
}

let app: App | null = null
let host: HTMLElement
let calm = false, phone = false
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await nextTick() }
/** 过这么久。先让刚才那一下落定，再走表 */
const later = async (ms: number) => { await settle(); vi.advanceTimersByTime(ms); await settle() }
async function open(notes: Note[], { admin = false, latest = 1 as number | null, page = '' as number | string } = {}) {
  Object.assign(server, { notes: structuredClone(notes), trash: [], version: 1, admin, latest })
  nav.query = page ? { page: String(page) } : {}
  vi.stubGlobal('innerWidth', phone ? 390 : 1280)
  host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => [h(WallPage), h(BaseToast)] })
  app.mount(host)
  await settle()
}
function close() { app?.unmount(); app = null; document.body.innerHTML = '' }

// ---- 看：摊开的是哪几页、纸片两面是哪几页、便条在哪儿 ----
const pageNo = (el: Element | null | undefined) => Number(el?.querySelector('.j-stamp')?.textContent?.match(/\d+/)?.[0] ?? 0)
/** 底下垫着的页 */
const laid = () => [...host.querySelectorAll('.sheet')].map(pageNo)
/** 正在翻的纸片：正面、背面；0 是只有纸，没在翻就是空的 */
const leaf = () => [...host.querySelectorAll('.leaf-face')].map(pageNo)
const sheet = (p: number) => [...host.querySelectorAll<HTMLElement>('.sheet')].find((el) => pageNo(el) === p)!
const noteEl = (id: number) => host.querySelector<HTMLElement>(`.note-shell[data-id="${id}"]`)!
const onPage = (id: number) => pageNo(noteEl(id)?.closest('.sheet'))
const target = () => pageNo(host.querySelector('.drop-target'))
const seal = (id: number) => noteEl(id).querySelector<HTMLElement>('.like-seal')?.textContent ?? ''
const said = () => toastState.list.map((t) => t.text)
const dialog = () => document.querySelector<HTMLElement>('[role=dialog]')
/** 问过哪些列表：版本号、从哪页起、取几页 */
const asked = () => vi.mocked(api.listNotes).mock.calls.map(([v, at]) => (at ? [v, at.from, at.span] : ['整本']))
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(label) || b.getAttribute('aria-label') === label)
const click = async (label: string) => { const b = button(label); expect(b, label).toBeTruthy(); b!.click(); await settle() }
/** 批量管理从管理台里进；等管理台收起来 */
const manage = async () => { await click('管理台'); await click('批量管理'); await later(50) }

// 摊开的两页各 600 × 700，手机一页 366 × 700；便条都是 160 高
const TALL = 160
const paperOf = (p: number) => { const width = phone ? 366 : 600, left = phone || p % 2 ? 0 : 600; return { left, top: 0, right: left + width, bottom: 700, width, height: 700 } as DOMRect }
/** 样式里写的位置换成像素。留白、便条宽度都从样式里读，以后调了不用改用例 */
const css = (text: string) => { const m = text.match(/^calc\((-?[\d.]+)px \+ (-?[\d.e-]+) \* \(100% - ([\d.]+)px\)\)$/)!; return { base: Number(m[1]), part: Number(m[2]), kept: Number(m[3]) } }
function spot(id: number) {
  const el = noteEl(id), paper = paperOf(onPage(id)), x = css(el.style.left), y = css(el.style.top)
  const wide = paper.width - x.kept, tall = paper.height - y.kept - TALL
  return { left: paper.left + x.base + x.part * wide, top: y.base + y.part * tall, wide, tall, width: parseFloat(el.style.width) }
}

// ---- 动手 ----
/** 时间先往前走一帧：Vue 会把和挂载同一毫秒的事件当成旧的，外层听不到 */
const send = async (el: Element, type: string, x: number, y: number, init: PointerEventInit = {}) => { await later(16); el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, ...init })); await settle() }
/** 按住便条挪这么远，分三步走；不松手。返回松手时指针在哪儿 */
async function hold(id: number, dx: number, dy = 0, init: PointerEventInit = {}) {
  const el = noteEl(id), from = spot(id), x = Math.round(from.left) + 40, y = Math.round(from.top) + 40
  await send(el, 'pointerdown', x, y, init)
  for (const part of [0.3, 0.7, 1]) await send(el, 'pointermove', Math.round(x + dx * part), Math.round(y + dy * part), init)
  return { el, x: Math.round(x + dx), y: Math.round(y + dy) }
}
async function drag(id: number, dx: number, dy = 0, init: PointerEventInit = {}) { const { el, x, y } = await hold(id, dx, dy, init); await send(el, 'pointerup', x, y, init) }
const tap = async (id: number) => { const { left, top } = spot(id); await send(noteEl(id), 'pointerdown', left + 40, top + 40); await send(noteEl(id), 'pointerup', left + 40, top + 40) }
const twice = async (id: number) => { await tap(id); await later(60); await tap(id) }
const key = async (el: EventTarget, name: string, init: KeyboardEventInit = {}) => { vi.advanceTimersByTime(16); el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })); await settle() }

beforeEach(() => {
  vi.useFakeTimers()
  for (const f of [...Object.values(api), nav.replace]) if (vi.isMockFunction(f)) f.mockReset()
  serve()
  calm = phone = false
  localStorage.clear()
  toastState.list.length = 0
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: calm && q.includes('reduced-motion') }))
  Element.prototype.setPointerCapture = () => {}
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: TALL })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return this.classList.contains('j-page') ? paperOf(pageNo(this)) : { ...paperOf(1), right: 1200, width: 1200 } as DOMRect })
})
afterEach(() => { close(); still(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('拖过书脊', () => {
  it('左页的拖到右页：对页亮起来，松手换算成那一页的百分比，带着页码存，位置不跳', async () => {
    await open([own(1, { x: 50, y: 20 }), note(2, { page: 2 })])
    const { left, top, wide, tall } = spot(1)
    const { el, x, y } = await hold(1, 600 - wide / 4, tall / 10)
    expect([target(), onPage(1)]).toEqual([2, 1])
    await send(el, 'pointerup', x, y)
    expect([target(), onPage(1)]).toEqual([0, 2])
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, expect.closeTo(25, 0), expect.closeTo(30, 0), 2]])
    expect([spot(1).left, spot(1).top]).toEqual([expect.closeTo(left + 600 - wide / 4, -0.5), expect.closeTo(top + tall / 10, -0.5)])
    expect(said()).toEqual(['已跨页贴到第 2 页'])
    await later(20_000)
    expect(onPage(1)).toBe(2) // 刷新之后还在那一页
  })
  it('右页的拖到左页，一样换算', async () => {
    await open([own(1, { page: 42, x: 50, y: 20 })], { page: 41 })
    const { left, wide } = spot(1)
    const { el, x, y } = await hold(1, -600 + wide / 4)
    expect(target()).toBe(41)
    await send(el, 'pointerup', x, y)
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, expect.closeTo(75, 0), 20, 41]])
    expect([onPage(1), spot(1).left]).toEqual([41, expect.closeTo(left - 600 + wide / 4, -0.5)])
  })
  it('便条的中线没过书脊不算，松手收回这一页的边上；拖过去又拖回来也不算', async () => {
    await open([own(1), own(2, { page: 2 })])
    for (const [id, way] of [[1, 1], [2, -1]] as const) {
      const { left, width } = spot(id), middle = way * (600 - left - width / 2)
      const { el, x, y } = await hold(id, way * (middle - 3))
      expect(target()).toBe(0)
      await send(el, 'pointermove', x + way * 6, y)
      expect(target()).toBe(3 - id)
      await send(el, 'pointermove', x, y)
      expect(target()).toBe(0)
      await send(el, 'pointerup', x, y)
      expect([onPage(id), css(noteEl(id).style.left).part]).toEqual([id, way > 0 ? 1 : 0])
    }
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, 100, 20, 1], [2, 0, 20, 2]])
  })
  it('压着书脊松手：整张收进对页，不会一半在纸外', async () => {
    await open([own(1)])
    const { left, width } = spot(1)
    await drag(1, 600 - left - width / 2 + 5)
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, 0, 20, 2]])
  })
  it('没存上：退回原来那页原来的位置，说明原因', async () => {
    await open([own(1, { x: 30, y: 40 })])
    const before = spot(1)
    let fail = (_: Error) => {}
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise((_, no) => { fail = no }))
    await drag(1, 600, 50)
    expect(onPage(1)).toBe(2)
    fail(new Error('断网了'))
    await settle()
    expect([onPage(1), spot(1), said()]).toEqual([1, before, ['断网了']])
  })
  it('跨页那次没存上，但之后又挪过：不再退回，后一次带着页码把它补对', async () => {
    await open([own(1)])
    let fail = (_: Error) => {}
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise((_, no) => { fail = no }))
    await drag(1, 600)
    await later(400)
    await drag(1, 50, 30)
    const now = spot(1)
    fail(new Error('断网了'))
    await settle()
    expect([onPage(1), spot(1), said()]).toEqual([2, now, []])
    expect(vi.mocked(api.moveNote).mock.calls.map(([, , , page]) => page)).toEqual([2, 2])
    await later(20_000)
    expect([onPage(1), kept(1).page]).toEqual([2, 2])
  })
  it('用鼠标拖过去之后焦点还在便条上，方向键接着挪它、不翻页；没存上退回来也一样', async () => {
    await open([own(1)])
    noteEl(1).focus()
    await drag(1, 600)
    expect(document.activeElement).toBe(noteEl(1))
    await key(document.activeElement!, 'ArrowDown')
    expect([laid(), leaf(), kept(1).page, kept(1).y]).toEqual([[1, 2], [], 2, 22])
    vi.mocked(api.moveNote).mockRejectedValueOnce(new Error('断网了'))
    await drag(1, -600)
    expect([onPage(1), document.activeElement === noteEl(1)]).toEqual([2, true])
  })
  it('点一下马上又按住拖走：照样拖得动，不当成双击', async () => {
    await open([own(1)])
    await tap(1)
    await drag(1, 600)
    expect([onPage(1), said()]).toEqual([2, ['已跨页贴到第 2 页']])
    await later(400)
    await drag(1, 30)
    await tap(1)
    expect(said()).toEqual(['已跨页贴到第 2 页']) // 刚拖完接着点一下，也不算双击
  })
  it('来电、系统手势打断：放回原处，不发请求，对页的虚框也收掉', async () => {
    await open([own(1)])
    const before = spot(1)
    const { el, x, y } = await hold(1, 600, 80)
    expect(target()).toBe(2)
    await send(el, 'pointercancel', x, y)
    expect([onPage(1), spot(1), target(), host.querySelector('.dragging')]).toEqual([1, before, 0, null])
    await send(el, 'pointerup', x, y)
    expect(api.moveNote).not.toHaveBeenCalled()
  })
  it('另一根手指碰到同一张、点到别的便条，都不影响正拖着的这根', async () => {
    await open([own(1), own(2, { x: 0, y: 90 })])
    const { left, wide } = spot(1), other = { pointerId: 2, pointerType: 'touch' }
    const { el, x, y } = await hold(1, wide / 4, 0, { pointerType: 'touch' })
    const held = spot(1).left
    await send(el, 'pointermove', x + 300, y, other)
    await send(el, 'pointerup', x + 300, y, other)
    await send(el, 'pointercancel', x + 300, y, other)
    await send(noteEl(2), 'pointerdown', 40, 500, other)
    await send(noteEl(2), 'pointermove', 340, 500, other)
    expect([spot(1).left, css(noteEl(2).style.left).part]).toEqual([held, 0])
    expect(api.moveNote).not.toHaveBeenCalled()
    await send(el, 'pointerup', x, y, { pointerType: 'touch' })
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, expect.closeTo(75, 0), 20, 1]])
    expect(spot(1).left).toBeCloseTo(left + wide / 4, -0.5)
  })
  it('别人的便条拖不动；手一抖不算拖；拖着的时候不能翻页', async () => {
    await open([own(1), note(2)])
    await drag(2, 300)
    await drag(1, 2, 2)
    await later(400) // 隔开一会儿，免得当成点了两下
    expect(api.moveNote).not.toHaveBeenCalled()
    await hold(1, 100)
    await key(document.body, 'ArrowRight')
    expect([laid(), leaf()]).toEqual([[1, 2], []])
  })
  it('手机一次只有一页：往右拖到头就停在边上，不会跨页', async () => {
    phone = true
    await open([own(1), own(2, { page: 1, y: 70 })])
    const { el, x, y } = await hold(1, 600, 0, { pointerType: 'touch' })
    expect(target()).toBe(0)
    await send(el, 'pointerup', x, y, { pointerType: 'touch' })
    await drag(2, -600, 0, { pointerType: 'touch' })
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, 100, 20, 1], [2, 0, 70, 1]])
    expect([laid(), onPage(1)]).toEqual([[1], 1])
  })
})

describe('键盘', () => {
  it('方向键挪自己的便条，不会同时翻页；停在别人的便条上时照样翻页', async () => {
    await open([own(1), note(2)])
    for (const name of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp']) await key(noteEl(1), name)
    expect(vi.mocked(api.moveNote).mock.calls.map(([, x, y]) => [x, y])).toEqual([[52, 20], [52, 22], [50, 22], [50, 20], [50, 18]])
    expect([laid(), leaf()]).toEqual([[1, 2], []])
    await key(noteEl(2), 'ArrowRight')
    expect(leaf()).toEqual([2, 3])
    expect(api.moveNote).toHaveBeenCalledTimes(5)
  })
  it('顶到书脊停一下，再按一下过到对页，焦点跟过去；外侧的边过不去', async () => {
    await open([own(1, { x: 99 })])
    noteEl(1).focus()
    const press = (name: string) => key(document.activeElement!, name)
    await press('ArrowRight')
    expect([onPage(1), css(noteEl(1).style.left).part]).toEqual([1, 1])
    await press('ArrowRight')
    expect([onPage(1), css(noteEl(1).style.left).part, document.activeElement]).toEqual([2, 0, noteEl(1)])
    await press('ArrowRight')
    await press('ArrowLeft')
    expect(onPage(1)).toBe(2)
    await press('ArrowLeft')
    expect([onPage(1), css(noteEl(1).style.left).part, document.activeElement]).toEqual([1, 1, noteEl(1)])
    expect(vi.mocked(api.moveNote).mock.calls).toEqual([[1, 100, 20, 1], [1, 0, 20, 2], [1, 2, 20, 2], [1, 0, 20, 2], [1, 100, 20, 1]])
    // 第 1 页的左边、第 2 页的右边是书的外沿
    kept(1).x = 0
    server.version++
    await later(20_000)
    await key(noteEl(1), 'ArrowLeft')
    expect([onPage(1), css(noteEl(1).style.left).part, laid()]).toEqual([1, 0, [1, 2]])
  })
  it('按住方向键不放：顶到书脊就停住，松开再按一下才过去', async () => {
    await open([own(1, { x: 96 })])
    for (let i = 0; i < 6; i++) await key(noteEl(1), 'ArrowRight', { repeat: i > 0 })
    expect([onPage(1), css(noteEl(1).style.left).part, laid()]).toEqual([1, 1, [1, 2]])
    await key(noteEl(1), 'ArrowRight')
    expect(onPage(1)).toBe(2)
  })
  it('过到对页没存上：退回原处，焦点也跟回来', async () => {
    await open([own(1, { x: 100 })])
    vi.mocked(api.moveNote).mockRejectedValueOnce(new Error('断网了'))
    noteEl(1).focus()
    await key(noteEl(1), 'ArrowRight')
    expect([onPage(1), css(noteEl(1).style.left).part, said(), document.activeElement === noteEl(1)]).toEqual([1, 1, ['断网了'], true])
  })
  it('删除键撕掉自己的，先问一句；别人的按了没反应', async () => {
    await open([own(1), note(2)])
    await key(noteEl(2), 'Delete')
    await later(400)
    expect([dialog(), onPage(2), vi.mocked(api.batchDeleteNotes).mock.calls]).toEqual([null, 1, []])
    for (const name of ['Delete', 'Backspace']) {
      await key(noteEl(1), name)
      expect(dialog()?.textContent).toContain('撕掉这张便条？')
      await click('留着')
      await later(50) // 弹窗收起来
      expect(dialog()).toBeNull()
    }
    expect(api.deleteNote).not.toHaveBeenCalled()
  })
  it('没有选中便条时左右键翻页；带组合键、正在选词、在输入框里、弹窗开着都不翻', async () => {
    await open([note(1)], { admin: true })
    await key(document.body, 'ArrowRight')
    await later(600)
    expect(laid()).toEqual([3, 4])
    await key(document.body, 'ArrowLeft')
    await later(600)
    expect(laid()).toEqual([1, 2])
    for (const init of [{ altKey: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { isComposing: true }]) await key(document.body, 'ArrowRight', init)
    await manage()
    await key(host.querySelector('input[type=search]')!, 'ArrowRight')
    expect([laid(), leaf()]).toEqual([[1, 2], []])
    await key(document.body, 'ArrowRight') // 管理的时候也能翻
    expect(leaf()).toEqual([2, 3])
    await key(document.body, 'Escape')
    await later(600)
    await click('P.003')
    expect(dialog()).toBeTruthy()
    await key(document.body, 'ArrowRight')
    expect([laid(), leaf()]).toEqual([[3, 4], []])
  })
})

describe('翻页', () => {
  it('往后翻：左边还垫着旧页，右边已经是新页；纸片正面是翻走的、背面是翻来的', async () => {
    await open([note(1, { page: 2 }), note(2, { page: 3 }), note(3, { page: 4 })])
    await later(400) // 邻页备好
    await click('下一页')
    expect([laid(), leaf(), host.querySelector('.flip-stage')!.classList.contains('next')]).toEqual([[1, 4], [2, 3], true])
    // 纸片两面印着各自的便条，只看不动
    expect([...host.querySelectorAll('.leaf-face')].map((el) => el.querySelector('.note-text')?.textContent)).toEqual(['便条1', '便条2'])
    expect(host.querySelector('.leaf-face [data-id], .leaf-face button')).toBeNull()
    await later(500)
    expect(leaf()).toEqual([2, 3])
    await later(20)
    expect([laid(), leaf()]).toEqual([[3, 4], []])
  })
  it('往回翻、隔着很多页跳：两面和底下都对', async () => {
    await open([note(1, { page: 42 })], { page: 3, latest: 42 })
    await click('上一页')
    expect([laid(), leaf(), host.querySelector('.flip-stage')!.classList.contains('prev')]).toEqual([[1, 4], [3, 2], true])
    await later(520)
    expect(laid()).toEqual([1, 2])
    host.querySelector<HTMLElement>('.ribbon')!.click()
    await settle()
    expect([laid(), leaf()]).toEqual([[1, 42], [2, 41]])
    await later(520)
    expect(laid()).toEqual([41, 42])
  })
  it('连着快翻：上一张先落平，每次都从刚翻到的那页接着翻；往回翻的途中又往前也对', async () => {
    await open([])
    const seen: unknown[] = []
    for (const label of ['下一页', '下一页', '下一页', '上一页', '上一页', '下一页']) { await click(label); seen.push([laid(), leaf()]); await later(100) }
    expect(seen).toEqual([[[1, 4], [2, 3]], [[3, 6], [4, 5]], [[5, 8], [6, 7]], [[5, 8], [7, 6]], [[3, 6], [5, 4]], [[3, 6], [4, 5]]])
    await later(400)
    expect(leaf()).toEqual([4, 5]) // 前几张的计时不会把这一张提前收掉
    await later(20)
    expect([laid(), leaf()]).toEqual([[5, 6], []])
  })
  it('手机：一次一页，纸片背面只有纸', async () => {
    phone = true
    await open([])
    await click('下一页')
    expect([laid(), leaf()]).toEqual([[2], [1, 0]])
    await later(520)
    expect([laid(), leaf()]).toEqual([[2], []])
    await click('上一页')
    expect([laid(), leaf()]).toEqual([[2], [1, 0]])
    await later(520)
    expect(laid()).toEqual([1])
  })
  it('系统减弱动态效果时直接换页，没有纸片', async () => {
    calm = true
    await open([])
    await click('下一页')
    expect([laid(), leaf()]).toEqual([[3, 4], []])
  })
  it('第 1 页和第 100 页到头：按钮不能点，按键、滑动也不动，不去取书外面的页', async () => {
    const all = [1, 2, 97, 98, 99, 100].map((p) => note(p, { page: p }))
    for (const [small, page, edge, way, far] of [[false, 1, [1, 2], '上一页', 'ArrowLeft'], [false, 100, [99, 100], '下一页', 'ArrowRight'], [true, 1, [1], '上一页', 'ArrowLeft'], [true, 100, [100], '下一页', 'ArrowRight']] as const) {
      phone = small
      await open(all, { page })
      await later(600)
      expect(laid()).toEqual(edge)
      expect((button(way) as HTMLButtonElement).disabled).toBe(true)
      expect((button(way === '上一页' ? '下一页' : '上一页') as HTMLButtonElement).disabled).toBe(false)
      await key(document.body, far)
      if (small) { const dx = far === 'ArrowLeft' ? 120 : -120; await send(sheet(page), 'pointerdown', 180, 600, { pointerType: 'touch' }); await send(sheet(page), 'pointerup', 180 + dx, 600, { pointerType: 'touch' }) }
      expect([laid(), leaf()]).toEqual([edge, []])
      close()
    }
    for (const [, from, span] of asked()) { expect(from).toBeGreaterThanOrEqual(1); expect(Number(from) + Number(span) - 1).toBeLessThanOrEqual(100) }
  })
  it('地址里带着页码就从那页打开，不对就从第 1 页开始', async () => {
    for (const [page, first] of [['42', 41], ['0', 1], ['101', 1], ['2.5', 1], ['abc', 1]] as const) {
      await open([], { page })
      await later(500)
      expect([page, laid(), asked().filter(([, from]) => from === first)]).toEqual([page, [first, first + 1], [['', first, 2]]]) // 只问一次
      vi.mocked(api.listNotes).mockClear()
      close()
    }
  })
})

describe('按页取', () => {
  const everywhere = () => Array.from({ length: 50 }, (_, i) => note(i + 1, { page: i * 2 + 1 }))
  it('先取翻开的这两页，空下来再备好前后邻页', async () => {
    await open(everywhere())
    expect(asked()).toEqual([['', 1, 2]])
    await later(300)
    expect(asked()).toEqual([['', 1, 2], ['', 3, 2]])
    await click('P.001')
    ;[...dialog()!.querySelectorAll<HTMLElement>('.pages button')].find((b) => b.getAttribute('aria-label')!.startsWith('第 41 页'))!.click()
    await later(120)
    expect(asked().slice(2)).toEqual([['', 41, 2]])
    await later(300)
    expect(asked().slice(3)).toEqual([['', 43, 2], ['', 39, 2]])
  })
  it('翻到备好的页马上看得到，带着版本号去问一声；变了才换', async () => {
    await open(everywhere())
    await later(300)
    vi.mocked(api.listNotes).mockClear()
    await click('下一页')
    expect(sheet(4).textContent).toContain('还空着')
    await later(520)
    expect(sheet(3).textContent).toContain('便条2')
    expect(asked()[0]).toEqual(['v1', 3, 2])
    await click('上一页')
    await later(520)
    server.notes.push(note(90, { page: 3, text: '刚贴的' }))
    server.version++
    await click('下一页')
    await later(520)
    expect(sheet(3).textContent).toContain('刚贴的')
  })
  it('飞快翻过去的页不取，停下来才取', async () => {
    await open(everywhere())
    await later(400)
    vi.mocked(api.listNotes).mockClear()
    for (let i = 0; i < 5; i++) { await key(document.body, 'ArrowRight'); await later(60) }
    expect(asked()).toEqual([])
    await later(120)
    expect(asked()).toEqual([['', 11, 2]])
    await later(300)
    expect(asked().slice(1)).toEqual([['', 13, 2], ['', 9, 2]])
  })
  it('目录上写着空的页不用备，翻过去直接说还空着；还不知道的先说正在取', async () => {
    await open([note(1), note(2, { page: 6 })])
    await later(400)
    expect(asked()).toEqual([['', 1, 2]])
    await click('下一页')
    await later(520)
    expect([sheet(3), sheet(4)].map((el) => el.textContent)).toEqual([expect.stringContaining('第 3 页还空着'), expect.stringContaining('第 4 页还空着')])
    expect(asked().slice(1)).toEqual([['', 3, 2]])
    await later(400)
    expect(asked().slice(2)).toEqual([['', 5, 2]]) // 第 6 页有一张，值得备
    await click('P.003')
    const go = (() => { let done = () => {}; vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise((ok) => { done = () => ok({ admin: false, version: 'v1', notes: [note(3, { page: 21 })] }) })); return () => done() })()
    server.notes.push(note(3, { page: 21 }))
    const field = dialog()!.querySelector<HTMLInputElement>('input[type=number]')!
    field.value = '6'; field.dispatchEvent(new Event('input')); await settle()
    dialog()!.querySelector('form')!.requestSubmit()
    await later(520)
    expect([laid(), sheet(6).textContent]).toEqual([[5, 6], expect.stringContaining('便条2')])
    go()
  })
  it('路上的旧列表：自己拖过之后作废，便条不会跳回去', async () => {
    await open([own(1)])
    let late = () => {}
    const old = { admin: false, version: 'v0', notes: structuredClone(server.notes) }
    vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise((ok) => { late = () => ok(old) }))
    await later(20_000)
    await drag(1, 600)
    late()
    await settle()
    expect(onPage(1)).toBe(2)
  })
  it('头一回取的那页在路上时自己动过：旧的作废，缓一缓再取一次，不会一直空着', async () => {
    await open([note(1), note(2, { page: 41 })], { admin: true, latest: 41 })
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('断网了')) // 整本没取到，第 41 页就还没见过
    await manage()
    for (const step of ['全选', '批量揭掉', '揭掉 1 张', '退出管理']) await click(step)
    await later(400)
    let late = () => {}
    vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise((ok) => { late = () => ok({ admin: true, version: 'v0', notes: [note(2, { page: 41, text: '旧的' })] }) }))
    host.querySelector<HTMLElement>('.ribbon')!.click()
    await later(520)
    expect([laid(), sheet(41).textContent]).toEqual([[41, 42], expect.stringContaining('正在取')])
    await click('撤销') // 那一页还没取回来，这时撤销刚才揭掉的
    late()
    await later(350)
    const here = () => asked().filter(([, from]) => from === 41).length
    expect([here(), sheet(41).textContent]).toEqual([1, expect.stringContaining('正在取')]) // 不会立刻连着再发
    await later(100)
    expect([here(), sheet(41).textContent]).toEqual([2, expect.stringContaining('便条2')])
  })
  it('存改动的时候翻到没取过的页：等存完才去取，问到的就是新样子', async () => {
    await open([own(1), note(2, { page: 41 })], { latest: 41 })
    let saved = () => {}
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise((ok) => { saved = () => ok() }))
    await drag(1, 100)
    vi.mocked(api.listNotes).mockClear()
    host.querySelector<HTMLElement>('.ribbon')!.click()
    await later(2000)
    expect([asked(), sheet(41).textContent]).toEqual([[], expect.stringContaining('正在取')])
    saved()
    await settle()
    expect([asked(), sheet(41).textContent]).toEqual([[['', 41, 2]], expect.stringContaining('便条2')])
  })
  it('存改动的时候定时刷新先停一停，免得问到旧样子', async () => {
    await open([own(1)])
    let saved = () => {}
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise((ok) => { saved = () => ok() }))
    await drag(1, 100)
    vi.mocked(api.listNotes).mockClear()
    await later(40_000)
    expect(asked()).toEqual([])
    saved()
    await settle()
    await later(20_000)
    expect(asked()).toEqual([['', 1, 2]])
  })
  it('第一次就没取到：说明原因，重试后打开；翻过几页之后没取到只提示，不收走本子', async () => {
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('网络断了'))
    await open([note(1)])
    expect([host.textContent!.includes('网络断了'), laid()]).toEqual([true, []])
    await click('重试')
    expect(sheet(1).textContent).toContain('便条1')
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('又断了'))
    await click('下一页')
    await later(520)
    expect([laid(), said()]).toEqual([[3, 4], ['又断了']])
  })
  it('某一页头一回没取到：那一页上给个重试，点了重新取；取过的页没问到不打扰', async () => {
    await open([note(1), note(2, { page: 41 })], { latest: 41 })
    await later(400)
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('断网了'))
    host.querySelector<HTMLElement>('.ribbon')!.click()
    await later(520)
    const again = (p: number) => sheet(p).querySelector<HTMLButtonElement>('.j-empty button')
    expect([sheet(41).textContent, again(41)?.textContent, said()]).toEqual([expect.stringContaining('没有取到'), '重试', ['断网了']])
    let done = () => {}
    vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise((ok) => { done = () => ok({ admin: false, version: 'v1', notes: structuredClone(server.notes.filter((n) => n.page === 41)) }) }))
    vi.mocked(api.listNotes).mockClear()
    again(41)!.click()
    await settle()
    expect([asked(), again(41), sheet(41).textContent]).toEqual([[['', 41, 2]], null, expect.stringContaining('正在取')])
    done()
    await settle()
    expect([onPage(2), again(41)]).toEqual([41, null])
    // 翻回取过的第 1 页，这次没问到：手里那份照样看，不提示也没有重试
    toastState.list.length = 0
    vi.mocked(api.listNotes).mockRejectedValue(new Error('断网了'))
    for (let i = 0; i < 20; i++) await click('上一页')
    await later(520)
    expect([onPage(1), said(), host.querySelector('.j-empty button')]).toEqual([1, [], null])
  })
})

describe('目录', () => {
  const jump = async () => { await click('P.0'); return dialog()! }
  it('有留言的页带着张数，空的不列；点一下就到', async () => {
    vi.mocked(api.getNotePages).mockResolvedValueOnce({ total_pages: 100, latest: 42, counts: { 42: 1, 9: 0, 1: 2, 7: 1 } })
    await open([note(1), note(2), note(3, { page: 42 }), note(4, { page: 7 })])
    const box = await jump(), pages = () => [...box.querySelectorAll<HTMLElement>('.pages button')]
    expect(pages().map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-current')])).toEqual([['第 1 页，2 张', 'page'], ['第 7 页，1 张', null], ['第 42 页，1 张', null]])
    pages()[2]!.click()
    await later(520)
    expect([dialog(), laid()]).toEqual([null, [41, 42]])
  })
  it('自己刚挪走、刚撕掉的，张数跟着变：手里有的页马上就对，挪空的页马上不列', async () => {
    const pages = async () => { const box = await jump(), list = [...box.querySelectorAll('.pages button')].map((b) => b.getAttribute('aria-label')); await click('关闭'); await later(50); return list }
    await open([own(1), own(2, { y: 70 }), own(3, { page: 2, x: 0 })])
    vi.mocked(api.getNotePages).mockImplementationOnce(() => new Promise(() => {})) // 目录还在路上
    await drag(1, 600)
    expect(await pages()).toEqual(['第 1 页，1 张', '第 2 页，2 张'])
    vi.mocked(api.getNotePages).mockImplementationOnce(() => new Promise(() => {}))
    await drag(2, 600)
    expect(await pages()).toEqual(['第 2 页，3 张'])
    await key(noteEl(3), 'Delete')
    await click('撕掉')
    await later(400)
    expect(await pages()).toEqual(['第 2 页，2 张'])
  })
  it('输入 0、101、3.5 或者什么都没填，不跳，说清楚能填什么；填对了就翻过去', async () => {
    await open([])
    const box = await jump(), field = box.querySelector<HTMLInputElement>('input[type=number]')!, form = box.querySelector('form')!
    const go = async (value: string) => { toastState.list.length = 0; field.value = value; field.dispatchEvent(new Event('input')); await settle(); form.dispatchEvent(new Event('submit', { cancelable: true })); await settle() }
    for (const wrong of ['0', '101', '3.5', '', '-2']) {
      await go(wrong)
      expect([wrong, !!dialog(), laid(), leaf(), said()]).toEqual([wrong, true, [1, 2], [], ['请输入 1 到 100 之间的页码']])
    }
    await go('100')
    await later(520)
    expect([dialog(), laid()]).toEqual([null, [99, 100]])
  })
  const slide = (box: HTMLElement) => {
    const range = box.querySelector<HTMLInputElement>('input[type=range]')!
    const to = async (value: number) => { range.value = String(value); range.dispatchEvent(new Event('input')); await settle() }
    const done = async () => { range.dispatchEvent(new Event('change')); await later(50) }
    // 浏览器里的先后：用手拨是按下、一路 input、松手、change；用方向键是每按一下 keydown、input、change；没拨动就没有 change
    return { range, to, done, press: () => send(range, 'pointerdown', 10, 10), lift: () => send(range, 'pointerup', 10, 10), step: async (value: number) => { await key(range, 'ArrowRight'); await to(value); await done() }, label: () => box.querySelector('output')!.textContent }
  }
  it('拨书口：用手拨，松开就翻过去；拨的途中只报页码和张数', async () => {
    await open([note(1, { page: 60 })])
    const { to, done, press, lift, label } = slide(await jump())
    await press()
    await to(30)
    await to(60)
    expect([label(), !!dialog(), leaf()]).toEqual(['第 60 页 · 1 张', true, []])
    await lift()
    await done()
    await later(520)
    expect([dialog(), laid()]).toEqual([null, [59, 60]])
  })
  it('拨书口：用方向键一格一格走不会翻，按回车才翻', async () => {
    await open([])
    const { range, step, label } = slide(await jump())
    for (const p of [2, 3, 4, 5]) await step(p)
    expect([label(), !!dialog(), leaf()]).toEqual(['第 5 页', true, []])
    await key(range, 'Enter')
    await later(520)
    expect([dialog(), laid()]).toEqual([null, [5, 6]])
  })
  it('拨书口：按下滑块没拨动就关了，再打开是新的一次，不记得上回按过', async () => {
    await open([])
    const first = slide(await jump())
    await first.press()
    await first.lift()
    await click('关闭')
    await later(50)
    const { to, done, label } = slide(await jump())
    expect(label()).toBe('第 1 页')
    await to(9) // 读屏调滑块只有 input、change，没有按键
    await done()
    expect([!!dialog(), leaf()]).toEqual([true, []])
  })
  it('拨书口：先用鼠标点一下滑块没拨动，再用方向键，仍然要按回车才翻', async () => {
    await open([])
    const { step, press, lift } = slide(await jump())
    await press()
    await lift()
    for (const p of [2, 3]) await step(p)
    expect([!!dialog(), laid(), leaf()]).toEqual([true, [1, 2], []])
  })
})

describe('朱砂丝带', () => {
  const ribbon = () => host.querySelector<HTMLElement>('.ribbon')!
  const marked = () => [...host.querySelectorAll('.sheet')].filter((el) => el.querySelector('.j-stamp [data-icon="bookmark"]')).map(pageNo)
  it('没夹过就停在最近有新留言的那页，点一下飞过去；已经在那儿就不翻', async () => {
    await open([note(1, { page: 42 })], { latest: 42 })
    expect([ribbon().getAttribute('aria-label'), marked()]).toEqual(['翻到最近有新留言的第 42 页', []])
    ribbon().click()
    await later(520)
    expect([laid(), marked()]).toEqual([[41, 42], [42]])
    ribbon().click()
    await settle()
    expect([leaf(), said()]).toEqual([[], ['丝带就夹在第 42 页']])
    close()
    await open([], { latest: null })
    expect(ribbon().getAttribute('aria-label')).toBe('翻到最近有新留言的第 1 页')
  })
  it('夹在哪页就记在本机，下次打开还在；再点一下取下来，又回去跟着新留言', async () => {
    await open([note(1, { page: 42 })], { latest: 42, page: 5 })
    await click('夹书签')
    expect([localStorage.getItem('fz_journal_bookmark'), ribbon().getAttribute('aria-label'), marked()]).toEqual(['5', '回到夹着书签的第 5 页', [5]])
    close()
    await open([note(1, { page: 42 })], { latest: 42 })
    expect(button('夹书签')).toBeTruthy()
    ribbon().click()
    await later(520)
    expect(laid()).toEqual([5, 6])
    await click('取下书签')
    expect([localStorage.getItem('fz_journal_bookmark'), ribbon().getAttribute('aria-label')]).toEqual([null, '翻到最近有新留言的第 42 页'])
  })
  it('本机记的页码坏了，当没夹过', async () => {
    for (const bad of ['abc', '0', '101', '2.5', '']) {
      localStorage.setItem('fz_journal_bookmark', bad)
      await open([], { latest: 9 })
      expect(ribbon().getAttribute('aria-label')).toBe('翻到最近有新留言的第 9 页')
      close()
    }
  })
})

describe('小红花', () => {
  it('不能给自己盖：双击、按回车都不发请求，便条摇摇头', async () => {
    await open([own(1, { likes: 2 })])
    await twice(1)
    expect([noteEl(1).classList.contains('shake'), said()]).toEqual([true, ['不能给自己盖小红花，留给朋友来贴吧']])
    await later(400)
    expect(noteEl(1).classList.contains('shake')).toBe(false)
    await key(noteEl(1), 'Enter')
    expect(noteEl(1).classList.contains('shake')).toBe(true)
    expect([api.likeNote, api.moveNote].map((f) => vi.mocked(f).mock.calls.length)).toEqual([0, 0])
    expect([seal(1), noteEl(1).querySelector('.like-seal')!.tagName]).toEqual(['✿2', 'SPAN']) // 收到的只能看
  })
  it('点自己便条上的圆印：提示不能给自己盖，不会把便条拿起来', async () => {
    await open([own(1, { likes: 2 })])
    const capture = vi.spyOn(Element.prototype, 'setPointerCapture'), mark = noteEl(1).querySelector<HTMLElement>('.like-seal')!, { left, top } = spot(1)
    await send(mark, 'pointerdown', left + 170, top)
    // 一旦捕获了指针，浏览器会把这次点击算到便条头上，圆印就收不到了
    expect(capture).not.toHaveBeenCalled()
    await send(mark, 'pointerup', left + 170, top)
    mark.click()
    await settle()
    expect([said(), noteEl(1).classList.contains('shake'), seal(1)]).toEqual([['不能给自己盖小红花，留给朋友来贴吧'], true, '✿2'])
    expect([api.likeNote, api.moveNote].map((f) => vi.mocked(f).mock.calls.length)).toEqual([0, 0])
  })
  it('双击别人的盖上，再双击收回；没有赞时不露出圆印；慢慢点两下、两张各点一下都不算', async () => {
    await open([note(1), note(2)])
    await tap(1); await later(300); await tap(1); await later(300)
    await tap(1); await tap(2); await later(300)
    expect(api.likeNote).not.toHaveBeenCalled()
    expect(seal(1)).toBe('')
    await twice(1)
    expect([vi.mocked(api.likeNote).mock.calls, seal(1), noteEl(1).querySelector('.like-seal')!.getAttribute('aria-pressed')]).toEqual([[[1]], '✿1', 'true'])
    await later(600)
    await twice(1)
    expect([vi.mocked(api.likeNote).mock.calls, seal(1)]).toEqual([[[1], [1]], ''])
    expect(seal(2)).toBe('')
  })
  it('点圆印、按回车也一样；圆印分三档', async () => {
    await open([note(1, { likes: 2 }), note(2, { likes: 5 })])
    noteEl(1).querySelector<HTMLElement>('.like-seal')!.click(); await settle()
    await key(noteEl(2), 'Enter')
    expect([vi.mocked(api.likeNote).mock.calls, seal(1), seal(2)]).toEqual([[[1], [2]], '赞3', '✦6'])
  })
  it('半秒内连点只发一次；上一次还没回来，等多久都不再发', async () => {
    await open([note(1), note(2)])
    await key(noteEl(1), 'Enter')
    await later(400)
    await key(noteEl(1), 'Enter')
    expect([vi.mocked(api.likeNote).mock.calls, seal(1)]).toEqual([[[1]], '✿1'])
    let done = () => {}
    vi.mocked(api.likeNote).mockImplementationOnce(() => new Promise((ok) => { done = () => ok({ liked: true, likes: 1 }) }))
    await key(noteEl(2), 'Enter') // 冷却是各算各的
    await later(3000)
    await key(noteEl(2), 'Enter')
    expect([vi.mocked(api.likeNote).mock.calls, seal(2)]).toEqual([[[1], [2]], '✿1'])
    done()
    await settle()
    await key(noteEl(2), 'Enter')
    expect(api.likeNote).toHaveBeenCalledTimes(3)
  })
  it('没盖成：收回去，说明原因；没收回成：还给他', async () => {
    await open([note(1), note(2, { likes: 3, liked: true })])
    let fail = (_: Error) => {}
    vi.mocked(api.likeNote).mockImplementation(() => new Promise((_, no) => { fail = no }))
    await key(noteEl(1), 'Enter')
    expect(seal(1)).toBe('✿1') // 先盖上，不等回信
    fail(new Error('操作太快啦'))
    await settle()
    expect([seal(1), said()]).toEqual(['', ['操作太快啦']])
    await key(noteEl(2), 'Enter')
    expect(seal(2)).toBe('✿2')
    fail(new Error('断网了'))
    await settle()
    expect([seal(2), noteEl(2).querySelector('.like-seal')!.getAttribute('aria-pressed')]).toEqual(['赞3', 'true'])
  })
})

describe('撕角', () => {
  const corner = (id: number) => noteEl(id).querySelector<HTMLElement>('.peel-hit')
  /** 按住右下角往左上斜掀这么多张宽，松手后浏览器还会补一次点击 */
  async function peel(id: number, part: number, end = 'pointerup') {
    const el = corner(id)!, reach = (spot(id).width * part) / 0.76 / 2
    await send(el, 'pointerdown', 300, 300)
    await send(el, 'pointermove', 300 - reach, 300 - reach)
    await send(el, end, 300 - reach, 300 - reach)
    if (end === 'pointerup') { el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); await settle() }
  }
  it('自己的：掀过 0.34 张宽才算，往反方向拉不算；先问一句，确认了才删，纸飞走后才不见', async () => {
    await open([own(1), own(2)])
    await peel(1, 0.32)
    await peel(1, -0.6)
    expect([dialog(), vi.mocked(api.deleteNote).mock.calls]).toEqual([null, []])
    toastState.list.length = 0
    await peel(1, 0.36)
    expect(dialog()?.textContent).toContain('便条1')
    await click('留着')
    expect(api.deleteNote).not.toHaveBeenCalled()
    await peel(1, 0.36)
    await click('撕掉')
    expect([vi.mocked(api.deleteNote).mock.calls, noteEl(1).classList.contains('tearing')]).toEqual([[[1]], true])
    await later(400)
    expect([noteEl(1), onPage(2), said()]).toEqual([null, 1, []])
    expect(api.moveNote).not.toHaveBeenCalled() // 掀角不会顺带把便条拖走
  })
  it('管理员撕别人的：不用问，直接进回收站，可以撤销，回到原来那页原来的位置', async () => {
    await open([note(1, { x: 30, y: 60 }), note(2)], { admin: true })
    const before = spot(1)
    await peel(1, 0.36)
    await later(400)
    expect([dialog(), noteEl(1), said()]).toEqual([null, null, ['撕掉了 1 张便条']])
    expect([vi.mocked(api.batchDeleteNotes).mock.calls, vi.mocked(api.deleteNote).mock.calls]).toEqual([[[[1]]], []])
    await click('撤销')
    expect(vi.mocked(api.batchRestoreNotes).mock.calls).toEqual([[[1]]])
    expect([onPage(1), spot(1)]).toEqual([1, before])
  })
  it('管理员能挪、能撕别人的，普通人不能；举报、回收站、批量管理都收在管理台里', async () => {
    for (const admin of [true, false]) {
      vi.mocked(api.moveNote).mockClear()
      await open([note(1, { x: 30, y: 60 })], { admin })
      await drag(1, 100)
      expect([vi.mocked(api.moveNote).mock.calls.length, !!noteEl(1).querySelector('.peel-hit'), !!button('管理台')]).toEqual([Number(admin), admin, admin])
      expect([button('回收站'), button('批量管理')]).toEqual([undefined, undefined])
      if (admin) { await click('管理台'); expect([!!button('回收站'), !!button('批量管理')]).toEqual([true, true]) }
      close()
    }
  })
  it('管理员自己的也先问，走的是彻底删除', async () => {
    await open([own(1)], { admin: true })
    await peel(1, 0.36)
    expect(dialog()?.textContent).toContain('撕掉这张便条？')
    await click('撕掉')
    expect([vi.mocked(api.deleteNote).mock.calls, vi.mocked(api.batchDeleteNotes).mock.calls]).toEqual([[[1]], []])
  })
  it('掀到一半被打断不算撕；鼠标点一下角也不算，提示怎么撕', async () => {
    await open([own(1)])
    await peel(1, 0.6, 'pointercancel')
    expect([dialog(), noteEl(1).classList.contains('peeling')]).toEqual([null, false])
    await peel(1, 0)
    expect([dialog(), said()]).toEqual([null, ['按住右下角往左上斜掀，就能撕掉这张便条']])
  })
  it('掀不方便的，提示里有「直接撕掉」：和掀角一样先问一句；掀了一截没过线的不提示', async () => {
    await open([own(1)])
    await peel(1, 0.2)
    expect(said()).toEqual([])
    await peel(1, 0)
    await later(3000) // 带按钮的提示多留一会儿
    await click('直接撕掉')
    expect([dialog()?.textContent, said()]).toEqual([expect.stringContaining('撕掉这张便条？'), []])
    await click('撕掉')
    expect(vi.mocked(api.deleteNote).mock.calls).toEqual([[1]])
  })
  it('键盘、读屏点角上的按钮等于撕；别人的便条没有这个角', async () => {
    await open([own(1), note(2)])
    expect(corner(2)).toBeNull()
    corner(1)!.click() // 没有坐标的点击，detail 是 0
    await settle()
    expect(dialog()?.textContent).toContain('撕掉这张便条？')
  })
  it('没撕成：飘回原处，说明原因', async () => {
    await open([own(1)])
    vi.mocked(api.deleteNote).mockRejectedValue(new Error('断网了'))
    await peel(1, 0.36)
    await click('撕掉')
    await later(400)
    expect([onPage(1), noteEl(1).classList.contains('tearing'), said()]).toEqual([1, false, ['断网了']])
  })
})

describe('贴一张', () => {
  it('电脑上能选贴在左页还是右页，贴好就在那一页的最上面', async () => {
    await open([note(1, { page: 42 }), note(2, { page: 42 })], { page: 41 })
    await tap(1)
    await click('贴一张手账')
    expect(dialog()!.querySelector('h2')!.textContent).toContain('贴在第 41 页')
    await click('第 42 页')
    const area = dialog()!.querySelector('textarea')!
    area.value = '西瓜在冰箱里'; area.dispatchEvent(new Event('input')); await settle()
    vi.mocked(api.createNote).mockImplementation(async (data) => { server.notes.push(own(9, { ...data })); server.version++; return { id: 9, unlocked: [] } })
    dialog()!.querySelector('form')!.requestSubmit()
    await later(50)
    expect(vi.mocked(api.createNote).mock.calls.map(([data]) => [data.text, data.page])).toEqual([['西瓜在冰箱里', 42]])
    expect([dialog(), onPage(9), laid()]).toEqual([null, 42, [41, 42]])
    expect(Number(noteEl(9).style.zIndex)).toBeGreaterThan(Number(noteEl(1).style.zIndex))
  })
})

describe('叠放', () => {
  it('点一下叠在底下的便条就浮到最上面，别人的也行', async () => {
    await open([note(1), own(2), note(3)])
    const top = () => { const z = [1, 2, 3].map((id) => Number(noteEl(id).style.zIndex)), max = Math.max(...z); return z.filter((v) => v === max).length === 1 ? z.indexOf(max) + 1 : 0 }
    expect(top()).toBe(0)
    for (const id of [1, 2, 3, 1]) { await tap(id); await later(400); expect(top()).toBe(id) }
  })
})

describe('没存上、网慢、地址换页', () => {
  it('跨页没存上时手里又拿着同一张：先放手再退回原页，之后照样能翻页、能拖别的', async () => {
    await open([own(1), own(2, { y: 80 })])
    let fail = (_: Error) => {}
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise((_, no) => { fail = no }))
    await drag(1, 700)
    expect(onPage(1)).toBe(2)
    await hold(1, 40, 0, { pointerId: 7, pointerType: 'touch' }) // 还没松手
    fail(new Error('断网了'))
    await settle()
    expect([onPage(1), said()]).toEqual([1, ['断网了']])
    vi.mocked(api.moveNote).mockClear()
    await drag(2, 60, 0, { pointerId: 8, pointerType: 'touch' })
    expect(vi.mocked(api.moveNote).mock.calls.map(([id]) => id)).toEqual([2])
    await click('下一页')
    await later(600)
    expect(laid()).toEqual([3, 4])
  })
  it('一次挪动迟迟没存完，翻到没看过的页最多等 3 秒就去取', async () => {
    await open([own(1), note(9, { page: 21 })])
    await later(400) // 邻页先备好
    vi.mocked(api.moveNote).mockImplementationOnce(() => new Promise(() => {}))
    await drag(1, 60)
    for (let i = 0; i < 10; i++) await key(document.body, 'ArrowRight')
    await later(600)
    expect([laid(), asked().at(-1)]).not.toEqual([[21, 22], ['', 21, 2]])
    await later(3000)
    expect([laid(), asked().some(([, from]) => from === 21), onPage(9)]).toEqual([[21, 22], true, 21])
  })
})

describe('整本批量管理', () => {
  const picked = () => host.querySelector('.pickbar strong')!.textContent!.replace(/\s/g, '')
  const hits = () => [...host.querySelectorAll<HTMLElement>('.hits button')].map((b) => b.getAttribute('aria-label'))
  const book = () => [note(1), note(2, { text: '广告' }), note(3, { page: 50, text: '广告二' }), note(4, { page: 77 })]
  it('进来先取整本：没翻开的页上的也选得到、揭得掉；命中的页列出来，点一下翻过去', async () => {
    await open(book(), { admin: true })
    await manage()
    expect(asked().at(-1)).toEqual(['整本'])
    expect(hits()).toEqual(['翻到第 1 页，2 张', '翻到第 50 页，1 张', '翻到第 77 页，1 张'])
    await click('全选')
    expect(picked()).toBe('已选4张')
    const search = host.querySelector<HTMLInputElement>('input[type=search]')!
    search.value = '广告'; search.dispatchEvent(new Event('input')); await settle()
    expect(hits()).toEqual(['翻到第 1 页，1 张', '翻到第 50 页，1 张'])
    const before = asked().length
    await click('翻到第 50 页，1 张')
    await later(520)
    expect([laid(), noteEl(3).getAttribute('aria-checked'), asked().length]).toEqual([[49, 50], 'true', before]) // 手里有整本，不用再取
    noteEl(3).click(); await settle()
    expect(picked()).toBe('已选3张')
    noteEl(3).click(); await settle()
    await click('批量揭掉')
    expect(dialog()!.textContent).toContain('小明 · 第 50 页')
    await click('揭掉 4 张')
    expect([...vi.mocked(api.batchDeleteNotes).mock.calls[0]![0]].sort()).toEqual([1, 2, 3, 4])
    await click('撤销')
    expect(onPage(3)).toBe(50)
  })
  it('便条多到一次取不完：提示一声，翻到没取到的页再补', async () => {
    await open([...book(), note(5, { page: 9 })], { admin: true })
    const many = Array.from({ length: 500 }, (_, i) => note(i + 1000, { page: 90 }))
    vi.mocked(api.listNotes).mockResolvedValueOnce({ admin: true, version: 'v1', notes: many })
    await manage()
    expect(said()).toEqual(['便条太多，没取到的旧便条翻到那一页再管理'])
    expect([onPage(1), onPage(2)]).toEqual([1, 1]) // 手里原有的不丢
    await later(400)
    for (let i = 0; i < 4; i++) await key(document.body, 'ArrowRight')
    await later(520)
    expect([asked().at(-1), onPage(5)]).toEqual([['', 9, 2], 9])
  })
  const lots = (n: number) => Array.from({ length: n }, (_, i) => note(i + 1, { page: 90, created_at: `2026-12-01T10:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}` }))
  const sizes = (f: typeof api.batchDeleteNotes | typeof api.batchRestoreNotes) => vi.mocked(f).mock.calls.map(([ids]) => ids.length)
  it('一次最多处理 200 张：多的分几批，一批完了再发下一批；撤销也一样', async () => {
    await open(lots(450), { admin: true })
    await manage()
    await click('全选')
    await click('批量揭掉')
    let first = () => {}
    const work = vi.mocked(api.batchDeleteNotes).getMockImplementation()!
    vi.mocked(api.batchDeleteNotes).mockImplementationOnce((ids) => new Promise((ok) => { first = () => ok(work(ids)) }))
    await click('揭掉 450 张')
    expect(sizes(api.batchDeleteNotes)).toEqual([200])
    first()
    await later(50)
    expect([sizes(api.batchDeleteNotes), server.notes.length, said()]).toEqual([[200, 200, 50], 0, ['揭掉了 450 张便条']])
    expect(new Set(vi.mocked(api.batchDeleteNotes).mock.calls.flatMap(([ids]) => ids)).size).toBe(450) // 不重不漏
    await click('撤销')
    await later(50)
    expect([sizes(api.batchRestoreNotes), server.notes.length, said()]).toEqual([[200, 200, 50], 450, ['放回了 450 张便条']])
  })
  it('分批揭到一半断了：揭掉的算数、能撤销，没处理的还在本子上，说清楚还有几张', async () => {
    await open(lots(450), { admin: true })
    await manage()
    await click('全选')
    await click('批量揭掉')
    const work = vi.mocked(api.batchDeleteNotes).getMockImplementation()!
    vi.mocked(api.batchDeleteNotes).mockImplementationOnce(work).mockRejectedValueOnce(new Error('断网了'))
    await click('揭掉 450 张')
    await later(50)
    expect([sizes(api.batchDeleteNotes), dialog(), server.notes.length]).toEqual([[200, 200], null, 250])
    expect(said()).toEqual(['还有 250 张没处理完，还勾着，可以再揭一次', '揭掉了 200 张便条'])
    expect([hits(), picked()]).toEqual([['翻到第 90 页，250 张'], '已选250张'])
    await click('撤销')
    await later(50)
    expect([sizes(api.batchRestoreNotes), hits()]).toEqual([[200], ['翻到第 90 页，450 张']])
  })
  it('整本没取到：说清楚只能管理翻过的页，照样能选', async () => {
    await open(book(), { admin: true })
    vi.mocked(api.listNotes).mockRejectedValueOnce(new Error('断网了'))
    await manage()
    expect(said()).toEqual(['整本没有取到，现在只能管理翻过的页'])
    await click('全选')
    expect(picked()).toBe('已选2张')
  })
})

describe('手机左右滑', () => {
  const swipe = async (el: Element, dx: number, dy = 0, end = 'pointerup', pointerType = 'touch') => { await send(el, 'pointerdown', 180, 400, { pointerType }); await send(el, end, 180 + dx, 400 + dy, { pointerType }); const now = laid().concat(leaf()); await later(520); return now }
  beforeEach(() => { phone = true })
  it('空白处往左滑是下一页，往右滑是上一页', async () => {
    await open([])
    await swipe(sheet(1), -80, 20)
    expect(laid()).toEqual([2])
    await swipe(sheet(2), 80, -20)
    expect(laid()).toEqual([1])
  })
  it('竖着滑、滑得太短、被系统接管去滚页面，都不翻', async () => {
    await open([])
    for (const [dx, dy, end] of [[-30, 0, 'pointerup'], [-80, 200, 'pointerup'], [0, -300, 'pointerup'], [-80, 0, 'pointercancel']] as const) expect(await swipe(sheet(1), dx, dy, end)).toEqual([1])
  })
  it('从自己的便条上滑是拖便条，不翻页；从别人的便条上滑照样翻', async () => {
    await open([own(1), note(2, { y: 70 }), note(3, { page: 2 })])
    await drag(1, -80, 0, { pointerType: 'touch' })
    await swipe(noteEl(1).querySelector('.peel-hit')!, -80)
    expect(laid()).toEqual([1])
    expect(api.moveNote).toHaveBeenCalledTimes(1)
    await click('留着')
    await swipe(noteEl(2), -80)
    expect(laid()).toEqual([2])
  })
  it('窄窗口里鼠标在空白处按下、拖到纸外才松手，再去点卷角：不会接着上回的算成滑动', async () => {
    await open([own(1)])
    await send(sheet(1), 'pointerdown', 340, 600)
    await send(document.body, 'pointerup', 380, 900)
    const corner = noteEl(1).querySelector('.peel-hit')!
    await send(corner, 'pointerdown', 200, 580)
    await send(corner, 'pointerup', 200, 580)
    expect([laid(), leaf()]).toEqual([[1], []])
    // 正常在窄窗口里用鼠标滑还是翻
    await swipe(sheet(1), -80, 0, 'pointerup', 'mouse')
    expect(laid()).toEqual([2])
  })
  it('电脑上用鼠标在空白处拖不翻页', async () => {
    phone = false
    await open([])
    await swipe(sheet(1), -200, 0, 'pointerup', 'mouse')
    expect(laid()).toEqual([1, 2])
  })
})
