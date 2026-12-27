import type { GameEngine } from '../core/types'
import { ai } from './ai'
import { init, reduce, scoreOf, turnOf, validate, type PwAction, type PwState } from './rules'

export type { PwAction, PwState } from './rules'

export const engine: GameEngine<PwState, PwAction> = {
  defaultOptions: {},
  init: (_players, seed, options) => init(seed, options),
  active: (s) => { const turn = turnOf(s); return turn === null ? [] : [turn] },
  validate,
  reduce,
  result(s) {
    if (turnOf(s) !== null) return null
    const scores = [scoreOf(s, 0), scoreOf(s, 1)], tie = scores[0] === scores[1]
    const winner = tie ? s.first! : scores[0]! > scores[1]! ? 0 : 1
    return { winners: [winner], scores, reason: tie ? `双方都是 ${scores[0]} 分，先到终点的一方获胜` : `${scores[winner]} 比 ${scores[1 - winner]}，多 ${scores[winner]! - scores[1 - winner]!} 分获胜` }
  },
  ai,
  score: scoreOf,
}
