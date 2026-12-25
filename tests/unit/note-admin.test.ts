// @vitest-environment jsdom
/** 手账本批量管理：选择规则、普通用户无感、批量揭掉与撤销、框选、键盘、带按钮的提示。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App } from 'vue'
import * as api from '../../src/api/life'
import type { Note } from '../../src/api/life'
import BaseToast from '../../src/components/common/BaseToast.vue'
import { boxOf, groupByAuthor, hasAll, hitNotes, invertPick, matchNotes, putBack, toggleAll } from '../../src/components/life/NotePicker.vue'
import { runToastAction, toast, toastState } from '../../src/composables/useToast'
import WallPage from '../../src/views/life/WallPage.vue'

// 写便条的面板要知道是谁在写
setActivePinia(createPinia())
vi.mock('../../src/api/life', () => ({
  listNotes: vi.fn(), createNote: vi.fn(), deleteNote: vi.fn(), likeNote: vi.fn(), moveNote: vi.fn(),
  batchDeleteNotes: vi.fn(), batchRestoreNotes: vi.fn(), getNoteTrash: vi.fn(), getNotePages: vi.fn(),
}))
vi.mock('../../src/api/admin', () => ({ getReports: async () => [], dismissReport: vi.fn(), findAccounts: vi.fn(), muteAccount: vi.fn(), banAccount: vi.fn() }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))

const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, replace: vi.fn() }))
vi.mock('vue-router', () => ({ useRoute: () => nav, useRouter: () => nav }))

const note = (id: number, over: Partial<Note> = {}): Note => ({
  id, text: `便条${id}`, color: 'yellow', emoji: '', x: 0, y: 0, rotate: 0, likes: 0, liked: false, mine: false, author: '小明', author_id: 1, avatar: null, created_at: `2026-12-0${id}T10:00:00`, ...over,
})
const sorted = (set: Iterable<number>) => [...set].sort((a, b) => a - b)

describe('选择规则', () => {
  const boxes = [{ id: 1, left: 0, top: 0, right: 100, bottom: 100 }, { id: 2, left: 200, top: 0, right: 300, bottom: 100 }, { id: 3, left: 0, top: 400, right: 100, bottom: 500 }]
  it('框选：往任意方向拖都行，碰到边角就算，只贴边不算', () => {
    expect(boxOf(250, 90, 50, 10)).toEqual({ left: 50, top: 10, right: 250, bottom: 90 })
    expect(hitNotes(boxOf(250, 90, 50, 10), boxes)).toEqual([1, 2])
    expect(hitNotes(boxOf(99, 99, 150, 150), boxes)).toEqual([1])
    expect(hitNotes(boxOf(100, 0, 200, 100), boxes)).toEqual([])
    expect(hitNotes(boxOf(0, 0, 999, 999), boxes)).toEqual([1, 2, 3])
  })
  it('关键词：忽略大小写与全角半角，留空等于不筛选', () => {
    const notes = [note(1, { text: '加我ＶＸ领券' }), note(2, { text: 'Test 123' }), note(3, { text: '西瓜记得吃' })]
    expect(matchNotes(notes, ' vx ').map((n) => n.id)).toEqual([1])
    expect(matchNotes(notes, 'TEST').map((n) => n.id)).toEqual([2])
    expect(matchNotes(notes, '   ')).toHaveLength(3)
    expect(matchNotes(notes, '没有')).toEqual([])
  })
  it('作者按编号归类：重名的不会混在一起，张数多的在前', () => {
    const groups = groupByAuthor([note(1), note(2, { author_id: 2 }), note(3, { author_id: 2 }), note(4, { author: '阿花', author_id: 3 })])
    expect(groups.map((g) => [g.name, g.ids])).toEqual([['小明（2）', [2, 3]], ['小明（1）', [1]], ['阿花', [4]]])
  })
  it('全选、再点取消、反选都只动范围以内，且不改原来的集合', () => {
    const picked = new Set([1, 9])
    expect(sorted(toggleAll(picked, [1, 2, 3]))).toEqual([1, 2, 3, 9])
    expect(sorted(toggleAll(new Set([1, 2, 3, 9]), [1, 2, 3]))).toEqual([9])
    expect(sorted(invertPick(picked, [1, 2, 3]))).toEqual([2, 3, 9])
    expect(sorted(picked)).toEqual([1, 9])
    expect(hasAll(picked, [])).toBe(false)
  })
  it('撤销放回原来的层次，已经在本子上的不重复', () => {
    expect(putBack([note(1), note(4)], [note(3), note(2), note(4)]).map((n) => n.id)).toEqual([1, 2, 3, 4])
  })
})

let app: App | null = null
let host: HTMLElement
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); await nextTick() }
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim().startsWith(label) || b.getAttribute('aria-label') === label)
const click = async (label: string) => { const b = button(label); expect(b, label).toBeTruthy(); b!.click(); await settle() }
/** 批量管理、回收站都从管理台里进；等管理台收起来 */
const manage = async (what = '批量管理') => { await click('管理台'); await click(what); vi.advanceTimersByTime(50); await settle() }
const onPage = () => [...host.querySelectorAll<HTMLElement>('.note-shell[data-id]')].map((el) => Number(el.dataset.id))
const checked = () => [...host.querySelectorAll<HTMLElement>('.note-shell[aria-checked="true"]')].map((el) => Number(el.dataset.id))
const noteEl = (id: number) => host.querySelector<HTMLElement>(`.note-shell[data-id="${id}"]`)!
async function open(admin: boolean, notes: Note[], latest = 1) {
  vi.mocked(api.listNotes).mockImplementation(async () => ({ admin, notes: structuredClone(notes) }))
  vi.mocked(api.getNotePages).mockResolvedValue({ total_pages: 100, latest, counts: { 1: notes.length } })
  host = document.body.appendChild(document.createElement('div'))
  app = createApp({ render: () => [h(WallPage), h(BaseToast)] })
  app.mount(host)
  await settle()
}
const journal = () => [note(1), note(2, { author: '阿花', author_id: 2, text: '广告' }), note(3), note(4, { text: '广告二' }), note(5)]

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  Element.prototype.setPointerCapture = () => {}
  toastState.list.length = 0
})
afterEach(() => { app?.unmount(); app = null; nav.query = {}; document.body.innerHTML = ''; vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('手账本管理模式', () => {
  it('从首页点「贴一张」过来直接打开写便条，并去掉地址里的参数', async () => {
    nav.query = { compose: '1' }
    await open(false, journal(), 6)
    expect(document.querySelector('[role="dialog"] h2')?.textContent).toContain('贴一张新手账')
    expect(document.querySelector<HTMLInputElement>('[role="dialog"] input[aria-label="页码"]')?.value).toBe('6') // 和首页一样，挑到最近有新留言的那页
    expect(nav.replace).toHaveBeenCalledWith({ query: {} })
  })
  it('普通用户看不到任何管理入口', async () => {
    await open(false, [note(1, { mine: true }), note(2)])
    expect(button('批量管理')).toBeUndefined()
    expect(button('回收站')).toBeUndefined()
    // 别人的便条也能选中：按回车盖小红花。能撕的只有自己的
    expect([1, 2].map((id) => [noteEl(id).getAttribute('role'), noteEl(id).tabIndex, noteEl(id).hasAttribute('aria-checked')])).toEqual([['group', 0, false], ['group', 0, false]])
    expect([1, 2].map((id) => !!noteEl(id).querySelector('.peel-hit'))).toEqual([true, false])
  })

  it('进入后暂停轮询与拖拽，点便条、按空格切换勾选，Esc 退出后马上刷新', async () => {
    await open(true, journal().map((n) => ({ ...n, likes: 1 })))
    expect(host.querySelectorAll('.peel-hit, button.like-seal')).toHaveLength(10)
    await manage()
    expect(vi.mocked(api.listNotes).mock.calls).toEqual([['', { from: 1, span: 2 }], []]) // 进来时把整本取一次，之后不再问
    vi.advanceTimersByTime(65_000)
    await settle()
    expect(api.listNotes).toHaveBeenCalledTimes(2)
    expect(host.querySelector('.peel-hit, .flag, button.like-seal')).toBeNull()
    noteEl(1).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))
    noteEl(1).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 300, clientY: 300 }))
    noteEl(1).dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    noteEl(1).click()
    const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    noteEl(3).dispatchEvent(space)
    noteEl(3).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await settle()
    expect(space.defaultPrevented).toBe(true)
    expect(checked()).toEqual([1, 3])
    expect(api.moveNote).not.toHaveBeenCalled()
    expect(noteEl(3).getAttribute('role')).toBe('checkbox')
    expect(noteEl(3).getAttribute('aria-label')).toBe('选择 小明 的便条：便条3')
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }))
    await settle()
    expect(button('退出管理')).toBeTruthy()
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    expect(host.querySelector('[role=checkbox], .picker')).toBeNull()
    expect(button('管理台')).toBeTruthy()
    expect(api.listNotes).toHaveBeenCalledTimes(3)
    expect(api.listNotes).toHaveBeenLastCalledWith('', { from: 1, span: 2 })
    vi.advanceTimersByTime(20_000)
    await settle()
    expect(api.listNotes).toHaveBeenCalledTimes(4)
  })

  it('作者全选、关键词选中，筛选时全选与反选只作用于匹配的便条', async () => {
    await open(true, journal())
    await manage()
    await click('小明 的 4 张')
    expect(checked()).toEqual([1, 3, 4, 5])
    const input = host.querySelector<HTMLInputElement>('input[type=search]')!
    input.value = '广告'
    input.dispatchEvent(new Event('input'))
    await settle()
    expect(host.querySelectorAll('.faded')).toHaveLength(0)
    await click('反选')
    expect(checked()).toEqual([1, 2, 3, 5])
    await click('选中匹配的 2 张')
    expect(checked()).toEqual([1, 2, 3, 4, 5])
    await click('取消全选')
    expect(checked()).toEqual([1, 3, 5])
    noteEl(1).click()
    await settle()
    expect([...host.querySelectorAll<HTMLElement>('.faded')].map((el) => el.dataset.id)).toEqual(['1']) // 不匹配又没选中的压暗
  })

  it('确认框列出总数和前 3 条；揭掉后可以撤销，便条回到原位', async () => {
    await open(true, journal())
    await manage()
    await click('全选')
    noteEl(5).click()
    await settle()
    await click('批量揭掉')
    const dialog = document.querySelector('[role=dialog]')!
    expect(dialog.textContent).toContain('揭掉这 4 张便条？')
    expect(dialog.querySelectorAll('li')).toHaveLength(3)
    expect(dialog.textContent).toContain('还有 1 张')
    // 2 号刚被别人揭掉：照样离开本子，但撤销只管自己处理的那几张
    vi.mocked(api.batchDeleteNotes).mockResolvedValue({ deleted: 3, ids: [1, 3, 4] })
    vi.mocked(api.batchRestoreNotes).mockResolvedValue({ restored: 3, ids: [1, 3, 4] })
    await click('揭掉 4 张')
    expect(api.batchDeleteNotes).toHaveBeenCalledWith([1, 2, 3, 4])
    expect(onPage()).toEqual([5])
    expect(toastState.list.map((t) => t.text)).toEqual(['揭掉了 3 张便条'])
    vi.advanceTimersByTime(4900)
    await click('撤销')
    expect(api.batchRestoreNotes).toHaveBeenCalledWith([1, 3, 4])
    expect(onPage()).toEqual([1, 3, 4, 5])
    expect(toastState.list.map((t) => t.text)).toEqual(['放回了 3 张便条'])
  })

  it('揭掉失败时便条和勾选都还在', async () => {
    await open(true, journal())
    await manage()
    await click('全选')
    await click('批量揭掉')
    vi.mocked(api.batchDeleteNotes).mockRejectedValue(new Error('操作太快啦'))
    await click('揭掉 5 张')
    expect(checked()).toEqual([1, 2, 3, 4, 5])
    expect(toastState.list.at(-1)).toMatchObject({ type: 'error', text: '操作太快啦' })
  })

  it('揭掉之前发出的列表请求，晚到也不会让便条又冒出来', async () => {
    await open(true, journal())
    let late = (_: Awaited<ReturnType<typeof api.listNotes>>) => {}
    vi.mocked(api.listNotes).mockImplementationOnce(() => new Promise((r) => { late = r }))
    vi.advanceTimersByTime(20_000)
    await settle()
    expect(api.listNotes).toHaveBeenCalledTimes(2)
    await manage()
    await click('全选')
    await click('批量揭掉')
    vi.mocked(api.batchDeleteNotes).mockResolvedValue({ deleted: 5, ids: [1, 2, 3, 4, 5] })
    await click('揭掉 5 张')
    late({ admin: true, notes: journal() })
    await settle()
    expect(onPage()).toEqual([])
  })

  it('空白处拖动框选：页面滚动后仍对得上，Shift 追加，Esc 取消，轻点不清空', async () => {
    await open(true, journal())
    await manage()
    const board = host.querySelector<HTMLElement>('.spread')!, paper = host.querySelector<HTMLElement>('.sheet')!
    Object.defineProperties(board, { clientWidth: { value: 1000 }, clientHeight: { value: 2000 } })
    let scrolled = 0
    // 1–5 号竖着排，每张 100 高、间隔 300
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const at = (left: number, top: number, w: number, hgt: number) => ({ left, top: top - scrolled, right: left + w, bottom: top - scrolled + hgt, width: w, height: hgt }) as DOMRect
      return this.classList.contains('note-shell') ? at(100, 100 + (Number(this.dataset.id) - 1) * 300, 100, 100) : at(0, 100, 1000, 2000)
    })
    // 时间往前走一点：Vue 会把和挂载同一毫秒的事件当成旧的，外层听不到
    const fire = async (type: string, x: number, y: number, init: PointerEventInit = {}) => { vi.advanceTimersByTime(16); paper.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', clientX: x, clientY: y, ...init })); await settle() }
    await fire('pointerdown', 50, 110)
    await fire('pointermove', 150, 150)
    expect(checked()).toEqual([1])
    scrolled = 600 // 拖动途中滚了 600，光标没动：起点跟着纸面走，选框变大
    await fire('pointermove', 150, 151)
    expect(checked()).toEqual([1, 2, 3])
    await fire('pointerup', 150, 151)
    expect(host.querySelector('.lasso')).toBeNull()
    scrolled = 0
    await fire('pointerdown', 50, 1290, { shiftKey: true })
    await fire('pointermove', 150, 1350)
    expect(checked()).toEqual([1, 2, 3, 5])
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await settle()
    expect(checked()).toEqual([1, 2, 3])
    expect(button('退出管理')).toBeTruthy()
    await fire('pointerdown', 50, 1290)
    await fire('pointermove', 52, 1291)
    await fire('pointerup', 52, 1291)
    expect(checked()).toEqual([1, 2, 3])
    await fire('pointerdown', 50, 1290, { pointerType: 'touch' })
    await fire('pointermove', 150, 1350, { pointerType: 'touch' })
    expect(checked()).toEqual([1, 2, 3])
  })
})

