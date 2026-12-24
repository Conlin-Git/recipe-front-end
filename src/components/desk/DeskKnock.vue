<script lang="ts">
/**
 * 连点两下空着的桌面，笃笃。自己不画东西，只听全页的点按；人在联机房间里时传给全桌。
 *
 * 听的是指针，不是 click：iPhone 上点在没有监听的空白处，window 收不到 click；
 * 第二下的系统双击又会被 touchGuard 拦掉。指针事件两样都不受影响。
 */
import { defineComponent, onBeforeUnmount, onMounted } from 'vue'
import { play, vibrate } from '../../design-system/sound'
import { tally } from '../../utils/deskTally'
import { knockRelay } from './deskLife'
import { bareDesk, ripple } from './knock'

/** 两下隔多久、差多远算一次；手指挪开、按太久都不是点 */
const TWICE_MS = 320, NEAR = 36, MOVED = 10, LONG_MS = 400
interface Tap { x: number; y: number; at: number; el: Element | null }
export default defineComponent({
  name: 'DeskKnock',
  setup() {
    let press: Tap | null = null, last: Tap | null = null
    const down = (e: PointerEvent) => { press = e.isPrimary !== false && !e.button ? { x: e.clientX, y: e.clientY, at: performance.now(), el: e.target as Element | null } : null }
    const cancel = () => { press = last = null }
    function up(e: PointerEvent) {
      const tap = press, before = last, now = performance.now()
      press = last = null
      if (!tap || now - tap.at > LONG_MS || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > MOVED) return
      if (!before || tap.at - before.at > TWICE_MS || Math.hypot(tap.x - before.x, tap.y - before.y) > NEAR) { last = tap; return }
      // 两下都得落在空桌面上：第一下点关了菜单、第二下落在桌面，不算
      if (!bareDesk(before.el) || !bareDesk(tap.el)) return
      play('knock')
      vibrate([10, 90, 10])
      ripple(tap)
      tally('knocks')
      knockRelay.value?.(tap.x / innerWidth, tap.y / innerHeight)
    }
    const ON = [['pointerdown', down], ['pointerup', up], ['pointercancel', cancel]] as const
    onMounted(() => ON.forEach(([type, fn]) => addEventListener(type, fn as EventListener, { passive: true })))
    onBeforeUnmount(() => ON.forEach(([type, fn]) => removeEventListener(type, fn as EventListener)))
    return () => null
  },
})
</script>
