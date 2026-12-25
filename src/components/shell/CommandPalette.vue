<script setup lang="ts">
import { Archive, AudioLines, BookOpen, Bug, Camera, ChefHat, CloudRain, Coffee, Disc3, Dices, Flower2, Gamepad2, GraduationCap, Hourglass, House, KeyRound, Keyboard, Leaf, MessageCircle, Moon, Music4, Palette, Plus, Refrigerator, ScrollText, Search, Settings, Stamp, StickyNote, TableProperties, User, Volume2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from '../../composables/useToast'
import { useCover } from '../../design-system/rest'
import { feast, season, SEASON_META, SEASONS, setSeason } from '../../design-system/season'
import { soundOn } from '../../design-system/sound'
import { toggleTheme } from '../../design-system/theme'
import { GAMES } from '../../games/catalog'
import { usePreset, SEASON_DISC } from '../toys/ambience'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { mothCall, ORNAMENTS, ornament, pours, putOut, setWeather, SKIES, weatherPref, type OrnamentKind, type WeatherPref } from '../desk/deskLife'

const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const query = ref('')
const index = ref(0)
const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)

interface Item { label: string; hint: string; icon: Component; keywords?: string; run: () => void }
const go = (path: string) => () => { void router.push(path) }
const items = computed<Item[]>(() => [
  { label: '新对话', hint: '书房', icon: Plus, keywords: 'chat new 方糖', run: go('/chat') },
  { label: '客厅', hint: '前往', icon: House, keywords: '首页 home', run: go('/') },
  { label: '开桌', hint: '前往', icon: Gamepad2, keywords: '游戏大厅 桌游 games', run: go('/games') },
  { label: '厨房', hint: '前往', icon: ChefHat, keywords: '生活 今晚吃什么 kitchen', run: go('/kitchen') },
  { label: '书房', hint: '前往', icon: BookOpen, keywords: '学习 study', run: go('/study') },
  { label: '桌灵助手', hint: '书房', icon: MessageCircle, keywords: 'ai chat 对话 方糖', run: go('/chat') },
  { label: '高考志愿查询', hint: '书房', icon: GraduationCap, keywords: 'gaokao 冲稳保', run: go('/gaokao') },
  { label: '分数位次换算', hint: '书房', icon: TableProperties, keywords: '一分一段 等效分', run: go('/gaokao/convert') },
  { label: '志愿草稿表', hint: '书房', icon: TableProperties, run: go('/gaokao/volunteer') },
  { label: '院校总表', hint: '书房', icon: Search, run: go('/gaokao/catalog') },
  ...GAMES.map((game) => ({ label: game.name, hint: '游戏', icon: Gamepad2, keywords: `${game.id} ${game.tagline}`, run: go(`/games/${game.id}`) })),
  { label: '白噪音调音台', hint: '桌面小玩具', icon: AudioLines, keywords: '番茄钟 专注', run: go('/life/ambience') },
  { label: '8-bit 节拍器', hint: '桌面小玩具', icon: Music4, run: go('/life/beat') },
  { label: '像素画板', hint: '桌面小玩具', icon: Palette, run: go('/life/pixel') },
  { label: '打字竞技场（单人冲榜）', hint: '桌面小玩具', icon: Keyboard, run: go('/games/typing') },
  { label: '冰箱清道夫 / 今天吃什么', hint: '厨房', icon: Refrigerator, keywords: '食材 老虎机', run: go('/life/fridge') },
  { label: '猜猜这道菜', hint: '厨房', icon: ChefHat, keywords: 'wordle 每日', run: go('/life/wordle') },
  { label: '美食打卡', hint: '厨房', icon: Camera, keywords: '做饭 照片 菜谱', run: go('/life/checkins') },
  { label: '亲友手账本', hint: '客厅', icon: StickyNote, keywords: '手账 留言 便条 语音 翻页', run: go('/life/wall') },
  { label: '亲友手账刊', hint: '厨房', icon: BookOpen, keywords: '月刊 年度 纪念册', run: go('/life/zine') },
  { label: '掷骰子 / 抛硬币', hint: '桌面小物', icon: Dices, keywords: '决定 谁先手 洗碗', run: () => { ui.deciderOpen = true } },
  { label: '玻璃沙漏', hint: '桌面小物', icon: Hourglass, keywords: '计时 倒计时 煮面', run: () => { ui.hourglassOpen = true } },
  { label: '桌子的抽屉', hint: '桌面小物', icon: Archive, keywords: '票根 徽章 纸带 八音盒 御神签 收藏', run: () => { ui.drawerOpen = true } },
  { label: '今日御神签', hint: '桌面小物', icon: ScrollText, keywords: '抽签 运势', run: () => { ui.omikujiOpen = true } },
  { label: `黑胶唱机：${season.value ? SEASON_DISC[season.value].name : '壁炉柴火'}`, hint: '桌面小物', icon: Disc3, keywords: '白噪音 音乐 氛围', run: () => { usePreset(SEASON_DISC[season.value ?? 'winter'].mix) } },
  { label: '泡一杯热茶', hint: '桌面小物', icon: Coffee, keywords: '茶印 茶渍 水渍 tea', run: () => { pours.value++; toast.success('热茶放下了，四大空间的桌面上多了一圈水渍', { silent: true }) } },
  ...(Object.keys(ORNAMENTS) as OrnamentKind[]).filter((k) => k !== ornament.value).map((k) => ({ label: `桌角摆上${ORNAMENTS[k].name}`, hint: '桌面小物', icon: Flower2, keywords: `摆件 解压 ${ORNAMENTS[k].hint}`, run: () => putOut(k) })),
  ...(ornament.value ? [{ label: `把${ORNAMENTS[ornament.value].name}收回抽屉`, hint: '桌面小物', icon: Flower2, keywords: '摆件', run: () => putOut(null) }] : []),
  ...(Object.keys(SKIES) as WeatherPref[]).filter((k) => k !== weatherPref.value).map((k) => ({ label: `窗外换成：${SKIES[k].name}`, hint: '桌面小物', icon: CloudRain, keywords: '天气 窗影 weather', run: () => setWeather(k) })),
  { label: mothCall.value === 'on' ? '送走小飞虫' : season.value === 'summer' ? '放一只萤火虫' : '放一只飞蛾', hint: '桌面小物', icon: Bug, keywords: '深夜 moth firefly', run: () => { mothCall.value = mothCall.value === 'on' ? 'off' : 'on' } },
  { label: '盖一张藏书票', hint: '桌面小物', icon: Stamp, keywords: '朱砂 印章 印谱', run: () => { ui.drawerView = 'plates'; ui.drawerOpen = true } },
  { label: '翻到桌底看看', hint: '桌面小物', icon: Archive, keywords: '桌底 刻字 统计 暗语', run: () => { ui.drawerView = 'under'; ui.drawerOpen = true } },
  // 过年那几天换不了季，就不列出来
  ...(feast.value ? [] : [...SEASONS.map((s) => ({ label: `换成${SEASON_META[s].name}季`, hint: '四季', icon: Leaf, keywords: 'season 季节 主题', run: () => { setSeason(s); toast.success(SEASON_META[s].toast) } })),
  { label: '季节跟随月份', hint: '四季', icon: Leaf, keywords: 'season auto 自动', run: () => { setSeason('auto'); toast.success('四季物候跟着月份走') } }]),
  { label: '切换昼夜', hint: '操作', icon: Moon, keywords: 'dark light theme 明暗 主题', run: () => toggleTheme({ x: innerWidth / 2, y: 0 }) },
  { label: soundOn.value ? '关闭音效' : '开启音效', hint: '操作', icon: Volume2, keywords: 'sound mute', run: () => { soundOn.value = !soundOn.value } },
  { label: '设置与关于', hint: '操作', icon: Settings, run: () => { ui.settingsOpen = true } },
  auth.isLoggedIn
    ? { label: '个人中心', hint: '前往', icon: User, keywords: '成就 徽章 头像', run: go('/me') }
    : { label: '登录 / 注册', hint: '操作', icon: KeyRound, run: () => ui.requireLogin() },
])
const results = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return items.value.filter((item) => words.every((w) => `${item.label} ${item.hint} ${item.keywords ?? ''}`.toLowerCase().includes(w)))
})
watch(query, () => { index.value = 0 })

