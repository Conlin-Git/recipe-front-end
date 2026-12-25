// @vitest-environment jsdom
/** 各页面的小修：掌机存档、猜菜跨零点、像素撤销、番茄钟、志愿对比与撤销、弹窗焦点、写到一半的便条、生成中的回答。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, KeepAlive, nextTick, reactive, ref, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter, RouterView, type RouteRecordRaw } from 'vue-router'
import { plainAnswer } from '../../src/utils/plainAnswer'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  Element.prototype.scrollIntoView = (() => {}) as never
})
const settle = async (n = 10) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 4)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const all = <T extends HTMLElement>(css: string) => [...document.querySelectorAll<T>(css)]
const button = (text: string) => all<HTMLButtonElement>('button').find((b) => b.textContent!.includes(text) || (b.getAttribute('aria-label') ?? '').includes(text))!
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => { el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); await nextTick() }
const jwt = (id: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp: 4e9 }))}.s`
const reply = (data: unknown, status = 200, msg = '') => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg }), { status })
/** 接口按地址给数据；没写的回空 */
function serve(routes: Array<[RegExp, (url: string, init: RequestInit) => unknown]>) {
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => { const hit = routes.find(([at]) => at.test(url)), out = hit ? hit[1](url, init) : null; return out instanceof Response ? out : reply(out) })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
let app: App | null = null
function mount(view: Component, props: Record<string, unknown> = {}, routes?: RouteRecordRaw[]) {
  const pinia = createPinia(); setActivePinia(pinia)
  const router = createRouter({ history: createMemoryHistory(), routes: routes ?? [{ path: '/:p(.*)*', component: { render: () => null } }] })
  app = createApp({ render: () => h(view, props) }).use(pinia).use(router)
  app.mount(document.body.appendChild(document.createElement('div')))
  return router
}
const toasts = async () => (await import('../../src/composables/useToast')).toastState.list
beforeEach(() => { vi.resetModules(); localStorage.clear(); localStorage.setItem('recipe_token', jwt(7)); HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: () => () => {}, set: () => true })) as never })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('掌机存档', () => {
  /** 按规范的次序演：请求先成功，整笔收尾时才知道成没成 */
  function disk(fate: { commit?: 'ok' | 'quota' | 'closed'; dead?: boolean }) {
    const kept = new Map<string, unknown>(), log = { opens: 0 }, dbs: Array<Record<string, () => void>> = []
    const open = () => {
      log.opens++; fate.dead = false
      const db = {
        close: vi.fn(),
        transaction: () => {
          if (fate.dead) throw new DOMException('The database connection is closing.', 'InvalidStateError')
          const deal: Record<string, unknown> = { error: null }
          const ask = (work: () => unknown) => { const r: Record<string, unknown> = { error: null }; queueMicrotask(() => { r.result = work(); (r.onsuccess as () => void)?.() }); return r }
          return Object.assign(deal, { objectStore: () => ({
            get: (k: string) => ask(() => kept.get(k)),
            put: (v: unknown, k: string) => { const how = fate.commit ?? 'ok'; fate.commit = 'ok'; setTimeout(() => { if (how === 'ok') { kept.set(k, v); (deal.oncomplete as () => void)?.() } else { deal.error = how === 'quota' ? new DOMException('full', 'QuotaExceededError') : new DOMException('lost', 'AbortError'); (deal.onabort as () => void)?.() } }); return ask(() => k) },
          }) })
        },
      }
      dbs.push(db as never)
      const r: Record<string, unknown> = { result: db }; queueMicrotask(() => (r.onsuccess as () => void)()); return r
    }
    vi.stubGlobal('indexedDB', { open })
    return { kept, log, dbs }
  }
  it('收尾那一刻空间不够：报失败，说得清楚，不说「已存好」', async () => {
    const d = disk({ commit: 'quota' }), { idbSet } = await import('../../src/utils/idb')
    await expect(idbSet('states', 'k', 1)).rejects.toThrow('存储空间不够')
    expect([d.kept.size, d.log.opens]).toEqual([0, 1]) // 空间不够再试也没用
  })
  it('等真正落定才算存好', async () => {
    const d = disk({}), { idbSet, idbGet } = await import('../../src/utils/idb')
    await idbSet('states', 'k', 1)
    expect([d.kept.get('k'), await idbGet('states', 'k')]).toEqual([1, 1])
  })
  it('连接被系统断开、被别的标签页要求让开：下次自动重开；用着才发现断了的也重来一次', async () => {
    const fate: { dead?: boolean; commit?: 'closed' } = {}, d = disk(fate), { idbGet, idbSet } = await import('../../src/utils/idb')
    await idbSet('roms', 'a', 'rom')
    d.dbs[0]!.onclose!()
    expect([await idbGet('roms', 'a'), d.log.opens]).toEqual(['rom', 2])
    d.dbs[1]!.onversionchange!()
    expect([await idbGet('roms', 'a'), d.log.opens, (d.dbs[1] as unknown as { close: ReturnType<typeof vi.fn> }).close.mock.calls.length]).toEqual(['rom', 3, 1])
    fate.dead = true
    expect([await idbGet('roms', 'a'), d.log.opens]).toEqual(['rom', 4])
    fate.commit = 'closed'
    await idbSet('roms', 'b', 2)
    expect([d.kept.get('b'), d.log.opens]).toEqual([2, 5])
  })
})

