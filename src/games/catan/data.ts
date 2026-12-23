/** 海岛的静态数据：棋盘网格、资源、造价与发展卡。纯数据，界面与引擎共用。 */
import { buildGrid, coastEdges, hexagon } from '../core/hex'

export const GRID = buildGrid(hexagon(2))
/** 海岸线 30 条边，顺时针排列 */
export const COAST = coastEdges(GRID)

export const BRICK = 0, WOOD = 1, WOOL = 2, GRAIN = 3, ORE = 4
export const RES_NAME = ['砖', '木', '羊毛', '麦', '矿'] as const
export const LAND_NAME = ['丘陵', '森林', '草场', '麦田', '山地'] as const
/** 每种地形的数量：丘陵 3、森林 4、草场 4、麦田 4、山地 3，另有 1 块沙漠（-1） */
export const LAND_COUNT = [3, 4, 4, 4, 3] as const
export const NUMBERS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12] as const
/** 点数出现的权重：36 种掷法里有几种 */
export const pips = (n: number) => (n ? 6 - Math.abs(7 - n) : 0)

/** 港口：0–4 为该资源 2:1，5 为任意资源 3:1 */
export const ANY_PORT = 5
export const PORTS = [5, 5, 5, 5, 0, 1, 2, 3, 4] as const

export const COST = {
  road: [1, 1, 0, 0, 0],
  town: [1, 1, 1, 1, 0],
  city: [0, 0, 0, 2, 3],
  card: [0, 0, 1, 1, 1],
} as const
export type Build = keyof typeof COST
export const BUILD_NAME: Record<Build, string> = { road: '路', town: '村庄', city: '城市', card: '发展卡' }
export const LIMIT = { road: 15, town: 5, city: 4 } as const
export const BANK_EACH = 19

export const KNIGHT = 0, POINT = 1, ROADS = 2, PLENTY = 3, MONOPOLY = 4
export const CARD_COUNT = [14, 5, 2, 2, 2] as const
export const CARDS: ReadonlyArray<{ name: string; text: string }> = [
  { name: '骑士', text: '移动强盗并抢一张牌。掷骰前也能用。' },
  { name: '胜利点', text: '算 1 分，只有你自己看得到。' },
  { name: '修路', text: '免费铺两条路。' },
  { name: '丰收', text: '从银行任选两张资源。' },
  { name: '垄断', text: '说出一种资源，其他人把它全部交给你。' },
]
export const MAX_OFFERS = 3
export const HAND_LIMIT = 7
