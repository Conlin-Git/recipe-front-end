<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { getMe } from '../../api/user'
import { syncFound, trackAct } from '../../composables/useAchievements'
import { listenShake, ringBell, ringing, tableBell, useShake } from '../../composables/useDinnerBell'
import { flipSound, flipTheme, nextSeason } from '../../composables/useShellTools'
import { reducedMotion } from '../../design-system/motion'
import { ambient, lively as mood } from '../../design-system/lively'
import { atTable, canRehearse, feast, festival, look, night, warmSeason } from '../../design-system/season'
import { covered } from '../../design-system/rest'
import { awayTable } from '../../games/core/away'
import { play, soundOn, vibrate } from '../../design-system/sound'
import { theme } from '../../design-system/theme'
import { heldPicture, inWeChat } from '../../design-system/wechat'
import { prefetch, prefetchLink, shareLoad, stranded, warmUp } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useChatStore } from '../../stores/chat'
import { useFeatureResults } from '../../stores/featureResults'
import { useUiStore } from '../../stores/ui'
import { mothCall, mothLuck, ornament } from '../desk/deskLife'
import { lazyDesk } from '../desk/lazy'
import MascotFigure from '../mascot/MascotFigure.vue'
import EmptyState from '../ui/EmptyState.vue'
import HandIcon from '../ui/HandIcon.vue'
import SlideThumb from '../ui/SlideThumb.vue'
import UiButton from '../ui/UiButton.vue'
import BrandMark from './BrandMark.vue'
import LampPullCord from './LampPullCord.vue'
import { SPACES, spaceOf } from './spaces'

// 点了才出来的：没下载成就收回打开状态并说一声。自己出现的那几层（旧桌面、窗影、摆件这些）没下载成就不出现，不打扰
const AuthDialog = lazyDesk('登录框', () => import('../auth/AuthDialog.vue'), () => { ui.authOpen = false })
const loadSettings = shareLoad(() => import('../settings/SettingsDialog.vue')), SettingsDialog = lazyDesk('设置', loadSettings, () => { ui.settingsOpen = usedSettings.value = false })
const loadAbout = shareLoad(() => import('../common/AboutDialog.vue')), AboutDialog = lazyDesk('关于', loadAbout, () => { ui.aboutOpen = usedAbout.value = false })
const CommandPalette = lazyDesk('快速跳转', () => import('./CommandPalette.vue'), () => { ui.commandOpen = false })
const TableHourglass = lazyDesk('沙漏', () => import('../table/TableHourglass.vue'), () => { ui.hourglassOpen = false })
const DailyOmikuji = lazyDesk('御神签', () => import('../table/DailyOmikuji.vue'), () => { ui.omikujiOpen = false })
const QuickDecider = lazyDesk('骰子', () => import('../table/QuickDecider.vue'), () => { ui.deciderOpen = false })
const HoldToSave = lazyDesk('图片', () => import('../common/HoldToSave.vue'), () => { heldPicture.value = null })
const VinylPlayer = defineAsyncComponent(() => import('../table/VinylPlayer.vue'))
const AgedTable = defineAsyncComponent(() => import('./AgedTable.vue'))
const WindowLight = defineAsyncComponent(() => import('./WindowLight.vue'))
/** 暂时离开的那桌、刷新后还没打完的那桌，都由它带回去 */
const ReturnToken = defineAsyncComponent(() => import('../games/ReturnToken.vue'))
const DrawerPull = defineAsyncComponent(() => import('../table/DrawerPull.vue'))
// 桌面上的小动静：四季粒子、茶印、摆件、飞蛾、敲桌子。都等页面闲下来才下载，首屏不等它们
const SeasonCanvas = defineAsyncComponent(() => import('../season/SeasonCanvas.vue'))
const TeaRingLayer = defineAsyncComponent(() => import('../desk/TeaRingLayer.vue'))
const TableOrnament = defineAsyncComponent(() => import('../desk/TableOrnament.vue'))
/** 过年那几天，宽屏两边的灯笼和春联 */
const SpringCouplets = defineAsyncComponent(() => import('../season/SpringCouplets.vue'))
const NightMoth = defineAsyncComponent(() => import('../desk/NightMoth.vue'))
const DeskKnock = defineAsyncComponent(() => import('../desk/DeskKnock.vue'))

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const chat = useChatStore()
const reports = useFeatureResults()
// 对局里公共组件换成一支素墨线
watch(() => ui.immersive, (on) => { atTable.value = on }, { immediate: true })
// 平时只有管理员能试穿过年的装扮
watch(() => !!auth.user?.admin, (on) => { canRehearse.value = on }, { immediate: true })
const active = computed(() => spaceOf(route.path)?.to)
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
const name = computed(() => auth.user?.nickname || auth.user?.username || '')
/** 微信自己有一条标题栏，对局和等待室的顶栏收窄一档，把高度还给棋盘 */
const snug = computed(() => inWeChat && route.name === 'game' && (ui.immersive || !!route.query.room))

