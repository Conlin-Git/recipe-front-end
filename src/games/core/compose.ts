/** 一局一曲：把对局日志谱成一条八音盒纸带。单机用会话里的记录，联机用服务端的动作日志，两边格式相同。 */
import type { Tape } from '../../utils/keepsakes'
import type { GameModule } from './registry'
import { rebuild, type ReplayData } from './session'

/** 步数再多也只打这么多孔：再密就听不出一颗一颗的音，本机也存不下 */
export const MOST = 360
/** 关键一步标几个 */
const KEYS = 3

/** 玩家条上的分数：有的带单位（12 万、3/5），只有单位没变时前后才能比 */
function read(score: number | string): { n: number; unit: string } | null {
  if (typeof score === 'number') return Number.isFinite(score) ? { n: score, unit: '' } : null
  const found = /-?\d+(\.\d+)?/.exec(score)
  return found ? { n: Number(found[0]), unit: score.replace(found[0], '#') } : null
}
/** 分数跳得最大的三步，按步序号返回；没有分数的游戏一步也不标 */
export function turning(module: GameModule, data: ReplayData): Set<number> {
  const { score } = module.engine
  if (!score) return new Set()
  const table = rebuild(module, data).map((state) => data.players.map((p) => read(score(state, p.seat))))
  const jumps: Array<{ step: number; by: number }> = []
  for (let i = 1; i < table.length; i++) {
    const by = Math.max(...table[i]!.map((now, seat) => { const old = table[i - 1]![seat]; return now && old && now.unit === old.unit ? Math.abs(now.n - old.n) : 0 }))
    if (by > 0) jumps.push({ step: i - 1, by })
  }
  return new Set(jumps.sort((a, b) => b.by - a.by || b.step - a.step).slice(0, KEYS).map((j) => j.step))
}

/** id 相同就是同一局，重复保存只留一条 */
export function compose(id: string, game: string, module: GameModule, data: ReplayData): Tape {
  let keys = new Set<number>()
  // 标关键一步只是锦上添花，算不出来也要能听
  try { keys = turning(module, data) } catch (error) { console.warn('[tape]', error) }
  let last = 0
  const all = data.log.map((entry, i): Tape['notes'][number] => { last = Math.max(last, Math.round(entry.now - data.startedAt)); return [entry.seat, last, keys.has(i) ? 1 : 0] })
  const every = all.length / MOST
  const notes = every <= 1 ? all : all.filter(([, , key], i) => key || Math.floor(i / every) !== Math.floor((i - 1) / every))
  return { id, game, at: data.startedAt + last, names: data.players.map((p) => p.name), notes }
}
