import { request } from './request'

/** 票根：本人打完的每一局联机，新的在前。players 是按座位排的全桌名字，含本人和 AI，早期的记录是空的；score 只对比分数的游戏有意义；at 不带时区，按本地时间看 */
export interface Ticket { id: number; game: string; won: boolean; score: number; players: string[]; mvp: boolean; at: string }
export function getTickets(before?: number, limit = 30) {
  const q = new URLSearchParams({ limit: String(limit) })
  if (before) q.set('before', String(before))
  return request<{ items: Ticket[]; more: boolean }>(`/games/tickets?${q}`)
}
