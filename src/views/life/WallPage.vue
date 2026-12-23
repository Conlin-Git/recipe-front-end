<script setup lang="ts">
/** 冰箱贴留言墙：自由拖拽、点赞、贴 emoji。内容一律纯文本渲染；位置用百分比，手机和电脑看到的是同一面墙。 */
import { Heart, Plus, Trash2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { createNote, deleteNote, likeNote, listNotes, moveNote, type Note, type NoteColor } from '../../api/life'
import BaseDialog from '../../components/common/BaseDialog.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { announceUnlocked } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'

const COLORS: Record<NoteColor, string> = { yellow: '#ffe27a', pink: '#ffb8d2', blue: '#aee0f5', green: '#c3ecb0', purple: '#d8c7fb', orange: '#ffc58f' }
const EMOJIS = ['', '❤️', '🌟', '🍀', '🎂', '🐱', '🍜', '☕️', '🌈', '🎮', '💪', '😴']
const notes = ref<Note[]>([])
const admin = ref(false)
const loading = ref(true)
const failed = ref('')
const board = ref<HTMLElement | null>(null)
const width = ref(1000)
const writing = ref(false)
const saving = ref(false)
const removing = ref<Note | null>(null)
const draft = reactive({ text: '', color: 'yellow' as NoteColor, emoji: '' })
const front = ref<number[]>([])

async function load(quiet = false) {
  try {
    const data = await listNotes()
    admin.value = data.admin
    // 正在拖动时不覆盖位置
    if (!drag) notes.value = data.notes
    failed.value = ''
  } catch (e) { if (!quiet) failed.value = e instanceof Error ? e.message : '留言加载失败' } finally { loading.value = false }
}
let timer: ReturnType<typeof setInterval> | undefined
let observer: ResizeObserver | null = null
onMounted(() => {
  void load()
  timer = setInterval(() => { if (!document.hidden) void load(true) }, 20_000)
  observer = new ResizeObserver(([e]) => { width.value = e!.contentRect.width })
  observer.observe(board.value!)
})
onBeforeUnmount(() => { clearInterval(timer); observer?.disconnect() })

const noteWidth = computed(() => (width.value < 560 ? 132 : 184))
/** 墙的高度随张数增长，窄屏自动更高 */
const height = computed(() => Math.max(560, Math.ceil((notes.value.length * noteWidth.value * noteWidth.value * 1.5) / Math.max(320, width.value))))
const place = (n: Note) => ({ left: `calc((100% - ${noteWidth.value}px) * ${n.x / 100})`, top: `calc((100% - ${noteWidth.value}px) * ${n.y / 100})`, width: `${noteWidth.value}px`, zIndex: front.value.indexOf(n.id) + 2, '--r': `${n.rotate}deg`, background: COLORS[n.color] ?? COLORS.yellow })
const canMove = (n: Note) => n.mine || admin.value

let drag: { note: Note; dx: number; dy: number; moved: boolean; x: number; y: number } | null = null
const dragging = ref(0)
function raise(id: number) { front.value = [...front.value.filter((x) => x !== id), id].slice(-60) }
function down(n: Note, e: PointerEvent) {
  if (!canMove(n) || e.button > 0 || (e.target as HTMLElement).closest('button')) return
  const el = e.currentTarget as HTMLElement
  const r = el.getBoundingClientRect()
  drag = { note: n, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, x: n.x, y: n.y }
  el.setPointerCapture(e.pointerId)
  raise(n.id)
}
function move(e: PointerEvent) {
  if (!drag || !board.value) return
  const r = board.value.getBoundingClientRect(), w = noteWidth.value
  const x = ((e.clientX - drag.dx - r.left) / (r.width - w)) * 100, y = ((e.clientY - drag.dy - r.top) / (r.height - w)) * 100
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 0.6) return
  if (!drag.moved) { drag.moved = true; dragging.value = drag.note.id; play('card') }
  drag.note.x = Math.min(100, Math.max(0, x))
  drag.note.y = Math.min(100, Math.max(0, y))
}
async function up() {
  const d = drag
  drag = null
  dragging.value = 0
  if (!d?.moved) return
  play('wood')
  vibrate(8)
  try { await moveNote(d.note.id, Math.round(d.note.x * 10) / 10, Math.round(d.note.y * 10) / 10) } catch (e) { d.note.x = d.x; d.note.y = d.y; toast.error(e instanceof Error ? e.message : '没有移动成功') }
}
/** 键盘也能挪：方向键每次 2% */
async function nudge(n: Note, e: KeyboardEvent) {
  const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]
  if (!step || !canMove(n)) return
  e.preventDefault()
  n.x = Math.min(100, Math.max(0, n.x + step[0]!))
  n.y = Math.min(100, Math.max(0, n.y + step[1]!))
  try { await moveNote(n.id, n.x, n.y) } catch { /* 下次刷新会回到原位 */ }
}
async function like(n: Note) {
  n.liked = !n.liked
  n.likes += n.liked ? 1 : -1
  play(n.liked ? 'pop' : 'slide')
  try { Object.assign(n, await likeNote(n.id)) } catch (e) { n.liked = !n.liked; n.likes += n.liked ? 1 : -1; toast.error(e instanceof Error ? e.message : '没有点上') }
}
async function post() {
  const text = draft.text.trim()
  if (!text || saving.value) return
  saving.value = true
  // 贴在当前能看到的区域里，而不是整面墙随机
  const view = board.value!.getBoundingClientRect(), scroller = board.value!.closest('.main, main')?.getBoundingClientRect()
  const top = Math.max(0, (scroller?.top ?? 0) - view.top), visible = Math.min(view.height, (scroller?.height ?? innerHeight) * 0.6)
  try {
    const { unlocked } = await createNote({ text, color: draft.color, emoji: draft.emoji, x: Math.round(8 + Math.random() * 84), y: Math.round(Math.min(96, ((top + Math.random() * visible) / view.height) * 100)), rotate: Math.round((Math.random() * 10 - 5) * 10) / 10 })
    writing.value = false
    draft.text = draft.emoji = ''
    play('stamp')
    await load(true)
    const mine = notes.value.at(-1)
    if (mine) raise(mine.id)
    announceUnlocked(unlocked)
  } catch (e) { toast.error(e instanceof Error ? e.message : '没有贴上，请重试') } finally { saving.value = false }
}
async function remove() {
  const n = removing.value!
  removing.value = null
  try { await deleteNote(n.id); notes.value = notes.value.filter((x) => x.id !== n.id); play('card') } catch (e) { toast.error(e instanceof Error ? e.message : '没有揭掉，请重试') }
}
const when = (iso: string) => new Date(iso).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })
</script>

