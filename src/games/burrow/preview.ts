import { stride, type State } from './engine'

export function finishRun(s: State, choice: number) {
  const i = s.turn
  const energy = s.energy[i]!
  if (energy < choice) return '缺 ' + (choice - energy) + ' 力'
  const start = s.scores[i]!
  const end = start + stride(s, i, choice)
  const bonus = Math.floor(end / 10) > Math.floor(start / 10) ? (s.runners[i] === 2 ? 2 : 1) : 0
  const left = Math.min(5, energy + (choice === 0 ? 2 : -choice) + bonus)
  return (end >= 40 ? '冲线' : bonus ? '补给' : end + '步') + ' · ' + left + '力'
}
