<script setup lang="ts">
/** 冰箱贴留言墙：自由拖拽、点赞、贴 emoji。内容一律纯文本渲染；位置用百分比，手机和电脑看到的是同一面墙。管理员另有批量管理与回收站。 */
import { ArchiveRestore, Check, Flag, Heart, ListChecks, Plus, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getReports } from '../../api/admin'
import { batchDeleteNotes, batchRestoreNotes, deleteNote, likeNote, listNotes, moveNote, type Note } from '../../api/life'
import BaseDialog from '../../components/common/BaseDialog.vue'
import AdminDesk from '../../components/life/AdminDesk.vue'
import { NOTE_COLORS as COLORS, noteWords } from '../../components/life/noteColors'
import NoteComposer from '../../components/life/NoteComposer.vue'
import NotePickBar from '../../components/life/NotePickBar.vue'
import NotePicker, { boxOf, hasAll, hitNotes, invertPick, matchNotes, putBack, toggleAll, type Box } from '../../components/life/NotePicker.vue'
import NoteTrash from '../../components/life/NoteTrash.vue'
import { hang, still, type Swing } from '../../components/life/noteSwing'
import { artUrl } from '../../components/life/pixelNote'
import ReportDialog, { type ReportTarget } from '../../components/life/ReportDialog.vue'
import TapeNote from '../../components/life/TapeNote.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { inkIn } from '../../composables/useInkTyping'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'

const notes = ref<Note[]>([])
const admin = ref(false)
const loading = ref(true)
const failed = ref('')
const board = ref<HTMLElement | null>(null)
const width = ref(1000)
const writing = ref(false)
const removing = ref<Note | null>(null)
const reporting = ref<ReportTarget | null>(null)
const front = ref<number[]>([])

/** 批量揭掉或撤销后加一：在那之前发出的列表请求已经过时，不再写进来 */
let epoch = 0
/** 墙上这份列表的版本号。自己动过便条就清空，下一次照旧拿完整的；旧后端不给、新后端读不到时都是空，也按没有处理。只留在这一页里，退出登录、换账号时跟着页面一起没了 */
let version = '', fullAt = 0
const FULL_EVERY = 300_000
/** light 只给定时刷新用：带上版本号，墙没变就什么都不动 */
async function load(quiet = false, light = false) {
  const own = epoch
  try {
    const data = await listNotes(light && Date.now() - fullAt < FULL_EVERY ? version : '')
    if (own !== epoch) return
    failed.value = ''
    if ('unchanged' in data) return
    admin.value = data.admin
    // 正在拖动时不覆盖位置；没写进来的那份不能记版本号，否则会一直以为没变
    if (!drag) { notes.value = data.notes; version = data.version ?? ''; fullAt = Date.now() }
  } catch (e) { if (!quiet) failed.value = e instanceof Error ? e.message : '留言加载失败' } finally { loading.value = false }
}
let timer: ReturnType<typeof setInterval> | undefined
let observer: ResizeObserver | null = null
const route = useRoute()
const router = useRouter()
onMounted(() => {
  // 从首页点「贴一张」过来：直接打开写便条，并去掉参数，刷新时不再弹
  if (route.query.compose) { writing.value = true; void router.replace({ query: {} }) }
  void load()
  timer = setInterval(() => { if (!document.hidden && !managing.value) void load(true, true) }, 20_000)
  observer = new ResizeObserver(([e]) => { width.value = e!.contentRect.width })
  observer.observe(board.value!)
})
onBeforeUnmount(() => { clearInterval(timer); observer?.disconnect(); lassoEnd(); still(); removeEventListener('keydown', onKey) })

const noteWidth = computed(() => (width.value < 560 ? 132 : 184))
/** 墙的高度随张数增长，窄屏自动更高 */
const height = computed(() => Math.max(560, Math.ceil((notes.value.length * noteWidth.value * noteWidth.value * 1.5) / Math.max(320, width.value))))
const place = (n: Note) => ({ left: `calc((100% - ${noteWidth.value}px) * ${n.x / 100})`, top: `calc((100% - ${noteWidth.value}px) * ${n.y / 100})`, width: `${noteWidth.value}px`, zIndex: front.value.indexOf(n.id) + 2, '--r': `${n.rotate}deg`, background: COLORS[n.color] ?? COLORS.yellow })
const canMove = (n: Note) => n.mine || admin.value

