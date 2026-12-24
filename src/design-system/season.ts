/**
 * 四季物候：默认跟着设备的月份走，也可以手动定在某一季或关掉。
 * 写到 <html data-season>，卡片描边、底栏细边、桌灵换装、输入框小景都由样式跟着变；关闭时不写，全站回到无季节的样子。
 */
import { computed, ref, watch, type Ref } from 'vue'
import type { BaseIcon } from '../components/ui/handIcons'
import type { Point } from './comicPop'
import { festivalOf, isNight } from './festival'
import { reducedMotion } from './motion'
import { paintSeason } from './seasonTexture'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type SeasonPref = 'auto' | Season | 'off'
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const SEASON_META: Record<Season, { icon: BaseIcon; name: string; toast: string; line: string; spark: string }> = {
  spring: { icon: 'sakura', name: '春', toast: '已切至春季：樱吹雪与新芽', line: '春天来啦！方糖戴上小樱花发卡等你开局🌸', spark: '#e66487' },
  summer: { icon: 'beach', name: '夏', toast: '已切至夏季：清凉气泡与玻璃风铃', line: '夏天好热呀，点点输入框右上角的风铃降降温🎐', spark: '#2d82b9' },
  autumn: { icon: 'maple', name: '秋', toast: '已切至秋季：银杏红枫与焦糖手账', line: '秋天适合围着方桌炖一锅热乎乎的红烧肉🍁', spark: '#d4951a' },
  winter: { icon: 'snowman', name: '冬', toast: '已切至冬季：轻量落雪与红围巾雪人', line: '下雪啦！方糖围好红围巾了，点点输入框上的小雪人❄️', spark: '#8ec5fc' },
}

const KEY = 'fz_season'
export const seasonOfMonth = (month: number): Season => (month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn')
function saved(): SeasonPref {
  try { const v = localStorage.getItem(KEY) as SeasonPref | null; return v && (v === 'auto' || v === 'off' || (SEASONS as string[]).includes(v)) ? v : 'auto' } catch { return 'auto' }
}

/** 开着页面过夜、跨月也要跟上，所以日期是会更新的 */
const today = ref(new Date())
export const seasonPref = ref<SeasonPref>(saved())
export const season = computed<Season | null>(() => (seasonPref.value === 'off' ? null : seasonPref.value === 'auto' ? seasonOfMonth(today.value.getMonth()) : seasonPref.value))
export const festival = computed(() => (seasonPref.value === 'off' ? null : festivalOf(today.value)))
export const night = computed(() => isNight(today.value))

/** 点按换季时的触点：季节色从这里晕开；从设置里改、到月份自动换都没有 */
let touched: Point | null = null
export function setSeason(next: SeasonPref, from?: Point) {
  touched = from ?? null
  seasonPref.value = next
  try { localStorage.setItem(KEY, next) } catch { /* 不可写时只在本次生效 */ }
}
/** 顶栏胶囊：春夏秋冬轮着看；转到当月本来的季节时回到自动跟随 */
export function cycleSeason(from?: Point): Season {
  const next = SEASONS[(SEASONS.indexOf(season.value ?? 'winter') + 1) % SEASONS.length]!
  setSeason(next === seasonOfMonth(today.value.getMonth()) ? 'auto' : next, from)
  return next
}

/** 纹理要分明暗各画一套，所以把主题传进来；不直接引用 theme.ts，桌灵等小组件单独使用时就不会带上它的副作用 */
export function installSeason(theme: Ref<'light' | 'dark'>) {
  const root = document.documentElement
  // 每次都读当下的季节和主题：晚一拍才轮到的旧任务，也只会写成最新的样子
  const dress = () => {
    const now = season.value
    if (now) root.dataset.season = now; else delete root.dataset.season
    paintSeason(now, theme.value === 'dark')
  }
  watch([season, theme], () => {
    const from = touched
    touched = null
    if (from && season.value && !document.hidden && !reducedMotion()) void soak(from, SEASON_META[season.value].spark, dress); else dress()
  }, { immediate: true })
  watch(festival, (now) => { if (now) root.dataset.festival = now; else delete root.dataset.festival }, { immediate: true })
  setInterval(() => { today.value = new Date() }, 60_000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) today.value = new Date() })
}

/** 水彩用到时才下载；网慢就不等，直接换色 */
async function soak(from: Point, color: string, dress: () => void) {
  const paint = await Promise.race([import('./seasonBloom').catch(() => null), new Promise<null>((r) => setTimeout(r, 180, null))])
  if (paint) paint.bloom(from, color, dress); else dress()
}
