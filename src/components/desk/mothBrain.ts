/** 飞蛾和萤火虫的脑子：绕着灯或光标打转、受惊弹开、没人动就找张卡片歇脚。只管数，不碰页面。 */
export type MothMode = 'orbit' | 'flee' | 'perch'
export interface Moth { x: number; y: number; vx: number; vy: number; mode: MothMode; /** 惊到什么时候为止 */ until: number; /** 两只错开打转 */ phase: number; landed: boolean }
export interface Point { x: number; y: number }

/** 光标多快、多近算惊到它；停多久算没人 */
export const SCARE_SPEED = 950, SCARE_NEAR = 90, QUIET_MS = 4000
export const hatch = (at: Point, phase: number): Moth => ({ x: at.x, y: at.y, vx: 0, vy: 0, mode: 'orbit', until: 0, phase, landed: false })

export function scare(m: Moth, from: Point, now: number) {
  const dx = m.x - from.x, dy = m.y - from.y, d = Math.hypot(dx, dy) || 1
  m.mode = 'flee'
  m.until = now + 900
  m.landed = false
  m.vx = (dx / d) * 620
  m.vy = (dy / d) * 620 - 80
}
/** 走一步，dt 是秒。hub 是打转的中心，seat 是歇脚的地方，没有就继续打转 */
export function fly(m: Moth, dt: number, now: number, hub: Point, seat: Point | null, bounds: { w: number; h: number }) {
  if (m.mode === 'flee') {
    if (now >= m.until) m.mode = 'orbit'
    const drag = Math.exp(-dt * 2.6)
    m.vx *= drag
    m.vy *= drag
  } else {
    m.mode = seat ? 'perch' : 'orbit'
    if (!seat) m.landed = false
    const t = now / 1000 + m.phase, to = seat ?? { x: hub.x + Math.cos(t * 2.1) * 62 + Math.sin(t * 0.7) * 18, y: hub.y + Math.sin(t * 3.2) * 38 + Math.cos(t * 0.9) * 12 }
    const pull = seat ? 9 : 16, drag = seat ? 5.4 : 4.6
    m.vx += ((to.x - m.x) * pull - m.vx * drag) * dt
    m.vy += ((to.y - m.y) * pull - m.vy * drag) * dt
    // 离得远时别一头扎过去
    const speed = Math.hypot(m.vx, m.vy), top = seat ? 150 : 330
    if (speed > top) { m.vx *= top / speed; m.vy *= top / speed }
    if (seat && Math.hypot(to.x - m.x, to.y - m.y) < 1.2 && speed < 10) { m.x = to.x; m.y = to.y; m.vx = m.vy = 0; m.landed = true }
  }
  if (m.landed) return
  m.x = Math.min(bounds.w - 14, Math.max(14, m.x + m.vx * dt))
  m.y = Math.min(bounds.h - 14, Math.max(14, m.y + m.vy * dt))
}
