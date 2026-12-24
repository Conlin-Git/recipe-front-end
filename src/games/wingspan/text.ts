/** 技能文案：由技能数据生成，卡面短句与详情说明永远和实际效果一致。 */
import { birdOf, FOODS, NESTS, type Bird, type Op, type Then, type When } from './data'

export const foodName = (f: number) => (f < 0 ? '任意食物' : f === 5 ? '虫 / 种子' : FOODS[f] ?? '')
const list = (foods: number[]) => {
  const n = new Map<number, number>()
  for (const f of foods) n.set(f, (n.get(f) ?? 0) + 1)
  return [...n].map(([f, k]) => `${k} 个${foodName(f)}`).join('、')
}
export const foodList = list
export const countList = (counts: number[]) => list(counts.flatMap((n, f) => Array<number>(n).fill(f)))
const THEN: Record<Then, [short: string, long: string]> = { draw: ['抽 1', '从牌堆抽 1 张'], egg: ['下 1 蛋', '在这只鸟上下 1 颗蛋'], bug: ['拿 1 虫', '拿 1 个虫'] }
export const thenText = (t: Then) => THEN[t][1]
export const WHEN: Record<When, string> = { forage: '别人获取食物', lay: '别人下蛋', draw: '别人抽鸟卡', play: '别人打出鸟', tuck: '别人垫卡' }

/** 卡面上的一句短说明 */
export function opShort(op: Op): string {
  switch (op.do) {
    case 'gain': return `拿 ${op.foods.length} 个${[...new Set(op.foods)].map(foodName).join('和')}`
    case 'pick': return `拿${op.from.map(foodName).join('或')}`
    case 'die': return op.stash ? `骰塔取${foodName(op.only![0]!)}储粮` : op.only ? `骰塔拿${op.only.map(foodName).join('或')}` : `骰塔拿 ${op.n} 个`
    case 'sweep': return `收走骰塔全部${foodName(op.food)}`
    case 'egg': return `这里下 ${op.n} 蛋`
    case 'eggs': return `${op.nest ? NESTS[op.nest] : '任选'}下 ${op.n} 蛋`
    case 'brood': return `${NESTS[op.nest]}各下 1 蛋`
    case 'draw': return op.deck ? `牌堆抽 ${op.n} 张` : `任选抽 ${op.n} 张`
    case 'sift': return `抽 ${op.n} 弃 1`
    case 'tuck': return `垫 ${op.n} 手牌，${THEN[op.then][0]}`
    case 'flock': return op.pay === null ? `牌堆垫 ${op.n} 张` : `付 1 ${foodName(op.pay)}垫 ${op.n} 张`
    case 'store': return op.pay === null ? `储 ${op.n} 个${foodName(op.food)}` : `付 1 ${foodName(op.pay)}储 ${op.n} 个`
    case 'cast': return `掷 ${op.n} 骰找${foodName(op.food)}`
    case 'hunt': return `捕猎 ${op.span}cm 以下`
    case 'share': return op.what === 'food' ? `全员 1 ${foodName(op.food)}，我多 1` : '全员抽 1，我多 1'
    case 'trade': return op.get === 'dice' ? `弃 1 蛋拿 ${op.n} 骰` : `弃 1 蛋抽 ${op.n} 张`
    case 'echo': return '重复同排一只'
    case 'bonus': return '奖励卡 2 选 1'
    case 'again': return '同排再打 1 只'
  }
}
const REROLL = '剩下的骰子全都一样时，可以先重掷全部 5 颗。'
/** 详情里的完整说明 */
export function opLong(op: Op): string {
  switch (op.do) {
    case 'gain': return `从供应处拿 ${list(op.foods)}。`
    case 'pick': return `从供应处拿 1 个食物，${op.from.map(foodName).join('、')}里任选。`
    case 'die': return op.stash ? `骰塔里有${foodName(op.only![0]!)}时，可以取走 1 个，直接存在这只鸟上。${REROLL}` : `从骰塔拿 ${op.n} 个${op.only ? `${op.only.map(foodName).join('或')}` : '任意食物'}${op.only ? `；塔里没有就没有收获。${REROLL}` : '。'}`
    case 'sweep': return `收走骰塔里所有的${foodName(op.food)}${op.food < 2 ? '，虫 / 种子的骰面也算' : ''}。一颗都没有、但剩下的骰子全都一样时，可以先重掷全部 5 颗。`
    case 'egg': return `在这只鸟上下 ${op.n} 颗蛋，不超过容量。`
    case 'eggs': return `选${op.nest ? `${NESTS[op.nest]}（含星型巢）的` : '自己任意的'}鸟，一共下 ${op.n} 颗蛋。`
    case 'brood': return `你每只${NESTS[op.nest]}（含星型巢）的鸟各下 1 颗蛋，也包括它自己。`
    case 'draw': return `${op.deck ? '从牌堆' : '从明牌或牌堆'}抽 ${op.n} 张鸟卡。`
    case 'sift': return `从牌堆抽 ${op.n} 张鸟卡，然后弃 1 张手牌。`
    case 'tuck': return `可以把 ${op.n} 张手牌垫到这只鸟下面，然后${THEN[op.then][1]}。`
    case 'flock': return op.pay === null ? `把牌堆顶 ${op.n} 张牌垫到这只鸟下面。` : `可以付 1 个${foodName(op.pay)}，把牌堆顶 ${op.n} 张牌垫到这只鸟下面。`
    case 'store': return op.pay === null ? `从供应处取 ${op.n} 个${foodName(op.food)}存在这只鸟上。` : `可以付 1 个${foodName(op.pay)}，在这只鸟上存 ${op.n} 个${foodName(op.food)}。`
    case 'cast': return `另外掷 ${op.n} 颗骰子，每出现 1 个${foodName(op.food)}，就在这只鸟上存 1 个。`
    case 'hunt': return `翻开牌堆顶的牌：翼展小于 ${op.span} 厘米就垫到这只鸟下面，否则弃掉。`
    case 'share': return op.what === 'food' ? `所有人各拿 1 个${foodName(op.food)}，你再多拿 1 个。` : '所有人各从牌堆抽 1 张，你再多抽 1 张。'
    case 'trade': return `可以从自己任意一只鸟上弃 1 颗蛋，${op.get === 'dice' ? `从骰塔拿 ${op.n} 个食物` : `从明牌或牌堆抽 ${op.n} 张鸟卡`}。`
    case 'echo': return '选同一排另一只棕色技能的鸟，把它的技能再用一次，收获归那只鸟。'
    case 'bonus': return '抽 2 张奖励卡，留下 1 张。'
    case 'again': return '可以立刻再往这一排打出 1 只鸟，食物和蛋照常支付。'
  }
}
export const TINT = { white: '打出时', brown: '激活时', pink: '别人行动时' } as const
export const powerShort = (b: Bird) => opShort(b.op)
export const powerLong = (b: Bird) => (b.when ? `${WHEN[b.when]}时，${opLong(b.op).replace(/。$/, '')}。每轮一次，自动结算。` : opLong(b.op))
export const nameOf = (card: number) => (card > 0 ? birdOf(card).name : '一张鸟卡')
export const spanText = (cm: number) => (cm >= 100 ? `${(cm / 100).toFixed(cm % 10 ? 2 : 1)} 米` : `${cm} 厘米`)
export const costText = (cost: number[]) => (cost.length ? list(cost) : '免费')
