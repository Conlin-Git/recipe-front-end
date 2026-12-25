/** 领地游戏的静态数据：板块表、领地图、计分表与说明文字。纯数据，界面与引擎共用。 */
import { buildGrid, hexagon, regions } from '../core/hex'

export type Kind = 'building' | 'ship' | 'pasture' | 'cloister' | 'castle' | 'mine'
export const KINDS: readonly Kind[] = ['building', 'ship', 'pasture', 'cloister', 'castle', 'mine']
export const KIND_NAME: Record<Kind, string> = { building: '建筑', ship: '船', pasture: '牧场', cloister: '修道院', castle: '城堡', mine: '矿场' }
export interface Tile { kind: Kind; sub: number; n: number }

export const AREA = [0, 1, 3, 6, 10, 15, 21, 28, 36] as const
export const PHASE_BONUS = [10, 8, 6, 4, 2] as const
export const PHASE_NAME = ['一', '二', '三', '四', '五'] as const
export const GOODS_NAME = ['葡萄酒', '呢绒', '盐', '奶酪', '木桶', '香料'] as const
export const ANIMAL_NAME = ['牛', '羊', '猪', '鸡'] as const

// ---------------- 板块：164 块，编号即下标 ----------------
/** 每种动物 7 块：前 5 块进普通牌堆，后 2 块进黑市 */
const HERD = [2, 2, 3, 3, 4, 3, 4]
export const TILES: readonly Tile[] = [
  ...Array.from({ length: 56 }, (_, i): Tile => ({ kind: 'building', sub: Math.floor(i / 7), n: 0 })),
  ...Array.from({ length: 28 }, (_, i): Tile => ({ kind: 'pasture', sub: Math.floor(i / 7), n: HERD[i % 7]! })),
  ...Array.from({ length: 26 }, (): Tile => ({ kind: 'ship', sub: 0, n: 0 })),
  ...Array.from({ length: 16 }, (): Tile => ({ kind: 'castle', sub: 0, n: 0 })),
  ...Array.from({ length: 12 }, (): Tile => ({ kind: 'mine', sub: 0, n: 0 })),
  ...Array.from({ length: 26 }, (_, i): Tile => ({ kind: 'cloister', sub: i, n: 0 })),
]
export const FIRST: Record<Kind, number> = { building: 0, pasture: 56, ship: 84, castle: 110, mine: 126, cloister: 138 }
/** 各类板块里进入中央黑市的数量，合计 40 = 每阶段最多 8 块 × 5 */
export const BLACK_COUNT: Record<Kind, number> = { building: 16, ship: 6, pasture: 8, cloister: 6, castle: 2, mine: 2 }
export const isTile = (id: unknown): id is number => Number.isInteger(id) && (id as number) >= 0 && (id as number) < TILES.length

/**
 * 仓库货位：每个仓库前 2 / 3 / 4 个货位分别用于 2 / 3 / 4 人局。
 * 3 人局时 6 号仓库的城堡位在第二、四阶段换成矿场。
 */
export const DEPOT_SLOTS: readonly (readonly Kind[])[] = [
  ['building', 'ship', 'pasture', 'mine'],
  ['building', 'cloister', 'ship', 'pasture'],
  ['castle', 'pasture', 'building', 'cloister'],
  ['building', 'ship', 'cloister', 'building'],
  ['building', 'cloister', 'building', 'ship'],
  ['mine', 'pasture', 'castle', 'building'],
]

// ---------------- 建筑 ----------------
export const WAREHOUSE = 0, CARPENTER = 1, CHURCH = 2, MARKET = 3, INN = 4, BANK = 5, CITY_HALL = 6, TOWER = 7
export const BUILDINGS: ReadonlyArray<{ name: string; text: string }> = [
  { name: '货栈', text: '马上卖掉一种货物，不用骰子。' },
  { name: '木工坊', text: '从任意编号仓库拿一块建筑。' },
  { name: '礼拜堂', text: '从任意编号仓库拿一块城堡、矿场或修道院。' },
  { name: '集市', text: '从任意编号仓库拿一块船或牧场。' },
  { name: '客栈', text: '得 4 个工人。' },
  { name: '钱庄', text: '得 2 银。' },
  { name: '市政厅', text: '再放一块暂存区里的板块，不看骰点，效果照常触发。' },
  { name: '瞭望塔', text: '马上得 4 分。' },
]