/**
 * 设置和关于第一次打开才放进页面，之后一直留着，关闭动画照常放完。
 * 打开的那一下要等弹窗先挂好再置为打开，否则没有弹入动画；对话框的 ref 在代码下载并挂载后才有值。
 */
const usedSettings = ref(ui.settingsOpen), usedAbout = ref(ui.aboutOpen)
const settings = ref<unknown>(null), about = ref<unknown>(null)
watch(() => ui.settingsOpen, (open) => { if (open) usedSettings.value = true })
watch(() => ui.aboutOpen, (open) => { if (open) usedAbout.value = true })
// 在首页闲下来时，把另外三个空间和这两个弹窗的代码先下载好
watch(() => route.path, (path) => {
  if (path === '/') warmUp([...SPACES.filter((s) => s.to !== '/').map((s) => () => prefetch(s.to)), loadSettings, loadAbout], () => route.path === '/')
}, { immediate: true })

/** 上次有没交上的成绩就补交，有没打完的桌就问要不要回去：打开网站、登录、重新连上网时各来一次。平时盒子是空的，不下载这段代码 */
const seek = ref(false)
function makeUpScores() {
  try { if (auth.token && localStorage.getItem('fz_scores')) void import('../../utils/scoreBox').then((m) => m.flushScores()).catch(() => {}); seek.value ||= !!(localStorage.getItem('fz_table') || localStorage.getItem('fz_solo')) } catch { /* 读不了本机存储，也就没有存下的 */ }
}
// 从等待室去了别的页面：房间还留着，把小牌挂上，好回去
watch(() => route.name === 'game', (on) => { try { if (!on && localStorage.getItem('fz_table')) seek.value = true } catch { /* 同上 */ } })
let makeUp: ReturnType<typeof setTimeout> | undefined
onMounted(() => { makeUp = setTimeout(makeUpScores, 2500); addEventListener('online', makeUpScores) })
onBeforeUnmount(() => { clearTimeout(makeUp); removeEventListener('online', makeUpScores) })

// 换账号或退出时清空上一位用户的数据，避免串号；他正待着的页面里也是上一位的东西，回首页
watch(() => auth.who, (who, was) => {
  chat.$reset()
  reports.clear()
  if (!who) ui.draft = ''
  if (was && route.meta.auth === true) void router.replace('/')
}, { flush: 'sync' })
watch(() => auth.token, (token) => {
  if (!token) return
  makeUpScores()
  if (!ui.authOpen) void restoreUser() // 换上了别的标签页里另一个人的凭证
}, { flush: 'sync' })
// 登录过期：留在原页弹登录框，写到一半的东西还在。对局里不打扰，公开页面没有什么可留的，都和从前一样当作退出
watch(() => auth.expired, (on) => {
  if (!on) return
  if (route.meta.auth !== true && route.name !== 'home') auth.giveUp()
  else if (!ui.authOpen) ui.requireLogin()
}, { flush: 'sync' })

/** 刷新页面时 token 还在但资料为空：补拉一次。401 时 request 会清理登录态。 */
async function restoreUser() {
  const { token } = auth
  if (!token || auth.user) return
  try {
    const user = await getMe()
    if (auth.token === token) { auth.setUser(user); void syncFound() }
  } catch { /* 网络异常不影响浏览，下次进入页面再试 */ }
}

