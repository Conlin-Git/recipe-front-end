<script setup lang="ts">
/** 首页 Bento 门户：卡片内嵌真实数据的微缩预览；取不到数据时退回说明文案，不展示编造的数字。 */
import { ChefHat, ChevronRight, Dices, MessageCircle, Play, Send, StickyNote, ToyBrick } from 'lucide-vue-next'
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listConversations } from '../../api/chat'
import { getToday, type TodayInfo } from '../../api/life'
import FilingLinks from '../../components/common/FilingLinks.vue'
import GameArt from '../../components/games/GameArt.vue'
import BentoCard from '../../components/ui/BentoCard.vue'
import { earn } from '../../composables/useAchievements'
import { useKonami } from '../../composables/useKonami'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { gameById, type RoomKind } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { useVolunteerStore } from '../../stores/volunteer'
import type { Conversation } from '../../types/chat'

// 彩蛋终端只有输对秘籍才会下载
const RetroTerminal = defineAsyncComponent(() => import('../../components/home/RetroTerminal.vue'))

const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const volunteer = useVolunteerStore()
const today = ref<TodayInfo | null>(null)
const recent = ref<Conversation[] | null>(null)

const badge = computed(() => {
  if (!auth.isLoggedIn) return '亲友小站，登录后全部可用'
  const hour = new Date().getHours()
  const hello = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  const name = auth.user?.nickname || auth.user?.username
  const news = today.value?.rooms ? `${today.value.rooms} 个房间正在玩` : today.value && !today.value.wordle_done ? '今天的菜还没猜' : ''
  return [name ? `${hello}，${name}` : hello, news].filter(Boolean).join(' · ')
})
const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent)
const placeholder = computed(() => (matchMedia('(max-width: 640px)').matches ? '问菜谱、聊代码、查志愿…' : `问 5 万道菜谱、聊代码架构、查高考志愿，或按 ${isMac ? '⌘K' : 'Ctrl K'} 进游戏厅…`))

const TIERS = [
  { tier: '冲', name: '冲刺院校', note: '往上够一够' },
  { tier: '稳', name: '稳妥院校', note: '把握比较大' },
  { tier: '保', name: '保底院校', note: '兜住不滑档' },
] as const
/** 志愿表里有内容才显示数量 */
const drafted = computed(() => (volunteer.items.length ? Object.fromEntries(TIERS.map((t) => [t.tier, volunteer.items.filter((i) => i.tier === t.tier).length])) : null))
const GAMES: RoomKind[] = ['jump', 'gomoku', 'machikoro', 'splendor', 'catan', 'nes']
const FOODS = [['🍅', '番茄'], ['🥚', '鸡蛋'], ['🥩', '肥牛']] as const

/** 输入中的文字只留在本页，点了发送才交给对话页，否则没写完的半句话会被自动发出去 */
const question = ref('')
function submit() {
  if (!question.value.trim()) return
  ui.draft = question.value
  if (auth.isLoggedIn) void router.push('/chat')
  else ui.requireLogin('/chat') // 草稿保留在 store，登录后自动发出
}
function ask(text: string) { question.value = text; submit() }

const terminal = ref(false)
useKonami(() => { terminal.value = true; play('win'); void celebrate('rain'); void earn('konami') })
// 留在首页登录、换账号或退出时都要跟着更新；迟到的旧账号响应直接丢弃
watch(() => auth.token, (token) => {
  today.value = null
  recent.value = null
  if (!token) return
  const fresh = () => auth.token === token
  // 三块摘要互不依赖，任何一块失败都只影响自己
  getToday().then((v) => { if (fresh()) today.value = v }, () => {})
  listConversations().then((v) => { if (fresh()) recent.value = v.slice(0, 3) }, () => { if (fresh()) recent.value = [] })
  volunteer.load().catch(() => {})
}, { immediate: true })
</script>

