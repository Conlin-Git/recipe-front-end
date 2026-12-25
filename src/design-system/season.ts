/**
 * 四季物候：默认跟着设备的月份走，也可以手动定在某一季或关掉。
 * 写到 <html data-season>，卡片描边、底栏细边、桌灵换装、输入框小景都由样式跟着变；关闭时不写，全站回到无季节的样子。
 * 按钮、输入框、下拉这些公共组件的边也跟着换一支笔，见 skins.ts；过年那几天整站另有一套装扮，见 feast.ts。
 */
import { computed, ref, watch, type Ref } from 'vue'
import type { BaseIcon } from '../components/ui/handIcons'
import type { Point } from './comicPop'
import { festivalOf, isNight, springOf } from './festival'
import { reducedMotion } from './motion'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type SeasonPref = 'auto' | Season | 'off'
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']
export const SEASON_META: Record<Season, { icon: BaseIcon; name: string; toast: string; line: string; spark: string }> = {
  spring: { icon: 'sakura', name: '春', toast: '已切至春季：樱吹雪与新芽', line: '春天来啦！方糖戴上小樱花发卡等你开局🌸', spark: '#e66487' },
  summer: { icon: 'beach', name: '夏', toast: '已切至夏季：清凉气泡与玻璃风铃', line: '夏天好热呀，点点输入框右上角的风铃降降温🎐', spark: '#2d82b9' },
  autumn: { icon: 'maple', name: '秋', toast: '已切至秋季：银杏红枫与焦糖手账', line: '秋天适合围着方桌炖一锅热乎乎的红烧肉🍁', spark: '#d4951a' },
  winter: { icon: 'snowman', name: '冬', toast: '已切至冬季：轻量落雪与红围巾雪人', line: '下雪啦！方糖围好红围巾了，点点输入框上的小雪人❄️', spark: '#8ec5fc' },
}

/** 过年那几天顶栏、提示里用的 */
const SPRING_META = { icon: 'fu' as BaseIcon, name: '年', toast: '过年这几天全站都穿年装，过完年再换季', line: '过年啦！点点顶栏的鞭炮，再去开一桌，手气旺旺的🧧', spark: '#d43c22' }

