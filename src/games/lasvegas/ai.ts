/**
 * AI：只看公开信息。
 * 轻松：多半凭感觉，偶尔把数量最多的一组押下去。
 * 普通：逐个点数估算押下后的收益变化，扣掉被反超的风险和用掉的骰子。
 * 大师：在估算的基础上把这一轮快速模拟到底，比较自己与对手的平均进账。
 * 普通和大师掷得太差时会花一枚筹码跳过，把骰子留到下次。
 */
import { randInt } from '../core/rng'
import type { Difficulty, Seat } from '../core/types'
import { afterPlacement, nudgeSources, swappedCasinos, BIG_WORTH, CASINOS, cash, CHIP_VALUE, force, handLeft, passBlock, rolled, ROUNDS, sum, type LvAction, type LvState } from './rules'

type Rng = () => number

/** 某座赌场按当前骰子数各方能拿多少，写进 out。holder 以骰子数为下标，-1 没人、-2 多人同数 */
const holder = new Int8Array(65)
function payout(dice: readonly number[], bills: readonly number[], out: number[], smallFirst = false) {
  let top = 0
  for (let i = 0; i < dice.length; i++) {
    const d = dice[i]!
    out[i] = 0
    if (d > top) top = d
  }
  holder.fill(-1, 0, top + 1)
  for (let i = 0; i < dice.length; i++) { const d = dice[i]!; if (d) holder[d] = holder[d] === -1 ? i : -2 }
  for (let i = 0, k = 0; i < top && k < bills.length; i++) {
    const d = smallFirst ? i + 1 : top - i
    if (holder[d]! >= 0) out[holder[d]!] = bills[k++]!
  }
}

const before: number[] = [], after: number[] = []
/** 押下前后的收益变化：自己多拿的，减去对手因此多拿的（对手被抵消、被挤下去就是正分） */
function swing(dice: number[], bills: readonly number[], n: number, seat: Seat, own: number, neutral: number, spite: number, smallFirst = false): number {
  payout(dice, bills, before, smallFirst)
  dice[seat]! += own
  dice[n]! += neutral
  payout(dice, bills, after, smallFirst)
  dice[seat]! -= own
  dice[n]! -= neutral
  let rivals = 0
  for (let i = 0; i < n; i++) if (i !== seat) rivals += after[i]! - before[i]!
  return after[seat]! - before[seat]! - (spite * rivals) / Math.max(1, n - 1)
}

/** 一次估值里骰子的价钱：越省越能留到后面；搅局骰也占回合数，花掉不心疼 */
const COST = 0.75

/** 普通档：在收益变化上再考虑还没出手的骰子会不会追上来 */
type Choice = { face: number; nudgeFrom?: number }
function estimate(s: LvState, seat: Seat, { face, nudgeFrom }: Choice): number {
  const put = rolled(s, face, nudgeFrom), own = force(put), { neutral } = put
  const { dice, bills, smallFirst } = afterPlacement(s)[face - 1]!
  const gain = swing([...dice], bills, s.n, seat, own, neutral, 0.8, smallFirst)
  const mine = dice[seat]! + own
  // 别人手上每 6 颗骰子平均有 1 颗落到这里；和我差得越近越危险
  let risk = 0
  for (let i = 0; i <= s.n; i++) {
    if (i === seat) continue
    const coming = (i === s.n ? sum(s.hands.map((h) => h.neutral)) - neutral : force(s.hands[i]!)) / 6
    const gap = mine - dice[i]! - (i === s.n ? neutral : 0)
    if (gap >= 0 && coming > 0) risk += Math.min(0.5, coming / (2 + 2 * gap))
  }
  return (own ? gain * (1 - Math.min(0.75, risk * 0.6)) : gain) - COST * own - (nudgeFrom ? CHIP_VALUE : 0)
}

// ---------------- 大师：把这一轮模拟到底 ----------------

interface Table { n: number; small: boolean[]; swapIn: number; swapped: number[][]; dice: number[][]; bills: number[][]; own: number[]; neutral: number[]; /** 大骰子还在手上 */ big: boolean[] }

/** 模拟里每个人都用同一套简单打法：看眼前的收益变化，省着用骰子 */
function playOut(t: Table, from: Seat, rng: Rng) {
  const { n, own, neutral, dice, big } = t
  const mine = [0, 0, 0, 0, 0, 0], white = [0, 0, 0, 0, 0, 0]
  for (let seat = from, idle = 0; idle < n; seat = (seat + 1) % n) {
    if (!(own[seat]! + neutral[seat]!)) { idle++; continue }
    idle = 0
    if (--t.swapIn === 0) t.bills = t.swapped
    mine.fill(0)
    white.fill(0)
    for (let i = own[seat]!; i > 0; i--) mine[Math.floor(rng() * 6)]!++
    for (let i = neutral[seat]!; i > 0; i--) white[Math.floor(rng() * 6)]!++
    // 大骰子的点数要单独知道：从已经掷好的里面挑一颗，每一面的机会和它的颗数成正比
    let huge = -1
    if (big[seat]) for (let k = Math.floor(rng() * own[seat]!), f = 0; huge < 0; f++) { if (k < mine[f]!) huge = f; else k -= mine[f]! }
    let best = -1, top = -Infinity
    for (let f = 0; f < CASINOS; f++) {
      if (!mine[f] && !white[f]) continue
      const put = f === huge ? mine[f]! + BIG_WORTH - 1 : mine[f]!
      const v = swing(dice[f]!, t.bills[f]!, n, seat, put, white[f]!, 0.6, t.small[f]) - COST * put + rng() * 0.8
      if (v > top) { top = v; best = f }
    }
    dice[best]![seat]! += best === huge ? mine[best]! + BIG_WORTH - 1 : mine[best]!
    if (best === huge) big[seat] = false
    dice[best]![n]! += white[best]!
    own[seat]! -= mine[best]!
    neutral[seat]! -= white[best]!
  }
}