function onLoggedIn() {
  void syncFound()
  const target = ui.redirect
  ui.redirect = ''
  ui.authOpen = false
  if (target) void router.push(target)
}
const onStore = () => { if (auth.catchUp()) { onLoggedIn(); void restoreUser() } }
function onResume() { if (!document.hidden) auth.checkExpiry() }
onMounted(() => {
  addEventListener('storage', onStore)
  addEventListener('pageshow', onResume)
  document.addEventListener('visibilitychange', onResume)
})
onBeforeUnmount(() => {
  removeEventListener('storage', onStore)
  removeEventListener('pageshow', onResume)
  document.removeEventListener('visibilitychange', onResume)
})
function closeAuth() {
  if (!ui.authOpen) return // 登录成功时弹窗也会通知关闭，那时问题正等着对话页取走，不能清
  ui.authOpen = false
  ui.redirect = ''
  ui.draft = ''
  if (auth.expired) auth.giveUp()
}

// ---- 顶栏小工具 ----
function bell(e: Event) { ringBell(e); void listenShake() }
useShake()

// ---- 底栏：按空间走一段五声音阶；长按「开桌」掏出决策骰子 ----
function step(i: number) { play('tick', i * 2); vibrate(5) }
let press: ReturnType<typeof setTimeout> | undefined
let held = false
function hold(to: string) {
  held = false
  clearTimeout(press)
  if (to === '/games') press = setTimeout(() => { held = true; vibrate(14); ui.deciderOpen = true }, 480)
}
const drop = () => clearTimeout(press)
/** 长按松手后浏览器仍会补一次点击：要在捕获阶段拦下，等到冒泡时链接已经跳走了 */
function swallow(e: MouseEvent) { drop(); if (!held) return; held = false; e.preventDefault(); e.stopImmediatePropagation() }

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    ui.commandOpen = !ui.commandOpen
  }
}
/** 全站按钮与链接统一的轻嗒声；自带音效的控件用 data-silent 关闭。按下站内链接时顺便开始下载目标页。 */
function onTap(event: PointerEvent) {
  prefetchLink(event.target)
  const el = (event.target as Element | null)?.closest?.('button, a, [role="button"], [role="switch"], summary')
  if (el && !el.closest('[data-silent]') && !(el as HTMLButtonElement).disabled) play('tap')
}
// ---- 桌面小生态 ----
const lively = ref(false)
let cancelIdle = () => {}
/** 这一页是哪一版离线脚本给的：一进来就要记下，等闲下来再看，可能已经换成新的了 */
const keeper = navigator.serviceWorker?.controller
onMounted(() => {
  const wake = () => { lively.value = true; void warmSeason(); import('./freshness').then((m) => m.watchVersion(router, keeper), () => {}) }
  if (typeof requestIdleCallback === 'function') { const id = requestIdleCallback(wake, { timeout: 6000 }); cancelIdle = () => cancelIdleCallback(id) } else { const id = setTimeout(wake, 1500); cancelIdle = () => clearTimeout(id) }
})
onBeforeUnmount(() => cancelIdle())
/** 飞蛾：深夜开着暖灯时碰运气会来，叫了就一定来；对局里不来打扰 */
const mothOut = computed(() => lively.value && !ui.immersive && (mothCall.value === 'on' ? !reducedMotion() : mothCall.value === 'auto' && ambient() && (mothLuck || mood.value === 'lively') && night.value && theme.value === 'dark'))
/** 断网：方糖在系断开的红毛线，网络回来自己消失 */
const offline = ref(!navigator.onLine)
const onNet = () => { offline.value = !navigator.onLine; if (!offline.value && blank.value) reload() }
/** 第一页就没取到，正文还空着。没取到的代码浏览器会记着，原地再试没有用，只能整页重来 */
const blank = computed(() => stranded.value && !route.matched.length), reload = () => location.reload()
watch(() => ui.hourglassOpen, (open) => { if (open) trackAct('hourglass') })
onMounted(() => { void restoreUser(); addEventListener('keydown', onKeydown); addEventListener('pointerdown', onTap, { passive: true }); addEventListener('online', onNet); addEventListener('offline', onNet) })
onBeforeUnmount(() => { drop(); removeEventListener('keydown', onKeydown); removeEventListener('pointerdown', onTap); removeEventListener('online', onNet); removeEventListener('offline', onNet) })
</script>

