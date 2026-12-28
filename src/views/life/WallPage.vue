<script setup lang="ts">
/**
 * 亲友手账本：100 页随便贴。电脑上摊开两页，便条能直接拖过书脊贴到对页；手机上一次一页，空白处左右滑着翻。
 *
 * 内容一律纯文本渲染。位置是纸面的百分比，手机和电脑看到的是同一页。
 * 自己的便条掀右下角撕掉；别人的双击盖小红花，不能给自己盖，每人每条最多一朵。
 * 管理员还能挪、能撕别人的，撕下来的进回收站；举报、回收站、批量管理都收在管理台里。
 * 整页一屏放完：书本占满剩下的高度，矮到放不下时才滚。
 */
import { Bookmark, BookOpen, ChevronLeft, ChevronRight, Plus, ShieldCheck } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getReports } from '../../api/admin'
import { batchDeleteNotes, batchRestoreNotes, deleteNote, likeNote, moveNote, type Note } from '../../api/life'
import BaseDialog from '../../components/common/BaseDialog.vue'
import AdminDesk from '../../components/life/AdminDesk.vue'
import { PAPER, pageLabel, pageOf, roomOf, TOTAL_JOURNAL_PAGES as TOTAL } from '../../components/life/journalAssets'
import JournalJump from '../../components/life/JournalJump.vue'
import JournalLeaf from '../../components/life/JournalLeaf.vue'
import JournalNote from '../../components/life/JournalNote.vue'
import JournalPage from '../../components/life/JournalPage.vue'
import { NOTE_COLORS as COLORS, noteWords } from '../../components/life/noteColors'
import NoteComposer from '../../components/life/NoteComposer.vue'
import NotePickBar from '../../components/life/NotePickBar.vue'
import NotePicker, { boxOf, hasAll, hitNotes, invertPick, matchNotes, putBack, toggleAll, type Box } from '../../components/life/NotePicker.vue'
import NoteTrash from '../../components/life/NoteTrash.vue'
import { hang, still, type Swing } from '../../components/life/noteSwing'
import ReportDialog, { type ReportTarget } from '../../components/life/ReportDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import HandIcon from '../../components/ui/HandIcon.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { inkIn } from '../../composables/useInkTyping'
import { useJournal } from '../../composables/useJournal'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'

const { notes, admin, failed, broken, counts, latest, ready, kept, load, visit, whole, index, touch, save, poll, leave: closeBook } = useJournal(() => !!drag)
const route = useRoute()
const router = useRouter()
const book = ref<HTMLElement | null>(null)
const writing = ref(false)
/** 登录前在首页点的「贴一张」：和首页一样，自己挑到最近有新留言的那页 */
const fromHome = ref(false)
const removing = ref<Note | null>(null)
const reporting = ref<ReportTarget | null>(null)
const jumping = ref(false)

// ---- 翻到哪儿：电脑上左边总是单数页 ----
const single = ref(innerWidth < 860)
const asked = Number(route.query.page), direct = Number.isInteger(asked) && asked >= 1 && asked <= TOTAL
const page = ref(direct ? asked : 1)
const span = computed(() => (single.value ? 1 : 2))
const leftOf = (p: number) => (single.value || p % 2 ? p : p - 1)
const left = computed(() => leftOf(page.value))
const shown = computed(() => (single.value ? [left.value] : [left.value, left.value + 1]))
const where = computed(() => shown.value.map(pageLabel).join('–'))
const noteWidth = computed(() => (single.value ? 146 : 174))
const size = computed(() => (single.value ? 'sm' : 'md'))
/** 电脑上翻页按钮在纸的下沿，给它留地方 */
const foot = computed(() => (single.value ? 14 : 48))

const byPage = computed(() => {
  const map = new Map<number, Note[]>()
  for (const n of notes.value) { const p = pageOf(n), list = map.get(p); if (list) list.push(n); else map.set(p, [n]) }
  return map
})
const pageNotes = (p: number) => byPage.value.get(p) ?? []
/** 目录：手里有的页按手里的数（撕空、挪空的就是 0），没翻过的按服务端给的 */
const written = computed(() => {
  const all: Record<number, number> = {}
  for (const [p, n] of Object.entries(counts.value ?? {})) if (!kept(Number(p))) all[Number(p)] = n
  for (const [p, list] of byPage.value) all[p] = list.length
  return all
})

