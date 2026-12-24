/** 聚会游戏的主持接口。游客没有登录态，用房间凭证调用。 */
import { useAuthStore } from '../stores/auth'
import { request, SLOW_MS, type RequestOptions } from './request'

export interface SoupPuzzle { id: string; title: string; surface: string; level: string }
export type Verdict = 'yes' | 'no' | 'both' | 'irrelevant' | 'close' | 'solved' | 'invalid'

function guestToken() {
  if (useAuthStore().isLoggedIn) return ''
  const room = new URLSearchParams(location.search).get('room')?.toUpperCase()
  try { return room ? localStorage.getItem(`afu_guest_${room}`) ?? '' : '' } catch { return '' }
}
function call<T>(path: string, body?: object, init: RequestOptions = {}) {
  const guest = guestToken()
  // 服务端每次问大模型最多等 20 秒，高峰还要排队
  return request<T>(`/party${path}`, { timeout: body ? SLOW_MS : undefined, ...init, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), ...(guest ? { headers: { Authorization: `Bearer ${guest}` } } : {}) })
}
/** 行动代号的大模型队长与队员，最多等 4 秒。既没登录也没有房间凭证（如未登录单机）时必然 401，直接抛错交给本地 AI。 */
function codenames<T>(path: string, body: object) {
  if (!useAuthStore().isLoggedIn && !guestToken()) throw new Error('未登录')
  return call<T>(`/codenames/${path}`, body, { signal: AbortSignal.timeout(4_000) })
}
export const askClue = (body: { mine: string[]; theirs: string[]; neutral: string[]; assassin?: string; used: string[] }) => codenames<{ clue: string; count: number }>('clue', body)
export const askGuess = (body: { clue: string; count: number; words: string[] }) => codenames<{ guesses: string[] }>('guess', body)
export const getUndercoverWords = (theme: string, used: string[]) => call<{ civilian: string; undercover: string; source: string }>('/undercover/words', { theme, used })
export const listSoups = () => call<SoupPuzzle[]>('/soup')
export const generateSoup = (theme: string) => call<SoupPuzzle>('/soup/generate', { theme })
export const askSoup = (puzzleId: string, question: string, guess: boolean) => call<{ verdict: Verdict; label: string; note: string }>('/soup/ask', { puzzle_id: puzzleId, question, guess })
export const revealSoup = (puzzleId: string) => call<{ answer: string }>(`/soup/${encodeURIComponent(puzzleId)}/reveal`, {})