let drag: { note: Note; dx: number; dy: number; moved: boolean; x: number; y: number; el: HTMLElement; swing?: Swing } | null = null
const dragging = ref(0)
function raise(id: number) { front.value = [...front.value.filter((x) => x !== id), id].slice(-60) }
function down(n: Note, e: PointerEvent) {
  if (managing.value || !canMove(n) || e.button > 0 || (e.target as HTMLElement).closest('button')) return
  const el = e.currentTarget as HTMLElement
  still(el) // 上一次还没晃停就又拿起来：先摆正再量
  const r = el.getBoundingClientRect()
  drag = { note: n, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, x: n.x, y: n.y, el }
  el.setPointerCapture(e.pointerId)
  raise(n.id)
}
function move(e: PointerEvent) {
  if (!drag || !board.value) return
  const r = board.value.getBoundingClientRect(), w = noteWidth.value
  const x = ((e.clientX - drag.dx - r.left) / (r.width - w)) * 100, y = ((e.clientY - drag.dy - r.top) / (r.height - w)) * 100
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 0.6) return
  if (!drag.moved) { drag.moved = true; dragging.value = drag.note.id; drag.swing = hang(drag.el); play('card') }
  const from = drag.note.x
  drag.note.x = Math.min(100, Math.max(0, x))
  drag.swing?.pull(((drag.note.x - from) / 100) * (r.width - w))
  drag.note.y = Math.min(100, Math.max(0, y))
}
async function up() {
  const d = drag
  drag = null
  dragging.value = 0
  if (!d?.moved) return
  d.swing?.drop()
  version = ''
  play('wood')
  vibrate(8)
  try { await moveNote(d.note.id, Math.round(d.note.x * 10) / 10, Math.round(d.note.y * 10) / 10) } catch (e) { d.note.x = d.x; d.note.y = d.y; toast.error(e instanceof Error ? e.message : '没有移动成功') }
}
/** 键盘也能挪：方向键每次 2% */
async function nudge(n: Note, e: KeyboardEvent) {
  if (managing.value) {
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) toggle(n.id) }
    return
  }
  const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]
  if (!step || !canMove(n)) return
  e.preventDefault()
  version = ''
  n.x = Math.min(100, Math.max(0, n.x + step[0]!))
  n.y = Math.min(100, Math.max(0, n.y + step[1]!))
  try { await moveNote(n.id, n.x, n.y) } catch { /* 下次刷新会回到原位 */ }
}
async function like(n: Note, e: Event) {
  version = ''
  n.liked = !n.liked
  n.likes += n.liked ? 1 : -1
  play(n.liked ? 'pop' : 'wood')
  if (n.liked) echoAt(e, '♥ +1', TINTS.sakura)
  try { Object.assign(n, await likeNote(n.id)) } catch (e) { n.liked = !n.liked; n.likes += n.liked ? 1 : -1; toast.error(e instanceof Error ? e.message : '没有点上') }
}
/** 贴在当前能看到的区域里，而不是整面墙随机 */
function spot() {
  const view = board.value!.getBoundingClientRect(), scroller = board.value!.closest('.main, main')?.getBoundingClientRect()
  const top = Math.max(0, (scroller?.top ?? 0) - view.top), visible = Math.min(view.height, (scroller?.height ?? innerHeight) * 0.6)
  return { x: Math.round(8 + Math.random() * 84), y: Math.round(Math.min(96, ((top + Math.random() * visible) / view.height) * 100)) }
}
async function posted(id: number) {
  await load(true)
  raise(id)
  await nextTick()
  inkIn(board.value?.querySelector(`[data-id="${id}"] p`))
}
async function remove() {
  const n = removing.value!
  removing.value = null
  try { await deleteNote(n.id); version = ''; notes.value = notes.value.filter((x) => x.id !== n.id); play('card') } catch (e) { toast.error(e instanceof Error ? e.message : '没有揭掉，请重试') }
}

