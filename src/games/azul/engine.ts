import { randInt, rngFrom } from '../core/rng'
import type { GameEngine, GameEvent } from '../core/types'
import { chooseAction } from './ai'
import { bandCol, cleanFloor, cleanReady } from './rules'
import { bonuses, CENTER, COLORS, colOf, FACTORIES, FLOOR, floorPenalty, fullRows, MARKER, placeScore, rowReason, type AzulAction, type AzulState } from './rules'

/** 正常对局 5–9 轮结束；人人都往地板扔时靠它兜底 */
export const ROUND_LIMIT = 20

/** 从袋中随机抽砖补满工厂；袋空就把弃砖盒倒回去，两边都空则工厂不满也照常开始。 */
function deal(s: AzulState, rng: () => number): boolean {
  let refilled = false
  s.factories = s.factories.map(() => {
    const tiles: number[] = []
    while (tiles.length < 4) {
      if (!s.bagLeft) {
        if (!s.lidLeft) break
        s.bag = s.lid; s.bagLeft = s.lidLeft
        s.lid = Array(COLORS).fill(0); s.lidLeft = 0
        refilled = true
      }
      let k = randInt(rng, s.bagLeft), color = 0
      while (k >= s.bag[color]!) k -= s.bag[color++]!
      s.bag[color]!--; s.bagLeft--
      tiles.push(color)
    }
    return tiles.sort((a, b) => a - b)
  })
  s.marker = true
  return refilled
}

