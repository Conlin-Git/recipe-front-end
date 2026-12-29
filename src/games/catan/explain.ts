import type { Explained, HintTarget, Summary } from '../core/registry'
import type { Seat } from '../core/types'
import { CARDS, COST, GRID, KNIGHT, LAND_NAME, MONOPOLY, PLENTY, pips, POINT, RES_NAME, ROADS } from './data'
import { rate, type CatanAction, type CatanState } from './engine'
import { centers, H, mids, verts, W } from './layout'

const list = (cards: readonly number[]) => cards.flatMap((n, r) => (n ? [`${n} ${RES_NAME[r]}`] : [])).join('、')
const spot = (p: { x: number; y: number }, r = 26): HintTarget => ({ in: '.island', x: (p.x - r) / W, y: (p.y - r) / H, w: (r * 2) / W, h: (r * 2) / H })
/** 一个路口周围的产出：点数越多越常产 */
function around(s: CatanState, v: number) {
  const hexes = GRID.vertices[v]!.hexes.filter((h) => s.lands[h] !== -1)
  return { text: hexes.map((h) => `${s.numbers[h]} 点${RES_NAME[s.lands[h]!]}`).join('、'), pips: [...new Set(hexes.map((h) => s.numbers[h]!))].reduce((n, x) => n + pips(x), 0) }
}
export function explain(s: CatanState, seat: Seat, a: CatanAction): Explained {
  const foot = ['.cat .foot'], price = (kind: keyof typeof COST) => `花 ${list(COST[kind])}`
  switch (a.type) {
    case 'town': { const x = around(s, a.at); return { text: '在这个路口建村庄', why: `挨着 ${x.text || '海岸'}，36 种掷法里有 ${x.pips} 种会产出`, targets: [spot(verts[a.at]!)] } }
    case 'city': return { text: '把村庄升级成城市', why: `${price('city')}，周围产出翻倍（${around(s, a.at).text}）`, targets: [spot(verts[a.at]!, 32)] }
    case 'road': return { text: a.contract ? '雇工修路' : '在这里铺路', why: a.contract ? '花 1 木、2 羊毛，省下 1 砖，消耗一次雇工' : '通向更好的路口，也能争最长道路', targets: [spot(mids[a.at]!, 30)] }
    case 'card': return { text: '买一张发展卡', why: `${price('card')}，可能是骑士或胜利点`, targets: ['.cat .build:nth-child(4)'] }
    case 'roll': return { text: '掷骰子', targets: foot }
    case 'discard': return { text: `弃掉 ${list(a.cards)}`, why: '留下马上能用来建造的资源', targets: a.cards.flatMap((n, r) => (n ? [`[data-hand="${r}"]`] : [])) }
    case 'robber': if (a.at === s.robber) return { text: '强盗留在沙漠', why: '友善强盗：别处都挨着只有 2 分的人', targets: [spot(centers[a.at]!, 50)] }
      return { text: `把强盗移到${s.lands[a.at] === -1 ? '沙漠' : `${s.numbers[a.at]} 点${LAND_NAME[s.lands[a.at]!]}`}`, why: '卡住领先玩家的产出', targets: [spot(centers[a.at]!, 50)] }
    case 'steal': return { text: `抢 @${a.from} 一张牌`, why: `他手里有 ${s.count[a.from]} 张`, targets: ['.cat .sheet'] }
    case 'knight': return { text: `打出${CARDS[KNIGHT]!.name}`, why: '移走强盗、抢一张牌，还能争最大骑士', targets: ['.cat .mycards'] }
    case 'roads': return { text: `打出${CARDS[ROADS]!.name}`, why: CARDS[ROADS]!.text, targets: ['.cat .mycards'] }
    case 'plenty': return { text: `打出${CARDS[PLENTY]!.name}，拿${RES_NAME[a.a]}和${RES_NAME[a.b]}`, why: '补齐这回合要用的资源', targets: ['.cat .mycards'] }
    case 'monopoly': return { text: `打出${CARDS[MONOPOLY]!.name}，收走所有${RES_NAME[a.res]}`, targets: ['.cat .mycards'] }
    case 'bank': return { text: `和银行用 ${rate(s, seat, a.give)} ${RES_NAME[a.give]}换 1 ${RES_NAME[a.want]}`, why: '换来的正好能用来建造', targets: [`[data-hand="${a.give}"]`, '.cat .side-btn'] }
    case 'offer': return { text: `向大家报价：给 ${list(a.give)}，要 ${list(a.want)}`, targets: ['.cat .line'] }
    case 'reply': return a.yes ? { text: '接受报价', targets: ['.cat .answer'] } : { text: '不换', why: '对方得到的更关键', targets: ['.cat .answer'] }
    case 'deal': return { text: `和 @${a.with} 成交`, targets: ['.cat .answer'] }
    case 'cancel': return { text: '取消报价', targets: ['.cat .answer'] }
    case 'stop': return { text: '不再铺免费的路', targets: foot }
    case 'end': return { text: '结束回合', targets: foot }
  }
}
export function summarize(s: CatanState): Summary {
  const seats = s.count.map((_, seat) => seat)
  const houses = (level: number) => seats.map((seat) => s.owner.filter((o, v) => o === seat && s.level[v] === level).length * level)
  return { breakdown: [
    { label: '村庄', values: houses(1) }, { label: '城市', values: houses(2) },
    { label: '最长道路', values: seats.map((seat) => (s.longest === seat ? 2 : 0)) }, { label: '最大骑士', values: seats.map((seat) => (s.army === seat ? 2 : 0)) },
    { label: '胜利点卡', values: seats.map((seat) => s.devs[seat]?.[POINT] ?? 0) },
  ] }
}
