/**
 * 重组求解：给定必须全部用上的桌面牌和可用可不用的手牌，找出能打出最多手牌的摆法。
 *
 * 从 1 到 13 逐个数字往上走。走到某个数字时，之前的牌只需要记住「每种颜色还没收尾的顺子有多长」，
 * 长度满 3 就不必再区分，所以同样的局面只算一次。每一步决定每种颜色的牌接进顺子还是组成刻子，
 * 桌面牌有剩、顺子不足 3 张就断掉的分支立即剪掉。
 * 工作量按节点数封顶，不看时间：同样的牌在任何设备上算出同样的结果。
 */
import { colorOf, isJoker, numOf, pipsOf } from './rules'

export interface Goal {
  /** count：张数优先，同张数比点数；points：点数优先（破冰凑 30 分时用） */
  by: 'count' | 'points'
  /** 百搭按它代表的数字算点数（破冰）；否则按手里剩下时的罚分算 */
  face?: boolean
  nodes?: number
}
export interface Solution { sets: number[][]; played: number[]; nodes: number }

const NODES = 300_000
/** 每种颜色最多同时有两条顺子，长度记 0–3，3 表示已经成立 */
const PAIRS: Array<readonly [number, number]> = []
for (let a = 0; a <= 3; a++) for (let b = 0; b <= a; b++) PAIRS.push([a, b])
const pairIndex = (a: number, b: number) => PAIRS.findIndex(([x, y]) => x === Math.max(a, b) && y === Math.min(a, b))
/** 还差几张才能收尾的顺子有几条，这几条下一个数字必须接上 */
const MUST = PAIRS.map((p) => p.filter((r) => r === 1 || r === 2).length)
/** NEXT[状态][接 k 张] = 新状态：先接没成立的，再接已成立的，最后才另起一条 */
const NEXT = PAIRS.map((p) => [0, 1, 2].map((k) => {
  const order = [...p].sort((x, y) => rank(x) - rank(y)), after = order.map((r, i) => (i < k ? Math.min(3, r + 1) : 0))
  return pairIndex(after[0]!, after[1]!)
}))
function rank(r: number) { return r === 1 || r === 2 ? 0 : r === 3 ? 1 : 2 }

/** 同一个数字的牌分成一到两个刻子：每种颜色 0–2 张，外加几张百搭。分不出来返回 null */
type Groups = Array<{ colors: number[]; jokers: number }>
const GROUPS: Array<Groups | null> = []
for (let code = 0; code < 81; code++) for (let jokers = 0; jokers <= 2; jokers++) GROUPS.push(splitGroups([code % 3, Math.floor(code / 3) % 3, Math.floor(code / 9) % 3, Math.floor(code / 27)], jokers))
function splitGroups(have: number[], jokers: number): Groups | null {
  const real = have.reduce((a, b) => a + b, 0)
  if (!real) return jokers ? null : []
  const fits = (g: Groups[number]) => g.colors.length > 0 && g.colors.length + g.jokers >= 3 && g.colors.length + g.jokers <= 4
  const ones = [0, 1, 2, 3].filter((c) => have[c] === 1), twos = [0, 1, 2, 3].filter((c) => have[c] === 2)
  if (!twos.length && fits({ colors: ones, jokers })) return [{ colors: ones, jokers }]
  for (let take = 0; take <= ones.length; take++) for (let j = 0; j <= jokers; j++) {
    const pair: Groups = [{ colors: [...twos, ...ones.slice(0, take)].sort(), jokers: j }, { colors: [...twos, ...ones.slice(take)].sort(), jokers: jokers - j }]
    if (pair.every(fits)) return pair
  }
  return null
}

/** 一种颜色在一个数字上的用法 */
interface Use { run: number; joker: number; group: number; next: number }
interface Step { uses: Use[]; jokers: number }

