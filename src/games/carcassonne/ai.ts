/**
 * AI：枚举「放法 × 米宝位置」，用可回滚的并查集快速推演，再给局面估值。
 * 估值 = 已得分 + 每处米宝的期望得分（按剩余牌型算完成概率）+ 手上米宝的余量 + 并入别人大城的机会。
 * 大师在前几名候选上再推一步：抽几种剩余的牌，看下一位最好的应对会把局面变成什么样。
 */
import type { Difficulty, Seat } from '../core/types'
import { KINDS, MAX_FEATS, STEP, TILE_TOTAL, TURNED, TYPES } from './data'
import { adjacencies, recallable, infill, freeMen, spotsFor, totalOf, type CcAction, type CcState, type Placed, type Spot } from './rules'

const W = 256, HALF = 128
const cell = (x: number, y: number) => (y + HALF) * W + x + HALF
const DIR = STEP.map(([dx, dy]) => dy * W + dx)
const RING = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]
const CITY_KIND = KINDS.indexOf('city'), ROAD_KIND = KINDS.indexOf('road'), ABBEY_KIND = KINDS.indexOf('cloister'), FIELD_KIND = KINDS.indexOf('field')
const FEATS = TYPES.map((t) => t.feats.map((f) => ({ kind: KINDS.indexOf(f.kind), sides: f.sides, cities: f.cities, shield: f.shield ? 1 : 0 })))
const popcount = (v: number) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24 }

/** 三档的眼力：noise 是看走眼的幅度，blind 是完全随手放的比例 */
interface Skill { noise: number; blind: number; /** 会不会算完成概率 */ odds: boolean; fields: number; merge: boolean; reserve: number; replies: number }
const SKILL: Record<Difficulty, Skill> = {
  easy: { noise: 5, blind: 0.2, odds: false, fields: 0, merge: false, reserve: 0.3, replies: 0 },
  normal: { noise: 1.6, blind: 0, odds: true, fields: 0.45, merge: false, reserve: 0.8, replies: 0 },
  hard: { noise: 0, blind: 0, odds: true, fields: 0.5, merge: true, reserve: 1.3, replies: 6 },
}

/** 没露面的牌还剩几张：总表减去桌上、弃掉和手里的。快速局里没被抽中的也算在内，和真人知道的一样多 */
export function unseen(s: Pick<CcState, 'tiles' | 'dropped' | 'hand'>): number[] {
  const bag = TYPES.map((t) => t.count)
  for (const p of s.tiles) bag[p.t]!--
  for (const t of s.dropped) bag[t]!--
  if (s.hand !== null) bag[s.hand]!--
  return bag.map((n) => Math.max(0, n))
}

class Sim {
  readonly grid = new Int16Array(W * W)
  readonly cells = new Int32Array(TILE_TOTAL + 8)
  readonly kinds = new Int16Array(TILE_TOTAL + 8)
  readonly turns = new Int8Array(TILE_TOTAL + 8)
  readonly parent = new Int16Array((TILE_TOTAL + 8) * MAX_FEATS)
  readonly size = new Int16Array(this.parent.length)
  readonly bits = [0, 1, 2].map(() => new Int32Array(this.parent.length))
  readonly shields = new Int8Array(this.parent.length)
  readonly open = new Int16Array(this.parent.length)
  readonly men: Array<{ seat: Seat; node: number }>
  readonly base: number[]
  readonly free: number[]
  readonly players: number
  readonly left: number
  readonly bag: number[]
  readonly rest: number
  readonly skill: Skill
  count = 0
  private readonly undoStack: number[] = []
  private readonly oddsMemo = new Float32Array(256 * 4 * 2).fill(-1)
  private readonly fillMemo = new Float32Array(256).fill(-1)
  private readonly joinMemo = new Float32Array(256 * 16).fill(-1)
  private readonly stamp = new Int32Array(this.parent.length)
  private readonly chance = new Float32Array(this.parent.length)
  private readonly chanceStamp = new Int32Array(this.parent.length)
  private tick = 0