const KEY = 'fz_season'
export const seasonOfMonth = (month: number): Season => (month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn')
function saved(): SeasonPref {
  try { const v = localStorage.getItem(KEY) as SeasonPref | null; return v && (v === 'auto' || v === 'off' || (SEASONS as string[]).includes(v)) ? v : 'auto' } catch { return 'auto' }
}

/** 开着页面过夜、跨月也要跟上，所以日期是会更新的 */
const today = ref(new Date())
export const seasonPref = ref<SeasonPref>(saved())
/** 今天在不在过年的档期里；在的话算除夕还是新年 */
const springDays = computed(() => springOf(today.value))
const TRY_KEY = 'fz_rehearse'
const trying = ref((() => { try { return sessionStorage.getItem(TRY_KEY) === '1' } catch { return false } })())
/** 能不能试穿：平时只有管理员可以，用来提前看效果。由外壳按登录的人告诉这里 */
export const canRehearse = ref(false)
/** 正在试穿：看到的和过年那几天一模一样，只有自己看得到，关掉标签页就脱下 */
export const rehearsing = computed(() => canRehearse.value && trying.value && !springDays.value)
export function rehearse(on: boolean) { trying.value = on; try { if (on) sessionStorage.setItem(TRY_KEY, '1'); else sessionStorage.removeItem(TRY_KEY) } catch { /* 不可写时刷新就没了 */ } }
/** 过年那几天全站统一穿年装，不看各人选了什么；选的那个留着，过完年自动换回去 */
export const feast = computed(() => !!springDays.value || rehearsing.value)
export const season = computed<Season | null>(() => (feast.value ? 'winter' : seasonPref.value === 'off' ? null : seasonPref.value === 'auto' ? seasonOfMonth(today.value.getMonth()) : seasonPref.value))
export const festival = computed(() => (feast.value ? festivalOf(today.value) ?? springDays.value ?? 'newyear' : seasonPref.value === 'off' ? null : festivalOf(today.value)))
/** 眼下这一季（或过年）的名字、图标和提示；四季关掉时没有 */
export const look = computed(() => (feast.value ? SPRING_META : season.value ? SEASON_META[season.value] : null))
/** 正在对局里：公共组件换成一支素墨线，不跟棋盘抢眼。由外壳告诉这里 */
export const atTable = ref(false)
export type SkinName = Season | 'eve' | 'plain'
/** 现在用哪支笔 */
export const skin = computed<SkinName>(() => (!season.value ? 'plain' : feast.value ? 'eve' : atTable.value ? 'plain' : season.value))
export const night = computed(() => isNight(today.value))

/** 点按换季时的触点：季节色从这里晕开；从设置里改、到月份自动换都没有 */
let touched: Point | null = null
/** 过年那几天换不了，点了也不改掉原来选的 */
export function setSeason(next: SeasonPref, from?: Point) {
  if (feast.value) return
  touched = from ?? null
  seasonPref.value = next
  try { localStorage.setItem(KEY, next) } catch { /* 不可写时只在本次生效 */ }
}
/** 顶栏胶囊：春夏秋冬轮着看；转到当月本来的季节时回到自动跟随 */
export function cycleSeason(from?: Point): Season {
  if (feast.value) return 'winter'
  const next = SEASONS[(SEASONS.indexOf(season.value ?? 'winter') + 1) % SEASONS.length]!
  setSeason(next === seasonOfMonth(today.value.getMonth()) ? 'auto' : next, from)
  return next
}

/** 不抢首屏的那部分：卡片纹理、笔触、过年的摆设。没下载好之前各组件显示自己原来的描边 */
let extras: { pen: typeof import('./skins'); tex: typeof import('./seasonTexture'); undo?: () => void } | null = null
let redress: (() => void) | undefined
/** 外壳挂好、页面闲下来以后叫一次。没下载成就一直用原来的样子 */
export async function warmSeason() {
  if (extras) return
  try {
    const [pen, tex] = await Promise.all([import('./skins'), import('./seasonTexture')])
    extras = { pen, tex }
    redress?.()
  } catch { /* 下次打开再说 */ }
}

/** 纹理要分明暗各画一套，所以把主题传进来；不直接引用 theme.ts，桌灵等小组件单独使用时就不会带上它的副作用 */
export function installSeason(theme: Ref<'light' | 'dark'>) {
  const root = document.documentElement
  // 每次都读当下的季节和主题：晚一拍才轮到的旧任务，也只会写成最新的样子
  const dress = () => {
    const now = season.value, dark = theme.value === 'dark'
    if (now) root.dataset.season = now; else delete root.dataset.season
    extras?.tex.paintSeason(now, dark)
    extras?.pen.wear(skin.value, dark)
    void decorate()
  }
  /** 过年的摆设单独一份，不在档期里就不下载 */
  async function decorate() {
    if (!extras) return
    if (!feast.value) { extras.undo?.(); return }
    const m = await import('./feast').catch(() => null)
    if (!m) return
    extras.undo = m.takeDown
    // 等下载的工夫可能又换走了
    if (feast.value) m.hang(theme.value === 'dark')
  }
  watch([season, theme, skin], () => {
    const from = touched
    touched = null
    if (from && look.value && !document.hidden && !reducedMotion()) void soak(from, look.value.spark, dress); else dress()
  }, { immediate: true })
  redress = dress
  watch(festival, (now) => { if (now) root.dataset.festival = now; else delete root.dataset.festival }, { immediate: true })
  setInterval(() => { today.value = new Date() }, 60_000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) today.value = new Date() })
}

/** 水彩用到时才下载；网慢就不等，直接换色 */
async function soak(from: Point, color: string, dress: () => void) {
  const paint = await Promise.race([import('./seasonBloom').catch(() => null), new Promise<null>((r) => setTimeout(r, 180, null))])
  if (paint) paint.bloom(from, color, dress); else dress()
}
