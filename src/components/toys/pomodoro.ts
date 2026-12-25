/** 番茄钟：用绝对时间计时，切后台、锁屏、换页面都不会走慢。 */
import { computed, reactive } from 'vue'
import { play } from '../../design-system/sound'
import { toast } from '../../composables/useToast'

export type Phase = 'focus' | 'rest'
export const LENGTHS = [15, 25, 45]
const KEY = 'afu_pomodoro'
const day = () => new Date().toLocaleDateString('sv')
function restore() { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { minutes: LENGTHS.includes(v.minutes) ? v.minutes as number : 25, done: v.day === day() ? Number(v.done) || 0 : 0 } } catch { return { minutes: 25, done: 0 } } }
const saved = restore()
export const pomodoro = reactive({ phase: 'focus' as Phase, minutes: saved.minutes, running: false, endsAt: 0, left: saved.minutes * 60_000, done: saved.done })
export const total = computed(() => (pomodoro.phase === 'focus' ? pomodoro.minutes : pomodoro.minutes >= 45 ? 10 : 5) * 60_000)
/** 数的是哪一天的：页面开着过了零点，要从零数起 */
let today = day()
function roll() { if (today !== day()) { today = day(); pomodoro.done = 0 } }
const save = () => { roll(); try { localStorage.setItem(KEY, JSON.stringify({ minutes: pomodoro.minutes, done: pomodoro.done, day: today })) } catch { /* 忽略 */ } }
let timer: ReturnType<typeof setInterval> | undefined

/** 切走了也能知道到点了。先用网页自己的通知，点了能回到这一页；安卓不许网页直接弹，再交给离线脚本；都不行就算了 */
async function notify(text: string) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return
  // 上一条没划掉也要再响一次，不然只是静静地换了字
  const options = { icon: '/icon-192.png', tag: 'pomodoro', renotify: true } as NotificationOptions
  try { const note = new Notification(text, options); note.onclick = () => { focus(); note.close() }; return } catch { /* 交给离线脚本 */ }
  try { await (await navigator.serviceWorker?.getRegistration())?.showNotification(text, options) } catch { /* 页面里已经有提示和声音 */ }
}

function tick() {
  pomodoro.left = Math.max(0, pomodoro.endsAt - Date.now())
  if (pomodoro.left > 0) return
  const focus = pomodoro.phase === 'focus'
  if (focus) { roll(); pomodoro.done++; save() }
  pause()
  pomodoro.phase = focus ? 'rest' : 'focus'
  pomodoro.left = total.value
  play('win')
  const text = focus ? '专注完成，起来走走' : '休息好了，再来一轮'
  toast.success(text)
  void notify(text)
}
export function start() {
  pomodoro.running = true
  pomodoro.endsAt = Date.now() + pomodoro.left
  clearInterval(timer)
  timer = setInterval(tick, 250)
  if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => {})
}
export function pause() { pomodoro.running = false; clearInterval(timer) }
export function reset(phase: Phase = 'focus') { pause(); pomodoro.phase = phase; pomodoro.left = total.value }
export function setMinutes(minutes: number) { pomodoro.minutes = minutes; save(); reset() }
