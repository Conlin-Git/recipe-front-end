import { neighbours, type Move } from '../shared/round'
import { engine, owner, type State } from './engine'

/** 只预演已选中的合法公开命令。铁皮前线的战斗与计分没有随机分支。 */
export function previewOrder(s: State, seat: number, order: Move) {
  const i = order.at
  const support = order.type === 'hit' || order.type === 'march'
    ? neighbours(i, 4).filter(j => owner(s.units[j]!) === seat)
    : []
  const next = engine.reduce(s, seat, order, { rand: 0, now: 0 }).state
  const before = Math.abs(s.units[i]!)
  const after = Math.abs(next.units[i]!)
  const gain = next.scores[seat]! - s.scores[seat]!
  let text: string
  if (order.type === 'build') {
    text = '耗一弹，驻军 1 → 3 队'
  } else if (order.type === 'fire') {
    text = (after ? '守军剩 ' + after + ' 队' : '清空不占领') + ' · 余炮 ' + next.ammo[seat]
  } else if (order.type === 'reinforce') {
    text = '驻军 ' + before + ' → ' + after + ' 队'
  } else {
    const lead = order.type === 'march' ? '进驻' : support.length >= 2 ? '夹击' : '突袭'
    text = lead + ' · ' + (gain > 0 ? '占领 +' + gain + ' 分' : '守军 ' + before + ' → ' + after + ' 队')
  }
  return { support, text }
}
