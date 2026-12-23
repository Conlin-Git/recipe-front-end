/** 双城奇观（目录 id：duel）的静态数据：建筑、奇迹、发展标记与牌阵图形。 */

/** 资源下标：木 0、泥 1、石 2、玻璃 3、纸 4 */
export const RES = ['木材', '泥砖', '石料', '玻璃', '纸张'] as const
export const RES_SHORT = ['木', '泥', '石', '玻', '纸'] as const
const LETTER = 'WCSGP'
/** 原料三种可以由「任选原料」顶上，加工品两种由「任选加工品」顶上 */
export const RAW = [0, 1, 2] as const
export const FINE = [3, 4] as const

export type Color = 'brown' | 'gray' | 'blue' | 'green' | 'yellow' | 'red' | 'purple'
export const COLORS: Color[] = ['brown', 'gray', 'yellow', 'blue', 'green', 'red', 'purple']
export const COLOR_NAME: Record<Color, string> = { brown: '原料', gray: '加工', yellow: '商业', blue: '民政', green: '科技', red: '军事', purple: '行会' }

/** 科技符号下标；法律只来自发展标记 */
export const SCI = ['羽笔', '研钵', '铅锤', '车轮', '日晷', '浑仪', '法律'] as const
export const LAW = 6

export const LINKS = {
  shoe: '马蹄', sword: '剑', tower: '塔', book: '书', gear: '齿轮', vase: '花瓶', mask: '面具', moon: '月', drop: '水滴',
  target: '靶', helmet: '头盔', harp: '竖琴', lamp: '灯', barrel: '酒桶', pillar: '石柱', sun: '太阳', senate: '议会',
} as const
export type LinkId = keyof typeof LINKS

/** 按自己城里某一类的数量立刻得金币 */
export interface Per { of: 'brown' | 'gray' | 'red' | 'yellow' | 'wonder'; coins: number }
/** 行会按双方中较多的一方计数：coins 建成时每个得几金，points 终局每个几分 */
export type GuildId = 'trade' | 'ships' | 'builders' | 'judges' | 'science' | 'lenders' | 'tactics'

export interface Card {
  id: number
  age: 1 | 2 | 3
  color: Color
  name: string
  /** 造价里的金币 */
  coins: number
  /** 造价里的资源，按 RES 的顺序 */
  cost: number[]
  makes: number[] | null
  /** 每回合任选一种产出 */
  any: 'raw' | 'fine' | null
  /** 这些资源的买价固定为 1 */
  fixed: number[]
  shield: number
  points: number
  sci: number | null
  gain: number
  per: Per | null
  link: LinkId | null
  from: LinkId | null
  guild: GuildId | null
}
type Extra = Partial<Omit<Card, 'id' | 'age' | 'color' | 'name' | 'coins' | 'cost' | 'makes'>> & { makes?: string }

/** '$2CC' → 2 金加两份泥 */
function price(text: string) {
  const coins = /\$(\d+)/.exec(text)
  return { coins: coins ? Number(coins[1]) : 0, cost: units(text.replace(/\$\d+/, '')) }
}
const units = (text: string) => [...LETTER].map((l) => [...text].filter((x) => x === l).length)

