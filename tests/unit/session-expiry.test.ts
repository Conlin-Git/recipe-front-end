// @vitest-environment jsdom
/** 断网说中文；登录到期留在原页等他登回来；几个标签页各管各的凭证；书房刷新、出去再回来接得上。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type Component } from 'vue'
import type { Router } from 'vue-router'

vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
const jwtUntil = (id: number, exp: number) => `h.${btoa(JSON.stringify({ sub: String(id), exp }))}.s`
const jwt = (id: number, n = 0) => jwtUntil(id, Math.floor(Date.now() / 1000) + 86400 - n)
const reply = (data: unknown, status = 200, msg = '') => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg }), { status })
const settle = async (n = 12) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 5)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => { el.value = value; el.dispatchEvent(new Event('input')); await nextTick() }

let app: App | null = null
beforeEach(() => { vi.resetModules(); localStorage.clear(); sessionStorage.clear(); vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const stores = async () => ({ auth: (await import('../../src/stores/auth')).useAuthStore(), api: await import('../../src/api/request') })

describe('断网', () => {
  beforeEach(() => { setActivePinia(createPinia()) })
  it.each(['Failed to fetch', 'Load failed'])('浏览器说 %s，给人看的是中文；不算服务器的错，原来的留在 cause 里', async (raw) => {
    const origin = new TypeError(raw)
    vi.stubGlobal('fetch', vi.fn(async () => { throw origin }))
    const { api } = await stores(), { downloadVolunteer } = await import('../../src/api/gaokao')
    for (const run of [() => api.request('/life/today'), () => downloadVolunteer(1, '表')]) {
      const error = await run().catch((e: Error) => e) as Error
      expect(error.message).toMatch(/^网络断开了/)
      expect([error instanceof api.ApiError, error instanceof TypeError, error.cause]).toEqual([false, false, origin])
    }
  })
  it('主动取消的原样抛出，调用方认得出来', async () => {
    const stop = new DOMException('不要了', 'AbortError')
    vi.stubGlobal('fetch', vi.fn(async () => { throw stop }))
    const { api } = await stores()
    await expect(api.request('/x')).rejects.toBe(stop)
  })
})

describe('登录有效期', () => {
  it('关闭再打开仍认原凭证，到第 30 天整失效，重开不会续期', async () => {
    const start = Date.UTC(2026, 11, 25)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start)
    const reopen = async () => { setActivePinia(createPinia()); return (await stores()).auth }
    const end = start + 30 * 86_400_000
    const token = jwtUntil(7, end / 1000)
    const first = await reopen()
    first.setToken(token)
    clock.mockReturnValue(end - 1)
    const auth = await reopen()
    expect(auth.token).toBe(token)
    clock.mockReturnValue(end)
    auth.checkExpiry()
    expect([auth.isLoggedIn, auth.expired, localStorage.getItem('recipe_token')]).toEqual([false, true, null])
    expect((await reopen()).isLoggedIn).toBe(false)
  })
  it('旧版本的短期凭证仍按原到期时间失效', async () => {
    setActivePinia(createPinia())
    localStorage.setItem('recipe_token', jwt(7, 86400))
    expect((await stores()).auth.isLoggedIn).toBe(false)
    expect(localStorage.getItem('recipe_token')).toBeNull()
  })
})

describe('几个标签页', () => {
  beforeEach(() => { setActivePinia(createPinia()) })
  const old = jwt(7, 100), fresh = jwt(7), other = jwt(8)
  /** 服务端只认 good 这一份 */
  const server = (good: string) => { const fetch = vi.fn(async (_: string, init: RequestInit = {}) => (new Headers(init.headers).get('Authorization') === `Bearer ${good}` ? reply('好了') : reply(null, 401, '登录已过期'))); vi.stubGlobal('fetch', fetch); return fetch }
  const open = async (token: string) => { localStorage.setItem('recipe_token', token); return stores() }

  it('这一页的旧凭证被拒，本机已有同一个人更新的一份：换上再发一次，不踢人也不丢这次操作', async () => {
    const { auth, api } = await open(old), fetch = server(fresh)
    localStorage.setItem('recipe_token', fresh)
    await expect(Promise.all([api.request('/a'), api.request('/b', { method: 'POST', body: '{}' })])).resolves.toEqual(['好了', '好了'])
    expect([auth.token, auth.isLoggedIn, localStorage.getItem('recipe_token')]).toEqual([fresh, true, fresh])
    expect(fetch).toHaveBeenCalledTimes(4)
  })
  it('更新的那份是另一个人的：换过去，但这次操作不替他发', async () => {
    const { auth, api } = await open(old), fetch = server(other)
    auth.setUser({ id: 7 } as never)
    localStorage.setItem('recipe_token', other)
    await expect(api.request('/note', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 401 })
    expect([auth.token, auth.who, auth.user]).toEqual([other, '8', null])
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('更新的那份也过期了、也被拒了：停在过期，不会来回换', async () => {
    const { auth, api } = await open(old)
    const fetch = server('谁都不认')
    localStorage.setItem('recipe_token', fresh)
    await expect(api.request('/a')).rejects.toMatchObject({ status: 401 })
    expect([auth.isLoggedIn, auth.expired, auth.who, localStorage.getItem('recipe_token'), fetch.mock.calls.length]).toEqual([false, true, '7', null, 2])
  })
  it('退出登录只清自己那一份', async () => {
    const { auth } = await open(old); server(fresh)
    localStorage.setItem('recipe_token', fresh)
    auth.logout()
    expect([auth.isLoggedIn, localStorage.getItem('recipe_token')]).toEqual([false, fresh])
    const mine = await open(old); setActivePinia(createPinia())
    const next = (await stores()).auth
    next.logout()
    expect([mine.auth === next, localStorage.getItem('recipe_token')]).toEqual([false, null])
  })
})

