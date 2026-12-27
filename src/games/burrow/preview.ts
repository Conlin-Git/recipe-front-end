import { route, type State } from './engine'

export function finishRun(s: State, choice: number, wind = false) {
  const i = s.turn
  const energy = s.energy[i]!
  if (energy < choice) return '缺 ' + (choice - energy) + ' 力'
  const { end, left, supplies } = route(s, i, choice, wind)
  return (end >= 40 ? '冲线' : supplies ? '补给' : end + '步') + ' · ' + left + '力'
}
