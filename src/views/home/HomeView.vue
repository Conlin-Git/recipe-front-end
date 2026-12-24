<script setup lang="ts">
/** 客厅：桌灵、提问条、冰箱贴、四块空间磁贴，一屏放完不滚动。数据都来自接口，取不到时退回说明文案，不展示编造的数字。 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getToday, type TodayInfo } from '../../api/life'
import FilingLinks from '../../components/common/FilingLinks.vue'
import DeskMascot from '../../components/home/DeskMascot.vue'
import FridgeStrip from '../../components/home/FridgeStrip.vue'
import SeasonInputCap from '../../components/season/SeasonInputCap.vue'
import { earn } from '../../composables/useAchievements'
import { useInkTyping } from '../../composables/useInkTyping'
import { useKonami } from '../../composables/useKonami'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { GAMES } from '../../games/catalog'
import { prefetch } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { useVolunteerStore } from '../../stores/volunteer'

// 彩蛋终端只有输对秘籍才会下载
const RetroTerminal = defineAsyncComponent(() => import('../../components/home/RetroTerminal.vue'))

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const volunteer = useVolunteerStore()
const today = ref<TodayInfo | null>(null)
const name = computed(() => auth.user?.nickname || auth.user?.username || '')

/** 志愿表里有内容才显示数量 */
const drafted = computed(() => (volunteer.items.length ? (['冲', '稳', '保'] as const).map((t) => `${t} ${volunteer.items.filter((i) => i.tier === t).length}`).join(' · ') : '冲 · 稳 · 保 三档'))
const TILES = computed(() => [
  { to: '/games', tone: 'accent', badge: `${GAMES.length} 盘卡 + 玩具`, title: '开桌玩一局', text: 'TCG 扇形抽卡 · 联机语音 · 高分榜', icon: '🎲' },
  { to: '/kitchen', tone: 'pine', badge: today.value && !today.value.wordle_done ? '今日菜谜待猜' : '5 万道菜谱', title: '去厨房转转', text: '物理摇杆选菜 · 冰箱清道夫 · 打卡', icon: '🍳' },
  { to: '/study?tab=gaokao', tone: 'sky', badge: drafted.value, title: '高考志愿台', text: '跨年位次换算 · 冲稳保体检 · 对比', icon: '🎓' },
  { to: '/study?tab=chat', tone: 'sakura', badge: '桌灵在线中', title: '桌边小助手', text: '菜谱灵感 · 代码排障 · 志愿诊断', icon: '✨' },
])
const TONES: Record<string, string> = { accent: '--tile-color: var(--accent); --tile-soft: var(--accent-soft)', pine: '--tile-color: var(--pine); --tile-soft: var(--pine-soft)', sky: '--tile-color: var(--sky); --tile-soft: var(--sky-soft)', sakura: '--tile-color: var(--rose); --tile-soft: var(--sakura-soft)' }
const open = (path: string) => { if (auth.isLoggedIn) void router.push(path); else ui.requireLogin(path) }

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
watch(() => auth.token, (token) => {
  today.value = null
  if (!token) return
  getToday().then((v) => { if (auth.token === token) today.value = v }, () => {})
  volunteer.load().catch(() => {})
}, { immediate: true })
</script>

<template>
  <div class="hub-page home">
    <h1 class="sr-only">方桌 · 客厅</h1>
    <DeskMascot class="stagger-item" style="--si: 0" :rooms="today?.rooms ?? 0" :name="name" />
    <SeasonInputCap class="ask">
      <form class="ask-bar season-paper" @submit.prevent="submit">
        <input v-model="question" v-on="ink" aria-label="问方糖" placeholder="问菜谱、查志愿、聊代码，直接告诉方糖…" maxlength="4000" enterkeyhint="send" />
        <button type="submit" class="play-cta" @pointerdown="prefetch('/study?tab=chat')">提问</button>
      </form>
    </SeasonInputCap>
    <FridgeStrip />
    <div class="space-grid">
      <button v-for="(t, i) in TILES" :key="t.title" type="button" class="card pressable halftone tile stagger-item" :style="`--si: ${i + 1}; ${TONES[t.tone]}`" @pointerdown="prefetch(t.to)" @click="open(t.to)">
        <span class="badge-num">{{ t.badge }}</span>
        <span class="copy"><b>{{ t.title }}</b><small>{{ t.text }}</small></span>
        <span class="watermark" aria-hidden="true">{{ t.icon }}</span>
      </button>
    </div>
    <footer class="foot"><span>AI 回答仅供参考</span><FilingLinks /><button type="button" @click="ui.settingsOpen = true">设置</button></footer>
    <RetroTerminal v-if="terminal" :open="terminal" @close="terminal = false" />
  </div>
