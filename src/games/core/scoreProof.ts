import type { ReplayData } from './session'

// 不上传玩家档案、头像或局面。服务端用同一套规则从头重算。
export function scoreProof({ players, seed, startedAt, options, log }: ReplayData, seat: number) {
  if (!Array.isArray(players) || !Array.isArray(log) || !Number.isInteger(seed)) return undefined
  return { seed, startedAt, options, log, seat, players: players.map(p => p.kind) }
}
