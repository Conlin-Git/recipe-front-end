/**
 * 棋盘镜头：通过 PanZoom 暴露的 zoomAt 缩放、平移，再给内容补一段反向动画，画面就从旧视野平滑滑到新视野。
 * 棋盘每长大一圈，画布尺寸都会变；玩家自己缩放过以后，只在新块跑出视野时才轻轻挪一下。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { reducedMotion } from '../../design-system/motion'

export const CELL = 100
export interface World { x0: number; y0: number; cols: number; rows: number }
interface Zoomer { zoomAt: (x: number, y: number, factor: number) => void }
interface Shot { left: number; top: number; px: number; world: World }
interface Goal { x: number; y: number; px: number; center: boolean }

/** 平移靠一放一缩实现，这是中间那一下的倍数；maxScale 要给它留出余量 */
const NUDGE = 1.25
const COMFORT = 44

export function useCamera(zoomer: Ref<Zoomer | null>, land: Ref<HTMLElement | null>, world: () => World) {
  const view = ref({ w: 0, h: 0 })
  const box = () => land.value?.closest('.pz') ?? null
  const fitOf = (w: World) => Math.max(0.05, Math.min((view.value.w - 16) / (w.cols * CELL), (view.value.h - 16) / (w.rows * CELL))) * CELL
  /** 我们自己最后一次设定的放大倍数；和现在对不上，说明玩家自己缩放过。用倍数而不是格宽，棋盘长大时才不会误判 */
  let set = 0
  let observer: ResizeObserver | null = null, alive = true

  /** live：连同正在播的动画一起量，接着往下滑时不会跳一下 */
  function shoot(w: World, live = false): Shot | null {
    const outer = box(), stage = live ? land.value : land.value?.parentElement
    if (!outer || !stage) return null
    const a = outer.getBoundingClientRect(), b = stage.getBoundingClientRect()
    return b.width ? { left: b.left - a.left, top: b.top - a.top, px: b.width / w.cols, world: w } : null
  }
  /** 从旧视野滑到新视野：以同一块地为准，算出反向的位移和缩放 */
  function glide(from: Shot | null) {
    const to = shoot(world()), el = land.value
    if (!from || !to || !el || document.hidden || reducedMotion()) return
    const k = to.px / CELL, ratio = from.px / to.px
    const q = { x: -to.world.x0 * CELL, y: -to.world.y0 * CELL }
    const a = { x: from.left - from.world.x0 * from.px, y: from.top - from.world.y0 * from.px }, b = { x: to.left - to.world.x0 * to.px, y: to.top - to.world.y0 * to.px }
    const dx = (a.x - b.x) / k + q.x * (1 - ratio), dy = (a.y - b.y) / k + q.y * (1 - ratio)
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1 && Math.abs(ratio - 1) < 0.005) return
    el.getAnimations().forEach((x) => { if (x.id === 'camera') x.cancel() })
    el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${ratio})` }, { transform: 'none' }], { id: 'camera', duration: 380, easing: 'cubic-bezier(.3,.8,.3,1)' })
  }
  function pan(dx: number, dy: number) {
    const cx = view.value.w / 2, cy = view.value.h / 2, k = 1 - 1 / NUDGE
    zoomer.value?.zoomAt(cx, cy, NUDGE)
    zoomer.value?.zoomAt(cx + dx / k, cy + dy / k, 1 / NUDGE)
  }
  async function apply(goal: Goal) {
    const now = shoot(world())
    if (!now || !zoomer.value) return
    const cx = view.value.w / 2, cy = view.value.h / 2
    const fit = fitOf(world()), px = Math.max(goal.px, fit), whole = px <= fit * 1.01
    // 整张棋盘都看得见时就摆正
    const aim = whole ? { x: world().x0 + (world().cols - 1) / 2, y: world().y0 + (world().rows - 1) / 2 } : goal
    if (Math.abs(px / now.px - 1) > 0.005) { zoomer.value.zoomAt(cx, cy, px / now.px); await nextTick() }
    const shot = shoot(world())
    if (!shot) return
    set = shot.px / fit
    const x = shot.left + (aim.x - shot.world.x0 + 0.5) * shot.px, y = shot.top + (aim.y - shot.world.y0 + 0.5) * shot.px
    let dx = cx - x, dy = cy - y
    if (!goal.center && !whole) {
      // 只挪到刚好舒服看见：离边至少留一格
      const room = (size: number) => Math.max(0, size / 2 - shot.px * 1.4)
      dx = Math.sign(dx) * Math.max(0, Math.abs(dx) - room(view.value.w))
      dy = Math.sign(dy) * Math.max(0, Math.abs(dy) - room(view.value.h))
    }
    if (Math.abs(dx) + Math.abs(dy) > 1) { pan(dx, dy); await nextTick() }
  }
  let chain = Promise.resolve()
  let origin: Shot | null = null, waiting = 0
  /** 挪镜头。连续几次请求排着队做，最后只播一段动画 */
  function move(goal: (shot: Shot) => Goal | null) {
    origin ??= shoot(world(), true)
    waiting++
    chain = chain.then(async () => {
      await nextTick()
      waiting--
      if (!alive || !view.value.w) { origin = null; return }
      const now = shoot(world()), to = now && goal(now)
      if (to) await apply(to)
      if (!waiting) { const from = origin; origin = null; glide(from) }
    })
  }

  /** 凑近之前的格宽；0 表示当时是自动视野，回去时重新算 */
  let saved: number | null = null
  const own = (shot: Shot) => !set || Math.abs(shot.px / fitOf(shot.world) / set - 1) < 0.02
  const follow = (at: { x: number; y: number }) => move((shot) => {
    const keep = saved ?? (own(shot) ? 0 : shot.px), px = keep || Math.max(COMFORT, fitOf(shot.world))
    saved = null
    return { ...at, px, center: false }
  })
  /** 退到能看见整张棋盘 */
  const whole = () => move(() => { saved = null; return { x: 0, y: 0, px: 0, center: true } })
  /** 预放时保证看得清 */
  const near = (x: number, y: number) => move((shot) => ({ x, y, px: shot.px < 56 ? 74 : shot.px, center: false }))
  /** 选米宝位置时凑近看，之后再退回来 */
  const close = (x: number, y: number) => move((shot) => {
    const px = Math.max(shot.px, Math.min(250, Math.max(168, Math.min(view.value.w, view.value.h) * 0.88)))
    saved ??= own(shot) ? 0 : shot.px
    return { x, y, px, center: true }
  })

  // 画布变大之前先记下旧视野，渲染后再补动画
  watch(world, (_, old) => { if (old) origin ??= shoot(old, true) }, { flush: 'pre' })
  onMounted(() => {
    observer = new ResizeObserver(([e]) => { view.value = { w: e!.contentRect.width, h: e!.contentRect.height } })
    const el = box()
    if (el) observer.observe(el)
  })
  onBeforeUnmount(() => { alive = false; observer?.disconnect() })
  return { view, fitOf, follow, whole, near, close, NUDGE }
}
