/**
 * 「事事有回响」的视觉那一半：漫画拟声词气泡、星芒、撒花、铜铃声波。
 *
 * 元素直接挂在 body 上，播完自己移除，不经过 Vue；样式在 style.css 末尾。
 * 系统开了「减弱动态效果」时只留拟声词（它带信息），星芒和撒花都不出。
 */
import { reducedMotion } from './motion'

export interface Point { x: number; y: number }
export const TINTS = { accent: '#d94a2b', sakura: '#e66487', pine: '#2d7353', brass: '#c4821a', sky: '#2d6699' } as const
const PARTY = ['#d94a2b', '#e66487', '#f6d365', '#2d7353', '#2d6699']

/** 过年那几天撒花只用红和金 */
const SPRING = ['#d43c22', '#f6d365', '#c4821a', '#ef6a46']
const party = () => (document.documentElement.dataset.feast === undefined ? PARTY : SPRING)

/** 事件发生的位置。键盘触发的点击没有坐标，退回元素中心 */
export function pointOf(from: Event | Element | null | undefined): Point {
  if (from instanceof Event) {
    const { clientX, clientY } = from as MouseEvent
    if (clientX || clientY) return { x: clientX, y: clientY }
    return pointOf((from.currentTarget ?? from.target) as Element | null)
  }
  const r = from?.getBoundingClientRect?.()
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }
}

function drop(className: string, at: Point, ms: number, vars: Record<string, string> = {}, text = '') {
  // 后台标签页里动画不推进，元素会一直堆着
  if (document.hidden) return
  const el = document.createElement('i')
  el.className = className
  el.setAttribute('aria-hidden', 'true')
  el.style.left = `${at.x}px`
  el.style.top = `${at.y}px`
  el.style.fontStyle = 'normal'
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v)
  if (text) el.textContent = text
  document.body.append(el)
  setTimeout(() => el.remove(), ms)
}

/** 漫画拟声词：「ポン✨」「咔嗒💡」 */
export function comicPop(at: Point, text: string, color: string = TINTS.accent) {
  // 靠边时往里收，别让字飘出屏幕
  const half = 12 + text.length * 7
  drop('comic-pop', { x: Math.min(innerWidth - half, Math.max(half, at.x)), y: Math.max(44, at.y - 10) }, 720, { color }, text)
}

/** 触点往外飞的几粒星芒 */
export function burstSparks(at: Point, color: string = TINTS.sakura, count = 7) {
  if (reducedMotion()) return
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4, d = 22 + Math.random() * 24
    drop('fz-spark', at, 600, { background: color, '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px` })
  }
}

/** 满屏撒花雨 */
export function confettiRain(colors: readonly string[] = party(), count = 26) {
  if (reducedMotion()) return
  for (let i = 0; i < count; i++) {
    drop('paper-confetti', { x: innerWidth * (0.15 + Math.random() * 0.7), y: innerHeight * 0.12 }, 1450, {
      background: colors[i % colors.length]!, '--cx': `${(Math.random() - 0.5) * 180}px`, '--cy': `${260 + Math.random() * 240}px`, '--cr': `${(Math.random() - 0.5) * 720}deg`,
    })
  }
}

/** 铜铃的声波涟漪 */
export function bellRipple(at: Point) {
  if (reducedMotion()) return
  for (let i = 0; i < 2; i++) setTimeout(() => drop('bell-ripple', at, 800), i * 140)
}

/** 最常用的一套：拟声词加星芒 */
export function echoAt(from: Event | Element | null | undefined, text: string, color: string = TINTS.accent, spark: string = color) {
  const at = pointOf(from)
  comicPop(at, text, color)
  burstSparks(at, spark)
}
