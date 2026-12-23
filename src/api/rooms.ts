import { request } from './request'

export interface RoomPreview { code: string; kind: string; title: string; status: 'waiting' | 'playing' | 'finished'; hasPassword: boolean; host: string; seated: number; capacity: number }
export interface Unlocked { code: string; name: string; desc: string; icon: string }
export interface Achievement extends Unlocked { client: boolean; unlocked_at: string | null }

export const createRoom = (data: { kind: string; size: number; password?: string; options?: object }) => request<RoomPreview>('/rooms', { method: 'POST', body: JSON.stringify(data) })
export const listRooms = () => request<RoomPreview[]>('/rooms')
export const previewRoom = (code: string) => request<RoomPreview>(`/rooms/${encodeURIComponent(code)}`)
export const joinAsGuest = (code: string, nickname: string, password = '') => request<{ token: string; name: string; code: string }>(`/rooms/${encodeURIComponent(code)}/guest`, { method: 'POST', body: JSON.stringify({ nickname, password }) })
export const getRoomLog = (code: string) => request<{ seed: number; options: object; startedAt?: number; seats: never[]; log: Array<{ version: number; seat: number | null; action: unknown; rand: number; now: number }> }>(`/rooms/${code}/log`)

export const submitScore = (game: string, score: number, detail?: object) => request<{ best: number; record: boolean; unlocked: Unlocked[] }>('/games/scores', { method: 'POST', body: JSON.stringify({ game, score, detail }) })
export const getLeaderboard = (game: string, limit = 20) => request<Array<{ user_id: number; name: string; avatar: string | null; score: number; plays: number }>>(`/games/leaderboard/${game}?limit=${limit}`)
export const getStats = () => request<Array<{ game: string; mode: string; plays: number; wins: number; best: number }>>('/games/stats')
export const getAchievements = () => request<Achievement[]>('/games/achievements')
export const unlockAchievement = (code: string) => request<Unlocked[]>('/games/achievements', { method: 'POST', body: JSON.stringify({ code }) })