const TURN_MS = 520
const turning = ref<{ dir: 'next' | 'prev'; from: number; to: number } | null>(null)
let turnTimer: ReturnType<typeof setTimeout> | undefined
/** 翻的过程中底下垫着哪几页：新露出来的那边已经是新页，另一边等纸片落下来盖住 */
const laid = computed(() => {
  const t = turning.value
  if (!t) return shown.value
  if (single.value) return [t.dir === 'next' ? t.to : t.from]
  return t.dir === 'next' ? [t.from, t.to + 1] : [t.to, t.from + 1]
})
const leaf = computed(() => {
  const t = turning.value!
  if (single.value) return { front: t.dir === 'next' ? t.from : t.to, back: 0 }
  return t.dir === 'next' ? { front: t.from + 1, back: t.to } : { front: t.from, back: t.to + 1 }
})
/** 纸落平。连着翻时上一张还在半空，也先让它落平 */
function settle() { clearTimeout(turnTimer); turning.value = null }
function turnTo(target: number) {
  if (drag) return
  const from = left.value
  page.value = Math.min(TOTAL, Math.max(1, Math.round(target)))
  const to = left.value
  if (from === to) return
  settle()
  still()
  selected.value = 0
  lassoEnd()
  play('pageFlip')
  if (reducedMotion()) { void nextTick(() => book.value?.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' })); return }
  turning.value = { dir: to > from ? 'next' : 'prev', from, to }
  turnTimer = setTimeout(settle, TURN_MS)
}
const prevPage = () => turnTo(left.value - span.value)
const nextPage = () => turnTo(left.value + span.value)
const canPrev = computed(() => left.value > 1)
const canNext = computed(() => left.value + span.value <= TOTAL)
/** 本子已经翻开着，又从提示里点「去看看」：地址只换了页码，也要翻过去 */
watch(() => route.query.page, (to) => { const p = Number(to); if (Number.isInteger(p) && p >= 1 && p <= TOTAL && !shown.value.includes(p)) turnTo(p) })

// 停在哪几页就取哪几页；按住方向键飞快翻过去的不取
let visitTimer: ReturnType<typeof setTimeout> | undefined
watch([left, span], () => { clearTimeout(visitTimer); if (!managing.value) visitTimer = setTimeout(() => void visit(left.value, span.value), 120) })

// ---- 朱砂丝带：自己夹过就在那儿，没夹过就停在最近有新留言的一页 ----
const BOOKMARK = 'fz_journal_bookmark'
const pinned = ref(readPin())
function readPin() { try { const p = Number(localStorage.getItem(BOOKMARK)); return Number.isInteger(p) && p >= 1 && p <= TOTAL ? p : 0 } catch { return 0 } }
const mark = computed(() => pinned.value || latest.value || 1)
const pinnedHere = computed(() => shown.value.includes(pinned.value))
function pin() {
  pinned.value = pinnedHere.value ? 0 : page.value
  try { if (pinned.value) localStorage.setItem(BOOKMARK, String(pinned.value)); else localStorage.removeItem(BOOKMARK) } catch { /* 存不了就只在这次有效 */ }
  play('stamp')
  toast.success(pinned.value ? `朱砂丝带已夹在第 ${pinned.value} 页` : '丝带取下来了，会自动停在有新留言的那页', { silent: true })
}
function followRibbon() { if (shown.value.includes(mark.value)) toast.success(`丝带就夹在第 ${mark.value} 页`, { silent: true }); else turnTo(mark.value) }

// ---- 进出 ----
let pollTimer: ReturnType<typeof setInterval> | undefined
function onResize() { const now = innerWidth < 860; if (now === single.value) return; settle(); drop(); lassoEnd(); single.value = now }
function onKey(e: KeyboardEvent) {
  // 弹窗、快捷面板开着时归它们；输入法选词、带着组合键、便条已经用掉的也不算
  if (e.isComposing || e.defaultPrevented || document.querySelector('[role="dialog"]')) return
  if (e.key === 'Escape' && managing.value) { if (lasso) { picked.value = lasso.base; lassoEnd() } else void leave(); return }
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return
  if (e.key === 'ArrowRight') nextPage()
  else if (e.key === 'ArrowLeft') prevPage()
}
onMounted(() => {
  // 从首页点「贴一张」过来：直接打开写便条，并去掉参数，刷新时不再弹
  if (route.query.compose) { fromHome.value = !direct; writing.value = true; void router.replace({ query: direct ? { page: String(asked) } : {} }) }
  void visit(left.value, span.value)
  pollTimer = setInterval(() => { if (!document.hidden && !managing.value) void poll(left.value, span.value) }, 20_000)
  addEventListener('resize', onResize)
  addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  closeBook()
  clearInterval(pollTimer)
  clearTimeout(visitTimer)
  clearTimeout(turnTimer)
  clearTimeout(shakeTimer)
  lassoEnd()
  still()
  removeEventListener('resize', onResize)
  removeEventListener('keydown', onKey)
})

// ---- 拿起来、拖着走、过书脊、放下 ----
const canMove = (n: Note) => n.mine || admin.value
interface Drag { id: number; note: Note; el: HTMLElement; paper: HTMLElement; /** 指针离便条左上角多远 */ dx: number; dy: number; sx: number; sy: number; x: number; y: number; page: number; moved: boolean; /** 紧跟着上一下又点了一下 */ twice: boolean; swing?: Swing }
let drag: Drag | null = null
const dragging = ref(0)
/** 从哪页拿起来的；松手会贴到哪张对页 */
const origin = ref(0)
const landing = ref(0)
const selected = ref(0)
const front = ref<number[]>([])
function raise(id: number) { front.value = [...front.value.filter((x) => x !== id), id].slice(-80) }
let tapped = { id: 0, at: 0 }

function down(n: Note, e: PointerEvent) {
  if (managing.value || turning.value || drag || e.button > 0 || (e.target as HTMLElement).closest('button, .like-seal')) return
  raise(n.id)
  selected.value = canMove(n) ? n.id : 0
  const now = performance.now(), twice = tapped.id === n.id && now - tapped.at < 280
  tapped = twice ? { id: 0, at: 0 } : { id: n.id, at: now }
  // 能拖的先不急着算双击：点一下马上拖走也是常有的，松手时没挪过才算
  if (!canMove(n)) { if (twice) void like(n, e); return }
  const el = e.currentTarget as HTMLElement, paper = el.closest<HTMLElement>('.j-page')!
  still(el) // 上一次还没晃停就又拿起来：先摆正再量
  const r = paper.getBoundingClientRect(), room = roomOf(r, { width: noteWidth.value, height: el.offsetHeight }, foot.value)
  drag = { id: e.pointerId, note: n, el, paper, dx: e.clientX - r.left - PAPER.side - (n.x / 100) * room.wide, dy: e.clientY - r.top - PAPER.head - (n.y / 100) * room.tall, sx: e.clientX, sy: e.clientY, x: n.x, y: n.y, page: pageOf(n), moved: false, twice }
  el.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  const d = drag
  if (!d || e.pointerId !== d.id) return
  if (!d.moved) {
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return
    d.moved = true
    dragging.value = d.note.id
    origin.value = d.page
    d.swing = hang(d.el)
    play('card')
  }
  const r = d.paper.getBoundingClientRect(), room = roomOf(r, { width: noteWidth.value, height: d.el.offsetHeight }, foot.value)
  // 对页接在这一页的左边还是右边
  const twin = single.value ? 0 : d.page % 2 ? 1 : -1
  const low = twin < 0 ? -r.width : 0, high = room.wide + (twin > 0 ? r.width : 0)
  const x = Math.min(high, Math.max(low, e.clientX - d.dx - r.left - PAPER.side)), was = (d.note.x / 100) * room.wide
  d.note.x = (x / room.wide) * 100
  d.note.y = Math.min(100, Math.max(0, ((e.clientY - d.dy - r.top - PAPER.head) / room.tall) * 100))
  d.swing?.pull(x - was)
  // 便条的中线过了书脊，就算到了对页
  const middle = PAPER.side + x + noteWidth.value / 2, over = twin > 0 ? middle > r.width : twin < 0 && middle < 0
  if (over !== !!landing.value) play('tick')
  landing.value = over ? d.page + twin : 0
}
function letGo() { const d = drag; drag = null; dragging.value = origin.value = landing.value = 0; return d }
async function up(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id) return
  const to = landing.value, d = letGo()!, n = d.note
  if (!d.moved) { if (d.twice) void like(n, e); return }
  tapped = { id: 0, at: 0 }
  if (to) {
    // 换成对页上的百分比，松手的位置不跳
    const r = d.paper.getBoundingClientRect(), { wide } = roomOf(r, { width: noteWidth.value, height: d.el.offsetHeight }, foot.value)
    n.x += ((to > d.page ? -r.width : r.width) / wide) * 100
    const focused = d.el.contains(document.activeElement)
    n.page = to
    still(d.el)
    if (focused) refocus(n.id)
  } else d.swing?.drop()
  n.x = Math.min(100, Math.max(0, n.x))
  vibrate(to ? 14 : 8)
  play(to ? 'stamp' : 'wood')
  await keep(n, d)
}
/** 来电、系统手势打断：放回原处，不算挪过 */
function drop(e?: PointerEvent) {
  if (!drag || (e && e.pointerId !== drag.id)) return
  const d = letGo()!
  d.swing?.drop()
  Object.assign(d.note, { x: d.x, y: d.y })
}
const tenth = (v: number) => Math.round(v * 10) / 10
/** 每张便条最近一次挪动的编号：先挪的那次没存上时，后面又挪过就不能再退回去 */
const moves = new Map<number, number>()
let moved = 0
/** 每次都带上页码：前一次跨页要是没存上，这一次也能把它补对 */
async function keep(n: Note, was: { x: number; y: number; page: number }, quiet = false) {
  const to = pageOf(n), mine = ++moved
  moves.set(n.id, mine)
  try {
    await save(() => moveNote(n.id, tenth(n.x), tenth(n.y), to))
    if (to !== was.page) { toast.success(`已跨页贴到第 ${to} 页`, { silent: true }); void index() }
  } catch (e) {
    if (quiet || moves.get(n.id) !== mine) return
    // 正又拿着同一张：先放手。退回原页时手底下这张会换掉，松手的消息就再也收不到，整本会卡在「正拖着」
    if (drag?.note === n) drop()
    const focused = to !== was.page && !!shellOf(n.id)?.contains(document.activeElement)
    Object.assign(n, { x: was.x, y: was.y, page: was.page })
    if (focused) refocus(n.id)
    toast.error(e instanceof Error ? e.message : '没有移动成功')
  }
}
const STEPS: Record<string, [number, number]> = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }
/** 键盘也能挪：方向键每次 2%，顶到书脊再按一下就过到对页；删除键撕掉；在别人的便条上按回车盖小红花 */
async function nudge(n: Note, e: KeyboardEvent) {
  if (e.target !== e.currentTarget || turning.value) return
  if (managing.value) { if (e.key === ' ') { e.preventDefault(); if (!e.repeat) toggle(n.id) } return }
  if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) void like(n, { currentTarget: e.currentTarget } as unknown as Event); return }
  if (!canMove(n) || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); tear(n); return }
  const step = STEPS[e.key]
  if (!step) return
  e.preventDefault()
  const was = { x: n.x, y: n.y, page: pageOf(n) }, twin = single.value ? 0 : was.page % 2 ? 1 : -1
  if (twin && step[0] === twin * 2 && n.x === (twin > 0 ? 100 : 0)) {
    // 按住不放只顶到书脊，要松开再按一下才过去
    if (e.repeat) return
    Object.assign(n, { page: was.page + twin, x: twin > 0 ? 0 : 100 })
    play('stamp')
    raise(n.id)
    refocus(n.id)
    return keep(n, was)
  }
  n.x = Math.min(100, Math.max(0, n.x + step[0]))
  n.y = Math.min(100, Math.max(0, n.y + step[1]))
  // 没存上不提示，下次刷新会回到原位
  await keep(n, was, true)
}
/** 换了一页，便条是新画出来的：把焦点接过去，键盘才能接着挪 */
const refocus = (id: number) => void nextTick(() => shellOf(id)?.focus({ preventScroll: true }))
const shellOf = (id: number) => book.value?.querySelector<HTMLElement>(`[data-id="${id}"]`)

