<script setup lang="ts">
/** 客厅：桌灵、提问条、冰箱贴、四块空间磁贴，一屏放完不滚动。数据都来自接口，取不到时退回说明文案，不展示编造的数字。 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listConversations } from '../../api/chat'
import { getToday, getWordle, type TodayInfo } from '../../api/life'
import FilingLinks from '../../components/common/FilingLinks.vue'
import DeskMascot from '../../components/home/DeskMascot.vue'
import { fishOnLedge } from '../../components/desk/deskLife'
import { lazyDesk } from '../../components/desk/lazy'
import FridgeStrip from '../../components/home/FridgeStrip.vue'
import TileScene from '../../components/home/TileScene.vue'
import SeasonInputCap from '../../components/season/SeasonInputCap.vue'
import { earn } from '../../composables/useAchievements'
import { useInkTyping } from '../../composables/useInkTyping'
import { useKonami } from '../../composables/useKonami'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { gameById, GAMES } from '../../games/catalog'
import { awayTable } from '../../games/core/away'
import { prefetch } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { useVolunteerStore } from '../../stores/volunteer'
import { lastGame } from '../../utils/lastGame'

// 小木鱼不占位置，晚一拍出现也不会顶开别的，不算进首屏
const LedgeFish = defineAsyncComponent(() => import('../../components/home/LedgeFish.vue'))
// 彩蛋终端只有输对秘籍才会下载
const RetroTerminal = lazyDesk('终端', () => import('../../components/home/RetroTerminal.vue'), () => { terminal.value = false })

/** 有哪些人：只有管理员点得开，平时不下载 */
const MembersDialog = lazyDesk('名单', () => import('../../components/home/MembersDialog.vue'), () => { crowd.value = false })
const crowd = ref(false)

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const volunteer = useVolunteerStore()
const today = ref<TodayInfo | null>(null)
const name = computed(() => auth.user?.nickname || auth.user?.username || '')

/** 志愿表里有内容才显示数量 */
const tiers = computed(() => (['冲', '稳', '保'] as const).map((t) => volunteer.items.filter((i) => i.tier === t).length) as [number, number, number])
const drafted = computed(() => (volunteer.items.length ? tiers.value.map((n, i) => `${'冲稳保'[i]}${n}`).join(' ') : '冲 · 稳 · 保 三档'))
/** 上次玩的那款、今天猜到的菜、上次和方糖聊的话题：有就写上，没有就是平常的介绍 */
const played = computed(() => gameById(lastGame() ?? ''))
const dish = ref(''), topic = ref('')
const TILES = computed(() => [
  // 有一桌先放着没打完：点这里就回去
  awayTable.value ? { to: awayTable.value.path, scene: 'games' as const, tone: 'accent', badge: '你有一桌在打', title: '回桌接着打', text: `${awayTable.value.name} · ${awayTable.value.online ? '座位还留着' : '停着等你'}` }
  : { to: '/games', scene: 'games' as const, tone: 'accent', badge: played.value ? `上次：${played.value.name}` : `${GAMES.length} 盘卡 + 玩具`, title: '开桌玩一局', text: 'TCG 扇形抽卡 · 联机语音 · 高分榜' },
  { to: '/kitchen', scene: 'kitchen' as const, tone: 'pine', badge: !today.value ? '5 万道菜谱' : today.value.wordle_done ? '今日菜谜已揭晓' : '今日菜谜待猜', title: '去厨房转转', text: dish.value ? `今天的谜底：${dish.value}` : '物理摇杆选菜 · 冰箱清道夫 · 打卡' },
  { to: '/study?tab=gaokao', scene: 'gaokao' as const, tone: 'sky', badge: drafted.value, title: '高考志愿台', text: '跨年位次换算 · 冲稳保体检 · 对比' },
  { to: '/study?tab=chat', scene: 'chat' as const, tone: 'sakura', badge: '桌灵在线中', title: '桌边小助手', text: topic.value ? `上次聊到：${topic.value}` : '菜谱灵感 · 代码排障 · 志愿诊断' },
])
const TONES: Record<string, string> = { accent: '--tile-color: var(--accent); --tile-soft: var(--accent-soft)', pine: '--tile-color: var(--pine); --tile-soft: var(--pine-soft)', sky: '--tile-color: var(--sky); --tile-soft: var(--sky-soft)', sakura: '--tile-color: var(--rose); --tile-soft: var(--sakura-soft)' }
const open = (path: string) => { if (auth.isLoggedIn || path === awayTable.value?.path) void router.push(path); else ui.requireLogin(path) }

