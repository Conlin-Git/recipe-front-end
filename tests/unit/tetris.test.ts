import { afterEach, beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest'
import type { RoomConnection } from '../../src/games/core/connection'
import { rngFrom } from '../../src/games/core/rng'
import { cellsOf, decodeBoard, dropY, emptyBoard, encodeBoard, fits, fullRows, HEIGHT, raise, removeRows, stackHeight, VISIBLE, WIDTH, type Board } from '../../src/games/tetris/board'
import { drive } from '../../src/games/tetris/bot'
import { COUNTDOWN, engine, OFFLINE_LIMIT, reportOf, TIE_MS, totalOf, validReport, type Action, type Report, type State } from '../../src/games/tetris/engine'
import { Gesture } from '../../src/games/tetris/gesture'
import tetris from '../../src/games/tetris/index'
import { holeOf, Inbox, packAttack, packFrame, readMessage, Silence } from '../../src/games/tetris/net'
import { bagOf, I, J, JUNK, kicksOf, L, O, pieceAt, S, SHAPES, T, Z } from '../../src/games/tetris/pieces'
import { Stage } from '../../src/games/tetris/render'
import { fallSeconds, judge, soloLevel, spinOf, versusLevel } from '../../src/games/tetris/scoring'
import { ARR, DAS, JUNK_CAP, JUNK_DELAY, LOCK_DELAY, MAX_RESETS, STEP, Tetris, type Input, type Key, type SimEvent } from '../../src/games/tetris/sim'
import { Duel } from '../../src/games/tetris/versus'
import { playToEnd, seats } from './helpers'

/** 从上到下画场地，最后一行是最底行；. 为空，其余为实心 */
function field(...rows: string[]): Board {
  const board = emptyBoard()
  rows.reverse().forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') board[y]![x] = JUNK }))
  return board
}
function rig(board: Board, type: number, rot: number, x: number, y: number, versus = false) {
  const game = new Tetris(1, versus)
  game.board = board
  game.piece = { type, rot, x, y }
  return game
}
/** 按一下并立刻推进一步 */
function tap(game: Tetris, ...keys: Key[]) {
  for (const key of keys) { game.input({ t: game.time, key, down: true }); game.input({ t: game.time, key, down: false }); game.advance(game.time + STEP) }
}
const at = (game: Tetris) => { const { rot, x, y } = game.piece!; return { rot, x, y } }
const eventOf = <K extends SimEvent['type']>(game: Tetris, type: K) => game.events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type)

describe('出块', () => {
  it('每 7 个必含全部 7 种', () => {
    for (const seed of [0, 1, 7, 4294967295]) for (let n = 0; n < 60; n++) expect([...bagOf(seed, n)].sort()).toEqual([1, 2, 3, 4, 5, 6, 7])
    const run = Array.from({ length: 70 }, (_, k) => pieceAt(5, k))
    for (let i = 0; i < 70; i += 7) expect(new Set(run.slice(i, i + 7)).size).toBe(7)
  })
  it('同种子双方序列一致，不同种子不同，各袋顺序也不同', () => {
    const list = (seed: number) => Array.from({ length: 100 }, (_, k) => pieceAt(seed, k))
    expect(list(42)).toEqual(list(42))
    expect(list(42)).not.toEqual(list(43))
    expect(bagOf(42, 0)).not.toEqual(bagOf(42, 1))
  })
  it('两个人打法不同，拿到的块仍然一样', () => {
    const seen = (pace: number) => { const g = new Tetris(9, true), go = drive(g, pace), out = [g.piece!.type]; for (let t = 0; t < 40_000 && out.length < 30; t += 5) { const n = g.pieces; go(t); if (g.pieces > n) out.push(g.piece!.type) } return out.slice(0, 30) }
    expect(seen(70)).toEqual(seen(120))
    expect(seen(70)).toHaveLength(30)
  })
  it('预览 5 个就是接下来的 5 个；出生在顶部居中', () => {
    const g = new Tetris(3), next = g.next
    expect(next).toEqual([1, 2, 3, 4, 5].map((k) => pieceAt(3, k)))
    tap(g, 'hard')
    expect(g.piece!.type).toBe(next[0])
    for (const type of [I, O, T, S, Z, J, L]) {
      const xs = SHAPES[type]![0]!.map(([x]) => x + 3)
      expect([Math.min(...xs), Math.max(...xs)]).toEqual(type === O ? [4, 5] : type === I ? [3, 6] : [3, 5])
    }
  })
})

