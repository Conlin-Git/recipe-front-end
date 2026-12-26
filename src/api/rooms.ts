import { request } from './request'

export interface RoomPreview { code: string; kind: string; title: string; status: 'waiting' | 'playing' | 'finished'; hasPassword: boolean; host: string; seated: number; capacity: number }
export interface Unlocked { code: string; name: string; desc: string; icon: string }
export interface Achievement extends Unlocked { client: boolean; unlocked_at: string | null }

export const createRoom = (data: { kind: string; size: number; password?: string; options?: object }) => request<RoomPreview>('/rooms', { method: 'POST', body: JSON.stringify(data) })
export const listRooms = () => request<RoomPreview[]>('/rooms')
export const previewRoom = (code: string) => request<RoomPreview>(`/rooms/${encodeURIComponent(code)}`)
export const joinAsGuest = (code: string, nickname: string, password = '') => request<{ token: string; name: string; code: string }>(`/rooms/${encodeURIComponent(code)}/guest`, { method: 'POST', body: JSON.stringify({ nickname, password }) })
/** 房内语音凭证。游客没有登录态，所以由调用方把进房用的那份凭证传进来 */
export const getVoiceToken = (code: string, token: string) => request<{ url: string; token: string }>(`/rooms/${encodeURIComponent(code)}/voice-token`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
/** 游客没有登录态，把进房用的那份凭证传进来。start：开局那一刻每个座位是真人还是 AI，旧后端不给 */
export const getRoomLog = (code: string, token = '') => request<{ seed: number; options: object; startedAt?: number; seats: never[]; start?: Array<{ kind: 'human' | 'ai' }>; log: Array<{ version: number; seat: number | null; action: unknown; rand: number; now: number }> }>(`/rooms/${code}/log`, token ? { headers: { Authorization: `Bearer ${token}` } } : {})

/** id 是这一局的编号，交几次都只记一次。平时走 utils/scoreBox，没交成会自动补交 */
export const submitScore = (game: string, score: number, detail?: object, won = false, id?: string, proof?: object) => request<{ best: number; record: boolean; ranked?: boolean; unlocked: Unlocked[] }>('/games/scores', { method: 'POST', body: JSON.stringify({ game, score, won, detail, id, proof }) })

/** 比最高分、比最低分、比胜场 */
export type BoardMetric = 'high_score' | 'low_score' | 'wins'
/** 联机榜只算至少两位真人的局；单人榜是单机和对 AI 的成绩 */
export type BoardMode = 'online' | 'solo'
export interface BoardRow { rank: number; user_id: number; name: string; avatar: string | null; score: number; wins: number; plays: number; rate: number; best_at: string }
export interface Leaderboard {
  game: string; metric: BoardMetric; unit: string; mode: BoardMode; modes: BoardMode[]; period: 'all' | 'month'; total_players: number; items: BoardRow[]
  /** 没上榜时为空；fresh 表示最好成绩是刚刚打出来的 */
  me: { rank: number; score: number; wins: number; plays: number; rate: number; fresh: boolean; gap_to_top: number; gap_to_prev: number } | null
}
export interface Champion { metric: BoardMetric; unit: string; score: number; name: string; avatar: string | null }
/** 不指定 mode 时由服务端按游戏默认：桌游看联机榜，跳一跳、打字、方块看单人榜 */
export const getLeaderboard = (game: string, { mode, period = 'all', limit = 20 }: { mode?: BoardMode; period?: 'all' | 'month'; limit?: number } = {}) => request<Leaderboard>(`/games/leaderboard/${game}?${new URLSearchParams({ period, limit: String(limit), ...(mode ? { mode } : {}) })}`)
export const getBoardOverview = () => request<Record<string, Champion>>('/games/leaderboard-overview')
export const getStats = () => request<Array<{ game: string; mode: string; plays: number; wins: number; best: number }>>('/games/stats')
export const getAchievements = () => request<Achievement[]>('/games/achievements')
export const unlockAchievement = (code: string) => request<Unlocked[]>('/games/achievements', { method: 'POST', body: JSON.stringify({ code }) })

export interface FriendStats { user_id: number; name: string; avatar: string | null; plays: number; wins: number; rate: number; mvp: number; streak: number; kinds: number; night: number; games: Array<{ game: string; plays: number }>; title: { name: string; desc: string } | null }
export interface FriendBoard { period: 'month' | 'all'; label: string; players: FriendStats[]; records: Array<{ game: string; score: number; user_id: number; name: string; avatar: string | null }> }
export const getFriendBoard = (period: 'month' | 'all') => request<FriendBoard>(`/games/stats/summary?period=${period}`)