<template>
  <div class="page home">
    <section class="hero" aria-labelledby="ask-title">
      <p class="badge"><i class="pulse" />{{ badge }}</p>
      <h1 id="ask-title">今天想探索点什么？</h1>
      <form @submit.prevent="submit">
        <input v-model="question" aria-label="问阿福" :placeholder="placeholder" maxlength="4000" enterkeyhint="send" />
        <button type="submit" aria-label="发送" :disabled="!question.trim()"><span>发送</span><Send :size="14" /></button>
      </form>
      <div class="quick">
        <button type="button" class="chip" @click="ask('冰箱剩番茄、鸡蛋、嫩豆腐，15 分钟能做什么？')"><span class="emoji">🍅</span>番茄鸡蛋新做法</button>
        <button type="button" class="chip" @click="router.push('/gaokao')"><span class="emoji">🎓</span>看冲稳保志愿</button>
        <button type="button" class="chip" @click="ask('FastAPI 怎么优雅管理异步连接池？')"><span class="emoji">⚡</span>FastAPI 异步优化</button>
        <button type="button" class="chip" @click="router.push('/games')"><span class="emoji">🕹️</span>来局璀璨宝石 / 小霸王</button>
      </div>
    </section>

    <div class="grid">
      <BentoCard to="/gaokao" class="w7">
        <div class="top"><div><span class="tag">完整志愿工作台</span><h2>高考志愿工作台 Pro</h2><p>分数位次跨年换算 · 动态冲稳保 · 志愿草稿表体检 · AI 诊断</p></div><span class="go round" aria-hidden="true"><ChevronRight :size="15" /></span></div>
        <div class="tiers"><div v-for="t in TIERS" :key="t.tier" :class="`tier-${t.tier}`"><small>{{ t.name }}</small><b v-if="drafted" class="num">{{ drafted[t.tier] }}<i>个</i></b><span v-else>{{ t.note }}</span></div></div>
      </BentoCard>

      <BentoCard to="/life/fridge" cover="打开冰箱清道夫" class="w5">
        <div><span class="tag emerald">50,000 菜谱库</span><h2>冰箱清道夫 &amp; 菜谱图谱</h2><p>输入手头食材，从 34 万条食材关系里找能做的菜</p></div>
        <div class="foods"><button v-for="[icon, name] in FOODS" :key="name" type="button" data-on-card @click="router.push({ path: '/life/fridge', query: { pick: name } })"><span class="emoji">{{ icon }}</span>{{ name }}</button><button type="button" class="dice" data-on-card @click="router.push({ path: '/life/fridge', query: { tab: 'slot' } })"><Dices :size="15" />今天吃什么</button></div>
      </BentoCard>

      <BentoCard to="/games" cover="进入互动游戏大厅" class="w8">
        <div class="top"><div><span class="tag">11 款游戏 · 全触感音效</span><h2>互动游戏大厅</h2><p>策略桌游、物理休闲与复古红白机，支持手柄与即时存档</p></div><div class="gos"><span v-if="today?.rooms" class="go"><i class="pulse" />{{ today.rooms }} 个房间</span><span class="go round" aria-hidden="true"><Play :size="13" /></span></div></div>
        <div class="games"><button v-for="id in GAMES" :key="id" type="button" data-on-card @click="router.push(`/games/${id}`)"><GameArt :kind="id" :style="{ '--hue': gameById(id)!.hue }" /><span>{{ gameById(id)!.name }}</span></button></div>
      </BentoCard>

      <BentoCard to="/chat" cover="打开 AI 助手" class="w4 chats">
        <div class="top"><h2 class="small-title">最近对话</h2><span class="all">全部</span></div>
        <div class="recent">
          <template v-if="recent?.length"><button v-for="c in recent" :key="c.id" type="button" data-on-card @click="router.push(`/chat/${c.id}`)"><MessageCircle :size="14" /><span>{{ c.title }}</span></button></template>
          <template v-else-if="auth.isLoggedIn && !recent"><i v-for="n in 3" :key="n" class="skeleton" /></template>
          <p v-else>{{ auth.isLoggedIn ? '还没有聊过，从上面的输入框开始。' : '登录后，聊过的内容会保存在这里。' }}</p>
        </div>
      </BentoCard>

      <BentoCard to="/life/wordle" class="w4 mini"><span class="glyph"><ChefHat :size="19" /></span><div><h3>猜猜这道菜</h3><p>{{ today?.wordle_done ? '今天已经猜过，明天再来' : '每日一题，看食材猜菜名' }}</p></div></BentoCard>
      <BentoCard to="/life/wall" class="w4 mini"><span class="glyph"><StickyNote :size="19" /></span><div><h3>冰箱贴</h3><p class="clip">{{ today?.note || '给家人朋友留张便条' }}</p></div></BentoCard>
      <BentoCard to="/life" class="w4 mini"><span class="glyph"><ToyBrick :size="19" /></span><div><h3>解压小玩具</h3><p>白噪音、节拍器、打字、像素画</p></div></BentoCard>
    </div>

    <RetroTerminal v-if="terminal" :open="terminal" @close="terminal = false" />
    <footer class="foot"><span>AI 回答仅供参考，请核实重要信息</span><FilingLinks /></footer>
  </div>
</template>

