// @vitest-environment jsdom
/** 大模型排队提示：轮到后恢复原样，断线重连沿用、切会话清掉。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import MessageList from '../../src/components/chat/MessageList.vue'
import { useChatStream } from '../../src/composables/useChatStream'
import { useChatStore } from '../../src/stores/chat'

vi.hoisted(() => { Object.assign(globalThis, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} disconnect() {} } }) })
Element.prototype.scrollTo = () => {}
const reply = (data: unknown) => new Response(JSON.stringify({ code: 0, data }))
/** 每次订阅给一条能随时写、随时断的流 */
interface Line { url: string; push: (event: object) => void; cut: () => void }
let lines: Line[]
function stream(url: string) {
  let out!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start(c) { out = c } })
  lines.push({ url, push: (e) => out.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`)), cut: () => out.error(new TypeError('断网')) })
  return new Response(body)
}
const settle = (ms = 5) => new Promise((r) => setTimeout(r, ms))
/** 提示要攒一小会儿才显示 */
const calm = () => settle(150)
const queue = (ahead: number, id = '1') => ({ type: 'queue', id, conversation_id: 7, turn_id: 't', ahead })
let shown: () => string, close: () => void
beforeEach(() => {
  lines = []
  const pinia = createPinia(); setActivePinia(pinia)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (/\/stream/.test(url)) return stream(url)
    if (init.method === 'POST' && /\/chat$/.test(url)) return reply({ conversation_id: 7, turn_id: 't' })
    return reply(/messages/.test(url) ? { messages: [{ id: 1, role: 'user', content: '问' }], has_more: false } : [])
  }))
  const el = document.body.appendChild(document.createElement('div')), app = createApp(MessageList).use(pinia)
  app.mount(el)
  shown = () => el.querySelector('.typing')?.textContent?.trim() ?? ''
  close = () => { app.unmount(); el.remove() }
})
afterEach(() => { close(); vi.unstubAllGlobals() })

it('排队时显示前面还有几位，轮到后恢复「沙沙写字」，出字后消失', async () => {
  const flow = useChatStream()
  void flow.send('问'); await settle()
  expect(shown()).toBe('方糖沙沙写字中…')
  lines[0]!.push(queue(3)); await calm()
  expect(shown()).toContain('前面还有 3 位')
  lines[0]!.push(queue(2, '2')); await calm()
  expect(shown()).toContain('前面还有 2 位')
  lines[0]!.push(queue(0, '3')); await calm()
  expect(shown()).toBe('方糖沙沙写字中…')
  lines[0]!.push({ type: 'delta', id: '4', conversation_id: 7, delta: '答' }); await settle()
  expect(shown()).toBe('')
  flow.stopWatching()
})
it('排队时断线：重连期间位置不丢，从断点接上后继续更新', async () => {
  const flow = useChatStream()
  void flow.send('问'); await settle()
  lines[0]!.push(queue(4, '9')); await calm()
  lines[0]!.cut(); await settle()
  expect(shown()).toContain('前面还有 4 位')
  await vi.waitFor(() => { if (lines.length < 2) throw new Error('还没重连') }, 3000)
  expect(lines[1]!.url).toContain('last_id=9')
  expect(shown()).toContain('前面还有 4 位')
  lines[1]!.push(queue(1, '10')); await calm()
  expect(shown()).toContain('前面还有 1 位')
  flow.stopWatching()
})
it('漏了「轮到」的事件，开始生成也算轮到', async () => {
  const flow = useChatStream()
  void flow.send('问'); await settle()
  lines[0]!.push(queue(2)); lines[0]!.push({ type: 'meta', id: '2', conversation_id: 7, turn_id: 't' }); await settle()
  expect(shown()).toBe('方糖沙沙写字中…')
  flow.stopWatching()
})
it.each([['delta', { delta: '答' }], ['done', {}], ['stopped', {}], ['error', { message: '忙不过来' }]])('排队时直接来了 %s：立刻收起', async (type, extra) => {
  const flow = useChatStream(), store = useChatStore()
  void flow.send('问'); await settle()
  lines[0]!.push(queue(2)); await calm()
  expect(store.queueAhead).toBe(2)
  lines[0]!.push({ type, id: '2', conversation_id: 7, turn_id: 't', ...extra }); await settle()
  expect(store.queueAhead).toBe(0)
  flow.stopWatching()
})
it('刷新后从头重放：中间的数字不露面，只停在最后一条；早已轮到的一次都不显示', async () => {
  for (const [events, last] of [[[5, 4, 1], '前面还有 1 位，轮到了方糖马上写'], [[3, 2, 1, 0], '方糖沙沙写字中…']] as const) {
    const flow = useChatStream(), store = useChatStore()
    store.addGeneratingId(7)
    const seen = new Set<string>(), watcher = new MutationObserver(() => { if (shown()) seen.add(shown()) })
    watcher.observe(document.body, { subtree: true, childList: true, characterData: true })
    void flow.selectConversation(7); await settle(20)
    expect(lines.at(-1)!.url).toContain('last_id=0')
    for (const [i, n] of events.entries()) { lines.at(-1)!.push(queue(n, String(i))); await settle(15) }
    await calm()
    watcher.disconnect()
    expect([...seen]).toEqual([...new Set(['方糖沙沙写字中…', last])])
    flow.startNewConversation()
  }
})
it('不拥挤时没有排队事件：从头到尾只有「沙沙写字」', async () => {
  const flow = useChatStream(), store = useChatStore()
  const ahead = vi.spyOn(store, 'setQueueAhead')
  void flow.send('问'); await settle()
  expect(shown()).toBe('方糖沙沙写字中…')
  lines[0]!.push({ type: 'meta', id: '1', conversation_id: 7, turn_id: 't' }); await calm()
  expect(shown()).toBe('方糖沙沙写字中…')
  expect(ahead.mock.calls.every(([n]) => n === 0)).toBe(true)
  flow.stopWatching()
})
it('切到别的会话、新开对话、停止生成：位置清零，不带到下一条', async () => {
  const flow = useChatStream(), store = useChatStore()
  for (const leave of [() => flow.selectConversation(8), async () => flow.startNewConversation(), () => flow.stop()]) {
    flow.startNewConversation()
    void flow.send('问'); await settle()
    lines.at(-1)!.push(queue(5)); await calm()
    expect(store.queueAhead).toBe(5)
    await leave(); await nextTick()
    expect(store.queueAhead).toBe(0)
  }
})
it('迟到的旧会话事件不影响当前会话', async () => {
  const flow = useChatStream(), store = useChatStore()
  void flow.send('问'); await settle()
  await flow.selectConversation(8)
  try { lines[0]!.push(queue(6)) } catch { /* 流已经取消 */ }
  await settle()
  expect(store.queueAhead).toBe(0)
})
