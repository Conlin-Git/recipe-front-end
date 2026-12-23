import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { SIZE, type Cell, type GomokuAction, type GomokuState } from './engine'

/** 在 at 落 color 后，经过它的最长连子数 */
function run(board: Cell[], at: number, color: Cell): number {
  const x = at % SIZE, y = Math.floor(at / SIZE)
  return Math.max(...[[1, 0], [0, 1], [1, 1], [1, -1]].map(([dx, dy]) => {
    let n = 1
    for (const sign of [1, -1]) for (let i = 1; i < 5; i++) {
      const nx = x + dx! * i * sign, ny = y + dy! * i * sign
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE || board[ny * SIZE + nx] !== color) break
      n++
    }
    return n
  }))
}
export function explain(s: GomokuState, seat: Seat, a: GomokuAction): Explained {
  if (a.type === 'undo') return { text: '悔棋' }
  if (a.type === 'resign') return { text: '认输' }
  const mine: Cell = seat === s.black ? 1 : 2, own = run(s.board, a.at, mine), foe = run(s.board, a.at, mine === 1 ? 2 : 1)
  const x = a.at % SIZE, y = Math.floor(a.at / SIZE)
  const why = own >= 5 ? '连成五子，直接获胜' : foe >= 5 ? '不挡这里，对方下一手就连成五子' : own === 4 ? '形成四连，逼对方来挡' : foe === 4 ? '抢先破掉对方的三连' : own === 3 ? '连成三子，制造威胁' : foe === 3 ? '占住对方想要的位置' : '靠近中心和已有的子，发展空间大'
  const full = 60 + 40 * (SIZE - 1)
  return { text: `下在第 ${y + 1} 行第 ${x + 1} 列`, why, targets: [{ in: '.gomoku .board', x: (30 + x * 40 - 20) / full, y: (30 + y * 40 - 20) / full, w: 40 / full, h: 40 / full }] }
}