describe('SRS 旋转与踢墙', () => {
  it('四次同向旋转回到原样，左右旋互逆', () => {
    for (const type of [I, T, S, Z, J, L]) {
      const g = rig(emptyBoard(), type, 0, 3, 10)
      tap(g, 'cw', 'cw', 'cw', 'cw'); expect(at(g).rot).toBe(0)
      tap(g, 'cw', 'ccw'); expect(at(g)).toMatchObject({ rot: 0, x: 3 })
    }
  })
  it('踢墙表左右旋互为相反数', () => {
    for (const type of [I, T]) for (let from = 0; from < 4; from++) {
      const to = (from + 1) % 4
      expect(kicksOf(type, from, to).map(([x, y]) => [-x + 0, -y + 0])).toEqual(kicksOf(type, to, from).map(([x, y]) => [x + 0, y + 0]))
    }
  })
  it('I：贴左墙、贴右墙时竖着转横会被推回场内', () => {
    const left = rig(emptyBoard(), I, 1, -2, 5) // 竖条在第 0 列
    expect(cellsOf(left.piece!).every(([x]) => x === 0)).toBe(true)
    tap(left, 'cw')
    expect(cellsOf(left.piece!).map(([x]) => x).sort()).toEqual([0, 1, 2, 3])
    const right = rig(emptyBoard(), I, 3, 8, 5) // 竖条在第 9 列
    expect(cellsOf(right.piece!).every(([x]) => x === 9)).toBe(true)
    tap(right, 'ccw')
    expect(cellsOf(right.piece!).map(([x]) => x).sort()).toEqual([6, 7, 8, 9])
  })
  it('I：平躺在地上右旋，用第五种踢墙站起来', () => {
    const g = rig(emptyBoard(), I, 0, 3, -2)
    tap(g, 'cw')
    expect(at(g)).toEqual({ rot: 1, x: 4, y: 0 })
  })
  it('T：靠左墙竖着转平会被推离墙；躺在地上可以原地翻身', () => {
    const wall = rig(emptyBoard(), T, 1, -1, 5)
    tap(wall, 'cw')
    expect(at(wall)).toMatchObject({ rot: 2, x: 0 })
    const floor = rig(emptyBoard(), T, 0, 3, -1)
    tap(floor, 'cw')
    expect(at(floor)).toEqual({ rot: 1, x: 2, y: 0 })
  })
  const triple = () => field(
    '#####.....',
    '......####',
    '#####.####',
    '####..####',
    '#####.####',
  )
  it('T：T 旋三消那一踢（第五种，斜着下两格）', () => {
    const board = triple()
    board[4] = [0, 0, 0, 0, 0, JUNK, JUNK, 0, 0, 0]
    const g = rig(board, T, 0, 3, 2)
    expect(fits(board, g.piece!)).toBe(true)
    tap(g, 'ccw')
    expect(at(g)).toEqual({ rot: 3, x: 4, y: 0 })
    expect(spinOf(board, g.piece!, 4)).toBe(2)
    tap(g, 'hard')
    expect(eventOf(g, 'clear')[0]).toMatchObject({ lines: 3, spin: 2, points: 1600 })
  })
  it('L：贴右墙左旋被推回；被顶住时往上踢', () => {
    const wall = rig(emptyBoard(), L, 3, 8, 5)
    tap(wall, 'cw')
    expect(at(wall)).toMatchObject({ rot: 0, x: 7 })
    const floor = rig(emptyBoard(), L, 0, 3, -1)
    tap(floor, 'ccw')
    expect(at(floor)).toEqual({ rot: 3, x: 4, y: 0 })
  })
  it('L：上方有檐挡着，右旋用第四种踢墙往下错两格', () => {
    const board = emptyBoard()
    board[12]![3] = board[12]![4] = JUNK
    const g = rig(board, L, 0, 3, 10)
    expect(fits(board, g.piece!)).toBe(true)
    tap(g, 'cw')
    expect(at(g)).toEqual({ rot: 1, x: 3, y: 8 })
  })
  it('五种都放不下就转不动', () => {
    const board = field(...Array.from({ length: 8 }, () => '#########.'))
    const g = rig(board, I, 1, 7, 2)
    tap(g, 'cw')
    expect(at(g)).toEqual({ rot: 1, x: 7, y: 2 })
  })
})

describe('T 旋判定', () => {
  it('朝向一侧两个角都占住是完整 T 旋', () => {
    const board = field('###.......', '#...######', '##.#######') // 口朝下的 T 槽，左上角有檐
    board[2]![0] = board[2]![1] = JUNK
    const p = { type: T, rot: 2, x: 1, y: 0 }
    expect(fits(board, p)).toBe(true)
    expect(spinOf(board, p, 0)).toBe(2)
  })
  it('只占三个角、且朝向侧缺一个是 Mini；用第五种踢墙则升级为完整', () => {
    const board = emptyBoard()
    board[0]![0] = board[0]![2] = board[2]![0] = JUNK // T 朝上，左上、左下、右下有东西
    const p = { type: T, rot: 0, x: 0, y: 0 }
    expect(spinOf(board, p, 0)).toBe(1)
    expect(spinOf(board, p, 4)).toBe(2)
  })
  it('两个角不算；其他方块不算', () => {
    const board = emptyBoard()
    board[0]![0] = board[0]![2] = JUNK
    expect(spinOf(board, { type: T, rot: 0, x: 0, y: 0 }, 0)).toBe(0)
    board[2]![0] = board[2]![2] = JUNK
    expect(spinOf(board, { type: J, rot: 0, x: 0, y: 0 }, 0)).toBe(0)
  })
  it('墙和地面也算角', () => { expect(spinOf(emptyBoard(), { type: T, rot: 1, x: -1, y: -1 }, 0)).toBeGreaterThan(0) })
  it('最后一步不是旋转就不算：转好以后再平移，或又往下掉了', () => {
    const slot = () => field('###.......', '#...######', '##.#######')
    const spun = rig(slot(), T, 1, 1, 0)
    spun.board[2]![2] = 0
    tap(spun, 'cw', 'hard')
    expect(eventOf(spun, 'clear')[0]).toMatchObject({ lines: 2, spin: 2 })
    const plain = rig(field('#...######', '##.#######'), T, 2, 1, 5)
    tap(plain, 'hard')
    expect(eventOf(plain, 'clear')[0]).toMatchObject({ lines: 2, spin: 0 })
  })
})

