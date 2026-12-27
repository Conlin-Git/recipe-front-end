/** 把动作翻译成一句中文：复盘解说和「提示一步」共用。完整局面和脱敏局面都要能用。 */
import type { Explained } from '../core/registry'
import type { Seat } from '../core/types'
import { railCost } from './ai'
import { cardLabel, COLOR_NAME, LOCO, POINTS, TICKETS, ticketLabel, trackLabel, TRACKS } from './data'
import { path } from './graph'
import { hubBonus, isMade, payText, trackText, type RailAction, type RailState } from './rules'

/** 占下这条线路后，手里哪张车票离完成最近、近了多少 */
function serves(s: RailState, seat: Seat, track: number): string | null {
  const cost = railCost(s, seat), { len } = TRACKS[track]!
  let best: { ticket: number; left: number; gain: number } | null = null
  for (const t of s.players[seat]?.tickets ?? []) {
    if (isMade(s, seat, t)) continue
    const { a, b } = TICKETS[t]!, before = path(a, b, (x) => cost[x]!), after = path(a, b, (x) => (x === track ? 0 : cost[x]!))
    if (!before || !after) continue
    const gain = before.cost - after.cost, left = after.tracks.filter((x) => x !== track && cost[x]! > 0).reduce((n, x) => n + TRACKS[x]!.len, 0)
    if (gain > 0.5 && (!best || left < best.left)) best = { ticket: t, left, gain }
  }
  if (!best) return null
  return best.left ? `「${ticketLabel(best.ticket)}」这张票还差 ${best.left} 节` : `直接完成「${ticketLabel(best.ticket)}」，值 ${TICKETS[best.ticket]!.points} 分${len > 3 ? '，线路本身分也高' : ''}`
}
/** 多拿这种颜色能用在哪条想占的线路上 */
function useOf(s: RailState, seat: Seat, card: number): string | null {
  const cost = railCost(s, seat)
  for (const t of s.players[seat]?.tickets ?? []) {
    if (isMade(s, seat, t)) continue
    const way = path(TICKETS[t]!.a, TICKETS[t]!.b, (x) => cost[x]!)
    const track = way?.tracks.find((x) => cost[x]! > 0 && (card === LOCO || TRACKS[x]!.color === card)) ?? way?.tracks.find((x) => cost[x]! > 0 && TRACKS[x]!.color === null)
    if (track !== undefined) return `「${ticketLabel(t)}」要经过${trackLabel(track)}，${card === LOCO ? '机车能顶任何颜色' : TRACKS[track]!.color === null ? '灰色线路凑够同色就能占' : `正好要${COLOR_NAME[card]}色`}`
  }
  return null
}

export function explain(s: RailState, seat: Seat, a: RailAction, viewer?: Seat): Explained {
  switch (a.type) {
    case 'take': {
      const card = s.market[a.slot] ?? LOCO
      return {
        text: `拿走明牌里的${cardLabel(card)}`,
        why: `${useOf(s, seat, card) ?? '手里多攒一张同色的，后面占长线更快'}${card === LOCO ? '。明牌的机车算两张，这回合只能拿它' : s.phase === 'second' ? '' : '。之后还能再摸一张'}`,
        targets: [`[data-slot="${a.slot}"]`],
      }
    }
    case 'deck': return { text: '从牌堆摸一张', why: `明牌里没有更合适的颜色，牌堆还有 ${s.deckLeft} 张，也可能摸到机车`, targets: ['[data-deck]'] }
    case 'claim': {
      const { len } = TRACKS[a.track]!, left = (s.players[seat]?.trains ?? len) - len
      return {
        text: `占下${trackText(a.track)}，打出 ${payText(a.track, a)}${hubBonus(s, seat, a.track) ? '，枢纽 +' + hubBonus(s, seat, a.track) : ''}`,
        why: `${serves(s, seat, a.track) ?? `立即得 ${POINTS[len]} 分`}。放完还剩 ${left} 节车厢`,
        targets: [`[data-track="${a.track}"]`],
      }
    }
    case 'tickets': return { text: `抽 ${Math.min(3, s.pileLeft)} 张车票`, why: viewer !== undefined ? '抽到哪几张只有他自己知道，至少要留 1 张' : '手里的车票做得差不多了，车厢还够，再接一单。至少要留 1 张', targets: ['[data-pile]'] }
    case 'keep': {
      if (viewer !== undefined) {
        const extra = (s.players[seat]?.offerCount ?? 0) - a.tickets.length
        return { text: `留下 ${a.tickets.length} 张车票`, why: `${extra > 0 ? `退回 ${extra} 张。` : ''}留的是哪几张，终局翻开才知道`, targets: [`[data-seat="${seat}"]`] }
      }
      const mine = s.players[seat]?.offer, back = mine ? mine.length - a.tickets.length : 0
      return {
        text: `留下 ${a.tickets.length} 张车票：${a.tickets.map((t) => `${ticketLabel(t)} ${TICKETS[t]!.points} 分`).join('、')}`,
        why: `${a.tickets.length > 1 ? '这几张的路线能共用一段，车厢也够' : '这一张和现有的路线最顺'}${back ? `，退回 ${back} 张` : ''}`,
        targets: a.tickets.map((t) => `[data-offer="${t}"]`),
      }
    }
    case 'pass': return { text: '跳过这回合', why: '没有车厢牌可摸、没有车票可抽，也占不了任何线路', targets: ['[data-pass]'] }
  }
}
