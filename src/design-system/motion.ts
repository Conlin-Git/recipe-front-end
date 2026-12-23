/** 全站统一的弹簧参数与少量无依赖动效工具。 */
export const spring = { type: 'spring', stiffness: 420, damping: 28 } as const
/** 导航滑块：与原型一致的回弹曲线 */
export const slideSpring = { duration: 0.38, ease: [0.34, 1.4, 0.64, 1] as [number, number, number, number] }
export const softSpring = { type: 'spring', stiffness: 260, damping: 26 } as const

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** 彩带庆典：只在需要时加载。 */
export async function celebrate(kind: 'burst' | 'rain' = 'burst') {
  if (reducedMotion()) return
  const { default: confetti } = await import('canvas-confetti')
  const colors = ['#6366f1', '#06b6d4', '#34d399', '#fbbf24', '#fb7185']
  if (kind === 'burst') {
    void confetti({ particleCount: 90, spread: 75, origin: { y: 0.7 }, colors, disableForReducedMotion: true })
    return
  }
  const end = Date.now() + 1600
  const frame = () => {
    void confetti({ particleCount: 5, angle: 60, spread: 60, origin: { x: 0 }, colors })
    void confetti({ particleCount: 5, angle: 120, spread: 60, origin: { x: 1 }, colors })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}

/**
 * 让一个元素的副本从 A 飞到 B（筹码、金币、卡牌）。
 * 用 WAAPI 跑在合成线程，不触发布局；目标不在屏幕内时自动跳过。
 */
export function flyTo(source: Element | null, target: Element | null, options: { duration?: number; arc?: number; content?: string } = {}) {
  // 页面在后台时动画不推进，副本会堆积到切回前台才一起飞
  if (!source || !target || document.hidden || reducedMotion()) return Promise.resolve()
  const a = source.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  if (!a.width || !b.width) return Promise.resolve()
  const ghost = options.content ? document.createElement('span') : (source.cloneNode(true) as HTMLElement)
  if (options.content) ghost.textContent = options.content
  Object.assign((ghost as HTMLElement).style, {
    position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`,
    margin: '0', zIndex: '900', pointerEvents: 'none', display: options.content ? 'grid' : '', placeItems: 'center',
  })
  document.body.append(ghost)
  const dx = b.left + b.width / 2 - a.left - a.width / 2
  const dy = b.top + b.height / 2 - a.top - a.height / 2
  const arc = options.arc ?? Math.min(120, Math.hypot(dx, dy) * 0.3)
  const scale = Math.min(1, Math.max(0.3, b.width / a.width))
  const animation = ghost.animate([
    { transform: 'translate(0,0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.5}px,${dy * 0.5 - arc}px) scale(${(1 + scale) / 2})`, opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: 0.6 },
  ], { duration: options.duration ?? 460, easing: 'cubic-bezier(.3,.7,.3,1)' })
  return animation.finished.catch(() => {}).then(() => ghost.remove())
}

/** 卡片光晕与 3D 微倾：写 CSS 变量，不触发 Vue 更新。只在有精确指针的设备上启用。 */
export function trackPointer(event: PointerEvent, maxTilt = 4.5) {
  if (event.pointerType !== 'mouse') return
  const el = event.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  const x = (event.clientX - r.left) / r.width
  const y = (event.clientY - r.top) / r.height
  el.style.setProperty('--mouse-x', `${x * 100}%`)
  el.style.setProperty('--mouse-y', `${y * 100}%`)
  el.style.setProperty('--tilt-x', `${(0.5 - y) * maxTilt}deg`)
  el.style.setProperty('--tilt-y', `${(x - 0.5) * maxTilt}deg`)
}
export function resetPointer(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement
  el.style.setProperty('--tilt-x', '0deg')
  el.style.setProperty('--tilt-y', '0deg')
}
