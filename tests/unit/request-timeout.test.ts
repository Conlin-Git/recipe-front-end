// @vitest-environment jsdom
/** 请求超时：查询 12 秒、提交 30 秒、上传和大模型接口 60 秒；调用方自己的 signal 照样有效，流式订阅不受影响。 */
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startChat, subscribeStream } from '../../src/api/chat'
import { askClue, askSoup, getUndercoverWords } from '../../src/api/party'
import { ApiError, request } from '../../src/api/request'
import { uploadAvatar } from '../../src/api/user'
import { useAuthStore } from '../../src/stores/auth'

/** 一直不回应的服务器，只认 signal；和浏览器一样以 signal.reason 拒绝 */
const hang = () => vi.fn((_url: string, init: RequestInit = {}) => new Promise<Response>((_, no) => {
  const stop = () => no(init.signal!.reason)
  if (init.signal?.aborted) stop(); else init.signal?.addEventListener('abort', stop)
}))
/** 记下多久以后以什么结束；没结束就是 null */
function track(run: () => Promise<unknown>) {
  const started = Date.now(), seen = { ms: null as number | null, error: null as unknown }
  run().catch((error) => { seen.ms = Date.now() - started; seen.error = error })
  return seen
}
beforeEach(() => { vi.useFakeTimers(); setActivePinia(createPinia()); vi.stubGlobal('fetch', hang()) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

it('按请求的性质到点放弃，提示重试', async () => {
  const query = track(() => request('/rooms')), write = track(() => request('/life/notes', { method: 'POST', body: '{}' })), form = new FormData(), upload = track(() => request('/life/checkins', { method: 'POST', body: form }))
  await vi.advanceTimersByTimeAsync(70_000)
  expect([query.ms, write.ms, upload.ms]).toEqual([12_000, 30_000, 60_000])
  expect(query.error).toBeInstanceOf(ApiError)
  expect((query.error as ApiError).message).toBe('网络有点慢，请重试')
})
it('头像是原图直传，慢网也给足时间传完', async () => {
  const avatar = track(() => uploadAvatar(new File(['x'], 'a.png')))
  await vi.advanceTimersByTimeAsync(200_000)
  expect(avatar.ms).toBeNull()
})
it('大模型出题、判题和对话点火给足 60 秒，不掐断本来能成功的请求', async () => {
  const slow = [() => getUndercoverWords('', []), () => askSoup('1', '是人吗', false), () => startChat('你好', null)].map(track)
  await vi.advanceTimersByTimeAsync(59_000)
  expect(slow.map((s) => s.ms)).toEqual([null, null, null])
  await vi.advanceTimersByTimeAsync(2_000)
  expect(slow.map((s) => s.ms)).toEqual([60_000, 60_000, 60_000])
})
it('调用方自己的 signal 先到就按它的来，原因原样传出', async () => {
  const abort = new AbortController(), reason = new DOMException('不要了', 'AbortError')
  const mine = track(() => request('/gaokao/guide', { method: 'POST', signal: abort.signal }))
  await vi.advanceTimersByTimeAsync(1_000)
  abort.abort(reason)
  await vi.advanceTimersByTimeAsync(0)
  expect(mine).toEqual({ ms: 1_000, error: reason })
  // 进来时就已经取消
  const late = track(() => request('/rooms', { signal: abort.signal }))
  await vi.advanceTimersByTimeAsync(0)
  expect(late.error).toBe(reason)
})
it('传了 signal 的请求同样会超时', async () => {
  const seen = track(() => request('/rooms', { signal: new AbortController().signal }))
  await vi.advanceTimersByTimeAsync(12_000)
  expect((seen.error as ApiError).message).toBe('网络有点慢，请重试')
})
it('行动代号的队长仍是 4 秒就换本地 AI', async () => {
  const quick = new AbortController()
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => { setTimeout(() => quick.abort(new DOMException('到点', 'TimeoutError')), ms); return quick.signal })
  useAuthStore().setToken('t')
  const seen = track(() => askClue({ mine: ['猫'], theirs: [], neutral: [], used: [] }))
  await vi.advanceTimersByTimeAsync(4_000)
  expect(seen.ms).toBe(4_000)
  vi.restoreAllMocks()
})
it('响应头到了、正文卡住也算超时，不会当成空结果返回', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit) => ({ status: 200, ok: true, json: () => new Promise((_, no) => { init.signal!.addEventListener('abort', () => no(init.signal!.reason)) }) })))
  const seen = track(() => request('/rooms'))
  await vi.advanceTimersByTimeAsync(12_000)
  expect((seen.error as ApiError).message).toBe('网络有点慢，请重试')
})
it('切到后台时计时器停走，回来不会一睁眼就判超时', async () => {
  const seen = track(() => request('/rooms'))
  vi.setSystemTime(Date.now() + 60_000) // 系统时间走了一分钟，计时器没走
  await vi.advanceTimersByTimeAsync(12_000)
  expect(seen.ms).toBeNull()
  await vi.advanceTimersByTimeAsync(12_000)
  expect(seen.error).toBeInstanceOf(ApiError)
})
it('及时回来的请求不留计时器', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":0,"data":1}')))
  await expect(request('/rooms')).resolves.toBe(1)
  expect(vi.getTimerCount()).toBe(0)
})
it('流式订阅不设时限', async () => {
  const seen = track(() => subscribeStream(1, '0', { onToken() {}, onError() {} }))
  await vi.advanceTimersByTimeAsync(300_000)
  expect(seen.ms).toBeNull()
})
