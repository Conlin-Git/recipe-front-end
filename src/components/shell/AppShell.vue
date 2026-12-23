<script setup lang="ts">
import { Gamepad2, GraduationCap, House, MessageCircle, Moon, Search, Sprout, Sun, Volume2, VolumeX } from 'lucide-vue-next'
import { motion } from 'motion-v'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { getMe } from '../../api/user'
import { toast } from '../../composables/useToast'
import { slideSpring, spring } from '../../design-system/motion'
import { play, soundOn } from '../../design-system/sound'
import { theme, toggleTheme } from '../../design-system/theme'
import { useAuthStore } from '../../stores/auth'
import { useChatStore } from '../../stores/chat'
import { useFeatureResults } from '../../stores/featureResults'
import { useUiStore } from '../../stores/ui'
import UserAvatar from '../common/UserAvatar.vue'
import UiButton from '../ui/UiButton.vue'
import BrandMark from './BrandMark.vue'

const AuthDialog = defineAsyncComponent(() => import('../auth/AuthDialog.vue'))
const SettingsDialog = defineAsyncComponent(() => import('../settings/SettingsDialog.vue'))
const AboutDialog = defineAsyncComponent(() => import('../common/AboutDialog.vue'))
const CommandPalette = defineAsyncComponent(() => import('./CommandPalette.vue'))

const nav = [
  { to: '/', label: '首页', short: '首页', icon: House, match: (p: string) => p === '/' },
  { to: '/chat', label: 'AI 助手', short: '助手', icon: MessageCircle, match: (p: string) => p.startsWith('/chat') },
  { to: '/gaokao', label: '高考志愿', short: '高考', icon: GraduationCap, match: (p: string) => p.startsWith('/gaokao') },
  { to: '/games', label: '游戏厅', short: '游戏', icon: Gamepad2, match: (p: string) => p.startsWith('/games') },
  { to: '/life', label: '生活', short: '生活', icon: Sprout, match: (p: string) => p.startsWith('/life') },
]
const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const chat = useChatStore()
const reports = useFeatureResults()
const active = computed(() => nav.find((item) => item.match(route.path))?.to)
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)

// 换账号或退出时清空上一位用户的数据，避免串号
watch(() => auth.token, (token) => {
  chat.$reset()
  reports.clear()
  if (!token && route.meta.auth === true) void router.replace('/')
}, { flush: 'sync' })

/** 刷新页面时 token 还在但资料为空：补拉一次。401 时 request 会清理登录态。 */
async function restoreUser() {
  const { token } = auth
  if (!token || auth.user) return
  try {
    const user = await getMe()
    if (auth.token === token) auth.setUser(user)
  } catch { /* 网络异常不影响浏览，下次进入页面再试 */ }
}

function onLoggedIn() {
  const target = ui.redirect
  ui.redirect = ''
  ui.authOpen = false
  if (target) void router.push(target)
}
function closeAuth() { ui.authOpen = false; ui.redirect = '' }
function flipSound() { soundOn.value = !soundOn.value; if (soundOn.value) play('toggle', true); toast.success(soundOn.value ? '触感微音效已开启' : '已静音') }
function flipTheme() { toggleTheme(); play('slide'); toast.success(theme.value === 'dark' ? '已切换至深空暗黑模式' : '已切换至柔和浅色模式') }

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    ui.commandOpen = !ui.commandOpen
  }
}
/** 全站按钮与链接统一的轻嗒声；自带音效的控件用 data-silent 关闭。 */
function onTap(event: PointerEvent) {
  const el = (event.target as Element | null)?.closest?.('button, a, [role="button"], [role="switch"], summary')
  if (el && !el.closest('[data-silent]') && !(el as HTMLButtonElement).disabled) play('tap')
}
onMounted(() => { void restoreUser(); addEventListener('keydown', onKeydown); addEventListener('pointerdown', onTap, { passive: true }) })
onBeforeUnmount(() => { removeEventListener('keydown', onKeydown); removeEventListener('pointerdown', onTap) })
</script>