type Row = [Color, string, string, Extra]
const AGE1: Row[] = [
  ['brown', '采木场', '', { makes: 'W' }], ['brown', '伐木营', '$1', { makes: 'W' }],
  ['brown', '泥塘', '', { makes: 'C' }], ['brown', '泥坑', '$1', { makes: 'C' }],
  ['brown', '采石场', '', { makes: 'S' }], ['brown', '石坑', '$1', { makes: 'S' }],
  ['gray', '玻璃坊', '$1', { makes: 'G' }], ['gray', '造纸坊', '$1', { makes: 'P' }],
  ['red', '警卫塔', '', { shield: 1 }], ['red', '马厩', 'W', { shield: 1, link: 'shoe' }],
  ['red', '驻军所', 'C', { shield: 1, link: 'sword' }], ['red', '栅栏', '$2', { shield: 1, link: 'tower' }],
  ['green', '抄写室', '$2', { sci: 0, link: 'book' }], ['green', '药剂师', '$2', { sci: 1, link: 'gear' }],
  ['green', '工坊', 'P', { sci: 2, points: 1 }], ['green', '药房', 'G', { sci: 3, points: 1 }],
  ['yellow', '石料库', '$3', { fixed: [2] }], ['yellow', '泥料库', '$3', { fixed: [1] }], ['yellow', '木料库', '$3', { fixed: [0] }],
  ['yellow', '酒馆', '', { gain: 4, link: 'vase' }],
  ['blue', '剧场', '', { points: 3, link: 'mask' }], ['blue', '祭坛', '', { points: 3, link: 'moon' }], ['blue', '浴场', 'S', { points: 3, link: 'drop' }],
]
const AGE2: Row[] = [
  ['brown', '锯木厂', '$2', { makes: 'WW' }], ['brown', '砖厂', '$2', { makes: 'CC' }], ['brown', '岩架采石场', '$2', { makes: 'SS' }],
  ['gray', '吹玻璃坊', '', { makes: 'G' }], ['gray', '晾纸房', '', { makes: 'P' }],
  ['red', '城墙', 'SS', { shield: 2 }], ['red', '养马场', 'CW', { shield: 1, from: 'shoe' }], ['red', '兵营', '$3', { shield: 1, from: 'sword' }],
  ['red', '射箭场', 'SWP', { shield: 2, link: 'target' }], ['red', '阅兵场', 'CCG', { shield: 2, link: 'helmet' }],
  ['green', '图书馆', 'SWG', { sci: 0, points: 2, from: 'book' }], ['green', '配药房', 'CCS', { sci: 1, points: 2, from: 'gear' }],
  ['green', '学校', 'WPP', { sci: 3, points: 1, link: 'harp' }], ['green', '实验室', 'WGG', { sci: 2, points: 1, link: 'lamp' }],
  ['yellow', '广场', '$3C', { any: 'fine' }], ['yellow', '商队驿站', '$2GP', { any: 'raw' }], ['yellow', '海关', '$4', { fixed: [3, 4] }],
  ['yellow', '酿酒坊', '', { gain: 6, link: 'barrel' }],
  ['blue', '法院', 'WWG', { points: 5 }], ['blue', '雕像', 'CC', { points: 4, from: 'mask', link: 'pillar' }], ['blue', '神庙', 'WP', { points: 4, from: 'moon', link: 'sun' }],
  ['blue', '引水渠', 'SSS', { points: 5, from: 'drop' }], ['blue', '讲坛', 'SW', { points: 4, link: 'senate' }],
]
const AGE3: Row[] = [
  ['red', '军械库', 'CCCWW', { shield: 3 }], ['red', '禁卫营', '$8', { shield: 3 }], ['red', '堡垒', 'SSCP', { shield: 2, from: 'tower' }],
  ['red', '攻城工坊', 'WWWG', { shield: 2, from: 'target' }], ['red', '竞技营', 'CCSS', { shield: 2, from: 'helmet' }],
  ['green', '学院', 'SWGG', { sci: 4, points: 3 }], ['green', '书斋', 'WWGP', { sci: 4, points: 3 }],
  ['green', '大学', 'CGP', { sci: 5, points: 2, from: 'harp' }], ['green', '天文台', 'SPP', { sci: 5, points: 2, from: 'lamp' }],
  ['yellow', '商会', 'PP', { points: 3, per: { of: 'gray', coins: 3 } }], ['yellow', '港口', 'WGP', { points: 3, per: { of: 'brown', coins: 2 } }],
  ['yellow', '军需库', 'SSG', { points: 3, per: { of: 'red', coins: 1 } }], ['yellow', '灯塔', 'CCG', { points: 3, per: { of: 'yellow', coins: 1 }, from: 'vase' }],
  ['yellow', '竞技场', 'CSW', { points: 3, per: { of: 'wonder', coins: 2 }, from: 'barrel' }],
  ['blue', '宫殿', 'CSWGG', { points: 7 }], ['blue', '市政厅', 'SSSWW', { points: 7 }], ['blue', '方尖碑', 'SSG', { points: 5 }],
  ['blue', '花园', 'CCWW', { points: 6, from: 'pillar' }], ['blue', '万神殿', 'CWPP', { points: 6, from: 'sun' }], ['blue', '元老院', 'CCSP', { points: 5, from: 'senate' }],
]
const GUILDS: Row[] = [
  ['purple', '商人行会', 'CWGP', { guild: 'trade' }], ['purple', '船主行会', 'CSGP', { guild: 'ships' }], ['purple', '建筑师行会', 'SSCWG', { guild: 'builders' }],
  ['purple', '法官行会', 'WWCP', { guild: 'judges' }], ['purple', '科学家行会', 'CCWW', { guild: 'science' }], ['purple', '放贷人行会', 'SSWW', { guild: 'lenders' }],
  ['purple', '战术家行会', 'SSCP', { guild: 'tactics' }],
]
const make = (age: 1 | 2 | 3) => ([color, name, cost, extra]: Row): Omit<Card, 'id'> => ({
  age, color, name, ...price(cost), any: null, fixed: [], shield: 0, points: 0, sci: null, gain: 0, per: null, link: null, from: null, guild: null,
  ...extra, makes: extra.makes ? units(extra.makes) : null,
})
/** 全部建筑；编号就是下标，时代 I 0–22、II 23–45、III 46–65、行会 66–72 */
export const CARDS: Card[] = [...AGE1.map(make(1)), ...AGE2.map(make(2)), ...AGE3.map(make(3)), ...GUILDS.map(make(3))].map((c, id) => ({ id, ...c }))
export const cardOf = (id: number): Card => CARDS[id]!
export const cardNamed = (name: string): number => CARDS.findIndex((c) => c.name === name)
/** 某个时代可能出现的牌；行会混在时代 III 里 */
export const POOL: Record<1 | 2 | 3, number[]> = { 1: [], 2: [], 3: [] }
export const GUILD_POOL: number[] = []
for (const c of CARDS) (c.guild ? GUILD_POOL : POOL[c.age]).push(c.id)
export const GUILDS_IN = 3
export const BOARD_SIZE = 20