describe('猜菜跨过零点', () => {
  const day = (date: string, over = {}) => ({ date, max: 6, length: 3, status: 'playing', ingredients: ['五花肉'], more: 0, hints: [], guesses: [{ text: '回锅肉', marks: '012' }], answer: null, next_at: 0, ...over })
  const rows = () => all('.row').map((r) => r.textContent).filter(Boolean)
  const guess = async (word: string) => { await type($<HTMLInputElement>('.play input')!, word); $('.play form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle() }
  it('提交时带上是哪天的题；服务端说过期了就换新题并说明，字还留着', async () => {
    let now = day('2026-12-24')
    const sent: unknown[] = []
    serve([[/life\/wordle/, (_, init) => { if (init.method !== 'POST') return now; const body = JSON.parse(String(init.body)); sent.push(body); return body.date === now.date ? day(now.date, { guesses: [{ text: body.guess, marks: '000' }] }) : reply(null, 409, '题目已经换了') }]])
    mount((await import('../../src/views/life/RecipeWordlePage.vue')).default); await settle()
    now = day('2026-12-25', { length: 4, guesses: [] })
    await guess('红烧肉')
    expect([sent, rows(), $<HTMLInputElement>('.play input')!.value, $<HTMLInputElement>('.play input')!.placeholder]).toEqual([[{ guess: '红烧肉', date: '2026-12-24' }], [], '红烧肉', '4 个字的菜名'])
    expect((await toasts()).map((t) => t.text)).toEqual(['过零点了，换上了今天的新题'])
    await guess('红烧肉')
    expect([sent.at(-1), rows()]).toEqual([{ guess: '红烧肉', date: '2026-12-25' }, ['红烧肉']])
  })
  it('到点自己换上新题，正写着的字不丢；两边的钟差几秒，不会一直追着问', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T23:59:50') })
    let now = day('2026-12-24', { next_at: new Date('2026-12-25T00:00:00').getTime() })
    const f = serve([[/life\/wordle/, () => now]])
    mount((await import('../../src/views/life/RecipeWordlePage.vue')).default)
    await vi.advanceTimersByTimeAsync(100)
    await type($<HTMLInputElement>('.play input')!, '东坡')
    await vi.advanceTimersByTimeAsync(20_000)
    expect([f.mock.calls.length, rows()]).toEqual([2, ['回锅肉']]) // 问过一次，服务端还没换
    now = day('2026-12-25', { guesses: [], next_at: new Date('2026-12-26T00:00:00').getTime() })
    await vi.advanceTimersByTimeAsync(20_000)
    expect([rows(), $<HTMLInputElement>('.play input')!.value]).toEqual([[], '东坡'])
    await vi.advanceTimersByTimeAsync(120_000)
    expect(f.mock.calls.length).toBe(3)
  })
})

describe('像素画板的撤销', () => {
  const kept = () => { vi.advanceTimersByTime(500); return JSON.parse(localStorage.getItem('afu_pixel')!) as { size: number; palette: string; cells: number[] } }
  async function board(cells: number[], palette = 'famicom', size = 16) {
    vi.useFakeTimers()
    localStorage.setItem('afu_pixel', JSON.stringify({ size, palette, cells }))
    mount((await import('../../src/views/life/PixelPage.vue')).default); await nextTick()
  }
  const press = async (text: string) => { button(text).click(); await nextTick() }
  it('换色板后撤销：颜色和色板一起回来；没被改动颜色的换色板也能单独撤销', async () => {
    const cells = Array(256).fill(-1); cells[0] = 20; cells[1] = 1
    await board(cells)
    await press('掌机绿')
    expect(kept()).toMatchObject({ palette: 'pocket' })
    await press('撤销')
    expect([kept().palette, kept().cells.slice(0, 2)]).toEqual(['famicom', [20, 1]])
    await press('马卡龙'); await press('红白机'); await press('撤销')
    expect(kept().palette).toBe('candy')
  })
  it('切画布大小也算一步：32 换 16 丢掉的细节，撤销能拿回来', async () => {
    const cells = Array.from({ length: 1024 }, (_, i) => i % 7)
    await board(cells, 'famicom', 32)
    await press('16 × 16')
    expect([kept().size, kept().cells.length]).toEqual([16, 256])
    await press('撤销')
    expect([kept().size, kept().cells]).toEqual([32, cells])
    expect(button('撤销').disabled).toBe(true)
  })
})

describe('番茄钟', () => {
  const pomo = async (at: string, saved?: object) => { vi.useFakeTimers({ now: new Date(at) }); if (saved) localStorage.setItem('afu_pomodoro', JSON.stringify(saved)); return import('../../src/components/toys/pomodoro') }
  it('开着过了零点，从零数起；这时改时长也不会把昨天的记成今天的', async () => {
    const p = await pomo('2026-12-24T23:30:00', { minutes: 15, done: 6, day: '2026-12-24' })
    vi.setSystemTime(new Date('2026-12-25T09:00:00'))
    p.start(); vi.advanceTimersByTime(15 * 60_000 + 500)
    expect([p.pomodoro.done, JSON.parse(localStorage.getItem('afu_pomodoro')!)]).toEqual([1, { minutes: 15, done: 1, day: '2026-12-25' }])
    vi.setSystemTime(new Date('2026-12-26T09:00:00'))
    p.setMinutes(25)
    expect([p.pomodoro.done, JSON.parse(localStorage.getItem('afu_pomodoro')!).done]).toEqual([0, 0])
  })
  it('切走时网页自己弹，点了能回来，每次都响；安卓不许就交给离线脚本；都不行就安静', async () => {
    const old = vi.fn(), show = vi.fn(async () => {})
    class Note { static permission = 'granted'; onclick?: () => void; constructor(...a: unknown[]) { old(...a); note = this } close() {} }
    let note: Note | undefined
    vi.stubGlobal('Notification', Note)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    const worker = { showNotification: show as (...a: unknown[]) => Promise<void> }
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => worker } })
    const p = await pomo('2026-12-25T09:00:00')
    const once = async () => { p.reset(); p.start(); await vi.advanceTimersByTimeAsync(p.pomodoro.minutes * 60_000 + 500) }
    await once()
    expect([show.mock.calls.length, old.mock.calls.length]).toEqual([0, 1])
    expect(old.mock.calls[0]).toMatchObject(['专注完成，起来走走', { renotify: true }])
    const front = vi.fn(); vi.stubGlobal('focus', front); note!.onclick!(); expect(front).toHaveBeenCalled()
    old.mockImplementation(() => { throw new TypeError('Illegal constructor') })
    await once()
    expect(show.mock.calls).toMatchObject([['专注完成，起来走走', { renotify: true }]])
    worker.showNotification = async () => { throw new TypeError('没有权限') }
    await once()
    expect(p.pomodoro.done).toBe(3)
    Reflect.deleteProperty(document, 'hidden'); Reflect.deleteProperty(navigator, 'serviceWorker')
  })
})