  constructor(s: CcState, tiles: Placed[], skill: Skill) {
    this.skill = skill
    this.players = s.players
    this.left = s.left
    this.bag = unseen({ ...s, tiles })
    this.rest = Math.max(1, this.bag.reduce((a, b) => a + b, 0))
    this.base = s.points.map(totalOf)
    this.free = s.points.map((_, seat) => freeMen(s, seat))
    for (const p of tiles) this.put(cell(p.x, p.y), p.t, p.r)
    this.men = s.men.map((m) => ({ seat: m.seat, node: m.tile * MAX_FEATS + m.feat }))
    this.undoStack.length = 0
  }
  find(a: number) { while (this.parent[a] !== a) a = this.parent[a]!; return a }
  private union(a: number, b: number) {
    a = this.find(a); b = this.find(b)
    if (a === b) return
    if (this.size[a]! > this.size[b]!) [a, b] = [b, a]
    this.undoStack.push(a, b, this.size[b]!, this.bits[0]![b]!, this.bits[1]![b]!, this.bits[2]![b]!, this.shields[b]!, this.open[b]!)
    this.parent[a] = b
    this.size[b]! += this.size[a]!
    for (let k = 0; k < 3; k++) this.bits[k]![b]! |= this.bits[k]![a]!
    this.shields[b]! += this.shields[a]!
    this.open[b]! += this.open[a]!
  }
  /** 放一块，返回回滚用的标记 */
  put(at: number, t: number, r: number): number {
    const mark = this.undoStack.length, i = this.count++, turned = TURNED[t]![r]!, feats = FEATS[t]!
    this.grid[at] = i + 1; this.cells[i] = at; this.kinds[i] = t; this.turns[i] = r
    for (let f = 0; f < feats.length; f++) {
      const n = i * MAX_FEATS + f
      this.parent[n] = n; this.size[n] = 1
      for (let k = 0; k < 3; k++) this.bits[k]![n] = k === i >> 5 ? 1 << (i & 31) : 0
      this.shields[n] = feats[f]!.shield; this.open[n] = feats[f]!.sides.length
    }
    for (let s = 0; s < 4; s++) {
      const j = this.grid[at + DIR[s]!]! - 1
      if (j < 0) continue
      const o = (s + 2) & 3, other = TURNED[this.kinds[j]!]![this.turns[j]!]!
      const a = turned.side[s]!, b = other.side[o]!
      if (a >= 0 && b >= 0) {
        const root = this.find(j * MAX_FEATS + b)
        this.union(i * MAX_FEATS + a, root)
        const top = this.find(root)
        // 一条接缝两头各少一个开口
        this.undoStack.push(-1, top, this.open[top]!)
        this.open[top]! -= 2
      }
      for (let h = 0; h < 2; h++) {
        const p = turned.half[2 * s + h]!, q = other.half[2 * o + 1 - h]!
        if (p >= 0 && q >= 0) this.union(i * MAX_FEATS + p, j * MAX_FEATS + q)
      }
    }
    return mark
  }
  take(mark: number) {
    const u = this.undoStack
    while (u.length > mark) {
      // 两种记录长度不同，从尾部认：开口记录是 [-1, 根, 旧值]
      if (u[u.length - 3] === -1) { this.open[u[u.length - 2]!] = u[u.length - 1]!; u.length -= 3; continue }
      const k = u.length - 8, a = u[k]!, b = u[k + 1]!
      this.parent[a] = a
      this.size[b] = u[k + 2]!; this.bits[0]![b] = u[k + 3]!; this.bits[1]![b] = u[k + 4]!; this.bits[2]![b] = u[k + 5]!; this.shields[b] = u[k + 6]!; this.open[b] = u[k + 7]!
      u.length = k
    }
    this.grid[this.cells[--this.count]!] = 0
  }
  fits(at: number, t: number, r: number) {
    let touch = false
    for (let s = 0; s < 4; s++) {
      const j = this.grid[at + DIR[s]!]! - 1
      if (j < 0) continue
      touch = true
      if (TURNED[this.kinds[j]!]![this.turns[j]!]!.edges[(s + 2) & 3] !== TURNED[t]![r]!.edges[s]) return false
    }
    return touch
  }
  area(root: number) { return popcount(this.bits[0]![root]!) + popcount(this.bits[1]![root]!) + popcount(this.bits[2]![root]!) }
  neighbours(at: number) { let n = 0; for (const d of RING) if (this.grid[at + d]) n++; return n }