export const engine: GameEngine<AzulState, AzulAction> = {
  defaultOptions: {},
  init(players, seed, options) {
    const rng = rngFrom(seed)
    const first = randInt(rng, players.length)
    const s: AzulState = {
      ...(options.extVersion === 1 && (options.xWindowBand === 1 || options.xWindowBand === 2) ? { band: options.xWindowBand } : {}),
      ...(options.extVersion === 1 && options.xCleanFloor === true ? { clean: true } : {}),
      boards: players.map(() => ({ score: 0, wall: Array(25).fill(0), lines: Array.from({ length: 5 }, () => ({ color: -1, count: 0 })), floor: [], lost: 0 })),
      factories: Array.from({ length: FACTORIES[players.length] ?? 9 }, () => []), center: [], marker: true,
      turn: first, first, round: 1, bag: Array(COLORS).fill(20), bagLeft: 100, lid: Array(COLORS).fill(0), lidLeft: 0, over: false,
    }
    deal(s, rng)
    return s
  },
  active: (s) => (s.over ? [] : [s.turn]),
  validate(s, seat, action) {
    if (s.over) return '对局已经结束'
    if (seat !== s.turn) return '还没轮到你'
    if (!action || action.type !== 'take') return '动作格式不正确'
    const { from, color, row } = action
    if (!Number.isInteger(color) || color < 0 || color >= COLORS) return '没有这种颜色'
    const source = from === CENTER ? s.center : Number.isInteger(from) ? s.factories[from] : undefined
    if (!source) return '没有这个工厂'
    if (!source.includes(color)) return '这里没有这种颜色的砖'
    if (row === -1) return null
    if (!Number.isInteger(row) || row < 0 || row > 4) return '请选一行'
    return rowReason(s.boards[seat]!, row, color)
  },
  reduce(prev, seat, action, ctx) {
    const s: AzulState = {
      ...prev, factories: prev.factories.map((f) => [...f]), center: [...prev.center], bag: [...prev.bag], lid: [...prev.lid],
      boards: prev.boards.map((b) => ({ ...b, wall: [...b.wall], lines: b.lines.map((l) => ({ ...l })), floor: [...b.floor], lost: b.lost ?? 0 })),
    }
    const events: GameEvent[] = []
    const { from, color, row } = action
    const b = s.boards[seat]!
    const discard = (c: number, n = 1) => { s.lid[c]! += n; s.lidLeft += n }
    // 地板线满了以后，多出来的直接进弃砖盒，不再扣分
    const drop = (c: number) => { if (b.floor.length < FLOOR.length) b.floor.push(c); else if (c !== MARKER) discard(c) }

    const source = from === CENTER ? s.center : s.factories[from]!
    const count = source.filter((c) => c === color).length
    const rest = source.filter((c) => c !== color)
    const marker = from === CENTER && s.marker
    if (from === CENTER) s.center = rest
    else { s.factories[from] = []; s.center.push(...rest); s.center.sort((x, y) => x - y) }
    if (marker) { s.marker = false; s.first = seat; drop(MARKER) }
    let placed = 0
    if (row >= 0) {
      const line = b.lines[row]!
      placed = Math.min(count, row + 1 - line.count)
      b.lines[row] = { color, count: line.count + placed }
    }
    for (let i = placed; i < count; i++) drop(color)
    events.push({ type: 'take', seat, from, color, count, row, placed, dropped: count - placed, marker, rest: from === CENTER ? [] : rest })

    if (s.center.length || s.factories.some((f) => f.length)) { s.turn = (seat + 1) % s.boards.length; return { state: s, events } }

    // 轮末铺墙：逐人从上到下，立即计分
    s.boards.forEach((board, i) => {
      const clean = s.clean && cleanFloor(board) && cleanReady(board) >= 2
      board.lines.forEach((line, r) => {
        if (line.count <= r) return
        const col = colOf(r, line.color)
        board.wall[r * 5 + col] = 1
        const { points: base, across, down } = placeScore(board.wall, r, col)
        const window = col === bandCol(s) ? s.band! : 0
        if (window) board.extra = (board.extra ?? 0) + window
        const points = base + window
        board.score += points
        discard(line.color, r)
        events.push({ type: 'tile', seat: i, row: r, col, color: line.color, points, across, down, score: board.score })
        board.lines[r] = { color: -1, count: 0 }
      })
      if (clean) {
        board.extra = (board.extra ?? 0) + 2
        board.score += 2
        events.push({ type: 'clean', seat: i, points: 2, score: board.score })
      }
      if (!board.floor.length) return
      const points = floorPenalty(board.floor.length)
      const before = board.score
      board.score = Math.max(0, before + points)
      board.lost = (board.lost ?? 0) + before - board.score
      for (const c of board.floor) if (c !== MARKER) discard(c)
      board.floor = []
      events.push({ type: 'floor', seat: i, points, penalty: points, delta: board.score - before, score: board.score })
    })
    const finish = () => {
      s.over = true
      s.marker = false
      s.boards.forEach((board, i) => {
        for (const bonus of bonuses(board.wall)) { board.score += bonus.points; events.push({ type: 'bonus', seat: i, ...bonus, score: board.score }) }
      })
      return { state: s, events }
    }
    if (s.round >= ROUND_LIMIT || s.boards.some((board) => fullRows(board.wall))) return finish()
    const refilled = deal(s, rngFrom(ctx.rand))
    // 砖全在墙上和样式行里、一块都补不出来：直接结算
    if (!s.factories.some((f) => f.length)) return finish()
    s.round++
    s.turn = s.first
    events.push({ type: 'round', round: s.round, first: s.first, refilled })
    return { state: s, events }
  },
  result(s) {
    if (!s.over) return null
    const scores = s.boards.map((b) => b.score)
    const top = Math.max(...scores)
    const rows = s.boards.map((b) => fullRows(b.wall))
    const leaders = scores.flatMap((v, i) => (v === top ? [i] : []))
    const most = Math.max(...leaders.map((i) => rows[i]!))
    const winners = leaders.filter((i) => rows[i] === most)
    const reason = leaders.length > 1 && winners.length < leaders.length ? `同为 ${top} 分，完整横行更多（${most} 行）` : winners.length > 1 ? `同为 ${top} 分，并列获胜` : `第 ${s.round} 轮结束，${top} 分领先`
    const capped = s.round >= ROUND_LIMIT && !s.boards.some(b => fullRows(b.wall))
    return { winners, scores, reason: capped ? `达到 ${ROUND_LIMIT} 轮上限，${reason}` : reason }
  },
  score: (s, seat) => s.boards[seat]!.score,
  // 袋子与弃砖盒的颜色构成对玩家不可见，只给数量
  view: (s) => ({ ...s, bag: [], lid: [] }),
  ai: chooseAction,
}