describe('弹窗的焦点', () => {
  it('点不到的（tabindex 为 -1）不算；焦点在弹窗自己身上时往回也出不去', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body)
    const BaseDialog = (await import('../../src/components/common/BaseDialog.vue')).default
    mount({ render: () => h(BaseDialog, { open: true, title: '测试' }, () => [h('button', { id: 'a' }, 'a'), h('button', { id: 'b', tabindex: -1 }, 'b')]) }); await settle()
    const tab = (shiftKey: boolean) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); document.activeElement!.dispatchEvent(e); return [e.defaultPrevented, (document.activeElement as HTMLElement).id || document.activeElement!.getAttribute('aria-label')] }
    $('[role=dialog]')!.focus()
    expect(tab(true)).toEqual([true, 'a']) // 往回绕到最后一个真能点的
    expect(tab(false)).toEqual([true, '关闭'])
    expect(tab(true)).toEqual([true, 'a'])
  })
})

describe('会话列表「加载更早的会话」', () => {
  it('加载中不能连点，失败了说一声，再点能重来', async () => {
    const List = (await import('../../src/components/chat/ConversationList.vue')).default
    let finish!: (ok: boolean) => void
    const more = vi.fn(() => new Promise<void>((ok, no) => { finish = (good) => (good ? ok() : no(new Error('断网'))) }))
    mount({ render: () => h(List, { open: true, remove: async () => {}, more }) })
    const { useChatStore } = await import('../../src/stores/chat')
    useChatStore().hasMoreConversations = true; await nextTick()
    const el = $<HTMLButtonElement>('.more')!
    el.click(); await nextTick()
    expect([el.textContent, el.disabled]).toEqual(['正在加载…', true])
    finish(false); await settle(2)
    expect([el.textContent, el.disabled]).toEqual(['没有取到，点这里再试', false])
    el.click(); finish(true); await settle(2)
    expect([el.textContent, more.mock.calls.length]).toEqual(['加载更早的会话', 2])
  })
})

