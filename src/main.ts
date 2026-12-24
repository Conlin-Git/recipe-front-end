import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { installLively } from './design-system/lively'
import { installSeason } from './design-system/season'
import { installSoundUnlock } from './design-system/sound'
import { theme } from './design-system/theme'
import { installTouchGuard } from './design-system/touchGuard'
import { installWeChat } from './design-system/wechat'
import { router } from './router'
import './style.css'

/** 首屏「一笔成桌」的进度，画法和收尾都在 index.html 里 */
const boot = (window as { __boot?: (progress: number) => void }).__boot
boot?.(0.8)
installLively()
installSeason(theme)
installSoundUnlock()
installTouchGuard()
installWeChat()
const app = createApp(App).use(createPinia()).use(router)
// 等首个路由（含登录守卫）就绪再挂载：导航滑块直接出现在正确位置，也不会闪一下首页
void router.isReady().catch(() => {}).then(() => { app.mount('#app'); boot?.(1) })
