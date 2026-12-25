/** 版图与牌组。数值沿用经典数值表（单位「元」），地名与文案为自编。 */
export type LotKind = 'lot' | 'station' | 'utility'
export interface Lot { kind: LotKind; name: string; group: number; price: number; rent: number[]; house: number }
export type Space = Lot | { kind: 'go' | 'chance' | 'fate' | 'tax' | 'jail' | 'parking' | 'police'; name: string; amount?: number }

export const GROUP_NAMES = ['棕色', '浅蓝', '粉色', '橙色', '红色', '黄色', '绿色', '深蓝', '车站', '公用事业'] as const
export const STATION = 8, UTILITY = 9
export const JAIL = 10, POLICE = 30, SIZE = 40

/** rent：空地、1–4 房、酒店 */
const lot = (group: number, name: string, price: number, house: number, ...rent: number[]): Lot => ({ kind: 'lot', name, group, price, rent, house })
const station = (name: string): Lot => ({ kind: 'station', name, group: STATION, price: 200, rent: [25, 50, 100, 200], house: 0 })
const utility = (name: string): Lot => ({ kind: 'utility', name, group: UTILITY, price: 150, rent: [4, 10], house: 0 })
const chance: Space = { kind: 'chance', name: '机会' }
const fate: Space = { kind: 'fate', name: '命运' }

export const BOARD: readonly Space[] = [
  { kind: 'go', name: '起点', amount: 200 },
  lot(0, '敦煌', 60, 50, 2, 10, 30, 90, 160, 250), fate, lot(0, '大同', 60, 50, 4, 20, 60, 180, 320, 450),
  { kind: 'tax', name: '所得税', amount: 200 }, station('城南站'),
  lot(1, '桂林', 100, 50, 6, 30, 90, 270, 400, 550), chance, lot(1, '丽江', 100, 50, 6, 30, 90, 270, 400, 550), lot(1, '大理', 120, 50, 8, 40, 100, 300, 450, 600),
  { kind: 'jail', name: '探监' },
  lot(2, '洛阳', 140, 100, 10, 50, 150, 450, 625, 750), utility('电力公司'), lot(2, '开封', 140, 100, 10, 50, 150, 450, 625, 750), lot(2, '西安', 160, 100, 12, 60, 180, 500, 700, 900),
  station('城西站'),
  lot(3, '长沙', 180, 100, 14, 70, 200, 550, 750, 950), fate, lot(3, '武汉', 180, 100, 14, 70, 200, 550, 750, 950), lot(3, '重庆', 200, 100, 16, 80, 220, 600, 800, 1000),
  { kind: 'parking', name: '免费停车' },
  lot(4, '青岛', 220, 150, 18, 90, 250, 700, 875, 1050), chance, lot(4, '大连', 220, 150, 18, 90, 250, 700, 875, 1050), lot(4, '天津', 240, 150, 20, 100, 300, 750, 925, 1100),
  station('城北站'),
  lot(5, '厦门', 260, 150, 22, 110, 330, 800, 975, 1150), lot(5, '南京', 260, 150, 22, 110, 330, 800, 975, 1150), utility('自来水厂'), lot(5, '苏州', 280, 150, 24, 120, 360, 850, 1025, 1200),
  { kind: 'police', name: '进监狱' },
  lot(6, '杭州', 300, 200, 26, 130, 390, 900, 1100, 1275), lot(6, '成都', 300, 200, 26, 130, 390, 900, 1100, 1275), fate, lot(6, '广州', 320, 200, 28, 150, 450, 1000, 1200, 1400),
  station('城东站'), chance,
  lot(7, '上海', 350, 200, 35, 175, 500, 1100, 1300, 1500), { kind: 'tax', name: '奢侈税', amount: 100 }, lot(7, '北京', 400, 200, 50, 200, 600, 1400, 1700, 2000),
]
export const isLot = (space: Space | undefined): space is Lot => !!space && 'price' in space
export const lotAt = (at: number): Lot => BOARD[at] as Lot
export const LOTS = BOARD.flatMap((space, at) => (isLot(space) ? [at] : []))
export const GROUPS: number[][] = GROUP_NAMES.map((_, group) => LOTS.filter((at) => lotAt(at).group === group))

