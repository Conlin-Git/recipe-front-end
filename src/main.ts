import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { installSeason } from './design-system/season'
import { installSoundUnlock } from './design-system/sound'
import { theme } from './design-system/theme'
import { installTouchGuard } from './design-system/touchGuard'
import { router } from './router'
import './style.css'

installSeason(theme)
installSoundUnlock()
installTouchGuard()
const app = createApp(App).use(createPinia()).use(router)
// 等首个路由（含登录守卫）就绪再挂载：导航滑块直接出现在正确位置，也不会闪一下首页
void router.isReady().catch(() => {}).then(() => app.mount('#app'))
