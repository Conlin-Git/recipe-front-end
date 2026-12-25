/**
 * fetch 统一封装：baseURL、token 注入、统一错误格式。
 * 所有 api/*.ts 都走这里，组件不直接 fetch。
 */
import { useAuthStore, whoOf } from '../stores/auth'

const BASE_URL = '/api/v1'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * 最多等多久，按请求的性质分。查询可以放心重来，早点告诉用户；
 * 提交类的掐断了服务端也可能已经办完，多等一会儿，免得用户重试出两份。
 */
const QUERY_MS = 12_000, WRITE_MS = 30_000, UPLOAD_MS = 60_000
/** 要等大模型或后台任务的接口用这个：和 Nginx 的 60 秒读超时一致，服务端来得及回的都不会被掐断 */
export const SLOW_MS = 60_000

export interface RequestOptions extends RequestInit {
  /** 毫秒；不写就按请求的性质取默认值 */
  timeout?: number
}

/** 到点就中断，调用方自己传的 signal 照样有效。不用 AbortSignal.any，微信里不少内核还没有 */
function deadline(ms: number, signal?: AbortSignal | null) {
  const controller = new AbortController()
  const relay = () => controller.abort(signal!.reason)
  if (signal?.aborted) relay(); else signal?.addEventListener('abort', relay, { once: true })
  let late = false, due = Date.now() + ms
  let timer = setTimeout(function expire() {
    // 手机切到后台时计时器会停，回来才一起触发：这段时间不算数，重新给足
    if (Date.now() - due > 2_000) { due = Date.now() + ms; timer = setTimeout(expire, ms); return }
    late = true
    controller.abort()
  }, ms)
  return {
    signal: controller.signal,
    get late() { return late },
    clear() { clearTimeout(timer); signal?.removeEventListener('abort', relay) },
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { timeout, signal, ...init } = options
  const query = !init.method || init.method.toUpperCase() === 'GET'
  const limit = deadline(timeout ?? (init.body instanceof FormData ? UPLOAD_MS : query ? QUERY_MS : WRITE_MS), signal)
  try {
    return await send<T>(path, { ...init, signal: limit.signal }, () => limit.late)
  } catch (error) {
    throw limit.late ? new ApiError(408, '网络有点慢，请重试') : error
  } finally {
    limit.clear()
  }
}

/**
 * 发出去的那一下。断网时浏览器抛的是英文 TypeError，各家还不一样，换成一句看得懂的。
 * 故意不用 ApiError：语音、成绩盒子靠「不是 ApiError」认出是断网。主动取消的原样抛出。
 */
export const reach = (path: string, init: RequestInit) => fetch(`${BASE_URL}${path}`, init).catch((error: unknown) => {
  throw error instanceof TypeError ? new Error('网络断开了，请检查后重试', { cause: error }) : error
})

async function send<T>(path: string, options: RequestInit, late: () => boolean): Promise<T> {
  const auth = useAuthStore()
  const headers = new Headers(options.headers)
  // FormData 不能手动设 Content-Type——浏览器会自动带上 multipart boundary，写死会破坏上传
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  const { token, sessionVersion } = auth
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const resp = await reach(path, { ...options, headers })

  // 204 No Content
  if (resp.status === 204) return undefined as T
  // 标准封装：{code, data, msg}——code 0 正常，其他异常（HTTP 状态码保留语义）
  const body = await resp.json().catch((error) => { if (late()) throw error; return null })
  if (resp.status === 401) {
    // 带 token 的 401 = 登录过期（清登录态）；登录接口自身的 401（密码错误）
    // 没有 token，直接用后端 msg 提示，不误报「登录过期」
    auth.expire(token, sessionVersion)
    // 已经换成同一个人更新的那份了（在别的标签页重新登录过、改过密码）：401 说明这次没办，拿新的再发一次
    if (token && auth.token && auth.token !== token && auth.who === whoOf(token)) return send(path, options, late)
    throw new ApiError(401, body?.msg ?? '未登录或登录已过期')
  }
  if (!resp.ok) {
    throw new ApiError(resp.status, body?.msg || (resp.status >= 500
      ? '服务暂时不可用，请稍后重试'
      : `请求失败: ${resp.status}`))
  }
  if (body && typeof body === 'object' && 'code' in body) {
    if (body.code !== 0) {
      throw new ApiError(resp.status, body.msg || '请求失败')
    }
    return body.data as T
  }
  return body as T
}

export { BASE_URL }