  // ---------------- 完成概率 ----------------
  /** 空格四面的要求，3 表示那一面还空着 */
  private need(at: number) {
    let code = 0
    for (let s = 0; s < 4; s++) { const j = this.grid[at + DIR[s]!]! - 1; code = code * 4 + (j < 0 ? 3 : TURNED[this.kinds[j]!]![this.turns[j]!]!.edges[(s + 2) & 3]!) }
    return code
  }
  private static matches(code: number, edges: readonly number[]) {
    for (let s = 0; s < 4; s++) { const want = (code >> (6 - 2 * s)) & 3; if (want !== 3 && want !== edges[s]) return false }
    return true
  }
  /** 剩下的牌里能填进这一格的比例 */
  private fill(code: number) {
    if (this.fillMemo[code]! < 0) {
      let n = 0
      for (let t = 0; t < TYPES.length; t++) if (this.bag[t] && TURNED[t]!.some((x) => Sim.matches(code, x.edges))) n += this.bag[t]!
      this.fillMemo[code] = n / this.rest
    }
    return this.fillMemo[code]!
  }
  /** 填进来并且把 side 这一面的城或路收住的比例；还会往外伸的只算一小半 */
  private seal(code: number, side: number) {
    const key = code * 4 + side
    if (this.oddsMemo[key]! < 0) {
      let n = 0
      for (let t = 0; t < TYPES.length; t++) {
        if (!this.bag[t]) continue
        let best = 0
        for (let r = 0; r < 4; r++) {
          const x = TURNED[t]![r]!
          if (!Sim.matches(code, x.edges)) continue
          let loose = 0
          for (let s = 0; s < 4; s++) if (s !== side && x.side[s] === x.side[side] && ((code >> (6 - 2 * s)) & 3) === 3) loose++
          best = Math.max(best, loose === 0 ? 1 : loose === 1 ? 0.3 : 0.12)
        }
        n += best * this.bag[t]!
      }
      this.oddsMemo[key] = n / this.rest
    }
    return this.oddsMemo[key]!
  }
  /** 一张牌把 a、b 两面的城连成一座的比例 */
  private join(code: number, a: number, b: number) {
    const key = code * 16 + a * 4 + b
    if (this.joinMemo[key]! < 0) {
      let n = 0
      for (let t = 0; t < TYPES.length; t++) if (this.bag[t] && TURNED[t]!.some((x) => x.side[a]! >= 0 && x.side[a] === x.side[b] && Sim.matches(code, x.edges))) n += this.bag[t]!
      this.joinMemo[key] = n / this.rest
    }
    return this.joinMemo[key]!
  }
  /** 遍历这座城或这条路所有的开口 */
  private eachOpen(root: number, fn: (at: number, side: number) => void) {
    for (let k = 0; k < 3; k++) {
      let b = this.bits[k]![root]!
      while (b) {
        const low = b & -b, i = k * 32 + 31 - Math.clz32(low)
        b ^= low
        const feats = FEATS[this.kinds[i]!]!
        for (let f = 0; f < feats.length; f++) {
          if (!feats[f]!.sides.length || this.find(i * MAX_FEATS + f) !== root) continue
          for (const s0 of feats[f]!.sides) { const s = (s0 + this.turns[i]!) & 3, at = this.cells[i]! + DIR[s]!; if (!this.grid[at]) fn(at, (s + 2) & 3) }
        }
      }
    }
  }
  /** 这座城或路最后能闭合的概率；mine 表示主人会主动去补 */
  close(root: number, mine: boolean): number {
    if (this.open[root]! <= 0) return 1
    if (this.chanceStamp[root] === this.tick) return this.chance[root]!
    let p: number
    if (!this.skill.odds) p = this.left > this.players * 2 ? 0.5 / this.open[root]! : 0.1
    else {
      const own = this.left / this.players, draws = own * (mine ? 1 : 0.55) + (this.left - own) * 0.18
      p = 1
      this.eachOpen(root, (at, side) => { p *= (1 - (1 - this.seal(this.need(at), side)) ** draws) * 0.94 })
    }
    this.chanceStamp[root] = this.tick
    this.chance[root] = p
    return p
  }

