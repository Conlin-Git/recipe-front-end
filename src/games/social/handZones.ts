/**
 * 「看得见对面的手」的规矩：哪些游戏、哪些区域算全公开，房规怎么读。
 *
 * 只有这里点名的区域才会发、才会收，别处就算误加了标记也不算数。
 * 有同时暗选的游戏一律不进这张表；自己的手牌、个人板块也不许进。
 */
import type { RoomKind } from '../catalog'

/** 界面里用 data-open-zone="区域名" 标出来。不叫 data-hand：好几款游戏已经用它标自己的手牌 */
const ZONES: Partial<Record<RoomKind, RegExp>> = {
  splendor: /^(card-[0-2]-[0-3]|gem-[0-5])$/,
  azul: /^(plate-\d|center)$/,
  catan: /^board$/,
  gomoku: /^board$/,
  xiangqi: /^board$/,
  ticket: /^(map|car-[0-4])$/,
}
export const hasHands = (kind: string) => kind in ZONES
export const isOpenZone = (kind: string, zone: unknown): zone is string => typeof zone === 'string' && !!ZONES[kind as RoomKind]?.test(zone)

/** 车票之旅的地图上随手比划就是在规划路线：只在轮到自己时才发 */
export const ownTurnOnly = (kind: string) => kind === 'ticket'

/** 房规开关，和规则无关。以前开的房间没有这个键，按默认算开 */
export const handsOn = (options?: Record<string, unknown> | null) => options?.hands !== false
/** 传给引擎之前拿掉它：引擎只该看到规则选项。德州扑克自己有个数字的 hands（打几手），那个要留着 */
export function rulesOnly<T extends object>(options: T): T {
  if (typeof (options as { hands?: unknown }).hands !== 'boolean') return options
  const { hands: _hands, ...rules } = options as T & { hands: unknown }
  return rules as unknown as T
}
