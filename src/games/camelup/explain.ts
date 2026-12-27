import type { Explained } from '../core/registry'
import { rngFrom } from '../core/rng'
import type { Seat } from '../core/types'
import { prizeValue, ticketValue } from './ai'
import { legOdds, raceOdds } from './odds'
import { nameOfCamel, nextTicket, type CamelAction, type CamelState } from './rules'

const percent = (p: number) => `${Math.round(p * 100)}%`
const coins = (v: number) => (Math.abs(v) < 0.05 ? '不赚不亏' : `${v > 0 ? '赚' : '亏'} ${Math.abs(v).toFixed(1)} 枚`)

export function explain(s: CamelState, seat: Seat, a: CamelAction, viewer?: Seat): Explained {
  switch (a.type) {
    case 'roll': return { text: '摇金字塔', why: '稳拿 1 枚金币，眼下没有明显更划算的选择', targets: ['[data-pyramid]'] }
    case 'bet': {
      const odds = legOdds(s), value = nextTicket(s, a.camel) ?? 2
      return {
        text: `拿${nameOfCamel(a.camel)}的 ${value} 元票`,
        why: `把剩下的骰子全算一遍：它有 ${percent(odds.first[a.camel]!)} 拿本赛段第一、${percent(odds.second[a.camel]!)} 拿第二，这张票平均${coins(ticketValue(odds, a.camel, value))}`,
        targets: [`[data-ticket="${a.camel}"]`, '[data-tab="bet"]'],
      }
    }
    case 'tile': {
      const mine = s.tiles[seat] ?? null, board = a.kind > 0 ? '绿洲' : '沙漠'
      const next = legOdds({ ...s, tiles: s.tiles.map((t, i) => (i === seat ? { at: a.at, kind: a.kind } : t)) })
      return {
        text: mine?.at === a.at ? `把第 ${a.at} 格的地形板翻成${board}` : `${mine ? '把地形板挪' : `把${board}放`}到第 ${a.at} 格${mine ? `，${board}朝上` : ''}`,
        why: `本赛段平均有 ${next.hits[a.at]!.toFixed(1)} 次骆驼停在这一格，每次你得 1 枚${s.station === a.at ? '，首次额外得 1 枚' : ''}${a.kind < 0 ? '，还能让它退 1 格' : ''}`,
        targets: [`[data-space="${a.at}"]`, '[data-tab="tile"]'],
      }
    }
    case 'final': {
      if (viewer !== undefined) return { text: `往${a.pile === 'win' ? '冠军' : '垫底'}堆悄悄押了一张`, why: '押的是哪只骆驼，翻牌前只有他自己知道', targets: ['[data-tab="final"]'] }
      const chance = raceOdds(s, 400, rngFrom(1))[a.pile][a.camel]!, ahead = s.finals[a.pile].length, what = a.pile === 'win' ? '夺冠' : '垫底'
      return {
        text: `押${nameOfCamel(a.camel)}${what}`,
        why: `模拟整场比赛，它有 ${percent(chance)} ${what}。${ahead ? `前面已经有 ${ahead} 张，押对大约得 ${prizeValue(s, seat, a.pile, chance).toFixed(1)} 枚` : '你第一个押，押对得 8 枚'}`,
        targets: [`[data-hand="${a.camel}"]`, '[data-tab="final"]'],
      }
    }
  }
}
