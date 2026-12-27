/**
 * 解说与终局明细。explain 会拿到完整局面，也会拿到脱敏局面：看不见的牌一律说成「一张鸟卡」。
 * viewer 有值时是在用别人的视角复盘：动作里带着他当时看不到的手牌和奖励卡，只说做了什么、几张。
 */
import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { ACTIONS, birdOf, BONUSES, FOODS, HABITATS, TRAY } from './data'
import { owed, perchAt, sum, tally, tierOf, type WingAction, type WingState } from './rules'
import { countList, foodList, nameOf, opShort } from './text'

const UNIT = ['个食物', '颗蛋', '张鸟卡']
const count = (slots: number[]) => [...new Set(slots)].map((slot) => ({ slot, n: slots.filter((x) => x === slot).length }))
const slotTarget = (slot: number) => `[data-slot="${slot}"]`

export function explain(s: WingState, seat: Seat, a: WingAction, viewer?: Seat): Explained {
  const side = s.sides[seat]!, w = s.wait
  const birdAt = (slot: number) => { const p = perchAt(side, slot); return p ? nameOf(p.card) : '那只鸟' }
  /** 这一步是哪只鸟引出来的 */
  const by = w?.at ? `用${birdAt(w.at.row * 5 + w.at.col)}的技能` : ''
  const under = w?.at ? birdAt(w.at.row * 5 + w.at.col) : '鸟'
  if (viewer !== undefined) {
    if (a.type === 'keep') return { text: '选好了开局要留的鸟卡、食物和奖励卡' }
    if (a.type === 'bonus') return { text: '留下一张奖励卡' }
    if (a.type === 'cards') return { text: w?.kind === 'drop' ? `${by}弃掉 ${a.cards.length} 张鸟卡` : `把 ${a.cards.length} 张鸟卡垫到${under}下面` }
  }
  switch (a.type) {
    case 'keep': {
      const birds = a.birds.map(nameOf), foods = a.foods.map((f) => FOODS[f]!)
      return { text: `留下 ${a.birds.length} 张鸟卡和 ${a.foods.length} 个食物，奖励卡选「${BONUSES[a.bonus - 1]?.name ?? '保密'}」`, why: [birds.length ? `鸟卡：${birds.join('、')}` : '', foods.length ? `食物：${foods.join('、')}` : ''].filter(Boolean).join('；'), targets: ['[data-opening]'] }
    }
    case 'play': {
      const b = birdOf(a.card), food = countList(a.food), n = sum(a.food), swap = n > b.cost.length && owed(b.cost, a.food) === 0
      return {
        text: `把${b.name}打到${HABITATS[a.row]}${a.supply === undefined ? '' : '，储存 1 份' + FOODS[a.supply]}`,
        why: `${b.points} 分；付${food || '零食物'}${swap ? '（2 个顶 1 个）' : ''}${a.eggs.length ? `和 ${a.eggs.length} 颗蛋` : ''}。${b.tint === 'white' ? '打出时' : b.tint === 'brown' ? `每次激活${HABITATS[a.row]}` : '别人行动时'}：${opShort(b.op)}`,
        targets: [`[data-hand="${a.card}"]`, `[data-row="${a.row}"]`],
      }
    }
    case 'act': {
      const birds = side.rows[a.row]!.filter((p, i) => birdOf(p.card).tint === 'brown' && !a.skip.includes(i)).map((p) => nameOf(p.card))
      if (a.reverseEgg === undefined) birds.reverse()
      return { text: `激活${HABITATS[a.row]}：${ACTIONS[a.row]}，得 ${tierOf(a.row, side.rows[a.row]!.length)} ${UNIT[a.row]}`, why: birds.length ? `${a.reverseEgg === undefined ? '接着从右到左激活' : '先弃 1 蛋，逆风从左到右激活'}${birds.join('、')}` : '这一排还没有激活时技能，只拿基础收获', targets: [`[data-act="${a.row}"]`] }
    }
    case 'dice': return { text: `${by}从骰塔拿${foodList(a.take.map((t) => t.food))}`, why: w?.kind === 'dice' && w.stash ? '直接存在鸟身上，每个 1 分' : '手里的鸟卡正好用得上', targets: a.take.map((t) => `[data-die="${t.die}"]`) }
    case 'reroll': return { text: '重掷整座骰塔', why: '剩下的骰子全都一样，换一批看看', targets: ['[data-reroll]'] }
    case 'food': return { text: `${by}拿 1 个${FOODS[a.food]}`, targets: [`[data-food-pick="${a.food}"]`] }
    case 'eggs': return { text: `${by}下 ${a.at.length} 颗蛋：${count(a.at).map(({ slot, n }) => `${birdAt(slot)} ${n} 颗`).join('、')}`, why: '每颗蛋终局 1 分，也用来支付后面的鸟', targets: count(a.at).map(({ slot }) => slotTarget(slot)) }
    case 'card': {
      const card = a.from < TRAY ? s.tray[a.from] ?? 0 : 0
      return a.from === TRAY ? { text: `${by}从牌堆抽 1 张`, why: '明牌里没有更合适的', targets: ['[data-deck]'] } : { text: `${by}拿明牌${nameOf(card)}`, why: card ? `${birdOf(card).points} 分，${opShort(birdOf(card).op)}` : '这张最合适', targets: [`[data-tray="${a.from}"]`] }
    }
    case 'cards': {
      const names = a.cards.map(nameOf).join('、'), targets = a.cards.map((c) => `[data-hand="${c}"]`)
      return w?.kind === 'drop' ? { text: `${by}弃掉${names}`, why: '这张最难派上用场', targets } : { text: `把${names}垫到${under}下面`, why: '每张垫卡 1 分，还有附赠', targets }
    }
    case 'spend': return { text: `${by}弃掉${birdAt(a.at)}身上 1 颗蛋`, why: w?.kind === 'spend' ? `换 ${w.n} ${w.get === 'dice' ? '个食物' : '张鸟卡'}` : '', targets: [slotTarget(a.at)] }
    case 'use': return { text: w?.at ? `使用${birdAt(w.at.row * 5 + w.at.col)}的技能` : '使用技能', why: w?.kind !== 'use' ? '' : w.op.do === 'sweep' ? `先重掷骰塔，再${opShort(w.op)}` : opShort(w.op), targets: ['[data-use]'] }
    case 'echo': { const slot = (w?.at?.row ?? 0) * 5 + a.col, p = perchAt(side, slot); return { text: `${by}再激活一次${birdAt(slot)}`, why: p ? opShort(birdOf(p.card).op) : '', targets: [slotTarget(slot)] } }
    case 'bonus': return { text: `留下奖励卡「${BONUSES[a.card - 1]?.name ?? '保密'}」`, why: BONUSES[a.card - 1]?.text ?? '', targets: [`[data-bonus="${a.card}"]`] }
    case 'pass': return { text: w?.kind === 'again' ? '不再打鸟' : w?.at ? `不用${birdAt(w.at.row * 5 + w.at.col)}的技能` : '剩下的不要了', why: '现在用它不划算', targets: ['[data-pass]'] }
  }
}
/** 终局六项，相加等于总分；剩余食物只在同分时比较 */
export function summarize(s: WingState): Summary {
  const all = s.sides.map(tally)
  return { breakdown: [
    { label: '鸟卡', values: all.map((t) => t.birds) },
    { label: '奖励卡', values: all.map((t) => t.bonus) },
    { label: '轮次目标', values: all.map((t) => t.goals) },
    { label: '鸟蛋', values: all.map((t) => t.eggs) },
    { label: '储粮', values: all.map((t) => t.stored) },
    { label: '垫卡', values: all.map((t) => t.tucked) },
    { label: '剩余食物（同分时比）', values: s.sides.map((p) => sum(p.food)), plain: true },
  ] }
}
