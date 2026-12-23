/** 标准扑克：编号是「花色 + 点数」两个字符，如 S9、HT、DA；大小王是 X1（小）、X2（大）。 */
export const SUITS = ['S', 'H', 'D', 'C'] as const
export type Suit = (typeof SUITS)[number]
const FACES = '23456789TJQKA'
export const SUIT_NAME: Record<string, string> = { S: '黑桃', H: '红桃', D: '方块', C: '梅花' }

export const deck = (jokers = false): string[] => [...SUITS.flatMap((s) => [...FACES].map((f) => s + f)), ...(jokers ? ['X1', 'X2'] : [])]
export const isJoker = (card: string) => card[0] === 'X'
/** 2 到 14（A）；小王 15、大王 16 */
export const pointOf = (card: string) => (isJoker(card) ? 14 + Number(card[1]) : FACES.indexOf(card[1]!) + 2)
export const faceOf = (card: string) => (isJoker(card) ? '' : card[1] === 'T' ? '10' : card[1]!)
export const isRed = (card: string) => card[0] === 'H' || card[0] === 'D' || card === 'X2'
export const cardName = (card: string) => (card === 'X1' ? '小王' : card === 'X2' ? '大王' : `${SUIT_NAME[card[0]!]}${faceOf(card)}`)
