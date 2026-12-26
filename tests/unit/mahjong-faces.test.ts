import { expect, it } from 'vitest'
import { faces } from '../../src/games/mahjong/faces'

it('牌面只用小游戏可解析的路径，所有点落在 100 × 136 牌框内', () => {
  expect(faces).toHaveLength(34)
  for (const face of faces) {
    expect(face.length).toBeGreaterThan(0)
    for (const layer of face) {
      expect(layer.d).toMatch(/^M[MLQCaZ0-9 .-]+$/)
      if (layer.stroke) expect(layer.width).toBeGreaterThan(0)
      for (const [, command, values] of layer.d.matchAll(/([MLQC])([^MLQCaZ]+)/g)) {
        const points = values!.trim().split(/\s+/).map(Number)
        expect(points).toHaveLength(command === 'C' ? 6 : command === 'Q' ? 4 : 2)
        expect(points.every((v, i) => v >= 0 && v <= (i % 2 ? 136 : 100))).toBe(true)
      }
    }
  }
})

it('同色合笔后，二至九筒的双环数、二至九条的竹竿数仍与牌值吻合', () => {
  for (let rank = 2; rank <= 9; rank++) {
    const circles = faces[8 + rank]!
    const sticks = faces[17 + rank]!.filter(layer => layer.fill !== 'none')
    const paths = (layers: typeof circles) => layers.reduce((n, layer) => n + layer.d.split('M').length - 1, 0)
    expect(paths(circles)).toBe(2 * rank)
    expect(paths(sticks)).toBe(rank)
  }
})
