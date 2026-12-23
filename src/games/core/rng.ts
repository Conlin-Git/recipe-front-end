/** 确定性随机：同一个种子在任何设备上产生同样的序列，是联机同步与复盘的基础。 */
export function rngFrom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** [0, n) 的整数 */
export const randInt = (rng: () => number, n: number) => Math.floor(rng() * n)
export const rollDie = (rng: () => number, sides = 6) => 1 + randInt(rng, sides)
export const pick = <T>(rng: () => number, list: readonly T[]): T => list[randInt(rng, list.length)]!
/** 返回新数组，不改原数组 */
export function shuffle<T>(rng: () => number, list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}
export const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!