/** 页面上其他接口：没有内容就行 */
const EMPTY: Array<[RegExp, unknown]> = [[/life\/today/, { rooms: 0, wordle_done: false, note: '' }], [/notes\/featured/, { total: 0, notes: [] }], [/zines|volunteers|conversations/, []]]
/** 整个外壳跑起来；login 是登录接口给的凭证 */
async function site(path: string, handle: (url: string, init: RequestInit) => unknown) {
  const now = { good: jwt(7, 100), login: jwt(7) }
  localStorage.setItem('recipe_token', now.good)
  const { publicKey } = await keys()
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    if (/auth\/public-key/.test(url)) return reply({ public_key: publicKey })
    if (/auth\/login/.test(url)) { now.good = now.login; return reply({ access_token: now.login }) }
    if (/auth\/logout/.test(url)) return reply(null)
    const token = new Headers(init.headers).get('Authorization')?.slice(7) ?? ''
    if (token !== now.good) return reply(null, 401, '未登录或登录已过期')
    if (/users\/me$/.test(url)) return reply({ id: Number(JSON.parse(atob(token.split('.')[1]!)).sub), username: 'u' })
    const out = handle(url, init)
    return out instanceof Response ? out : reply(out ?? EMPTY.find(([at]) => at.test(url))?.[1] ?? null)
  })
  vi.stubGlobal('fetch', fetch)
  const pinia = createPinia(); setActivePinia(pinia)
  const { router } = await import('../../src/router')
  const Shell = (await import('../../src/components/shell/AppShell.vue')).default
  const { useAuthStore } = await import('../../src/stores/auth'), { useUiStore } = await import('../../src/stores/ui'), { useChatStore } = await import('../../src/stores/chat')
  await router.replace(path)
  app = createApp({ render: () => h(Shell as Component) }).use(pinia).use(router)
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle(20)
  return { router: router as Router, fetch, now, auth: useAuthStore(), ui: useUiStore(), chat: useChatStore(), at: () => router.currentRoute.value.path, expire: () => { now.good = '过期了' }, back: async (id = 7) => { now.login = jwt(id); await vi.waitFor(() => { if (!$('.auth input[type=password]')) throw new Error('登录框还没出来') }); await type($<HTMLInputElement>('.auth input[autocomplete=username]')!, 'u'); await type($<HTMLInputElement>('.auth input[type=password]')!, 'pw123456'); $('.auth')!.dispatchEvent(new Event('submit', { cancelable: true })); await vi.waitFor(() => { if (useAuthStore().token !== now.login || useUiStore().authOpen) throw new Error('还没登上') }, 3000); await settle() } }
}
let pair: Promise<{ publicKey: string }> | undefined
const keys = () => (pair ??= (async () => {
  const k = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt'])
  return { publicKey: `-----BEGIN PUBLIC KEY-----\n${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('spki', k.publicKey))))}\n-----END PUBLIC KEY-----` }
})())
const dialogs = () => [...document.querySelectorAll('[role=dialog] h2')].map((el) => el.textContent)

