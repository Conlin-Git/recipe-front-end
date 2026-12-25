/** 写到一半关掉的便条和打卡：先替他留着，下次打开还在。只放在内存里，换了人登录就作废。 */
import { useAuthStore } from '../../stores/auth'

const box = new Map<string, { who: string; value: unknown }>()
/** 打开时登记是谁在写；关掉时再存，那会儿可能已经换了人 */
export function openDraft<T>(key: string) {
  const { who } = useAuthStore(), kept = box.get(key)
  return {
    kept: kept && kept.who === who ? (kept.value as T) : null,
    /** 给空就是不留了 */
    keep: (value: T | null) => { if (value) box.set(key, { who, value }); else box.delete(key) },
  }
}
