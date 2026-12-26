import { describe, expect, it } from 'vitest'
import { tableBubbleBox } from '../../src/components/games/tableBubbles'

const area = { left: 94, top: 8, right: 797, bottom: 366 }
const size = { width: 230, height: 58 }
describe('牌桌气泡', () => {
  it('横屏避开左桌沿、刘海、手牌和按钮，头像在边上也不溢出', () => {
    const seat = { left: 8, right: 40, top: 286, bottom: 318 }
    const keep = [{ left: 94, right: 797, top: 220, bottom: 366 }]
    const box = tableBubbleBox(area, size, seat, keep)!
    expect(box.bottom).toBeLessThan(220)
    expect(box.left).toBeGreaterThan(area.left)
    expect(box.top).toBeGreaterThan(area.top)
  })

  it('桌内独立转屏后避开侧边的手牌和居中响应区', () => {
    const board = { left: 0, top: 92, right: 390, bottom: 810 }
    const rack = { left: 296, top: 92, right: 390, bottom: 810 }
    const controls = { left: 5, top: 105, right: 290, bottom: 213 }
    const first = tableBubbleBox(board, size, undefined, [rack, controls])!
    const next = tableBubbleBox(board, size, undefined, [rack, controls, first])!
    expect(first.right).toBeLessThan(rack.left)
    expect(first.top).toBeGreaterThan(controls.bottom)
    expect(next.top).toBeGreaterThan(first.bottom)
    expect(next.bottom).toBeLessThan(board.bottom)
  })

  it('优先在头像旁展示，无位置时不遮挡桌面', () => {
    const seat = { left: 200, right: 232, top: 8, bottom: 40 }
    const box = tableBubbleBox(area, size, seat, [])!
    expect((box.left + box.right) / 2).toBe(216)
    expect(box.top).toBeGreaterThan(seat.bottom)
    expect(tableBubbleBox(area, size, seat, [area])).toBeNull()
  })
})
