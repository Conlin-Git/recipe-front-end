/** 御神签：签诗固定，幸运桌游从真实目录里抽，幸运好菜由菜谱库给。 */
import { GAMES, type RoomKind } from '../../games/catalog'
import type { RecipeCard } from '../../api/life'

export const RANKS = ['大吉', '中吉', '小吉'] as const
export interface Fortune { day: string; rank: (typeof RANKS)[number]; poem: string; game: RoomKind; dish: Pick<RecipeCard, 'id' | 'title'> | null }

const POEMS: Record<Fortune['rank'], string[]> = {
  大吉: ['手气如虹，骰落生金；今夜宜呼朋引伴，莫负好菜。', '真假难辨，慧眼识人；开麦谈笑间，稳坐钓鱼台。', '满桌星火映酒盏，一子落定四座惊。'],
  中吉: ['缓步落子，奇兵制胜；暖锅配好茶，事事皆顺心。', '先失一手莫心急，灶上汤浓局自回。', '东风不必常借得，手中好牌留三分。'],
  小吉: ['林间飞羽，偶得佳音；闲来听雨声，一局解千愁。', '小胜不骄小负笑，碗底留香即是春。', '今日宜慢不宜争，剥颗花生看人生。'],
}
/** 藏在金箔底下的一句，按签本身算出来，同一支签总是同一句 */
const WHISPERS = ['今晚第一个打哈欠的人，负责关灯。', '把手机扣在桌上，手气会顺一点。', '下一局坐到你左边的人，会让你一步。', '冰箱第二层，有人给你留了好吃的。', '今天适合说一句「这次我来洗碗」。', '输了也别急着走，第三局才是你的。', '给很久没见的朋友发个房间码吧。', '今晚的汤，记得多喝一碗。', '方糖说它偷偷替你攒了一点运气。', '把窗开一条缝，好消息顺着风进来。']
export const whisperOf = (f: Pick<Fortune, 'day' | 'poem' | 'game'>) => WHISPERS[[...`${f.day}${f.poem}${f.game}`].reduce((n, c) => (Math.imul(n, 31) + c.codePointAt(0)!) >>> 0, 7) % WHISPERS.length]!

const pick = <T,>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)]!
const PLAYABLE = GAMES.filter((g) => g.board !== 'none')

export const today = (now = new Date()) => now.toLocaleDateString('sv')
export function draw(day: string, dish: Fortune['dish'], random: () => number = Math.random): Fortune {
  const r = random(), rank = r < 0.4 ? '大吉' : r < 0.75 ? '中吉' : '小吉'
  return { day, rank, poem: pick(POEMS[rank], random), game: pick(PLAYABLE, random).id, dish }
}

const KEY = 'fz_omikuji', LOG_KEY = 'fz_omikuji_log', MAX = 30
/** 当天抽过的签一直留着，明天自动作废 */
export function savedFortune(day: string): Fortune | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Fortune | null; return v?.day === day && RANKS.includes(v.rank) && GAMES.some((g) => g.id === v.game) ? v : null } catch { return null }
}
export function saveFortune(f: Fortune) {
  const past = pastFortunes(f.day)
  try { localStorage.setItem(KEY, JSON.stringify(f)) } catch { /* 下次重新抽 */ }
  try { localStorage.setItem(LOG_KEY, JSON.stringify([f, ...past].slice(0, MAX))) } catch { /* 抽屉里少一支，不影响抽签 */ }
}

const valid = (v: unknown): v is Fortune => { const f = v as Fortune | null; return !!f && typeof f.day === 'string' && typeof f.poem === 'string' && RANKS.includes(f.rank) && GAMES.some((g) => g.id === f.game) }
/** 抽过的签，新的在前，放在桌子的抽屉里。加上这份记录之前就抽好的今天那支也算进来 */
export function pastFortunes(day = today()): Fortune[] {
  let log: Fortune[] = []
  try { const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]'); if (Array.isArray(v)) log = v.filter(valid) } catch { /* 坏了就从头记 */ }
  const now = savedFortune(day)
  return (now && !log.some((f) => f.day === now.day) ? [now, ...log] : log).slice(0, MAX)
}
