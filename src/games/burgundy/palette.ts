import type { Kind } from './data'
/** 板块与格子的拟物色，明暗主题共用 */
export const COLORS: Record<Kind, string> = { building: '#c67a3d', ship: '#2a7fb0', pasture: '#6d9f37', cloister: '#7d58ad', castle: '#a52f48', mine: '#687584' }
export const GOODS_COLOR = ['#8b2e52', '#3568ab', '#9fb0bd', '#d9a126', '#865530', '#4f8f49'] as const
export const SEAT_COLOR = ['#d1493f', '#2f74c9', '#2f9a63', '#c98a12'] as const