  // ---------------- 估值 ----------------
  /** 每个座位的期望总分 */
  value(out: Float64Array) {
    const { players, men, stamp, skill } = this, tick = ++this.tick, turnsLeft = this.left / players
    const idle = new Float64Array(players), held = new Int8Array(players)
    for (let s = 0; s < players; s++) { out[s] = this.base[s]!; idle[s] = this.free[s]! }
    const gates: Array<{ at: number; side: number; root: number }> = []
    for (let m = 0; m < men.length; m++) {
      const root = this.find(men[m]!.node)
      if (stamp[root] === tick) continue
      stamp[root] = tick
      let top = 0
      held.fill(0)
      for (let k = m; k < men.length; k++) if (this.find(men[k]!.node) === root) top = Math.max(top, ++held[men[k]!.seat]!)
      const i = (men[m]!.node / MAX_FEATS) | 0, kind = FEATS[this.kinds[i]!]![men[m]!.node % MAX_FEATS]!.kind
      let worth: number, back: number
      if (kind === CITY_KIND) {
        const n = this.area(root) + this.shields[root]!
        back = this.close(root, true)
        worth = n * (1 + back) + (back < 1 ? back * this.open[root]! * 0.8 : 0)
        if (skill.merge && back < 1) this.eachOpen(root, (at, side) => { gates.push({ at, side, root }) })
      } else if (kind === ROAD_KIND) {
        back = this.close(root, true)
        worth = this.area(root) + (back < 1 ? Math.min(1.2, turnsLeft * 0.2) * Math.min(1, this.open[root]!) : 0)
      } else if (kind === ABBEY_KIND) {
        const at = this.cells[i]!
        worth = 1; back = 1
        const draws = turnsLeft * 0.8 + (this.left - turnsLeft) * 0.3
        for (const d of RING) {
          if (this.grid[at + d]) { worth++; continue }
          const p = skill.odds ? (1 - (1 - this.fill(this.need(at + d))) ** (draws * 0.45)) * 0.97 : 0.5
          worth += p; back *= p
        }
      } else {
        worth = this.meadow(root) * skill.fields
        back = 0
        if (worth) worth = worth * 0.92 + Math.min(3, this.left * 0.07) * skill.fields
      }
      for (let s = 0; s < players; s++) {
        if (!held[s]) continue
        if (held[s] === top) out[s]! += worth
        // 越早能收回，越当作还在手上
        idle[s]! += held[s]! * back * (this.open[root]! <= 0 && kind < 2 ? 1 : 0.5)
      }
    }
    // 米宝余量：手上越少，下一个越珍贵；快结束时就不值钱了
    const late = Math.min(1, turnsLeft / 7) * skill.reserve
    for (let s = 0; s < players; s++) out[s]! += 9 * late * (1 - Math.exp(-idle[s]! / 2.2))
    if (gates.length > 1) this.merges(gates, out, turnsLeft)
  }
  /** 草地接触到的城：已闭合的 3 分，没闭合的按概率 */
  private meadow(root: number) {
    let sum = 0
    const { stamp, tick } = this
    for (let k = 0; k < 3; k++) {
      let b = this.bits[k]![root]!
      while (b) {
        const low = b & -b, i = k * 32 + 31 - Math.clz32(low)
        b ^= low
        const feats = FEATS[this.kinds[i]!]!
        for (let f = 0; f < feats.length; f++) {
          if (feats[f]!.kind !== FIELD_KIND || !feats[f]!.cities.length || this.find(i * MAX_FEATS + f) !== root) continue
          for (const c of feats[f]!.cities) {
            const city = this.find(i * MAX_FEATS + c)
            if (this.meadowStamp[city] === this.meadowTick) continue
            this.meadowStamp[city] = this.meadowTick
            sum += 3 * this.close(city, stamp[city] === tick)
          }
        }
      }
    }
    this.meadowTick++
    return sum
  }
  private readonly meadowStamp = new Int32Array(this.parent.length)
  private meadowTick = 1
  /** 两座有主的城隔着一格：算上被一张牌连起来以后，得分归谁的变化 */
  private merges(gates: Array<{ at: number; side: number; root: number }>, out: Float64Array, turnsLeft: number) {
    for (let i = 0; i < gates.length; i++) for (let j = i + 1; j < gates.length; j++) {
      const a = gates[i]!, b = gates[j]!
      if (a.at !== b.at || a.root === b.root) continue
      const p = 1 - (1 - this.join(this.need(a.at), a.side, b.side)) ** (turnsLeft * 1.3)
      if (p < 0.02) continue
      const ha = new Int8Array(this.players), hb = new Int8Array(this.players)
      for (const m of this.men) { const r = this.find(m.node); if (r === a.root) ha[m.seat]!++; else if (r === b.root) hb[m.seat]!++ }
      const ta = Math.max(...ha), tb = Math.max(...hb), both = ha.map((n, s) => n + hb[s]!), top = Math.max(...both)
      const va = (this.area(a.root) + this.shields[a.root]!) * 1.4, vb = (this.area(b.root) + this.shields[b.root]!) * 1.4
      for (let s = 0; s < this.players; s++) {
        const now = (ha[s] && ha[s] === ta ? va : 0) + (hb[s] && hb[s] === tb ? vb : 0), then = both[s] && both[s] === top ? va + vb + 1.4 : 0
        out[s]! += p * 0.4 * (then - now)
      }
    }
  }
  /** 站在 seat 的角度看：自己的期望减去对手的，领先的对手看得更重 */
  utility(seat: Seat, scratch: Float64Array): number {
    this.value(scratch)
    let best = -Infinity, sum = 0
    for (let s = 0; s < this.players; s++) if (s !== seat) { best = Math.max(best, scratch[s]!); sum += scratch[s]! }
    return this.players === 2 ? scratch[seat]! - best : scratch[seat]! - 0.45 * best - (0.45 * sum) / (this.players - 1)
  }
  /** 刚放下的这块上，还没人占的特征 */
  vacant(noFarmers: boolean): number[] {
    const i = this.count - 1, feats = FEATS[this.kinds[i]!]!, roots = this.men.map((m) => this.find(m.node)), out: number[] = []
    for (let f = 0; f < feats.length; f++) {
      if (feats[f]!.kind === FIELD_KIND && noFarmers) continue
      if (!roots.includes(this.find(i * MAX_FEATS + f))) out.push(f)
    }
    return out
  }
  /** 手上能用的米宝，已经闭合、马上会收回的也算 */
  hands(seat: Seat) { let n = this.free[seat]!; for (const m of this.men) if (m.seat === seat) { const r = this.find(m.node); if (this.open[r]! <= 0 && FEATS[this.kinds[(m.node / MAX_FEATS) | 0]!]![m.node % MAX_FEATS]!.kind < 2) n++ } return n }
  claim(seat: Seat, feat: number) { this.men.push({ seat, node: (this.count - 1) * MAX_FEATS + feat }); this.free[seat]!-- }
  unclaim() { this.free[this.men.pop()!.seat]!++ }
}

