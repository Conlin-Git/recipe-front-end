/**
 * 摇铃开桌：点顶栏的小铜铃，或者摇一摇手机。
 * 只有正在看的联机桌可以互相提醒。首页、暂离和单机只在本机反馈。
 */
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { bellRipple, comicPop, confettiRain, pointOf, TINTS } from '../design-system/comicPop'
import { festival } from '../design-system/season'
import { play, vibrate } from '../design-system/sound'
import { allowBellTap, type TableBell } from '../games/social/dinnerBell'
import { useUiStore } from '../stores/ui'
import { trackAct } from './useAchievements'
import { toast } from './useToast'

/** 当前所在的联机房间，由 GamePage 登记 */
export const tableBell = shallowRef<TableBell | null>(null)
export const ringing = ref(false)

export function toggleTableBell() {
  if (tableBell.value) toast.success(tableBell.value.toggle(), { silent: true })
}

const isNewYear = () => festival.value === 'eve' || festival.value === 'newyear'

export function ringBell(from: Event | Element | null) {
  const now = performance.now(), bell = tableBell.value
  if (document.hidden || !allowBellTap(bell, now)) return
  const ui = useUiStore(), at = pointOf(from)
  ringing.value = false
  requestAnimationFrame(() => { ringing.value = true })
  play('bell')
  vibrate([12, 40, 12])
  bellRipple(at)
  if (isNewYear()) { play('blast'); confettiRain(['#d94a2b', '#f6d365', '#c4821a', '#ef6a46'], 36); comicPop({ x: at.x, y: at.y + 26 }, '噼里啪啦🧨', TINTS.accent) } else comicPop({ x: at.x, y: at.y + 26 }, '叮铃铃🔔', TINTS.brass)
  trackAct('bell')
  if (bell) {
    toast.success(bell.send(now), { silent: true })
  } else {
    ui.say = '🔔 饭铃响啦！这里只有你能听到。'
    toast.success('仅自己可见，回到联机桌才能提醒同桌', { silent: true })
  }
}

// ---- 摇一摇：第一次点铃铛时才去要权限，不点就完全不监听 ----
let listening = false
let lastShake = 0
function onMotion(e: DeviceMotionEvent) {
  const a = e.accelerationIncludingGravity
  if (!a) return
  const force = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)
  // 静止时约 9.8，用力甩一下会过 26
  if (force < 26 || Date.now() - lastShake < 1500 || document.hidden) return
  lastShake = Date.now()
  ringBell(document.querySelector('.bell-btn'))
}
export async function listenShake() {
  if (listening || !matchMedia('(pointer: coarse)').matches || typeof DeviceMotionEvent === 'undefined') return
  listening = true
  const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
  try { if (ask && (await ask()) !== 'granted') return } catch { listening = false; return }
  addEventListener('devicemotion', onMotion)
}
export const useShake = () => onBeforeUnmount(() => { removeEventListener('devicemotion', onMotion); listening = false })
