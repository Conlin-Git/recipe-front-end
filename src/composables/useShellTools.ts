/** 顶栏上那几样小工具做的事：音效、昼夜、四季。对局里没有顶栏，「更多」里用的是同一套。 */
import { burstSparks, pointOf } from '../design-system/comicPop'
import { cycleSeason, look, seasonPref, setSeason } from '../design-system/season'
import { play, soundOn } from '../design-system/sound'
import { toggleTheme } from '../design-system/theme'
import { useUiStore } from '../stores/ui'
import { toast } from './useToast'

export function flipSound() { soundOn.value = !soundOn.value; if (soundOn.value) play('toggle', true); toast.success(soundOn.value ? '触感微音效已开启' : '已静音', { silent: true }) }
export function flipTheme(e: Event) {
  const at = pointOf(e), dark = toggleTheme(at) === 'dark'
  play('wood')
  burstSparks(at, dark ? '#e6ae47' : '#d94a2b')
  toast.success(dark ? '已切至深夜暖灯书房' : '已切至暖宣纸日间模式', { silent: true })
}
export function nextSeason(e: Event) {
  if (seasonPref.value === 'off') { setSeason('auto'); play('pop'); toast.success('四季物候已打开，跟着月份走', { silent: true }); return }
  cycleSeason(pointOf(e))
  const meta = look.value
  if (!meta) return
  useUiStore().say = meta.line
  play('pop')
  burstSparks(pointOf(e), meta.spark)
  toast.success(meta.toast, { silent: true })
}
