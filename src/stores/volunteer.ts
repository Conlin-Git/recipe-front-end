import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { createVolunteer, deleteVolunteer, listVolunteers, saveVolunteer, type VolunteerItem, type VolunteerList, type VolunteerProfile } from '../api/gaokao'
import { ApiError } from '../api/request'
import { toast } from '../composables/useToast'
import { useAuthStore } from './auth'

/** 志愿草稿表：本地即时修改，停顿 0.8 秒后自动保存到云端；多端冲突时以云端为准并提示。 */
export const useVolunteerStore = defineStore('volunteer', () => {
  const auth = useAuthStore()
  const lists = ref<VolunteerList[]>([])
  const currentId = ref<number | null>(null)
  const loaded = ref(false)
  const status = ref<'idle' | 'dirty' | 'saving' | 'error'>('idle')
  const current = computed(() => lists.value.find((l) => l.id === currentId.value) ?? null)
  const items = computed(() => current.value?.items ?? [])
  const ids = computed(() => new Set(items.value.map((i) => i.id)))

  let timer: ReturnType<typeof setTimeout> | undefined
  let creating: Promise<VolunteerList> | null = null

  watch(() => auth.who, () => { clearTimeout(timer); lists.value = []; currentId.value = null; loaded.value = false; status.value = 'idle' }, { flush: 'sync' })
  // 登录过期那会儿没存上的，他登回来就接着存
  watch(() => auth.token, (token) => { if (token && status.value === 'error') void flush() })

  let loading: Promise<void> | null = null
  /** 并发调用合并成一次请求：否则后返回的旧列表会覆盖刚刚新建、加入的志愿。 */
  function load(force = false): Promise<void> {
    if (loaded.value && !force) return Promise.resolve()
    const who = auth.who
    return (loading ??= listVolunteers().then((next) => {
      if (who !== auth.who) return
      lists.value = next
      loaded.value = true
      if (!current.value) currentId.value = next[0]?.id ?? null
    }).finally(() => { loading = null }))
  }

  async function create(profile: VolunteerProfile = {}, title = '我的志愿表') {
    // 连点「加入」时只建一张表
    creating ??= createVolunteer({ title, profile, items: [] }).finally(() => { creating = null })
    const list = await creating
    if (!lists.value.some((l) => l.id === list.id)) lists.value.unshift(list)
    currentId.value = list.id
    return lists.value.find((l) => l.id === list.id)!
  }

  function touch() {
    status.value = 'dirty'
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), 800)
  }

  let saving: Promise<void> | null = null
  /**
   * 立即保存。同一时刻只有一个保存在途：两个请求带着同一个版本号，后到的会被判为冲突，把刚改的内容冲掉。
   * 返回时最新修改已经存好；没存上时 status 为 error，联网后或下次调用会重试。
   */
  function flush(): Promise<void> {
    clearTimeout(timer)
    if (saving) return saving.then(() => (status.value === 'dirty' ? flush() : undefined))
    const list = current.value
    if (!list || (status.value !== 'dirty' && status.value !== 'error')) return Promise.resolve()
    return (saving = save(list).finally(() => { saving = null }))
  }
  async function save(list: VolunteerList) {
    const who = auth.who
    status.value = 'saving'
    try {
      const saved = await saveVolunteer(list.id, { title: list.title, profile: list.profile, items: list.items, revision: list.revision })
      list.revision = saved.revision
      list.updated_at = saved.updated_at
      // 保存期间又有新修改时 status 已回到 dirty，由新的定时器接力
      if (who === auth.who && (status.value as string) === 'saving') status.value = 'idle'
    } catch (e) {
      if (who !== auth.who) return // 已经换了账号，旧账号的失败与现在无关
      status.value = 'error'
      // 409 在别处改过，404 在别处删了：都以云端为准，否则会一直卡在存不上的这张表
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        await load(true)
        status.value = 'idle'
      }
      toast.error(e instanceof Error ? e.message : '志愿表保存失败')
    }
  }
  addEventListener('online', () => { if (status.value === 'error') void flush() })

  async function add(item: VolunteerItem, profile: VolunteerProfile) {
    if (ids.value.has(item.id)) return remove(item.id)
    await load()
    const list = current.value ?? (await create(profile))
    if (ids.value.has(item.id)) return // 建表期间连点，或云端本来就有
    if (list.items.length >= 120) return toast.error('一张志愿表最多 120 个志愿')
    if (!list.items.length) list.profile = profile
    // 按门槛从高到低插入，默认就是合理的填报顺序
    const at = item.min_rank ? list.items.findIndex((i) => (i.min_rank ?? Infinity) > item.min_rank!) : -1
    if (at < 0) list.items.push(item)
    else list.items.splice(at, 0, item)
    touch()
  }
  function remove(id: string) {
    const list = current.value
    if (!list) return
    list.items = list.items.filter((i) => i.id !== id)
    touch()
  }
  /** 撤销刚才的移除：放回原来那张表的原来位置。这期间换到别的表了，就先换回去 */
  async function putBack(listId: number, item: VolunteerItem, index: number) {
    if (currentId.value !== listId) {
      await flush()
      if (status.value === 'error' || !lists.value.some((l) => l.id === listId)) return
      currentId.value = listId
    }
    const list = current.value
    if (!list || ids.value.has(item.id)) return
    if (list.items.length >= 120) return toast.error('一张志愿表最多 120 个志愿')
    list.items.splice(Math.min(index, list.items.length), 0, item)
    touch()
  }
  function reorder(next: VolunteerItem[]) {
    if (!current.value) return
    current.value.items = next
    touch()
  }
  function rename(title: string) {
    if (!current.value || !title.trim()) return
    current.value.title = title.trim().slice(0, 40)
    touch()
  }
  async function destroy(id: number) {
    await deleteVolunteer(id)
    lists.value = lists.value.filter((l) => l.id !== id)
    if (currentId.value === id) { currentId.value = lists.value[0]?.id ?? null; status.value = 'idle' }
  }
  return { lists, currentId, current, items, ids, loaded, status, load, create, add, remove, putBack, reorder, rename, touch, flush, destroy }
})
