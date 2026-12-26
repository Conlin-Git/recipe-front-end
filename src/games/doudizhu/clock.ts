import { onBeforeUnmount, ref, watch } from 'vue'

/** 按牌桌时钟重算余秒。不限时、等人和切到后台时都不保留轮询。 */
export function useSeconds(deadline: () => number, clock: () => number) {
  const left = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined
  const stop = () => { clearInterval(timer); timer = undefined }
  const tick = () => {
    left.value = Math.max(0, Math.ceil((deadline() - clock()) / 1000))
    if (!left.value) stop()
  }
  function sync() {
    stop()
    if (document.hidden || !deadline()) { left.value = 0; return }
    tick()
    if (left.value) timer = setInterval(tick, 250)
  }
  watch(deadline, sync, { immediate: true })
  document.addEventListener('visibilitychange', sync)
  onBeforeUnmount(() => { stop(); document.removeEventListener('visibilitychange', sync) })
  return left
}
