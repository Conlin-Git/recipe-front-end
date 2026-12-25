/**
 * 页面代码预加载：手指按下链接、首页空闲时就先把目标页的代码下载好，真正跳转时直接用。
 *
 * 只下载代码，不走路由守卫，没登录也不会弹登录框。失败了不出声，跳转时由 router/index.ts 换新页面兜底。
 */
import { ref } from 'vue'
import type { RouteLocationNormalized, RouteRecordRaw, Router } from 'vue-router'

type Load<T = unknown> = () => Promise<T>
let router: Router | undefined
export const usePrefetch = (r: Router) => { router = r }

/** 上次没下载成功的。浏览器和打包器都会记住这次失败，同一个页面里再试也不会重新下载，还可能丢了样式 */
const broken = new Set<unknown>()
const shared = new WeakSet<object>()

/**
 * 让预加载和真正的跳转共用同一次下载。
 * 各下各的话，跳转不知道预加载的样式还没到，会先闪一下没有样式的页面。
 */
export function shareLoad<T>(load: Load<T>): Load<T> {
  let pending: Promise<T> | undefined
  const once = () => (pending ??= load().then(
    (page) => { broken.delete(once); return page },
    (error) => { pending = undefined; broken.add(once); throw error },
  ))
  shared.add(once)
  return once
}
export function shareRoutes(routes: RouteRecordRaw[]) {
  for (const route of routes) if (typeof route.component === 'function') route.component = shareLoad(route.component as Load) as typeof route.component
  return routes
}
const loadsOf = (to: { matched: RouteLocationNormalized['matched'] }) => to.matched.flatMap((record) => Object.values(record.components ?? {})).filter((c): c is Load & typeof c => shared.has(c as object))

/** 规则或界面没下载成功的游戏。它们不是路由页面，由下载的人登记；不换新页面再取，会漏掉样式，棋盘整个是散的 */
export const brokenGames = new Set<string>()

/** 这个页面的代码之前没下载成功，得换一个新页面才能重来 */
export const prefetchFailed = (to: Pick<RouteLocationNormalized, 'matched' | 'name' | 'params'>) => loadsOf(to).some((load) => broken.has(load)) || (to.name === 'game' && brokenGames.has(String(to.params.kind)))

/** 提前下载某个站内地址的页面代码。用按钮跳转的地方在 pointerdown 里调用；重复调用不会重复下载 */
export async function prefetch(path: string): Promise<void> {
  if (!router) return
  const to = router.resolve(path)
  if (to.name === 'not-found') return
  await Promise.all(loadsOf(to).filter((load) => !broken.has(load)).map((load) => load().catch(() => {})))
}
/** 按下的是站内链接就预加载它 */
export function prefetchLink(target: EventTarget | null) {
  const link = (target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]')
  if (link && link.origin === location.origin && !link.target && !link.hasAttribute('download')) void prefetch(link.pathname + link.search)
}

/** 打开网站的第一页就没取到，正文里还什么都没有 */
export const stranded = ref(false)

/** 封面正飞向开局页时，转场要等它的落点画出来。由 design-system/coverFlight.ts 登记：没进过开桌页就没有封面在飞，首屏不带那段代码 */
export const landing: { wait?: (kind: unknown) => Promise<void> | undefined } = {}

const START_MS = 1500
const idle = (run: () => void) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(run); else setTimeout(run, 300) }
let warming = false
/** 页面闲下来以后逐个下载，前一个完了才下一个，不和当前页抢网速。省流量模式、慢速网络、断网时不做；wanted 变成 false 就停 */
export function warmUp(tasks: Load[], wanted: () => boolean) {
  const net = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (warming || net?.saveData || /2g$/.test(net?.effectiveType ?? '')) return
  warming = true
  const queue = [...tasks]
  const next = () => {
    if (!queue.length || !wanted() || !navigator.onLine) { warming = false; return }
    idle(() => { if (wanted()) void queue.shift()!().catch(() => {}).then(next); else warming = false })
  }
  setTimeout(next, START_MS)
}
