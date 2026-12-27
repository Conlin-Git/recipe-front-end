import type { Explained, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { describe, GOODS_NAME, LANDS, SHIP_TWO, TILES } from './data'
import { depotOf, has, sellRate, shipLoad, type BurgundyAction, type BurgundyState } from './engine'

export function explain(s: BurgundyState, seat: Seat, a: BurgundyAction): Explained {
  const p = s.players[seat]!, land = LANDS[p.land]!, buttons = ['.burg .go']
  const dice = 'die' in a && a.die >= 0 ? `用 ${p.dice[a.die]} 点` : ''
  switch (a.type) {
    case 'roll': return { text: '掷骰，开始这一轮', targets: buttons }
    case 'take': { const d = depotOf(s, a.tile); return { text: `${dice}从 ${d + 1} 号仓库拿${describe(a.tile).name}`, why: describe(a.tile).text, targets: [`[data-tile="${a.tile}"]`] } }
    case 'buy': return { text: `花 2 银买${describe(a.tile).name}`, why: describe(a.tile).text, targets: [`[data-tile="${a.tile}"]`] }
    case 'place': {
      const tile = p.store[a.slot]!, region = land.regions[land.regionOf[a.at]!]!, left = region.filter((c) => p.cells[c] === -1).length - 1
      return { text: `${dice}把${describe(tile).name}放到 ${land.dice[a.at]} 点的格子`, why: left ? describe(tile).text : `正好填满 ${region.length} 格区域，拿区域分和阶段分`, targets: [`[data-store="${a.slot}"]`, `[data-cell="${a.at}"]`] }
    }
    case 'sell': return { text: `${dice}卖掉 ${p.goods[a.good]} 块${GOODS_NAME[a.good]}`, why: `得 ${p.goods[a.good]! * sellRate(s)} 分，外加货款`, targets: [`[data-good="${a.good}"]`] }
    case 'salvage': return { text: '拆掉' + describe(p.store[a.slot]!).name + '，获得两名工人', targets: buttons }
    case 'workers': return { text: `${dice}雇工人`, why: '工人能调整骰点，下一轮更灵活', targets: buttons }
    case 'ship': return { text: `从 ${a.depot + 1} 号${has(p, SHIP_TWO) ? `和 ${((a.depot + 1) % 6) + 1} 号` : ''}仓库搬走 ${shipLoad(s, p, a.depot).reduce((x, y) => x + y, 0)} 块货物`, why: '攒够同种货物再一起卖更划算', targets: [`.burg .depot:nth-child(${a.depot + 1})`] }
    case 'skip': return { text: '放弃这个连锁效果', targets: buttons }
    case 'end': return { text: '结束回合', targets: buttons }
  }
}
export function summarize(s: BurgundyState): Summary {
  const f = s.final
  if (!f) return {}
  const tally = s.players.map((p) => p.tally ?? [0, 0, 0])
  const known = s.players.every((p) => p.tally)
  return { breakdown: [
    ...(known ? [{ label: '铺设板块', values: tally.map((t) => t[0]!) }, { label: '填满区域与颜色', values: tally.map((t) => t[1]!) }, { label: '卖货', values: tally.map((t) => t[2]!) }]
      // 更新前开始的对局没有分项记录，合并成一行
      : [{ label: '对局中得分', values: s.players.map((p, i) => p.vp - f[i]!.goods - f[i]!.silver - f[i]!.workers - f[i]!.cloister) }]),
    { label: '修道院终局', values: f.map((x) => x.cloister) },
    { label: '剩余货物、银与工人', values: f.map((x) => x.goods + x.silver + x.workers) },
    { label: '放下的板块数', values: s.players.map((p) => p.cells.filter((c) => c !== -1 && TILES[c]).length), plain: true },
  ] }
}
