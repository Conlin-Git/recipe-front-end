/** 方糖偷吃完嘴角沾着的一点：按菜名猜颜色，猜不出来就是酱汁色。 */
const SAUCES: Array<[RegExp, string]> = [
  [/番茄|西红柿|辣|麻婆|水煮|红油|剁椒|火锅|泡菜|草莓|虾/, 'var(--paint-red)'],
  [/青菜|菠菜|生菜|白菜|黄瓜|西兰花|韭菜|芹菜|葱|豆角|四季豆|豌豆|秋葵|苦瓜|抹茶/, 'var(--felt)'],
  [/蛋|南瓜|玉米|咖喱|芝士|芒果|土豆|薯|炸/, 'var(--gold)'],
  [/豆腐|米|饭|粥|面|馒头|包子|饺|汤圆|牛奶|年糕/, 'var(--ivory)'],
]
export const crumbOf = (dish: string) => SAUCES.find(([words]) => words.test(dish))?.[1] ?? 'var(--paint-brown)'

/** 刚做完菜的记号：打卡时留下，回到客厅被方糖看见就没了。只在这次打开期间有效 */
const KEY = 'fz_cooked'
export function leaveCooked(dish: string) { try { if (dish) sessionStorage.setItem(KEY, JSON.stringify(dish)) } catch { /* 存不了，方糖就闻不到 */ } }
export function takeCooked(): string {
  try {
    const dish: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    sessionStorage.removeItem(KEY)
    return typeof dish === 'string' ? dish.trim() : ''
  } catch { return '' }
}