describe('回收站', () => {
  const trash = (...ids: number[]) => ({ days: 30, total: ids.length, notes: ids.map((id) => ({ ...note(id), deleted_at: '2026-12-23T18:00:00', deleted_by: '管理员' })) })
  it('可以勾选恢复；彻底清除要再确认一次；按钮换掉后焦点仍留在弹窗里', async () => {
    await open(true, journal())
    vi.mocked(api.getNoteTrash).mockResolvedValue(trash(7, 8, 9))
    await manage('回收站')
    const dialog = document.querySelector<HTMLElement>('[role=dialog]')!
    const boxes = () => [...dialog.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
    const press = async (label: string) => { const b = [...dialog.querySelectorAll('button')].find((el) => el.textContent!.trim().startsWith(label))!; b.focus(); b.click(); await settle() }
    expect(boxes().map((b) => b.getAttribute('aria-label'))).toEqual([7, 8, 9].map((id) => `选择 小明 的便条：便条${id}`))
    boxes()[0]!.click()
    await settle()
    vi.mocked(api.batchDeleteNotes).mockResolvedValue({ deleted: 1, ids: [7] })
    vi.mocked(api.getNoteTrash).mockResolvedValue(trash(8, 9))
    await press('彻底清除')
    expect(api.batchDeleteNotes).not.toHaveBeenCalled()
    expect(dialog.contains(document.activeElement)).toBe(true)
    await press('彻底清除')
    expect(api.batchDeleteNotes).toHaveBeenCalledWith([7], true)
    vi.mocked(api.batchRestoreNotes).mockResolvedValue({ restored: 2, ids: [8, 9] })
    vi.mocked(api.getNoteTrash).mockResolvedValue(trash())
    await press('全选')
    await press('恢复')
    expect(api.batchRestoreNotes).toHaveBeenCalledWith([8, 9])
    expect(api.listNotes).toHaveBeenCalledTimes(2)
    expect(dialog.textContent).toContain('回收站是空的')
    expect(dialog.contains(document.activeElement)).toBe(true)
  })
})

describe('带按钮的提示', () => {
  it('原来的用法不变：2.4 秒消失，相同文案只留一条', () => {
    toast.success('已保存')
    toast.success('已保存')
    expect(toastState.list).toHaveLength(1)
    expect(toastState.list[0]!.action).toBeUndefined()
    vi.advanceTimersByTime(2400)
    expect(toastState.list).toHaveLength(0)
  })
  it('文案相同的两次操作各有各的撤销，按过就收起', () => {
    const first = vi.fn(), second = vi.fn()
    toast.success('揭掉了 2 张便条', { duration: 5000, action: { label: '撤销', run: first } })
    toast.success('揭掉了 2 张便条', { duration: 5000, action: { label: '撤销', run: second } })
    expect(toastState.list).toHaveLength(2)
    runToastAction(toastState.list[1]!)
    expect([first.mock.calls.length, second.mock.calls.length, toastState.list.length]).toEqual([0, 1, 1])
    vi.advanceTimersByTime(4999)
    expect(toastState.list).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(toastState.list).toHaveLength(0)
  })
})
