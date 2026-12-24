/**
 * 防止手机上连点两下把页面放大。
 *
 * 样式里的 touch-action 在 iPhone 上并不总是生效：第一下点完按钮就变灰、换图标，或点在按钮的缝隙里时，Safari 仍会当成双击放大。
 * 这里拦下第二次点按的默认行为；拦掉之后浏览器不再派发 click，要原样补一次，否则连点「加号」「出牌」会漏掉。
 */
const TAP_MS = 320, NEAR = 36, MOVED = 10, LONG_PRESS_MS = 500
/** 输入框要保留系统的光标和选词；可缩放的棋盘自己处理双击 */
const SKIP = 'input, textarea, select, [contenteditable], .pz'

export function installTouchGuard() {
  if (!matchMedia('(pointer: coarse)').matches) return
  let down: { x: number; y: number; at: number } | null = null
  let last = { x: 0, y: 0, at: -Infinity }

  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0]
    down = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, at: e.timeStamp } : null
  }, { passive: true, capture: true })

  document.addEventListener('touchend', (e) => {
    const from = down, t = e.changedTouches[0], target = e.target as Element | null
    down = null
    if (!from || !t || e.touches.length || !target) return
    // 只管点按：滑动、长按本来就不会有 click，补发会变成误触
    if (Math.hypot(t.clientX - from.x, t.clientY - from.y) > MOVED || e.timeStamp - from.at > LONG_PRESS_MS) { last.at = -Infinity; return }
    const twice = e.timeStamp - last.at < TAP_MS && Math.hypot(t.clientX - last.x, t.clientY - last.y) < NEAR
    last = { x: t.clientX, y: t.clientY, at: e.timeStamp }
    // 组件自己已经拦下的不重复处理
    if (!twice || !e.cancelable || e.defaultPrevented || target.closest(SKIP)) return
    e.preventDefault()
    if (target.closest(':disabled, [aria-disabled="true"]')) return
    // 派给原来的目标而不是最近的按钮：棋盘格子、卡片这些不是按钮的也能照常连点
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: t.clientX, clientY: t.clientY }))
  }, { passive: false })

  // iPhone 的双指、双击缩放手势
  document.addEventListener('gesturestart', (e) => { if (!(e.target as Element | null)?.closest?.('.pz')) e.preventDefault() }, { passive: false })
}