<template>
  <div class="page">
    <header><div><h1 class="page-title">冰箱贴</h1><p class="page-lead">给家人朋友留张便条。自己的可以拖到任何地方。</p></div><UiButton variant="primary" @click="writing = true"><Plus :size="18" />贴一张</UiButton></header>
    <div ref="board" class="board" :style="{ height: `${height}px` }">
      <EmptyState v-if="failed" title="留言没有取到" :description="failed"><UiButton @click="load()">重试</UiButton></EmptyState>
      <EmptyState v-else-if="!loading && !notes.length" title="冰箱门还空着" description="来贴第一张吧。" />
      <TransitionGroup name="note">
        <article v-for="n in notes" :key="n.id" class="note" :class="{ mine: canMove(n), dragging: dragging === n.id }" :style="place(n)" :tabindex="canMove(n) ? 0 : undefined" :aria-label="`${n.author}：${n.text}`" @pointerdown="down(n, $event)" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="nudge(n, $event)">
          <i class="magnet" /><span v-if="n.emoji" class="sticker">{{ n.emoji }}</span>
          <p>{{ n.text }}</p>
          <footer><small>{{ n.author }} {{ when(n.created_at) }}</small>
            <button v-if="canMove(n)" type="button" aria-label="揭掉" @click="removing = n"><Trash2 :size="14" /></button>
            <button type="button" class="heart" :class="{ on: n.liked }" :aria-pressed="n.liked" :aria-label="`赞，${n.likes}`" data-silent @click="like(n)"><Heart :key="String(n.liked)" :size="15" :fill="n.liked ? 'currentColor' : 'none'" /><span v-if="n.likes" class="num">{{ n.likes }}</span></button></footer>
        </article>
      </TransitionGroup>
    </div>

    <BaseDialog :open="writing" title="写张便条" @close="writing = false">
      <form class="compose" @submit.prevent="post">
        <div class="paper" :style="{ background: COLORS[draft.color] }"><textarea v-model="draft.text" maxlength="140" rows="5" placeholder="冰箱里的西瓜记得吃" aria-label="便条内容" /><span class="num">{{ draft.text.length }}/140</span><b v-if="draft.emoji">{{ draft.emoji }}</b></div>
        <div class="swatches" role="radiogroup" aria-label="颜色"><button v-for="(c, k) in COLORS" :key="k" type="button" role="radio" :aria-checked="draft.color === k" :aria-label="k" :style="{ background: c }" @click="draft.color = k" /></div>
        <div class="emojis" role="radiogroup" aria-label="贴纸"><button v-for="e in EMOJIS" :key="e" type="button" role="radio" :aria-checked="draft.emoji === e" :aria-label="e || '不贴'" @click="draft.emoji = e">{{ e || '无' }}</button></div>
        <UiButton type="submit" variant="primary" size="lg" block :loading="saving" :disabled="!draft.text.trim()">贴到冰箱上</UiButton>
      </form>
    </BaseDialog>
    <BaseDialog :open="!!removing" title="揭掉这张便条？" @close="removing = null"><p class="confirm">{{ removing?.text }}</p><div class="acts"><UiButton @click="removing = null">留着</UiButton><UiButton variant="danger" @click="remove">揭掉</UiButton></div></BaseDialog>
  </div>