<template>
  <div class="shell" :class="{ immersive: ui.immersive }">
    <a class="skip" href="#main">跳到正文</a>
    <header class="topbar">
      <RouterLink to="/" class="brand press" aria-label="阿福空间首页"><BrandMark /><strong>阿福空间</strong></RouterLink>
      <nav class="tabs" aria-label="主导航">
        <RouterLink v-for="item in nav" :key="item.to" :to="item.to" :aria-current="active === item.to ? 'page' : undefined">
          <motion.span v-if="active === item.to" class="thumb" layout-id="nav-thumb" :transition="slideSpring" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <div class="tools">
        <button class="command" type="button" aria-label="快速跳转" @click="ui.commandOpen = true"><span>快速跳转</span><kbd>{{ isMac ? '⌘K' : 'Ctrl K' }}</kbd></button>
        <button class="square search" type="button" aria-label="快速跳转" @click="ui.commandOpen = true"><Search :size="16" /></button>
        <button class="square" type="button" data-silent :aria-label="soundOn ? '关闭音效' : '开启音效'" :aria-pressed="soundOn" @click="flipSound">
          <Volume2 v-if="soundOn" :size="16" /><VolumeX v-else :size="16" />
        </button>
        <button class="square" type="button" data-silent :aria-label="theme === 'dark' ? '切换到浅色' : '切换到深色'" @click="flipTheme">
          <Transition name="spin-swap" mode="out-in"><Sun v-if="theme === 'dark'" :size="16" /><Moon v-else :size="16" /></Transition>
        </button>
        <RouterLink v-if="auth.isLoggedIn" to="/me" class="me press" aria-label="个人中心">
          <UserAvatar role="user" :avatar-url="auth.user?.avatar_url" :size="32" />
        </RouterLink>
        <UiButton v-else size="sm" variant="primary" @click="ui.requireLogin()">登录</UiButton>
      </div>
    </header>

    <main id="main" class="main" :class="{ fill: route.meta.fill }">
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="['GaokaoGuidePage', 'GaokaoResultPage', 'GaokaoCatalogPage']" :max="3">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </main>

    <nav v-if="!ui.immersive" class="tabbar" aria-label="主导航">
      <RouterLink v-for="item in nav" :key="item.to" :to="item.to" :aria-current="active === item.to ? 'page' : undefined">
        <span class="glyph">
          <motion.span v-if="active === item.to" class="thumb" layout-id="tab-thumb" :transition="spring" />
          <component :is="item.icon" :size="21" :stroke-width="active === item.to ? 2.3 : 1.9" />
        </span>
        <span>{{ item.short }}</span>
      </RouterLink>
    </nav>

    <AuthDialog v-if="ui.authOpen" :open="ui.authOpen" @close="closeAuth" @success="onLoggedIn" />
    <SettingsDialog :open="ui.settingsOpen" @close="ui.settingsOpen = false" @about="ui.aboutOpen = true" />
    <AboutDialog :open="ui.aboutOpen" @close="ui.aboutOpen = false" />
    <CommandPalette v-if="ui.commandOpen" @close="ui.commandOpen = false" />
  </div>
</template>

