/** 聚餐决断器：每人投几个候选，转盘由服务端随机数决定落点，所有人看到同一次转动。 */
import type { GameEngine, Seat } from '../core/types'

export interface WheelOptions { per: number; drop: boolean }
export interface WheelItem { id: number; seat: Seat; text: string }
export interface WheelState { options: WheelOptions; seats: number; items: WheelItem[]; next: number; spin: { n: number; id: number; turns: number; offset: number } | null; history: string[] }
export type WheelAction = { type: 'add'; text: string } | { type: 'remove'; id: number } | { type: 'spin' }

export const MAX_ITEMS = 24
export const quota = (s: WheelState) => (s.seats === 1 ? 12 : s.options.per)

export const engine: GameEngine<WheelState, WheelAction, WheelOptions> = {
  defaultOptions: { per: 2, drop: false },
  init: (players, _seed, o) => ({ options: { per: Math.min(5, Math.max(1, Number(o.per) || 2)), drop: !!o.drop }, seats: players.length, items: [], next: 1, spin: null, history: [] }),
  active: () => [],
  validate(s, seat, a) {
    if (a?.type === 'add') {
      const text = typeof a.text === 'string' ? a.text.trim() : ''
      if (!text || text.length > 14) return '写 1–14 个字'
      if (s.items.some((i) => i.text === text)) return '转盘上已经有它了'
      if (s.items.length >= MAX_ITEMS) return '转盘放不下了'
      return s.items.filter((i) => i.seat === seat).length >= quota(s) ? `每人最多 ${quota(s)} 个` : null
    }
    if (a?.type === 'remove') return s.items.some((i) => i.id === a.id && (i.seat === seat || seat === 0)) ? null : '只能拿掉自己的选项'
    if (a?.type === 'spin') return s.items.length < 2 ? '至少要有两个选项' : null
    return '无法识别的操作'
  },
  reduce(s, seat, a, ctx) {
    if (a.type === 'add') return { state: { ...s, items: [...s.items, { id: s.next, seat, text: a.text.trim() }], next: s.next + 1 }, events: [{ type: 'add' }] }
    if (a.type === 'remove') return { state: { ...s, items: s.items.filter((i) => i.id !== a.id), spin: s.spin?.id === a.id ? null : s.spin }, events: [{ type: 'remove' }] }
    // 「抽中就拿掉」：在下一次转动前移除上次的结果，这样停下时转盘不会突然变样
    const pool = s.options.drop && s.spin && s.items.length > 2 ? s.items.filter((i) => i.id !== s.spin!.id) : s.items
    const hit = pool[ctx.rand % pool.length]!
    return {
      state: { ...s, items: pool, spin: { n: (s.spin?.n ?? 0) + 1, id: hit.id, turns: 5 + ((ctx.rand >>> 8) % 3), offset: 0.12 + (((ctx.rand >>> 12) % 1000) / 1000) * 0.76 }, history: [...s.history, hit.text].slice(-8) },
      events: [{ type: 'spin' }],
    }
  },
  result: () => null,
  ai: () => ({ type: 'spin' }),
}
