/** 街上有哪些房子：全部由这座城的牌推出来，买一张就多一栋，地标没建成时留一个浅影子。 */
import { CARD_ART, MARK_ART } from './art'
import { CARDS, marksFor } from './cards'
import { count, has, type Town } from './rules'

export interface House { /** 同一栋房子的 key 不变，街上多一栋时别的房子只是挪一挪 */ key: string; art: string; built: boolean }
/** 地标排在最前面；同一种建筑挨在一起 */
export const housesOf = (town: Town, harbor: boolean): House[] => [
  ...marksFor(harbor).map((m) => ({ key: m.id, art: MARK_ART[m.id], built: has(town, m.id) })),
  ...CARDS.flatMap((c) => Array.from({ length: count(town, c.id) }, (_, i) => ({ key: `${c.id}-${i}`, art: CARD_ART[c.id], built: true }))),
]
