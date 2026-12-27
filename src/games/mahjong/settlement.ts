import { mustDiscard, pattern, seats, suit, winds, winning, type State } from './rules'
import { flow } from './settings'

export const playing = (s: State) => seats.filter(i => !s.players[i]!.win || flow(s.options))

function post(s: State, label: string, values: number[], kongOwner: number | null = null) {
  s.bills.push({ label, values, kongOwner })
  s.players.forEach((p, i) => { p.score += values[i]! })
}
function pay(s: State, label: string, to: number, from: number[], amount: number, kong = false) {
  const values = seats.map(() => 0)
  for (const i of from) {
    values[i]! -= amount
    values[to]! += amount
  }
  post(s, label, values, kong ? to : null)
}

export function kongScore(s: State, i: number, kind: 'kong' | 'added' | 'hidden', from: number | null) {
  const o = s.options
  s.kong = { bill: -1, from }
  const sc = o.region === 'sichuan'
  if (!(sc ? o.wind : o.gdKong)) return
  const label = sc ? (kind === 'hidden' ? '下雨' : '刮风') : '杠分'
  const payers = from === null ? playing(s).filter(t => t !== i) : [from]
  pay(s, label, i, payers, o.multiplier * (kind === 'added' ? 1 : kind === 'kong' && !sc ? o.exposed : 2), true)
  s.kong.bill = s.bills.length - 1
}

function flowerPig(s: State, i: number) {
  const p = s.players[i]!
  return s.options.ding ? mustDiscard(p) : new Set([...p.hand, ...p.melds.flatMap(m => m.tiles)].map(suit)).size === 3
}

export function exhausted(s: State) {
  const o = s.options, sc = o.region === 'sichuan'
  const live = seats.filter(i => !s.players[i]!.win)
  const pigs = live.filter(i => flowerPig(s, i))
  const ready = s.players.map((p, i) => {
    if (!sc || p.win || pigs.includes(i)) return 0
    let best = 0
    for (let t = 0; t < 27; t++) best = Math.max(best, pattern(p, o, t)?.points ?? 0)
    return best
  })
  if (sc && o.pigs) {
    for (const i of seats.filter(i => !pigs.includes(i))) {
      if (pigs.length) pay(s, '查花猪', i, pigs, o.multiplier * 2 ** o.cap)
    }
  }
  if (sc && o.checkReady) {
    const unpaid = live.filter(i => !pigs.includes(i) && !ready[i])
    for (const i of live) if (ready[i] && unpaid.length) pay(s, '查大叫', i, unpaid, ready[i]!)
  }
  for (const { kongOwner: i, values } of s.bills.slice()) {
    if (i !== null && (sc ? o.refund && live.includes(i) && !ready[i] : o.emptyKong)) {
      post(s, sc ? '退税' : '黄庄黄杠', values.map(n => n ? -n : 0))
    }
  }
  s.phase = 'end'
  s.pending = []
  s.note = '牌墙已空 · ' + (s.players.some(p => p.win) ? '本局结束' : '流局')
}

export function horseSeat(t: number) {
  return (t < 27 ? t % 9 : t < 31 ? t - 27 : t - 31) % 4
}

/** 先锁定本次所有胡家，再分配积分。一炮多响只消耗一张牌、只翻一次马。 */
export function settle(s: State, winners: number[], self: boolean) {
  const o = s.options, gd = o.region === 'guangdong'
  const source = self ? s.turn : s.last!.seat
  const tile = self ? s.drawn! : s.last!.tile
  const others = playing(s).filter(i => i !== source)
  if (gd && o.horses) s.horses = s.wall.slice(-o.horses)
  const notes: string[] = []
  for (const i of winners) {
    const p = s.players[i]!, r = winning(s, i, self)!
    const hits = s.horses.filter(t => horseSeat(t) === i).length
    if (hits) r.tags.push('中马×' + hits)
    r.points *= 1 + hits
    const direct = self && s.kong?.from != null ? s.kong.from : null
    const robbed = gd && !self && s.last!.rob && o.robCover
    let payers = self ? others : robbed ? seats.filter(j => j !== i) : [source]
    if (direct !== null && o.flower === 'one') payers = [direct]
    const cover = robbed ? source : direct !== null && o.flower === 'cover' ? direct : gd && self && o.liability ? p.cover : null
    const values = seats.map(() => 0)
    for (const j of payers) {
      const amount = r.points * (gd && o.dealerDouble && (!i || !j) ? 2 : 1)
      values[i]! += amount
      values[cover ?? j]! -= amount
    }
    const label = self ? '自摸' : s.last!.rob ? '抢杠' : '接炮'
    const gains = r.tags.filter(tag => tag === '尾灯' || tag === '换门连胡')
    if (gains.includes('尾灯')) p.usedWallLight = true
    if (gains.includes('换门连胡')) p.usedCrossSuit = true
    const item = [label, ...gains].join('·')
    post(s, item, values)
    notes.push(winds[i] + item + ' +' + values[i])
    p.win = { ...r, from: source, tile }
    p.wins++
  }
  if (!self && !gd && o.transfer && s.kong && s.kong.bill >= 0 && !s.last!.rob) {
    const bill = s.bills[s.kong.bill]!
    const amount = bill.values[source]!
    // 多响平分，不能整除时余数按座次给离放炮者最近的胡家。
    winners.forEach((i, j) => {
      const share = Math.floor(amount / winners.length) + Number(j < amount % winners.length)
      if (share) pay(s, '呼叫转移', i, [source], share)
    })
    bill.kongOwner = null
  }
  if (self) s.players[source]!.hand.splice(s.players[source]!.hand.indexOf(tile), 1)
  else if (!s.last!.rob) s.players[source]!.river.pop()
  s.wonTiles.push(tile)
  if (gd && o.horses) s.wall.splice(-o.horses)
  s.last = null
  s.note = notes.join(' · ')
  s.drawn = null
  if (gd || o.mode === 'single' || playing(s).length < 2) {
    s.phase = 'end'
    s.pending = []
  }
}