</template>

<style scoped>
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.ask { flex: none; }
.ask-bar { position: relative; z-index: 2; display: flex; align-items: center; gap: 8px; padding: 5px 5px 7px 13px; overflow: hidden; border: 1.5px solid var(--season-border); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s; } .ask-bar:focus-within { border-color: var(--accent); }
.ask-bar input { flex: 1; min-width: 0; height: 36px; padding: 0; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; } .ask-bar input::placeholder { color: var(--text-faint); font-size: 13px; }
.ask-bar .play-cta { flex: none; height: 34px; padding: 0 14px; border-radius: 10px; font-size: 13px; }
.space-grid { flex: 1; min-height: 0; display: grid; grid-template: repeat(2, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr)); gap: 11px; padding-bottom: 3px; }
.tile { display: flex; flex-direction: column; justify-content: space-between; gap: 4px; min-width: 0; padding: 11px 13px; overflow: hidden; text-align: left; }
.copy { display: block; min-width: 0; } .copy b { display: block; margin-bottom: 2px; color: var(--text-h); font-size: 15.5px; font-weight: 800; line-height: 1.25; } .copy small { display: -webkit-box; overflow: hidden; color: var(--text); font-size: 11.5px; line-height: 1.38; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.watermark { position: absolute; right: 10px; bottom: 8px; font-size: 30px; line-height: 1; opacity: .25; transition: transform .3s var(--ease-spring), opacity .2s; pointer-events: none; } .tile:active .watermark { transform: scale(1.2) rotate(-10deg); opacity: .5; } @media (hover: hover) { .tile:hover .watermark { transform: scale(1.2) rotate(-10deg); opacity: .5; } }
.foot { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 12px; margin-top: -3px; color: var(--text-faint); font-size: 10px; line-height: 1.5; } .foot :deep(.filing-links) { flex-wrap: nowrap; gap: 0 10px; color: inherit; line-height: 1.5; } .foot :deep(img) { width: 11px; height: 11px; } .foot button { padding: 4px 6px; margin: -4px -6px; border: 0; background: none; color: inherit; font: inherit; }
@media (min-width: 768px) { .ask-bar { padding: 7px 7px 9px 17px; border-radius: 16px; } .ask-bar input { height: 40px; } .ask-bar input::placeholder { font-size: 14px; } .ask-bar .play-cta { height: 38px; padding: 0 20px; font-size: 14px; } }
@media (min-width: 1024px) { .space-grid { grid-template: minmax(0, 1fr) / repeat(4, minmax(0, 1fr)); gap: 14px; max-height: 300px; } .tile { padding: 16px; } .copy b { font-size: 17px; } .copy small { font-size: 12.5px; } .watermark { right: 14px; bottom: 12px; font-size: 40px; } .foot { margin-top: auto; font-size: 11px; } }
/* 矮屏手机：磁贴的说明收成一行，保住一屏 */
@media (max-width: 767px) and (max-height: 700px) { .tile { padding: 9px 12px; } .copy small { -webkit-line-clamp: 1; } .copy b { font-size: 14.5px; } .watermark { font-size: 24px; } .foot > span { display: none; } }
@media (max-height: 520px) { .space-grid { flex: none; grid-auto-rows: 104px; grid-template-rows: none; } }
</style>
