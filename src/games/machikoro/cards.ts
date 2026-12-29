/** 牌面数据：基础版 15 种建筑、4 个地标；港口扩展 10 种建筑、2 个需要建造的地标（市政厅开局即有）。 */
export type Color = 'red' | 'blue' | 'green' | 'purple'
/** 牌面图标，决定奶酪工厂、购物中心等牌的加成对象 */
export type Icon = 'wheat' | 'cow' | 'gear' | 'bread' | 'cup' | 'fruit' | 'factory' | 'boat' | 'major'
export type CardId =
  | 'wheat' | 'ranch' | 'bakery' | 'cafe' | 'store' | 'forest' | 'stadium' | 'tv' | 'business' | 'cheese' | 'furniture' | 'mine' | 'family' | 'orchard' | 'market'
  | 'sushi' | 'garden' | 'florist' | 'pizza' | 'publisher' | 'mackerel' | 'burger' | 'tax' | 'warehouse' | 'tuna'
export type MarkId = 'station' | 'mall' | 'park' | 'radio' | 'harbor' | 'airport'

export interface CardDef {
  id: CardId
  name: string
  color: Color
  icon: Icon
  /** 激活点数范围 */
  lo: number
  hi: number
  cost: number
  text: string
  harbor?: true
}
export interface MarkDef { id: MarkId; name: string; cost: number; text: string; harbor?: true }

export const CARDS: CardDef[] = [
  { id: 'wheat', name: '麦田', color: 'blue', icon: 'wheat', lo: 1, hi: 1, cost: 1, text: '任何人掷出时，从银行拿 1 块' },
  { id: 'sushi', name: '寿司吧', color: 'red', icon: 'cup', lo: 1, hi: 1, cost: 2, text: '你有港口时，向掷骰的人收 3 块', harbor: true },
  { id: 'ranch', name: '牧场', color: 'blue', icon: 'cow', lo: 2, hi: 2, cost: 1, text: '任何人掷出时，从银行拿 1 块' },
  { id: 'bakery', name: '面包店', color: 'green', icon: 'bread', lo: 2, hi: 3, cost: 1, text: '自己掷出时，从银行拿 1 块' },
  { id: 'cafe', name: '咖啡馆', color: 'red', icon: 'cup', lo: 3, hi: 3, cost: 2, text: '向掷骰的人收 1 块' },
  { id: 'store', name: '便利店', color: 'green', icon: 'bread', lo: 4, hi: 4, cost: 2, text: '自己掷出时，从银行拿 3 块' },
  { id: 'garden', name: '花园', color: 'blue', icon: 'wheat', lo: 4, hi: 4, cost: 2, text: '任何人掷出时，从银行拿 1 块', harbor: true },
  { id: 'forest', name: '森林', color: 'blue', icon: 'gear', lo: 5, hi: 5, cost: 3, text: '任何人掷出时，从银行拿 1 块' },
  { id: 'florist', name: '花店', color: 'green', icon: 'bread', lo: 6, hi: 6, cost: 1, text: '自己掷出时，每座花园拿 1 块；有购物中心拿 2 块', harbor: true },
  { id: 'stadium', name: '体育场', color: 'purple', icon: 'major', lo: 6, hi: 6, cost: 6, text: '自己掷出时，向每位对手收 2 块' },
  { id: 'tv', name: '电视台', color: 'purple', icon: 'major', lo: 6, hi: 6, cost: 7, text: '自己掷出时，选一位对手收 5 块' },
  { id: 'business', name: '商业中心', color: 'purple', icon: 'major', lo: 6, hi: 6, cost: 8, text: '自己掷出时，可与一位对手交换一张非紫色建筑' },
  { id: 'pizza', name: '披萨店', color: 'red', icon: 'cup', lo: 7, hi: 7, cost: 1, text: '向掷骰的人收 1 块', harbor: true },
  { id: 'cheese', name: '奶酪工厂', color: 'green', icon: 'factory', lo: 7, hi: 7, cost: 5, text: '自己掷出时，每座牧场拿 3 块' },
  { id: 'publisher', name: '出版社', color: 'purple', icon: 'major', lo: 7, hi: 7, cost: 5, text: '自己掷出时，对手每有一家餐饮或商店就收 1 块', harbor: true },
  { id: 'furniture', name: '家具工厂', color: 'green', icon: 'factory', lo: 8, hi: 8, cost: 3, text: '自己掷出时，每座森林和矿山拿 3 块' },
  { id: 'burger', name: '汉堡摊', color: 'red', icon: 'cup', lo: 8, hi: 8, cost: 1, text: '向掷骰的人收 1 块', harbor: true },
  { id: 'mackerel', name: '鲭鱼船', color: 'blue', icon: 'boat', lo: 8, hi: 8, cost: 2, text: '任何人掷出时，你有港口就拿 3 块', harbor: true },
  { id: 'tax', name: '税务局', color: 'purple', icon: 'major', lo: 8, hi: 9, cost: 4, text: '自己掷出时，向有 10 块以上的对手收走一半', harbor: true },
  { id: 'mine', name: '矿山', color: 'blue', icon: 'gear', lo: 9, hi: 9, cost: 6, text: '任何人掷出时，从银行拿 5 块' },
  { id: 'family', name: '家庭餐厅', color: 'red', icon: 'cup', lo: 9, hi: 10, cost: 3, text: '向掷骰的人收 2 块' },
  { id: 'orchard', name: '苹果园', color: 'blue', icon: 'wheat', lo: 10, hi: 10, cost: 3, text: '任何人掷出时，从银行拿 3 块' },
  { id: 'market', name: '果蔬市场', color: 'green', icon: 'fruit', lo: 11, hi: 12, cost: 2, text: '自己掷出时，每座麦田、果园和花园拿 2 块' },
  { id: 'warehouse', name: '食品仓库', color: 'green', icon: 'factory', lo: 12, hi: 13, cost: 2, text: '自己掷出时，自己每家餐饮拿 2 块', harbor: true },
  { id: 'tuna', name: '金枪鱼船', color: 'blue', icon: 'boat', lo: 12, hi: 14, cost: 5, text: '任何人掷出时再掷两颗，你有港口就拿等同点数的钱', harbor: true },
]
export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c])) as Record<CardId, CardDef>

export const MARKS: MarkDef[] = [
  { id: 'harbor', name: '港口', cost: 2, text: '两骰合计 10 点以上时，可以再加 2 点', harbor: true },
  { id: 'station', name: '火车站', cost: 4, text: '可以选择掷 1 颗或 2 颗骰子' },
  { id: 'mall', name: '购物中心', cost: 10, text: '餐饮和商店每次收入多 1 块' },
  { id: 'park', name: '游乐场', cost: 16, text: '掷出两颗相同的点数，再来一回合' },
  { id: 'radio', name: '广播塔', cost: 22, text: '每回合可以重掷一次' },
  { id: 'airport', name: '机场', cost: 30, text: '这回合什么都不买，就从银行拿 10 块', harbor: true },
]
export const MARK = Object.fromEntries(MARKS.map((m) => [m.id, m])) as Record<MarkId, MarkDef>
export const marksFor = (harbor: boolean) => MARKS.filter((m) => harbor || !m.harbor)
export const cardsFor = (harbor: boolean) => CARDS.filter((c) => harbor || !c.harbor)
export const rangeText = (c: CardDef) => (c.lo === c.hi ? `${c.lo}` : `${c.lo}-${c.hi}`)
