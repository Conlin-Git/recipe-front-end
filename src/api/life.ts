import type { Unlocked } from './rooms'
import { request } from './request'

export interface TodayInfo { rooms: number; wordle_done: boolean; note: string }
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
export const guessWordle = (guess: string) => request<WordleState>('/life/wordle', { method: 'POST', body: JSON.stringify({ guess }) })

export type NoteColor = 'yellow' | 'pink' | 'blue' | 'green' | 'purple' | 'orange'
export interface Note { id: number; text: string; color: NoteColor; emoji: string; x: number; y: number; rotate: number; likes: number; liked: boolean; mine: boolean; author: string; /** 只有管理员能拿到，昵称重名时用来区分作者 */ author_id?: number; avatar: string | null; created_at: string }
export const listNotes = () => request<{ admin: boolean; notes: Note[] }>('/life/notes')
/** 首页冰箱门上的便条：近一周获赞多的在前 */
export type FeaturedNote = Pick<Note, 'id' | 'text' | 'color' | 'emoji' | 'rotate' | 'likes' | 'liked' | 'author' | 'created_at'>
export const getFeaturedNotes = (limit = 16) => request<{ total: number; notes: FeaturedNote[] }>(`/life/notes/featured?limit=${limit}`)
export const createNote = (data: Pick<Note, 'text' | 'color' | 'emoji' | 'x' | 'y' | 'rotate'>) => request<{ id: number; unlocked: Unlocked[] }>('/life/notes', { method: 'POST', body: JSON.stringify(data) })
export const moveNote = (id: number, x: number, y: number) => request<void>(`/life/notes/${id}`, { method: 'PATCH', body: JSON.stringify({ x, y }) })
export const deleteNote = (id: number) => request<void>(`/life/notes/${id}`, { method: 'DELETE' })
export const likeNote = (id: number) => request<{ liked: boolean; likes: number }>(`/life/notes/${id}/like`, { method: 'POST' })

/** 以下仅管理员可用。ids 一次最多 200 个，返回的是真正处理了的那些 */
export interface TrashNote extends Pick<Note, 'id' | 'text' | 'color' | 'emoji' | 'author' | 'created_at'> { deleted_at: string; deleted_by: string }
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
