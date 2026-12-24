/**
 * 热闹程度：一个总闸管住全站自己会动的东西。
 *
 * 安静：只留点按的反馈，飘的、晃的、自己跑出来的都收起来；标准：平常的样子；热闹：小动物和偷玩来得更勤。
 * 只管「没人碰也在动」的。点了才有的反馈、对局里表示状态的动画不归它管。
 * 手机快没电时临时按安静走，充上电自己恢复。写到 <html data-lively>，样式里的循环动画跟着停。
 */
import { computed, ref, watch } from 'vue'
import { reducedMotion } from './motion'

export type Lively = 'quiet' | 'normal' | 'lively'
export const LIVELY: Array<{ value: Lively; label: string }> = [{ value: 'quiet', label: '安静' }, { value: 'normal', label: '标准' }, { value: 'lively', label: '热闹' }]
const KEY = 'fz_lively'
const LOW = 0.2

function saved(): Lively { try { const v = localStorage.getItem(KEY); return v === 'quiet' || v === 'lively' ? v : 'normal' } catch { return 'normal' } }
export const livelyPref = ref<Lively>(saved())
/** 快没电了，又没在充 */
export const drained = ref(false)
/** 现在真正生效的那一档 */
export const lively = computed<Lively>(() => (drained.value ? 'quiet' : livelyPref.value))
export function setLively(next: Lively) { livelyPref.value = next; try { localStorage.setItem(KEY, next) } catch { /* 不可写时只在本次生效 */ } }

/** 能不能放「自己动起来」的东西：不是安静档，系统也没要求减弱动效 */
export const ambient = () => lively.value !== 'quiet' && !reducedMotion()

interface Battery extends EventTarget { level: number; charging: boolean }
export function installLively() {
  watch(lively, (now) => { document.documentElement.dataset.lively = now }, { immediate: true })
  // 只有安卓和电脑上的部分浏览器给得出电量，给不出就不管
  const ask = (navigator as { getBattery?: () => Promise<Battery> }).getBattery
  ask?.call(navigator).then((battery) => {
    const look = () => { drained.value = !battery.charging && battery.level <= LOW }
    look()
    battery.addEventListener('levelchange', look)
    battery.addEventListener('chargingchange', look)
  }, () => {})
}
