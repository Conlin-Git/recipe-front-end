import { unlockAchievement, type Unlocked } from '../api/rooms'
import { celebrate } from '../design-system/motion'
import { play } from '../design-system/sound'
import { useAuthStore } from '../stores/auth'
import { toast } from './useToast'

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
  try { announceUnlocked(await unlockAchievement(code)) } catch { /* 成就是锦上添花，失败不打扰用户 */ }
}