export interface Wonder {
  id: number
  name: string
  cost: number[]
  points: number
  shield: number
  gain: number
  /** 对手损失的金币 */
  drain: number
  again: boolean
  any: 'raw' | 'fine' | null
  /** 建成时立刻做的选择 */
  act: 'raze-brown' | 'raze-gray' | 'library' | 'revive' | null
}
const wonder = (name: string, cost: string, extra: Partial<Omit<Wonder, 'id' | 'name' | 'cost'>>): Omit<Wonder, 'id'> => ({ name, cost: units(cost), points: 0, shield: 0, gain: 0, drain: 0, again: false, any: null, act: null, ...extra })
/** 十二座奇迹；插画文件名是 w1…w12，按这里的顺序 */
export const WONDERS: Wonder[] = [
  wonder('亚壁古道', 'SSCCP', { gain: 3, drain: 3, again: true, points: 3 }),
  wonder('大竞技场', 'SSWG', { act: 'raze-gray', shield: 1, points: 3 }),
  wonder('巨像', 'CCCG', { shield: 2, points: 3 }),
  wonder('大图书馆', 'WWWGP', { act: 'library', points: 4 }),
  wonder('大灯塔', 'WSPP', { any: 'raw', points: 4 }),
  wonder('空中花园', 'WWGP', { gain: 6, again: true, points: 3 }),
  wonder('摩索拉斯陵墓', 'CCGGP', { act: 'revive', points: 2 }),
  wonder('比雷埃夫斯港', 'WWSC', { any: 'fine', again: true, points: 2 }),
  wonder('金字塔', 'SSSP', { points: 9 }),
  wonder('狮身人面像', 'SCGG', { again: true, points: 6 }),
  wonder('宙斯神像', 'SWCPP', { act: 'raze-brown', shield: 1, points: 3 }),
  wonder('阿尔忒弥斯神庙', 'WSGP', { gain: 12, again: true }),
].map((w, id) => ({ id, ...w }))
export const wonderOf = (id: number): Wonder => WONDERS[id]!
export const wonderNamed = (name: string): number => WONDERS.findIndex((w) => w.name === name)
/** 双方合计最多建成的奇迹数 */
export const WONDER_CAP = 7

