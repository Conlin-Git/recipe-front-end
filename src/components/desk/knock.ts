/** 敲桌子：哪儿算空着的桌面，敲下去的两圈木纹怎么散开。自己敲的和同桌敲来的共用。 */
import { comicPop, TINTS, type Point } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'

/** 控件、画面和字都不算桌面：连点它们是在用它们，或者想选中文字 */
const BUSY = 'button, a, input, textarea, select, label, summary, canvas, svg, img, video, iframe, header, nav, footer, table, p, h1, h2, h3, h4, li, dl, pre, [role="button"], [role="dialog"], [role="slider"], [contenteditable], [draggable="true"], .pz'
/** 等待室里除了几张纸卡没剩多少桌面，卡片空白处也让敲；别处的卡片自己有用 */
const CARD = '.card'
export function bareDesk(el: Element | null | undefined): boolean {
  if (!el?.closest?.('#app') || el.closest(BUSY)) return false
  if (el.closest(CARD) && !el.closest('.lobby')) return false
  // 会变手形的、自己管手势的（方块、掌机、可以拖的牌）都是有用的地方
  if (/pointer|grab|crosshair|resize/.test(getComputedStyle(el).cursor)) return false
  for (let e: Element | null = el; e && e.id !== 'app'; e = e.parentElement) if (getComputedStyle(e).touchAction === 'none') return false
  return true
}

/** name 是同桌的名字，自己敲的不写 */
export function ripple(at: Point, name = '') {
  if (document.hidden) return
  comicPop({ x: at.x, y: at.y - 6 }, name ? `${name}：笃笃` : '笃笃', TINTS.brass)
  if (reducedMotion()) return
  for (const [i, size] of [116, 168].entries()) {
    const ring = document.createElement('i')
    ring.setAttribute('aria-hidden', 'true')
    // 一深一浅两道线，散开时像木头的年轮
    Object.assign(ring.style, { position: 'fixed', zIndex: '90', left: `${at.x - size / 2}px`, top: `${at.y - size / 2}px`, width: `${size}px`, height: `${size}px`, border: '1.5px solid var(--wood-mid)', borderRadius: '47% 53% 51% 49%', boxShadow: 'inset 0 0 0 5px transparent, inset 0 0 0 6px color-mix(in srgb, var(--wood-dark) 42%, transparent)', pointerEvents: 'none' })
    document.body.append(ring)
    const drop = () => ring.remove()
    ring.animate([{ opacity: 0.62, transform: 'scale(.1)' }, { opacity: 0.34, offset: 0.55 }, { opacity: 0, transform: 'scale(1)' }], { duration: 640 + i * 120, delay: i * 110, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'backwards' }).finished.then(drop, drop)
  }
}
