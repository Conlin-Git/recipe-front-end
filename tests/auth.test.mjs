import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { createServer } from 'vite'

const now = Math.floor(Date.now() / 1000)
const makeToken = (claims) => `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`
const personalToken = makeToken({ sub: '7', exp: now + 86400 })
let server, pinia, useAuthStore, utils, useAuthForm, apiRequest, publicKey
let calls = []
const storage = new Map()
const originalStorage = globalThis.localStorage
const originalFetch = globalThis.fetch

before(async () => {
  globalThis.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  }
  globalThis.fetch = async (...args) => { calls.push(args); return new Response(null, { status: 204 }) }
  server = await createServer({
    configFile: false,
    envDir: false,
    server: { middlewareMode: true, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  pinia = await server.ssrLoadModule('pinia')
  ;({ useAuthStore } = await server.ssrLoadModule('/src/stores/auth.ts'))
  utils = await server.ssrLoadModule('/src/utils/jwt.ts')
  ;({ useAuthForm } = await server.ssrLoadModule('/src/composables/useAuthForm.ts'))
  ;({ request: apiRequest } = await server.ssrLoadModule('/src/api/request.ts'))
  const keys = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt'])
  const der = await crypto.subtle.exportKey('spki', keys.publicKey)
  publicKey = `-----BEGIN PUBLIC KEY-----\n${Buffer.from(der).toString('base64')}\n-----END PUBLIC KEY-----`
})

beforeEach(() => {
  storage.clear()
  calls = []
  globalThis.fetch = async (...args) => { calls.push(args); return new Response(null, { status: 204 }) }
  pinia.setActivePinia(pinia.createPinia())
})

after(async () => {
  await server?.close()
  if (originalStorage === undefined) delete globalThis.localStorage
  else globalThis.localStorage = originalStorage
  globalThis.fetch = originalFetch
})

test('没有保存的登录态时保持未登录', () => {
  const auth = useAuthStore()
  assert.equal(auth.token, '')
  assert.equal(auth.isLoggedIn, false)
})

test('保留有效的已保存 token，过期 token 被清除', () => {
  storage.set('recipe_token', personalToken)
  assert.equal(useAuthStore().token, personalToken)
  pinia.setActivePinia(pinia.createPinia())
  storage.set('recipe_token', makeToken({ exp: now - 1 }))
  assert.equal(useAuthStore().token, '')
  assert.equal(storage.has('recipe_token'), false)
})

test('退出登录会清空本地状态并通知后端吊销 token', () => {
  const auth = useAuthStore()
  auth.logout()
  assert.equal(calls.length, 0)
  auth.setToken(personalToken)
  assert.equal(storage.get('recipe_token'), personalToken)
  auth.logout()
  assert.equal(auth.isLoggedIn, false)
  assert.equal(storage.has('recipe_token'), false)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][1].headers.Authorization, `Bearer ${personalToken}`)
})

test('损坏、过期或缺少 exp 的 token 视为已过期', () => {
  for (const token of ['', 'broken', makeToken({ sub: '7' }), makeToken({ exp: now - 1 })]) {
    assert.equal(utils.isTokenUnexpired(token), false)
  }
  assert.equal(utils.isTokenUnexpired(personalToken), true)
})


const fixtureUser = { id: 7, username: 'fixture', email: null, nickname: 'fixture', avatar_url: null, created_at: '2026-11-28T12:00:00' }
const envelope = (data, status = 200, msg = '') => new Response(JSON.stringify({ code: status < 400 ? 0 : status, data, msg }), { status, headers: { 'content-type': 'application/json' } })
const count = (path) => calls.filter(([url]) => url === `/api/v1${path}`).length
function authResponses(handlers) {
  globalThis.fetch = async (url, options) => {
    calls.push([url, options])
    if (url === '/api/v1/auth/public-key') return envelope({ public_key: publicKey })
    const handler = handlers[url.replace('/api/v1', '')]
    assert.ok(handler, `unexpected request: ${url}`)
    return handler(options)
  }
}
function form(mode = 'login', done = () => {}) {
  const state = useAuthForm(done)
  state.mode.value = mode
  state.username.value = 'fixture'
  state.password.value = 'fixture-password1'
  state.confirmPassword.value = 'fixture-password1'
  return state
}

test('注册成功但自动登录失败时，重试不会再次注册', async () => {
  let loginAttempts = 0, successes = 0
  authResponses({
    '/auth/register': () => envelope(fixtureUser, 201),
    '/auth/login': () => ++loginAttempts === 1 ? envelope(null, 503, '服务暂时繁忙') : envelope({ access_token: personalToken }),
    '/users/me': () => envelope(fixtureUser),
  })
  const state = form('register', () => successes++)
  await state.handleSubmit()
  assert.equal(state.mode.value, 'login')
  assert.match(state.error.value, /注册已成功/)
  await state.handleSubmit()
  assert.equal(count('/auth/register'), 1)
  assert.equal(count('/auth/login'), 2)
  assert.equal(successes, 1)
  assert.equal(useAuthStore().user.username, 'fixture')
})