/** 输入中的文字只留在本页，点了提问才交给对话，否则没写完的半句话会被自动发出去 */
const question = ref('')
const ink = useInkTyping()
function submit() {
  if (!question.value.trim()) return
  ui.draft = question.value
  open('/study?tab=chat') // 没登录时草稿保留在 store，登录后自动发出
}

const terminal = ref(false)
useKonami(() => { terminal.value = true; play('win'); void celebrate('rain'); void earn('konami') })
// 留在首页登录、换账号或退出时都要跟着更新；迟到的旧账号响应直接丢弃
/** 今日数据是哪天问的 */
let askedOn = ''
function askToday(token: string) {
  const still = () => auth.token === token, day = askedOn = new Date().toDateString()
  getToday().then((v) => {
    if (!still() || day !== askedOn) return
    today.value = v
    if (!v.wordle_done) { dish.value = ''; return }
    // 猜完了才去问谜底是什么菜
    getWordle().then((w) => { if (still() && day === askedOn) dish.value = w.answer?.title ?? '' }, () => {})
  }, () => { if (day === askedOn) askedOn = '' })
}
/** 首页开着过了夜：切回来重问，不把昨天的菜当今天的谜底 */
function onBack() { if (!document.hidden && auth.token && askedOn !== new Date().toDateString()) askToday(auth.token) }
document.addEventListener('visibilitychange', onBack)
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onBack))
watch(() => auth.token, (token) => {
  today.value = null
  crowd.value = false
  dish.value = topic.value = ''
  if (!token) return
  const still = () => auth.token === token
  askToday(token)
  volunteer.load().catch(() => {})
  listConversations().then((list) => { if (still()) topic.value = list[0]?.title ?? '' }, () => {})
}, { immediate: true })
</script>

<template>
  <div class="hub-page home">
    <h1 class="sr-only">方桌 · 客厅</h1>
    <DeskMascot class="stagger-item" style="--si: 0" :rooms="today?.rooms ?? 0" :name="name" />
    <SeasonInputCap class="ask">
      <LedgeFish v-if="fishOnLedge" />
      <form class="ask-bar season-paper" @submit.prevent="submit">
        <input v-model="question" v-on="ink" aria-label="问方糖" placeholder="问菜谱、查志愿、聊代码，直接告诉方糖…" maxlength="4000" enterkeyhint="send" />
        <button type="submit" class="play-cta" @pointerdown="prefetch('/study?tab=chat')">提问</button>
      </form>
    </SeasonInputCap>
    <FridgeStrip />
    <div class="space-grid">
      <button v-for="(t, i) in TILES" :key="t.scene" type="button" class="card pressable halftone tile stagger-item" :style="`--si: ${i + 1}; ${TONES[t.tone]}`" @pointerdown="prefetch(t.to)" @click="open(t.to)">
        <TileScene :scene="t.scene" :game="awayTable?.kind ?? played?.id" :solved="today?.wordle_done" :tiers="tiers" />
        <span class="badge-num">{{ t.badge }}</span>
        <span class="copy"><b>{{ t.title }}</b><small>{{ t.text }}</small></span>
      </button>
    </div>
    <footer class="foot"><span>AI 回答仅供参考</span>
      <!-- 数量大家都看得到；名单只有管理员能点开，后端也会再查一遍 -->
      <template v-if="today?.members"><button v-if="today.admin" type="button" class="crowd open" aria-haspopup="dialog" @click="crowd = true">已有 <b class="num">{{ today.members }}</b> 位亲友</button><span v-else class="crowd">已有 <b class="num">{{ today.members }}</b> 位亲友</span></template>
      <!-- 数字回来之前先占住这一行，矮屏上磁贴才不会跳一下 -->
      <span v-else-if="auth.isLoggedIn" class="crowd" aria-hidden="true">&nbsp;</span>
      <FilingLinks /><button type="button" @click="ui.settingsOpen = true">设置</button></footer>
    <MembersDialog v-if="crowd" :open="crowd" @close="crowd = false" />
    <RetroTerminal v-if="terminal" :open="terminal" @close="terminal = false" />
  </div>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ask { flex: none; }
