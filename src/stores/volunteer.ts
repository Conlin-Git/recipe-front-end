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

  watch(() => auth.token, () => { clearTimeout(timer); lists.value = []; currentId.value = null; loaded.value = false; status.value = 'idle' }, { flush: 'sync' })

  let loading: Promise<void> | null = null
  /** 并发调用合并成一次请求：否则后返回的旧列表会覆盖刚刚新建、加入的志愿。 */
  function load(force = false): Promise<void> {
    if (loaded.value && !force) return Promise.resolve()
    const token = auth.token
    return (loading ??= listVolunteers().then((next) => {
      if (token !== auth.token) return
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

  async function flush() {
    clearTimeout(timer)
    const list = current.value
    if (!list || status.value !== 'dirty') return
    status.value = 'saving'
    try {
      const saved = await saveVolunteer(list.id, { title: list.title, profile: list.profile, items: list.items, revision: list.revision })
      list.revision = saved.revision
      list.updated_at = saved.updated_at
      // 保存期间又有新修改时 status 已回到 dirty，由新的定时器接力
      if ((status.value as string) === 'saving') status.value = 'idle'
    } catch (e) {
      status.value = 'error'
      if (e instanceof ApiError && e.status === 409) {
        await load(true)
        status.value = 'idle'
      }
      toast.error(e instanceof Error ? e.message : '志愿表保存失败')
    }
  }

  async function add(item: VolunteerItem, profile: VolunteerProfile) {
    if (ids.value.has(item.id)) return remove(item.id)
    await load()
    const list = current.value ?? (await create(profile))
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
  return { lists, currentId, current, items, ids, loaded, status, load, create, add, remove, reorder, rename, touch, flush, destroy }
})