</template>

<style scoped>
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 26px; }
/* 冰箱门：竖向拉丝 + 一道门缝 */
.board { position: relative; overflow: hidden; border: 1px solid var(--border-strong); border-radius: 26px; background: repeating-linear-gradient(90deg, #ffffff0a 0 2px, #0000000a 2px 3px), linear-gradient(100deg, #dfe3e6, #f2f4f5 38%, #d6dbdf); box-shadow: inset 0 2px 0 #ffffffb0, var(--shadow-2); }
[data-theme='dark'] .board { background: repeating-linear-gradient(90deg, #ffffff08 0 2px, #0000001a 2px 3px), linear-gradient(100deg, #2b3038, #3a4049 38%, #262b32); box-shadow: inset 0 1px 0 #ffffff22; }
.note { position: absolute; display: flex; flex-direction: column; min-height: 128px; padding: 29px 16px 9px; border-radius: 3px 3px 18px 3px; color: #2d2718; box-shadow: 0 1px 2px #0003, 0 10px 18px -8px #0006; transform: rotate(var(--r)); transition: transform .34s var(--ease-spring), box-shadow .2s, left .34s var(--ease-spring), top .34s var(--ease-spring); user-select: none; }
.mine { cursor: grab; touch-action: none; }
.dragging { transition: transform .2s, box-shadow .2s; transform: rotate(0) scale(1.07); box-shadow: 0 22px 36px -8px #0007; cursor: grabbing; }
.magnet { position: absolute; left: 50%; top: 6px; width: 15px; height: 15px; margin-left: -7px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ff8f7a, #c5341d 65%); box-shadow: 0 2px 3px #0005; }
.sticker { position: absolute; right: 4px; top: 1px; font-size: 24px; transform: rotate(9deg); }
.note p { flex: 1; font-size: 15px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.note footer { display: flex; align-items: center; margin: 6px -4px 0 0; } .note small { flex: 1; min-width: 0; overflow: hidden; font-size: 11.5px; color: #2d2718a8; text-overflow: ellipsis; white-space: nowrap; }
.note button { display: inline-flex; align-items: center; justify-content: center; gap: 3px; min-width: 32px; height: 32px; padding: 0 5px; border: 0; background: none; color: #2d271899; font-size: 13px; }
.heart.on { color: #d2263c; } .heart.on svg { animation: thump .34s var(--ease-spring); } @keyframes thump { 0% { transform: scale(.4); } 45% { transform: scale(1.45); } }
.note-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .note-enter-from { opacity: 0; transform: rotate(12deg) scale(1.5); } .note-leave-active { transition: transform .35s ease-in, opacity .35s; } .note-leave-to { opacity: 0; transform: rotate(20deg) translateY(120px); }
.compose { display: grid; gap: 21px; }
.paper { position: relative; padding: 14px; border-radius: 4px 4px 22px 4px; transition: background-color .2s; } .paper textarea { width: 100%; border: 0; outline: 0; resize: none; background: none; color: #2d2718; font-size: 17px; line-height: 1.5; } .paper textarea::placeholder { color: #2d271870; } .paper span { font-size: 12.5px; color: #2d2718a0; } .paper b { position: absolute; right: 12px; bottom: 8px; font-size: 32px; }
.swatches, .emojis { display: flex; flex-wrap: wrap; gap: 11px; }
.swatches button { width: 40px; height: 40px; border: 0; border-radius: 12px; } .swatches [aria-checked='true'] { outline: 3px solid var(--text-h); outline-offset: 2px; }
.emojis button { width: 42px; height: 42px; border: 0; border-radius: 12px; background: var(--surface-3); font-size: 20px; } .emojis button:first-child { font-size: 14px; } .emojis [aria-checked='true'] { background: var(--accent-bg); outline: 2px solid var(--accent); }
.confirm { white-space: pre-wrap; overflow-wrap: anywhere; } .acts { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
@media (max-width: 640px) { .note { min-height: 112px; padding: 26px 12px 6px; } .note p { font-size: 13.5px; } .sticker { font-size: 20px; } .board { border-radius: 20px; } }
</style>