interface Choice { spot: Spot | null; feat: number; score: number }

/** 在当前局面下，给刚放好的一块挑米宝位置；-1 是不放 */
function weighMen(sim: Sim, seat: Seat, s: CcState, spot: Spot | null, scratch: Float64Array, out: Choice[]) {
  out.push({ spot, feat: -1, score: sim.utility(seat, scratch) })
  if (sim.free[seat]! <= 0) return
  for (const feat of sim.vacant(s.noFarmers)) {
    // 不会算草地的那一档不碰农夫
    if (!sim.skill.fields && TYPES[sim.kinds[sim.count - 1]!]!.feats[feat]!.kind === 'field') continue
    sim.claim(seat, feat)
    out.push({ spot, feat, score: sim.utility(seat, scratch) })
    sim.unclaim()
  }
}
/** 空格列表，推演应对时用 */
function rimCells(sim: Sim): number[] {
  const out = new Set<number>()
  for (let i = 0; i < sim.count; i++) for (const d of DIR) { const at = sim.cells[i]! + d; if (!sim.grid[at]) out.add(at) }
  return [...out]
}
/** 下一位拿到 t 时最好的应对，返回对 seat 来说局面变成多少 */
function reply(sim: Sim, next: Seat, seat: Seat, s: CcState, t: number, cells: number[], scratch: Float64Array): number | null {
  let best = -Infinity, mine = 0
  const canClaim = sim.hands(next) > 0
  for (const at of cells) for (let r = 0; r < TYPES[t]!.turns; r++) {
    if (!sim.fits(at, t, r)) continue
    const mark = sim.put(at, t, r)
    const look = () => {
      const u = sim.utility(next, scratch)
      if (u > best) { best = u; mine = sim.players === 2 ? -u : own(scratch, seat) }
    }
    look()
    if (canClaim) for (const feat of sim.vacant(s.noFarmers)) {
      if (TYPES[t]!.feats[feat]!.kind === 'field') continue
      sim.claim(next, feat); look(); sim.unclaim()
    }
    sim.take(mark)
  }
  return best === -Infinity ? null : mine
}
function own(v: Float64Array, seat: Seat) {
  let best = -Infinity, sum = 0
  for (let i = 0; i < v.length; i++) if (i !== seat) { best = Math.max(best, v[i]!); sum += v[i]! }
  return v[seat]! - 0.45 * best - (0.45 * sum) / (v.length - 1)
}