<style scoped>
/* 顶部极光环境光：固定在外壳上，页面滚动时不跟着走 */
.shell { height: 100%; display: flex; flex-direction: column; background-color: var(--canvas); background-image: radial-gradient(60% 42% at 50% -10%, var(--glow), transparent 70%), radial-gradient(35% 30% at 85% 15%, rgba(6, 182, 212, .08), transparent 70%); transition: background-color .35s var(--ease-out); }
.skip { position: absolute; z-index: 200; left: 12px; top: -60px; padding: 8px 14px; border-radius: 10px; background: var(--text-h); color: var(--surface); }
.skip:focus { top: 8px; }
.topbar { --gutter: max(16px, (100% - 1120px) / 2); position: relative; z-index: 40; flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: var(--nav-h); padding: 0 max(var(--gutter), env(safe-area-inset-right)) 0 max(var(--gutter), env(safe-area-inset-left)); margin-bottom: calc(-1 * var(--nav-h)); background: var(--glass); backdrop-filter: saturate(1.6) blur(20px); border-bottom: 1px solid var(--border); view-transition-name: topbar; }
.brand { justify-self: start; display: inline-flex; align-items: center; gap: 10px; color: var(--text-h); text-decoration: none; }
.brand strong { font-size: 15px; font-weight: 650; letter-spacing: -.01em; white-space: nowrap; }
.tabs { display: flex; padding: 4px; isolation: isolate; border: 1px solid var(--border); border-radius: 99px; background: var(--surface-2); }
.tabs a { position: relative; display: grid; place-items: center; height: 28px; padding: 0 15px; border-radius: 99px; color: var(--text); font-size: 13px; font-weight: 550; text-decoration: none; white-space: nowrap; transition: color .2s; }
.tabs a:hover, .tabs a[aria-current] { color: var(--text-h); }
.thumb { position: absolute; z-index: -1; inset: 0; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--surface); box-shadow: var(--shadow-1); }
.tools { justify-self: end; display: flex; align-items: center; gap: 8px; }
.command, .square { border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); transition: transform .28s var(--ease-spring), border-color .2s, color .2s; user-select: none; }
.command { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 6px 0 10px; font-size: 12.5px; white-space: nowrap; }
kbd { padding: 2px 6px; border-radius: 5px; background: var(--surface-2); color: var(--text-h); font: 500 11px/1.5 var(--mono); }
.square { flex: none; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; }
.search { display: none; }
@media (hover: hover) { .command:hover, .square:hover { border-color: var(--border-strong); color: var(--text-h); transform: translateY(-1px); } }
.command:active, .square:active { transform: scale(.955); }
.me { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; }
.main { flex: 1; min-height: 0; overflow: hidden auto; padding-top: var(--nav-h); overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.main.fill { overflow: hidden; }
.main.fill > :deep(*) { height: 100%; }
.tabbar { display: none; }
.spin-swap-enter-active, .spin-swap-leave-active { transition: transform .22s var(--ease-out), opacity .18s; }
.spin-swap-enter-from { transform: rotate(-60deg) scale(.6); opacity: 0; }
.spin-swap-leave-to { transform: rotate(60deg) scale(.6); opacity: 0; }
@media (max-width: 960px) { .command { display: none; } .search { display: grid; } .tabs a { padding: 0 12px; } }
@media (max-width: 767px) {
  .topbar { grid-template-columns: 1fr auto; }
  .tabs { display: none; }
  /* 图标看起来仍是 32px，触控范围扩到 44px */
  .square { position: relative; } .square::after { content: ''; position: absolute; inset: -6px -4px; }
  .tabbar { position: relative; z-index: 40; isolation: isolate; flex: none; display: grid; grid-template-columns: repeat(5, 1fr); height: var(--tabbar-h); padding-bottom: env(safe-area-inset-bottom); background: var(--glass); backdrop-filter: saturate(1.6) blur(20px); border-top: 1px solid var(--border); view-transition-name: tabbar; }
  .tabbar a { display: grid; place-content: center; justify-items: center; gap: 1px; color: var(--text); font-size: 11px; font-weight: 550; line-height: 1.3; text-decoration: none; }
  .tabbar a[aria-current] { color: var(--accent); }
  .tabbar a:active .glyph { transform: scale(.86); }
  .glyph { position: relative; display: grid; place-items: center; width: 52px; height: 28px; transition: transform .28s var(--ease-spring); }
  .glyph .thumb { border: 0; background: var(--accent-bg); box-shadow: none; }
  .glyph svg { position: relative; }
}
/* 手机横屏玩大棋盘：顶栏也收窄 */
@media (max-height: 480px) and (orientation: landscape) { .immersive { --nav-h: 40px; } }
</style>