describe('锁定延迟、连续移动与下落', () => {
  it('落地 0.5 秒后锁定', () => {
    const g = rig(emptyBoard(), O, 0, 3, -1)
    g.advance(LOCK_DELAY - STEP); expect(g.pieces).toBe(0)
    g.advance(LOCK_DELAY); expect(g.pieces).toBe(1)
  })
  it('移动可以重置，但最多 15 次', () => {
    const g = rig(emptyBoard(), O, 0, 3, -1), gap = 400
    for (let i = 1; i <= 40; i++) { g.input({ t: i * gap, key: i % 2 ? 'left' : 'right', down: true }); g.input({ t: i * gap, key: i % 2 ? 'left' : 'right', down: false }) }
    g.advance(MAX_RESETS * gap + LOCK_DELAY - STEP * 2)
    expect(g.pieces).toBe(0)
    expect(g.resets).toBe(MAX_RESETS)
    g.advance(MAX_RESETS * gap + LOCK_DELAY + STEP)
    expect(g.pieces).toBe(1)
  })
  it('原地不停旋转也拖不过上限', () => {
    const g = rig(emptyBoard(), T, 0, 3, -1)
    let t = 0
    for (; t < 60_000 && !g.pieces; t += 50) { g.input({ t, key: 'cw', down: true }); g.advance(t) }
    expect(t).toBeLessThan(12_000)
  })
  it('长按：先走一格，150ms 后每 35ms 一格；松开就停', () => {
    const g = rig(emptyBoard(), O, 0, 3, 15)
    g.input({ t: 5, key: 'left', down: true })
    g.advance(5); expect(g.piece!.x).toBe(2)
    g.advance(DAS); expect(g.piece!.x).toBe(2)
    g.advance(DAS + 5); expect(g.piece!.x).toBe(1)
    g.advance(DAS + 5 + ARR); expect(g.piece!.x).toBe(0)
    g.input({ t: g.time, key: 'left', down: false })
    g.advance(600); expect(g.piece!.x).toBe(0)
  })
  it('左右同时按住听后按的；松开后回到另一个方向', () => {
    const g = rig(emptyBoard(), O, 0, 3, 15)
    g.input({ t: 5, key: 'left', down: true }); g.input({ t: 10, key: 'right', down: true })
    g.advance(10); expect(g.piece!.x).toBe(3)
    g.input({ t: 15, key: 'right', down: false })
    g.advance(400); expect(g.piece!.x).toBeLessThan(3)
  })
  it('第 1 级一秒一格，软降快 20 倍并计 1 分，硬降每格 2 分并立即锁定', () => {
    expect(fallSeconds(1)).toBe(1)
    expect(fallSeconds(5)).toBeCloseTo(0.355, 3)
    expect(fallSeconds(10)).toBeCloseTo(0.0642, 3)
    const g = rig(emptyBoard(), O, 0, 3, 15)
    g.advance(995); expect(g.piece!.y).toBe(15)
    g.advance(1005); expect(g.piece!.y).toBe(14)
    g.input({ t: g.time, key: 'soft', down: true })
    g.advance(1505); expect(g.piece!.y).toBe(4)
    expect(g.parts[3]).toBe(10)
    g.input({ t: g.time, key: 'soft', down: false })
    tap(g, 'hard')
    expect(g.pieces).toBe(1)
    expect(g.parts[3]).toBe(10 + 5 * 2)
  })
  it('暂存每块限一次，换出来的块回到出生点', () => {
    const g = new Tetris(4), [a, b] = [g.piece!.type, g.next[0]!]
    tap(g, 'hold'); expect([g.hold, g.piece!.type]).toEqual([a, b])
    tap(g, 'hold'); expect([g.hold, g.piece!.type]).toEqual([a, b])
    tap(g, 'hard', 'hold')
    expect(g.piece!.type).toBe(a)
    expect(at(g)).toMatchObject({ rot: 0, x: 3 })
  })
  it('幽灵落点就是硬降的位置', () => {
    const g = new Tetris(11), y = g.ghost, p = g.piece!
    expect(y).toBe(dropY(g.board, p))
    const cells = cellsOf({ ...p, y })
    tap(g, 'hard')
    for (const [x, cy] of cells) expect(g.board[cy]![x]).toBe(p.type)
  })
})

describe('计分', () => {
  const points = (lines: number, spin: 0 | 1 | 2, level = 1, b2b = -1) => judge(lines, spin, false, -1, b2b, level).clear
  it('消行、T 旋、Mini 各档，乘等级', () => {
    expect([1, 2, 3, 4].map((n) => points(n, 0))).toEqual([100, 300, 500, 800])
    expect([0, 1, 2, 3].map((n) => points(n, 2))).toEqual([400, 800, 1200, 1600])
    expect([0, 1].map((n) => points(n, 1))).toEqual([100, 200])
    expect(points(4, 0, 7)).toBe(5600)
  })
  it('背靠背 ×1.5；普通消行会断，没消行的 T 旋不断也不加成', () => {
    const first = judge(4, 0, false, -1, -1, 1), second = judge(2, 2, false, -1, first.nextB2b, 1)
    expect([first.back, first.clear]).toEqual([false, 800])
    expect([second.back, second.clear]).toEqual([true, 1800])
    expect(judge(0, 2, false, -1, second.nextB2b, 1)).toMatchObject({ nextB2b: second.nextB2b, back: false, clear: 400 })
    expect(judge(1, 0, false, -1, second.nextB2b, 1).nextB2b).toBe(-1)
  })
  it('连击每次加 50 × 连击数 × 等级，不消行就清零', () => {
    let combo = -1
    const got = [1, 1, 1, 1].map(() => { const v = judge(1, 0, false, combo, -1, 3); combo = v.nextCombo; return v.combo })
    expect(got).toEqual([0, 150, 300, 450])
    expect(judge(0, 0, false, combo, -1, 3).nextCombo).toBe(-1)
  })
  it('全清：消完后场上一块不剩才算', () => {
    const g = rig(field('####..####', '####..####'), O, 0, 3, 5)
    tap(g, 'hard')
    expect(eventOf(g, 'clear')[0]).toMatchObject({ lines: 2, perfect: true })
    expect(g.parts.slice(0, 3)).toEqual([300, 0, 1200])
    const left = rig(field('#.........', '####..####', '####..####'), O, 0, 3, 5)
    left.board[1]![4] = left.board[1]![5] = left.board[0]![4] = left.board[0]![5] = 0
    tap(left, 'hard')
    expect(eventOf(left, 'clear')[0]!.perfect).toBe(false)
  })
  it('单人每 10 行升一级，对战每 30 秒升一级', () => {
    expect([0, 9, 10, 25, 100].map(soloLevel)).toEqual([1, 1, 2, 3, 11])
    expect([0, 29_999, 30_000, 95_000, 1e9].map(versusLevel)).toEqual([1, 1, 2, 4, 20])
    const g = new Tetris(1, true); g.advance(1000); expect(g.level).toBe(1)
    const solo = rig(field('####..####', '####..####'), O, 0, 3, 5); solo.lines = 9
    tap(solo, 'hard'); expect([solo.lines, solo.level]).toEqual([11, 2])
  })
  it('明细相加等于总分', () => { const g = new Tetris(5); drive(g)(60_000); expect(g.score).toBe(g.parts.reduce((a, b) => a + b, 0)); expect(totalOf(reportOf(g))).toBe(g.score) })
})

