/**
 * 原创的 24 城环线铁路图。只是示意：城市位置大致按方位摆开，线路、长度、颜色都是为了好玩而设计的，
 * 不对应真实铁路，也不表示任何边界。
 */

/** 车厢颜色：0 红、1 蓝、2 绿、3 黄、4 黑，5 是彩虹机车（万能） */
export type Color = 0 | 1 | 2 | 3 | 4
export const COLORS: Color[] = [0, 1, 2, 3, 4]
export const LOCO = 5
export const KINDS = 6
export const COLOR_NAME = ['红', '蓝', '绿', '黄', '黑', '彩虹机车']
export const COLOR_KEY = ['red', 'blue', 'green', 'yellow', 'black', 'loco']
export const cardLabel = (kind: number) => (kind === LOCO ? '彩虹机车' : `${COLOR_NAME[kind]}色车厢`)

/**
 * 每色 20 张、机车 14 张，共 114 张。5 人局里人均手牌约 9 张、五张明牌，还能剩下一半在牌堆和弃牌里流转：
 * 实测 5 个大师对局，牌堆加弃牌从没少于 5 张，一局洗牌约 2 次；92 张时会有 5% 的步数断流。
 */
export const PER_COLOR = 20
export const LOCOS = 14
export const DECK: number[] = [...COLORS.flatMap((c) => Array<number>(PER_COLOR).fill(c)), ...Array<number>(LOCOS).fill(LOCO)]

/** 画布设计尺寸 */
export const MAP_W = 960
export const MAP_H = 800

export interface City {
  name: string
  /** 地图缩得很小时用的简称 */
  short: string
  x: number
  y: number
  /** 城市名贴着站点的哪一侧：-1 到 1，横竖至少一个是 ±1。由脚本挑出不压铁轨的方位 */
  sx: number
  sy: number
}
const city = (name: string, short: string, x: number, y: number, sx: number, sy: number): City => ({ name, short, x, y, sx, sy })
export const CITIES: City[] = [
  city('乌鲁木齐', '乌', 112, 140, 0, -1),
  city('库尔勒', '库', 102, 322, -0.625, 1),
  city('敦煌', '敦', 272, 238, 0.7, -1),
  city('格尔木', '格', 222, 440, -1, 1),
  city('兰州', '兰', 402, 360, 1, -0.625),
  city('银川', '银', 440, 232, -0.6, -1),
  city('包头', '包', 566, 152, -0.5, -1),
  city('海拉尔', '海', 716, 56, 0, -1),
  city('哈尔滨', '哈', 884, 100, -1, 1),
  city('沈阳', '沈', 862, 248, 1, 0),
  city('北京', '京', 706, 220, 1, -1),
  city('青岛', '青', 806, 368, 1, 0),
  city('郑州', '郑', 654, 374, -1, -1),
  city('西安', '西', 530, 384, 1, 1),
  city('成都', '蓉', 370, 536, -1, 0.625),
  city('重庆', '渝', 504, 580, -1, 1),
  city('武汉', '汉', 668, 520, -1, -1),
  city('南京', '宁', 800, 492, -1, -1),
  city('上海', '沪', 894, 556, 0.5, -1),
  city('长沙', '湘', 646, 640, -1, -1),
  city('厦门', '厦', 832, 684, 1, 1),
  city('广州', '穗', 712, 748, -1, 0.875),
  city('昆明', '昆', 330, 714, 0, 1),
  city('南宁', '邕', 520, 744, 0, 1),
]

