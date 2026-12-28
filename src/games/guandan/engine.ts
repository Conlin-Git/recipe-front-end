import { shuffle } from '../core/rng'
import { round, start, range, finish, type Round, type Move, type Rng } from '../shared/round'
import { beats, faces, identify, label, patterns, power, rank, sorted, wild, type Pattern } from './cards'

export interface State extends Round {
  hands: number[][]
  level: number
  last: Pattern | null
  /** 这一墩每个座位最后公开的牌，空数组为过牌。进还贡不进入桌面。 */
  played: (number[] | null)[]
  lead: number
  places: number[]
  passes: number
  match: boolean
  levels: number[]
  deal: number
  leadTeam: number
  firstLead: number
  returns: number[][]
  returnLimit?: 8 | 9
  relay?: { left: boolean[]; declared: boolean }
}
const deal = (level: number, rng: Rng) => {
  const cards = shuffle(rng, range(108))
  return range(4).map((i) => sorted(cards.slice(i * 27, i * 27 + 27), level))
}
const play = (cards: number[]): Move => ({ type: 'play', at: 0, cards })
const pass: Move = { type: 'pass', at: 0 }
const partner = (p: number) => (p + 2) % 4
// 与普通出牌同一次提交，at = 1 声明让先。能否转交在收墩时判定。
export const RELAY = 1
const newRelay = () => ({ left: [true, true], declared: false })
export const canRelay = (s: State, p: number) =>
  !!s.relay?.left[p % 2] && !s.returns.length && !s.end && !!s.hands[partner(p)]!.length
export const mayDeclare = (s: State, p: number, count: number) =>
  canRelay(s, p) && count > 0 && count < s.hands[p]!.length
