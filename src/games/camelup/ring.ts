/** 环形赛道的排布：16 格绕成一圈，中间留给金字塔。竖屏 5 × 5，横屏 6 × 4，两种都刚好 16 格。 */
import { FINISH, SPACES } from './rules'

export interface Spot { x: number; y: number; /** 骆驼面朝哪边：1 右，-1 左 */ face: 1 | -1; /** 行进方向的角度，0 向右 */ turn: number }
function ring(cols: number, rows: number): Spot[] {
  const out: Spot[] = [{ x: 0, y: 0, face: 1, turn: 0 }]
  for (let i = 0; i < SPACES; i++) {
    const right = cols - 1, bottom = right + rows - 1, left = bottom + cols - 1
    if (i <= right) out.push({ x: i, y: 0, face: 1, turn: 0 })
    else if (i <= bottom) out.push({ x: right, y: i - right, face: -1, turn: 90 })
    else if (i <= left) out.push({ x: left - i, y: rows - 1, face: -1, turn: 180 })
    else out.push({ x: 0, y: rows - 1 - (i - left), face: 1, turn: 270 })
  }
  // 越过终点就回到第 1 格的位置，稍微往前站，和还在起点的骆驼错开
  out[FINISH] = { x: 0.24, y: 0, face: 1, turn: 0 }
  // 疯狂骆驼逆行越过终点线就到了第 16 格的位置，同样稍微往前站
  out[0] = { ...out[SPACES]!, y: out[SPACES]!.y + 0.2 }
  return out
}
const TALL = ring(5, 5), WIDE = ring(6, 4)
/** 同时给出两套坐标，由容器查询决定用哪一套，不需要脚本量尺寸 */
export function spotStyle(space: number): Record<string, number> {
  const a = TALL[space]!, b = WIDE[space]!
  return { '--tx': a.x, '--ty': a.y, '--tf': a.face, '--tr': a.turn, '--wx': b.x, '--wy': b.y, '--wf': b.face, '--wr': b.turn }
}