describe('垃圾行', () => {
  const sent = (lines: number, spin: 0 | 1 | 2, combo = -1, b2b = -1, perfect = false) => judge(lines, spin, perfect, combo, b2b, 1).attack
  it('发送表：消行、T 旋、背靠背、全清', () => {
    expect([1, 2, 3, 4].map((n) => sent(n, 0))).toEqual([0, 1, 2, 4])
    expect([0, 1, 2, 3].map((n) => sent(n, 2))).toEqual([0, 2, 4, 6])
    expect(sent(4, 0, -1, 0)).toBe(5)
    expect(sent(2, 0, -1, -1, true)).toBe(11)
  })
  it('连击表 0,0,1,1,2,2,3,3,4,4,4,5，之后封顶', () => {
    expect(Array.from({ length: 14 }, (_, i) => sent(1, 0, i - 1))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5])
  })
  const junk = (g: Tetris, lines: number, hole = 3) => { g.input({ t: g.time, junk: lines, hole }); g.advance(g.time + STEP) }
  it('先抵消待接收的，剩下的才发出去', () => {
    const quad = () => rig(field(...Array.from({ length: 4 }, () => '#########.')), I, 1, 7, 5, true)
    const all = quad(); junk(all, 6); tap(all, 'hard')
    expect([all.incoming, all.sent]).toEqual([0, 8]) // 四消 4 + 全清 10 = 14，抵掉 6 发出 8
    const part = quad(); part.board[4]![0] = JUNK; junk(part, 3); junk(part, 5); tap(part, 'hard')
    expect([part.incoming, part.sent]).toEqual([4, 0])
    expect(eventOf(part, 'block')[0]!.lines).toBe(4)
    expect(part.pending).toHaveLength(1)
    const free = quad(); free.board[4]![0] = JUNK; junk(free, 1); tap(free, 'hard')
    expect([free.sent, free.attacks]).toEqual([3, 1])
    expect(eventOf(free, 'attack')).toEqual([{ type: 'attack', seq: 1, lines: 3 }])
  })
  it('不满 1 秒不顶；满了要等锁定；这次消行了就不顶', () => {
    const g = new Tetris(2, true)
    junk(g, 2)
    tap(g, 'hard'); expect([g.incoming, g.ripe]).toEqual([2, 0])
    g.advance(g.time + JUNK_DELAY); expect([g.incoming, g.ripe]).toEqual([2, 2])
    tap(g, 'hard'); expect(g.incoming).toBe(0)
    expect(g.board[0]!.filter((c) => c === JUNK)).toHaveLength(9)
    const clear = rig(field('##........', '####..####'), O, 0, 3, 5, true)
    junk(clear, 3); clear.advance(JUNK_DELAY + 100)
    tap(clear, 'hard')
    expect(eventOf(clear, 'clear')).toHaveLength(1)
    expect(clear.incoming).toBe(3)
  })
  it('一次最多顶 8 行，剩下的下次接着来，同批同缺口', () => {
    const g = new Tetris(2, true)
    junk(g, 11, 6); g.advance(JUNK_DELAY + 100); tap(g, 'hard')
    expect(eventOf(g, 'rise')).toEqual([{ type: 'rise', lines: JUNK_CAP }])
    expect(g.incoming).toBe(3)
    tap(g, 'hard'); expect(g.incoming).toBe(0)
    for (let y = 0; y < 11; y++) expect(g.board[y]!.indexOf(0)).toBe(6)
  })
  it('缺口：批与批之间一定换列，双方按种子算出来一致', () => {
    for (const seed of [1, 99, 123456789]) for (const seat of [0, 1]) for (let seq = 1; seq < 40; seq++) {
      const hole = holeOf(seed, seat, seq)
      expect(hole).toBe(holeOf(seed, seat, seq))
      expect(hole >= 0 && hole < WIDTH).toBe(true)
      expect(hole).not.toBe(holeOf(seed, seat, seq + 1))
    }
  })
  it('顶垃圾行不改入参，消行只去掉满行', () => {
    const board = field('#.........'), before = encodeBoard(board)
    const up = raise(board, 2, 4)
    expect(encodeBoard(board)).toBe(before)
    expect(stackHeight(up)).toBe(3)
    expect(up).toHaveLength(HEIGHT)
    up[1]![4] = JUNK
    expect(fullRows(up)).toEqual([1])
    expect(stackHeight(removeRows(up, [1]))).toBe(2)
  })
})

describe('顶死', () => {
  it('出生点被堵', () => {
    const board = emptyBoard()
    for (let y = 0; y < VISIBLE + 1; y++) board[y] = [0, 0, 0, 0, JUNK, JUNK, 0, 0, 0, 0]
    const g = rig(board, I, 1, 6, 5)
    tap(g, 'hard')
    expect(g.dead).toBe(true)
    expect(eventOf(g, 'dead')).toHaveLength(1)
  })
  it('锁定后整块都在可见区上方；露出一格就不算', () => {
    const tower = emptyBoard()
    for (let y = 0; y < VISIBLE; y++) tower[y]![0] = tower[y]![1] = JUNK
    const out = rig(tower, O, 0, -1, VISIBLE - 1)
    tap(out, 'hard'); expect(out.dead).toBe(true)
    const short = tower.map((r) => [...r]); short[VISIBLE - 1] = new Array(WIDTH).fill(0)
    const ok = rig(short, O, 0, -1, VISIBLE - 1)
    tap(ok, 'hard'); expect(ok.dead).toBe(false)
  })
  it('一直不操作一定会结束，死后不再变化', () => {
    const g = new Tetris(6, true)
    g.advance(3_600_000)
    expect(g.dead).toBe(true)
    const time = g.time
    tap(g, 'left', 'hard'); g.advance(time + 5000)
    expect(g.time).toBe(time)
  })
})

