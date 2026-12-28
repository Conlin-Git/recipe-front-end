import type { Unlocked } from '../api/rooms'
import { confettiRain } from '../design-system/comicPop'
import { celebrate } from '../design-system/motion'
import { play } from '../design-system/sound'
import { useAuthStore } from '../stores/auth'
import { toast } from './useToast'

/** 解锁成就时才用得上，不算进首屏 */
const unlock = async (code: string) => (await import('../api/rooms')).unlockAchievement(code)

/** 新成就提示：弹条 + 彩带。 */
export function announceUnlocked(list: Unlocked[] | undefined) {
  if (!list?.length) return
  for (const item of list) toast.success(`解锁成就「${item.name}」：${item.desc}`)
  play('success')
  void celebrate()
}
/** 触发行为型成就；游客与失败都静默忽略。 */
export async function earn(code: string) {
  if (!useAuthStore().isLoggedIn) return
  try { announceUnlocked(await unlock(code)) } catch { /* 成就是锦上添花，失败不打扰用户 */ }
}

/** 站内的小彩蛋互动：摸头、投喂、摇铃、抽签、盲抽、拉灯绳、刮金箔、翻桌底……集齐三种算「方桌探索家」 */
export type Discovery = 'pet' | 'feed' | 'note' | 'gacha' | 'slot' | 'season' | 'prop' | 'cord' | 'bell' | 'omikuji' | 'hourglass' | 'dice' | 'vinyl' | 'scratch' | 'stamp' | 'under' | 'tape' | 'fidget' | 'clip'
const FOUND_KEY = 'fz_found', SENT_KEY = 'fz_found_sent', NEED = 3
let found: Set<string> | null = null
function readFound() { try { const v = JSON.parse(localStorage.getItem(FOUND_KEY) ?? '[]'); return new Set<string>(Array.isArray(v) ? v : []) } catch { return new Set<string>() } }
export function trackAct(key: Discovery) {
  found ??= readFound()
  if (found.has(key)) return
  found.add(key)
  try { localStorage.setItem(FOUND_KEY, JSON.stringify([...found])) } catch { /* 只影响下次打开时重新计数 */ }
  if (found.size !== NEED) return
  // 让当前这一下的动画先放完
  setTimeout(() => {
    play('win')
    confettiRain()
    toast.success(`成就解锁：方桌探索家（已体验 ${NEED} 项彩蛋互动！）`, { silent: true, duration: 3600 })
    void syncFound()
  }, 650)
}
/** 集齐了就把徽章记到账号上：没登录时集齐的，登录后补记。提示在集齐那一刻已经给过，这里不再出声。 */
export async function syncFound() {
  const auth = useAuthStore(), id = auth.isLoggedIn ? auth.user?.id : undefined
  found ??= readFound()
  if (!id) return
  // 上一个人集齐、已经记到他名下的，不能再给换上来的账号：从头数
  try {
    const owner = localStorage.getItem(SENT_KEY)
    if (owner && owner !== String(id)) { found = new Set(); localStorage.setItem(FOUND_KEY, '[]'); localStorage.removeItem(SENT_KEY) }
  } catch { /* 存储不可用时只数这一次打开的 */ }
  if (found.size < NEED) return
  try {
    if (localStorage.getItem(SENT_KEY) === String(id)) return
    await unlock('explorer')
    localStorage.setItem(SENT_KEY, String(id))
  } catch { /* 成就是锦上添花，下次打开再试 */ }
}