// ---------------- 修道院：26 块各不相同 ----------------
export const TWIN = 0, MINE_WORKER = 1, SELL_SILVER = 2, SELL_WORKER = 3, SHIP_TWO = 4, BUY_ANY = 5, HERD_PLUS = 6, WORKER_TWO = 7
export const ADJ_BUILDING = 8, ADJ_RIVER = 9, ADJ_CROWN = 10, ADJ_TAKE = 11, WORK_SILVER = 12, WORK_FOUR = 13
export const END_SOLD_TYPES = 14, END_BUILDING = 15, END_ANIMALS = 23, END_SOLD = 24, END_BONUS = 25
export const CLOISTERS: ReadonlyArray<{ name: string; text: string }> = [
  { name: '双坊', text: '同一片城区可以放重复的建筑。' },
  { name: '矿工会', text: '每个阶段结束时，每座矿场另给 1 个工人。' },
  { name: '银秤', text: '每次卖货得 2 银，而不是 1 银。' },
  { name: '脚夫', text: '每次卖货另得 1 个工人。' },
  { name: '双桅', text: '放船时，点一个仓库，连下一号仓库的货物一起搬（6 号的下一号是 1 号）。' },
  { name: '通行证', text: '花 2 银买板块时，六个编号仓库也能买。' },
  { name: '牧人', text: '牧场计分时，每块参与计分的牧场多 1 分。' },
  { name: '巧匠', text: '每个工人最多可以把骰点调整 2 点。' },
  { name: '营造尺', text: '放建筑时，骰点可以免费 ±1。' },
  { name: '河牧令', text: '放船和牧场时，骰点可以免费 ±1。' },
  { name: '王冠令', text: '放城堡、矿场和修道院时，骰点可以免费 ±1。' },
  { name: '采办', text: '从仓库拿板块时，骰点可以免费 ±1。' },
  { name: '工钱', text: '用骰子雇工人时，另得 1 银。' },
  { name: '大工坊', text: '用骰子雇工人时，得 4 个而不是 2 个。' },
  { name: '商路', text: '终局：卖出过的每种货物 3 分。' },
  ...BUILDINGS.map((b) => ({ name: `${b.name}账簿`, text: `终局：领地里每座${b.name} 4 分。` })),
  { name: '百兽图', text: '终局：领地里每种动物 4 分。' },
  { name: '货单', text: '终局：卖出过的每块货物 1 分。' },
  { name: '勋章', text: '终局：每枚颜色奖励 2 分。' },
]
export function describe(id: number): { name: string; text: string } {
  const t = TILES[id]!
  if (t.kind === 'building') return BUILDINGS[t.sub]!
  if (t.kind === 'cloister') return { name: `修道院 · ${CLOISTERS[t.sub]!.name}`, text: CLOISTERS[t.sub]!.text }
  if (t.kind === 'pasture') return { name: `${ANIMAL_NAME[t.sub]} × ${t.n}`, text: `马上得 ${t.n} 分；同一片牧场里已有的${ANIMAL_NAME[t.sub]}全部再计一次分。` }
  if (t.kind === 'ship') return { name: '船', text: '搬走一个仓库的货物（最多存 3 种，超过时先装数量多的），并在航线上前进一格，下轮更早行动。' }
  if (t.kind === 'castle') return { name: '城堡', text: '马上再执行一个动作，骰点随你定。' }
  return { name: '矿场', text: '每个阶段结束时得 1 银。' }
}

// ---------------- 领地 ----------------
export const GRID = buildGrid(hexagon(3))
export const CENTER = 18
const LETTER: Record<string, Kind> = { B: 'building', S: 'ship', P: 'pasture', K: 'cloister', H: 'castle', M: 'mine' }
export interface Land { name: string; kinds: Kind[]; dice: number[]; regionOf: number[]; regions: number[][]; byKind: Record<Kind, number[]> }
/**
 * 六张领地：每张都是 12 建筑、6 船、6 牧场、6 修道院、4 城堡、3 矿场，骰点 1–6 均匀分布，
 * 相邻格子点数不同，正中央是 6 点的起始城堡。分区大小各不相同，决定了打法偏向。
 */
export const LANDS: readonly Land[] = ([
  ['双河谷', 'BPPB PMMPB BBKKPH HKBHBPS KKKBBS MSSBS SHBB', '1246 54632 313215 4526363 164514 52165 6342'],
  ['长堤', 'MMPP MBBBK KBBBBB HKKHPHP BHBBPP SBKKS SSSS', '6415 21636 154512 3436356 624124 43253 6512'],
  ['北原牧地', 'PPKB HKPBB KKBBSH KKBHSBM BMBPPB BHPSS BSSM', '2146 43635 254521 6126436 531351 42463 6512'],
  ['三镇', 'SSHP SKKPH SKPPBB SBBHPBB BBBPMS KKMBM BKBH', '6312 51563 463152 2146464 523521 34615 6234'],
  ['河湾', 'SSSS BPBBK BPBSKH BBBHSPP KKHPBP HKBBM KBMM', '4256 35621 421345 5636163 252451 13163 6424'],
  ['修院岭', 'PHBB PBBKB BHBBKM BBKHKMB MHKKBS SSPPS SPPS', '3125 24613 651362 4246515 632346 14653 5142'],
] as const).map(([name, colors, digits]) => {
  const kinds = [...colors.replaceAll(' ', '')].map((c) => LETTER[c]!)
  const { of, list } = regions(GRID, kinds)
  const byKind = Object.fromEntries(KINDS.map((k) => [k, kinds.flatMap((x, i) => (x === k ? [i] : []))])) as Record<Kind, number[]>
  return { name, kinds, dice: [...digits.replaceAll(' ', '')].map(Number), regionOf: of, regions: list, byKind }
})
