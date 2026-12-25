import type { Unlocked } from './rooms'
import { request } from './request'

export interface TodayInfo { rooms: number; wordle_done: boolean; note: string; /** 近七天的打卡条数 */ checkins_week?: number; /** 站里一共有多少个账号；旧后端不给 */ members?: number; /** 是不是管理员：能不能点开看名单 */ admin?: boolean }
export const getToday = () => request<TodayInfo>('/life/today')

export interface RecipeCard { id: number; title: string; category: string; costtime: string; difficulty: string; thumb: string; favnum: number }
export interface RecipeDetail extends RecipeCard {
  description: string
  tip: string
  ingredients: Array<{ name: string; amount: string; staple: boolean }>
  steps: Array<{ text: string; image: string }>
}
export const getRecipe = (id: number) => request<RecipeDetail>(`/life/recipes/${id}`)
export const suggestIngredients = (keyword = '') => request<string[]>(`/life/ingredients?keyword=${encodeURIComponent(keyword)}`)

export interface FridgeResult { full: Array<RecipeCard & { hit: number }>; almost: Array<RecipeCard & { hit: number; missing: string }>; unknown: string[] }
export const searchFridge = (ingredients: string[]) => request<FridgeResult>('/life/fridge', { method: 'POST', body: JSON.stringify({ ingredients }) })

export interface SlotResult extends RecipeDetail { reels: [string, string, string] }
export const pullSlot = (taste: string, time: string, exclude: number[]) => request<SlotResult>('/life/slot', { method: 'POST', body: JSON.stringify({ taste, time, exclude }) })

export interface WordleState {
  date: string
  max: number
  length: number
  status: 'playing' | 'won' | 'lost'
  ingredients: string[]
  more: number
  hints: Array<{ label: string; value: string }>
  guesses: Array<{ text: string; marks: string }>
  answer: RecipeDetail | null
  next_at: number
  unlocked?: Unlocked[]
}
export const getWordle = () => request<WordleState>('/life/wordle')
/** 带上是哪天的题：过了零点还拿着昨天的来猜，服务端回 409，不算次数 */
export const guessWordle = (guess: string, date: string) => request<WordleState>('/life/wordle', { method: 'POST', body: JSON.stringify({ guess, date }) })

export type NoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'purple' | 'orange'
export type NotePaper = 'grid' | 'kraft' | 'stamp' | 'ticket' | 'polaroid'
export type NoteTape = 'white' | 'plaid' | 'sakura' | 'clip'
export type NoteDoodle = '' | 'ramen' | 'egg' | 'melon' | 'dice' | 'gem' | 'crown' | 'lamp' | 'tea' | 'book' | 'sakura' | 'ginkgo' | 'snow'
/** 像素手账贴纸：每格一个字符，见 components/life/pixelNote.ts */
export interface NoteArt { size: number; palette: string; cells: string }
/** 留声便条：wave 是 24 段 0–9 的响度 */
export interface NoteVoice { url: string; ms: number; wave: string }
export interface Note {
  id: number
  text: string
  color: NoteColor
  emoji: string
  page?: number
  paper?: NotePaper
  tape?: NoteTape
  doodle?: NoteDoodle
  x: number
  y: number
  rotate: number
  likes: number
  liked: boolean
  mine: boolean
  author: string
  art?: NoteArt | null
  voice?: NoteVoice | null
  /** 只有管理员能拿到，昵称重名时用来区分作者 */
  author_id?: number
  avatar: string | null
  created_at: string
}
export interface NoteWall { admin: boolean; notes: Note[]; /** 旧后端不给 */ version?: string }
/** 带上手里那份的版本号，手账本没变时只回一句没变。给了 pages 就只取从 from 起的 span 页，不给就是整本 */
export function listNotes(version = '', pages?: { from: number; span: number }) {
  const query = [version && `v=${encodeURIComponent(version)}`, pages && `page=${pages.from}&span=${pages.span}`].filter(Boolean).join('&')
  return request<NoteWall | { unchanged: true; version: string }>(`/life/notes${query && `?${query}`}`)
}
/** 目录：有便条的页各几张；latest 是最近有新留言的那一页，整本都空时没有 */
export const getNotePages = () => request<{ total_pages: number; latest: number | null; counts: Record<string, number> }>('/life/notes/pages')
/** 首页手账条上的便条：近一周获赞多的在前 */
export type FeaturedNote = Pick<Note, 'id' | 'text' | 'color' | 'emoji' | 'page' | 'paper' | 'tape' | 'doodle' | 'rotate' | 'likes' | 'liked' | 'author' | 'created_at' | 'art' | 'voice'> & { mine?: boolean }
export const getFeaturedNotes = (limit = 16) => request<{ total: number; notes: FeaturedNote[] }>(`/life/notes/featured?limit=${limit}`)
export type NoteDraft = Pick<Note, 'text' | 'color' | 'emoji' | 'x' | 'y' | 'rotate'> & { page?: number; paper?: NotePaper; tape?: NoteTape; doodle?: NoteDoodle }
export const createNote = (data: NoteDraft & { art?: NoteArt }) => request<{ id: number; unlocked: Unlocked[] }>('/life/notes', { method: 'POST', body: JSON.stringify(data) })
export function createVoiceNote(data: NoteDraft, audio: Blob) {
  const form = new FormData()
  for (const [k, v] of Object.entries(data)) form.append(k, String(v))
  form.append('audio', audio, 'note.wav')
  return request<{ id: number; unlocked: Unlocked[] }>('/life/notes/voice', { method: 'POST', body: form })
}
export const moveNote = (id: number, x: number, y: number, page?: number) => request<void>(`/life/notes/${id}`, { method: 'PATCH', body: JSON.stringify(page === undefined ? { x, y } : { x, y, page }) })
export const deleteNote = (id: number) => request<void>(`/life/notes/${id}`, { method: 'DELETE' })
export const likeNote = (id: number) => request<{ liked: boolean; likes: number }>(`/life/notes/${id}/like`, { method: 'POST' })