export function solve(table: readonly number[], hand: readonly number[], goal: Goal): Solution | null {
  const limit = goal.nodes ?? NODES
  // 每种牌的实物：桌面的排在前面，先用掉
  const stock: number[][] = Array.from({ length: 56 }, () => []), must = new Uint8Array(56), have = new Uint8Array(56)
  const jokers = [...table.filter(isJoker), ...hand.filter(isJoker)], owedJokers = table.filter(isJoker).length
  const slot = (t: number) => (numOf(t) - 1) * 4 + colorOf(t)
  for (const t of table) if (!isJoker(t)) { stock[slot(t)]!.push(t); must[slot(t)]!++; have[slot(t)]!++ }
  for (const t of hand) if (!isJoker(t)) { stock[slot(t)]!.push(t); have[slot(t)]!++ }
  const W = 1024, worth = (count: number, points: number) => (goal.by === 'count' ? count * W + points : points * W + count)
  const jokerPips = goal.face ? 0 : pipsOf(jokers[0] ?? 104)
  // 从某个数字往后，最多还能再得多少：用来剪掉不可能更好的分支
  const rest = new Float64Array(15)
  for (let n = 12; n >= 0; n--) {
    rest[n] = rest[n + 1]!
    for (let c = 0; c < 4; c++) { const i = n * 4 + c; rest[n]! += (have[i]! - must[i]!) * worth(1, n + 1) }
  }
  const jokerBest = worth(1, goal.face ? 13 : jokerPips)

  const memo = new Map<number, { value: number; step: Step | null }>()
  let nodes = 0
  const DEAD = -1
  /** n：0–12；s：四种颜色的顺子状态；used：已经用掉几张百搭 */
  function walk(n: number, s0: number, s1: number, s2: number, s3: number, used: number): number {
    if (n === 13) return used >= owedJokers && !MUST[s0] && !MUST[s1] && !MUST[s2] && !MUST[s3] ? 0 : DEAD
    const key = ((((n * 10 + s0) * 10 + s1) * 10 + s2) * 10 + s3) * 3 + used, known = memo.get(key)
    if (known) return known.value
    const state = [s0, s1, s2, s3], uses: Use[] = []
    let best = DEAD, step: Step | null = null
    const ceiling = rest[n + 1]!
    const color = (c: number, code: number, base: number, gain: number, spent: number) => {
      if (nodes >= limit) return
      if (c === 4) {
        for (let j = 0; spent + j <= jokers.length; j++) {
          if (!GROUPS[code * 3 + j]) continue
          nodes++
          const total = spent + j, fresh = Math.max(0, total - owedJokers) - Math.max(0, used - owedJokers)
          const now = gain + (fresh ? worth(fresh, goal.face ? 0 : fresh * jokerPips) : 0) + (goal.face ? worth(0, j * (n + 1)) : 0)
          if (now + ceiling + (jokers.length - total) * jokerBest <= best) continue
          const later = walk(n + 1, uses[0]!.next, uses[1]!.next, uses[2]!.next, uses[3]!.next, total)
          if (later !== DEAD && now + later > best) { best = now + later; step = { uses: [...uses], jokers: j } }
        }
        return
      }
      const i = n * 4 + c, from = state[c]!, least = MUST[from]!, floor = must[i]!, most = have[i]!
      // 先试用得多的，容易尽早拿到好结果
      for (let real = most; real >= floor; real--) for (let group = 0; group <= real; group++) {
        const run = real - group
        if (run > 2) continue
        for (let joker = Math.max(0, least - run); run + joker <= 2 && spent + joker <= jokers.length; joker++) {
          uses.push({ run, joker, group, next: NEXT[from]![run + joker]! })
          const extra = real - floor
          color(c + 1, code + group * base, base * 3, gain + worth(extra, extra * (n + 1)) + (goal.face ? worth(0, joker * (n + 1)) : 0), spent + joker)
          uses.pop()
        }
      }
    }
    color(0, 0, 1, 0, used)
    memo.set(key, { value: best, step })
    return best
  }
  if (walk(0, 0, 0, 0, 0, 0) === DEAD) return null

  // 按记下的选择从头再走一遍，把实物牌放进各组
  const sets: number[][] = [], pile = [...jokers], open: number[][][] = [[], [], [], []]
  let at = [0, 0, 0, 0], used = 0
  for (let n = 0; n < 13; n++) {
    const step = memo.get(((((n * 10 + at[0]!) * 10 + at[1]!) * 10 + at[2]!) * 10 + at[3]!) * 3 + used)!.step!
    const spare = step.uses.map((_, c) => [...stock[n * 4 + c]!])
    step.uses.forEach((u, c) => {
      const lines = open[c]!.sort((a, b) => rank(Math.min(3, a.length)) - rank(Math.min(3, b.length)))
      const tiles = [...Array.from({ length: u.run }, () => spare[c]!.shift()!), ...Array.from({ length: u.joker }, () => pile.shift()!)]
      tiles.forEach((t, i) => { if (lines[i]) lines[i]!.push(t); else lines.push([t]) })
      sets.push(...lines.splice(tiles.length))
    })
    for (const g of GROUPS[(step.uses[0]!.group + step.uses[1]!.group * 3 + step.uses[2]!.group * 9 + step.uses[3]!.group * 27) * 3 + step.jokers]!) sets.push([...g.colors.map((c) => spare[c]!.shift()!), ...Array.from({ length: g.jokers }, () => pile.shift()!)])
    used += step.jokers + step.uses.reduce((sum, u) => sum + u.joker, 0)
    at = step.uses.map((u) => u.next)
  }
  open.forEach((lines) => sets.push(...lines))
  const mine = new Set(hand)
  return { sets, played: sets.flat().filter((t) => mine.has(t)), nodes }
}

/** 手里能直接摆出来的组：不动桌面，张数最多 */
export const readySets = (hand: readonly number[]): number[][] => solve([], hand, { by: 'count' })?.sets ?? []
