/** 聚餐决断器：每人投几个候选，转盘由服务端随机数决定落点，所有人看到同一次转动。 */
import { pick, rngFrom } from '../core/rng'
import type { GameEngine, Seat } from '../core/types'

/** hostSeat：房主坐几号，开局时由服务端写上 */
export interface WheelOptions { per: number; drop: boolean; hostSeat?: number; extVersion?: number; xEqualSeats?: boolean; xSkipLast?: boolean }
export interface WheelItem { id: number; seat: Seat; text: string }
/** host：能拿掉别人选项的座位，旧房间里没有，当成 0 号 */
export interface WheelState { options: WheelOptions; seats: number; host?: Seat; items: WheelItem[]; next: number; spin: { n: number; id: number; turns: number; offset: number; skipped?: number } | null; history: string[] }
export type WheelAction = { type: 'add'; text: string } | { type: 'remove'; id: number } | { type: 'spin' }

export const MAX_ITEMS = 24
export const quota = (s: WheelState) => (s.seats === 1 ? 12 : s.options.per)
export const hostOf = (s: WheelState): Seat => s.host ?? 0
/** 「抽中就拿掉」抽到最后，盘上只剩这一个 */
export const lastOne = (s: WheelState): WheelItem | null => (s.options.drop && s.items.length === 1 && s.history.length ? s.items[0]! : null)

export function nextPool(s: WheelState) {
  return (s.options.drop || s.options.xSkipLast) && s.spin ? s.items.filter(i => i.id !== s.spin!.id) : s.items
}
export function fractions(items: WheelItem[], equal?: boolean) {
  const seats = new Set(items.map(i => i.seat)).size
  return items.map(i => 1 / (equal ? seats * items.filter(j => j.seat === i.seat).length : items.length))
}
function choose(pool: WheelItem[], rand: number, equal?: boolean) {
  if (!equal) return pool[rand % pool.length]!
  const rng = rngFrom(rand)
  const seat = pick(rng, [...new Set(pool.map(i => i.seat))])
  return pick(rng, pool.filter(i => i.seat === seat))
}

export const engine: GameEngine<WheelState, WheelAction, WheelOptions> = {
  defaultOptions: { per: 2, drop: false },
  init: (players, _seed, o) => ({ options: { per: Math.min(5, Math.max(1, Number(o.per) || 2)), drop: !!o.drop,
    ...(o.extVersion === 1 && o.xEqualSeats === true && players.length >= 2 ? { xEqualSeats: true } : {}),
    ...(o.extVersion === 1 && o.xSkipLast === true && !o.drop ? { xSkipLast: true } : {}),
  }, seats: players.length, host: Number.isInteger(o.hostSeat) && o.hostSeat! >= 0 && o.hostSeat! < players.length ? o.hostSeat! : 0, items: [], next: 1, spin: null, history: [] }),
  active: () => [],
  validate(s, seat, a) {
    if (a?.type === 'add') {
      const text = typeof a.text === 'string' ? a.text.trim() : ''
      if (!text || text.length > 14) return '写 1–14 个字'
      if (s.items.some((i) => i.text === text)) return '转盘上已经有它了'
      if (s.items.length >= MAX_ITEMS) return '转盘放不下了'
      return s.items.filter((i) => i.seat === seat).length >= quota(s) ? `每人最多 ${quota(s)} 个` : null
    }
    if (a?.type === 'remove') return s.items.some((i) => i.id === a.id && (i.seat === seat || seat === hostOf(s))) ? null : '只能拿掉自己的选项'
    if (a?.type === 'spin') return s.items.length >= 2 ? null : lastOne(s) ? `只剩「${lastOne(s)!.text}」了，不用再转` : '至少要有两个选项'
    return '无法识别的操作'
  },
  reduce(s, seat, a, ctx) {
    if (a.type === 'add') return { state: { ...s, items: [...s.items, { id: s.next, seat, text: a.text.trim() }], next: s.next + 1 }, events: [{ type: 'add' }] }
    if (a.type === 'remove') return { state: { ...s, items: s.items.filter((i) => i.id !== a.id), spin: s.spin?.id === a.id ? null : s.spin }, events: [{ type: 'remove' }] }
    // 「抽中就拿掉」：在下一次转动前移除上次的结果，这样停下时转盘不会突然变样
    const pool = nextPool(s)
    // 拿掉以后只剩一个：不用转了，它就是最后一名
    if (s.options.drop && pool.length === 1) return { state: { ...s, items: pool, spin: null, history: [...s.history, pool[0]!.text].slice(-8) }, events: [{ type: 'last' }] }
    const hit = choose(pool, ctx.rand, s.options.xEqualSeats)
    const skipped = s.options.xSkipLast && s.spin ? { skipped: s.spin.id } : {}
    return {
      state: { ...s, items: s.options.drop ? pool : s.items, spin: { ...skipped, n: (s.spin?.n ?? 0) + 1, id: hit.id, turns: pool.length === 1 ? 0 : 5 + ((ctx.rand >>> 8) % 3), offset: 0.12 + (((ctx.rand >>> 12) % 1000) / 1000) * 0.76 }, history: [...s.history, hit.text].slice(-8) },
      events: [{ type: 'spin' }],
    }
  },
  result: () => null,
  ai: () => ({ type: 'spin' }),
}
