/**
 * 手账本的数据：翻到哪页取哪页，前后邻页空闲时先取好；取过的页留着，再翻回来先看到手里这份，同时悄悄问一声变没变。
 *
 * 版本号是整本共用的：带着它来问，没变就只回一句，变了才重新给这一页。
 */
import { reactive, ref } from 'vue'
import { getNotePages, listNotes, type Note } from '../api/life'
import { pageOf, TOTAL_JOURNAL_PAGES as TOTAL } from '../components/life/journalAssets'
import { toast } from './useToast'

/** 版本号用满 5 分钟就拿一次完整的，防着哪里漏掉了变化 */
const FULL_EVERY = 300_000
/** 整本取的时候服务端最多给这么多，给满了就说明还有没取到的 */
const WHOLE_MAX = 500

export function useJournal(/** 便条正拿在手里，这时不能换掉列表 */ held: () => boolean) {
  const notes = ref<Note[]>([])
  const admin = ref(false)
  const failed = ref('')
  /** 目录：第几页有几张。还没取到是 null */
  const counts = ref<Record<number, number> | null>(null)
  const latest = ref(0)
  const seen = reactive(new Map<number, { version: string; at: number }>())
  /** 自己每动一次就加一：在那之前发出的请求已经过时，不能再写进来 */
  let epoch = 0, saving = 0, indexed = '', left = false
  /** 头一回取却没取到的页，界面上给个重试 */
  const broken = reactive(new Set<number>())
  /** 等手头的改动都存完 */
  let queue: Array<() => void> = []
  const stored = () => (saving ? new Promise<void>((go) => queue.push(go)) : undefined)

  const range = (from: number, span: number) => Array.from({ length: Math.max(0, Math.min(span, TOTAL - from + 1)) }, (_, i) => from + i).filter((p) => p >= 1)
  function versionOf(pages: number[]) {
    const first = seen.get(pages[0]!)
    return first?.version && pages.every((p) => { const s = seen.get(p); return s?.version === first.version && Date.now() - s.at < FULL_EVERY }) ? first.version : ''
  }
  async function index(version = '') {
    try {
      const data = await getNotePages()
      if (left) return
      counts.value = Object.fromEntries(Object.entries(data.counts).map(([p, n]) => [Number(p), n]))
      latest.value = data.latest ?? 0
      indexed = version
    } catch { /* 目录取不到时，用手里已有的页顶着 */ }
  }
  /** light：带上版本号，没变就什么都不动 */
  async function load(from: number, span: number, { quiet = false, light = false } = {}): Promise<void> {
    const pages = range(from, span)
    if (!pages.length || (light && saving)) return
    // 改动还没存完就去问，问到的是旧样子：等存完再问。没翻到过的页最多等 3 秒，网慢时不能让新翻开的页一直空着
    await (pages.some((p) => seen.has(p)) ? stored() : Promise.race([stored(), pause(3000)]))
    if (left) return
    const own = epoch
    for (const p of pages) broken.delete(p)
    try {
      const data = await listNotes(light ? versionOf(pages) : '', { from: pages[0]!, span: pages.length })
      if (left) return
      // 等回信的时候自己又动过：这份作废。定时来问的下次再说；头一回取的缓一缓重来，不然这页一直空着
      if (own !== epoch) { if (!light) { await pause(400); if (!left) return load(from, span, { quiet }) } return }
      failed.value = ''
      if ('unchanged' in data) return
      admin.value = data.admin
      if (held()) return
      const fresh = data.notes.filter((n) => pages.includes(pageOf(n))), ids = new Set(fresh.map((n) => n.id))
      notes.value = [...notes.value.filter((n) => !ids.has(n.id) && !pages.includes(pageOf(n))), ...fresh]
      for (const p of pages) seen.set(p, { version: data.version ?? '', at: Date.now() })
      if (!data.version || data.version !== indexed) void index(data.version)
    } catch (e) {
      if (left) return
      for (const p of pages) if (!seen.has(p)) broken.add(p)
      if (quiet) return
      const why = e instanceof Error ? e.message : '手账本没有打开'
      if (seen.size) toast.error(why); else failed.value = why
    }
  }
  /** 翻到这几页：取过的先看着，顺便问一声；没取过的现取。取完把前后邻页备好 */
  async function visit(from: number, span: number) {
    const known = range(from, span).every((p) => seen.has(p))
    await load(from, span, { quiet: known, light: known })
    if (!left) idle(() => { for (const near of [from + span, from - span]) if (range(near, span).some((p) => !ready(p))) void load(near, span, { quiet: true }) })
  }
  /** 管理员批量管理要看整本。返回是不是取全了 */
  async function whole(): Promise<boolean> {
    const own = epoch, data = await listNotes()
    if (left || 'unchanged' in data) return true
    if (own !== epoch) return whole()
    const all = data.notes.length < WHOLE_MAX, ids = new Set(data.notes.map((n) => n.id))
    admin.value = data.admin
    notes.value = all ? data.notes : [...notes.value.filter((n) => !ids.has(n.id)), ...data.notes]
    if (all) for (const p of range(1, TOTAL)) seen.set(p, { version: data.version ?? '', at: Date.now() })
    return all
  }
  /** 自己动过：手里的版本号都不作数了 */
  function touch() { epoch++; for (const s of seen.values()) s.version = '' }
  /** 存改动的过程中不去问列表，免得问到还没存上的旧样子，便条跳回去一下 */
  async function save<T>(job: () => Promise<T>): Promise<T> {
    touch()
    saving++
    try { return await job() } finally { saving--; touch(); if (!saving) { const go = queue; queue = []; go.forEach((f) => f()) } }
  }
  const poll = (from: number, span: number) => load(from, span, { quiet: true, light: true })
  /** 这页有什么已经知道了：取过，或者目录上写着是空的 */
  const ready = (p: number) => seen.has(p) || (!!counts.value && !counts.value[p])
  /** 这页的便条都在手里 */
  const kept = (p: number) => seen.has(p)
  const leave = () => { left = true }
  return { notes, admin, failed, broken, counts, latest, ready, kept, load, visit, whole, index, touch, save, poll, leave }
}

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
function idle(job: () => void) { if ('requestIdleCallback' in window) requestIdleCallback(job, { timeout: 1500 }); else setTimeout(job, 300) }
