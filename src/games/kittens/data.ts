/** 炸弹猫的牌：56 张，编号固定，编号到牌种由 CARDS 查。五只点心猫的名字与形象均为原创。 */
export const KINDS = ['bomb', 'defuse', 'attack', 'favor', 'nope', 'shuffle', 'skip', 'future', 'cat-1', 'cat-2', 'cat-3', 'cat-4', 'cat-5'] as const
export type Kind = (typeof KINDS)[number]

export interface CardInfo { name: string; copies: number; /** 牌面主色 */ tone: string; /** 一句话效果 */ text: string }
export const INFO: Record<Kind, CardInfo> = {
  bomb: { name: '炸弹猫', copies: 4, tone: '#b3202c', text: '摸到它又没有拆弹，立刻出局' },
  defuse: { name: '拆弹', copies: 6, tone: '#1f8a5b', text: '摸到炸弹猫时自动用掉，再把炸弹猫塞回牌堆' },
  attack: { name: '攻击', copies: 4, tone: '#d9541e', text: '不摸牌结束自己全部回合，下家连续进行 2 个回合' },
  favor: { name: '索取', copies: 4, tone: '#c2417c', text: '指定一人，由他挑一张手牌给你' },
  nope: { name: '否决', copies: 5, tone: '#3a3f4d', text: '取消刚打出的一次行动，也能取消别人的否决' },
  shuffle: { name: '洗牌', copies: 4, tone: '#0f7f8c', text: '把牌堆洗混，之前看到的位置全部作废' },
  skip: { name: '跳过', copies: 4, tone: '#2b6fd1', text: '不摸牌，结束当前这一个回合' },
  future: { name: '透视未来', copies: 5, tone: '#6b46c1', text: '偷看牌堆最上面 3 张' },
  'cat-1': { name: '年糕', copies: 4, tone: '#5f86a8', text: '两张偷一张，三张点名要一张' },
  'cat-2': { name: '海苔', copies: 4, tone: '#4b7a3f', text: '两张偷一张，三张点名要一张' },
  'cat-3': { name: '薄荷', copies: 4, tone: '#2f9c86', text: '两张偷一张，三张点名要一张' },
  'cat-4': { name: '柿子', copies: 4, tone: '#c9791a', text: '两张偷一张，三张点名要一张' },
  'cat-5': { name: '芋泥', copies: 4, tone: '#8a5bb0', text: '两张偷一张，三张点名要一张' },
}
/** 编号 → 牌种 */
export const CARDS: Kind[] = KINDS.flatMap((kind) => Array<Kind>(INFO[kind].copies).fill(kind))
export const kindOf = (id: number): Kind => CARDS[id]!
export const nameOf = (kind: Kind) => INFO[kind].name
export const isCat = (kind: Kind) => kind.startsWith('cat-')
export const isBomb = (id: number) => CARDS[id] === 'bomb'
export const idsOf = (kind: Kind) => CARDS.flatMap((k, id) => (k === kind ? [id] : []))
/** 三张点名时能要的牌：手里和弃牌堆里都不可能有炸弹猫 */
export const WANTED: Kind[] = KINDS.filter((k) => k !== 'bomb')
