import { shuffle } from '../core/rng'
import { round, move, range, start, finish, type Move, type Round, type Rng } from '../shared/round'

// 0–12 为数字；13–17 为加分，18 为翻倍。两种指向牌和第二次机会各三张。
export const DOUBLE = 18,
  FREEZE = 19,
  THREE = 20,
  CHANCE = 21
export const deck = () => [
  0,
  ...range(12).flatMap((i) => Array<number>(i + 1).fill(i + 1)),
  13,
  14,
  15,
  16,
  17,
  DOUBLE,
  ...[FREEZE, THREE, CHANCE].flatMap((i) => [i, i, i]),
]
export const name = (c: number) =>
  c <= 12 ? String(c) : ['+2', '+4', '+6', '+8', '+10', '×2', '冻结', '连翻三张', '第二次机会'][c - 13]!
export const numbers = (row: number[]) => row.filter((c) => c <= 12)
export function points(row: number[]) {
  const nums = numbers(row)
  return (
    nums.reduce((a, x) => a + x, 0) * (row.includes(DOUBLE) ? 2 : 1) +
    row.reduce((a, c) => a + (c >= 13 && c < 18 ? (c - 12) * 2 : 0), 0) +
    (nums.length === 7 ? 15 : 0)
  )
}
type Effect = { owner: number; card: number }
export interface State extends Round {
  fourStop?: number
  /** -1 可舍盾，0 已使用未得分，6 成功加码。 */
  risk?: number[]
  pile: number[]
  trash: number[]
  rows: number[][]
  status: string[]
  dealer: number
  lap: number
  dealing: number
  cursor: number
  effects: Effect[]
  previous: number[]
}
export const canRisk = (s: State, p: number) => s.risk?.[p] === -1 && !s.effects.length && !s.status[p] && s.rows[p]!.includes(CHANCE)
export function fourBonus(s: State, p: number) {
  if (!s.fourStop) return 0
  const nums = numbers(s.rows[p]!)
  return nums.length === 4 && nums.some(v => v <= 4) ? s.fourStop : 0
}
export const roundScore = (s: State, p: number) => s.status[p] === '爆牌' ? 0
  : points(s.rows[p]!) + Math.max(0, s.risk?.[p] ?? 0) + (s.status[p] === '停牌' ? fourBonus(s, p) : 0)
export const stopScore = (s: State, p: number) => roundScore(s, p) + (!s.status[p] ? fourBonus(s, p) : 0)
export const targets = (s: State, card: number) =>
  range(s.rows.length).filter(
    (i) => !s.status[i] && (card !== CHANCE || (i !== s.effects[0]?.owner && !s.rows[i]!.includes(CHANCE))),
  )
