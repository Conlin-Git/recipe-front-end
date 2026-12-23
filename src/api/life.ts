import { request } from './request'

export interface TodayInfo { rooms: number; wordle_done: boolean; note: string }
export const getToday = () => request<TodayInfo>('/life/today')
