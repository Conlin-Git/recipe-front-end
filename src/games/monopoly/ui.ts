/** 界面共用的配色、图标与版面几何。 */
import { Bike, Car, Cat, Crown, Rocket, Sailboat } from 'lucide-vue-next'
import type { Component } from 'vue'
import { lotAt } from './data'
import type { Bundle, MonopolyState } from './rules'

/** 座位配色与棋子图形；颜色之外再用图形区分，照顾色觉差异 */
export const SEAT_COLORS = ['#d3423a', '#2c6bd1', '#23935a', '#d98a10', '#8649cf', '#12909c'] as const
export const TOKENS: Component[] = [Car, Sailboat, Rocket, Cat, Crown, Bike]
export const GROUP_COLORS = ['#8a5a3b', '#7cc4e4', '#d6569f', '#ec8527', '#d8372f', '#ecc522', '#279a56', '#2951b3', '#3c414c', '#7e8a9b'] as const
/** 浅色色带上用深色字 */
export const GROUP_INK = ['#fff', '#12303d', '#fff', '#2e1600', '#fff', '#332900', '#fff', '#fff', '#fff', '#fff'] as const

export const BOARD_SIZE = 1000, CORNER = 130, CELL = (BOARD_SIZE - CORNER * 2) / 9
export type Side = 'bottom' | 'left' | 'top' | 'right' | 'corner'
export interface Rect { x: number; y: number; w: number; h: number; side: Side }
/** 起点在右下角，顺时针前进 */
export function rectOf(at: number): Rect {
  const row = Math.floor(at / 10), i = at % 10, far = BOARD_SIZE - CORNER
  if (!i) return { x: row === 0 || row === 3 ? far : 0, y: row < 2 ? far : 0, w: CORNER, h: CORNER, side: 'corner' }
  const near = CORNER + (i - 1) * CELL, back = far - i * CELL
  if (row === 0) return { x: back, y: far, w: CELL, h: CORNER, side: 'bottom' }
  if (row === 1) return { x: 0, y: back, w: CORNER, h: CELL, side: 'left' }
  if (row === 2) return { x: near, y: 0, w: CELL, h: CORNER, side: 'top' }
  return { x: far, y: near, w: CORNER, h: CELL, side: 'right' }
}

export const money = (n: number) => `¥${n}`
export const levelText = (n: number) => (n === 5 ? '酒店' : n ? `${n} 栋房` : '空地')
export const fill = (text: string, names: string[]) => text.replace(/@(\d)/g, (_, seat: string) => names[Number(seat)] ?? '')
export function bundleText(b: Bundle): string {
  return [...b.lots.map((at) => lotAt(at).name), ...(b.cash ? [money(b.cash)] : []), ...(b.pardons ? [`出狱卡 ×${b.pardons}`] : [])].join('、')
}
export const emptyBundle = (): Bundle => ({ lots: [], cash: 0, pardons: 0 })
export type { MonopolyState }