function choose(item?: Item) {
  if (!item) return
  emit('close')
  item.run()
}
async function move(step: number) {
  const n = results.value.length
  if (!n) return
  index.value = (index.value + step + n) % n
  await nextTick()
  list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
}
const exit = ref<HTMLButtonElement | null>(null)
/** 面板里只有输入框和关闭按钮能获得焦点，Tab 在两者之间循环，不跑到背后的页面 */
function cycle() { (document.activeElement === input.value ? exit.value : input.value)?.focus() }
let opener: HTMLElement | null = null
useCover(() => true, () => () => emit('close'))
onMounted(() => { opener = document.activeElement as HTMLElement | null; input.value?.focus() })
onBeforeUnmount(() => opener?.focus?.({ preventScroll: true }))
</script>

<template>
  <Teleport to="body">
    <div class="scrim" @click.self="emit('close')" @keydown.esc="emit('close')" @keydown.tab.prevent="cycle">
      <div class="palette" role="dialog" aria-modal="true" aria-label="命令面板">
        <header><span>快速跳转</span><button ref="exit" type="button" @click="emit('close')">ESC</button></header>
        <label class="search">
          <Search :size="18" aria-hidden="true" />
          <input
            ref="input" v-model="query" placeholder="找游戏、找页面、掏个骰子…" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-label="搜索页面、游戏或操作"
            @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="!$event.isComposing && $event.keyCode !== 229 && choose(results[index])"
          />
        </label>
        <ul id="palette-list" ref="list" role="listbox">
          <li v-for="(item, i) in results" :key="item.label" role="option" :aria-selected="i === index" @pointermove="index = i" @click="choose(item)">
            <component :is="item.icon" :size="17" aria-hidden="true" /><span>{{ item.label }}</span><small>{{ item.hint }}</small>
          </li>
          <li v-if="!results.length" class="none">没有匹配「{{ query }}」的结果</li>
        </ul>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: 120; display: grid; place-items: start center; padding: min(12dvh, 120px) 16px 16px; background: var(--scrim); backdrop-filter: blur(3px); animation: fade .15s; }
