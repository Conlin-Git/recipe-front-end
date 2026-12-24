/** 桌景里的田：自己每拼一块，桌上就长出一片，两半各是那块地的两种地形。先长电脑和手机上都露得出来的那几片。 */
import type { Cell } from '../shared/polyomino'
import { dominoOf, type Terrain } from './data'
import type { Kingdom } from './rules'

type XY = readonly [x: number, y: number]
export interface Acre { key: string; kind: Terrain; d: string; /** 庄稼长在哪几处 */ sprouts: XY[] }
const COLS = 6, ROWS = 4
/** 田埂的交点：规整的格子上加一点固定的起伏，像从高处看下去的田 */
const knot = (i: number, j: number): XY => [Math.round(i * 206 - 18 + 26 * Math.sin(i * 2.1 + j * 1.7)), Math.round(46 + j * 192 + 20 * Math.sin(i * 1.3 + j * 2.9))]
const mix = ([a, b]: XY, [c, d]: XY, t: number): XY => [Math.round(a + (c - a) * t), Math.round(b + (d - b) * t)]
const loop = (points: readonly XY[]) => `M${points.map((p) => p.join(' ')).join('L')}Z`

/** 长的先后 [列, 行]：手机只看得见中间两列，电脑上中间又被棋盘挡住，所以两边交替着来 */
const ORDER: readonly Cell[] = [[2, 3], [0, 3], [3, 3], [5, 3], [2, 1], [0, 0], [3, 1], [5, 0], [1, 3], [4, 3], [0, 1], [5, 1], [2, 0], [3, 0], [1, 0], [4, 0], [1, 1], [4, 1], [0, 2], [5, 2], [1, 2], [4, 2], [2, 2], [3, 2]]
const PLOTS = ORDER.map(([i, j]) => { const a = knot(i, j), b = knot(i + 1, j), c = knot(i + 1, j + 1), d = knot(i, j + 1); return { a, b, c, d, top: mix(a, b, 0.5), low: mix(d, c, 0.5) } })
/** 还没长出来的地，只有田埂 */
export const RIDGES = Array.from({ length: COLS * ROWS }, (_, n) => { const i = n % COLS, j = Math.floor(n / COLS); return loop([knot(i, j), knot(i + 1, j), knot(i + 1, j + 1), knot(i, j + 1)]) }).join('')

const SPOTS = [[0.3, 0.42], [0.72, 0.5], [0.46, 0.86]] as const
export const acresOf = (kingdom: Kingdom): Acre[] => kingdom.tiles.slice(0, PLOTS.length).flatMap(({ id }, n) => {
  const { a, b, c, d, top, low } = PLOTS[n]!
  return ([[a, top, low, d], [top, b, c, low]] as const).map(([p, q, r, s], half) => ({ key: `${id}-${half}`, kind: dominoOf(id).halves[half]!.kind, d: loop([p, q, r, s]), sprouts: SPOTS.map(([u, v]) => mix(mix(p, q, u), mix(s, r, u), v)) }))
})
