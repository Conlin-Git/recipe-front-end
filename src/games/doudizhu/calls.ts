import type { GameEvent, Seat } from '../core/types'
import type { Combo } from './combos'
import type { DdzState } from './rules'
import type manifest from './calls.json'

export type CallId = keyof typeof manifest.phrases
export interface Call { id: CallId; pan: number }

/** 跟随演出队列，只消费公开事件。不要从手牌猜牌型，也不读尚未公开的加倍选择。 */
export function tableCalls(event: GameEvent, state: Pick<DdzState, 'options' | 'moves'>, me: Seat): Call[] {
  const at = (id: CallId, seat: Seat = event.seat): Call => ({ id, pan: seat == null || seat === me ? 0 : seat === (me + 1) % 3 ? 1 : -1 })
  switch (event.type) {
    case 'bid':
      if (event.rob) return [at(event.value ? 'rob' : 'decline')]
      if (!event.value) return [at('skip')]
      return [at(state.options.rob ? 'call' : (['bid1', 'bid2', 'bid3'] as const)[event.value - 1]!)]
    case 'stakes': {
      const all = event.doubled as boolean[]
      if (!Array.isArray(all) || all.length !== 3 || !all.every((v) => typeof v === 'boolean')) return []
      const decision = (seat: Seat) => at(all[seat] ? 'double' : 'hold', seat)
      // 一致时只说一次。否则从自己开始按出牌方向依次报，避免三家同时说话。
      return all.every((v) => v === all[me]) ? [decision(me)] : [me, (me + 1) % 3, (me + 2) % 3].map(decision)
    }
    case 'pass':
      return [at((['pass', 'pass2', 'pass3'] as const)[state.moves.length % 3]!)]
    case 'play': {
      const { kind, rank } = event.combo as Combo
      const id = kind === 'single' || kind === 'pair' ? (kind + rank) as CallId : kind
      const calls = [at(id)]
      if (event.left === 1 || event.left === 2) calls.push(at(event.left === 1 ? 'left1' : 'left2'))
      return calls
    }
    case 'spring': return [at(event.kind === 'anti' ? 'anti' : 'spring')]
    default: return []
  }
}
