import { numbers, roundScore, fourBonus, name, type State } from './engine'
export function flipHint(s: State) {
  if (s.effects.length) return '选一位玩家接收「' + name(s.effects[0]!.card) + '」'
  const row = s.rows[s.turn]!
  return numbers(row).length + '/7 种数字 · ' + roundScore(s, s.turn) + ' 分' + (fourBonus(s, s.turn) ? ' · 停牌另加 ' + s.fourStop : '') + (row.includes(21) ? ' · 有第二次机会' : '')
}
