import type { Round } from './round'

// 只比较连续的、已公开的桌面状态。断线快照、回滚和重发不产生新奖章。
export function roundMark(s: Round, prev: Round | null) {
  if (!prev || s.step !== prev.step + 1 || s.scores.length !== prev.scores.length || prev.end) return ''
  if (s.end) return '收局'
  if ('phase' in s && 'phase' in prev && s.phase !== prev.phase) {
    return s.phase === 'night' ? '入夜' : s.phase === 'talk' ? '天亮' : s.phase === 'vote' ? '投票' : ''
  }
  const gain = s.scores[prev.turn]! - prev.scores[prev.turn]!
  return gain > 0 ? '+' + gain : ''
}