function begin(s: State) {
  const n = s.rows.length
  s.trash.push(...s.rows.flat())
  s.rows = range(n).map(() => [])
  s.status.fill('')
  s.risk?.fill(-1)
  s.dealer = (s.dealer + 1) % n
  s.lap++
  s.effects = []
  s.dealing = n
  s.cursor = (s.dealer + 1) % n
}
/** 桌上写着的还是上一轮的结算：下一轮刚发完，没人动过手 */
export const justSettled = (s: State) => s.lap > 1 && s.news.includes(' · 最高 ')
function tally(s: State) {
  s.previous = s.rows.map((_, p) => roundScore(s, p))
  s.scores = s.scores.map((v, i) => v + s.previous[i]!)
  const flip = s.rows.findIndex((r, i) => s.status[i] !== '爆牌' && numbers(r).length === 7)
  s.news = (flip >= 0 ? flip + 1 + ' 号集齐七张！' : '第 ' + s.lap + ' 轮结算') + ' · 最高 ' + Math.max(...s.scores) + ' 分'
  const best = Math.max(...s.scores)
  if (best >= 200 && s.scores.filter(x => x === best).length === 1) finish(s, s.news)
  else {
    if (best >= 200) s.news += ' · 最高分并列，全员加赛'
    begin(s)
  }
}
// 连翻时立即消费护身牌，先翻完本批，再处理冻结与后续连翻。
function draw(s: State, p: number, count: number, rng: Rng) {
  const row = s.rows[p]!,
    pending: Effect[] = []
  for (let i = 0; i < count; i++) {
    if (!s.pile.length) {
      s.pile = shuffle(rng, s.trash)
      s.trash = []
    }
    const c = s.pile.pop()!
    s.news = p + 1 + ' 号翻出 ' + name(c)
    if (c <= 12 && row.includes(c)) {
      const save = row.indexOf(CHANCE)
      if (save < 0) {
        row.push(c)
        s.status[p] = '爆牌'
        s.news += ' · 爆牌'
        s.trash.push(...pending.map((e) => e.card))
        return
      }
      row.splice(save, 1)
      s.trash.push(CHANCE, c)
      s.news += ' · 第二次机会'
    } else if (c === FREEZE || c === THREE || (c === CHANCE && row.includes(c))) {
      pending.push({ owner: p, card: c })
    } else {
      row.push(c)
      if (numbers(row).length === 7) break
    }
  }
  s.effects.unshift(...pending)
}
function advance(s: State, rng: Rng) {
  const n = s.rows.length
  let report = ''
  // 换轮紧接着就发下一轮的牌，播报留给上一轮的结算
  const stop = (p: number) => { s.turn = p; if (report) s.news = report }
  while (!s.end) {
    if (s.status.every(Boolean) || s.rows.some((r, i) => s.status[i] !== '爆牌' && numbers(r).length === 7)) {
      s.trash.push(...s.effects.map((e) => e.card))
      s.effects = []
      tally(s)
      report = s.news
      continue
    }
    const e = s.effects[0]
    if (e) {
      const legal = targets(s, e.card)
      if (!s.status[e.owner] && legal.length) return stop(e.owner)
      s.effects.shift()
      s.trash.push(e.card)
      continue
    }
    const p = s.cursor
    if (!s.dealing && !s.status[p]) return stop(p)
    s.cursor = (p + 1) % n
    if (s.dealing) {
      s.dealing--
      if (!s.status[p]) draw(s, p, 1, rng)
    }
  }
}
// ---------------- 大师档：按没露面的牌真算 ----------------
/** 牌堆里还剩什么：整副去掉桌上、弃掉和正在结算的。牌堆空了就是弃牌重洗 */
function unseen(s: State) {
  const left = Array<number>(22).fill(0)
  if (s.pile.length) {
    for (const c of deck()) left[c]!++
    for (const c of [...s.rows.flat(), ...s.trash, ...s.effects.map((e) => e.card)]) left[c]!--
  } else for (const c of s.trash) left[c]!++
  const total = left.reduce((a, b) => a + Math.max(0, b), 0)
  return left.flatMap((n, card) => (n > 0 && total ? [{ card, p: n / total }] : []))
}
type Odds = ReturnType<typeof unseen>
const four = (s: State, row: number[]) => { const nums = numbers(row); return s.fourStop && nums.length === 4 && nums.some((v) => v <= 4) ? s.fourStop : 0 }
/** 再翻一张以后平均能值多少；then 决定翻完接着怎么打 */
function flipped(odds: Odds, row: number[], then: (row: number[]) => number) {
  let v = 0
  for (const { card, p } of odds) {
    if (card <= 12 && row.includes(card)) {
      if (row.includes(CHANCE)) v += p * then(row.filter((c) => c !== CHANCE))
    } else v += p * then(card === FREEZE || card === THREE || (card === CHANCE && row.includes(CHANCE)) ? row : [...row, card])
  }
  return v
}
/** 随时可以停的情况下，这一行值多少 */
function worth(s: State, odds: Odds, row: number[], depth: number): number {
  const stop = row.length ? points(row) + four(s, row) : 0
  if (!depth || numbers(row).length === 7) return stop
  return Math.max(stop, flipped(odds, row, (next) => worth(s, odds, next, depth - 1)))
}
/** 被迫连翻 n 张以后值多少 */
const forced = (odds: Odds, row: number[], n: number): number =>
  n && numbers(row).length < 7 ? flipped(odds, row, (next) => forced(odds, next, n - 1)) : points(row)
