import { distance, type State } from './engine'

export function campHeight(s: State) {
  const start = s.scores[s.turn]!
  const end = start + s.pitch
  return Math.min(42, end + (Math.floor(end / 12) > Math.floor(start / 12) ? 2 : 0))
}

export function routeHint(s: State, die: number) {
  const height = s.scores[s.turn]! + s.pitch + distance(s, die)
  return height >= 42 ? '登顶' : height + ' 米 · 风 ' + Math.min(6, s.risk + (die >= 5 ? 2 : 1))
}
