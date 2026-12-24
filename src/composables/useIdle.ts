import { onBeforeUnmount, onMounted } from 'vue'

const EVENTS = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown', 'input'] as const

/**
 * 发呆计时：连续 after 毫秒没有任何操作就叫一次 fire，之后重新计时；给函数时每一轮现问，热闹程度改了马上跟上。
 * 操作时只记一下时间，不反复重设定时器；切到后台时停掉，回来从头数。返回停止函数。
 */
export function useIdle(after: number | (() => number), fire: () => void) {
  const span = () => (typeof after === 'number' ? after : after())
  let last = 0
  let on = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const touch = () => { last = Date.now() }
  const arm = (wait: number) => { clearTimeout(timer); timer = setTimeout(check, wait) }
  function check() {
    const ms = span(), rest = ms - (Date.now() - last)
    if (rest > 0) return arm(rest)
    touch()
    arm(ms)
    fire()
  }
  const onHide = () => { if (document.hidden) clearTimeout(timer); else { touch(); arm(span()) } }
  function stop() {
    if (!on) return
    on = false
    clearTimeout(timer)
    for (const type of EVENTS) removeEventListener(type, touch, { capture: true })
    document.removeEventListener('visibilitychange', onHide)
  }
  onMounted(() => {
    on = true
    for (const type of EVENTS) addEventListener(type, touch, { capture: true, passive: true })
    document.addEventListener('visibilitychange', onHide)
    if (!document.hidden) onHide()
  })
  onBeforeUnmount(stop)
  return stop
}
