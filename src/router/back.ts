/**
 * 开着弹窗时按返回键：先关最上面那层，人留在原来的页面。
 *
 * 不走路由守卫：对局页的离开询问挂在页面自己的守卫上，比全局守卫先问，等轮到全局这里，询问已经弹出来了。
 * 所以赶在路由之前接住这次返回，让浏览器退回原处，路由从头到尾不知道有这么一回。
 */
import type { Router } from 'vue-router'
import { layers, type Layer } from '../design-system/rest'

/** 我们自己要退的那一下（离开面板里已经选好了），不拦 */
let passing = false
export const letPass = (on: boolean) => { passing = on }

/** 要在创建路由之前调用：同一个事件，先登记的先收到 */
export function closeOnBack(router: () => Router) {
  let closing: (() => void) | undefined, fallback: ReturnType<typeof setTimeout> | undefined
  /** 叫它关过一次、还开着的：再按就放行，不把人困在这一页 */
  const asked = new WeakSet<Layer>()
  const shut = () => { clearTimeout(fallback); const run = closing; closing = undefined; run?.() }
  addEventListener('popstate', (event) => {
    // 路由还没收到这次返回，它记着的就是退之前的位置
    const here = Number(router().options.history.state.position), to = Number(event.state?.position)
    // 退回原处了。等位置对上了再关：关弹窗可能接着换页，早一步会写错那条历史
    if (to === here) { event.stopImmediatePropagation(); shut(); return }
    const own = passing, top = layers.at(-1), close = top?.()
    passing = false
    // 前进键照常；认不出位置的不碰
    if (own || !(to < here) || !close || asked.has(top!)) return
    event.stopImmediatePropagation()
    asked.add(top!)
    closing = close
    fallback = setTimeout(shut, 400)
    history.go(here - to)
  }, true)
}
