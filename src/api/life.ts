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
export interface Note { id: number; text: string; color: NoteColor; emoji: string; x: number; y: number; rotate: number; likes: number; liked: boolean; mine: boolean; author: string; avatar: string | null; created_at: string }
export const listNotes = () => request<{ admin: boolean; notes: Note[] }>('/life/notes')
export const createNote = (data: Pick<Note, 'text' | 'color' | 'emoji' | 'x' | 'y' | 'rotate'>) => request<{ id: number; unlocked: Unlocked[] }>('/life/notes', { method: 'POST', body: JSON.stringify(data) })
export const moveNote = (id: number, x: number, y: number) => request<void>(`/life/notes/${id}`, { method: 'PATCH', body: JSON.stringify({ x, y }) })
export const deleteNote = (id: number) => request<void>(`/life/notes/${id}`, { method: 'DELETE' })
export const likeNote = (id: number) => request<{ liked: boolean; likes: number }>(`/life/notes/${id}/like`, { method: 'POST' })