describe('确定性与存档', () => {
  const script = (): Input[] => {
    const rng = rngFrom(77), keys: Key[] = ['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'hold'], out: Input[] = []
    for (let t = 100; t < 60_000; t += 20 + Math.floor(rng() * 180)) {
      const key = keys[Math.floor(rng() * keys.length)]!
      out.push({ t, key, down: true }, { t: t + Math.floor(rng() * 300), key, down: false })
      if (rng() < 0.02) out.push({ t, junk: 1 + Math.floor(rng() * 3), hole: Math.floor(rng() * 10) })
    }
    return out.sort((a, b) => a.t - b.t)
  }
  const play = (frame: () => number) => {
    const g = new Tetris(123, true), list = script()
    for (let t = 0; t < 61_000;) { t += frame(); while (list.length && list[0]!.t <= t) g.input(list.shift()!); g.advance(t) }
    return { ...g.save(), time: 0 }
  }
  it('不同帧率喂入同样的输入，结果完全相同', () => {
    const rng = rngFrom(3), base = play(() => 1000 / 60)
    expect(play(() => 1000 / 144)).toEqual(base)
    expect(play(() => 1000 / 30)).toEqual(base)
    expect(play(() => 1 + rng() * 700)).toEqual(base)
    expect(base.pieces).toBeGreaterThan(5)
  })
  it('中途存档再读回来接着打，和没断过一样', () => {
    const a = new Tetris(8, true), go = drive(a); go(20_000)
    a.input({ t: a.time, junk: 4, hole: 2 }); a.advance(a.time + STEP)
    const b = Tetris.load(JSON.parse(JSON.stringify(a.save())))!
    drive(a)(50_000); drive(b)(50_000)
    expect(b.save()).toEqual(a.save())
    expect(Tetris.load({ ...a.save(), board: 'x' })).toBeNull()
  })
})

describe('场地编码', () => {
  it('随机场地往返一致', () => {
    const rng = rngFrom(5)
    for (let n = 0; n < 50; n++) {
      const board = emptyBoard(), h = Math.floor(rng() * HEIGHT)
      for (let y = 0; y < h; y++) for (let x = 0; x < WIDTH; x++) board[y]![x] = Math.floor(rng() * 9)
      expect(decodeBoard(encodeBoard(board))).toEqual(board)
    }
    expect(encodeBoard(emptyBoard())).toBe('')
    expect(decodeBoard('')).toEqual(emptyBoard())
  })
  it('格式不对一律返回 null', () => { for (const bad of [null, 3, '123', '9'.repeat(10), 'a'.repeat(10), '1'.repeat(410), {}, []]) expect(decodeBoard(bad)).toBeNull() })
  it('快照打包解包一致，畸形消息丢弃', () => {
    const g = new Tetris(5, true); drive(g)(15_000)
    const wire = JSON.parse(JSON.stringify(packFrame(5, 1000, g)))
    expect(JSON.stringify(wire).length).toBeLessThan(420)
    const m = readMessage(wire)!
    expect(m.k === 'f' && m.frame).toMatchObject({ board: g.board, piece: g.piece, next: g.next, score: g.score, seq: g.attacks, sent: g.sent, dead: false })
    expect(readMessage(packAttack(5, 2, 4))).toEqual({ k: 'a', g: 5, seq: 2, lines: 4 })
    for (const bad of [null, 1, 'x', [], {}, { k: 'a', g: 5, q: 0, n: 1 }, { k: 'a', g: 5, q: 1.5, n: 1 }, { k: 'a', g: 5, q: 1, n: 999 }, { ...wire, b: 'zz' }, { ...wire, p: [9, 0, 0, 0] }, { ...wire, p: [1, 0, 1e9, 0] }, { ...wire, n: '99' }, { ...wire, a: null }, { ...wire, t: -1 }]) expect(readMessage(bad)).toBeNull()
  })
})

describe('攻击消息', () => {
  it('重复的忽略，乱序的照收', () => {
    const box = new Inbox()
    expect([box.attack(1, 2), box.attack(1, 2), box.attack(3, 4), box.attack(2, 1), box.attack(3, 4), box.attack(2, 1)]).toEqual([2, 0, 4, 1, 0, 0])
    expect([box.floor, box.base]).toEqual([3, 7])
  })
  it('丢掉的由快照补齐，补过以后迟到的原件不再算', () => {
    const box = new Inbox()
    box.attack(1, 2)
    expect(box.sync(3, 9)).toBe(7)
    expect([box.attack(2, 3), box.attack(3, 4), box.sync(3, 9), box.sync(2, 5)]).toEqual([0, 0, 0, 0])
    expect(box.attack(4, 1)).toBe(1)
  })
  it('中间丢一条、后一条先到：只补丢的那条', () => {
    const box = new Inbox()
    expect([box.attack(1, 2), box.attack(3, 4)]).toEqual([2, 4])
    expect(box.sync(2, 5)).toBe(3)
    expect([box.floor, box.base]).toEqual([3, 9])
    expect(Inbox.load(JSON.parse(JSON.stringify(box.save()))).sync(4, 11)).toBe(2)
  })
  it('一条既丢包又重复又乱序的线路，最后总量仍然相等', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = rngFrom(seed), box = new Inbox(), wire: Array<() => number> = []
      let total = 0, got = 0
      for (let seq = 1; seq <= 60; seq++) {
        const lines = 1 + Math.floor(rng() * 6), sum = (total += lines)
        if (rng() > 0.3) wire.push(() => box.attack(seq, lines))
        if (rng() > 0.7) wire.push(() => box.attack(seq, lines))
        if (rng() > 0.5) wire.push(() => box.sync(seq, sum))
      }
      for (let i = 0; i + 4 < wire.length; i++) { const j = i + Math.floor(rng() * 4); [wire[i], wire[j]] = [wire[j]!, wire[i]!] }
      for (const deliver of wire) got += deliver()
      got += box.sync(60, total)
      expect(got).toBe(total)
      expect(box.base).toBe(total)
    }
  })
  it('掉线计时：自己断线或页面被冻住的时间不算', () => {
    const s = new Silence(0)
    for (let t = 0; t <= 5000; t += 100) s.check(t, true)
    expect(s.check(5000, true)).toBe(5000)
    expect(s.check(5100, false)).toBe(0)
    for (let t = 5200; t <= 8000; t += 100) s.check(t, true)
    expect(s.check(8000, true)).toBe(2900)
    expect(s.check(60_000, true)).toBe(0) // 页面冻了 52 秒
    s.heard(60_500); expect(s.check(61_000, true)).toBe(500)
  })
})

