export const MAX_CHARGE = 1500
/** 蓄力毫秒 → 水平距离 */
export const REACH = 0.235
export const PERFECT = 7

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
export function replayJumps(rng: () => number, distances: number[]) {
  let current = { x: 0, z: 0, r: 62, round: rng() < 0.35 }
  let next = { x: 0, z: -150, r: 58, round: rng() < 0.35 }
  let me: Point = current, score = 0, combo = 0
  for (const [i, distance] of distances.entries()) {
    if (!Number.isFinite(distance) || distance < 0 || distance > MAX_CHARGE * REACH) return null
    me = target(me, next, distance)
    if (inside(next, me.x, me.z)) {
      combo = Math.hypot(me.x - next.x, me.z - next.z) < PERFECT ? combo + 1 : 0
      score += combo ? combo * 2 : 1
      current = next
      next = { ...spawn(current, score, rng), round: rng() < 0.35 }
    } else if (!inside(current, me.x, me.z) && i !== distances.length - 1) return null
  }
  return Math.min(score, 1_000_000)
}
