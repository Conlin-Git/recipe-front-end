/**
 * 便条的重量：拖着走时下摆跟不上手，松手后晃两下停住，像挂在胶带上。
 * 只写 translate、rotate 两个独立的变换属性：原来的 transform（歪着的角度、拿起时放大）照旧由样式表过渡，left / top 和保存的坐标都不经过这里。
 * 不认识这两个属性的旧浏览器，拖起来和以前一样。
 */
import { reducedMotion } from '../../design-system/motion'

/** 最多摆多少度；每秒拖多少像素偏一度 */
const LIMIT = 15, PACE = 62
export interface Swing { /** 便条横着走了多少像素 */ pull: (dx: number) => void; /** 松手，晃停后自己收尾 */ drop: () => void }
const hanging = new Map<HTMLElement, () => void>()
const NONE: Swing = { pull() {}, drop() {} }

/** 立刻停住并还原。重新拿起、进入管理前先调用，量到的位置才不带歪斜 */
export function still(el?: HTMLElement) { for (const [note, stop] of [...hanging]) if (!el || note === el) stop() }

export function hang(el: HTMLElement): Swing {
  still(el)
  if (reducedMotion()) return NONE
  const half = el.offsetHeight / 2
  let angle = 0, speed = 0, pace = 0, moved = 0, way = 1, held = true, frame = 0, last = 0
  const clear = () => { el.style.rotate = el.style.translate = '' }
  const stop = () => { cancelAnimationFrame(frame); frame = 0; hanging.delete(el); clear() }
  function tick(now: number) {
    const real = Math.max(0.001, (now - last) / 1000), dt = Math.min(0.032, real)
    last = now
    // 一帧里来几次指针事件说不准，先抹平再算
    pace += ((held ? moved / real : 0) - pace) * Math.min(1, dt * 16)
    moved = 0
    const goal = Math.min(LIMIT, Math.max(-LIMIT, pace / PACE))
    speed += ((goal - angle) * 130 - speed * (held ? 10 : 5.2)) * dt
    angle += speed * dt
    if (Math.abs(angle) < 0.15 && Math.abs(speed) < 2.5 && Math.abs(pace) < 8) {
      // 停稳就不再要下一帧；手还拿着的，等下次移动再接着算
      angle = speed = pace = 0
      frame = 0
      if (held) clear(); else stop()
      return
    }
    const a = (angle * Math.PI) / 180
    el.style.rotate = `${angle.toFixed(2)}deg`
    // 绕上沿的胶带转，不是绕纸的中心
    el.style.translate = `${(-half * Math.sin(a)).toFixed(2)}px ${(-half * (1 - Math.cos(a))).toFixed(2)}px`
    frame = requestAnimationFrame(tick)
  }
  const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick) } }
  hanging.set(el, stop)
  return {
    pull(dx) { if (!held || !dx) return; moved += dx; way = Math.sign(dx); wake() },
    drop() {
      if (!held || !hanging.has(el)) return
      held = false
      // 放稳了再松手也轻轻颤一下
      speed += way * 42
      wake()
    },
  }
}