describe('还在写的回答', () => {
  const full = '# 红烧肉\n\n**食材**：五花肉 500g，*冰糖* 30g，水 2*3 杯！\n\n![成品](https://img.a.com/x_(1).jpg)\n\n## 做法\n1. **焯水**\n   ![步骤 1](/api/v1/image-proxy/a.jpg)\n2. 看[这里](https://a.com/x)\n* 小火\n\n| 学校 | 位次 |\n|---|:--:|\n| 四川大学 | 12000 |\n\n---\n完。'
  it('图片、星号、井号、链接地址都不露面，字一个不少', () => {
    expect(plainAnswer(full)).toBe('红烧肉\n\n食材：五花肉 500g，冰糖 30g，水 2*3 杯！\n\n做法\n1. 焯水\n2. 看这里\n• 小火\n\n学校 · 位次\n四川大学 · 12000\n\n完。')
  })
  it('一个字一个字地来，哪一刻都不露半截记号', () => {
    for (let i = 1; i <= full.length; i++) expect([i, plainAnswer(full.slice(0, i))]).toEqual([i, expect.not.stringMatching(/!\[|\]\(|\*\*|https?:|image-proxy|^#|\n#|---|\|/)])
  })
  it('算式和通配符里的星号不当加粗', () => {
    expect(plainAnswer('2**10 = 1024，a*b*c，$x_1*x_2$，删掉 *.log 就行，3 * 4')).toBe('2**10 = 1024，a*b*c，$x_1*x_2$，删掉 *.log 就行，3 * 4')
    expect(plainAnswer('这是*重点*，**很重要**，***更重要***')).toBe('这是重点，很重要，更重要')
  })
  it('代码里的原样留着', () => { expect(plainAnswer('说明\n```python\n# 注释 **a**\nx = a * b\n```\n用 `a * b` 算')).toBe('说明\n# 注释 **a**\nx = a * b\n用 a * b 算') })
  it('只管显示：存的内容不动；写完换成排好版的；自己说的话原样', async () => {
    const Item = (await import('../../src/components/chat/MessageItem.vue')).default
    const state = reactive({ message: { role: 'assistant', content: '![图](https://a' } as { role: string; content: string; html?: string }, streaming: true })
    mount({ render: () => h(Item, { message: state.message as never, streaming: state.streaming }) })
    expect([!!$('.typing'), $('.message-text')]).toEqual([true, null]) // 还只有半张图：当作还没开始写
    state.message.content = '![图](https://a.com/b.jpg)\n**焯水'; await nextTick()
    expect([$('.message-text')!.textContent, state.message.content]).toEqual(['焯水', '![图](https://a.com/b.jpg)\n**焯水'])
    state.message.html = '<p><strong>焯水</strong></p>'; state.streaming = false; await nextTick()
    expect($('.message-html strong')!.textContent).toBe('焯水')
    state.message = { role: 'user', content: '**这个** 怎么写' }; await nextTick()
    expect($('.message-text')!.textContent).toBe('**这个** 怎么写')
  })
})

describe('首页「贴一张」写到一半', () => {
  const pages = { total_pages: 100, latest: 3, counts: { 3: 1 } }
  async function home() {
    const f = serve([[/notes\/pages/, () => pages], [/notes\/featured/, () => ({ total: 0, notes: [] })], [/life\/notes/, (_, init) => (init.method === 'POST' ? { id: 5, unlocked: [] } : { admin: false, notes: [] })]])
    mount((await import('../../src/components/home/FridgeStrip.vue')).default); await settle()
    const { useAuthStore } = await import('../../src/stores/auth')
    return { f, auth: useAuthStore() }
  }
  const open = async () => { button('+ 贴一张').click(); await vi.waitFor(() => { if (!$('.compose textarea')) throw new Error('还没开') }, 3000); await settle(2); return $<HTMLTextAreaElement>('.compose textarea')! }
  const close = async () => { $('[role=dialog] [aria-label="关闭"]')!.click(); await settle(3) }
  it('误点关掉，下次打开还在；清空以后就没了；贴成功了也不留', async () => {
    await home()
    await type(await open(), '晚上带杯奶茶'); button('抹茶绿').click(); await nextTick()
    await close()
    expect([(await open()).value, button('抹茶绿').getAttribute('aria-checked'), $('.kept')!.textContent]).toEqual(['晚上带杯奶茶', 'true', '上次没写完的还在清空'])
    button('清空').click(); await nextTick()
    await close()
    expect([(await open()).value, $('.kept')]).toEqual(['', null])
    await type($<HTMLTextAreaElement>('.compose textarea')!, '贴上去的')
    $('.compose')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle()
    expect((await open()).value).toBe('')
  })
  it('点了贴、没等贴完就关掉：贴上以后不再当成没写完的；没贴上的还留着', async () => {
    await home()
    for (const [ok, left] of [[true, ''], [false, '晚上带杯奶茶']] as const) {
      let finish!: (r: Response) => void
      const usual = globalThis.fetch
      vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit = {}) => (init.method === 'POST' ? new Promise<Response>((r) => { finish = r }) : usual(url, init))))
      await type(await open(), '晚上带杯奶茶')
      $('.compose')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle(3)
      await close()
      finish(ok ? reply({ id: 5, unlocked: [] }) : reply(null, 500)); await settle(3)
      vi.stubGlobal('fetch', usual)
      expect([ok, (await open()).value]).toEqual([ok, left])
      await close()
    }
  })
  it('换了人登录：正开着的收掉，写的不留给他；自己登回来还在', async () => {
    const { auth } = await home()
    await type(await open(), '悄悄话')
    auth.setToken(jwt(8)); await settle(3)
    expect($('.compose')).toBeNull()
    expect((await open()).value).toBe('')
    auth.setToken(jwt(7)); await settle(3)
    expect((await open()).value).toBe('') // 别人打开过，已经作废
  })
  it('录好的那段也一起留着', async () => {
    let made = 0
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${++made}`, revokeObjectURL: vi.fn() }))
    serve([[/notes\/pages/, () => pages]])
    const { openDraft } = await import('../../src/components/life/drafts')
    const Composer = (await import('../../src/components/life/NoteComposer.vue')).default, shown = ref(false), blob = new Blob(['x'], { type: 'audio/wav' })
    mount({ render: () => h(Composer, { open: shown.value, quick: true, onClose: () => { shown.value = false } }) })
    openDraft('note-quick').keep({ text: '', color: 'pink', paper: 'grid', tape: 'white', doodle: '', voice: { blob, ms: 2100 } })
    for (let i = 0; i < 2; i++) { shown.value = true; await settle(3); expect(button('试听')?.textContent).toContain('2 秒'); shown.value = false; await settle(3) }
    expect((openDraft<{ voice: { blob: Blob } }>('note-quick').kept)!.voice.blob).toBe(blob)
  })
})

it('打卡：每道菜各留各的，照片也留；打上以后不留', async () => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:1', revokeObjectURL: vi.fn() }))
  vi.stubGlobal('fetch', vi.fn(async () => reply({ id: 1, recipe_name: '葱油拌面', rating: 4, note: '', likes: 0, created_at: '2026-12-25T10:00:00' })))
  const { openDraft } = await import('../../src/components/life/drafts'), Form = (await import('../../src/components/life/CheckinForm.vue')).default
  const at = reactive({ open: false, recipe: { id: 3, title: '葱油拌面' } as { id: number; title: string } | null })
  mount({ render: () => h(Form, { ...at, onClose: () => { at.open = false } }) })
  const show = async (recipe: typeof at.recipe) => { at.recipe = recipe; at.open = true; await settle(3) }, hide = async () => { at.open = false; await settle(3) }
  const note = () => $<HTMLTextAreaElement>('.form textarea')!, photo = new Blob(['p'])
  await show({ id: 3, title: '葱油拌面' })
  await type(note(), '少放糖'); all('.form [role=radio]')[3]!.click(); await hide()
  await show({ id: 4, title: '红烧肉' })
  expect([note().value, $('.kept')]).toEqual(['', null])
  await hide()
  openDraft('checkin:3').keep({ name: '', rating: 4, note: '少放糖', photo })
  await show({ id: 3, title: '葱油拌面' })
  expect([note().value, all('.form [role=radio]')[3]!.getAttribute('aria-checked'), $('.photo img')!.getAttribute('src'), !!$('.kept')]).toEqual(['少放糖', 'true', 'blob:1', true])
  $('.form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle(5)
  expect($('.thanks')).not.toBeNull()
  await hide(); await show({ id: 3, title: '葱油拌面' })
  expect([note().value, $('.kept')]).toEqual(['', null])
})

describe('高考志愿', () => {
  const school = (code: string, name: string) => ({ profile: { code, name, province: '四川', city: '成都', level: '本科', department: '', category: '综合', ownership: '公办' }, province: '四川', track: '物理类', tracks: ['物理类'], groups: [], trend: [], official_url: '', disclaimer: '' })
  const NAMES: Record<string, string> = { 1000000001: '甲大学', 1000000002: '乙大学', 1000000003: '丙大学', 1000000004: '丁大学' }
  const options = { provinces: ['四川', '广东'], reference_years: [2026], province_score_band_years: { 四川: [2026], 广东: [] }, province_tracks: { 四川: ['物理类', '历史类'], 广东: ['物理类', '历史类'] }, province_reference_batches: { 四川: { 2026: ['本科普通批'] }, 广东: { 2026: ['本科普通批'] } }, school_provinces: [] }
  it('加入对比：之前选的留着，满 3 所换下最早的并说明；对比页去掉哪所，这边也去掉', async () => {
    serve([[/gaokao\/options/, () => options], [/gaokao\/schools\/(\d+)/, (url) => { const code = /schools\/(\d+)/.exec(url)![1]!; return school(code, NAMES[code]!) }]])
    const page = (load: () => Promise<{ default: Component }>) => load as never
    const router = mount(RouterView as never, {}, [
      { path: '/gaokao/school/:code', name: 'gaokao-school', component: page(() => import('../../src/views/gaokao/GaokaoSchoolPage.vue')) },
      { path: '/gaokao/compare', name: 'gaokao-compare', component: page(() => import('../../src/views/gaokao/GaokaoComparePage.vue')) },
      { path: '/:p(.*)*', component: { render: () => null } },
    ])
    const codes = () => String(router.currentRoute.value.query.codes ?? '').split(',').filter(Boolean).map((c) => NAMES[c])
    const join = async (n: number) => { await router.push(`/gaokao/school/100000000${n}`); await settle(); button('加入对比').click(); await settle() }
    await join(1); await join(2); await join(2)
    expect(codes()).toEqual(['甲大学', '乙大学'])
    await join(3); await join(4)
    expect([codes(), (await toasts()).map((t) => t.text)]).toEqual([['乙大学', '丙大学', '丁大学'], ['最多比 3 所，换下了最早选的甲大学']])
    button('移除 丙大学').click(); await settle()
    await router.push('/'); await router.push('/gaokao/compare'); await settle()
    expect(codes()).toEqual(['乙大学', '丁大学'])
  }, 20_000)

  const item = (n: number) => ({ id: `s${n}`, university_name: `${n}号大学`, group_code: '', group_name: '', major_name: '', tier: '稳', tags: [], flags: [], adjust: true, note: '', min_rank: n * 1000 })
  const lists = () => [{ id: 1, title: '表一', profile: { candidate_province: '广东', track: '历史类', rank: 12000 }, items: [1, 2, 3].map(item), revision: 1, updated_at: '' }, { id: 2, title: '表二', profile: {}, items: [], revision: 1, updated_at: '' }]
  const cloud = () => serve([[/gaokao\/options/, () => options], [/gaokao\/bands/, () => ({ years: [] })], [/volunteers\/\d/, (_, init) => (init.method === 'PUT' ? { revision: 2, updated_at: '' } : null)], [/volunteers/, lists]])

  it('垃圾桶带「撤销」：放回原来的位置；换到别的表了也放回原来那张；换了账号就不放', async () => {
    cloud()
    mount((await import('../../src/components/gaokao/VolunteerPanel.vue')).default, { detailed: true })
    const store = (await import('../../src/stores/volunteer')).useVolunteerStore(), auth = (await import('../../src/stores/auth')).useAuthStore()
    await store.load(); await settle(3)
    const ids = () => store.lists.find((l) => l.id === 1)?.items.map((i) => i.id)
    const list = await toasts(), undo = () => list.at(-1)!.action!.run()
    button('移除 2号大学').click(); await nextTick()
    expect([ids(), list.at(-1)!.text]).toEqual([['s1', 's3'], '移除了2号大学'])
    undo(); await settle(2)
    expect(ids()).toEqual(['s1', 's2', 's3'])
    button('移除 1号大学').click(); await nextTick(); await store.flush(); store.currentId = 2
    undo(); await settle(3)
    expect([ids(), store.currentId, store.lists[1]!.items]).toEqual([['s1', 's2', 's3'], 1, []])
    button('移除 3号大学').click(); await nextTick()
    auth.setToken(jwt(8)); await store.load(); undo(); await settle(2)
    expect(ids()).toEqual(['s1', 's2', 's3']) // 新账号自己的表，没有被动过
  })
  it('拖动排序没下载好之前是普通列表加上下移按钮，下载好了才能拖；正写备注时先不换', async () => {
    cloud()
    let arrive!: () => void
    const ready = new Promise<void>((r) => { arrive = r })
    vi.doMock('../../src/components/gaokao/dragRows', async (load) => { await ready; return load() })
    mount((await import('../../src/components/gaokao/VolunteerPanel.vue')).default)
    const store = (await import('../../src/stores/volunteer')).useVolunteerStore()
    await store.load(); await settle(3)
    expect([all('ol.rows li.row').length, $('.grip')]).toEqual([3, null])
    all('[aria-label="下移"]')[0]!.click(); await nextTick()
    expect(store.items.map((i) => i.id)).toEqual(['s2', 's1', 's3'])
    all('.info')[0]!.click(); await nextTick()
    const input = $<HTMLInputElement>('.edit .input')!
    input.focus()
    arrive(); await vi.dynamicImportSettled(); await settle(5)
    expect([$('.grip'), document.activeElement === input]).toEqual([null, true])
    all('.info')[0]!.click(); await settle(3)
    expect([all('.grip').length, $('[aria-label="下移"]'), all('ol.rows li.row').length]).toEqual([3, null, 3])
    vi.doUnmock('../../src/components/gaokao/dragRows')
  })

  async function guide() {
    const f = cloud(), Page = (await import('../../src/views/gaokao/GaokaoGuidePage.vue')).default, shown = ref(true)
    mount({ render: () => h(KeepAlive, null, () => (shown.value ? h(Page) : h('i'))) })
    return { f, shown, auth: (await import('../../src/stores/auth')).useAuthStore(), form: () => [...all('.base [role="combobox"] b').map((s) => s.textContent!), $<HTMLInputElement>('.grade input')!.value] }
  }
  it('志愿页用云端志愿表里的资料先填上；换了人清掉', async () => {
    const g = await guide(); await settle()
    expect(g.form()).toEqual(['广东', '历史类', '12000'])
    g.auth.logout(); await settle(2)
    expect(g.form()).toEqual(['四川', '物理类', ''])
  })
  it('资料还没到就自己动过的，不覆盖', async () => {
    const g = await guide(); await nextTick(); await nextTick()
    await type($<HTMLInputElement>('.grade input')!, '38000')
    await settle()
    expect(g.form()).toEqual(['四川', '物理类', '38000'])
  })
})
