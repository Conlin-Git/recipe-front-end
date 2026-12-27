import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { cardOf, CAPITAL, LINKS, SCI, T, tokenOf, wonderOf, type Card } from './data'
import { cardQuote, other, sellGain, statsOf, symbolsOf, tally, wonderQuote, type DuelAction, type DuelState, type Tally } from './rules'
import { cardEffect, payText, wonderEffect } from './text'

const slotAt = (slot: number) => `[data-slot="${slot}"]`
/** 从 seat 看冲突标记离对方首都还有几格 */
const toCapital = (s: DuelState, seat: Seat) => CAPITAL - (seat === 0 ? s.pawn : -s.pawn)

function buildWhy(s: DuelState, seat: Seat, c: Card): string {
  const mine = statsOf(s.cities[seat]!), rival = other(seat), theirs = statsOf(s.cities[rival]!)
  if (c.sci !== null) {
    if (mine.sci[c.sci] === 1) return `和手里的「${SCI[c.sci]}」凑成一对，可以选一个发展标记`
    if (!mine.sci[c.sci]) return `不同的科技符号达到 ${symbolsOf(mine) + 1} 种，集齐 6 种立刻获胜`
  }
  if (c.shield) return `${toCapital(s, seat) <= c.shield + 3 ? `离 @${rival} 的首都只剩 ${toCapital(s, seat)} 格` : toCapital(s, rival) <= 4 ? '对方快推到我的首都了，先顶回去' : '把冲突标记往对方推，占住军事分'}`
  if (c.color === 'green' || symbolsOf(theirs) >= 4) return '也不把它留给对手'
  return cardEffect(c)
}

export function explain(s: DuelState, seat: Seat, a: DuelAction): Explained {
  const city = s.cities[seat]!, rival = other(seat)
  const mine = statsOf(city), theirs = statsOf(s.cities[rival]!)
  switch (a.type) {
    case 'pick': return { text: `选下${wonderOf(a.wonder).name}`, why: wonderEffect(wonderOf(a.wonder)), targets: [`[data-offer="${a.wonder}"]`] }
    case 'first': return a.seat === seat ? { text: '这个时代自己先手', why: '先挑露出来的牌', targets: ['[data-first="me"]'] } : { text: `这个时代让 @${rival} 先手`, why: '第一行没有急着要的，等对方翻开下面的牌', targets: ['[data-first="rival"]'] }
    case 'sell': {
      const id = s.board[a.slot]?.card ?? null
      return { text: `弃掉${id === null ? '一张牌' : cardOf(id).name}，换 ${sellGain(mine) - (a.order ? 2 : 0)} 金${a.order ? '并存备料单' : ''}`, why: id !== null && cardQuote(city, mine, theirs, cardOf(id)).total > city.coins ? '眼下买不起，先换成金币' : '这张用处不大，也不留给对手', targets: [slotAt(a.slot), '[data-act="sell"]'] }
    }
    case 'build': {
      const id = s.board[a.slot]?.card ?? null
      if (id === null) return { text: '建造一张牌', targets: [slotAt(a.slot)] }
      const c = cardOf(id), q = cardQuote(city, mine, theirs, c, a.save)
      return { text: `建造${c.name}，${q.free ? `凭「${LINKS[c.from!]}」标记免费` : q.total ? `付 ${q.total} 金` : '不花钱'}`, why: buildWhy(s, seat, c), targets: [slotAt(a.slot), '[data-act="build"]'] }
    }
    case 'wonder': {
      const w = wonderOf(a.wonder), q = wonderQuote(city, mine, theirs, w.id, a.save), id = s.board[a.slot]?.card ?? null
      return { text: `把${id === null ? '一张牌' : cardOf(id).name}压在${w.name}下，${q.total ? `付 ${q.total} 金建成` : '不花钱建成'}`, why: `${wonderEffect(w)}${w.again || !city.tokens.includes(T.theology) ? '' : '，神学让你再动一次'}。${payText(q)}`, targets: [slotAt(a.slot), `[data-act="wonder-${w.id}"]`] }
    }
    case 'token': return { text: `选发展标记「${tokenOf(a.token).name}」`, why: tokenOf(a.token).text, targets: [`[data-choice="${a.token}"]`] }
    case 'raze': return { text: `毁掉 @${rival} 的${cardOf(a.card).name}`, why: `对方少一份产出，以后要多花钱买`, targets: [`[data-choice="${a.card}"]`] }
    case 'revive': return { text: `从弃牌里免费建造${cardOf(a.card).name}`, why: cardEffect(cardOf(a.card)), targets: [`[data-choice="${a.card}"]`] }
  }
}

const ROWS: Array<[keyof Tally, string]> = [['blue', '民政（蓝）'], ['green', '科技（绿）'], ['yellow', '商业（黄）'], ['guild', '行会（紫）'], ['wonder', '奇迹'], ['token', '发展标记'], ['coins', '金币（每 3 金 1 分）'], ['war', '军事']]
export function summarize(s: DuelState): Summary {
  const tallies = [0, 1].map((seat) => tally(s, seat)), stats = s.cities.map(statsOf)
  return { breakdown: [
    ...ROWS.map(([key, label]) => ({ label, values: tallies.map((t) => t[key]) })),
    { label: '科技符号种数（6 种即胜）', values: stats.map(symbolsOf), plain: true },
    { label: `军事推进格数（${CAPITAL} 格即胜）`, values: [0, 1].map((seat) => Math.max(0, seat === 0 ? s.pawn : -s.pawn)), plain: true },
  ] }
}