export type Effect =
  | { do: 'goto'; at: number } | { do: 'back'; steps: number } | { do: 'station' } | { do: 'utility' } | { do: 'jail' } | { do: 'free' }
  | { do: 'cash'; amount: number } | { do: 'each'; amount: number } | { do: 'repair'; house: number; hotel: number }
export interface Card { text: string; effect: Effect }

const BEIJING = 39, TIANJIN = 24, LUOYANG = 11, SOUTH = 5
export const CHANCE: readonly Card[] = [
  { text: '说走就走，直飞北京看升旗', effect: { do: 'goto', at: BEIJING } },
  { text: '导航提示：重新规划路线。回到起点', effect: { do: 'goto', at: 0 } },
  { text: '朋友喊你去天津听相声，马上出发', effect: { do: 'goto', at: TIANJIN } },
  { text: '花开时节，去洛阳赏牡丹', effect: { do: 'goto', at: LUOYANG } },
  { text: '抢到了末班车票，去最近的车站。有主的话付双倍车费', effect: { do: 'station' } },
  { text: '错过了站，坐到下一个车站再说。有主的话付双倍车费', effect: { do: 'station' } },
  { text: '忘交水电费，去最近的公用事业。有主的话按刚才掷的点数 10 倍付', effect: { do: 'utility' } },
  { text: '存的定期到期了，拿到利息 50 元', effect: { do: 'cash', amount: 50 } },
  { text: '律师朋友欠你一个人情。凭此卡可以免费出狱', effect: { do: 'free' } },
  { text: '钥匙忘带了，往回走 3 步', effect: { do: 'back', steps: 3 } },
  { text: '广场舞音量过大被举报，直接进监狱', effect: { do: 'jail' } },
  { text: '房子统一检修：每栋房 25 元，每家酒店 100 元', effect: { do: 'repair', house: 25, hotel: 100 } },
  { text: '骑车没戴头盔，罚款 15 元', effect: { do: 'cash', amount: -15 } },
  { text: '回老家看看，坐车到城南站', effect: { do: 'goto', at: SOUTH } },
  { text: '抢群红包手气最佳，按规矩给每人发 50 元', effect: { do: 'each', amount: -50 } },
  { text: '摆摊生意火爆，收入 150 元', effect: { do: 'cash', amount: 150 } },
]
export const FATE: readonly Card[] = [
  { text: '今天宜出行，直接走到起点', effect: { do: 'goto', at: 0 } },
  { text: '银行系统算错账，多给了你 200 元', effect: { do: 'cash', amount: 200 } },
  { text: '补了一颗牙，付 50 元', effect: { do: 'cash', amount: -50 } },
  { text: '闲置物品卖出好价钱，收入 50 元', effect: { do: 'cash', amount: 50 } },
  { text: '热心市民奖章一枚。凭此卡可以免费出狱', effect: { do: 'free' } },
  { text: '占用消防通道停车，直接进监狱', effect: { do: 'jail' } },
  { text: '年终奖到账，收入 100 元', effect: { do: 'cash', amount: 100 } },
  { text: '个税汇算退回 20 元', effect: { do: 'cash', amount: 20 } },
  { text: '今天你生日，每位玩家送你 10 元', effect: { do: 'each', amount: 10 } },
  { text: '公积金提取成功，收入 100 元', effect: { do: 'cash', amount: 100 } },
  { text: '半夜急诊挂水，付 100 元', effect: { do: 'cash', amount: -100 } },
  { text: '给孩子报了兴趣班，付 50 元', effect: { do: 'cash', amount: -50 } },
  { text: '帮邻居修好电脑，收到谢礼 25 元', effect: { do: 'cash', amount: 25 } },
  { text: '台风过后修屋顶：每栋房 40 元，每家酒店 115 元', effect: { do: 'repair', house: 40, hotel: 115 } },
  { text: '社区厨艺比赛第二名，奖金 10 元', effect: { do: 'cash', amount: 10 } },
  { text: '翻出旧大衣口袋里的存折，收入 100 元', effect: { do: 'cash', amount: 100 } },
]
export const DECKS = [CHANCE, FATE] as const
export const DECK_NAME = ['机会', '命运'] as const
