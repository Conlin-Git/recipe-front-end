/** 窗影里的东西怎么动：玻璃上的雨珠蓄重、滑落、停顿、合并，光柱里的浮尘慢慢飘。只管数，不碰页面。 */
export const W = 280, H = 360
/** 窗格：两列三行，中间留着窗棂，比例和 WindowLight 里的一致 */
export const COLS = 2, ROWS = 3
const GAP_X = 10, GAP_Y = 12
export const PANE = { w: (W - GAP_X) / COLS, h: (H - GAP_Y * 2) / ROWS }
export const panes = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: (i % COLS) * (PANE.w + GAP_X), y: Math.floor(i / COLS) * (PANE.h + GAP_Y) }))
/** 离最近的窗格边多远，换算成 0–1：在光里是 1，到窗棂、窗外渐渐是 0 */
export function litAt(x: number, y: number) {
  let best = 0
  for (const p of panes) best = Math.max(best, Math.min(x - p.x, p.x + PANE.w - x, y - p.y, p.y + PANE.h - y))
  return Math.min(1, Math.max(0, best / 14))
}

export type DropState = 'gather' | 'slide' | 'rest'
export interface Drop { x: number; y: number; r: number; v: number; /** 这一段从哪儿滑下来的，画尾巴用 */ from: number; state: DropState; wait: number }
export const DROPS = 18
/** 蓄到多重往下滑；合并再多也就这么大 */
const HEAVY = 4.2, BIGGEST = 6
export const newDrop = (random: () => number, anywhere: boolean): Drop => { const y = anywhere ? random() * H : random() * H * 0.35; return { x: 4 + random() * (W - 8), y, r: 1.4 + random() * 2.2, v: 0, from: y, state: 'gather', wait: 0 } }
/** dt 是秒。雨珠越滑越小、越滑越快；碰上别的就合成一颗大的 */
export function rain(drops: Drop[], dt: number, random: () => number) {
  for (const d of drops) {
    if (d.state === 'gather') { d.r += dt * (0.35 + random() * 0.7); if (d.r > HEAVY) { d.state = 'slide'; d.v = 20; d.from = d.y } }
    else if (d.state === 'rest') { d.wait -= dt; d.r = Math.min(BIGGEST, d.r + dt * 0.5); if (d.wait <= 0) { d.state = 'slide'; d.v = 16 } }
    else {
      d.v = Math.min(190, d.v + dt * 130)
      d.y += d.v * dt
      d.x += Math.sin(d.y / 17) * dt * 7
      d.r = Math.max(2, d.r - dt * 0.55)
      if (random() < dt * 0.9) { d.state = 'rest'; d.wait = 0.25 + random() * 0.9; d.from = Math.max(d.from, d.y - 60) }
      for (const o of drops) {
        if (o === d || Math.abs(o.x - d.x) > d.r + o.r || Math.abs(o.y - d.y) > d.r + o.r + 2) continue
        d.r = Math.min(BIGGEST, Math.hypot(d.r, o.r))
        d.v += 24
        Object.assign(o, newDrop(random, false))
      }
    }
    if (d.y > H + 12) Object.assign(d, newDrop(random, false))
  }
}

export interface Mote { x: number; y: number; r: number; vx: number; vy: number; phase: number }
export const newMote = (random: () => number): Mote => ({ x: random() * W, y: random() * H, r: 0.8 + random() * 1.3, vx: 0, vy: 0, phase: random() * 6.28 })
/** 极慢的布朗运动：每一步随机推一点点，再被空气拖住 */
export function drift(motes: Mote[], dt: number, random: () => number) {
  for (const m of motes) {
    m.vx = (m.vx + (random() - 0.5) * 22 * dt) * (1 - dt * 0.8)
    m.vy = (m.vy + ((random() - 0.5) * 22 - 1.6) * dt) * (1 - dt * 0.8)
    m.x = (m.x + m.vx * dt * 6 + W) % W
    m.y = (m.y + m.vy * dt * 6 + H) % H
    m.phase += dt * 1.3
  }
}