export function chooseAction(s: CcState, seat: Seat, difficulty: Difficulty, rng: () => number): CcAction {
  const skill = SKILL[difficulty], scratch = new Float64Array(s.players), choices: Choice[] = []
  const sim = new Sim(s, s.tiles, skill)
  if (s.stage === 'man') {
    const man = recallable(s, seat)[0]
    if (man && !freeMen(s,seat) && !infill(s) && s.left >= s.players) return { type:'recall', tile:man.tile, feat:man.feat }
    if (rng() < skill.blind * 0.5) return { type: 'skip' }
    weighMen(sim, seat, s, null, scratch, choices)
  } else {
    const spots = spotsFor(s.tiles, s.hand!)
    if (rng() < skill.blind) return { type: 'place', ...spots[Math.floor(rng() * spots.length)]! }
    for (const spot of spots) {
      const mark = sim.put(cell(spot.x, spot.y), s.hand!, spot.r)
      weighMen(sim, seat, s, spot, scratch, choices)
      sim.take(mark)
    }
  }
  if (s.fill) for (const c of choices) {
    if (c.feat < 0 && adjacencies(s.tiles, c.spot ?? s.tiles.at(-1)!) >= 3) c.score += s.fill
  }
  if (skill.noise) for (const c of choices) c.score += (rng() + rng() + rng() - 1.5) * skill.noise * 2
  choices.sort((a, b) => b.score - a.score)
  let best = choices[0]!
  if (skill.replies && s.left > 0 && choices.length > 1) best = lookAhead(sim, choices, s, seat, rng, scratch)
  return best.spot ? { type: 'place', x: best.spot.x, y: best.spot.y, r: best.spot.r } : best.feat < 0 ? { type: 'skip' } : { type: 'claim', feat: best.feat }
}

/** 前几名候选各推演几种剩余的牌，看下一位应对后还剩多少优势 */
function lookAhead(sim: Sim, choices: Choice[], s: CcState, seat: Seat, rng: () => number, scratch: Float64Array): Choice {
  const near = choices.filter((c) => c.score > choices[0]!.score - 4).slice(0, 5)
  if (near.length < 2) return choices[0]!
  const next = (seat + 1) % s.players
  // 所有候选面对同一批牌，比较才公平
  const kinds: number[] = [], pool = sim.bag.flatMap((n, t) => Array<number>(n).fill(t))
  for (let i = 0; i < 40 && kinds.length < sim.skill.replies && pool.length; i++) { const t = pool[Math.floor(rng() * pool.length)]!; if (!kinds.includes(t)) kinds.push(t) }
  let best = near[0]!, top = -Infinity
  for (const c of near) {
    const mark = c.spot ? sim.put(cell(c.spot.x, c.spot.y), s.hand!, c.spot.r) : -1
    if (c.feat >= 0) sim.claim(seat, c.feat)
    const cells = rimCells(sim)
    let sum = 0, n = 0
    for (const t of kinds) { const v = reply(sim, next, seat, s, t, cells, scratch); if (v !== null) { sum += v * sim.bag[t]!; n += sim.bag[t]! } }
    if (c.feat >= 0) sim.unclaim()
    if (mark >= 0) sim.take(mark)
    const score = n ? 0.6 * c.score + (0.4 * sum) / n : c.score
    if (score > top) { top = score; best = c }
  }
  return best
}