.ask-bar { position: relative; z-index: 2; display: flex; align-items: center; gap: 8px; padding: 5px 5px 7px 13px; overflow: hidden; border: 1.5px solid var(--season-border); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s; } .ask-bar:focus-within { border-color: var(--accent); }
.ask-bar input { flex: 1; min-width: 0; height: 36px; padding: 0; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; } .ask-bar input::placeholder { color: var(--text-faint); font-size: 13px; }
.ask-bar .play-cta { flex: none; height: 34px; padding: 0 12.5px; border-radius: 10px; border-image-width: 10px; font-size: 13px; }
.space-grid { flex: 1; min-height: 0; display: grid; grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr)); gap: 11px; padding-bottom: 3px; }
.tile { display: flex; flex-direction: column; justify-content: space-between; gap: 4px; min-width: 0; padding: 11px 13px; overflow: hidden; text-align: left; }
.copy { display: block; min-width: 0; } .copy b { display: block; margin-bottom: 2px; color: var(--text-h); font-size: 15.5px; font-weight: 800; line-height: 1.25; } .copy small { display: -webkit-box; overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 1.38; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
/* 从下到上：小场景、四角的季节纹理（雪花、凝露、花瓣、光斑）、文字。纹理本来垫在卡片最底下，会被画面盖住 */
.home .space-grid .tile.card::before { z-index: 1; }
/* 角标压在画面上，底色要不透明 */
.tile .badge-num, .copy { position: relative; z-index: 2; } .tile .badge-num { background: color-mix(in srgb, var(--tile-color) 13%, var(--surface)); }
.foot { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 12px; margin-top: -3px; color: var(--text-faint); font-size: 10px; line-height: 1.5; } .foot :deep(.filing-links) { flex-wrap: nowrap; gap: 0 10px; color: inherit; line-height: 1.5; } .foot :deep(img) { width: 11px; height: 11px; } .foot button { padding: 4px 6px; margin: -4px -6px; border: 0; background: none; color: inherit; font: inherit; }
.crowd b { color: var(--text); font-weight: 700; } .crowd.open { color: var(--text); text-decoration: underline dashed 1px var(--border-strong); text-underline-offset: 3px; }
@media (min-width: 768px) { .ask-bar { padding: 7px 7px 9px 17px; border-radius: 16px; } .ask-bar input { height: 40px; } .ask-bar input::placeholder { font-size: 14px; } .ask-bar .play-cta { height: 38px; padding: 0 18.5px; font-size: 14px; } }
@media (min-width: 1024px) { .space-grid { grid-template: minmax(0, 1fr) / repeat(4, minmax(0, 1fr)); gap: 14px; max-height: 300px; } .tile { padding: 16px; } .copy b { font-size: 17px; } .copy small { font-size: 12.5px; } .foot { margin-top: auto; font-size: 11px; } }
/* 矮屏手机：磁贴的说明收成一行，保住一屏 */
@media (max-width: 767px) and (max-height: 700px) { .tile { padding: 9px 12px; } .copy small { -webkit-line-clamp: 1; } .copy b { font-size: 14.5px; } .foot > span:not(.crowd) { display: none; } /* 人数那一行占的高度，从各处的空隙里匀出来，磁贴不变矮 */ .home { gap: 8px; } .space-grid { gap: 8px; } .crowd { line-height: 1.3; } }
@media (max-height: 520px) { .space-grid { flex: none; grid-auto-rows: 104px; grid-template-rows: none; } }
</style>
