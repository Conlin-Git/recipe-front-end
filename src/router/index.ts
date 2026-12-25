import { nextTick } from 'vue'
import { createRouter, createWebHistory, START_LOCATION, type RouteRecordRaw } from 'vue-router'
import { reducedMotion } from '../design-system/motion'
import { useAuthStore } from '../stores/auth'
import { isTokenUnexpired } from '../utils/jwt'
import { askReload } from '../games/core/away'
import { stashDraft, useUiStore } from '../stores/ui'
import { closeOnBack, letPass } from './back'
import { landing, prefetchFailed, shareRoutes, stranded, usePrefetch } from './prefetch'
import { renewWorker } from './renew'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** 需要登录；room 表示带有效房间码的邀请链接可以游客身份进入 */
    auth?: boolean | 'room'
    /** 页面自己管理滚动，占满导航栏以下的全部高度 */
    fill?: boolean
  }
}

const routes: RouteRecordRaw[] = shareRoutes([
  { path: '/', name: 'home', component: () => import('../views/home/HomeView.vue'), meta: { title: '' } },
  { path: '/kitchen', name: 'kitchen', component: () => import('../views/kitchen/KitchenHub.vue'), meta: { title: '厨房', auth: true } },
  { path: '/study', name: 'study', component: () => import('../views/study/StudyHub.vue'), meta: { title: '书房', auth: true } },
  { path: '/chat/:id(\\d+)?', name: 'chat', component: () => import('../views/chat/ChatView.vue'), meta: { title: '桌灵助手', auth: true, fill: true } },

  { path: '/gaokao', name: 'gaokao', component: () => import('../views/gaokao/GaokaoGuidePage.vue'), meta: { title: '高考志愿工作台', auth: true } },
  { path: '/gaokao/result', name: 'gaokao-result', component: () => import('../views/gaokao/GaokaoResultPage.vue'), meta: { title: '志愿参考结果', auth: true } },
  { path: '/gaokao/catalog', name: 'gaokao-catalog', component: () => import('../views/gaokao/GaokaoCatalogPage.vue'), meta: { title: '院校总表', auth: true } },
  { path: '/gaokao/convert', name: 'gaokao-convert', component: () => import('../views/gaokao/GaokaoConvertPage.vue'), meta: { title: '分数位次换算', auth: true } },
  { path: '/gaokao/volunteer', name: 'gaokao-volunteer', component: () => import('../views/gaokao/GaokaoVolunteerPage.vue'), meta: { title: '志愿草稿表', auth: true } },
  { path: '/gaokao/compare', name: 'gaokao-compare', component: () => import('../views/gaokao/GaokaoComparePage.vue'), meta: { title: '院校对比', auth: true } },
  { path: '/gaokao/school/:code', name: 'gaokao-school', component: () => import('../views/gaokao/GaokaoSchoolPage.vue'), meta: { title: '院校详情', auth: true } },

  { path: '/games', name: 'games', component: () => import('../views/games/GamesHall.vue'), meta: { title: '开桌', auth: true } },
  { path: '/games/:kind', name: 'game', component: () => import('../views/games/GamePage.vue'), meta: { title: '游戏', auth: 'room', fill: true } },

  // 原来的「生活」页拆进厨房和开桌，旧链接照样能用
  { path: '/life', redirect: '/kitchen' },
  { path: '/life/typing', redirect: (to) => ({ path: '/games/typing', query: to.query }) },
  { path: '/life/zine/:issue?', name: 'zine', component: () => import('../views/kitchen/MonthlyZine.vue'), meta: { title: '亲友手账刊', auth: true } },
  { path: '/life/fridge', name: 'fridge', component: () => import('../views/life/FridgePage.vue'), meta: { title: '冰箱清道夫', auth: true } },
  { path: '/life/wordle', name: 'wordle', component: () => import('../views/life/RecipeWordlePage.vue'), meta: { title: '猜猜这道菜', auth: true } },
  { path: '/life/wall', name: 'wall', component: () => import('../views/life/WallPage.vue'), meta: { title: '亲友手账本', auth: true } },
  { path: '/life/checkins', name: 'checkins', component: () => import('../views/life/CheckinPage.vue'), meta: { title: '美食打卡', auth: true } },
  { path: '/life/ambience', name: 'ambience', component: () => import('../views/life/AmbiencePage.vue'), meta: { title: '白噪音调音台', auth: true } },
  { path: '/life/beat', name: 'beat', component: () => import('../views/life/BeatPage.vue'), meta: { title: '8-bit 节拍器', auth: true } },
  { path: '/life/pixel', name: 'pixel', component: () => import('../views/life/PixelPage.vue'), meta: { title: '像素画板', auth: true } },

  // 分享出去的菜谱，不用登录
  { path: '/recipe/:id(\\d+)', name: 'recipe', component: () => import('../views/recipe/RecipePage.vue'), meta: { title: '菜谱' } },

  { path: '/me', name: 'me', component: () => import('../views/me/MePage.vue'), meta: { title: '我的', auth: true } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFound.vue'), meta: { title: '页面不存在' } },
])

closeOnBack(() => router)
export const router = createRouter({ history: createWebHistory(), routes })
// 按「前进」被拦下时，路由会自己悄悄退回原处：那不是人按的返回，刚弹出来的询问不能跟着被关掉
const trail = router.options.history, go = trail.go
trail.go = (delta, trigger) => { if (trigger === false) letPass(true); go(delta, trigger) }
usePrefetch(router)

router.beforeEach((to, from) => {
  const auth = useAuthStore()
  if (!to.meta.auth) return
  // 放了一夜已经到期的，进门之前就先登录：放进去的话第一批数据全取不到，登回来页面还是空的
  if (auth.token && auth.timely && !isTokenUnexpired(auth.token)) auth.expire(auth.token, auth.sessionVersion)
  if (auth.isLoggedIn) return
  // 朋友发来的邀请链接：允许先看到邀请页，再选择登录或填昵称加入
  if (to.meta.auth === 'room' && typeof to.query.room === 'string' && to.query.room) return
  useUiStore().requireLogin(to.fullPath)
  return from === START_LOCATION ? { name: 'home', replace: true } : false
})
// 预加载时没下载成功的页面：原地再试只会得到同一个失败，直接用新页面打开
router.beforeEach((to) => { if (prefetchFailed(to) && reopen(to.fullPath)) return false })

/** 路由切换走原生 View Transitions；不支持或偏好减弱动效时直接切换。 */
let finishTransition: (() => void) | null = null
router.beforeResolve((to, from) => {
  if (from === START_LOCATION || to.path === from.path || !document.startViewTransition || document.hidden || reducedMotion()) return
  return new Promise<void>((resolve) => {
    const settled = new Promise<void>((done) => { finishTransition = done })
    const transition = document.startViewTransition(async () => {
      resolve()
      await settled
      await nextTick()
      await landing.wait?.(to.params.kind)
    })
    // 快速连点会跳过上一段转场，这不是错误
    transition.ready.catch(() => {})
    transition.finished.catch(() => {})
  })
})
/** 页面都在 #main 里滚动，浏览器不会替它复位：新页面从顶部开始，后退时回到离开的位置。 */
const scrolls = new Map<number, number>()
const scroller = () => document.getElementById('main')
const entry = () => Number(history.state?.position ?? 0)
let at = entry()
let popped = false
router.options.history.listen(() => { popped = true })
router.beforeResolve(() => { scrolls.set(at, scroller()?.scrollTop ?? 0) })
router.afterEach((to, from, failure) => {
  finishTransition?.()
  finishTransition = null
  const back = popped
  popped = false
  if (failure) return
  at = entry()
  if (to.path !== from.path) {
    const top = back ? scrolls.get(at) ?? 0 : 0
    scroller()?.scrollTo({ top: 0, behavior: 'instant' })
    if (top) void nextTick(() => scroller()?.scrollTo({ top, behavior: 'instant' }))
  }
  // 只改查询参数时（同步房间码、筛选条件）保留页面自己设置的标题
  if (to.path === from.path && from !== START_LOCATION) return
  document.title = to.meta.title ? `${to.meta.title} · 方桌` : '方桌'
})

/** 发版后旧页面引用的 chunk 已不存在：整页刷新一次拿新版本，避免白屏。 */
const RELOAD_KEY = 'afu_chunk_reload'
router.onError((error, to, from) => {
  finishTransition?.()
  finishTransition = null
  const stale = /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(String(error))
  // 打开网站的第一页就没取到，重开也试过了：留一页说明，不然是一片空白
  if (!(stale && reopen(to.fullPath)) && from === START_LOCATION) stranded.value = true
})
/** 返回是否真的会重新打开；有一桌还留着时先问，也算处理过了 */
function reopen(path: string, asked = false): boolean {
  // 整页重开会断开牌桌和语音：不自作主张
  if (askReload.value && !asked) { askReload.value(() => reopen(path, true)); return true }
  try {
    if (sessionStorage.getItem(RELOAD_KEY) === path) return false
    sessionStorage.setItem(RELOAD_KEY, path)
  } catch { return false /* 记不住是否刷新过，宁可不刷，避免反复刷新 */ }
  stashDraft(useUiStore().draft)
  // 离线缓存里的首页可能还是旧版：先换上新版再刷新，否则刷完还是引用不存在的代码块
  void Promise.race([renewWorker().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]).then(() => location.assign(path))
  return true
}
router.isReady().then(() => sessionStorage.removeItem(RELOAD_KEY)).catch(() => {})