<style scoped>
.hero { display: grid; justify-items: center; gap: 22px; max-width: 696px; margin: 0 auto 40px; padding-top: 24px; text-align: center; }
.badge { display: inline-flex; align-items: center; gap: 10px; max-width: 100%; padding: 6px 16px; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--accent-bg); color: var(--accent); font-size: 12px; font-weight: 550; }
h1 { font-size: clamp(25px, 4vw, 31px); font-weight: 750; letter-spacing: -.025em; line-height: 1.35; }
form { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px; border: 1px solid var(--border-strong); border-radius: 16px; background: var(--surface); box-shadow: 0 0 0 5px var(--accent-bg), 0 18px 44px -20px var(--accent-solid); transition: border-color .2s, box-shadow .3s; }
form:focus-within { border-color: var(--accent); box-shadow: 0 0 0 5px var(--accent-bg), 0 22px 52px -18px var(--accent-solid); }
form input { flex: 1; min-width: 0; height: 44px; padding: 0 14px; border: 0; outline: 0; background: none; color: var(--text-h); font-size: 16px; }
form input::placeholder { color: var(--text-faint); font-size: 14px; }
form button { flex: none; display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 0 20px; border: 0; border-radius: 12px; background: var(--accent-solid); color: #fff; font-size: 13px; font-weight: 600; transition: transform .28s var(--ease-spring), opacity .2s; }
form button:hover:enabled { transform: translateY(-1px); } form button:active:enabled { transform: scale(.955); } form button:disabled { opacity: .45; }
.quick { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; } .quick .chip { min-height: 38px; padding: 0 16px; font-size: 13px; } .emoji { font-size: 1.1em; line-height: 1; }

.grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 20px; }
.w7 { grid-column: span 7; } .w5 { grid-column: span 5; } .w8 { grid-column: span 8; } .w4 { grid-column: span 4; }
.bento:not(.mini) { display: flex; flex-direction: column; justify-content: space-between; gap: 22px; }
.top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; } .top > div { min-width: 0; }
h2 { margin-top: 13px; font-size: 18px; letter-spacing: -.01em; } .small-title { margin: 0; font-size: 16px; } .bento.chats { justify-content: flex-start; }
.bento p { margin-top: 6px; font-size: 13.5px; line-height: 1.7; }
.go { flex: none; display: inline-flex; align-items: center; gap: 7px; padding: 4px 13px; border: 1px solid var(--border); border-radius: 99px; font-size: 12px; } .round { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; } .gos { flex: none; display: flex; align-items: center; gap: 10px; } .all { font-size: 12.5px; color: var(--accent); }
.tiers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.tiers > div { padding: 15px 17px; border: 1px solid var(--border); border-radius: 12px; background: color-mix(in srgb, var(--surface-2) 72%, transparent); backdrop-filter: blur(6px); }
.tiers small { display: block; color: var(--tier); font-size: 12.5px; font-weight: 600; } .tiers b { display: block; margin-top: 5px; font-size: 22px; line-height: 1.4; color: var(--text-h); } .tiers b i { margin-left: 6px; font-size: 12px; font-style: normal; font-weight: 400; color: var(--text); } .tiers span { display: block; margin-top: 6px; font-size: 13px; color: var(--text-h); }
.foods { display: flex; flex-wrap: wrap; gap: 10px; }
.foods button { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 15px; border: 1px solid var(--border); border-radius: 11px; background: var(--surface-2); color: var(--text-h); font-size: 12.5px; transition: transform .28s var(--ease-spring), border-color .2s; }
.foods .dice { border-color: transparent; background: var(--brand-grad); color: #fff; font-weight: 600; }
.games { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; }
.games button { display: grid; justify-items: center; gap: 10px; padding: 16px 8px 13px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-2); color: var(--text-h); transition: transform .28s var(--ease-spring), border-color .2s; }
.games :deep(.art) { width: 48px; height: 36px; } .games span { font-size: 12.5px; font-weight: 550; white-space: nowrap; }
.recent { display: grid; gap: 10px; } .recent button { display: flex; align-items: center; gap: 11px; min-height: 44px; padding: 0 15px; border: 1px solid var(--border); border-radius: 11px; background: var(--surface-2); color: var(--text-h); font-size: 13px; text-align: left; transition: transform .28s var(--ease-spring), border-color .2s; } .recent svg { color: var(--accent); } .recent span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .recent i { height: 44px; } .recent p { padding-bottom: 6px; }
@media (hover: hover) { .foods button:hover, .games button:hover, .recent button:hover { border-color: var(--accent-border); transform: translateY(-1px); } }
.foods button:active, .games button:active, .recent button:active { transform: scale(.955); }
.mini { display: flex; align-items: center; gap: 17px; padding: 20px 22px; } .mini > div { min-width: 0; } h3 { font-size: 15px; } .mini p { margin-top: 3px; line-height: 1.6; }
.glyph { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 13px; background: var(--accent-bg); color: var(--accent); }
.clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 24px; margin-top: 44px; font-size: 12px; color: var(--text); }
@media (max-width: 900px) { .w7, .w5, .w8, .w4 { grid-column: span 12; } .mini { grid-column: span 4; flex-direction: column; align-items: flex-start; gap: 10px; } }
@media (max-width: 640px) {
  .hero { gap: 20px; margin-bottom: 30px; padding-top: 14px; } .grid { gap: 16px; }
  .quick { gap: 9px 8px; } .quick .chip { min-height: 40px; padding: 0 12px; font-size: 12.5px; gap: 6px; }
  .tiers { gap: 10px; } .tiers > div { padding: 13px 12px; }
  .games { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; } .foods button { min-height: 40px; } .recent button { min-height: 46px; } .recent i { height: 46px; }
  .mini { grid-column: span 12; flex-direction: row; align-items: center; } .foot { justify-content: center; text-align: center; }
}
</style>
