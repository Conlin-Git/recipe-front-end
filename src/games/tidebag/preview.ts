import type { State } from './engine'

export function voyageHint(s: State) {
  if (!s.shells.length) return '浅滩补浮标，深潜多得分，回港可入账'
  const risk = s.buoy ? '浮标挡一次重复' : '再捞空船风险 ' + new Set(s.shells).size + '/6'
  return risk + (s.shells.length === 5 ? ' · 再装一格奖 8 分' : ' · 回港可收 ' + s.cargo + ' 分')
}
