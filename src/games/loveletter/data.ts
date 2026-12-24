/** 情书的角色与张数：规则、AI、界面共用。牌就用点数 1–8 表示，同一种牌之间没有区别。 */
export const GUARD = 1, PRIEST = 2, BARON = 3, MAID = 4, PRINCE = 5, KING = 6, COUNTESS = 7, PRINCESS = 8

export interface Role {
  id: number
  name: string
  copies: number
  /** 印在牌面上的一句话 */
  text: string
  /** 完整说明 */
  detail: string
  /** 牌面主色 */
  tone: string
}
export const ROLES: readonly Role[] = [
  { id: GUARD, name: '卫兵', copies: 5, tone: '#51647a', text: '猜对手的牌，猜中他就出局', detail: '指定一名对手，猜他手里是哪种牌，不能猜卫兵。猜中则对方出局。' },
  { id: PRIEST, name: '神父', copies: 2, tone: '#8a5a33', text: '偷看一名对手的手牌', detail: '看一名对手的手牌，只有你自己看得到。' },
  { id: BARON, name: '男爵', copies: 2, tone: '#96303a', text: '和对手比大小，点数小的出局', detail: '和一名对手比剩下的那张手牌，点数小的出局，相同则无事发生。双方会互相知道对方的牌。' },
  { id: MAID, name: '侍女', copies: 2, tone: '#23806f', text: '下回合前，别人不能选你', detail: '到你下个回合开始前，别人的牌不能选你当目标。' },
  { id: PRINCE, name: '王子', copies: 2, tone: '#2767b5', text: '让一人弃掉手牌再摸一张', detail: '指定任意一名玩家（可以是自己）弃掉手牌再摸 1 张。弃掉的是公主就出局；牌堆空了就摸开局暗弃的那张。' },
  { id: KING, name: '国王', copies: 1, tone: '#b0720c', text: '和一名对手交换手牌', detail: '和一名对手交换手牌。' },
  { id: COUNTESS, name: '女伯爵', copies: 1, tone: '#75419c', text: '和国王或王子同手时必须打出', detail: '手里同时有国王或王子时，必须打出女伯爵。打出没有效果，也可以主动打出来迷惑别人。' },
  { id: PRINCESS, name: '公主', copies: 1, tone: '#cc3d74', text: '打出或被弃掉，立刻出局', detail: '无论什么原因，只要打出或弃掉公主就立刻出局。' },
]
export const roleOf = (card: number) => ROLES[card - 1]!
export const nameOfCard = (card: number) => roleOf(card).name
/** 全套 16 张 */
export const DECK: readonly number[] = ROLES.flatMap((r) => Array<number>(r.copies).fill(r.id))
export const COPIES: readonly number[] = [0, ...ROLES.map((r) => r.copies)]
/** 能被卫兵猜的牌 */
export const GUESSES: readonly number[] = [2, 3, 4, 5, 6, 7, 8]

/** 赢得整场需要的好感徽章。16 张牌只够 2–4 人；人数上限改小之前开的 5–6 人房间再来一局时，按 4 人算 */
export const goalOf = (players: number, fast: boolean) => (fast ? [4, 3, 2] : [7, 5, 4])[Math.min(players, 4) - 2]!
