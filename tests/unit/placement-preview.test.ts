import { describe, expect, it } from 'vitest'
import { plotPreview } from '../../src/games/shared/parcelPreview'
import { place } from '../../src/games/shared/parcel'
import { points as valley } from '../../src/games/valley/engine'
import { points as market } from '../../src/games/nightfair/engine'
import { engine, orders } from '../../src/games/tinfort/engine'
import { previewOrder } from '../../src/games/tinfort/preview'
import { start } from './helpers'

describe('摆放预览', () => {
  it('溪谷既算新地形本身，也算原有动物的栖息条件升级', () => {
    const board = Array(16).fill(-1)
    board[0] = 3 // 水鹿
    board[1] = 2 // 草地
    const hint = plotPreview(board, 0, valley)!
    expect(hint.best).toEqual([4])
    expect(hint.linked).toEqual([0])
    expect(hint.gains[4]).toBe(6)
    expect(hint.text).toContain('邻格加成 +5')
    expect(plotPreview(board, 0, valley, 2)?.focus).toBe(2)
    expect(board[4]).toBe(-1)
  })

  it('夜市一次凑出整排、整列和灯铺相邻加成', () => {
    const board = [-1, 1, -1, 4, -1, 2, -1, 1, -1]
    const hint = plotPreview(board, 1, market)!
    expect(hint.best).toEqual([4])
    expect(hint.gains[4]).toBe(16)
    expect(hint.text).toContain('横排三种、竖列同类、灯铺 +1')
    expect(new Set(hint.linked)).toEqual(new Set([1, 3, 5, 7]))
  })

  it('全部空格平分时不圈满全盘，填满后不再高亮', () => {
    expect(plotPreview(Array(9).fill(-1), 1, market)?.best).toEqual([])
    expect(plotPreview(Array(16).fill(1), 2, valley)).toBeNull()
  })

  it('每个候选落点均用原有计分函数核对，不能推荐已占用格', () => {
    for (const [size, count, points] of [[16, 6, valley], [9, 5, market]] as const) {
      const board = Array(size).fill(-1)
      for (let at = 0; at < size; at++) {
        for (let tile = 0; tile < count; tile++) {
          const p = plotPreview(board, tile, points)!
          for (let i = at; i < size; i++) {
            expect(p.gains[i]).toBe(points(place(board, i, tile)) - points(board))
          }
          expect(p.gains[p.focus < 0 ? at : p.focus]).toBe(Math.max(...p.gains))
          expect(p.best.every(i => board[i] < 0 && p.gains[i] === Math.max(...p.gains))).toBe(true)
        }
        board[at] = at % count
      }
    }
  })
})

describe('铁皮前线战况预判', () => {
  it('两路夹击准确预览守军，不能把未确认操作写回原局面', () => {
    const { state } = start(engine, 2)
    state.units[1] = 1
    state.units[4] = 1
    state.units[5] = -3
    state.scores = [3, 4]
    const action = orders(state, 0).find(a => a.at === 5)!
    const hint = previewOrder(state, 0, action)
    expect(hint.support).toEqual([1, 4])
    expect(hint.text).toContain('夹击 · 守军 3 → 1 队')
    expect(state.units[5]).toBe(-3)
    state.units[5] = -2
    expect(previewOrder(state, 0, action).text).toContain('占领 +3 分')
  })

  it('远射清空阵地不自动占领，剩余炮弹仅作预告', () => {
    const { state } = start(engine, 2)
    state.units[15] = -1
    const action = orders(state, 0).find(a => a.at === 15)!
    expect(previewOrder(state, 0, action)).toEqual({ support: [], text: '清空不占领 · 余炮 1' })
    expect(state.ammo[0]).toBe(2)
  })
})
