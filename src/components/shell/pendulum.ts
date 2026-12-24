/** 吊灯的摆动：阻尼摆的解析解。任何时刻的角度和速度都能直接算出来，所以可以整段交给浏览器去放，连着拉时也接得上。 */
const PULL = 22, DRAG = 2.2, DECAY = DRAG / 2, PACE = Math.sqrt(PULL - DECAY * DECAY)
/** 一次摆多久（毫秒），最后一段收到正中 */
export const SWING_MS = 2600
const CALM_MS = 700
/** 拉一下灯绳给的初速度（弧度每秒）；连着拉时最多荡到半弧度，约 29 度 */
const KICK = 1.9, WIDEST = 0.5

export interface Pose { angle: number; speed: number }
export const REST: Pose = { angle: 0, speed: 0 }

/** 从 from 这个姿势开始自由摆动，t 毫秒后的姿势 */
export function swingAt(from: Pose, t: number): Pose {
  if (t >= SWING_MS) return REST
  const s = Math.max(0, t) / 1000, b = DECAY, w = PACE
  const p = from.angle, q = (from.speed + b * from.angle) / w, c = Math.cos(w * s), n = Math.sin(w * s), fade = Math.exp(-b * s)
  const x = Math.min(1, (SWING_MS - t) / CALM_MS), hold = x * x * (3 - 2 * x)
  return { angle: hold * fade * (p * c + q * n), speed: hold * fade * ((w * q - b * p) * c - (w * p + b * q) * n) }
}
/** 再拉一下：顺着正在荡的方向加一把劲 */
export const kicked = ({ angle, speed }: Pose): Pose => ({ angle, speed: Math.sign(speed || 1) * Math.min(Math.abs(speed) + KICK, PACE * Math.sqrt(Math.max(0, WIDEST ** 2 - angle ** 2))) })
/** 每 40 毫秒一个关键帧，中间由浏览器补 */
export const swingFrames = (from: Pose) => Array.from({ length: SWING_MS / 40 + 1 }, (_, i) => swingAt(from, i * 40).angle)
