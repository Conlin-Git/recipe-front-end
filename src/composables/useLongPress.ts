/**
 * 按钮上的隐藏长按：按住够久触发一次，随后那一下 click 吞掉；没按够就当什么都没发生，click 照常。
 * enabled 为假时完全不插手，按多久都是普通点击。
 */
import { onScopeDispose, ref } from 'vue'

const SLIP = 12
export function useLongPress(fire: () => void, enabled: () => boolean, ms = 600) {
  /** 按住一小会儿之后才亮出「快触发了」的样子，正常点按看不到 */
  const holding = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined, hint: ReturnType<typeof setTimeout> | undefined
  let fired = false, from = { x: 0, y: 0 }
  function cancel() { clearTimeout(timer); clearTimeout(hint); timer = hint = undefined; holding.value = false }
  onScopeDispose(cancel)
  return {
    holding,
    on: {
      pointerdown(e: PointerEvent) {
        cancel()
        fired = false
        if (!enabled() || e.button > 0) return
        from = { x: e.clientX, y: e.clientY }
        hint = setTimeout(() => { holding.value = true }, ms * 0.4)
        timer = setTimeout(() => { cancel(); if (enabled()) { fired = true; fire() } }, ms)
      },
      pointermove(e: PointerEvent) { if (timer && Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLIP) cancel() },
      pointerup: cancel,
      pointercancel: cancel,
      pointerleave: cancel,
      // 手机上长按会弹系统菜单，盖住按钮
      contextmenu(e: Event) { if (timer || fired) e.preventDefault() },
    },
    /** 包住原来的 click：刚触发过长按的那一下不算。键盘触发的 click 没有按下的过程，不受影响 */
    click(go: () => void) { return (e: MouseEvent) => { if (fired && e.detail) { fired = false; return } fired = false; go() } },
  }
}
