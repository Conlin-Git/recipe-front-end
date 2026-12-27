/** 前两跳立即保存，以后最多落后已保存轨迹的八分之一。后台、退出和结算另做完整保存。 */
export const checkpointDue = (jumps: number, saved: number) => jumps >= saved + Math.max(1, Math.ceil(saved / 8))

export const MAX_CHARGE = 1500
/** 蓄力毫秒 → 水平距离 */
export const REACH = 0.235
export const PERFECT = 7

export interface JumpOptions { extVersion?: number; xRingEvery?: number; xComboSave?: number }
export class JumpChallenge {
  readonly every: number
  readonly supply: number
  tickets: number
  target = 1
  chosen = false
  constructor(o: JumpOptions = {}) {
    this.every = o.extVersion === 1 && (o.xRingEvery === 3 || o.xRingEvery === 5) ? o.xRingEvery : 0
    this.supply = o.extVersion === 1 && (o.xComboSave === 1 || o.xComboSave === 2) ? o.xComboSave : 0
    this.tickets = this.supply
  }
  get active() { return !!(this.every || this.supply) }
  get ring() { return !!this.every && this.target % this.every === 0 }
  reset() { this.target = 1; this.tickets = this.supply; this.chosen = false }
  land(offset: number, radius: number, combo: number) {
    const perfect = this.ring ? offset >= radius * .5 && offset <= radius * .75 : offset < PERFECT
    const saved = !!(this.chosen && this.tickets && combo)
    if (saved) this.tickets--
    this.target++
    this.chosen = false
    return { perfect, combo: perfect ? combo + 1 : saved ? combo : 0, gain: perfect ? (combo + 1) * 2 : 1 }
  }
}

type Point = { x: number; z: number }
interface Pad extends Point { r: number; round: boolean }

export function target(from: Point, next: Point, distance: number) {
  const dx = next.x - from.x, dz = next.z - from.z, len = Math.hypot(dx, dz) || 1
  return { x: from.x + (dx / len) * distance, z: from.z + (dz / len) * distance }
}
export function inside(p: Pad, x: number, z: number, margin = 0) {
  const dx = Math.abs(x - p.x), dz = Math.abs(z - p.z)
  return p.round ? Math.hypot(dx, dz) <= p.r + margin : dx <= p.r + margin && dz <= p.r + margin
}
export function spawn(from: Point, score: number, rng: () => number) {
  const level = Math.min(1, score / 120)
  const gap = 105 + rng() * (110 + level * 60)
  const r = Math.max(24, 60 - level * 26 - rng() * 14)
  const left = rng() < 0.5
  return { x: from.x - (left ? gap : 0), z: from.z - (left ? 0 : gap), r }
}

/** 已落地的跳跃。提前离开时最后一次可能还在空中。 */
export function replayJumps(rng: () => number, distances: number[], options: JumpOptions = {}, used: boolean[] = []) {
  const challenge = new JumpChallenge(options)
  let current = { x: 0, z: 0, r: 62, round: rng() < 0.35 }
  let next = { x: 0, z: -150, r: 58, round: rng() < 0.35 }
  let me: Point = current, score = 0, combo = 0
  for (const [i, distance] of distances.entries()) {
    if (!Number.isFinite(distance) || distance < 0 || distance > MAX_CHARGE * REACH) return null
    me = target(me, next, distance)
    if (inside(next, me.x, me.z)) {
      challenge.chosen = used[i] === true
      const result = challenge.land(Math.hypot(me.x - next.x, me.z - next.z), next.r, combo)
      combo = result.combo
      score += result.gain
      current = next
      next = { ...spawn(current, score, rng), round: rng() < 0.35 }
    } else if (!inside(current, me.x, me.z) && i !== distances.length - 1) return null
  }
  return Math.min(score, 1_000_000)
}