export interface Token { id: number; name: string; points: number; gain: number; text: string }
export const TOKENS: Token[] = [
  { name: '农业', points: 4, gain: 6, text: '立刻得 6 金，终局 4 分' },
  { name: '建筑学', points: 0, gain: 0, text: '以后建奇迹少付 2 份资源' },
  { name: '经济', points: 0, gain: 0, text: '对手买资源付的钱归你' },
  { name: '法律', points: 0, gain: 0, text: '算作一种独立的科技符号' },
  { name: '石工', points: 0, gain: 0, text: '以后建民政建筑少付 2 份资源' },
  { name: '数学', points: 0, gain: 0, text: '终局每个发展标记 3 分，含自己' },
  { name: '哲学', points: 7, gain: 0, text: '终局 7 分' },
  { name: '战略', points: 0, gain: 0, text: '以后新建的军事建筑各多 1 面盾' },
  { name: '神学', points: 0, gain: 0, text: '以后建成的奇迹都能再动一次' },
  { name: '城市规划', points: 0, gain: 6, text: '立刻得 6 金，以后每次连锁免费建造得 4 金' },
].map((t, id) => ({ id, ...t }))
export const tokenOf = (id: number): Token => TOKENS[id]!
export const T = { farming: 0, building: 1, economy: 2, law: 3, masonry: 4, maths: 5, philosophy: 6, strategy: 7, theology: 8, planning: 9 } as const

// ---------------- 牌阵 ----------------
/** x 以半张牌为单位、以中线为 0；row 从上往下，下面一行压住上面一行 */
export interface Place { row: number; x: number; up: boolean }
/** 每行几张；第 2、4、6 行背面朝上。时代 III 第 4 行的两张摆在正中往外两格 */
export const SHAPE: Record<1 | 2 | 3, number[][]> = {
  1: [2, 3, 4, 5, 6].map(spread),
  2: [6, 5, 4, 3, 2].map(spread),
  3: [spread(2), spread(3), spread(4), [-2, 2], spread(4), spread(3), spread(2)],
}
function spread(n: number): number[] { return Array.from({ length: n }, (_, i) => 2 * i - (n - 1)) }
const places = (age: 1 | 2 | 3): Place[] => SHAPE[age].flatMap((xs, row) => xs.map((x) => ({ row, x, up: row % 2 === 0 })))
export const PLACES: Record<1 | 2 | 3, Place[]> = { 1: places(1), 2: places(2), 3: places(3) }
/** 压在第 i 张上面的牌：下一行里左右各错开半张的那两张 */
const covers = (age: 1 | 2 | 3) => PLACES[age].map((a) => PLACES[age].flatMap((b, j) => (b.row === a.row + 1 && Math.abs(b.x - a.x) === 1 ? [j] : [])))
export const COVERS: Record<1 | 2 | 3, number[][]> = { 1: covers(1), 2: covers(2), 3: covers(3) }

export const AGE_NAME = ['', 'I', 'II', 'III'] as const
/** 冲突标记到首都的格数 */
export const CAPITAL = 9
export const FINES = [{ at: 3, coins: 2 }, { at: 6, coins: 5 }] as const
