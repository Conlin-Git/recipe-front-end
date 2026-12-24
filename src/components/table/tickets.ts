/** 票根册和抽屉共用：一页一页往前翻。第一页就取不到（旧后端没有这个接口、断网）时当作没有票根册，由界面整块收起，不报错。 */
import { ref } from 'vue'
import { getTickets, type Ticket } from '../../api/games'
import { toast } from '../../composables/useToast'

export function useTickets(limit: number) {
  const items = ref<Ticket[]>([])
  const more = ref(false)
  const busy = ref(false)
  /** 第一页拿到了没有；missing 表示拿不到 */
  const state = ref<'loading' | 'ready' | 'missing'>('loading')
  async function load() {
    if (busy.value) return
    busy.value = true
    try {
      const page = await getTickets(items.value.at(-1)?.id, limit)
      const seen = new Set(items.value.map((t) => t.id)), fresh = page.items.filter((t) => !seen.has(t.id))
      items.value = [...items.value, ...fresh]
      more.value = page.more && fresh.length > 0
      state.value = 'ready'
    } catch { if (state.value === 'ready') toast.error('后面的票根没有翻出来，再试一次'); else state.value = 'missing' } finally { busy.value = false }
  }
  return { items, more, busy, state, load }
}

/** 2026.12.24 21:30；时间坏了就不写 */
export function ticketTime(iso: string) {
  const d = new Date(iso), two = (n: number) => String(n).padStart(2, '0')
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}