// ---- 小红花：不能给自己盖；同一条在路上时、半秒之内都不重复发 ----
const liking = new Set<number>()
const cooling = new Map<number, number>()
const shaking = ref(0)
let shakeTimer: ReturnType<typeof setTimeout> | undefined
async function like(n: Note, e: Event) {
  if (n.mine) {
    play('nope')
    clearTimeout(shakeTimer)
    shaking.value = n.id
    shakeTimer = setTimeout(() => { shaking.value = 0 }, 340)
    toast.error('不能给自己盖小红花，留给朋友来贴吧', { silent: true })
    return
  }
  const now = performance.now()
  if (liking.has(n.id) || now - (cooling.get(n.id) ?? -Infinity) < 500) return
  liking.add(n.id)
  cooling.set(n.id, now)
  const was = { liked: n.liked, likes: n.likes }
  n.liked = !n.liked
  n.likes = Math.max(0, n.likes + (n.liked ? 1 : -1))
  play(n.liked ? 'stamp' : 'wood')
  if (n.liked) echoAt('clientX' in e ? e : (e.currentTarget as Element | null), '✿ +1', TINTS.sakura)
  try { Object.assign(n, await save(() => likeNote(n.id))) } catch (err) { Object.assign(n, was); toast.error(err instanceof Error ? err.message : '没有点上') } finally { liking.delete(n.id) }
}

