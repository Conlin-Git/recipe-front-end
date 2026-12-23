<script setup lang="ts">
import { AudioLines, Camera, ChefHat, Gamepad2, GraduationCap, House, KeyRound, Keyboard, MessageCircle, Moon, Music4, Palette, Plus, Refrigerator, Search, Settings, Sprout, StickyNote, TableProperties, User, Volume2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { useRouter } from 'vue-router'
import { soundOn } from '../../design-system/sound'
import { toggleTheme } from '../../design-system/theme'
import { GAMES } from '../../games/catalog'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'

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
  { label: '新对话', hint: '对话', icon: Plus, keywords: 'chat new', run: go('/chat') },
  { label: '首页', hint: '前往', icon: House, run: go('/') },
  { label: '对话', hint: '前往', icon: MessageCircle, keywords: 'ai chat', run: go('/chat') },
  { label: '高考志愿查询', hint: '高考', icon: GraduationCap, keywords: 'gaokao 冲稳保', run: go('/gaokao') },
  { label: '分数位次换算', hint: '高考', icon: TableProperties, keywords: '一分一段 等效分', run: go('/gaokao/convert') },
  { label: '志愿草稿表', hint: '高考', icon: TableProperties, run: go('/gaokao/volunteer') },
  { label: '院校总表', hint: '高考', icon: Search, run: go('/gaokao/catalog') },
  { label: '游戏大厅', hint: '前往', icon: Gamepad2, run: go('/games') },
  ...GAMES.map((game) => ({ label: game.name, hint: '游戏', icon: Gamepad2, keywords: `${game.id} ${game.tagline}`, run: go(`/games/${game.id}`) })),
  { label: '生活', hint: '前往', icon: Sprout, run: go('/life') },
  { label: '冰箱清道夫 / 今天吃什么', hint: '生活', icon: Refrigerator, keywords: '食材 老虎机', run: go('/life/fridge') },
  { label: '猜猜这道菜', hint: '生活', icon: ChefHat, keywords: 'wordle 每日', run: go('/life/wordle') },
  { label: '美食打卡', hint: '生活', icon: Camera, keywords: '做饭 照片 菜谱', run: go('/life/checkins') },
  { label: '冰箱贴留言墙', hint: '生活', icon: StickyNote, run: go('/life/wall') },
  { label: '白噪音调音台', hint: '生活', icon: AudioLines, keywords: '番茄钟 专注', run: go('/life/ambience') },
  { label: '8-bit 节拍器', hint: '生活', icon: Music4, run: go('/life/beat') },
  { label: '打字竞技场', hint: '生活', icon: Keyboard, run: go('/life/typing') },
  { label: '像素画板', hint: '生活', icon: Palette, run: go('/life/pixel') },
  { label: '切换明暗主题', hint: '操作', icon: Moon, keywords: 'dark light theme', run: toggleTheme },
  { label: soundOn.value ? '关闭音效' : '开启音效', hint: '操作', icon: Volume2, keywords: 'sound mute', run: () => { soundOn.value = !soundOn.value } },
  { label: '设置', hint: '操作', icon: Settings, run: () => { ui.settingsOpen = true } },
  auth.isLoggedIn
    ? { label: '个人中心', hint: '前往', icon: User, keywords: '成就 头像', run: go('/me') }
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
onMounted(() => { opener = document.activeElement as HTMLElement | null; input.value?.focus() })
onBeforeUnmount(() => opener?.focus?.({ preventScroll: true }))
</script>

<template>
  <Teleport to="body">
    <div class="scrim" @click.self="emit('close')" @keydown.esc="emit('close')" @keydown.tab.prevent="cycle">
      <div class="palette" role="dialog" aria-modal="true" aria-label="命令面板">
        <header><span>⌘K 快速命令面板</span><button ref="exit" type="button" @click="emit('close')">ESC</button></header>
        <label class="search">
          <Search :size="18" aria-hidden="true" />
          <input
            ref="input" v-model="query" placeholder="搜索页面、游戏或操作" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-label="搜索页面、游戏或操作"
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
.scrim { position: fixed; inset: 0; z-index: 120; display: grid; place-items: start center; padding: min(16dvh, 140px) 16px 16px; background: var(--scrim); backdrop-filter: blur(3px); animation: fade .15s; }
.palette { width: 100%; max-width: 520px; max-height: min(480px, 72dvh); display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--border-strong); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-3); animation: drop .34s var(--ease-spring); }
header { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 10px 22px; color: var(--text); font-size: 12px; font-weight: 550; } header button { padding: 2px 7px; border: 0; border-radius: 5px; background: var(--surface-2); color: var(--text); font: 11px/1.6 var(--mono); }
.search { display: flex; align-items: center; gap: 14px; padding: 0 22px; border-bottom: 1px solid var(--border); color: var(--text); }
input { flex: 1; min-width: 0; height: 54px; border: 0; outline: 0; background: transparent; color: var(--text-h); font-size: 16px; }
ul { margin: 0; padding: 10px; list-style: none; overflow: auto; }
li { display: flex; align-items: center; gap: 14px; min-height: 46px; padding: 0 14px; border-radius: 12px; color: var(--text-h); font-size: 14px; cursor: pointer; }
li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
li small { color: var(--text-faint); font-size: 12px; }
li svg { color: var(--text); }
li[aria-selected='true'] { background: var(--accent-bg); } li[aria-selected='true'] svg { color: var(--accent); }
.none { justify-content: center; color: var(--text); cursor: default; }
@keyframes fade { from { opacity: 0; } }
@keyframes drop { from { transform: translateY(-14px) scale(.97); } }
</style>