// ---- 管理员：管理台。按钮上标着还有几条举报没处理 ----
const desk = ref(false)
const waiting = ref(0)
watch(admin, (on) => { if (on) getReports().then((list) => { waiting.value = list.length }, () => { /* 打开管理台时会再取一次 */ }) })

// ---- 管理员：批量管理。期间暂停轮询和拖拽，点便条就是勾选 ----
const managing = ref(false)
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

function enter() {
  still()
  managing.value = true
  picked.value = new Set()
  keyword.value = ''
  addEventListener('keydown', onKey)
}
async function leave() {
  managing.value = false
  lassoEnd()
  removeEventListener('keydown', onKey)
  void load(true)
  await nextTick()
  if (document.activeElement === document.body) (entry.value?.$el as HTMLElement | undefined)?.focus({ preventScroll: true })
}
function onKey(e: KeyboardEvent) {
  // 弹窗、快捷面板开着时 Esc 归它们；输入法选词时也不算
  if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented || document.querySelector('[role="dialog"]')) return
  if (lasso) { picked.value = lasso.base; lassoEnd() } else void leave()
}
function toggle(id: number) {
  picked.value = toggleAll(picked.value, [id])
  play('toggle', picked.value.has(id))
}

// 框选：只给鼠标和触控笔用，手指在空白处要留给滚动。坐标都以板面为原点，页面滚动后仍对得上
let lasso: { x: number; y: number; cx: number; cy: number; base: Set<number>; boxes: Array<Box & { id: number }>; scroller: Element | null; top: number; frame: number } | null = null
const area = ref<Box | null>(null)
function onBoard(cx: number, cy: number) {
  const el = board.value!, r = el.getBoundingClientRect()
  return { x: Math.min(el.clientWidth, Math.max(0, cx - r.left - el.clientLeft)), y: Math.min(el.clientHeight, Math.max(0, cy - r.top - el.clientTop)) }
}
function lassoStart(e: PointerEvent) {
  if (!managing.value || e.pointerType === 'touch' || e.button > 0 || (e.target as HTMLElement).closest('.note, button')) return
  const el = board.value!, origin = el.getBoundingClientRect(), left = origin.left + el.clientLeft, top = origin.top + el.clientTop
  const boxes = [...el.querySelectorAll<HTMLElement>('.note')].map((note) => {
    const r = note.getBoundingClientRect()
    return { id: Number(note.dataset.id), left: r.left - left, top: r.top - top, right: r.right - left, bottom: r.bottom - top }
  })
  const scroller = el.closest('main')
  lasso = { ...onBoard(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY, base: new Set(e.shiftKey ? picked.value : []), boxes, scroller, top: scroller?.scrollTop ?? 0, frame: requestAnimationFrame(lassoFrame) }
  el.setPointerCapture(e.pointerId)
}
function lassoMove(e: PointerEvent) {
  if (!lasso) return
  lasso.cx = e.clientX
  lasso.cy = e.clientY
  sweep()
}
function sweep() {
  if (!lasso) return
  const { x, y } = onBoard(lasso.cx, lasso.cy)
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
function lassoEnd() {
  if (lasso) cancelAnimationFrame(lasso.frame)
  lasso = null
  area.value = null
}

function ask() {
  batch.value = chosen.value
  confirming.value = batch.value.length > 0
}
async function peel() {
  if (peeling.value) return
  const asked = batch.value
  peeling.value = true
  try {
    const { ids } = await batchDeleteNotes(asked.map((n) => n.id))
    epoch++
    version = ''
    confirming.value = false
    // 没处理到的是别人刚揭掉的，同样不在墙上了
    const gone = new Set(asked.map((n) => n.id)), done = asked.filter((n) => ids.includes(n.id))
    notes.value = notes.value.filter((n) => !gone.has(n.id))
    picked.value = new Set()
    play('card')
    if (done.length) toast.success(`揭掉了 ${done.length} 张便条`, { duration: 5000, action: { label: '撤销', run: () => void undo(done) } })
    else toast.error('这些便条已经被揭掉了')
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有揭掉，请重试') } finally { peeling.value = false }
}
async function undo(done: Note[]) {
  try {
    const { ids } = await batchRestoreNotes(done.map((n) => n.id))
    epoch++
    version = ''
    notes.value = putBack(notes.value, done.filter((n) => ids.includes(n.id)))
    play('stamp')
    // 录音进过回收站就换了地址，手里的旧地址放不出来：重新取一次
    if (done.some((n) => n.voice)) void load(true)
    if (ids.length) toast.success(`放回了 ${ids.length} 张便条`)
    else toast.error('这些便条已经不在回收站里了')
  } catch (e) { toast.error(`没有撤销成功，可以到回收站里恢复。${e instanceof Error ? e.message : ''}`) }
}
const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
</script>

<template>
  <div class="page" :class="{ managing }">
    <header><div><h1 class="page-title">📌 冰箱贴手账墙</h1><p class="page-lead">给家人朋友留张便条，不想打字就留句话。自己的可以拖到任何地方。</p></div>
      <div v-if="!managing" class="tools">
        <template v-if="admin"><UiButton @click="desk = true"><ShieldCheck :size="17" />管理台<b v-if="waiting" class="waiting num" :aria-label="`${waiting} 条举报`">{{ waiting }}</b></UiButton><UiButton @click="trash = true"><ArchiveRestore :size="17" />回收站</UiButton><UiButton ref="entry" :disabled="!notes.length" @click="enter"><ListChecks :size="17" />批量管理</UiButton></template>
        <UiButton variant="primary" @click="writing = true"><Plus :size="18" />贴一张</UiButton>
      </div>
    </header>
    <NotePicker v-if="managing" v-model:keyword="keyword" v-model:picked="picked" :notes="notes" :matched="matched" />
    <div ref="board" class="board" :style="{ height: `${height}px` }" @pointerdown="lassoStart" @pointermove="lassoMove" @pointerup="lassoEnd" @pointercancel="lassoEnd">
      <EmptyState v-if="failed" mood="mend" title="留言没有取到" :description="failed"><UiButton @click="load()">重试</UiButton></EmptyState>
      <EmptyState v-else-if="!loading && !notes.length" mood="cheer" title="冰箱门还空着" description="来贴第一张吧。" />
      <TransitionGroup name="note">
        <article v-for="n in notes" :key="n.id" class="note" :class="{ mine: !managing && canMove(n), dragging: dragging === n.id, picked: managing && picked.has(n.id), faded: faded(n) }" :style="place(n)" :data-id="n.id" :tabindex="managing || canMove(n) ? 0 : undefined" :role="managing ? 'checkbox' : undefined" :aria-checked="managing ? picked.has(n.id) : undefined" :aria-label="managing ? `选择 ${n.author} 的便条：${noteWords(n)}` : `${n.author}：${noteWords(n)}`" @click="managing && toggle(n.id)" @pointerdown="down(n, $event)" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="nudge(n, $event)">
          <span v-if="managing" class="tick" aria-hidden="true"><Check :size="15" :stroke-width="3.2" /></span><span v-if="n.emoji" class="sticker">{{ n.emoji }}</span>
          <img v-if="n.art && artUrl(n.art)" class="art" :src="artUrl(n.art)" :alt="n.text ? '' : `${n.author}画的像素贴纸`" draggable="false" />
          <p v-if="n.text">{{ n.text }}</p>
          <TapeNote v-if="n.voice" :voice="n.voice" :still="managing" />
          <button v-if="!managing && !canMove(n)" type="button" class="flag" aria-label="举报" @click="reporting = { kind: 'note', id: n.id, words: noteWords(n) }"><Flag :size="12" /></button>
          <footer><small>{{ n.author }} {{ when(n.created_at) }}</small>
            <button v-if="!managing && canMove(n)" type="button" aria-label="揭掉" @click="removing = n"><Trash2 :size="14" /></button>
            <button v-if="!managing" type="button" class="heart" :class="{ on: n.liked }" :aria-pressed="n.liked" :aria-label="`赞，${n.likes}`" data-silent @click="like(n, $event)"><Heart :key="String(n.liked)" :size="15" :fill="n.liked ? 'currentColor' : 'none'" /><span v-if="n.likes" class="num">{{ n.likes }}</span></button></footer>
        </article>
      </TransitionGroup>
      <i v-if="area" class="lasso" :style="{ left: `${area.left}px`, top: `${area.top}px`, width: `${area.right - area.left}px`, height: `${area.bottom - area.top}px` }" />
    </div>
    <Transition name="pickbar"><NotePickBar v-if="managing" :count="chosen.length" :all="hasAll(picked, matched)" :empty="!matched.length" @all="picked = toggleAll(picked, matched)" @invert="picked = invertPick(picked, matched)" @peel="ask" @leave="leave" /></Transition>

    <ReportDialog :target="reporting" @close="reporting = null" />
    <NoteComposer :open="writing" :spot="spot" @close="writing = false" @posted="posted" />
    <BaseDialog :open="!!removing" title="揭掉这张便条？" @close="removing = null"><p class="confirm">{{ removing ? noteWords(removing) : '' }}</p><div class="acts"><UiButton @click="removing = null">留着</UiButton><UiButton variant="danger" @click="remove">揭掉</UiButton></div></BaseDialog>
    <template v-if="admin">
      <BaseDialog :open="confirming" :title="`揭掉这 ${batch.length} 张便条？`" :persistent="peeling" @close="confirming = false">
        <ul class="glance"><li v-for="n in batch.slice(0, 3)" :key="n.id" :style="{ background: COLORS[n.color] ?? COLORS.yellow }"><p>{{ noteWords(n) }}</p><small>{{ n.author }}</small></li></ul>
        <p class="rest"><template v-if="batch.length > 3">还有 {{ batch.length - 3 }} 张。</template>揭掉后会在回收站放 30 天，期间可以找回。</p>
        <div class="acts"><UiButton :disabled="peeling" @click="confirming = false">留着</UiButton><UiButton variant="danger" :loading="peeling" @click="peel">揭掉 {{ batch.length }} 张</UiButton></div>
      </BaseDialog>
      <AdminDesk :open="desk" @close="desk = false" @count="waiting = $event" @removed="load(true)" />
      <NoteTrash :open="trash" :colors="COLORS" @close="trash = false" @restored="load(true)" />
    </template>
  </div>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 18px; }
/* 冰箱门：竖向拉丝 + 一道门缝 */
.board { position: relative; overflow: hidden; border: 1.5px solid var(--border-strong); border-radius: 20px; background: repeating-linear-gradient(90deg, rgba(255, 255, 255, .06) 0 2px, rgba(0, 0, 0, .035) 2px 3px), linear-gradient(105deg, #dfd9ce, #eee9e0 42%, #d5cec2); box-shadow: inset 0 2px 0 #fffdf7b0, 0 3px 0 var(--edge-3d); }
[data-theme='dark'] .board { background: repeating-linear-gradient(90deg, rgba(255, 255, 255, .04) 0 2px, rgba(0, 0, 0, .12) 2px 3px), linear-gradient(105deg, #28231e, #342e27 42%, #221e1a); box-shadow: inset 0 1px 0 #fff3e022; }
.note { position: absolute; display: flex; flex-direction: column; min-height: 128px; padding: 21px 14px 7px; border-radius: 3px 3px 18px 3px; color: #2b2316; box-shadow: 0 1px 2px #0003, 0 10px 18px -8px #0006; transform: rotate(var(--r)); transition: transform .34s var(--ease-spring), box-shadow .2s, left .34s var(--ease-spring), top .34s var(--ease-spring); user-select: none; }
.mine { cursor: grab; touch-action: none; }
.dragging { transition: transform .2s, box-shadow .2s; transform: rotate(0) scale(1.07); box-shadow: 0 22px 36px -8px #0007; cursor: grabbing; }
/* 和纸胶带与右下角的卷边 */
.note::before { content: ''; position: absolute; left: 50%; top: -5px; width: 56px; height: 15px; margin-left: -28px; border-radius: 2px; background: rgba(255, 255, 255, .56); box-shadow: 0 1px 2px rgba(0, 0, 0, .1); transform: rotate(-2deg); } .note::after { content: ''; position: absolute; right: 0; bottom: 0; width: 19px; height: 19px; border-bottom-right-radius: 18px; background: linear-gradient(135deg, transparent 48%, rgba(33, 27, 22, .13) 52%, rgba(255, 255, 255, .45) 100%); pointer-events: none; }
.art { align-self: center; width: 78px; margin-bottom: 5px; border-radius: 7px; image-rendering: pixelated; pointer-events: none; }
.sticker { position: absolute; right: 4px; top: 1px; font-size: 24px; transform: rotate(9deg); }
.note p { flex: 1; font-size: 15px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.note footer { display: flex; align-items: center; margin: 6px -4px 0 0; } .note small { flex: 1; min-width: 0; overflow: hidden; font-size: 11.5px; color: #2d2718a8; text-overflow: ellipsis; white-space: nowrap; }
.note button { display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-width: 32px; height: 32px; padding: 0 5px; border: 0; background: none; color: #2d271899; font-size: 13px; }
/* 放在左上角胶带旁边的空处：底栏窄，再多一个按钮日期就显示不下 */
.note .flag { position: absolute; left: 0; top: 0; width: 32px; height: 26px; color: #2d27184d; } .note .flag:hover, .note .flag:focus-visible { color: #2d2718b0; }
.waiting { display: inline-grid; place-items: center; min-width: 20px; height: 20px; margin-left: 2px; padding: 0 6px; border-radius: 99px; background: var(--danger); color: #fff; font-size: 12px; }
.heart.on { color: #d2263c; } .heart.on svg { animation: thump .34s var(--ease-spring); } @keyframes thump { 0% { transform: scale(.4); } 45% { transform: scale(1.45); } }
.note-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .note-enter-from { opacity: 0; transform: rotate(12deg) scale(1.5); } .note-leave-active { transition: transform .35s ease-in, opacity .35s; } .note-leave-to { opacity: 0; transform: rotate(20deg) translateY(120px); }
.tools { display: flex; flex-wrap: wrap; gap: 12px; }
/* 批量管理：底部给悬浮栏让位，最下面的便条也能滚到它上方 */
.managing { padding-bottom: 130px; }
/* isolation：便条的叠放层级只在墙内比较，不会盖住悬浮栏 */
.managing .board { isolation: isolate; user-select: none; -webkit-user-select: none; }
.managing .note { cursor: pointer; } .managing .note:focus-visible { outline-offset: 5px; }
.note.picked { box-shadow: 0 0 0 3.5px var(--danger), 0 14px 24px -8px #0007; }
.note.faded { opacity: .3; }
/* 便条的纸色不随主题变，勾选框也用固定颜色 */
.tick { position: absolute; left: 9px; top: 5px; display: grid; place-items: center; width: 23px; height: 23px; border: 2px solid #2d271899; border-radius: 8px; background: #ffffffb8; color: transparent; transition: background-color .15s, border-color .15s; }
.picked .tick { border-color: #c81e1e; background: #c81e1e; color: #fff; }
.lasso { position: absolute; z-index: 200; border: 1.5px solid var(--accent); border-radius: 6px; background: var(--accent-bg); pointer-events: none; }
.glance { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; } .glance li { padding: 13px 18px; border-radius: 3px 3px 15px 3px; color: #2d2718; } .glance small { font-size: 12px; color: #2d2718a8; }
.glance p { display: -webkit-box; overflow: hidden; font-size: 14.5px; line-height: 1.55; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.rest { margin-top: 18px; font-size: 14px; }
@media (hover: hover) and (pointer: fine) { .managing .board { cursor: crosshair; } }
.confirm { white-space: pre-wrap; overflow-wrap: anywhere; } .acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
@media (max-width: 640px) { .tools { gap: 9px; } .tools > :not(:only-child) { padding-inline: 13px; } .managing { padding-bottom: 170px; } .tick { left: 7px; top: 4px; width: 21px; height: 21px; } .note { min-height: 104px; padding: 18px 11px 5px; } .note p { font-size: 13.5px; } .sticker { font-size: 20px; } .board { border-radius: 16px; } }
</style>