describe('写到一半登录到期', () => {
  const page = { admin: false, next: null, items: [] }
  async function writing() {
    const posted: unknown[] = []
    const s = await site('/life/checkins', (url, init) => (/life\/checkins/.test(url) ? (init.method === 'POST' ? (posted.push(init.body), { id: 1, recipe_name: '葱油拌面', rating: 5, note: '', author: 'u', created_at: '2026-12-25T10:00:00', likes: 0 }) : page) : null))
    button('打卡').click(); await settle()
    await type($<HTMLInputElement>('.form input[maxlength="60"]')!, '葱油拌面')
    await type($<HTMLTextAreaElement>('.form textarea')!, '写了很久的笔记')
    document.querySelectorAll<HTMLElement>('.form [role=radio]')[4]!.click(); await nextTick()
    s.expire()
    $('.form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle(20)
    return { ...s, posted, kept: () => [$<HTMLInputElement>('.form input[maxlength="60"]')?.value, $<HTMLTextAreaElement>('.form textarea')?.value] }
  }
  it('留在原页弹登录框并说明；同一个人登回来，内容都在，能接着交', async () => {
    const s = await writing()
    expect([s.at(), s.ui.authOpen, s.ui.redirect]).toEqual(['/life/checkins', true, ''])
    await vi.waitFor(() => expect(document.body.textContent).toContain('登录到期了'))
    expect(s.kept()).toEqual(['葱油拌面', '写了很久的笔记'])
    await s.back()
    expect([s.at(), s.kept(), s.auth.isLoggedIn]).toEqual(['/life/checkins', ['葱油拌面', '写了很久的笔记'], true])
    $('.form')!.dispatchEvent(new Event('submit', { cancelable: true })); await settle(20)
    expect(s.posted).toHaveLength(1)
  }, 20_000)
  it('换了人登录：回首页，上一位写的东西不留给他', async () => {
    const s = await writing()
    s.chat.setCurrentConversation(5); s.ui.draft = ''
    await s.back(8)
    // 弹窗收走有过场，机器忙时要等一等
    await vi.waitFor(() => { if ($('.form')) throw new Error('还没收走') }, 3000)
    expect([s.at(), s.auth.who, s.auth.user?.id, s.chat.currentConversationId]).toEqual(['/', '8', 8, null])
    await s.router.push('/life/checkins'); await settle()
    button('打卡').click(); await settle()
    expect(s.kept()).toEqual(['', ''])
  }, 20_000)
  it('关掉登录框不登：这时才算退出，回首页；自己再登回来，写的还留着', async () => {
    const s = await writing()
    await vi.waitFor(() => { if (!$('.auth')) throw new Error('没出来') })
    $('.auth')!.closest('[role=dialog]')!.querySelector<HTMLElement>('[aria-label="关闭"]')!.click(); await settle()
    expect([s.at(), s.auth.isLoggedIn, s.auth.expired, s.auth.who]).toEqual(['/', false, false, ''])
    await s.router.push('/life/checkins').catch(() => {}); await settle()
    await s.back()
    expect(s.at()).toBe('/life/checkins')
    button('打卡').click(); await settle()
    expect(s.kept()).toEqual(['葱油拌面', '写了很久的笔记'])
    expect(document.body.textContent).toContain('上次没写完的还在')
  }, 20_000)
})

it('隔了一夜再点进别的页：进门前先登录，登回来直接到那一页，数据照常取', async () => {
  const s = await site('/', () => null)
  localStorage.setItem('recipe_token', s.auth.token = jwt(7, 86_500)); s.expire()
  await s.router.push('/kitchen').catch(() => {}); await settle()
  // 没有放进去：不然那一页的第一批数据全取不到，登回来还是空的
  expect([s.at(), dialogs().length]).toEqual(['/', 1])
  await s.back()
  await vi.waitFor(() => expect(s.at()).toBe('/kitchen'), 3000)
}, 20_000)
it('到期以后在别的标签页登回来了：这一页跟着接上，不用再登一遍', async () => {
  const s = await site('/life/checkins', () => null)
  const old = s.auth.token
  s.expire(); s.auth.expire(old, s.auth.sessionVersion); await settle(20)
  expect(dialogs()).toHaveLength(1)
  s.now.good = jwt(7, 5); localStorage.setItem('recipe_token', s.now.good)
  dispatchEvent(new StorageEvent('storage', { key: 'recipe_token' })); await vi.waitFor(() => expect(s.ui.authOpen).toBe(false)); await settle()
  expect([s.auth.token, s.auth.expired, s.at()]).toEqual([s.now.good, false, '/life/checkins'])
}, 20_000)
it('在别的标签页换了个人登录：这一页跟着换，名字头像也重新取', async () => {
  const s = await site('/', () => null)
  s.auth.expire(s.auth.token, s.auth.sessionVersion); await settle(20)
  s.now.good = jwt(9, 5); localStorage.setItem('recipe_token', s.now.good)
  dispatchEvent(new StorageEvent('storage', { key: 'recipe_token' }))
  await vi.waitFor(() => expect([s.auth.who, s.auth.user?.id]).toEqual(['9', 9]), 3000)
}, 20_000)
it('电脑的钟快了两天：刚登录的凭证看着就是过期的，照样进得去，不会一直弹登录框', async () => {
  const s = await site('/', () => null)
  s.auth.logout(); await settle()
  s.now.good = jwt(7, 2 * 86_400); s.auth.setToken(s.now.good)
  await s.router.push('/kitchen').catch(() => {}); await settle()
  expect([s.at(), dialogs().length]).toEqual(['/kitchen', 0])
}, 20_000)
it('关掉登录框的那一刻，别的标签页里已经登回来了：换上那一份，不算退出', async () => {
  const s = await site('/life/checkins', () => null)
  s.auth.expire(s.auth.token, s.auth.sessionVersion); await settle()
  const fresh = jwt(7, 6); localStorage.setItem('recipe_token', fresh)
  s.auth.giveUp()
  expect([s.auth.token, s.auth.who]).toEqual([fresh, '7'])
  s.auth.logout()
  expect([s.auth.token, localStorage.getItem('recipe_token')]).toEqual(['', null])
}, 20_000)
it('「我的」没取到战绩：说没取到、能再取，不摆一排 0', async () => {
  let ok = false
  const s = await site('/me', (url) => (/games\/(stats|achievements)/.test(url) ? (ok ? [] : reply(null, 500, '坏了')) : null))
  await vi.waitFor(() => expect(document.body.textContent).toContain('战绩没有取到'), 4000)
  expect([...document.querySelectorAll('dl dd')].map((d) => d.textContent)).toEqual(['–', '–', '–'])
  ok = true
  button('再取一次').click(); await settle(20)
  expect(document.body.textContent).toContain('还没有战绩')
  expect(s.at()).toBe('/me')
}, 20_000)

it('主动退出的行为不变：马上回首页，通知服务端，不弹登录框', async () => {
  const s = await site('/kitchen', () => null)
  s.auth.logout(); await settle()
  expect([s.at(), s.ui.authOpen, s.auth.who, localStorage.getItem('recipe_token')]).toEqual(['/', false, '', null])
  expect(s.fetch.mock.calls.some(([url]) => url === '/api/v1/auth/logout')).toBe(true)
}, 20_000)

it('对局页里到期：不弹框打断，和从前一样当作退出', async () => {
  const s = await site('/games/gomoku', () => null)
  const { request } = await import('../../src/api/request')
  s.expire()
  await request('/life/today').catch(() => {}); await settle()
  expect([s.at(), s.ui.authOpen, s.auth.isLoggedIn, s.auth.expired]).toEqual(['/games/gomoku', false, false, false])
}, 20_000)

describe('志愿表', () => {
  it('到期那会儿没存上的改动还在，登回来自动补存；换了人就清掉', async () => {
    setActivePinia(createPinia())
    const saved: string[] = []
    let good = jwt(7, 100)
    localStorage.setItem('recipe_token', good)
    vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit = {}) => {
      if (new Headers(init.headers).get('Authorization') !== `Bearer ${good}`) return reply(null, 401, '登录已过期')
      if (init.method === 'PUT') { saved.push(JSON.parse(String(init.body)).title); return reply({ id: 1, revision: 2, updated_at: '' }) }
      return reply([{ id: 1, title: '旧', profile: {}, items: [], revision: 1, updated_at: '' }])
    }))
    const { auth } = await stores(), store = (await import('../../src/stores/volunteer')).useVolunteerStore()
    await store.load()
    good = jwt(7)
    store.rename('改到一半'); await store.flush()
    expect([auth.expired, store.current?.title, store.status]).toEqual([true, '改到一半', 'error'])
    auth.setToken(good); await settle()
    expect([saved, store.current?.title, store.status]).toEqual([['改到一半'], '改到一半', 'idle'])
    auth.setToken(jwt(8))
    expect(store.lists).toEqual([])
  })
})

