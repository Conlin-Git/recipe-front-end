/**
 * 摇铃开桌：点顶栏的小铜铃，或者摇一摇手机。
 * 人在联机房间里时，铃声会传给全桌（走房间的转发通道，不落库），其他人看到一条弹幕脉冲。
 */
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { bellRipple, comicPop, confettiRain, pointOf, TINTS } from '../design-system/comicPop'
import { festival } from '../design-system/season'
import { play, vibrate } from '../design-system/sound'
import type { RoomConnection } from '../games/core/connection'
import { useUiStore } from '../stores/ui'
import { trackAct } from './useAchievements'
import { toast } from './useToast'

/** 当前所在的联机房间，由 GamePage 登记 */
export const bellRoom = shallowRef<RoomConnection | null>(null)
export const ringing = ref(false)
const COOLDOWN = 3000
let last = -Infinity

const isNewYear = () => festival.value === 'eve' || festival.value === 'newyear'

export function ringBell(from: Event | Element | null) {
  const ui = useUiStore(), at = pointOf(from), now = performance.now()
  ringing.value = false
  requestAnimationFrame(() => { ringing.value = true })
  play('bell')
  vibrate([12, 40, 12])
  bellRipple(at)
  if (isNewYear()) { play('blast'); confettiRain(['#d94a2b', '#f6d365', '#c4821a', '#ef6a46'], 36); comicPop({ x: at.x, y: at.y + 26 }, '噼里啪啦🧨', TINTS.accent) } else comicPop({ x: at.x, y: at.y + 26 }, '叮铃铃🔔', TINTS.brass)
  trackAct('bell')
  const room = bellRoom.value
  if (room && now - last > COOLDOWN) {
    if (room.send({ t: 'relay', ch: 'bell' })) { last = now; toast.success('🔔 铃声传到全桌了', { silent: true }) }
    else toast.error('正在重新连接，铃声没有传出去')
  } else if (!room) {
    ui.say = '🔔 饭铃响啦！进了联机房间再摇，全桌亲友都能听见。'
    toast.success('🔔 摇铃召集：快来方桌开饭 / 开局啦！', { silent: true })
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
