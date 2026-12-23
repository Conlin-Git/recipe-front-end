/** 倒计时：以服务端时钟为准，返回剩余毫秒。 */
import { onScopeDispose, ref, type Ref } from 'vue'

export function useNow(offset: () => number = () => 0, interval = 200): Ref<number> {
  const now = ref(Date.now() + offset())
  const timer = setInterval(() => { now.value = Date.now() + offset() }, interval)
  onScopeDispose(() => clearInterval(timer))
  return now
}
