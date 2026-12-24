/**
 * 撕和纸胶带：按住往旁边拽，拽的那一头卷起来露出背胶，刺啦刺啦响；松手「啪嗒」贴回去，歪到一个新的角度，便条跟着晃几下。
 * 碰到胶带时才下载。只写样式变量和便条自己的 rotate / translate，卷边的样子由用它的组件在样式里定。
 */
import { trackAct } from '../../composables/useAchievements'
import { comicPop, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import { hang, still, type Swing } from './noteSwing'

/** 最多拽多远；拽过多少才算撕起来；撕到这么远才算玩过 */
const FAR = 84, LOOSE = 4, REAL = 30
/** 贴歪也有限度，但总会比刚才歪得看得出来 */
export const crooked = (random = Math.random) => (random() < 0.5 ? -1 : 1) * (2.5 + random() * 6.5)

/** 从按下的那一刻接手，stuck 收到新的角度。返回的函数立刻停手还原，卸载时用 */
export function peelTape(tape: HTMLElement, note: HTMLElement, from: PointerEvent, stuck: (tilt: number) => void): () => void {
  let swing: Swing | null = null
  let last = { x: from.clientX, at: from.timeStamp }, far = 0, ripped = -Infinity
  function move(e: PointerEvent) {
    if (e.pointerId !== from.pointerId) return
    const pull = Math.max(-FAR, Math.min(FAR, e.clientX - from.clientX)), step = e.clientX - last.x, speed = Math.abs(step) / Math.max(8, e.timeStamp - last.at)
    last = { x: e.clientX, at: e.timeStamp }
    // 手抖一下还粘着
    if (!swing && Math.abs(pull) < LOOSE) return
    swing ??= hang(note)
    far = Math.max(far, Math.abs(pull))
    tape.classList.add('peeling')
    tape.dataset.side = pull < 0 ? 'left' : 'right'
    tape.style.setProperty('--side', pull < 0 ? '-1' : '1')
    tape.style.setProperty('--peel', (Math.abs(pull) / FAR).toFixed(3))
    swing.pull(step * 0.6)
    if (Math.abs(step) >= 1 && e.timeStamp - ripped > 90) { ripped = e.timeStamp; play('tapeRip', Math.min(1, speed / 1.4)) }
  }
  function off() {
    tape.removeEventListener('pointermove', move)
    tape.removeEventListener('pointerup', drop)
    tape.removeEventListener('pointercancel', drop)
    tape.classList.remove('peeling')
    delete tape.dataset.side
    tape.style.removeProperty('--side')
    tape.style.removeProperty('--peel')
  }
  function drop(e: PointerEvent) {
    if (e.pointerId !== from.pointerId) return
    off()
    if (!swing) return
    stuck(crooked())
    swing.drop()
    play('fold')
    play('tick')
    vibrate(8)
    const r = tape.getBoundingClientRect()
    comicPop({ x: r.left + r.width / 2, y: r.top + 4 }, '啪嗒', TINTS.brass)
    if (far > REAL) trackAct('tape')
  }
  tape.addEventListener('pointermove', move, { passive: true })
  tape.addEventListener('pointerup', drop)
  tape.addEventListener('pointercancel', drop)
  return () => { off(); if (swing) still(note) }
}
