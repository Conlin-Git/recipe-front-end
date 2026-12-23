/** 铁路图上的几个算法：最短路、连通、最长连续路径。都只看数据，不碰局面类型。 */
import { CITIES, otherEnd, TOUCH, TRACKS } from './data'

const N = CITIES.length

/** 从一座城市出发的最短路。cost 返回占用某条线路的代价，走不了返回 Infinity */
export function spread(from: number, cost: (track: number) => number): { dist: number[]; via: number[] } {
  const dist = Array<number>(N).fill(Infinity), via = Array<number>(N).fill(-1), done = Array<boolean>(N).fill(false)
  dist[from] = 0
  for (;;) {
    let u = -1
    for (let c = 0; c < N; c++) if (!done[c] && dist[c]! < Infinity && (u < 0 || dist[c]! < dist[u]!)) u = c
    if (u < 0) return { dist, via }
    done[u] = true
    for (const t of TOUCH[u]!) {
      const v = otherEnd(TRACKS[t]!, u), next = dist[u]! + cost(t)
      if (next < dist[v]! - 1e-9) { dist[v] = next; via[v] = t }
    }
  }
}
/** 两城之间的最短路；走不通返回 null */
export function path(from: number, to: number, cost: (track: number) => number): { cost: number; tracks: number[] } | null {
  const { dist, via } = spread(from, cost)
  if (dist[to] === Infinity) return null
  const tracks: number[] = []
  for (let c = to; c !== from;) { const t = via[c]!; tracks.unshift(t); c = otherEnd(TRACKS[t]!, c) }
  return { cost: dist[to]!, tracks }
}

/** 只走这些线路，两城是否连通 */
export function connected(tracks: readonly number[], a: number, b: number): boolean {
  const own = new Set(tracks), seen = new Set([a]), stack = [a]
  while (stack.length) {
    const c = stack.pop()!
    if (c === b) return true
    for (const t of TOUCH[c]!) if (own.has(t)) { const v = otherEnd(TRACKS[t]!, c); if (!seen.has(v)) { seen.add(v); stack.push(v) } }
  }
  return false
}

/**
 * 最长连续路径：每条线路只走一次，城市可以重复经过。
 * 从每座城市出发深搜；剩下没走的全算上也超不过当前最好时剪掉。
 */
export function longest(tracks: readonly number[]): { length: number; tracks: number[] } {
  const own = new Set(tracks), total = tracks.reduce((n, t) => n + TRACKS[t]!.len, 0)
  const near = TOUCH.map((list) => list.filter((t) => own.has(t)))
  const used = new Set<number>(), trail: number[] = []
  let best = 0, keep: number[] = []
  const walk = (c: number, length: number, left: number) => {
    if (length > best) { best = length; keep = [...trail] }
    if (length + left <= best) return
    for (const t of near[c]!) {
      if (used.has(t)) continue
      const { len } = TRACKS[t]!
      used.add(t)
      trail.push(t)
      walk(otherEnd(TRACKS[t]!, c), length + len, left - len)
      trail.pop()
      used.delete(t)
    }
  }
  // 单数条线路的城市先试：最长路多半从那里出发，剪枝更快
  const starts = CITIES.map((_, c) => c).filter((c) => near[c]!.length).sort((a, b) => (near[b]!.length % 2) - (near[a]!.length % 2))
  for (const c of starts) walk(c, 0, total)
  return { length: best, tracks: keep }
}
