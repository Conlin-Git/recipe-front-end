/** 桌底冷统计：拉灯、敲桌、盖章、撕票各多少次，最晚一次开桌是几点，还有刻在桌底的一句话。只记在这台设备上。 */
import { isRecord, readBox, writeBox } from './localBox'

const KEY = 'fz_under_desk'
export const NOTE_MAX = 36
const COUNTS = ['lamps', 'knocks', 'stamps', 'tears'] as const
export type Count = (typeof COUNTS)[number]
export type UnderDesk = Record<Count, number> & { /** 从早上六点算起的分钟数，越大越晚；没开过桌是 null */ latest: number | null; note: string }

export const underDesk = (): UnderDesk => readBox(KEY, (v) => {
  const o = isRecord(v) ? v : {}, n = (k: string) => Math.max(0, Math.floor(Number(o[k]) || 0))
  return { lamps: n('lamps'), knocks: n('knocks'), stamps: n('stamps'), tears: n('tears'), latest: typeof o.latest === 'number' && o.latest >= 0 && o.latest < 1440 ? o.latest : null, note: typeof o.note === 'string' ? o.note.slice(0, NOTE_MAX) : '' }
})
const save = (next: UnderDesk) => writeBox(KEY, next)
export function tally(key: Count) { const now = underDesk(); now[key]++; save(now) }
/** 刻一句话，返回刻成了没有 */
export const carve = (note: string) => save({ ...underDesk(), note: note.trim().slice(0, NOTE_MAX) })

const DAWN = 6 * 60
/** 开了一桌：凌晨两点比晚上十点更晚，所以一天从早上六点算起 */
export function satDown(at = new Date()) {
  const late = (at.getHours() * 60 + at.getMinutes() - DAWN + 1440) % 1440, now = underDesk()
  if (now.latest === null || late > now.latest) save({ ...now, latest: late })
}
export function clockOf(late: number) {
  const m = (late + DAWN) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** 救下和摔掉的杯子，由 CupPush.vue 记 */
export const cups = () => readBox('fz_cups', (v) => (isRecord(v) ? { saved: Number(v.saved) || 0, lost: Number(v.lost) || 0 } : { saved: 0, lost: 0 }))