/** 一段连接：[起点, 终点, 长度, 每条轨的颜色（灰 = 任意单一颜色）, 弯曲程度] */
const LINKS: Array<[string, string, number, string, number?]> = [
  ['乌鲁木齐', '库尔勒', 3, '黄'],
  ['乌鲁木齐', '敦煌', 4, '蓝'],
  ['乌鲁木齐', '包头', 6, '灰', -20],
  ['库尔勒', '敦煌', 4, '灰'],
  ['库尔勒', '格尔木', 4, '黑'],
  ['敦煌', '银川', 4, '黄'],
  ['敦煌', '兰州', 4, '红'],
  ['格尔木', '兰州', 5, '绿'],
  ['格尔木', '成都', 4, '灰'],
  ['格尔木', '昆明', 6, '黄', 26],
  ['兰州', '银川', 3, '灰'],
  ['兰州', '西安', 2, '黄'],
  ['兰州', '成都', 4, '黑'],
  ['银川', '包头', 3, '蓝'],
  ['银川', '西安', 4, '绿'],
  ['包头', '海拉尔', 4, '绿'],
  ['包头', '北京', 3, '红黑'],
  ['海拉尔', '哈尔滨', 4, '红'],
  ['海拉尔', '北京', 4, '灰'],
  ['哈尔滨', '沈阳', 3, '黄'],
  ['沈阳', '北京', 4, '蓝'],
  ['沈阳', '青岛', 3, '灰'],
  ['北京', '青岛', 4, '绿'],
  ['北京', '郑州', 4, '绿黄'],
  ['青岛', '郑州', 3, '蓝'],
  ['青岛', '南京', 2, '灰'],
  ['郑州', '西安', 2, '黑红'],
  ['郑州', '武汉', 3, '灰'],
  ['西安', '重庆', 5, '蓝'],
  ['西安', '成都', 5, '灰'],
  ['成都', '重庆', 2, '灰灰'],
  ['成都', '昆明', 4, '红'],
  ['重庆', '武汉', 4, '黑'],
  ['重庆', '南宁', 4, '红', 12],
  ['昆明', '南宁', 5, '黑'],
  ['武汉', '南京', 3, '红'],
  ['武汉', '长沙', 1, '灰灰'],
  ['南京', '上海', 1, '蓝'],
  ['上海', '厦门', 3, '黄'],
  ['长沙', '厦门', 4, '蓝'],
  ['长沙', '广州', 2, '灰'],
  ['长沙', '南宁', 3, '绿'],
  ['南宁', '广州', 5, '灰'],
  ['广州', '厦门', 3, '黑'],
]
const at = (name: string) => CITIES.findIndex((c) => c.name === name)

/** 一条可以占的线路。双轨是两条编号相邻的线路，互为 twin */
export interface Track {
  id: number
  a: number
  b: number
  len: number
  /** null 是灰色：任意单一颜色 */
  color: Color | null
  twin: number | null
  bend: number
  /** 画图用：双轨分别往两边偏 */
  lane: -1 | 0 | 1
}
export const TRACKS: Track[] = LINKS.flatMap(([from, to, len, paint, bend = 0]) => [...paint].map((ch, k) => ({ a: at(from), b: at(to), len, paint: ch, k, two: paint.length > 1, bend })))
  .map(({ a, b, len, paint, k, two, bend }, id) => ({ id, a, b, len, color: paint === '灰' ? null : (COLOR_NAME.indexOf(paint) as Color), twin: two ? (k ? id - 1 : id + 1) : null, bend, lane: two ? (k ? 1 : -1) : 0 }))
export const trackLabel = (id: number) => `${CITIES[TRACKS[id]!.a]!.name}–${CITIES[TRACKS[id]!.b]!.name}`
/** 每座城市接着哪些线路 */
export const TOUCH: number[][] = CITIES.map((_, c) => TRACKS.filter((t) => t.a === c || t.b === c).map((t) => t.id))
export const otherEnd = (track: Track, c: number) => (track.a === c ? track.b : track.a)

/** 占一条长度为下标的线路得几分 */
export const POINTS = [0, 1, 2, 4, 7, 10, 15]
export const LONGEST_BONUS = 10
/** 环球旅客房规：完成车票最多的人加几分 */
export const GLOBE_BONUS = 15

export interface Ticket { id: number; a: number; b: number; points: number; long: boolean }
/** 分值就是两城之间的最短路长度，单测会逐张核对 */
const SHORT: Array<[string, string, number]> = [
  ['哈尔滨', '青岛', 6], ['哈尔滨', '郑州', 9], ['海拉尔', '西安', 10], ['海拉尔', '上海', 11], ['沈阳', '武汉', 8], ['沈阳', '银川', 10],
  ['包头', '成都', 10], ['包头', '南京', 9], ['北京', '兰州', 8], ['北京', '长沙', 8], ['银川', '武汉', 9], ['敦煌', '成都', 8],
  ['敦煌', '郑州', 8], ['乌鲁木齐', '兰州', 8], ['乌鲁木齐', '重庆', 13], ['库尔勒', '昆明', 10], ['库尔勒', '西安', 10], ['格尔木', '武汉', 10],
  ['西安', '广州', 8], ['青岛', '重庆', 9], ['成都', '上海', 10], ['昆明', '厦门', 12], ['南宁', '南京', 7], ['青岛', '厦门', 6],
]
const LONG: Array<[string, string, number]> = [
  ['乌鲁木齐', '厦门', 19], ['乌鲁木齐', '上海', 16], ['库尔勒', '广州', 17], ['库尔勒', '沈阳', 16], ['哈尔滨', '昆明', 20], ['海拉尔', '南宁', 15],
]
export const TICKETS: Ticket[] = [...SHORT, ...LONG].map(([a, b, points], id) => ({ id, a: at(a), b: at(b), points, long: id >= SHORT.length }))
export const ticketLabel = (id: number) => `${CITIES[TICKETS[id]!.a]!.name}–${CITIES[TICKETS[id]!.b]!.name}`
