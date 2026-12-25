/** 管理员接口：看举报、禁言、停用账号。普通用户调用一律 403。 */
import type { NoteArt, NoteColor, NoteDoodle, NoteVoice } from './life'
import { request } from './request'

interface ReportBase { id: number; times: number; last: string; created_at: string; author: string; author_id: number; /** 管理员自己发的：便条揭掉不进回收站 */ mine: boolean; text: string }
export interface NoteReport extends ReportBase { kind: 'note'; emoji: string; color: NoteColor; art: NoteArt | null; voice: NoteVoice | null; /** 在手账本第几页、贴了哪枚手绘贴纸；旧后端不给 */ page?: number; doodle?: NoteDoodle }
export interface CheckinReport extends ReportBase { kind: 'checkin'; dish: string; photo: string }
export type Report = NoteReport | CheckinReport
export interface Account { id: number; username: string; nickname: string | null; avatar_url: string | null; created_at: string; muted_until: string | null; banned: boolean; admin: boolean }

const post = <T>(path: string, body: object) => request<T>(`/admin${path}`, { method: 'POST', body: JSON.stringify(body) })
export const getReports = () => request<Report[]>('/admin/reports')
export const dismissReport = ({ kind, id }: Pick<Report, 'kind' | 'id'>) => post<void>('/reports/dismiss', { kind, id })
export const findAccounts = (keyword = '') => request<Account[]>(`/admin/users?q=${encodeURIComponent(keyword)}`)
/** 全部账号，新加入的在前；before 是上一页给的 next，next 为空就是到底了 */
export interface MemberPage { total: number; items: Account[]; next: number | null }
export const getMembers = (before?: number) => request<MemberPage>(`/admin/members${before ? `?before=${before}` : ''}`)
/** days 为 0 是解除禁言 */
export const muteAccount = (id: number, days: number) => post<Account>(`/users/${id}/mute`, { days })
export const banAccount = (id: number, on: boolean) => post<Account>(`/users/${id}/ban`, { on })
