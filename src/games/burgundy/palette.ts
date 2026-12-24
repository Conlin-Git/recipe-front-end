import type { Kind } from './data'
/** 板块与格子的水彩色，明暗主题共用。会拼进 SVG 属性，写 hex */
export const COLORS: Record<Kind, string> = { building: '#d6914e', ship: '#5b97b8', pasture: '#8dba60', cloister: '#8f6396', castle: '#b5413a', mine: '#8d837a' }
export const GOODS_COLOR = ['#9a3a55', '#2d6699', '#c2b6a4', '#e0a834', '#7d5433', '#4f8a5a'] as const
export const SEAT_COLOR = ['#d94a2b', '#2d6699', '#2d7353', '#c4821a'] as const
