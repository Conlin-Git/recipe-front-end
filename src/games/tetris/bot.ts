/** 会自己玩的简单机器人：枚举落点，挑洞最少、最平的。只给单测和验收用，界面不引用。 */
import { dropY, fits, fullRows, place, removeRows, WIDTH, type Active, type Board } from './board'
import { O } from './pieces'
import type { Key, Tetris } from './sim'

function rate(board: Board, cleared: number): number {
  let holes = 0, bumps = 0, tall = 0, before = 0
  for (let x = 0; x < WIDTH; x++) {
    let top = board.length - 1
    while (top >= 0 && !board[top]![x]) top--
    for (let y = 0; y < top; y++) if (!board[y]![x]) holes++
    tall += top + 1
    if (x) bumps += Math.abs(before - top)
    before = top
  }
  return cleared * 7.6 - tall * 5.1 - holes * 3.6 - bumps * 1.8
}
/** 当前这一块该怎么按：先转、再平移、最后硬降。照出生位置算，不考虑塞缝 */
export function plan(board: Board, piece: Active): Key[] {
  let best = -Infinity, keys: Key[] = ['hard']
  for (let rot = 0; rot < (piece.type === O ? 1 : 4); rot++) {
    for (let x = -2; x < WIDTH; x++) {
      const at = { ...piece, rot, x }
      if (!fits(board, at)) continue
      const landed = place(board, { ...at, y: dropY(board, at) }), rows = fullRows(landed)
      const value = rate(removeRows(landed, rows), rows.length)
      if (value <= best) continue
      best = value
      const step: Key = x < piece.x ? 'left' : 'right'
      keys = [...(rot === 3 ? ['ccw' as Key] : new Array<Key>(rot).fill('cw')), ...new Array<Key>(Math.abs(x - piece.x)).fill(step), 'hard']
    }
  }
  return keys
}
/** 每 pace 毫秒按一下键。返回一个推进到指定时刻的函数，与界面喂给 sim 的方式相同 */
export function drive(game: Tetris, pace = 60): (to: number) => void {
  let keys: Key[] = [], seen = -1, at = game.time
  return (to) => {
    while (!game.dead && at + pace <= to) {
      at += pace
      game.advance(at)
      if (game.dead || !game.piece) break
      if (seen !== game.pieces) { seen = game.pieces; keys = plan(game.board, game.piece) }
      const key = keys.shift() ?? 'hard'
      game.input({ t: at, key, down: true })
      if (key === 'left' || key === 'right') game.input({ t: at, key, down: false })
    }
    game.advance(to)
  }
}
