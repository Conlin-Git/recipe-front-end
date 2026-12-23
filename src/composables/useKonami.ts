/** 科乐美秘籍 ↑↑↓↓←→←→BA：键盘输入；手机上用滑动代替方向键，最后点两下。 */
import { onBeforeUnmount, onMounted } from 'vue'

const CODE = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a']
const KEYS: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', b: 'b', B: 'b', a: 'a', A: 'a' }

export function useKonami(done: () => void) {
  let at = 0
  let last = 0
  let from: { x: number; y: number } | null = null
  function feed(step: string) {
    const now = Date.now()
    if (now - last > 2500) at = 0
    last = now
    // 多按了一下“上”不该前功尽弃
    at = CODE[at] === step ? at + 1 : step === 'up' ? (at === 2 ? 2 : 1) : 0
    if (at === CODE.length) { at = 0; done() }
  }
  function onKey(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest?.('input, textarea, [role=dialog]')) return
    const step = KEYS[e.key]
    if (!step) { at = 0; return }
    if (at > 1 && step.length > 1) e.preventDefault()
    feed(step)
  }
  function onStart(e: TouchEvent) { from = e.touches.length === 1 && !(e.target as HTMLElement).closest('input, [role=dialog]') ? { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY } : null }
  function onEnd(e: TouchEvent) {
    if (!from) return
    const dx = e.changedTouches[0]!.clientX - from.x, dy = e.changedTouches[0]!.clientY - from.y
    from = null
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) { if (at === 8) feed('b'); else if (at === 9) feed('a'); return }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return
    feed(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
  }
  onMounted(() => { addEventListener('keydown', onKey); addEventListener('touchstart', onStart, { passive: true }); addEventListener('touchend', onEnd, { passive: true }) })
  onBeforeUnmount(() => { removeEventListener('keydown', onKey); removeEventListener('touchstart', onStart); removeEventListener('touchend', onEnd) })
}