<template>
  <div class="shell" :class="{ immersive: ui.immersive, snug }" :data-covered="covered || undefined">
    <a class="skip" href="#main">跳到正文</a>
    <div class="grain" aria-hidden="true" />
    <SeasonCanvas v-if="lively" :paused="ui.immersive || mood === 'quiet'" />
    <!-- 对局中不画顶栏，高度全给牌桌；上面的东西都收在牌桌的「更多」里 -->
    <header v-if="!ui.immersive" class="topbar" :class="{ bare: route.name === 'chat' }">
      <!-- 深色下的一窗夜空 -->
      <div class="sky" aria-hidden="true"><i style="left: 32%; top: 14%">✦</i><i style="left: 46%; top: 42%; animation-delay: 1.1s">✧</i><i style="left: 61%; top: 18%; animation-delay: .5s">✦</i><i style="left: 74%; top: 50%; animation-delay: 1.8s">✧</i><i style="left: 21%; top: 56%; animation-delay: 2.3s">✧</i></div>
      <RouterLink to="/" class="brand" aria-label="方桌首页"><BrandMark /><strong>方桌</strong><small>TABLE</small></RouterLink>
      <nav class="tabs" aria-label="主导航">
        <RouterLink v-for="(item, i) in SPACES" :key="item.to" :to="item.to" data-silent :aria-current="active === item.to ? 'page' : undefined" @click="step(i)">
          <SlideThumb v-if="active === item.to" class="thumb" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <div class="tools">
        <button class="command" type="button" aria-label="快速跳转" title="快速跳转" @click="ui.commandOpen = true"><span class="wide">快速跳转</span><span class="slim"><HandIcon name="search" :size="19" /></span><kbd class="wide">{{ isMac ? '⌘K' : 'Ctrl K' }}</kbd></button>
        <button class="tactile-icon season" type="button" data-silent :aria-label="feast ? '过年的装扮，过完年再换季' : look ? `现在是${look.name}季主题，点按换季` : '打开四季物候'" :title="feast ? '过年这几天全站都穿年装' : '切换四季主题（默认自动随月份）'" @click="nextSeason"><HandIcon :name="look?.icon ?? 'leaf'" :size="19" /><b v-if="look">{{ look.name }}</b></button>
        <button class="tactile-icon bell-btn" :class="{ ringing }" type="button" data-silent :aria-label="(festival === 'eve' || festival === 'newyear' ? '放鞭炮' : '摇铃') + (tableBell ? '提醒同桌' : '，仅自己可见')" :title="tableBell ? '提醒同桌，每人每 30 秒一次' : '仅自己可见'" @animationend="ringing = false" @click="bell"><HandIcon :name="festival === 'eve' || festival === 'newyear' ? 'firecracker' : 'bell'" :size="19" /></button>
        <button class="tactile-icon" type="button" aria-label="玻璃沙漏计时" title="可翻转玻璃沙漏（煮面 / 回合计时）" @click="ui.hourglassOpen = true"><HandIcon name="hourglass" :size="19" /></button>
        <button class="tactile-icon" :class="{ muted: !soundOn }" type="button" data-silent :aria-label="soundOn ? '关闭音效' : '开启音效'" :aria-pressed="soundOn" @click="flipSound"><HandIcon :name="soundOn ? 'sound' : 'mute'" :size="19" /></button>
        <button class="tactile-icon" type="button" data-silent :aria-label="theme === 'dark' ? '切换到浅色' : '切换到深色'" title="昼夜切换" @click="flipTheme"><Transition name="spin-swap" mode="out-in"><HandIcon :key="theme" :name="theme === 'dark' ? 'moon' : 'sun'" :size="19" /></Transition></button>
        <RouterLink v-if="auth.isLoggedIn" to="/me" class="me" aria-label="个人中心" title="个人手账档案"><img v-if="auth.user?.avatar_url" :src="auth.user.avatar_url" alt="" /><span v-else>{{ name.slice(0, 1) || '我' }}</span></RouterLink>
        <button v-else class="me login" type="button" @click="ui.requireLogin()">登录</button>
      </div>
    </header>
    <!-- 从下到上：旧桌面、茶印、窗外的光，再上面才是正文；都不写层级，靠先后顺序 -->
    <AgedTable v-if="auth.isLoggedIn" />
    <TeaRingLayer v-if="lively" />
    <WindowLight v-if="!ui.immersive" :lively="lively && mood !== 'quiet'" />
    <LampPullCord v-if="!ui.immersive && !route.meta.fill" />
    <SpringCouplets v-if="feast && lively && !ui.immersive" />
    <DrawerPull />

    <main id="main" class="main" :class="{ fill: route.meta.fill }">
      <RouterView v-slot="{ Component }">
        <KeepAlive :include="['GaokaoGuidePage', 'GaokaoResultPage', 'GaokaoCatalogPage']" :max="3">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
      <div v-if="blank" class="page"><EmptyState mood="mend" title="这一页没有加载出来" :description="offline ? '网络断着，这一页以前没打开过，没存在这台设备上。连上网会自己再试。' : '可能是网络不稳，再试一次通常就好了。'"><UiButton variant="primary" @click="reload">重试</UiButton></EmptyState></div>
    </main>

    <nav v-if="!ui.immersive" class="tabbar" aria-label="主导航">
      <RouterLink v-for="(item, i) in SPACES" :key="item.to" :to="item.to" data-silent :aria-current="active === item.to ? 'page' : undefined" @pointerdown="hold(item.to)" @pointercancel="drop" @pointerleave="drop" @contextmenu.prevent @click.capture="swallow" @click="step(i)">
        <SlideThumb v-if="active === item.to" class="thumb" />
        <HandIcon :name="item.icon" :size="22" /><span>{{ item.label }}</span><i v-if="awayTable && item.to === '/games'" class="kept" />
      </RouterLink>
    </nav>

    <Transition name="net"><p v-if="offline" class="offline" role="status"><MascotFigure :size="34" mood="mend" plain />网络断了，方糖正在把线重新系上</p></Transition>

    <AuthDialog v-if="ui.authOpen" :open="ui.authOpen" @close="closeAuth" @success="onLoggedIn" />
    <SettingsDialog v-if="usedSettings" ref="settings" :open="ui.settingsOpen && !!settings" @close="ui.settingsOpen = false" @about="ui.aboutOpen = true" />
    <AboutDialog v-if="usedAbout" ref="about" :open="ui.aboutOpen && !!about" @close="ui.aboutOpen = false" />
    <HoldToSave v-if="heldPicture" :picture="heldPicture" @close="heldPicture = null" />
    <CommandPalette v-if="ui.commandOpen" @close="ui.commandOpen = false" />
    <TableHourglass v-if="ui.hourglassOpen" @close="ui.hourglassOpen = false" />
    <DailyOmikuji v-if="ui.omikujiOpen" @close="ui.omikujiOpen = false" />
    <QuickDecider v-if="ui.deciderOpen" @close="ui.deciderOpen = false" />
    <VinylPlayer v-if="!ui.immersive || route.name === 'game'" />
    <ReturnToken v-if="awayTable || seek" />
    <TableOrnament v-if="lively && ornament && !ui.immersive" />
    <NightMoth v-if="mothOut" />
    <DeskKnock v-if="lively" />
  </div>
