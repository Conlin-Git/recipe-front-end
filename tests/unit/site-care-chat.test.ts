// @vitest-environment jsdom
/** 对话页：发送途中切走又切回、离开页面，别处递来的问题，手机上的会话抽屉。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, type App, type Component } from 'vue'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'

/** 手机宽度由每条用例自己定 */
const phone = vi.hoisted(() => ({ on: false }))
vi.hoisted(() => {
  Object.assign(globalThis, {
    matchMedia: (q: string) => ({ get matches() { return phone.on && /max-width: 767px/.test(q) }, addEventListener() {}, removeEventListener() {} }),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  })
  Element.prototype.scrollTo = (() => {}) as never
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})
const settle = async (n = 10) => { for (let i = 0; i < n; i++) { await new Promise((r) => setTimeout(r, 4)); await nextTick() } }
const $ = <T extends HTMLElement>(css: string) => document.querySelector<T>(css)
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text) || b.getAttribute('aria-label') === text)!
const jwt = `h.${btoa(JSON.stringify({ sub: '7', exp: 4e9 }))}.s`
const reply = (data: unknown, status = 200, msg = '') => new Response(JSON.stringify({ code: status === 200 ? 0 : status, data, msg }), { status })

interface Line { url: string; push: (event: object) => void; end: () => void; closed: boolean }
/** 一个小服务端：发出去的问题要等 arrive 才算收下，收下以后历史和「正在生成」跟着变 */
let lines: Line[], posts: Array<{ message: string; conversation_id: number | null }>, arrive: (() => void) | null, held: boolean, taken: number[], slowHistory: Promise<void> | null
const TITLES: Record<number, string> = { 12: '甲', 13: '乙', 99: '新的一条' }
function history(id: number) { return { messages: [{ id: id * 10, role: 'user', content: `${TITLES[id]}的旧问题` }, { id: id * 10 + 1, role: 'assistant', content: `${TITLES[id]}的旧回答` }], has_more: false } }
const conv = (id: number) => ({ id, title: TITLES[id], updated_at: `2026-12-28T1${id % 10}:00:00`, generating: taken.includes(id), unread: false })
function stream(url: string, signal?: AbortSignal | null) {
  let out!: ReadableStreamDefaultController<Uint8Array>
  const line: Line = { url, closed: false, push: (e) => out.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`)), end: () => {} }
  const body = new ReadableStream<Uint8Array>({ start(c) { out = c }, cancel() { line.closed = true } })
  signal?.addEventListener('abort', () => { line.closed = true })
  lines.push(line)
  return new Response(body)
}
let app: App | null = null, router: Router
async function open(path: string) {
  const pinia = createPinia(); setActivePinia(pinia)
  const blank = { render: () => null }
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/chat/:id(\\d+)?', name: 'chat', component: () => import('../../src/views/chat/ChatView.vue') }, { path: '/study', name: 'study', component: () => import('../../src/views/study/StudyHub.vue') }, { path: '/:p(.*)*', component: blank }] })
  app = createApp({ render: () => h(RouterView as Component) }).use(pinia).use(router)
  await router.push(path)
  app.mount(document.body.appendChild(document.createElement('div')))
  await settle()
  return { chat: (await import('../../src/stores/chat')).useChatStore(), ui: (await import('../../src/stores/ui')).useUiStore() }
}
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); sessionStorage.clear(); localStorage.setItem('recipe_token', jwt)
  phone.on = false; lines = []; posts = []; taken = []; arrive = null; held = false; slowHistory = null
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (/\/stream/.test(url)) return stream(url, init.signal)
    if (init.method === 'POST' && /\/chat$/.test(url)) {
      const body = JSON.parse(String(init.body)), id = body.conversation_id ?? 99
      posts.push(body)
      if (held) await new Promise<void>((r) => { arrive = r })
      taken.push(id)
      return reply({ conversation_id: id, turn_id: 't' })
    }
    const own = /conversations\/(\d+)\/messages/.exec(url)
    if (own) { const now = history(Number(own[1])); await slowHistory; return reply(now) }
    if (/conversations\?/.test(url)) { const ids = new URLSearchParams(url.split('?')[1]).getAll('ids').map(Number); return reply((ids.length ? ids : [12, 13]).map(conv)) }
    return reply(/volunteers/.test(url) ? [] : null)
  }))
})
afterEach(() => { app?.unmount(); app = null; document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const said = () => [...document.querySelectorAll('.message-row')].map((m) => (m.querySelector('.message-text, .typing')?.textContent ?? '').trim())
async function ask(text: string) { const area = $<HTMLTextAreaElement>('textarea')!; area.value = text; area.dispatchEvent(new Event('input', { bubbles: true })); await nextTick(); button('发送').click(); await settle(3) }
const answer = (line: Line, text: string) => { line.push({ type: 'meta', id: '1', conversation_id: 12, turn_id: 't', question: '新问题', user_message_id: 777 }); line.push({ type: 'delta', id: '2', conversation_id: 12, turn_id: 't', delta: text }) }

describe('发送请求还没回来', () => {
  beforeEach(() => { held = true })
  it('切到别的会话又切回来：服务端收下后，新问题和正在写的回答接着显示，写完照常收尾', async () => {
    const { chat } = await open('/chat/12')
    await ask('新问题')
    await router.push('/chat/13'); await settle(4); await router.push('/chat/12'); await settle(4)
    expect(said()).toEqual(['甲的旧问题', '甲的旧回答'])
    arrive!(); await settle()
    expect([lines.map((l) => l.url), chat.streaming]).toEqual([[expect.stringContaining('/chat/12/stream?last_id=0')], true])
    answer(lines[0]!, '新回答'); await settle(4)
    expect(said()).toEqual(['甲的旧问题', '甲的旧回答', '新问题', '新回答'])
    expect(button('停止生成')).toBeTruthy()
    taken = []; lines[0]!.push({ type: 'done', id: '3', conversation_id: 12, turn_id: 't', html: '<p>新回答</p>' }); await settle()
    expect([chat.streaming, chat.generatingIds, button('停止生成')]).toEqual([false, [], undefined])
  })
  it('切走以后没再回来：不去看那条回答，眼前这条不受影响，侧栏照常标着正在生成', async () => {
    const { chat } = await open('/chat/12')
    await ask('新问题')
    await router.push('/chat/13'); await settle(4)
    arrive!(); await settle()
    expect([lines.length, said(), chat.streaming, chat.generatingIds]).toEqual([0, ['乙的旧问题', '乙的旧回答'], false, [12]])
  })
  it('离开了对话页：不在没人看的地方开一条关不掉的连接，再进来由新页面自己接上', async () => {
    const { chat } = await open('/chat/12')
    await ask('新问题')
    await router.push('/elsewhere'); await settle(4)
    expect(chat.currentConversationId).toBe(12)
    arrive!(); await settle()
    expect([lines.length, chat.streaming, chat.generatingIds]).toEqual([0, false, [12]])
    await router.push('/chat/12'); await settle()
    expect([lines.length, chat.streaming]).toEqual([1, true])
  })
  it('切回来时历史还没取到：由取历史的那一趟接上，不会开两条', async () => {
    await open('/chat/12')
    await ask('新问题')
    await router.push('/chat/13'); await settle(4)
    let go!: () => void
    slowHistory = new Promise((r) => { go = r })
    await router.push('/chat/12'); await settle(3)
    arrive!(); await settle(4); go(); await settle()
    expect(lines).toHaveLength(1)
    answer(lines[0]!, '新回答'); await settle(4)
    expect(said()).toEqual(['甲的旧问题', '甲的旧回答', '新问题', '新回答'])
  })
  it('没切走：照旧，只开一条', async () => {
    await open('/chat/12')
    await ask('新问题'); arrive!(); await settle()
    expect([lines.length, said().slice(0, 3)]).toEqual([1, ['甲的旧问题', '甲的旧回答', '新问题']])
  })
})

describe('人已经在对话页，别处又递来一个问题', () => {
  /** 菜谱弹窗里「问方糖」就是这么递的 */
  const hand = async (ui: { draft: string }, text: string) => { ui.draft = text; await router.push('/chat').catch(() => {}); await settle() }
  it('正看着一条旧会话：另开一条发出去，草稿不留着', async () => {
    const { ui } = await open('/chat/12')
    await hand(ui, '红烧肉少油怎么做？')
    expect([posts, ui.draft]).toEqual([[expect.objectContaining({ message: '红烧肉少油怎么做？', conversation_id: null })], ''])
    expect([router.currentRoute.value.path, said()[0]]).toEqual(['/chat/99', '红烧肉少油怎么做？'])
  })
  it('本来就在新对话那一页：地址没变，也照样发出去，只发一次', async () => {
    const { ui } = await open('/chat')
    await hand(ui, '红烧肉少油怎么做？')
    expect([posts.length, ui.draft, said()[0]]).toEqual([1, '', '红烧肉少油怎么做？'])
  })
  it('从别的页面带着问题进来：和从前一样，只发一次', async () => {
    const { ui } = await open('/elsewhere')
    await hand(ui, '红烧肉少油怎么做？')
    expect([posts.length, ui.draft]).toEqual([1, ''])
  })
  it('在书房里：问题跟着去对话页，不在书房这边先发掉', async () => {
    const { ui } = await open('/study')
    await hand(ui, '红烧肉少油怎么做？')
    expect([posts.length, ui.draft, router.currentRoute.value.path, said()[0]]).toEqual([1, '', '/chat/99', '红烧肉少油怎么做？'])
  })
  it('自己点「新建对话」、删掉正看着的会话：没有问题可发，只是空白的新对话', async () => {
    await open('/chat/12')
    button('新建对话').click(); await settle()
    expect([posts, router.currentRoute.value.path, said()]).toEqual([[], '/chat', []])
  })
})

describe('手机上的会话抽屉', () => {
  const drawer = () => $('aside.sidebar')!.classList.contains('open')
  it('开着时按返回键、按 Esc 都先关抽屉；关上以后不再拦返回', async () => {
    phone.on = true
    await open('/chat/12')
    const { layers } = await import('../../src/design-system/rest')
    expect(layers).toHaveLength(0)
    button('会话').click(); await settle(2)
    expect([drawer(), layers.length]).toEqual([true, 1])
    layers.at(-1)!()!(); await settle(2)
    expect([drawer(), layers.length]).toEqual([false, 0])
    button('会话').click(); await settle(2)
    button('会话').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await settle(2)
    expect([drawer(), layers.length]).toEqual([false, 0])
    button('会话').click(); await settle(2)
    await router.push('/elsewhere'); await settle(2)
    expect(layers).toHaveLength(0)
  })
  it('电脑上侧栏是常驻的，不算弹层', async () => {
    await open('/chat/12')
    const { layers } = await import('../../src/design-system/rest')
    button('收起侧栏').click(); await settle(2); button('展开侧栏').click(); await settle(2)
    expect(layers).toHaveLength(0)
  })
})