describe('房间裁定', () => {
  const T0 = COUNTDOWN
  const open = (n = 2) => engine.init(seats(n), 7, {}, 0)
  const rep = (ms: number, sent = 0, clear = 0): Report => ({ ms, board: '', parts: [clear, 0, 0, 0], lines: 0, sent, combo: 0, quads: 0, spins: 0, pieces: 0 })
  const act = (s: State, seat: number, a: Action, now = T0 + 60_000) => { expect(engine.validate(s, seat, a, { rand: 1, now })).toBeNull(); return engine.reduce(s, seat, a, { rand: 1, now }).state }
  it('先顶死的输：另一方确认还活着就结束', () => {
    let s = act(open(), 0, { type: 'dead', me: rep(50_000, 3, 500), foe: rep(49_900, 1, 100) })
    expect(engine.result(s)).toBeNull()
    expect(engine.active(s)).toEqual([1])
    expect(engine.validate(s, 1, { type: 'alive', me: rep(49_000), foe: null }, { rand: 1, now: T0 })).toBeTruthy()
    s = act(s, 1, { type: 'alive', me: rep(50_200, 4, 900), foe: null })
    expect(engine.result(s)).toMatchObject({ winners: [1], scores: [500, 900] })
  })
  it('对方没有回应时到点自动结算，不会卡住', () => {
    const s = act(open(), 1, { type: 'dead', me: rep(50_000), foe: rep(49_900, 1, 100) }), due = engine.deadline!(s)!
    expect(due.seat).toBe(0)
    expect(engine.validate(s, 0, { type: 'settle' }, { rand: 1, now: due.at - 2000 })).toBeTruthy()
    expect(engine.result(act(s, due.seat, due.action, due.at))).toMatchObject({ winners: [0], scores: [100, 0] })
  })
  it('双方都顶死：撑得久的赢；同时则依次比发送、得分，都一样算平局，与上报先后无关', () => {
    const both = (a: Report, b: Report) => [[0, 1], [1, 0]].map((order) => { let s = open(); for (const seat of order) s = act(s, seat, { type: 'dead', me: seat ? b : a, foe: seat ? a : b }); return engine.result(s)!.winners })
    expect(both(rep(50_000, 9), rep(50_000 + TIE_MS + 5))).toEqual([[1], [1]])
    expect(both(rep(50_000, 9), rep(50_000 + TIE_MS))).toEqual([[0], [0]])
    expect(both(rep(50_000, 3, 100), rep(50_050, 3, 200))).toEqual([[1], [1]])
    expect(both(rep(50_000, 3, 200), rep(50_050, 3, 200))).toEqual([[0, 1], [0, 1]])
  })
  it('掉线超时可以判定，开局不久不行；对手已经出局不行', () => {
    const claim: Action = { type: 'claim', me: rep(30_000, 0, 50), foe: rep(9000, 0, 20) }
    expect(engine.validate(open(), 0, claim, { rand: 1, now: T0 + 1000 })).toBeTruthy()
    const s = act(open(), 0, claim, T0 + OFFLINE_LIMIT + 1000)
    expect(engine.result(s)).toMatchObject({ winners: [0], scores: [50, 20] })
    expect(engine.active(s)).toEqual([])
  })
  it('离开算输；双方都离开没有胜者', () => {
    const left = act(open(), 0, { type: 'quit' })
    expect(engine.result(act(left, 1, { type: 'alive', me: rep(10), foe: rep(5, 0, 30) }))).toMatchObject({ winners: [1], scores: [30, 0] })
    expect(engine.result(act(left, 1, { type: 'quit' }))!.winners).toEqual([])
    expect(engine.result(act(left, 1, { type: 'dead', me: rep(10), foe: null }))!.winners).toEqual([1])
  })
  it('离开、到点结算时夹带的成绩一概不收，这局照样能结束', () => {
    for (const me of [{}, { parts: 1 }, 1, [], rep(9000, 0, 99_999)]) for (const type of ['quit', 'settle'] as const) {
      const odd = { type, me, foe: me } as never
      if (type === 'quit') {
        const left = act(open(), 1, odd)
        expect(left.reports).toEqual([null, null])
        expect(engine.result(act(left, 0, { type: 'alive', me: rep(9999, 0, 10), foe: null }))).toMatchObject({ winners: [0], scores: [10, 0] })
      } else {
        const s = act(open(), 1, { type: 'dead', me: rep(50_000, 0, 20), foe: null })
        expect(engine.result(act(s, 0, odd, engine.deadline!(s)!.at))).toMatchObject({ winners: [0], scores: [0, 20] })
      }
    }
  })
  it('房间里只有一个人：顶死就结束，没有胜负', () => { expect(engine.result(act(open(1), 0, { type: 'dead', me: rep(1000, 0, 70), foe: null }))).toMatchObject({ winners: [], scores: [70] }) })
  it('畸形动作给出原因，不抛错', () => {
    const bad = [null, undefined, 1, 'dead', [], {}, { type: 'x' }, { type: 'dead' }, { type: 'dead', me: {}, foe: null }, { type: 'dead', me: { ...rep(1), parts: [1, 2, 3] }, foe: null }, { type: 'dead', me: { ...rep(1), ms: 1.5 }, foe: null }, { type: 'dead', me: { ...rep(1), board: '12' }, foe: null }, { type: 'dead', me: rep(1), foe: 5 }, { type: 'alive', me: null, foe: null }, { type: 'claim', me: rep(1) }]
    for (const a of bad) expect(typeof engine.validate(open(), 0, a as never, { rand: 1, now: T0 + 60_000 })).toBe('string')
    expect(validReport(rep(5))).toBe(true)
  })
  it('托管 = 退出：引擎契约完整，状态可序列化', () => { for (const n of [1, 2]) for (const difficulty of ['easy', 'normal', 'hard'] as const) for (const s of playToEnd(engine, n, { seeds: 3, difficulty })) expect(engine.result(s)!.scores).toHaveLength(n) })
  it('解说和得分构成都说得通', () => {
    const s = open(), foe = rep(9000, 1, 20)
    for (const a of [{ type: 'dead', me: rep(5000, 2, 700), foe }, { type: 'alive', me: rep(1), foe: null }, { type: 'claim', me: rep(1), foe }, { type: 'settle' }, { type: 'quit' }] as Action[]) {
      const e = tetris.explain(s, 0, a)
      expect(e.text.length).toBeGreaterThan(3)
      expect(e.text).not.toMatch(/undefined|NaN|null/)
    }
    let end = act(s, 0, { type: 'dead', me: { ...rep(50_000, 3), parts: [500, 50, 800, 33] }, foe })
    end = act(end, 1, { type: 'alive', me: { ...rep(50_200, 4), parts: [900, 0, 0, 12] }, foe: null })
    const rows = tetris.summarize(end).breakdown!.filter((r) => !('plain' in r && r.plain))
    for (const seat of [0, 1]) expect(rows.reduce((n, r) => n + r.values[seat]!, 0)).toBe(engine.result(end)!.scores![seat])
  })
})