const strongest = (s: State, p: number) => s.hands[p]!.find((c) => !wild(c, s.level))!
function transfer(s: State, from: number, to: number, c: number) {
  s.hands[from] = s.hands[from]!.filter((v) => v !== c)
  s.hands[to] = sorted([...s.hands[to]!, c], s.level)
}
function newHand(s: State, order: number[], rng: Rng) {
  const first = order[0]!,
    last = order[3]!
  s.deal++
  if (s.relay) s.relay = newRelay()
  s.hands = deal(s.level, rng)
  s.places = []
  s.passes = 0
  s.last = null
  s.played.fill(null)
  s.turn = first
  const double = partner(first) === order[1]
  const losers = double ? [last, order[2]!] : [last]
  if (losers.flatMap((i) => s.hands[i]!).filter((c) => rank(c) === 14).length === 2) {
    s.news = '两张大王抗贡，头游先出'
    return
  }
  losers.sort((a, b) => power(rank(strongest(s, b)), s.level) - power(rank(strongest(s, a)), s.level))
  s.firstLead = losers[0]!
  const paid: string[] = []
  for (const [j, from] of losers.entries()) {
    const to = order[j]!,
      c = strongest(s, from)
    transfer(s, from, to, c)
    s.returns.push([to, from])
    paid.push(from + 1 + ' 号进贡 ' + label(c) + ' 给 ' + (to + 1) + ' 号')
  }
  s.news = paid.join('，')
}
/** 升级赛换局后刚发完牌，到第一手牌打出之前：这时桌上写着上一局的结果和进贡 */
export const redealt = (s: State) => s.deal > 1 && !s.end && s.hands.reduce((n, h) => n + h.length, 0) === 108
export function returnable(s: State, p: number) {
  const small = s.hands[p]!.filter((c) => rank(c) + 2 <= (s.returnLimit ?? 10) && rank(c) !== s.level)
  return small.length ? small : s.hands[p]!.slice(-1)
}
export function check(s: State, p: number, a: Move) {
  if (a.at !== 0 && !(a.at === RELAY && a.type === 'play' && mayDeclare(s, p, a.cards?.length ?? 0))) return '操作有误'
  if (a.type === 'pass') return s.returns.length || !s.last || a.cards !== undefined ? '此时不能过牌' : null
  const hand = s.hands[p]!,
    cards = a.cards
  if (
    !Array.isArray(cards) ||
    !cards.length ||
    cards.length > 10 ||
    new Set(cards).size !== cards.length ||
    !cards.every((x) => Number.isInteger(x) && x >= 0 && hand.includes(x))
  )
    return '请重新选择手里的牌'
  if (s.returns.length)
    return a.type === 'return' && cards.length === 1 && returnable(s, p).includes(cards[0]!)
      ? null
      : '请还一张不超过 ' + (s.returnLimit ?? 10) + ' 的非级牌，无候选还最小牌'
  if (a.type !== 'play' || !identify(cards, s.level, s.last)) return '牌型不符或没有压过桌面'
  return null
}
export function options(s: State, p: number) {
  if (s.returns.length) return returnable(s, p).map((c) => ({ type: 'return', at: 0, cards: [c] }))
  const combos = patterns(s.hands[p]!, s.level).filter((x) => beats(x, s.last))
  const declarations = combos.filter(x => mayDeclare(s, p, x.cards.length))
    .map(x => ({ ...play(x.cards), at: RELAY }))
  return [...combos.map((x) => play(x.cards)), ...declarations, ...(s.last ? [pass] : [])]
}
function roundOver(s: State, rng: Rng) {
  const order = [...s.places, ...range(4).filter((i) => !s.places.includes(i))]
  const first = order[0]!,
    team = first % 2,
    mate = partner(first)
  const gain = 4 - order.indexOf(mate)
  s.scores[team]! += gain
  s.scores[team + 2]! += gain
  const report = first + 1 + ' 号头游，同伴第 ' + (5 - gain) + ' 名，升 ' + gain + ' 级'
  if (!s.match || (s.levels[team] === 12 && s.level === 12 && gain >= 2 && s.leadTeam === team)) {
    finish(s, report, [first, mate])
  } else {
    s.levels[team] = Math.min(12, s.levels[team]! + gain)
    s.level = s.levels[team]!
    s.leadTeam = team
    newHand(s, order, rng)
    s.news = report + ' · ' + s.news
  }
}
export const engine = round<State>({
  defaults: { level: 0, match: false },
  setup(_n, rng, o) {
    const level = typeof o.level === 'number' && range(13).includes(o.level) && !o.match ? o.level : 0
    return {
      ...start(4, '对面是队友，红心 ' + faces[level] + ' 可配牌'),
      level,
      hands: deal(level, rng),
      last: null,
      played: [null, null, null, null],
      lead: 0,
      passes: 0,
      places: [],
      match: o.match === true,
      ...(o.extVersion === 1 && o.match === true && (o.xReturnLimit === 8 || o.xReturnLimit === 9)
        ? { returnLimit: o.xReturnLimit } : {}),
      ...(o.extVersion === 1 && o.xRelayLead === true ? { relay: newRelay() } : {}),
      levels: [0, 0],
      deal: 1,
      returns: [],
      leadTeam: -1,
      firstLead: 0,
    }
  },
  view: (s, p) => ({ ...s, hands: s.hands.map((h, i) => (i === p ? h : h.map(() => -1))) }),
  score: (s, p) => (s.end ? s.scores[p]! : s.hands[p]!.length + ' 张'),
  check,
  moves: options,
  apply(s, p, a, rng) {
    if (a.type === 'return') {
      const from = s.returns.shift()![1]!
      transfer(s, p, from, a.cards![0]!)
      if (s.returns.length) s.turn = s.returns[0]![0]!
      else s.turn = s.firstLead
      s.news += ' · ' + (p + 1) + ' 号已还贡'
      return
    }
    // 兼容没有公开牌列的旧局面，接风后从空桌开始。
    s.played ??= [null, null, null, null]
    if (a.type === 'play') {
      if (s.relay) s.relay.declared = a.at === RELAY
      s.played[p] = [...a.cards!]
      const cards = a.cards!
      s.last = identify(cards, s.level, s.last)!
      s.lead = p
      s.passes = 0
      s.hands[p] = s.hands[p]!.filter((c) => !cards.includes(c))
      s.news = p + 1 + ' 号 · ' + s.last.kind + ' ' + cards.map(label).join(' ')
      if (s.relay?.declared) s.news += ' · 让先'
      if (!s.hands[p]!.length) {
        s.places.push(p)
        if (s.places.length === 3 || (s.places.length === 2 && s.places.includes(partner(p)))) return roundOver(s, rng)
      }
    } else {
      s.played[p] = []
      s.passes++
      s.news = p + 1 + ' 号过牌'
      if (s.passes >= s.hands.filter((h) => h.length).length - Number(!!s.hands[s.lead]!.length)) {
        const finished = !s.hands[s.lead]!.length
        const relay = !finished && s.relay?.declared && canRelay(s, s.lead)
        if (relay) s.relay!.left[s.lead % 2] = false
        if (s.relay) s.relay.declared = false
        s.turn = finished || relay ? partner(s.lead) : s.lead
        s.last = null
        s.played.fill(null)
        s.passes = 0
        s.news = relay ? s.lead + 1 + ' 号让先，' + (s.turn + 1) + ' 号领出' : s.turn + 1 + ' 号' + (finished ? '接风' : '领出')
        return
      }
    }
    do {
      s.turn = (s.turn + 1) % 4
    } while (!s.hands[s.turn]!.length)
  },
  rate(s, p, a, d) {
    if (a.type === 'pass') return s.lead === partner(p) ? 20 : -1
    if (a.type === 'return') return -power(rank(a.cards![0]!), s.level)
    const cards = a.cards!
    if (cards.length === s.hands[p]!.length) return 100
    const pat = identify(cards, s.level, s.last)!
    const save = d === 'hard' ? cards.filter((c) => wild(c, s.level)).length * 1.8 : 0
    const mate = s.hands[partner(p)]!.length
    const relay = a.at === RELAY ? (mate <= 3 && mate < s.hands[p]!.length - cards.length ? 3 : -3) : 0
    return 3 + cards.length * 1.65 - pat.value * 0.17 - save - (pat.bomb ? cards.length * 1.5 : 0) + relay
  },
})