// ---- 撕掉：自己的先问一句，撕了就没了；管理员撕别人的进回收站，可以撤销 ----
const TEAR_MS = 330
const tearing = ref(new Set<number>())
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
function tear(n: Note) { if (tearing.value.has(n.id)) return; if (n.mine) removing.value = n; else void rip(n, async () => (await batchDeleteNotes([n.id])).ids.length > 0, true) }
async function remove() {
  const n = removing.value
  if (!n) return // 弹窗收起的工夫里又点了一下
  removing.value = null
  await rip(n, () => deleteNote(n.id).then(() => true), false)
}
/** 撕下来的纸飞出去的同时去删；没删成就飘回原处 */
async function rip(n: Note, job: () => Promise<boolean>, undoable: boolean) {
  tearing.value = new Set([...tearing.value, n.id])
  play('tapeRip', 0.9)
  vibrate(14)
  try {
    const [done] = await Promise.all([save(job), wait(reducedMotion() ? 0 : TEAR_MS)])
    notes.value = notes.value.filter((x) => x.id !== n.id)
    void index()
    if (undoable && done) toast.success('撕掉了 1 张便条', { duration: 5000, silent: true, action: { label: '撤销', run: () => void undo([n]) } })
    else if (undoable) toast.error('这张便条已经被揭掉了')
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有撕掉，请重试') } finally { tearing.value = new Set([...tearing.value].filter((id) => id !== n.id)) }
}

async function posted(id: number, to: number) {
  touch()
  if (shown.value.includes(to)) await load(left.value, span.value, { quiet: true })
  else { await load(to, 1, { quiet: true }); turnTo(to) }
  raise(id)
  await nextTick()
  inkIn(shellOf(id)?.querySelector('.note-text'))
}

// ---- 手指在空白处、别人的便条上左右滑着翻；竖着滑仍然滚页面。鼠标只在窄窗口里算 ----
let swipe: { id: number; x: number; y: number } | null = null
function swipeStart(e: PointerEvent) {
  const el = e.target as HTMLElement
  if (!el.closest('.note-shell')) selected.value = 0
  swipe = managing.value || turning.value || (!single.value && e.pointerType === 'mouse') || e.button > 0 || el.closest('.mine, button') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY }
}
function swipeEnd(e: PointerEvent) {
  const s = swipe
  if (s?.id !== e.pointerId) return
  swipe = null
  const dx = e.clientX - s.x
  if (Math.abs(dx) > 48 && Math.abs(e.clientY - s.y) < 72) { tapped = { id: 0, at: 0 }; if (dx < 0) nextPage(); else prevPage() }
}

// ---- 管理员：管理台。按钮上标着还有几条举报没处理 ----
const desk = ref(false)
const waiting = ref(0)
watch(admin, (on) => { if (on) getReports().then((list) => { waiting.value = list.length }, () => { /* 打开管理台时会再取一次 */ }) })

// ---- 管理员：批量管理。先把整本取过来，查找和按作者选都管得到没翻开的页；期间暂停轮询和拖拽，点便条就是勾选 ----
const managing = ref(false)
const gathering = ref(false)
const picked = ref(new Set<number>())
const keyword = ref('')
const confirming = ref(false)
const peeling = ref(false)
const trash = ref(false)
/** 打开确认框那一刻选中的便条，弹窗和提交都用它 */
const batch = ref<Note[]>([])
const entry = ref<InstanceType<typeof UiButton> | null>(null)
const matched = computed(() => matchNotes(notes.value, keyword.value).map((n) => n.id))
const chosen = computed(() => notes.value.filter((n) => picked.value.has(n.id)))
/** 查找时把不相关的压暗；一张都没找到就保持原样 */
const faded = (n: Note) => managing.value && matched.value.length > 0 && !picked.value.has(n.id) && !matched.value.includes(n.id)
/** 找到的都在哪几页 */
const hitPages = computed(() => {
  const ids = new Set(matched.value), map = new Map<number, number>()
  for (const n of notes.value) if (ids.has(n.id)) map.set(pageOf(n), (map.get(pageOf(n)) ?? 0) + 1)
  return [...map].sort((a, b) => a[0] - b[0])
})