describe('手势', () => {
  const g = () => { const x = new Gesture(); x.unit = 20; return x }
  it('拖动逐格移动，来回都跟手', () => {
    const a = g(); a.start(100, 100, 0)
    expect(a.move(145, 104, 50)).toEqual([{ key: 'right' }, { key: 'right' }])
    expect(a.move(118, 104, 90)).toEqual([{ key: 'left' }])
    expect(a.end(118, 104, 120)).toEqual([])
  })
  it('轻点旋转，快划硬降，上划暂存', () => {
    const a = g()
    a.start(50, 50, 0); expect(a.end(52, 51, 120)).toEqual([{ key: 'cw' }])
    a.start(50, 50, 0); a.move(52, 100, 60); expect(a.end(53, 130, 120)).toEqual([{ key: 'hard' }])
    a.start(50, 150, 0); a.move(52, 100, 60); expect(a.end(53, 90, 120)).toEqual([{ key: 'hold' }])
    a.start(50, 50, 0); expect(a.end(50, 50, 900)).toEqual([])
  })
  it('慢慢下拉是软降，松手停；被系统打断也会松开', () => {
    const a = g()
    a.start(50, 50, 0); a.move(50, 65, 200); expect(a.move(50, 90, 400)).toEqual([{ key: 'soft', down: true }])
    expect(a.end(50, 120, 700)).toEqual([{ key: 'soft', down: false }])
    a.start(50, 50, 0); a.move(50, 90, 400); expect(a.cancel()).toEqual([{ key: 'soft', down: false }])
    expect(a.cancel()).toEqual([])
  })
})

describe('机器人自动打', () => {
  it('单人连打多局：不抛错、不卡死，该消的行都会消', () => {
    let lines = 0
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Tetris(seed), go = drive(g, 45)
      for (let t = 0; t <= 120_000 && !g.dead; t += 100) { const before = g.time; go(t); if (!g.dead) expect(g.time).toBeGreaterThanOrEqual(before) }
      lines += g.lines
      expect(fullRows(g.board)).toEqual([])
      expect(g.pieces).toBeGreaterThan(80)
    }
    expect(lines).toBeGreaterThan(200)
  })
  it('两个机器人隔着糟糕的网络对打：总能分出胜负，双方对垃圾行数的认识一致', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = rngFrom(seed * 31), games = [new Tetris(seed, true), new Tetris(seed, true)], boxes = [new Inbox(), new Inbox()]
      const runs = games.map((g, i) => drive(g, i ? 55 : 75)), got = [0, 0]
      const line: Array<{ at: number; to: number; data: unknown }> = []
      const take = (to: number, data: unknown) => {
        const m = readMessage(JSON.parse(JSON.stringify(data)))!, box = boxes[to]!, seq = m.k === 'a' ? m.seq : m.frame.seq
        const lines = m.k === 'a' ? box.attack(m.seq, m.lines) : box.sync(m.frame.seq, m.frame.sent)
        got[to]! += lines
        if (lines) games[to]!.input({ t: games[to]!.time, junk: lines, hole: holeOf(seed, to, seq) })
      }
      let t = 0
      for (; t < 1_800_000 && !games.some((g) => g.dead); t += 50) {
        runs.forEach((go, i) => {
          go(t)
          const post = (data: unknown) => { if (rng() > 0.25) line.push({ at: t + rng() * 400, to: 1 - i, data }); if (rng() > 0.8) line.push({ at: t + rng() * 900, to: 1 - i, data }) }
          for (const e of games[i]!.drain()) if (e.type === 'attack') post(packAttack(seed, e.seq, e.lines))
          if (t % 100 === 0) post(packFrame(seed, t, games[i]!))
        })
        for (const m of line.splice(0).sort((a, b) => a.at - b.at)) if (m.at <= t) take(m.to, m.data); else line.push(m)
      }
      expect(games.some((g) => g.dead), `种子 ${seed} 打了半小时还没分出胜负`).toBe(true)
      games.forEach((g, i) => { take(1 - i, packFrame(seed, t, g)); expect(got[1 - i]).toBe(g.sent) })
    }
  })
})

