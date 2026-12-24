/** 界面共用的配色、图标与版面几何。 */
import { Car, Cat, Crown, HatGlasses, Rocket, Sailboat } from 'lucide-vue-next'
import type { Component } from 'vue'
import { BOARD, lotAt, type Effect } from './data'
import { takeoverFee, type Bundle, type MonopolyState } from './rules'

/** 座位配色与棋子图形；颜色之外再用图形区分，照顾色觉差异 */
export const SEAT_COLORS = ['#d94a2b', '#2d6699', '#2d7353', '#c4821a', '#8a5a7c', '#4a9a94'] as const
export const TOKENS: Component[] = [Car, Sailboat, Rocket, Cat, Crown, HatGlasses]
export const GROUP_COLORS = ['#8a5f3f', '#94c4dc', '#e27a9a', '#e08a35', '#cb3a22', '#efcb52', '#37855d', '#28568c', '#40362e', '#a3917a'] as const
/** 浅色色带上用深色字 */
export const GROUP_INK = ['#fffdf7', '#1d3440', '#fffdf7', '#2e1600', '#fffdf7', '#332900', '#fffdf7', '#fffdf7', '#fffdf7', '#fffdf7'] as const

/** 机会、命运两副牌的背面底色 */
export const DECK_BACKS = ['#c96a1c', '#2d6699'] as const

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
/** 交易里有抵押地时，写明谁要付多少利息；没有则为空 */
export function feeText(s: MonopolyState, from: string, to: string, give: Bundle, want: Bundle): string {
  const fees = [[from, takeoverFee(s, want.lots)], [to, takeoverFee(s, give.lots)]].filter(([, fee]) => fee)
  return fees.length ? `接手抵押地要付利息：${fees.map(([who, fee]) => `${who} ${money(Number(fee))}`).join('，')}` : ''
}
/** 机会、命运卡的一句话标题 */
export function effectTitle(e: Effect): string {
  switch (e.do) {
    case 'goto': return `前往${BOARD[e.at]!.name}`
    case 'back': return `后退 ${e.steps} 步`
    case 'station': return '去最近的车站'
    case 'utility': return '去最近的公用事业'
    case 'jail': return '直接进监狱'
    case 'free': return '得到一张出狱卡'
    case 'cash': return e.amount > 0 ? `收入 ${money(e.amount)}` : `支出 ${money(-e.amount)}`
    case 'each': return e.amount > 0 ? `每人给你 ${money(e.amount)}` : `给每人 ${money(-e.amount)}`
    case 'repair': return '房屋维修费'
  }
}
export const emptyBundle = (): Bundle => ({ lots: [], cash: 0, pardons: 0 })
export type { MonopolyState }