export const reportNote = (id: number) => request<void>(`/life/notes/${id}/report`, { method: 'POST' })

/** 以下仅管理员可用。ids 一次最多 200 个，返回的是真正处理了的那些 */
export interface TrashNote extends Pick<Note, 'id' | 'text' | 'color' | 'emoji' | 'author' | 'created_at'> { deleted_at: string; deleted_by: string; /** 没写字的便条附了什么；旧后端不给 */ kind?: 'voice' | 'art' | ''; /** 同上 */ page?: number; doodle?: NoteDoodle }
export const batchDeleteNotes = (ids: number[], hard = false) => request<{ deleted: number; ids: number[] }>('/life/notes/batch-delete', { method: 'POST', body: JSON.stringify({ ids, hard }) })
export const batchRestoreNotes = (ids: number[]) => request<{ restored: number; ids: number[] }>('/life/notes/batch-restore', { method: 'POST', body: JSON.stringify({ ids }) })
export const getNoteTrash = () => request<{ days: number; total: number; notes: TrashNote[] }>('/life/notes/trash')

export interface Checkin { id: number; recipe_id: number | null; recipe_name: string; photo: string; photo_w: number; photo_h: number; rating: number; note: string; likes: number; liked: boolean; mine: boolean; author: string; avatar: string | null; created_at: string }
export interface CheckinPage { admin: boolean; next: number | null; items: Checkin[]; summary?: { count: number; rating: number | null } }
export function listCheckins(query: { before?: number | null; limit?: number; recipeId?: number; mine?: boolean } = {}) {
  const q = new URLSearchParams()
  if (query.before) q.set('before', String(query.before))
  if (query.limit) q.set('limit', String(query.limit))
  if (query.recipeId) q.set('recipe_id', String(query.recipeId))
  if (query.mine) q.set('mine', 'true')
  return request<CheckinPage>(`/life/checkins?${q}`)
}
export function createCheckin(data: { recipeId?: number | null; recipeName: string; rating: number; note: string; photo?: Blob | null }) {
  const form = new FormData()
  if (data.recipeId) form.append('recipe_id', String(data.recipeId))
  form.append('recipe_name', data.recipeName)
  form.append('rating', String(data.rating))
  form.append('note', data.note)
  if (data.photo) form.append('photo', data.photo, `photo.${data.photo.type.split('/')[1] ?? 'webp'}`)
  return request<Checkin>('/life/checkins', { method: 'POST', body: form })
}
export const deleteCheckin = (id: number) => request<void>(`/life/checkins/${id}`, { method: 'DELETE' })
export const likeCheckin = (id: number) => request<{ liked: boolean; likes: number }>(`/life/checkins/${id}/like`, { method: 'POST' })

export const reportCheckin = (id: number) => request<void>(`/life/checkins/${id}/report`, { method: 'POST' })

// ---- 桌灵方糖：全站共喂一只 ----
export type Snack = 'dango' | 'berry' | 'fish' | 'cookie' | 'cupcake'
/** free 是自己今天还剩几份零食，food 是大家做菜、赢局攒下的公共口粮 */
export interface MascotState { level: number; feeds: number; progress: number; need: number; free: number; food: number }
export const getMascot = () => request<MascotState>('/life/mascot')
export const feedMascot = (snack: Snack) => request<MascotState & { leveled: boolean }>('/life/mascot/feed', { method: 'POST', body: JSON.stringify({ snack }) })

// ---- 亲友手账刊 ----
export interface Zine {
  issue: string
  kind: 'month' | 'year'
  since: string
  totals: { checkins: number; notes: number; plays: number }
  photos: Array<{ photo: string; w: number; h: number; dish: string; rating: number; note: string; likes: number; author: string }>
  notes: Array<Pick<Note, 'id' | 'text' | 'color' | 'emoji' | 'likes' | 'author'> & { art: NoteArt | null; /** 旧后端、早先排好的几期没有 */ doodle?: NoteDoodle }>
  players: Array<{ name: string; avatar: string | null; plays: number; wins: number }>
  games: Array<{ game: string; plays: number }>
  chef: { name: string; avatar: string | null; times: number } | null
  records: Array<{ game: string; score: number; unit: string; name: string; avatar: string | null; at: string }>
}
export const listZines = () => request<string[]>('/life/zines')
export const getZine = (issue: string) => request<Zine>(`/life/zines/${issue}`)