describe('联机对局', () => {
  /** 两端共用的假线路：可以掐断，也可以按条丢弃 */
  class Wire {
    phase = 'open'
    lose: (data: { k: string }) => boolean = () => false
    peer: Wire | null = null
    private fn: ((data: unknown, from: string) => void) | null = null
    readonly sent: Array<{ k: string }> = []
    constructor(readonly id: string) {}
    get status() { return { phase: this.phase } }
    now() { return Date.now() }
    onRelay(_: string, fn: (data: unknown, from: string) => void) { this.fn = fn; return () => { this.fn = null } }
    relay(_: string, data: { k: string }) {
      if (this.phase !== 'open') return false
      this.sent.push(data)
      if (this.peer?.phase === 'open' && !this.lose(data)) this.peer.fn?.(JSON.parse(JSON.stringify(data)), this.id)
      return true
    }
  }
  const START = 1_800_000_000_000
  let store: Record<string, string> = {}
  beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(START); store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
  const pair = () => {
    const wires = [new Wire('u:1'), new Wire('u:2')] as const
    wires[0].peer = wires[1]; wires[1].peer = wires[0]
    const join = (seat: 0 | 1) => new Duel({ conn: wires[seat] as unknown as RoomConnection, seat, foe: wires[1 - seat]!.id, seed: 77, startAt: START + 1000 })
    return { wires, join, duels: [join(0), join(1)] as [Duel, Duel] }
  }
  const run = (duels: Duel[], ms: number, step = 50) => { for (let t = 0; t < ms; t += step) { vi.advanceTimersByTime(step); for (const d of duels) d.tick() } }
  const quad = (d: Duel) => { d.game.board = field('#.........', ...Array.from({ length: 4 }, () => '#########.')); d.game.piece = { type: I, rot: 1, x: 7, y: 8 }; d.game.input({ t: d.game.time, key: 'hard', down: true }) }

  it('倒计时结束才开始走；能看到对手的画面；攻击立刻送到', () => {
    const { duels } = pair()
    run(duels, 900); expect(duels[0].game.time).toBe(0)
    run(duels, 1100); expect(duels[0].game.time).toBe(1000)
    quad(duels[0]); run(duels, 200)
    expect(duels[0].game.sent).toBe(4)
    expect(duels[1].game.incoming).toBe(4)
    expect(duels[1].foe!.board).toEqual(duels[0].game.board)
  })
  it('攻击消息全丢、快照只到一部分，行数仍然补得上，缺口和正常送达一致', () => {
    const { duels, wires } = pair()
    let n = 0
    wires[0].lose = (d) => d.k === 'a' || n++ % 3 !== 0
    run(duels, 1100); quad(duels[0]); run(duels, 4000)
    expect(duels[1].game.pending).toMatchObject([{ lines: 4, hole: holeOf(77, 1, 1) }])
    run(duels, 4000); expect(duels[1].game.incoming).toBe(4) // 后面的快照不会重复补
  })
  it('页面被冻住 12 秒：回来一次追上真实时间，并给出说明；对手不会因此被误判掉线', () => {
    const { duels } = pair(), away: number[] = []
    duels[0].onAway = (ms) => away.push(ms)
    run(duels, 2000)
    const before = duels[0].game.piece!.y
    run([duels[1]], 12_000); expect(duels[1].silent).toBeGreaterThan(11_000)
    duels[0].tick()
    expect(duels[0].game.time).toBe(duels[1].game.time)
    expect(duels[0].game.piece!.y).toBeLessThan(before)
    expect(away.map(Math.round)).toEqual([12_000])
    expect(duels[0].silent).toBe(0)
    run(duels, 200); expect(duels[1].silent).toBeLessThan(500)
  })
  it('刷新页面：从存档接着打，离开的时间照样追上，断线期间的攻击也补上', () => {
    const { duels, join, wires } = pair()
    run(duels, 3000)
    const saved = duels[0].game.save()
    duels[1].dispose() // 存档只有一份，这里让两端错开写
    run([duels[0]], 1000)
    duels[0].dispose()
    quad(duels[1]); wires[0].phase = 'reconnecting'; run([duels[1]], 1000)
    store.afu_tetris_duel = JSON.stringify({ ...JSON.parse(store.afu_tetris_duel!), seat: 0, game: saved, inbox: new Inbox().save() })
    wires[0].phase = 'open'
    const back = join(0)
    expect(back.game.save()).toEqual(saved)
    run([back, duels[1]], 1200)
    expect(back.game.time).toBe(duels[1].game.time)
    expect(back.game.incoming).toBe(4)
  })
  it('该上报什么：顶死、对手先死、对手离开、掉线 20 秒', () => {
    const { duels, wires } = pair(), [a, b] = duels
    let s = engine.init(seats(2), 77, {}, START + 1000 - COUNTDOWN)
    const send = (d: Duel, seat: number) => { const action = d.verdict(s)!; const ctx = { rand: 1, now: Date.now() }; expect(engine.validate(s, seat, action, ctx)).toBeNull(); s = engine.reduce(s, seat, action, ctx).state; return action.type }
    run(duels, 15_000)
    expect([a.verdict(s), b.verdict(s)]).toEqual([null, null])
    const alive = s
    wires[0].phase = 'reconnecting'
    run(duels, OFFLINE_LIMIT - 1000); expect(b.verdict(s)).toBeNull()
    expect(a.silent).toBe(0) // 断的是自己，不能反过来说对手掉线
    run(duels, 1500); expect(send(b, 1)).toBe('claim')
    expect(engine.result(s)!.winners).toEqual([1])
    s = engine.reduce(alive, 0, { type: 'quit' }, { rand: 1, now: Date.now() }).state
    expect(send(b, 1)).toBe('alive')
    expect(engine.result(s)!.winners).toEqual([1])
    s = alive
    a.game.board = field(...Array.from({ length: 22 }, () => '###.######')); a.game.input({ t: a.game.time, key: 'hard', down: true })
    vi.advanceTimersByTime(50); a.tick()
    expect(send(a, 0)).toBe('dead')
    b.game.time = s.reports[0]!.ms + TIE_MS - 5; expect(b.verdict(s)).toBeNull()
    run([b], 200); expect(send(b, 1)).toBe('alive')
    expect(engine.result(s)!.winners).toEqual([1])
  })
})

describe('满行像关抽屉', () => {
  /** 只记画了哪些贴图、画在哪 */
  function screen(calm = false) {
    const drawn: number[][] = [], shapes: string[] = []
    const context: Record<string, unknown> = new Proxy({ canvas: { width: 0, height: 0, style: {} } } as Record<string, unknown>, {
      get: (t, k) => (k in t ? t[k as string] : k === 'drawImage' ? (_: unknown, x: number, y: number) => drawn.push([x, y]) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'fillRect' ? () => shapes.push(String(t.fillStyle)) : () => {}),
      set: (t, k, v) => { t[k as string] = v; return true },
    })
    const canvas = { width: 0, height: 0, style: {}, getContext: () => context }
    vi.stubGlobal('document', { createElement: () => canvas }); vi.stubGlobal('devicePixelRatio', 1)
    onTestFinished(() => { vi.unstubAllGlobals() })
    const stage = new Stage(canvas as never, false)
    stage.calm = calm
    stage.resize(10)
    const before = emptyBoard(), after = emptyBoard()
    before[0] = before[0]!.map(() => I); before[1]![0] = O; after[0]![0] = O
    const at = (ms: number) => { drawn.length = shapes.length = 0; stage.paint(1000 + ms, { board: after, piece: null, ghost: 0, lock: 0, incoming: 0, ripe: 0 }); return drawn.slice(1) } // 第一张是场地底图
    stage.clear([0], before, 1000)
    return { stage, at, shapes }
  }
  const bottom = (VISIBLE - 1) * 10
  it('整行往右推，后面跟着抽屉面板；没满的那行不动，放多久和原来一样', () => {
    const { stage, at, shapes } = screen()
    expect(at(10).filter(([, y]) => y === bottom).map(([x]) => x)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90])
    const mid = at(90), row = mid.filter(([, y]) => y === bottom).map(([x]) => x!)
    expect(row[0]).toBeGreaterThan(15)
    expect(Math.max(...row)).toBeLessThan(WIDTH * 10)
    expect(shapes).toContain('#c98f4c')
    expect(mid).toContainEqual([0, bottom - 10])
    expect(at(149).filter(([, y]) => y === bottom)).toHaveLength(0)
    expect(stage.busy(1149)).toBe(true)
    at(250)
    expect(stage['cleared' as never]).toBeNull()
  })
  it('减少动态效果：只亮一下，不推', () => {
    const { at } = screen(true)
    expect(at(120).filter(([, y]) => y === bottom).map(([x]) => x)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90])
  })
})