async function enter() {
  settle()
  still()
  selected.value = 0
  managing.value = gathering.value = true
  picked.value = new Set()
  keyword.value = ''
  try { if (!await whole()) toast.error('便条太多，没取到的旧便条翻到那一页再管理') } catch { toast.error('整本没有取到，现在只能管理翻过的页') } finally { gathering.value = false }
}
async function leave() {
  managing.value = false
  lassoEnd()
  void load(left.value, span.value, { quiet: true })
  await nextTick()
  if (document.activeElement === document.body) (entry.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true })
}
// 没能一次取全时，翻到哪页补哪页
watch([left, span], () => { if (managing.value && shown.value.some((p) => !ready(p))) void load(left.value, span.value, { quiet: true }) })
function toggle(id: number) { picked.value = toggleAll(picked.value, [id]); play('toggle', picked.value.has(id)) }

// 框选：只给鼠标和触控笔用，手指在空白处要留给滚动。坐标都以摊开的书为原点，页面滚动后仍对得上
let lasso: { x: number; y: number; cx: number; cy: number; base: Set<number>; boxes: Array<Box & { id: number }>; scroller: Element | null; top: number; frame: number } | null = null
const area = ref<Box | null>(null)
function onBook(cx: number, cy: number) {
  const el = book.value!, r = el.getBoundingClientRect()
  return { x: Math.min(el.clientWidth, Math.max(0, cx - r.left)), y: Math.min(el.clientHeight, Math.max(0, cy - r.top)) }
}
function lassoStart(e: PointerEvent) {
  if (!managing.value || turning.value || e.pointerType === 'touch' || e.button > 0 || (e.target as HTMLElement).closest('.note-shell, button')) return
  const el = book.value!, at = el.getBoundingClientRect()
  const boxes = [...el.querySelectorAll<HTMLElement>('[data-id]')].map((note) => {
    const r = note.getBoundingClientRect()
    return { id: Number(note.dataset.id), left: r.left - at.left, top: r.top - at.top, right: r.right - at.left, bottom: r.bottom - at.top }
  })
  const scroller = el.closest('main')
  lasso = { ...onBook(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY, base: new Set(e.shiftKey ? picked.value : []), boxes, scroller, top: scroller?.scrollTop ?? 0, frame: requestAnimationFrame(lassoFrame) }
  el.setPointerCapture(e.pointerId)
}
function lassoMove(e: PointerEvent) { if (lasso) { lasso.cx = e.clientX; lasso.cy = e.clientY; sweep() } }
function sweep() {
  if (!lasso) return
  const { x, y } = onBook(lasso.cx, lasso.cy)
  // 手抖不算框选，免得把已经选好的清掉
  if (!area.value && Math.hypot(x - lasso.x, y - lasso.y) < 6) return
  area.value = boxOf(lasso.x, lasso.y, x, y)
  picked.value = new Set([...lasso.base, ...hitNotes(area.value, lasso.boxes)])
}
/** 拖到屏幕上下边缘时带着页面滚；滚轮滚动后选框也跟着更新 */
function lassoFrame() {
  if (!lasso) return
  const { scroller, cy } = lasso
  if (scroller) {
    const low = cy - (innerHeight - 64), high = 110 - cy
    if (area.value) scroller.scrollTop += low > 0 ? Math.min(16, low / 3) : high > 0 ? -Math.min(16, high / 3) : 0
    if (scroller.scrollTop !== lasso.top) { lasso.top = scroller.scrollTop; sweep() }
  }
  lasso.frame = requestAnimationFrame(lassoFrame)
}
function lassoEnd() { if (lasso) cancelAnimationFrame(lasso.frame); lasso = null; area.value = null }

/** 服务端一次最多处理 200 张，多的分几批。半路出错时前面几批已经生效：把没处理到的从 list 里去掉，照实返回；一批都没成才算失败 */
const AT_ONCE = 200
function inTurn(list: Note[], job: (ids: number[]) => Promise<{ ids: number[] }>, rest: string) {
  return save(async () => {
    const all = list.map((n) => n.id), done: number[] = []
    for (let i = 0; i < all.length; i += AT_ONCE) {
      try { done.push(...(await job(all.slice(i, i + AT_ONCE))).ids) } catch (e) { if (!done.length) throw e; toast.error(`还有 ${all.length - i} 张没处理完，${rest}`); list.splice(i); break }
    }
    return done
  })
}
function ask() { batch.value = chosen.value; confirming.value = batch.value.length > 0 }
async function peel() {
  if (peeling.value) return
  const asked = [...batch.value]
  peeling.value = true
  try {
    const ids = await inTurn(asked, batchDeleteNotes, '还勾着，可以再揭一次')
    confirming.value = false
    // 没处理到的是别人刚揭掉的，同样不在本子上了
    const gone = new Set(asked.map((n) => n.id)), done = asked.filter((n) => ids.includes(n.id))
    notes.value = notes.value.filter((n) => !gone.has(n.id))
    picked.value = new Set([...picked.value].filter((id) => !gone.has(id)))
    play('card')
    void index()
    if (done.length) toast.success(`揭掉了 ${done.length} 张便条`, { duration: 5000, action: { label: '撤销', run: () => void undo(done) } })
    else toast.error('这些便条已经被揭掉了')
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有揭掉，请重试') } finally { peeling.value = false }
}
async function undo(done: Note[]) {
  try {
    const ids = await inTurn(done, batchRestoreNotes, '可以到回收站里恢复')
    notes.value = putBack(notes.value, done.filter((n) => ids.includes(n.id)))
    play('stamp')
    void index()
    // 录音进过回收站就换了地址，手里的旧地址放不出来：重新取一次
    if (done.some((n) => n.voice)) void load(left.value, span.value, { quiet: true })
    if (ids.length) toast.success(`放回了 ${ids.length} 张便条`)
    else toast.error('这些便条已经不在回收站里了')
  } catch (e) { toast.error(`没有撤销成功，可以到回收站里恢复。${e instanceof Error ? e.message : ''}`) }
}
/** 管理台、回收站里动过：重新取一次 */
function refresh() { touch(); void load(left.value, span.value, { quiet: true }); void index() }
</script>

<template>
  <div class="page wall" :class="{ managing }">
    <header class="top">
      <div><h1 class="page-title"><HandIcon name="book" :size="21" /> 亲友手账本</h1><p class="page-lead">{{ single ? '左右滑翻页，双击盖小红花' : '自己的便条能拖过书脊，掀右下角撕掉；双击别人的盖朵小红花' }}</p></div>
      <div v-if="!managing" class="tools">
        <UiButton v-if="!single" aria-haspopup="dialog" @click="jumping = true"><BookOpen :size="16" /><span class="num">P.{{ where }} / {{ TOTAL }}</span></UiButton>
        <UiButton :size="size" :aria-pressed="pinnedHere" @click="pin"><Bookmark :size="16" :fill="pinnedHere ? 'currentColor' : 'none'" />{{ pinnedHere ? '取下书签' : '夹书签' }}</UiButton>
        <UiButton v-if="admin" ref="entry" :size="size" aria-label="管理台" title="管理台" @click="desk = true"><ShieldCheck :size="17" /><b v-if="waiting" class="waiting num" :aria-label="`${waiting} 条举报`">{{ waiting }}</b></UiButton>
        <UiButton v-if="!single" variant="primary" @click="writing = true"><Plus :size="18" />贴一张手账</UiButton>
      </div>
    </header>

    <template v-if="managing">
      <NotePicker v-model:keyword="keyword" v-model:picked="picked" :notes="notes" :matched="matched" />
      <div v-if="hitPages.length" class="hits" role="group" aria-label="便条在哪几页"><button v-for="[p, n] in hitPages" :key="p" type="button" class="chip num" :aria-pressed="shown.includes(p)" :aria-label="`翻到第 ${p} 页，${n} 张`" @click="turnTo(p)">P.{{ pageLabel(p) }}<span>{{ n }}</span></button></div>
    </template>

    <EmptyState v-if="failed" mood="mend" title="手账本没有打开" :description="failed"><UiButton @click="visit(left, span)">重试</UiButton></EmptyState>
    <section v-else class="cover" :class="{ single }" aria-label="手账本">
      <button type="button" class="ribbon" :title="pinned ? `回到夹着书签的第 ${mark} 页` : `翻到最近有新留言的第 ${mark} 页`" :aria-label="pinned ? `回到夹着书签的第 ${mark} 页` : `翻到最近有新留言的第 ${mark} 页`" @click="followRibbon" />
      <i v-if="single" class="edge" aria-hidden="true" />
      <div class="opened">
        <div ref="book" class="spread" :class="{ single, busy: turning }" @pointerdown="lassoStart" @pointermove="lassoMove" @pointerup="lassoEnd" @pointercancel="lassoEnd">
          <JournalPage v-for="p in laid" :key="p" class="sheet" :class="{ 'has-drag': origin === p, 'drop-target': landing === p }" role="group" :aria-label="`第 ${p} 页`" :page="p" :count="pageNotes(p).length" :ready="ready(p)" :marked="mark === p" :broken="broken.has(p)" @retry="visit(left, span)" @pointerdown.capture="swipe = null" @pointerdown="swipeStart" @pointerup="swipeEnd" @pointercancel="swipe = null">
            <JournalNote
              v-for="n in pageNotes(p)" :key="n.id" :note="n" :width="noteWidth" :foot="foot" :managing="managing" :movable="!managing && canMove(n)"
              :class="{ dragging: dragging === n.id, selected: selected === n.id, shake: shaking === n.id, tearing: tearing.has(n.id), picked: managing && picked.has(n.id), faded: faded(n) }"
              :style="{ zIndex: front.indexOf(n.id) + 4 }" tabindex="0" :role="managing ? 'checkbox' : 'group'" :aria-checked="managing ? picked.has(n.id) : undefined"
              :aria-label="managing ? `选择 ${n.author} 的便条：${noteWords(n)}` : `${n.author}：${noteWords(n)}`" :aria-description="managing ? undefined : canMove(n) ? '方向键挪动，删除键撕掉' : '按回车盖小红花'"
              @click="managing && toggle(n.id)" @pointerdown="down(n, $event)" @pointermove="move" @pointerup="up" @pointercancel="drop" @keydown="nudge(n, $event)"
              @like="like(n, $event)" @report="reporting = { kind: 'note', id: n.id, words: noteWords(n) }" @tear="tear(n)"
            />
          </JournalPage>
          <i v-if="!single" class="spine" aria-hidden="true" />
          <i v-if="area" class="lasso" :style="{ left: `${area.left}px`, top: `${area.top}px`, width: `${area.right - area.left}px`, height: `${area.bottom - area.top}px` }" />
          <template v-if="!single"><button type="button" class="turn-btn prev" data-silent :disabled="!canPrev" @click="prevPage"><ChevronLeft :size="16" />上一页</button><button type="button" class="turn-btn next" data-silent :disabled="!canNext" @click="nextPage">下一页<ChevronRight :size="16" /></button></template>
        </div>
        <JournalLeaf v-if="turning" :key="`${turning.from}-${turning.to}`" :dir="turning.dir" :single="single" v-bind="leaf" :notes="pageNotes" :ready="ready" :width="noteWidth" :foot="foot" :mark="mark" />
      </div>
    </section>
    <p class="said" role="status">第 {{ shown.join('、') }} 页{{ shown.every(ready) ? `，共 ${shown.reduce((n, p) => n + pageNotes(p).length, 0)} 张便条` : '' }}</p>

    <!-- 手机：翻页、目录、贴一张都在拇指够得着的地方 -->
    <div v-if="single && !failed" class="thumb">
      <button type="button" class="icon-button" data-silent aria-label="上一页" :disabled="!canPrev" @click="prevPage"><ChevronLeft :size="20" /></button>
      <button type="button" class="where num" aria-haspopup="dialog" :aria-label="`第 ${left} 页，打开目录`" @click="jumping = true">P.{{ where }}<small> / {{ TOTAL }}</small></button>
      <button type="button" class="icon-button" data-silent aria-label="下一页" :disabled="!canNext" @click="nextPage"><ChevronRight :size="20" /></button>
      <UiButton v-if="!managing" variant="primary" @click="writing = true"><Plus :size="17" />贴这页</UiButton>
    </div>

    <Transition name="pickbar"><NotePickBar v-if="managing" :count="chosen.length" :all="hasAll(picked, matched)" :empty="gathering || !matched.length" @all="picked = toggleAll(picked, matched)" @invert="picked = invertPick(picked, matched)" @peel="ask" @leave="leave" /></Transition>

    <JournalJump :open="jumping" :page="page" :shown="shown" :counts="written" @close="jumping = false" @go="turnTo" />
    <ReportDialog :target="reporting" @close="reporting = null" />
    <NoteComposer :open="writing" :quick="fromHome" :page="page" :page-choices="fromHome ? undefined : shown" :held="(p) => (ready(p) ? pageNotes(p) : undefined)" @close="writing = fromHome = false" @posted="posted" />
    <BaseDialog :open="!!removing" title="撕掉这张便条？" @close="removing = null"><p class="confirm">{{ removing ? noteWords(removing) : '' }}</p><div class="acts"><UiButton @click="removing = null">留着</UiButton><UiButton variant="danger" @click="remove">撕掉</UiButton></div></BaseDialog>
    <template v-if="admin">
      <BaseDialog :open="confirming" :title="`揭掉这 ${batch.length} 张便条？`" :persistent="peeling" @close="confirming = false">
        <ul class="glance"><li v-for="n in batch.slice(0, 3)" :key="n.id" :style="{ background: COLORS[n.color] ?? COLORS.yellow }"><p>{{ noteWords(n) }}</p><small>{{ n.author }} · 第 {{ pageOf(n) }} 页</small></li></ul>
        <p class="rest"><template v-if="batch.length > 3">还有 {{ batch.length - 3 }} 张。</template>揭掉后会在回收站放 30 天，期间可以找回。</p>
        <div class="acts"><UiButton :disabled="peeling" @click="confirming = false">留着</UiButton><UiButton variant="danger" :loading="peeling" @click="peel">揭掉 {{ batch.length }} 张</UiButton></div>
      </BaseDialog>
      <AdminDesk :open="desk" :empty="!Object.keys(written).length" @close="desk = false" @count="waiting = $event" @removed="refresh" @trash="desk = false; trash = true" @batch="desk = false; void enter()" />
      <NoteTrash :open="trash" :colors="COLORS" @close="trash = false" @restored="refresh" />
    </template>
  </div>
</template>

<style scoped>
.page { --book-paper: #fcf8ef; --book-back: #f2e8d4; --book-dot: rgba(110, 88, 62, .17); --book-ink: #7d6f5c; --page-edge: #e6dcc8; --page-edge-2: #d9cdb6; }
[data-theme='dark'] .page { --book-paper: #27221c; --book-back: #1f1a15; --book-dot: rgba(255, 236, 204, .08); --book-ink: #a89a86; --page-edge: #1c1813; --page-edge-2: #14110e; }
/* 一屏放完：标题和翻页条占多高就多高，剩下的都给书本；实在太矮（手机横过来）才滚 */
.wall { display: flex; flex-direction: column; height: 100%; min-height: 440px; padding-block: 16px 22px; }
.top { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 14px; } .top > :first-child { flex: 1 1 0; min-width: 0; } .page-title { white-space: nowrap; }
.top .page-lead { margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tools { flex: none; display: flex; gap: 9px; }
.waiting { display: inline-grid; place-items: center; min-width: 19px; height: 19px; margin-left: 2px; padding: 0 5px; border-radius: 99px; background: var(--danger); color: #fff; font-size: 11px; }
.said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

/* 布面精装：电脑摊开两页，手机是窄书脊加书口的页叠 */
.cover { position: relative; isolation: isolate; flex: 1 1 0; display: flex; min-height: 0; max-height: 860px; padding: 13px 14px 18px; border-radius: 18px; background: linear-gradient(145deg, #6b4e38, #4a3423); box-shadow: 0 18px 36px -14px rgba(38, 24, 10, .38), 0 4px 0 #3a2719; } [data-theme='dark'] .cover { background: linear-gradient(145deg, #3b2a1d, #22170f); box-shadow: 0 18px 40px -14px rgba(0, 0, 0, .7), 0 4px 0 #160f09; }
.cover.single { padding: 9px 12px 12px 0; border-radius: 14px; }
.edge { flex: none; width: 16px; background: linear-gradient(90deg, #3e2a1b, #6b4e38 65%, #3e2a1b); box-shadow: 2px 0 8px rgba(0, 0, 0, .25); }
.ribbon { position: absolute; top: -5px; left: 50%; z-index: 40; width: 22px; height: 50px; margin-left: -11px; padding: 0; border: 0; background: linear-gradient(180deg, #b8321a, #d94a2b 75%, #c43a1f); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%); transition: transform .22s var(--ease-spring); } .single .ribbon { left: 50%; width: 20px; height: 42px; } @media (hover: hover) { .ribbon:hover { transform: translateY(4px); } }
.opened { position: relative; flex: 1; min-width: 0; }
.spread { position: relative; display: grid; grid-template-columns: 1fr 1fr; height: 100%; overflow: hidden; border-radius: 10px; background: radial-gradient(var(--book-dot) 1.15px, transparent 1.15px) 0 0 / 18px 18px, var(--book-paper); box-shadow: 0 3px 0 var(--page-edge), 0 6px 0 var(--page-edge-2), 0 8px 18px rgba(0, 0, 0, .2); }
.spread.single { grid-template-columns: 1fr; border-radius: 0 12px 12px 0; box-shadow: 2px 0 0 var(--page-edge), 4px 0 0 var(--page-edge-2), 6px 0 0 var(--page-edge); }
/* 竖着滑滚页面，横着滑交给脚本翻页 */
.sheet { touch-action: pan-y; } .busy .sheet { pointer-events: none; }
.spine { position: absolute; top: 0; bottom: 0; left: 50%; z-index: 22; width: 32px; margin-left: -16px; background: linear-gradient(90deg, transparent, rgba(50, 35, 18, .14) 45%, rgba(50, 35, 18, .24) 50%, rgba(50, 35, 18, .1) 56%, transparent); pointer-events: none; } .spine::after { content: ''; position: absolute; top: 18px; bottom: 18px; left: 50%; border-left: 1.5px dashed rgba(90, 68, 44, .28); }
.turn-btn { position: absolute; bottom: 9px; z-index: 26; display: inline-flex; align-items: center; gap: 3px; min-height: 32px; padding: 0 12px; border: 1.5px solid var(--border-strong); border-radius: 999px; background: var(--surface); color: var(--text-h); font-size: 12.5px; font-weight: 700; box-shadow: 0 2px 0 var(--edge-3d); } .turn-btn:active:enabled { transform: translateY(2px); box-shadow: none; } .turn-btn:disabled { opacity: .4; } .prev { left: 14px; } .next { right: 14px; }
.lasso { position: absolute; z-index: 100; border: 1.5px solid var(--accent); border-radius: 6px; background: var(--accent-soft); pointer-events: none; }

.thumb { flex: none; z-index: 30; display: flex; align-items: center; gap: 7px; margin-top: 13px; padding: 6px; border: 1.5px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-float); } .thumb .icon-button { flex: none; width: 42px; height: 42px; } .thumb .icon-button:disabled { opacity: .35; } .thumb .ui-button { flex: 1; }
.where { flex: 1 1 auto; min-height: 42px; padding: 0 8px; border: 0; border-radius: 11px; background: var(--surface-2); color: var(--text-h); font-size: 14px; font-weight: 800; white-space: nowrap; } .where small { color: var(--text-faint); font-size: 11.5px; }

/* 批量管理多出查找和操作条，书本保持够用的高度，这时才滚 */
.wall.managing { height: auto; padding-bottom: 130px; } .managing .cover { flex: none; height: clamp(460px, calc(100dvh - 300px), 720px); }
@media (max-width: 767px) { .wall { padding-block: 10px 10px; } .wall .top { margin-bottom: 11px; } .tools { gap: 7px; } }
.hits { display: flex; gap: 8px; margin: -8px 0 16px; padding: 3px; overflow-x: auto; scrollbar-width: none; } .hits .chip { flex: none; } .hits span { margin-left: 5px; color: var(--text-faint); } .hits [aria-pressed='true'] span { color: inherit; }
.glance { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; } .glance li { padding: 12px 16px; border-radius: 3px 3px 14px 3px; color: #2d2718; } .glance p { overflow: hidden; color: inherit; font-size: 14px; line-height: 1.5; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .glance small { color: #2d2718a8; font-size: 12px; } .rest { margin-top: 14px; font-size: 13.5px; }
.confirm { white-space: pre-wrap; overflow-wrap: anywhere; } .acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
</style>
