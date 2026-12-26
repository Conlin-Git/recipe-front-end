import { place } from './parcel'
import { neighbours } from './round'

/** 比较当前这块的全部合法落点。只有存在差别时才圈出最高分，平分不替玩家做选择。 */
export function plotPreview(board: number[], tile: number, points: (board: number[]) => number, hover = -1) {
  const score = points(board)
  const gains = board.map((x, i) => x < 0 ? points(place(board, i, tile)) - score : -1)
  const high = Math.max(...gains)
  const best = gains.flatMap((gain, i) => gain === high && gain >= 0 ? [i] : [])
  const even = best.length > 1 && best.length === board.filter(x => x < 0).length
  const focus = board[hover] === -1 ? hover : best[0]
  if (focus === undefined) return null
  const gain = gains[focus]!
  const label = even ? '各格' : gain === high ? '最高' : '此格'
  const detail = board.length === 9 ? nightMarket(board, tile, focus) : valley(board, tile, focus, gain, points)
  return {
    gains, best: even ? [] : best, focus: even && hover < 0 ? -1 : focus,
    linked: even && hover < 0 ? [] : detail.linked,
    text: label + ' +' + gain + ' · ' + (even && hover < 0 ? '任选空格' : detail.text),
  }
}

function valley(board: number[], tile: number, i: number, gain: number, points: (board: number[]) => number) {
  const after = place(board, i, tile)
  // 拿掉某个邻格再试放，判断它有没有给这一步带来额外分数。比如草地让旁边的水鹿凑齐两种栖息条件。
  const linked = neighbours(i, 4).filter(j =>
    board[j]! >= 0 && points(place(after, j, -1)) - points(place(board, j, -1)) < gain,
  )
  const bonus = gain - (tile < 3 ? 1 : 0)
  const text = bonus > 0 ? '邻格加成 +' + bonus : '暂无邻格加成'
  return { linked, text }
}

function nightMarket(board: number[], tile: number, i: number) {
  const after = place(board, i, tile)
  const row = [0, 1, 2].map(k => i - i % 3 + k)
  const col = [0, 1, 2].map(k => i % 3 + k * 3)
  const kinds = (cells: number[]) => cells.some(j => after[j] === -1) ? 0 : new Set(cells.map(j => after[j])).size
  const across = kinds(row) === 3
  const down = kinds(col)
  const lights = neighbours(i, 3).filter(j => board[j]! >= 0 && (tile === 4) !== (board[j] === 4))
  const linked = [...lights, ...(across ? row : []), ...(down === 1 || down === 2 ? col : [])].filter(j => j !== i)
  const text = [across ? '横排三种' : '', down === 1 ? '竖列同类' : down === 2 ? '竖列两种' : '', lights.length ? '灯铺 +' + lights.length : ''].filter(Boolean).join('、')
  return { linked, text: text || '只计摊位分' }
}