test('登录成功后资料加载失败，保留 token 并只重试资料读取', async () => {
  let profileAttempts = 0, successes = 0
  authResponses({
    '/auth/login': () => envelope({ access_token: personalToken }),
    '/users/me': () => ++profileAttempts === 1 ? envelope(null, 503, '服务暂时繁忙') : envelope(fixtureUser),
  })
  const state = form('login', () => successes++)
  await state.handleSubmit()
  assert.equal(useAuthStore().token, personalToken)
  assert.equal(state.needsProfile.value, true)
  assert.equal(state.password.value, '')
  assert.match(state.error.value, /已登录/)
  await state.handleSubmit()
  assert.equal(count('/auth/login'), 1)
  assert.equal(count('/users/me'), 2)
  assert.equal(successes, 1)
  assert.equal(state.needsProfile.value, false)
})

test('资料接口返回 401 时回到重新登录状态', async () => {
  authResponses({
    '/auth/login': () => envelope({ access_token: personalToken }),
    '/users/me': () => envelope(null, 401, '登录已过期'),
    '/auth/logout': () => new Response(null, { status: 204 }),
  })
  const state = form()
  await state.handleSubmit()
  assert.equal(state.needsProfile.value, false)
  assert.equal(useAuthStore().isLoggedIn, false)
  assert.match(state.error.value, /登录已过期/)
})

test('提交过程中重复点击不会再次登录或切换注册模式', async () => {
  let finish, started
  const pending = new Promise(resolve => { finish = resolve })
  const loginStarted = new Promise(resolve => { started = resolve })
  authResponses({
    '/auth/login': async () => { started(); await pending; return envelope({ access_token: personalToken }) },
    '/users/me': () => envelope(fixtureUser),
  })
  const state = form()
  const submitted = state.handleSubmit()
  await loginStarted
  state.switchMode('register')
  assert.equal(state.mode.value, 'login')
  await state.handleSubmit()
  assert.equal(count('/auth/login'), 1)
  finish()
  await submitted
})

test('注册失败不自动重放写入，密码错误仍展示业务提示', async () => {
  authResponses({
    '/auth/register': () => envelope(null, 503, '服务暂时繁忙'),
    '/auth/login': () => envelope(null, 401, '用户名或密码错误'),
  })
  const state = form('register')
  await state.handleSubmit()
  assert.equal(count('/auth/register'), 1)
  assert.equal(count('/auth/login'), 0)
  assert.equal(state.mode.value, 'register')
  state.switchMode('login')
  await state.handleSubmit()
  assert.equal(state.error.value, '用户名或密码错误')
})

test('无 JSON 错误信息的 500 展示可读提示并保留状态码', async () => {
  globalThis.fetch = async () => new Response('Internal Server Error', { status: 500 })
  await assert.rejects(apiRequest('/auth/login'), e => e.status === 500 && e.message === '服务暂时不可用，请稍后重试')
})


test('迟到的普通请求和 SSE 的 401 都不会登出新的登录态', async () => {
  const { subscribeStream } = await server.ssrLoadModule('/src/api/chat.ts')
  const auth = useAuthStore()
  for (const start of [() => apiRequest('/fixture'), () => subscribeStream(1, '0', {})]) {
    let finish
    globalThis.fetch = () => new Promise(resolve => { finish = resolve })
    auth.setToken('first')
    const pending = start()
    auth.setToken('second')
    finish(new Response('{}', { status: 401 }))
    await assert.rejects(pending)
    assert.equal(auth.token, 'second')
  }
})

test('提前 EOF 必须重连，终态 HTML 只需要发送一次', async () => {
  const { subscribeStream } = await server.ssrLoadModule('/src/api/chat.ts')
  const event = value => 'data: ' + JSON.stringify(value) + '\r\n\r\n'
  const token = event({ id: '1-0', type: 'delta', delta: '回答', turn_id: 'turn' })
  const seen = []
  const handlers = { onId: id => seen.push(id), onToken: text => seen.push(text),
    onDone: (_id, html) => seen.push(html) }
  globalThis.fetch = async () => new Response(token)
  await assert.rejects(subscribeStream(1, '0', handlers), /提前关闭/)
  globalThis.fetch = async () => new Response(event({ type: 'done', html: '<p>回答</p>', turn_id: 'turn' }))
  await subscribeStream(1, '1-0', handlers)
  assert.deepEqual(seen, ['1-0', '回答', '<p>回答</p>'])
})

