/** 散场前碰过杯的局：记下是哪款游戏、几点打完的，票根册里对得上的那张盖一枚小戳。 */
import { isRecord, readBox, writeBox } from './localBox'

const KEY = 'fz_cheers', MAX = 60
/** 票根由服务端在收局那一刻记，和这边看到结果的时间差不了多少；放得太宽，紧挨着的上一局也会被盖上 */
const NEAR_MS = 45_000
interface Cheer { game: string; at: number }
const all = () => readBox(KEY, (v) => (Array.isArray(v) ? v : []).flatMap((o): Cheer[] => (isRecord(o) && typeof o.game === 'string' && typeof o.at === 'number' ? [{ game: o.game, at: o.at }] : [])))
export const keepCheer = (game: string, at: number) => writeBox(KEY, [{ game, at }, ...all().filter((c) => c.game !== game || Math.abs(c.at - at) > NEAR_MS)].slice(0, MAX))
export function cheeredAt(game: string, iso: string) { const t = new Date(iso).getTime(); return all().some((c) => c.game === game && Math.abs(c.at - t) < NEAR_MS) }