</template>

<style scoped>
/* 暖宣纸：淡日漫网点铺在底色上，纸纹另起一层。纸纹小图由 scripts/make-grain.mjs 生成 */
.shell { position: relative; height: 100dvh; overflow: hidden; background-color: var(--canvas); background-image: radial-gradient(var(--halftone) 1px, transparent 1px); background-size: 14px 14px; transition: background-color .35s var(--ease-out); }
.grain { position: absolute; inset: 0; pointer-events: none; opacity: .032; background: url('../../assets/grain.png') 0 0 / 96px; }
.skip { position: absolute; z-index: 200; left: 12px; top: -60px; padding: 8px 14px; border-radius: 10px; background: var(--text-h); color: var(--surface); }
.skip:focus { top: 8px; }
.topbar { --gutter: max(20px, (100% - 1020px) / 2 + 24px); position: fixed; z-index: 40; inset: 0 0 auto; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: calc(var(--nav-h) + var(--safe-t)); padding: var(--safe-t) max(var(--gutter), env(safe-area-inset-right)) 0 max(var(--gutter), env(safe-area-inset-left)); background: var(--glass); border-bottom: 1px solid var(--border); view-transition-name: topbar; }
.topbar > :not(.sky) { position: relative; }
/* 过年：顶栏底下挂一排挂签。图由 feast.ts 给，平时是空的 */
.topbar::after { content: ''; position: absolute; inset: calc(100% + 1px) 0 auto; height: 14px; background: var(--feast-pennant, none) 50% 0 / auto 100% repeat-x; pointer-events: none; }
.sky { position: absolute; inset: 0; overflow: hidden; pointer-events: none; } .sky i { position: absolute; color: #f6d365; font-size: 9px; font-style: normal; opacity: 0; }
[data-theme='dark'] .sky i { animation: twinkle 3.2s ease-in-out infinite; }
@keyframes twinkle { 0%, 100% { opacity: .18; transform: scale(.85); } 50% { opacity: .78; transform: scale(1.15); } }
.brand { justify-self: start; display: inline-flex; align-items: center; gap: 8px; padding: 2px; color: var(--text-h); text-decoration: none; }
.brand strong { font-size: 16px; font-weight: 800; line-height: 1.15; letter-spacing: -.02em; white-space: nowrap; }
.brand small { padding: 2px 5px; border-radius: 6px; background: var(--sakura-soft); color: var(--rose); font: 700 9.5px/1 var(--mono); }
.brand:active :deep(.mark) { transform: rotate(4deg) scale(.9); }
.tabs { display: flex; gap: 4px; padding: 3px; isolation: isolate; border: 1px solid var(--border); border-radius: 99px; background: var(--surface-2); }
.tabs a { position: relative; display: grid; place-items: center; height: 30px; padding: 0 16px; border-radius: 99px; color: var(--text); font-size: 13px; font-weight: 650; text-decoration: none; white-space: nowrap; transition: color .2s; }
.tabs a:hover, .tabs a[aria-current] { color: var(--text-h); }
.thumb { position: absolute; z-index: -1; inset: 0; border-radius: 99px; background: var(--surface); box-shadow: 0 1.5px 0 var(--edge-3d); }
.tools { justify-self: end; display: flex; align-items: center; gap: 7px; }
.command { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 10px; border: 1px solid var(--border-strong); border-radius: 10px; border-image: var(--nib-sm); background: var(--surface); color: var(--text); font-size: 12px; font-weight: 600; white-space: nowrap; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .15s; } .command:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.slim { display: none; }
kbd { padding: 2px 5px; border-radius: 5px; background: var(--surface-2); color: var(--text-h); font: 600 10.5px/1.5 var(--mono); }
.season { display: inline-flex; align-items: center; gap: 3px; width: auto; min-width: 34px; padding: 0 8px; } .season b { font-size: 12px; font-weight: 700; }
.ringing { animation: bell-shake .52s var(--ease-spring); transform-origin: top center; }
@keyframes bell-shake { 20% { transform: rotate(-20deg); } 45% { transform: rotate(18deg); } 70% { transform: rotate(-12deg); } 88% { transform: rotate(8deg); } }
.me { flex: none; display: grid; place-items: center; width: 34px; height: 34px; padding: 0; overflow: hidden; border: 2px solid var(--sakura); border-radius: 50%; background: var(--sakura-soft); color: var(--rose); font-size: 13px; font-weight: 800; line-height: 1; text-decoration: none; transition: transform .24s var(--ease-spring); } .me:active { transform: scale(.9); } .me img { width: 100%; height: 100%; object-fit: cover; }
.login { width: auto; padding: 0 12px; border-radius: 99px; font-size: 12.5px; }
.main { position: relative; height: 100%; overflow: hidden auto; padding-top: calc(var(--nav-h) + var(--safe-t)); padding-bottom: calc(var(--tabbar-h) + var(--safe-b)); scroll-padding-block: calc(var(--nav-h) + 12px) calc(var(--tabbar-h) + 12px); overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
.main.fill { overflow: hidden; }
.main.fill > :deep(*) { height: 100%; }
/* 对局页没有底栏，底部安全区由各棋盘的操作区自己让开 */
.shell.immersive { --nav-h: 0px; } .immersive .main { padding-bottom: 0; }
.tabbar { display: none; }
.offline { position: fixed; z-index: 46; left: 50%; bottom: calc(var(--tabbar-h) + var(--safe-b) + 14px); display: flex; align-items: center; gap: 9px; width: max-content; max-width: calc(100vw - 24px); padding: 6px 17px 6px 10px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 700; box-shadow: var(--shadow-float); transform: translateX(-50%); pointer-events: none; }
.net-enter-active, .net-leave-active { transition: opacity .25s, transform .36s var(--ease-spring); } .net-enter-from, .net-leave-to { opacity: 0; transform: translate(-50%, 24px); }
.spin-swap-enter-active, .spin-swap-leave-active { transition: transform .2s var(--ease-out), opacity .16s; }
.spin-swap-enter-from { transform: rotate(-60deg) scale(.6); opacity: 0; }
.spin-swap-leave-to { transform: rotate(60deg) scale(.6); opacity: 0; }
@media (max-width: 1023px) { .topbar { --gutter: 20px; } .wide { display: none; } .slim { display: block; } .command { justify-content: center; width: 34px; padding: 0; } .tabs a { padding: 0 13px; } }
@media (max-width: 767px) {
  .topbar { --gutter: 13px; grid-template-columns: auto 1fr; gap: 8px; }
  .tabs, .command { display: none; } .tools { gap: 6px; } .topbar::after { height: 10px; } .bare::after { display: none; } /* 对话页顶上紧挨着一排按钮 */
  /* 看起来是 34px，触控范围往外扩一圈 */
  .tactile-icon, .me { position: relative; } .tactile-icon::after { content: ''; position: absolute; inset: -5px -3px; }
  .tabbar { position: fixed; z-index: 40; inset: auto 0 0; isolation: isolate; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; height: calc(var(--tabbar-h) + var(--safe-b)); padding: 6px max(10px, env(safe-area-inset-right)) calc(6px + var(--safe-b)) max(10px, env(safe-area-inset-left)); background: var(--glass); border-top: 1.5px solid var(--season-line); view-transition-name: tabbar; }
  .tabbar a { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border-radius: 12px; color: var(--text); font-size: 11px; font-weight: 700; line-height: 1.1; text-decoration: none; transition: transform .22s var(--ease-spring), color .2s; -webkit-touch-callout: none; user-select: none; }
  .tabbar .hand-icon { transition: transform .3s var(--ease-spring); }
  .tabbar a[aria-current] { color: var(--accent); } .tabbar a[aria-current] .hand-icon { transform: translateY(-2px) scale(1.12); }
  .tabbar a:active { transform: scale(.91); }
  /* 有一桌先放着没打完；读屏由回桌小牌来说 */
  .kept { position: absolute; top: 5px; left: 63%; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); }
  .tabbar .thumb { border-radius: 12px; background: var(--accent-soft); box-shadow: none; }
}
/* 微信里的对局和等待室：条变窄，触控范围不变，多出来的往下探。
   选择器都从 .topbar 写起、结尾不用 :is()：编译器会漏加作用域，.me 就改到游戏里的同名元素上了 */
@media (max-width: 767px) {
  .snug { --nav-h: 36px; } .snug .topbar :deep(.mark) { scale: .86; }
  .snug .topbar .tactile-icon, .snug .topbar .me { height: 30px; } .snug .topbar .me { overflow: visible; } .snug .topbar .me:not(.login) { width: 30px; } .snug .topbar .me img { border-radius: 50%; }
  .snug .topbar .tactile-icon::after { inset: -5px -4px -10px; } .snug .topbar .me::after, .snug .topbar .brand::after { content: ''; position: absolute; inset: -5px -6px -11px; }
}
@media (max-width: 400px) { .brand small { display: none; } }
@media (max-width: 359px) { .season b { display: none; } .season { padding: 0 6px; } .tools { gap: 4px; } }
@media (max-width: 767px) and (max-height: 460px) and (orientation: portrait) { .tabbar { display: none; } }
</style>