function master(s: State, p: number, list: Move[]): Move {
  const odds = unseen(s), now = (i: number) => stopScore(s, i)
  const best = (value: (a: Move) => number) => list.map((a) => ({ a, v: value(a) })).sort((a, b) => b.v - a.v)[0]!.a
  const e = s.effects[0]
  if (e) {
    // 对手损失一分不如自己多一分要紧，离 200 越近的越值得拦
    const weight = (i: number) => (i === p ? 1 : 1 / (s.rows.length - 1) + 0.3 * (s.scores[i]! / 200))
    const change = (i: number) => (e.card === FREEZE ? now(i) : forced(odds, s.rows[i]!, 3)) - worth(s, odds, s.rows[i]!, 2)
    return best((a) => e.card === CHANCE ? -(s.scores[a.at]! + now(a.at)) : (a.at === p ? 1 : -1) * weight(a.at) * change(a.at))
  }
  const row = s.rows[p]!, mine = s.scores[p]! + now(p)
  const rivals = s.rows.map((_, i) => (i === p ? -1 : s.scores[i]! + (s.status[i] === '爆牌' ? 0 : roundScore(s, i))))
  const behind = rivals.some((v, i) => v >= 200 && v >= mine && s.status[i])
  const extra = Math.max(0, s.risk?.[p] ?? 0)
  return best((a) => {
    if (a.type === 'stay') return behind ? -1 : mine >= 200 && mine > Math.max(...rivals) ? 999 : now(p)
    if (a.type === 'hit') return flipped(odds, row, (next) => worth(s, odds, next, 2) + extra)
    const bare = row.filter((c) => c !== CHANCE)
    return flipped(odds, bare, (next) => worth(s, odds, next, 2) + (numbers(next).length > numbers(bare).length ? 6 : 0))
  })
}
export const engine = round<State>({
  setup(n, rng, opts) {
    const s: State = {
      ...start(n, ''),
      ...(opts?.extVersion === 1 && (opts.xFourStop === 4 || opts.xFourStop === 6) ? { fourStop: opts.xFourStop } : {}),
      ...(opts?.extVersion === 1 && opts.xRiskChance === true ? { risk: range(n).fill(-1) } : {}),
      pile: shuffle(rng, deck()),
      trash: [],
      rows: range(n).map(() => []),
      status: range(n).map(() => ''),
      dealer: n - 2,
      lap: 0,
      dealing: 0,
      cursor: 0,
      effects: [],
      previous: [],
    }
    begin(s)
    advance(s, rng)
    return s
  },
  view: (s) => ({ ...s, pile: s.pile.map(() => -1) }),
  moves(s, p) {
    const e = s.effects[0]
    if (e) return targets(s, e.card).map((i) => move('target', i))
    return [move('hit'), ...(s.rows[p]!.length ? [move('stay')] : []), ...(canRisk(s, p) ? [move('risk')] : [])]
  },
  apply(s, p, a, rng) {
    if (a.type === 'target') {
      const { card } = s.effects.shift()!
      if (card === CHANCE) s.rows[a.at]!.push(card)
      else s.trash.push(card)
      s.news = a.at + 1 + ' 号收到' + name(card)
      if (card === FREEZE) s.status[a.at] = '冻结'
      else if (card === THREE) draw(s, a.at, 3, rng)
    } else {
      s.cursor = (p + 1) % s.rows.length
      if (a.type === 'stay') {
        s.status[p] = '停牌'
        s.news = p + 1 + ' 号收下 ' + roundScore(s, p) + ' 分'
      } else if (a.type === 'risk') {
        const row = s.rows[p]!
        row.splice(row.indexOf(CHANCE), 1)
        s.trash.push(CHANCE)
        s.risk![p] = 0
        const before = numbers(row).length
        draw(s, p, 1, rng)
        if (!s.status[p] && numbers(row).length > before) {
          s.risk![p] = 6
          s.news += ' · 加码 +6'
        }
      } else draw(s, p, 1, rng)
    }
    advance(s, rng)
  },
  master,
  rate(s, p, a) {
    const row = s.rows[p]!,
      value = stopScore(s, p)
    if (a.type === 'target') {
      const other = s.rows[a.at]!
      if (s.effects[0]!.card === CHANCE) return -s.scores[a.at]!
      if (s.effects[0]!.card === FREEZE) return a.at === p ? -80 : s.scores[a.at]! * 0.14 - points(other)
      return a.at === p
        ? row.includes(CHANCE) || value < 15
          ? 40
          : -40
        : points(other) - Number(other.includes(CHANCE)) * 40
    }
    if (a.type === 'risk') return value < 17 && numbers(row).length <= 3 ? 76 : 0
    if (a.type === 'stay') return value + s.scores[p]! >= 200 ? 100 : value
    return row.includes(CHANCE) ? 70 : 26
  },
})
