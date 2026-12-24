/** 抽屉里的小东西怎么滚：每一格各算各的，圆的滚、扁的滑，靠木头的摩擦停下来。只管数，不碰页面。 */
import { rngFrom } from '../../games/core/rng'

export interface Body { x: number; y: number; r: number; vx: number; vy: number; turn: number; /** 圆的一推就滚，扁的要歪得多才动 */ round: boolean }
export interface Box { w: number; h: number; bodies: Body[] }
/** 木头的摩擦，像素每秒方 */
const GRIP = { round: 95, flat: 250 }
/** 完全侧过来时的加速度 */
const GRAVITY = 1500
const BOUNCE = 0.32, FASTEST = 900

/** 手机从刚打开时的姿势歪了多少，换算成每一格里的加速度。angle 是屏幕旋转角，横着拿也对得上 */
export function pullOf(beta: number, gamma: number, from: { beta: number; gamma: number }, angle = 0) {
  const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
  const rad = Math.PI / 180, sideways = Math.sin(wrap(gamma - from.gamma) * rad), forward = Math.sin(wrap(beta - from.beta) * rad)
  const c = Math.cos(angle * rad), s = Math.sin(angle * rad)
  return { x: (sideways * c + forward * s) * GRAVITY, y: (forward * c - sideways * s) * GRAVITY }
}

/** 随手一放：同样的种子放在同样的地方，互相不压着 */
export function scatter(box: Box, seed: number, top = 0) {
  const r = rngFrom(seed)
  for (const b of box.bodies) {
    b.x = b.r + r() * Math.max(0, box.w - b.r * 2)
    b.y = Math.max(b.r, top + b.r + r() * Math.max(0, box.h - top - b.r * 2))
    b.turn = (r() - 0.5) * 1.6
    b.vx = b.vy = 0
  }
  for (let i = 0; i < 60; i++) { apart(box); walls(box) }
}

const tied = (b: Body, box: Box) => ({ right: Math.max(b.r, box.w - b.r), low: Math.max(b.r, box.h - b.r) })
function walls(box: Box) {
  let hit = 0
  for (const b of box.bodies) {
    const { right, low } = tied(b, box)
    if (b.x < b.r || b.x > right) { hit = Math.max(hit, Math.abs(b.vx)); b.x = Math.min(right, Math.max(b.r, b.x)); b.vx *= Math.abs(b.vx) < 40 ? 0 : -BOUNCE }
    if (b.y < b.r || b.y > low) { hit = Math.max(hit, Math.abs(b.vy)); b.y = Math.min(low, Math.max(b.r, b.y)); b.vy *= Math.abs(b.vy) < 40 ? 0 : -BOUNCE }
  }
  return hit
}
function apart(box: Box) {
  const list = box.bodies
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]!, b = list[j]!, dx = b.x - a.x, dy = b.y - a.y, gap = a.r + b.r, d = Math.hypot(dx, dy)
    if (d >= gap) continue
    const nx = d ? dx / d : 1, ny = d ? dy / d : 0, push = (gap - d) / 2
    a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push
    const near = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
    if (near >= 0) continue
    const k = (-(1 + BOUNCE) * near) / 2
    a.vx -= nx * k; a.vy -= ny * k; b.vx += nx * k; b.vy += ny * k
  }
}

/** 格子大小变了：按比例挪过去，再收回墙里 */
export function fit(box: Box, w: number, h: number) {
  if (box.w === w && box.h === h) return
  for (const b of box.bodies) { b.x *= w / (box.w || w); b.y *= h / (box.h || h) }
  box.w = w
  box.h = h
  for (let i = 0; i < 20; i++) { apart(box); walls(box) }
}

/** 走一步。返回这一步里挪得最远的有多少像素（用来判断停稳了没有）和撞壁最重的一下 */
export function step(box: Box, pull: { x: number; y: number }, dt: number) {
  const was = box.bodies.map((b) => [b.x, b.y] as const), force = Math.hypot(pull.x, pull.y)
  for (const b of box.bodies) {
    const grip = b.round ? GRIP.round : GRIP.flat
    // 没歪够就赖着不动
    if (Math.hypot(b.vx, b.vy) < 4 && force <= grip) { b.vx = b.vy = 0; continue }
    b.vx += pull.x * dt
    b.vy += pull.y * dt
    const speed = Math.hypot(b.vx, b.vy), left = Math.min(FASTEST, Math.max(0, speed - grip * dt))
    if (speed) { b.vx *= left / speed; b.vy *= left / speed }
    b.x += b.vx * dt
    b.y += b.vy * dt
    b.turn += (b.vx / (b.round ? b.r : b.r * 7)) * dt
  }
  apart(box)
  const hit = walls(box)
  return { moved: box.bodies.reduce((n, b, i) => Math.max(n, Math.hypot(b.x - was[i]![0], b.y - was[i]![1])), 0), hit }
}
/** 抽屉猛地一停或一拽：里面的东西按原来的速度往前冲，轻的冲得远一点 */
export function jolt(box: Box, dx: number, dy: number) {
  for (const b of box.bodies) { const k = (b.round ? 0.9 : 0.55) * (15 / b.r); b.vx += dx * k; b.vy += dy * k }
}
