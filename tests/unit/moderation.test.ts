// @vitest-environment jsdom
/** 举报、管理台、注销账号：普通人只看到举报，管理员能处理；要再确认的都确认过才动手。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue'
import type { Account, Report } from '../../src/api/admin'
import type { Checkin, Note } from '../../src/api/life'
import { toastState } from '../../src/composables/useToast'

const life = vi.hoisted(() => ({
  listNotes: vi.fn(), createNote: vi.fn(), deleteNote: vi.fn(), likeNote: vi.fn(), moveNote: vi.fn(), batchDeleteNotes: vi.fn(), batchRestoreNotes: vi.fn(),
  getNoteTrash: vi.fn(), reportNote: vi.fn(), reportCheckin: vi.fn(), deleteCheckin: vi.fn(), likeCheckin: vi.fn(), getNotePages: vi.fn(),
}))
const admin = vi.hoisted(() => ({ getReports: vi.fn(), dismissReport: vi.fn(), findAccounts: vi.fn(), muteAccount: vi.fn(), banAccount: vi.fn() }))
const account = vi.hoisted(() => ({ deleteAccount: vi.fn() }))
const nav = vi.hoisted(() => ({ query: {}, replace: vi.fn(), push: vi.fn() }))
vi.mock('../../src/api/life', () => life)
vi.mock('../../src/api/admin', () => admin)
vi.mock('../../src/api/auth', async (load) => ({ ...(await load<object>()), ...account }))
vi.mock('vue-router', () => ({ useRoute: () => nav, useRouter: () => nav }))
vi.mock('../../src/design-system/sound', () => ({ play: () => {}, vibrate: () => {}, audioContext: () => ({}), duck: () => {} }))
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))

const note = (id: number, over: Partial<Note> = {}): Note => ({ id, text: `便条${id}`, color: 'yellow', emoji: '', x: 0, y: 0, rotate: 0, likes: 0, liked: false, mine: false, author: '小明', avatar: null, created_at: '2026-12-01T10:00:00', art: null, voice: null, ...over })
const base = { times: 2, last: '2026-12-02T10:00:00', created_at: '2026-12-01T10:00:00', author: '小红', author_id: 2, mine: false }
const bad = (): Report[] => [{ ...base, kind: 'note', id: 7, text: '难听的话', emoji: '', color: 'pink', art: null, voice: null }, { ...base, kind: 'checkin', id: 8, text: '难看', dish: '番茄炒蛋', photo: '/uploads/checkins/a.webp' }]
const person = (id: number, over: Partial<Account> = {}): Account => ({ id, username: `u${id}`, nickname: `成员${id}`, avatar_url: null, created_at: '2026-12-01T10:00:00', muted_until: null, banned: false, admin: false, ...over })

let app: App | null = null
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await nextTick() }
async function show(component: Component, props: object = {}) {
  app = createApp({ render: () => h(component, props) })
  app.use(createPinia()).mount(document.body.appendChild(document.createElement('div')))
  await settle()
}
const all = (label: string) => [...document.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === label)
const press = async (label: string, i = 0) => { const b = all(label)[i]; if (!b) throw new Error(`没有「${label}」：${document.body.textContent}`); b.click(); await settle() }
const text = () => document.body.textContent ?? ''
beforeEach(() => { setActivePinia(createPinia()); for (const f of [...Object.values(life), ...Object.values(admin), ...Object.values(account)]) f.mockReset().mockResolvedValue(undefined); admin.getReports.mockResolvedValue(bad()); admin.findAccounts.mockResolvedValue([person(3), person(9, { admin: true })]); life.getNotePages.mockResolvedValue({ total_pages: 100, latest: 1, counts: { 1: 2 } }) })
afterEach(() => { app?.unmount(); app = null; document.body.innerHTML = ''; toastState.list.length = 0; vi.useRealTimers() })

describe('举报', () => {
  it('别人的便条能举报，自己的不能；确认了才发，发完有回应', async () => {
    life.listNotes.mockResolvedValue({ admin: false, notes: [note(1), note(2, { mine: true })] })
    await show((await import('../../src/views/life/WallPage.vue')).default)
    expect([all('举报').length, all('撕掉这张便条').length, all('管理台').length]).toEqual([1, 1, 0])
    expect(admin.getReports).not.toHaveBeenCalled()
    await press('举报')
    expect(text()).toContain('不会告诉对方是谁举报的')
    expect(life.reportNote).not.toHaveBeenCalled()
    await press('举报', 1)
    expect(life.reportNote).toHaveBeenCalledExactlyOnceWith(1)
    expect(toastState.list.at(-1)?.text).toBe('已经告诉管理员了')
  })
  it('打卡卡片：别人的有举报，能删的只有删除，菜谱弹窗里的小样式两个都没有', async () => {
    const Card = (await import('../../src/components/life/CheckinCard.vue')).default
    const item = { id: 1, recipe_name: '汤', recipe_id: null, photo: '', photo_w: 0, photo_h: 0, rating: 5, note: '', likes: 0, liked: false, mine: false, author: '小明', avatar: null, created_at: '2026-12-01' } as unknown as Checkin
    for (const [props, seen] of [[{}, [1, 0]], [{ removable: true }, [0, 1]], [{ compact: true }, [0, 0]]] as const) {
      await show(Card, { item, ...props })
      expect([all('举报').length, all('删除打卡').length]).toEqual(seen)
      app!.unmount(); document.body.innerHTML = ''
    }
    app = null
  })
})

describe('管理台', () => {
  const open = async () => {
    const props = reactive({ open: true, onCount: vi.fn(), onRemoved: vi.fn(), onClose: vi.fn() })
    props.open = false
    await show((await import('../../src/components/life/AdminDesk.vue')).default, props)
    props.open = true
    await settle()
    return props
  }
  it('手账本上的按钮标着还有几条；普通人没有这个按钮', async () => {
    life.listNotes.mockResolvedValue({ admin: true, notes: [note(1)] })
    await show((await import('../../src/views/life/WallPage.vue')).default)
    expect(document.querySelector('.waiting')?.textContent).toBe('2')
    expect([all('举报').length, all('撕掉这张便条').length]).toEqual([0, 1]) // 管理员直接撕掉就行
  })
  it('没问题的放过；便条直接揭，进回收站；打卡删了找不回，要再确认', async () => {
    const props = await open()
    expect(text()).toContain('2 人举报')
    await press('揭掉')
    expect(life.deleteNote).toHaveBeenCalledExactlyOnceWith(7)
    expect([props.onRemoved.mock.calls.length, props.onCount.mock.calls.at(-1)]).toEqual([1, [1]])
    await press('删除')
    expect(life.deleteCheckin).not.toHaveBeenCalled()
    expect(text()).toContain('不能恢复')
    await press('留着')
    await press('没问题')
    expect(admin.dismissReport.mock.calls[0]![0]).toMatchObject({ kind: 'checkin', id: 8 })
    expect(text()).toContain('没有要处理的举报')
  })
  it('自己的便条揭掉不进回收站：先问清楚，也不说能找回', async () => {
    admin.getReports.mockResolvedValue([{ ...bad()[0]!, mine: true }])
    await open()
    await press('揭掉')
    expect(life.deleteNote).not.toHaveBeenCalled()
    expect(text()).toContain('自己的便条揭掉就找不回了')
    await press('揭掉')
    expect([life.deleteNote.mock.calls, toastState.list.at(-1)?.text]).toEqual([[[7]], '揭掉了'])
  })
  it('没成功就留在列表里，说明原因', async () => {
    life.deleteNote.mockRejectedValue(new Error('网络断了'))
    await open()
    await press('揭掉')
    expect([text().includes('难听的话'), toastState.list.at(-1)?.text]).toEqual([true, '网络断了'])
  })
  it('禁言选天数，停用要再确认；管理员那一行没有按钮', async () => {
    admin.muteAccount.mockResolvedValue(person(3, { muted_until: '2026-12-31T10:00:00' }))
    admin.banAccount.mockResolvedValue(person(3, { banned: true }))
    await open()
    await press('看作者')
    expect(admin.findAccounts).toHaveBeenLastCalledWith('小红')
    expect([all('禁言').length, all('停用账号').length]).toEqual([1, 1])
    await press('禁言')
    await press('7 天')
    expect(admin.muteAccount).toHaveBeenCalledExactlyOnceWith(3, 7)
    expect([text().includes('禁言到'), all('解除禁言').length]).toEqual([true, 1])
    await press('停用账号')
    expect(admin.banAccount).not.toHaveBeenCalled()
    await press('停用')
    expect(admin.banAccount).toHaveBeenCalledExactlyOnceWith(3, true)
    expect([text().includes('已停用'), all('恢复账号').length]).toEqual([true, 1])
  })
  it('先发的查询后回来，不会盖掉新的', async () => {
    await open()
    let first!: (list: Account[]) => void
    admin.findAccounts.mockReturnValueOnce(new Promise((ok) => { first = ok })).mockResolvedValueOnce([person(5)])
    vi.useFakeTimers()
    document.querySelectorAll<HTMLButtonElement>('[role=radio]')[1]!.click()
    await settle()
    const input = document.querySelector<HTMLInputElement>('input[type=search]')!
    input.value = '成员5'; input.dispatchEvent(new Event('input'))
    await vi.advanceTimersByTimeAsync(300)
    await settle()
    first([person(3)])
    await settle()
    expect([text().includes('成员5'), text().includes('成员3')]).toEqual([true, false])
  })
})

describe('注销账号', () => {
  const start = async () => {
    const { useAuthStore } = await import('../../src/stores/auth')
    const props = reactive({ open: true, onClose: vi.fn() })
    await show((await import('../../src/components/me/DeleteAccount.vue')).default, props)
    const auth = useAuthStore()
    auth.token = 't'
    return { props, auth }
  }
  const type = async (value: string) => { const i = document.querySelector<HTMLInputElement>('input[type=password]')!; i.value = value; i.dispatchEvent(new Event('input')); await settle(); document.querySelector('form')!.requestSubmit(); await settle() }
  it('密码不对：说明原因，什么都没动', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 401 })))
    localStorage.setItem('fz_tapes', '[]')
    account.deleteAccount.mockRejectedValue(new Error('密码不正确'))
    const { props, auth } = await start()
    expect(all('注销账号')[0]!.disabled).toBe(true)
    await type('wrong')
    expect([text().includes('密码不正确'), auth.token, props.onClose.mock.calls.length, localStorage.getItem('fz_tapes')]).toEqual([true, 't', 0, '[]'])
  })
  it('成功：退出登录、清掉本机的东西、回首页，设备偏好还在', async () => {
    for (const key of ['fz_tapes', 'afu_pixel', 'afu_guest_ABCDEF', 'afu_sound', 'afu_theme', '别的网站工具']) localStorage.setItem(key, 'x')
    const { auth } = await start()
    await type('right')
    expect(account.deleteAccount).toHaveBeenCalledExactlyOnceWith('right')
    expect(auth.token).toBe('')
    expect(Object.keys(localStorage).sort()).toEqual(['afu_sound', 'afu_theme', '别的网站工具'].sort())
    expect(nav.push).toHaveBeenCalledWith('/')
  })
})
