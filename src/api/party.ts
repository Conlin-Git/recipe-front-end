/** 聚会游戏的主持接口。游客没有登录态，用房间凭证调用。 */
import { useAuthStore } from '../stores/auth'
import { request } from './request'

export interface SoupPuzzle { id: string; title: string; surface: string; level: string }
export type Verdict = 'yes' | 'no' | 'both' | 'irrelevant' | 'close' | 'solved' | 'invalid'

function guestToken() {
  if (useAuthStore().isLoggedIn) return ''
  const room = new URLSearchParams(location.search).get('room')?.toUpperCase()
  try { return room ? localStorage.getItem(`afu_guest_${room}`) ?? '' : '' } catch { return '' }
}
function call<T>(path: string, body?: object) {
  const guest = guestToken()
  return request<T>(`/party${path}`, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), ...(guest ? { headers: { Authorization: `Bearer ${guest}` } } : {}) })
}
export const getUndercoverWords = (theme: string, used: string[]) => call<{ civilian: string; undercover: string; source: string }>('/undercover/words', { theme, used })
export const listSoups = () => call<SoupPuzzle[]>('/soup')
export const generateSoup = (theme: string) => call<SoupPuzzle>('/soup/generate', { theme })
export const askSoup = (puzzleId: string, question: string, guess: boolean) => call<{ verdict: Verdict; label: string; note: string }>('/soup/ask', { puzzle_id: puzzleId, question, guess })
export const revealSoup = (puzzleId: string) => call<{ answer: string }>(`/soup/${encodeURIComponent(puzzleId)}/reveal`, {})
