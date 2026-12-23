import { nextTick } from 'vue'
import { createRouter, createWebHistory, START_LOCATION, type RouteRecordRaw } from 'vue-router'
import { reducedMotion } from '../design-system/motion'
import { useAuthStore } from '../stores/auth'
import { useUiStore } from '../stores/ui'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** 需要登录；room 表示带有效房间码的邀请链接可以游客身份进入 */
    auth?: boolean | 'room'
    /** 页面自己管理滚动，占满导航栏以下的全部高度 */
    fill?: boolean
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('../views/home/HomeView.vue'), meta: { title: '' } },
  { path: '/chat/:id(\\d+)?', name: 'chat', component: () => import('../views/chat/ChatView.vue'), meta: { title: '对话', auth: true, fill: true } },

  { path: '/gaokao', name: 'gaokao', component: () => import('../views/gaokao/GaokaoGuidePage.vue'), meta: { title: '高考志愿工作台', auth: true } },
  { path: '/gaokao/result', name: 'gaokao-result', component: () => import('../views/gaokao/GaokaoResultPage.vue'), meta: { title: '志愿参考结果', auth: true } },
  { path: '/gaokao/catalog', name: 'gaokao-catalog', component: () => import('../views/gaokao/GaokaoCatalogPage.vue'), meta: { title: '院校总表', auth: true } },
  { path: '/gaokao/convert', name: 'gaokao-convert', component: () => import('../views/gaokao/GaokaoConvertPage.vue'), meta: { title: '分数位次换算', auth: true } },
  { path: '/gaokao/volunteer', name: 'gaokao-volunteer', component: () => import('../views/gaokao/GaokaoVolunteerPage.vue'), meta: { title: '志愿草稿表', auth: true } },
  { path: '/gaokao/compare', name: 'gaokao-compare', component: () => import('../views/gaokao/GaokaoComparePage.vue'), meta: { title: '院校对比', auth: true } },
  { path: '/gaokao/school/:code', name: 'gaokao-school', component: () => import('../views/gaokao/GaokaoSchoolPage.vue'), meta: { title: '院校详情', auth: true } },

  { path: '/games', name: 'games', component: () => import('../views/games/GamesHall.vue'), meta: { title: '游戏大厅', auth: true } },
  { path: '/games/:kind', name: 'game', component: () => import('../views/games/GamePage.vue'), meta: { title: '游戏', auth: 'room', fill: true } },

  { path: '/life', name: 'life', component: () => import('../views/life/LifeHub.vue'), meta: { title: '生活', auth: true } },
  { path: '/life/fridge', name: 'fridge', component: () => import('../views/life/FridgePage.vue'), meta: { title: '冰箱清道夫', auth: true } },
  { path: '/life/wordle', name: 'wordle', component: () => import('../views/life/RecipeWordlePage.vue'), meta: { title: '猜猜这道菜', auth: true } },
  { path: '/life/wall', name: 'wall', component: () => import('../views/life/WallPage.vue'), meta: { title: '冰箱贴留言墙', auth: true } },
  { path: '/life/ambience', name: 'ambience', component: () => import('../views/life/AmbiencePage.vue'), meta: { title: '白噪音调音台', auth: true } },
  { path: '/life/beat', name: 'beat', component: () => import('../views/life/BeatPage.vue'), meta: { title: '8-bit 节拍器', auth: true } },
  { path: '/life/typing', name: 'typing-solo', component: () => import('../views/life/TypingPage.vue'), meta: { title: '打字竞技场', auth: true } },
  { path: '/life/pixel', name: 'pixel', component: () => import('../views/life/PixelPage.vue'), meta: { title: '像素画板', auth: true } },

  { path: '/me', name: 'me', component: () => import('../views/me/MePage.vue'), meta: { title: '我的', auth: true } },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('../views/NotFound.vue'), meta: { title: '页面不存在' } },
]

export const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach((to, from) => {
  const auth = useAuthStore()
  if (!to.meta.auth || auth.isLoggedIn) return
  // 朋友发来的邀请链接：允许先看到邀请页，再选择登录或填昵称加入
  if (to.meta.auth === 'room' && typeof to.query.room === 'string' && to.query.room) return
  useUiStore().requireLogin(to.fullPath)
  return from === START_LOCATION ? { name: 'home', replace: true } : false
})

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
    })
    // 快速连点会跳过上一段转场，这不是错误
    transition.ready.catch(() => {})
    transition.finished.catch(() => {})
  })
})
router.afterEach((to, from) => {
  finishTransition?.()
  finishTransition = null
  // 只改查询参数时（同步房间码、筛选条件）保留页面自己设置的标题
  if (to.path === from.path && from !== START_LOCATION) return
  document.title = to.meta.title ? `${to.meta.title} · 阿福` : '阿福'
})

/** 发版后旧页面引用的 chunk 已不存在：整页刷新一次拿新版本，避免白屏。 */
const RELOAD_KEY = 'afu_chunk_reload'
router.onError((error, to) => {
  finishTransition?.()
  finishTransition = null
  const stale = /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(String(error))
  if (!stale) return
  if (sessionStorage.getItem(RELOAD_KEY) === to.fullPath) return
  sessionStorage.setItem(RELOAD_KEY, to.fullPath)
  location.assign(to.fullPath)
})
router.isReady().then(() => sessionStorage.removeItem(RELOAD_KEY)).catch(() => {})