test('A → B → A 的旧历史响应不能覆盖最新页面', async () => {
  const { useChatStore } = await server.ssrLoadModule('/src/stores/chat.ts')
  const { useChatStream } = await server.ssrLoadModule('/src/composables/useChatStream.ts')
  const pending = []
  globalThis.fetch = () => new Promise(resolve => pending.push(resolve))
  const flow = useChatStream()
  const a1 = flow.selectConversation(1)
  const b = flow.selectConversation(2)
  const a2 = flow.selectConversation(1)
  const history = content => envelope({ messages: [{ id: 1, role: 'user', content }], has_more: false })
  pending[2](history('最新 A')); await a2
  pending[1](history('旧 B')); await b
  pending[0](history('旧 A')); await a1
  assert.equal(useChatStore().currentConversationId, 1)
  assert.equal(useChatStore().messages[0].content, '最新 A')
})

test('恢复中的问题按数据库 ID 合并，允许相同文本的独立轮次', async () => {
  const { useChatStore } = await server.ssrLoadModule('/src/stores/chat.ts')
  const { useChatStream } = await server.ssrLoadModule('/src/composables/useChatStream.ts')
  const chat = useChatStore()
  chat.addGeneratingId(2)
  const history = [{ id: 7, role: 'user', content: '同一问题' }, { id: 8, role: 'assistant', content: '旧回答' },
    { id: 9, role: 'user', content: '同一问题' }]
  let questionCount
  globalThis.fetch = async url => {
    if (url.endsWith('/messages')) return envelope({ messages: [...history], has_more: false })
    if (url.includes('/stream')) {
      const events = [
        { type: 'meta', conversation_id: 2, user_message_id: 9, turn_id: 'turn', question: '同一问题' },
        { type: 'delta', delta: '新回答', turn_id: 'turn' },
        { type: 'done', turn_id: 'turn', html: '<p>新回答</p>' },
      ]
      return new Response(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''))
    }
    return url.endsWith('/read') ? new Response(null, { status: 204 }) : envelope([])
  }
  // 第一次取历史时仅有问题；完成时服务端已保存回答。
  const fetchHistory = globalThis.fetch
  let reads = 0
  globalThis.fetch = async url => {
    if (url.endsWith('/messages') && ++reads === 2) {
      questionCount = chat.messages.filter(m => m.role === 'user').length
      history.push({ id: 10, role: 'assistant', content: '新回答' })
    }
    return fetchHistory(url)
  }
  await useChatStream().selectConversation(2)
  assert.equal(questionCount, 2)
  assert.deepEqual(chat.messages.map(m => m.id), [7, 8, 9, 10])
})

test('状态刷新改动列表末行后仍使用服务端分页游标，重复页也能继续', async () => {
  const { useChatStore } = await server.ssrLoadModule('/src/stores/chat.ts')
  const { useChatStream } = await server.ssrLoadModule('/src/composables/useChatStream.ts')
  const row = id => ({ id, updated_at: '2026-12-01T12:00:00', generating: false })
  const page = top => Array.from({ length: 40 }, (_, i) => row(top - i))
  const pages = [page(100), page(60), [row(20)]]
  const queries = []
  globalThis.fetch = async url => {
    queries.push(new URL(url, 'http://test').searchParams)
    return envelope(pages.shift())
  }
  const flow = useChatStream()
  const chat = useChatStore()
  await flow.loadConversations()
  chat.conversations.at(-1).updated_at = '2026-12-02T12:00:00'
  chat.conversations.push(...page(60))
  await flow.loadMoreConversations()
  assert.equal(queries[1].get('before_id'), '61')
  assert.equal(queries[1].get('before_updated_at'), '2026-12-01T12:00:00')
  assert.equal(chat.hasMoreConversations, true)
  await flow.loadMoreConversations()
  assert.equal(queries[2].get('before_id'), '21')
  assert.equal(chat.conversations.at(-1).id, 20)
  assert.equal(chat.hasMoreConversations, false)
})

test('流式增量命中末尾回答，迟到的轮次只更新对应的助手消息', async () => {
  const { useChatStore } = await server.ssrLoadModule('/src/stores/chat.ts')
  const chat = useChatStore()
  chat.messages = ['a', 'b'].flatMap(turn_id => [
    { turn_id, role: 'user', content: '?' }, { turn_id, role: 'assistant', content: '' },
  ])
  for (const [turn, text] of [['b', 'B'], ['a', 'A'], ['missing', 'X'], [undefined, '!']]) {
    chat.appendToTurnMessage(turn, text)
  }
  assert.deepEqual(chat.messages.map(m => m.content), ['?', 'A', '?', 'B!'])
})