/** 每个候选点数模拟的次数：人多时一局更长，减一些 */
const RUNS = [0, 0, 200, 240, 240, 240]
/** 小而快的随机序列，让每个候选点数面对同样的骰运 */
function lcg(seed: number): Rng { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296 } }

/** 候选里的 0 表示花一枚筹码跳过 */
function simulate(s: LvState, seat: Seat, faces: Choice[], rng: Rng): Choice {
  const { n } = s
  const wealth = s.wallets.map((_, i) => cash(s, i))
  const final = s.round === ROUNDS
  const small = s.casinos.map(c => !!c.smallFirst)
  const bills = s.casinos.map(c => c.bills)
  const swapIn = s.swap ? 3 - s.swap.placed : -1
  const swapped = swapIn > 0 ? swappedCasinos(s.casinos).map(c => c.bills) : bills
  const score = faces.map(() => 0)
  const income: number[] = [], out: number[] = []
  for (let run = RUNS[n] ?? 240; run > 0; run--) {
    const seed = Math.floor(rng() * 2 ** 32)
    faces.forEach(({ face, nudgeFrom }, k) => {
      const t: Table = { n, small, swapIn, swapped, dice: s.casinos.map((c) => [...c.dice]), bills, own: s.hands.map((h) => h.own), neutral: s.hands.map((h) => h.neutral), big: s.hands.map((h) => !!h.big) }
      if (face) {
        if (--t.swapIn === 0) t.bills = t.swapped
        const put = rolled(s, face, nudgeFrom)
        t.dice[face - 1]![seat]! += force(put)
        if (put.big) t.big[seat] = false
        t.dice[face - 1]![n]! += put.neutral
        t.own[seat]! -= put.own
        t.neutral[seat]! -= put.neutral
      }
      playOut(t, (seat + 1) % n, lcg(seed))
      income.length = 0
      for (let i = 0; i < n; i++) income.push(0)
      for (let f = 0; f < CASINOS; f++) { payout(t.dice[f]!, t.bills[f]!, out, small[f]); for (let i = 0; i < n; i++) income[i]! += out[i]! }
      if (!face || nudgeFrom) income[seat]! -= CHIP_VALUE
      let rival = 0, lead = 0
      for (let i = 0; i < n; i++) if (i !== seat) { rival += income[i]!; lead = Math.max(lead, wealth[i]! + income[i]!) }
      const total = wealth[seat]! + income[seat]!
      // 前三轮攒领先优势，最后一轮只在乎能不能拿第一
      score[k]! += income[seat]! - rival / (n - 1) / 2 - lead / 4 + (final ? (total > lead ? 25 : total === lead ? 12 : 0) : 0)
    })
  }
  return faces[score.indexOf(Math.max(...score))]!
}

export function chooseAction(s: LvState, seat: Seat, difficulty: Difficulty, rng: Rng): LvAction {
  if (s.phase === 'roll') return { type: 'roll' }
  const faces = Array.from({ length: CASINOS }, (_, i) => i + 1).filter((f) => handLeft(rolled(s, f)) > 0)
  const best = (value: (face: number) => number) => faces.reduce((a, b) => (value(b) > value(a) ? b : a))
  const canPass = difficulty !== 'easy' && !passBlock(s, seat)
  if (faces.length === 1 && !canPass) return { type: 'place', face: faces[0]! }
  if (difficulty === 'easy') return { type: 'place', face: rng() < 0.6 ? faces[randInt(rng, faces.length)]! : best((f) => force(rolled(s, f))) }
  // 两个相邻来源的结果相同：未押出的普通骰下次一并重掷，模拟只需考虑一种来源。
  const choices: Choice[] = faces.map(face => ({ face }))
  for (const face of faces) {
    const from = nudgeSources(s, seat, face)[0]
    if (from) choices.push({ face, nudgeFrom: from })
  }
  if (difficulty === 'normal') {
    const scores = choices.map(c => estimate(s, seat, c) + rng() * 0.6)
    const top = Math.max(...scores)
    return canPass && top < -CHIP_VALUE ? { type: 'pass' } : { type: 'place', ...choices[scores.indexOf(top)]! }
  }
  if (canPass) choices.push({ face: 0 })
  const choice = simulate(s, seat, choices, rng)
  return choice.face ? { type: 'place', ...choice } : { type: 'pass' }
}