.palette { width: 100%; max-width: 520px; max-height: min(480px, 72dvh); display: flex; flex-direction: column; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-float); animation: drop .34s var(--ease-spring); }
header { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 10px 22px; color: var(--text); font-size: 12px; font-weight: 550; } header button { padding: 2px 7px; border: 0; border-radius: 5px; background: var(--surface-2); color: var(--text); font: 11px/1.6 var(--mono); }
.search { display: flex; align-items: center; gap: 14px; padding: 0 22px; border-bottom: 1px solid var(--border); color: var(--text); }
input { flex: 1; min-width: 0; height: 54px; border: 0; outline: 0; background: transparent; color: var(--text-h); font-size: 16px; }
ul { margin: 0; padding: 10px; list-style: none; overflow: auto; }
li { display: flex; align-items: center; gap: 14px; min-height: 42px; padding: 0 13px; border-radius: 11px; color: var(--text-h); font-size: 14px; cursor: pointer; }
li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
li small { color: var(--text-faint); font-size: 12px; }
li svg { color: var(--text); }
li[aria-selected='true'] { background: var(--accent-soft); font-weight: 700; } li[aria-selected='true'] svg { color: var(--accent); }
.none { justify-content: center; color: var(--text); cursor: default; }
@keyframes fade { from { opacity: 0; } }
@keyframes drop { from { transform: translateY(-14px) scale(.97); } }
</style>
