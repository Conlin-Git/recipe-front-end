import { ApiError, reach, request } from './request'
import { useAuthStore } from '../stores/auth'

export type Tier = '冲' | '稳' | '保' | '不可达' | '偏低' | '数据不足'
export const MAIN_TIERS = ['冲', '稳', '保'] as const
export type MainTier = (typeof MAIN_TIERS)[number]

export interface GuidePayload {
  candidate_province: string
  school_provinces: string[]
  candidate_year: number
  reference_year: number
  track: string
  rank?: number
  score?: number
  batch: string
  keywords: string
  exclude_special: boolean
  limit: number
  history_years: number
  sort_by: 'smart'
}

export interface GroupLine {
  tier: Tier
  group_code?: string
  group_name?: string
  major_name?: string
  min_score?: number
  min_rank?: number
  rank_gap?: number
  plan_count?: number
  subject_requirements?: string
  tie_breaker?: string
  open_ended?: boolean
  flags?: string[]
}

export interface SchoolTagsInfo {
  is_985?: boolean
  is_211?: boolean
  is_double_first?: boolean
  ownership?: string
  category?: string
}

export interface SchoolRow extends SchoolTagsInfo {
  tier: Tier
  school_code?: string
  university_name: string
  school_province?: string
  city?: string
  min_score?: number
  min_rank?: number
  match_group?: GroupLine
  rank_gap?: number
  comparison_rank?: number
  comparison_mode?: 'rank' | 'score_only'
  group_tiers: Record<MainTier, number>
  plan_total?: number
  major_count: number
  data_quality?: string
  historical_years: number[]
  reason: string
  majors: GroupLine[]
}

export interface GuideResult {
  disclaimer: string
  data_status: 'ok' | 'insufficient'
  profile: {
    candidate_province: string
    track: string
    batch: string
    rank?: number
    score?: number
    resolved_rank?: number
    score_band_year?: number
    reference_year: number
    candidate_year: number
    exclude_special: boolean
    tolerance?: { rush_from: number; steady_to: number; safe_to: number; rush: number; steady: number; safe: number }
  }
  sources: Array<{ id: number; publisher: string; year: number; url: string | null }>
  warnings: string[]
  summary: { matched_count: number; tier_counts: Record<Tier, number>; returned_school_count: number; available_years: number[] }
  school_recommendations: SchoolRow[]
  rule_note: string
}

export interface CatalogItem extends SchoolTagsInfo {
  university_code: string
  school_code?: string | null
  university_name: string
  school_province?: string | null
  city?: string | null
  latest_year: number
  tracks: string[]
  years: number[]
  record_count: number
  min_score?: number | null
  top_score?: number | null
  min_rank?: number | null
}

export interface Options {
  provinces: string[]
  reference_years: number[]
  province_score_band_years: Record<string, number[]>
  province_tracks: Record<string, string[]>
  /** 只含有投档记录的科类；一条都没有的省是空数组，旧后端不给 */
  province_admission_tracks?: Record<string, string[]>
  province_reference_batches: Record<string, Record<string, string[]>>
  school_provinces: string[]
}

export type Band = [score: number, count: number, cumulative: number]
export interface BandYear { year: number; track: string; bands: Band[]; cutoffs: Array<{ label: string; score: number; type: string; batch: string }> }
export interface BandTable { province: string; track: string; years: BandYear[] }

export interface UniversityProfile extends Required<SchoolTagsInfo> { code: string; name: string; province: string; city: string; level: string; department: string }
export interface SchoolDetail {
  profile: UniversityProfile
  province: string
  track: string
  tracks: string[]
  groups: Array<GroupLine & { year: number; batch: string; data_quality: string; min_rank: number | null; min_score: number | null; plan_count: number | null }>
  trend: Array<{ year: number; min_score: number | null; max_score: number | null; min_rank: number | null; best_rank: number | null; plan: number | null; groups: number }>
  official_url: string
  disclaimer: string
}

export interface VolunteerItem {
  id: string
  school_code?: string | null
  university_name: string
  school_province?: string | null
  group_code: string
  group_name: string
  major_name: string
  tier: Tier
  min_score?: number | null
  min_rank?: number | null
  plan_count?: number | null
  subject_requirements?: string | null
  tags: string[]
  flags: string[]
  adjust: boolean
  note: string
}
export type VolunteerProfile = Partial<Record<'candidate_province' | 'track' | 'batch', string> & Record<'rank' | 'score' | 'reference_year' | 'candidate_year', number>>
export interface VolunteerList { id: number; title: string; profile: VolunteerProfile; items: VolunteerItem[]; revision: number; updated_at: string }
export type VolunteerDraft = Pick<VolunteerList, 'title' | 'profile' | 'items'> & { revision?: number }

export const getOptions = () => request<Options>('/gaokao/options')
export const getGuide = (payload: GuidePayload, signal?: AbortSignal) => request<GuideResult>('/gaokao/guide', { method: 'POST', body: JSON.stringify(payload), signal })
export const getCatalog = (payload: { admission_province: string; school_provinces: string[]; year?: number; track?: string; batch?: string; keywords: string; page: number; page_size: number }, signal?: AbortSignal) =>
  request<{ items: CatalogItem[]; total: number; page: number; page_size: number }>('/gaokao/catalog', { method: 'POST', body: JSON.stringify(payload), signal })
export const getBands = (province: string, track: string) => request<BandTable>(`/gaokao/bands?${new URLSearchParams({ province, track })}`)
export const searchSchools = (keyword: string) => request<UniversityProfile[]>(`/gaokao/schools?${new URLSearchParams({ keyword })}`)
export const getSchool = (code: string, province: string, track: string) => request<SchoolDetail>(`/gaokao/schools/${code}?${new URLSearchParams({ province, track })}`)
export const listVolunteers = () => request<VolunteerList[]>('/gaokao/volunteers')
export const createVolunteer = (draft: VolunteerDraft) => request<VolunteerList>('/gaokao/volunteers', { method: 'POST', body: JSON.stringify(draft) })
export const saveVolunteer = (id: number, draft: VolunteerDraft) => request<VolunteerList>(`/gaokao/volunteers/${id}`, { method: 'PUT', body: JSON.stringify(draft) })
export const deleteVolunteer = (id: number) => request<void>(`/gaokao/volunteers/${id}`, { method: 'DELETE' })

export async function downloadVolunteer(id: number, title: string) {
  const auth = useAuthStore(), { token, sessionVersion } = auth
  const resp = await reach(`/gaokao/volunteers/${id}/export`, { headers: { Authorization: `Bearer ${token}` } })
  if (resp.status === 401) auth.expire(token, sessionVersion)
  if (!resp.ok) {
    const body = await resp.json().catch(() => null) as { msg?: string } | null
    throw new ApiError(resp.status, body?.msg || '导出失败，请稍后重试')
  }
  saveBlob(await resp.blob(), `${title}.xlsx`)
}
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: url, download: filename.replace(/[\\/:*?"<>|]/g, '_') })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
