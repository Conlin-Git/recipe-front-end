/** 桌面小生态共用的开关：窗外天气、桌角摆件、飞蛾、镇纸。只放数据，不带界面，外壳可以直接引用。 */
import { ref, shallowRef } from 'vue'
import { isRecord, readBox, within, writeBox } from '../../utils/localBox'
import type { Sky } from '../shell/windowLight'
import type { IconName } from '../ui/handIcons'

// ---- 窗外的天气。自动：白天树影、夜里月光，放着雨声就下雨 ----
export type WeatherPref = 'auto' | Sky
export const SKIES: Record<WeatherPref, { icon: IconName; name: string }> = { auto: { icon: 'window', name: '跟着时间' }, sun: { icon: 'sprig', name: '晴天树影' }, rain: { icon: 'rain', name: '窗上雨痕' }, moon: { icon: 'moon', name: '清冷月影' } }
const WEATHER = 'fz_weather'
export const weatherPref = ref<WeatherPref>(readBox(WEATHER, (v) => (typeof v === 'string' && v in SKIES ? (v as WeatherPref) : 'auto')))
export function setWeather(next: WeatherPref) { weatherPref.value = next; writeBox(WEATHER, next) }

/** 唱机里正放着雨声：由 toys/ambience.ts 写，窗影自动时跟着下雨 */
export const raining = ref(false)

/** 节拍器每响一步加一：青烟跟着颤一下，风车跟着转一点 */
export const beats = ref(0)

// ---- 桌角摆件：默认不摆，从抽屉或快捷面板里拿出来 ----
export type OrnamentKind = 'incense' | 'pinwheel' | 'woodfish' | 'weight'
export const ORNAMENTS: Record<OrnamentKind, { icon: IconName; name: string; hint: string }> = {
  incense: { icon: 'incense', name: '盘香', hint: '一缕青烟，挥挥手会散开' },
  pinwheel: { icon: 'pinwheel', name: '折纸风车', hint: '点一下，吹口气' },
  woodfish: { icon: 'woodfish', name: '小木鱼', hint: '敲一下，心静一点' },
  weight: { icon: 'weight', name: '黄铜镇纸', hint: '按住，压稳飘着的东西' },
}
export interface Spot { right: boolean; y: number }
const ORNAMENT = 'fz_ornament'
const placed = readBox(ORNAMENT, (v) => ({
  kind: isRecord(v) && typeof v.kind === 'string' && v.kind in ORNAMENTS ? (v.kind as OrnamentKind) : null,
  spot: { right: isRecord(v) && v.right === true, y: within(isRecord(v) ? v.y : null, 0.2, 0.9, 0.72) },
}))
export const ornament = ref<OrnamentKind | null>(placed.kind)
export const ornamentSpot = ref<Spot>(placed.spot)
const keep = () => writeBox(ORNAMENT, { kind: ornament.value, ...ornamentSpot.value })
export function putOut(kind: OrnamentKind | null) { ornament.value = kind; if (kind !== 'weight') weighted.value = false; keep() }
export function moveOrnament(spot: Spot) { ornamentSpot.value = spot; keep() }
/** 镇纸按着：飘着的落叶、浮尘、便条都先停一停 */
export const weighted = ref(false)

// ---- 飞蛾和萤火虫：深夜暖灯下自己来，也可以叫来或赶走，只管这一次打开 ----
export const mothCall = ref<'auto' | 'on' | 'off'>('auto')
/** 自己来的概率。每次打开页面只掷一次 */
export const MOTH_CHANCE = 0.35
export const mothLuck = Math.random() < MOTH_CHANCE

/** 手动泡一杯茶：每加一就多一圈茶印 */
export const pours = ref(0)
/** 已经倒出来的有几杯：茶印那一层重新挂上时，只补没倒的 */
export const served = { cups: 0 }

// ---- 敲桌子：人在联机房间里时，由房间页登记怎么传给全桌；坐标是占屏幕的比例，0–1 ----
export const knockRelay = shallowRef<((x: number, y: number) => void) | null>(null)
