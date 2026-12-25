/**
 * 发版以后，一直开着的页面不知道有新版：切回前台时去看一眼，有就提示刷新。
 * 不自己刷：可能正写到一半。对局里不打扰，离开了再说。
 */
import { watch } from 'vue'
import type { Router } from 'vue-router'
import { toast } from '../../composables/useToast'
import { awayTable } from '../../games/core/away'
import { renewWorker } from '../../router/renew'

const EVERY = 30 * 60_000
let asked = 0, started = false

/** keeper：打开这一页的那一刻，是哪一版离线脚本在管 */
export function watchVersion(router: Router, keeper?: ServiceWorker | null) {
  const worker = navigator.serviceWorker
  if (!worker || started) return
  started = true
  asked = Date.now()
  /** 这一页是在谁手里打开的。新版会马上接管，换了就说明这一页已经旧了；头一次来还没有，等它有了再记 */
  let first = keeper ?? worker.controller
  const playing = () => router.currentRoute.value.name === 'game' || !!awayTable.value
  const tell = () => toast.success('有新版本，刷新一下就换上', { duration: 12_000, action: { label: '刷新', run: () => location.reload() } })
  let waiting = false
  const say = () => { waiting = playing(); if (!waiting) tell() }
  watch(playing, (on) => { if (!on && waiting) say() })
  async function look() {
    if (document.hidden || !navigator.onLine || Date.now() - asked < EVERY) return
    asked = Date.now()
    first ??= worker.controller
    await renewWorker().catch(() => {})
    if (first && worker.controller !== first) say()
  }
  document.addEventListener('visibilitychange', () => void look())
}
