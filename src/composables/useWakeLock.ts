/** 对局中屏幕常亮。切到后台系统会自动放开，回来要重新申请；不支持的机型、省电模式里申请不到就算了。 */
import { onBeforeUnmount, watch } from 'vue'

interface Sentinel { released: boolean; release: () => Promise<void> }

export function useWakeLock(active: () => boolean) {
  const lock = (navigator as { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } }).wakeLock
  if (!lock) return
  let held: Sentinel | null = null, gone = false
  async function sync() {
    const wanted = !gone && active() && !document.hidden
    if (!wanted) { const old = held; held = null; if (old && !old.released) await old.release().catch(() => {}); return }
    if (held && !held.released) return
    try {
      const next = await lock!.request('screen')
      // 申请的工夫里对局结束了、又切走了
      if (gone || !active() || document.hidden || (held && !held.released)) await next.release().catch(() => {}); else held = next
    } catch { /* 省电模式、权限策略不给 */ }
  }
  const onVisible = () => void sync()
  watch(active, onVisible, { immediate: true })
  document.addEventListener('visibilitychange', onVisible)
  onBeforeUnmount(() => { gone = true; document.removeEventListener('visibilitychange', onVisible); void sync() })
}