describe('书房的对话', () => {
  const row = (id: number, generating: boolean) => ({ id, title: `会话${id}`, created_at: '2026-12-25T10:00:00', updated_at: '2026-12-25T10:00:00', generating })
  /** 一直不结束的回答 */
  const endless = () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('data: {"type":"delta","id":"3","conversation_id":12,"delta":"先焯水"}\n\n')) } }))
  const server = (generating: boolean) => (url: string, init: RequestInit) => {
    if (/\/stream/.test(url)) return endless()
    if (/\/messages/.test(url)) return { messages: [{ id: 1, role: 'user', content: '红烧肉怎么做' }], has_more: false }
    if (init.method === 'POST' && /\/chat$/.test(url)) return { conversation_id: 20, turn_id: 't' }
    if (/\/conversations\?.*ids=/.test(url)) return [row(Number(/ids=(\d+)/.exec(url)![1]), generating)]
    return /\/conversations/.test(url) ? [row(12, generating)] : null
  }
  const streams = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter(([url]) => /\/stream/.test(String(url))).length
  it('回答写到一半刷新：先问一声，还在写就接上', async () => {
    const s = await site('/study?tab=chat&c=12', server(true))
    expect([streams(s.fetch), document.querySelector('.message-bubble.assistant')?.textContent, $('.head h1')?.textContent]).toEqual([1, '先焯水', '会话12'])
  }, 20_000)
  it('已经写完的不去接', async () => {
    const s = await site('/study?tab=chat&c=12', server(false))
    expect([streams(s.fetch), document.querySelectorAll('.message-row').length]).toEqual([0, 1])
  }, 20_000)
  it('去别处再回来：接回刚才那条，地址也写上；点过「新对话」、带着新问题来的都另开', async () => {
    const s = await site('/study?tab=chat&c=12', server(false))
    await s.router.push('/kitchen'); await settle()
    await s.router.push('/study'); await settle()
    expect([s.chat.currentConversationId, s.router.currentRoute.value.query.c, document.querySelectorAll('.message-row').length]).toEqual([12, '12', 1])
    await s.router.push('/kitchen'); await settle()
    s.ui.draft = '番茄炒蛋先放哪个'
    await s.router.push('/study'); await settle()
    expect([s.chat.currentConversationId, s.chat.messages[0]!.content]).toEqual([20, '番茄炒蛋先放哪个'])
    button('新对话').click(); await settle()
    await s.router.push('/kitchen'); await settle(); await s.router.push('/study'); await settle()
    expect([s.chat.currentConversationId, document.querySelectorAll('.message-row').length]).toEqual([null, 0])
  }, 20_000)
  it('换账号以后不会接回上一位的', async () => {
    const s = await site('/study?tab=chat&c=12', server(false))
    s.auth.logout(); await settle()
    s.now.good = jwt(8); s.auth.setToken(s.now.good); await settle()
    await s.router.push('/study'); await settle()
    expect([s.chat.currentConversationId, s.chat.recentId]).toEqual([null, null])
  }, 20_000)
  it('看到一半登录到期：登回来接着看，输入框里的字还在；换了人就清空', async () => {
    const s = await site('/study?tab=chat&c=12', server(false))
    await type($<HTMLTextAreaElement>('.foot textarea')!, '接着问')
    s.expire()
    const { request } = await import('../../src/api/request')
    await request('/life/today').catch(() => {}); await settle()
    expect([s.at(), s.chat.currentConversationId, s.ui.authOpen]).toEqual(['/study', 12, true])
    await s.back()
    expect([s.at(), s.chat.currentConversationId, $<HTMLTextAreaElement>('.foot textarea')!.value]).toEqual(['/study', 12, '接着问'])
    s.expire(); await request('/life/today').catch(() => {}); await settle()
    await s.back(8)
    expect([s.at(), s.chat.currentConversationId, s.chat.messages]).toEqual(['/', null, []])
  }, 20_000)
})
