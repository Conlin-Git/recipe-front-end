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
  const colors = document.documentElement.dataset.feast === undefined ? ['#d94a2b', '#e66487', '#f6d365', '#2d7353', '#2d6699'] : ['#d43c22', '#f6d365', '#c4821a', '#ef6a46']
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

const catching = new WeakSet<Element>()
/** 落点「接住」飞来的东西：轻弹一下。叠加在元素原有的 transform 上，不会冲掉选中抬起等状态。 */
function catchBounce(target: Element) {
  // 几枚金币接连落进同一处时只弹一次，免得越叠越大
  if (!target.isConnected || document.hidden || catching.has(target)) return
  const { width, height } = target.getBoundingClientRect()
  // 整块面板当落点时按像素封顶，不然 7% 会晃得很厉害
  const grown = `scale(${1 + Math.min(0.07, 12 / Math.max(width, height, 1))})`
  let around = (scale: string) => scale
  if (target instanceof SVGGraphicsElement && target.ownerSVGElement) {
    // SVG 内部元素默认绕画布原点缩放，换算成绕自己的中心
    const box = target.getBBox(), x = box.x + box.width / 2, y = box.y + box.height / 2
    around = (scale) => `translate(${x}px,${y}px) ${scale} translate(${-x}px,${-y}px)`
  }
  catching.add(target)
  const done = () => { catching.delete(target) }
  target.animate([{ transform: around('scale(1)') }, { transform: around(grown) }, { transform: around('scale(1)') }], { duration: 220, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', composite: 'add' }).finished.then(done, done)
}

/**
 * 让一个元素的副本从 A 飞到 B（筹码、金币、卡牌），落地时目标轻弹一下接住。
 * 用 WAAPI 跑在合成线程，不触发布局；目标不在屏幕内时自动跳过。返回的 Promise 在落地时完成，不等回弹。
 * catcher：落点只是个小图标时，改由外面的容器（钱包、筹码条）来弹。
 */
export function flyTo(source: Element | null, target: Element | null, options: { duration?: number; arc?: number; content?: string; catcher?: Element | null } = {}) {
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
    // 副本挂到 body 后离开了原来的容器，cqw / em 字号会变，先按原样锁住
    fontSize: getComputedStyle(source).fontSize,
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
  return animation.finished.then(() => { ghost.remove(); catchBounce(options.catcher ?? target) }, () => ghost.remove())
}

/** 卡片光晕与 3D 微倾：写 CSS 变量，不触发 Vue 更新。只在有精确指针的设备上启用。移动期间挂 .tilting 紧跟光标，离开后弹性回正。 */
export function trackPointer(event: PointerEvent, maxTilt = 4.5) {
  if (event.pointerType !== 'mouse') return
  const el = event.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  const x = (event.clientX - r.left) / r.width
  const y = (event.clientY - r.top) / r.height
  el.classList.add('tilting')
  el.style.setProperty('--mouse-x', `${x * 100}%`)
  el.style.setProperty('--mouse-y', `${y * 100}%`)
  el.style.setProperty('--tilt-x', `${(0.5 - y) * maxTilt}deg`)
  el.style.setProperty('--tilt-y', `${(x - 0.5) * maxTilt}deg`)
}
export function resetPointer(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement
  el.classList.remove('tilting')
  el.style.setProperty('--tilt-x', '0deg')
  el.style.setProperty('--tilt-y', '0deg')
}
