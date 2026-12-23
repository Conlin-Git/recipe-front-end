/**
 * 地形块表：24 种共 72 张。
 * 边按 上右下左 编号 0–3；草地用「半边」描述连通：第 s 条边顺时针先遇到的半边是 2s，后遇到的是 2s+1，
 * 所以 0 上左、1 上右、2 右上、3 右下、4 下右、5 下左、6 左下、7 左上。
 */
export type FeatKind = 'city' | 'road' | 'cloister' | 'field'
export const KINDS: readonly FeatKind[] = ['city', 'road', 'cloister', 'field']
export const KIND_NAMES: Record<FeatKind, string> = { city: '城', road: '路', cloister: '修道院', field: '草地' }
/** 边的种类 */
export const CITY = 0, ROAD = 1, GRASS = 2
export type Edge = 0 | 1 | 2
export const EDGE_NAMES = ['城', '路', '草'] as const

export interface Feature {
  kind: FeatKind
  /** 城和路伸到哪几条边 */
  sides: readonly number[]
  /** 草地占哪几个半边 */
  halves: readonly number[]
  /** 草地在这一块里挨着哪几座城（本块特征序号） */
  cities: readonly number[]
  shield: boolean
}
export interface TileType { id: string; name: string; count: number; edges: readonly Edge[]; feats: readonly Feature[]; /** 转几下算不同：1 四面一样，2 对称，4 都不同 */ turns: 1 | 2 | 4 }

const city = (sides: number[], shield = false): Feature => ({ kind: 'city', sides, halves: [], cities: [], shield })
const road = (...sides: number[]): Feature => ({ kind: 'road', sides, halves: [], cities: [], shield: false })
const abbey = (): Feature => ({ kind: 'cloister', sides: [], halves: [], cities: [], shield: false })
const field = (halves: number[], ...cities: number[]): Feature => ({ kind: 'field', sides: [], halves, cities, shield: false })
const ALL = [0, 1, 2, 3, 4, 5, 6, 7]

function type(id: string, name: string, count: number, code: string, feats: Feature[], turns: 1 | 2 | 4 = 4): TileType {
  return { id, name, count, edges: [...code].map((c) => 'CRF'.indexOf(c) as Edge), feats, turns }
}

export const TYPES: readonly TileType[] = [
  type('A', '路边修道院', 2, 'FFRF', [abbey(), road(2), field(ALL)]),
  type('B', '田间修道院', 4, 'FFFF', [abbey(), field(ALL)], 1),
  type('C', '王城', 1, 'CCCC', [city([0, 1, 2, 3], true)], 1),
  type('D', '城外大道', 4, 'CRFR', [city([0]), road(1, 3), field([2, 7], 0), field([3, 4, 5, 6])]),
  type('E', '城边草地', 5, 'CFFF', [city([0]), field([2, 3, 4, 5, 6, 7], 0)]),
  type('F', '带盾长城', 2, 'FCFC', [city([1, 3], true), field([0, 1], 0), field([4, 5], 0)], 2),
  type('G', '长城', 1, 'FCFC', [city([1, 3]), field([0, 1], 0), field([4, 5], 0)], 2),
  type('H', '两城对望', 3, 'CFCF', [city([0]), city([2]), field([2, 3, 6, 7], 0, 1)], 2),
  type('I', '两城相邻', 2, 'CCFF', [city([0]), city([1]), field([4, 5, 6, 7], 0, 1)]),
  type('J', '城外右弯路', 3, 'CRRF', [city([0]), road(1, 2), field([2, 5, 6, 7], 0), field([3, 4])]),
  type('K', '城外左弯路', 3, 'CFRR', [city([0]), road(2, 3), field([2, 3, 4, 7], 0), field([5, 6])]),
  type('L', '城外三岔口', 3, 'CRRR', [city([0]), road(1), road(2), road(3), field([2, 7], 0), field([3, 4]), field([5, 6])]),
  type('M', '带盾城角', 2, 'CFFC', [city([0, 3], true), field([2, 3, 4, 5], 0)]),
  type('N', '城角', 3, 'CFFC', [city([0, 3]), field([2, 3, 4, 5], 0)]),
  type('O', '带盾城角弯路', 2, 'CRRC', [city([0, 3], true), road(1, 2), field([2, 5], 0), field([3, 4])]),
  type('P', '城角弯路', 3, 'CRRC', [city([0, 3]), road(1, 2), field([2, 5], 0), field([3, 4])]),
  type('Q', '带盾大城', 1, 'CCFC', [city([0, 1, 3], true), field([4, 5], 0)]),
  type('R', '大城', 3, 'CCFC', [city([0, 1, 3]), field([4, 5], 0)]),
  type('S', '带盾城门', 2, 'CCRC', [city([0, 1, 3], true), road(2), field([4], 0), field([5], 0)]),
  type('T', '城门', 1, 'CCRC', [city([0, 1, 3]), road(2), field([4], 0), field([5], 0)]),
  type('U', '直路', 8, 'RFRF', [road(0, 2), field([1, 2, 3, 4]), field([0, 5, 6, 7])], 2),
  type('V', '弯路', 9, 'FFRR', [road(2, 3), field([0, 1, 2, 3, 4, 7]), field([5, 6])]),
  type('W', '三岔口', 4, 'FRRR', [road(1), road(2), road(3), field([0, 1, 2, 7]), field([3, 4]), field([5, 6])]),
  type('X', '十字路口', 1, 'RRRR', [road(0), road(1), road(2), road(3), field([0, 7]), field([1, 2]), field([3, 4]), field([5, 6])], 1),
]
export const typeIndex = (id: string) => TYPES.findIndex((t) => t.id === id)
export const START = typeIndex('D')
export const TILE_TOTAL = TYPES.reduce((n, t) => n + t.count, 0)
/** 快速局用的张数，含起始块 */
export const QUICK_TOTAL = 45
export const MEN = 7
export const MAX_FEATS = Math.max(...TYPES.map((t) => t.feats.length))

/** 某种块转 r 下以后，四条边、每条边上的城或路、每个半边上的草地。没有就是 -1 */
export interface Turned { edges: readonly Edge[]; side: readonly number[]; half: readonly number[] }
export const TURNED: ReadonlyArray<readonly Turned[]> = TYPES.map((t) => [0, 1, 2, 3].map((r) => {
  const edges = [0, 1, 2, 3].map((s) => t.edges[(s + 4 - r) % 4]!)
  const side = [0, 1, 2, 3].map((s) => t.feats.findIndex((f) => f.sides.includes((s + 4 - r) % 4)))
  const half = ALL.map((h) => t.feats.findIndex((f) => f.halves.includes((h + 8 - 2 * r) % 8)))
  return { edges, side, half }
}))
export const STEP: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]]
