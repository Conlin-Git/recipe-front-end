<script setup lang="ts">
/**
 * 名局翻页书：把一局的最后十步做成能翻的小册子，也能存成一张长图发出去。
 *
 * 每一步都在屏幕外按固定画幅真的摆一遍棋盘，照下来贴进书页，再收掉；照不出来的那一页换成大字解说。
 * 一页一页做，做好一页就能翻一页，中间让出主线程；切到后台时先停着，页面看不见时量不准尺寸。
 */
import { ChevronLeft, ChevronRight, Download } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onErrorCaptured, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { toast } from '../../composables/useToast'
import { play, vibrate } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { GameModule } from '../../games/core/registry'
import type { ReplayData } from '../../games/core/session'
import type { GameSession, PlayerInfo, Seat } from '../../games/core/types'
import { canShoot, photograph } from '../../utils/boardShot'
import { bindBook, coverLabel, hasBoard, lastSteps, paintCover, paintStep, saveSheet, SHOT_H, SHOT_W, stepLabel, winLine, type BookInfo, type BookStep, type Page } from '../../utils/flipbook'
import BaseDialog from '../common/BaseDialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import UiButton from '../ui/UiButton.vue'

const props = defineProps<{
  meta: GameMeta; module: GameModule; view: Component; session: GameSession
  ranking: Array<PlayerInfo & { score?: number; win: boolean }>
  /** 取这一局的日志；没有权限取就不传，只收终局那一页 */
  load?: () => Promise<ReplayData>
  say: (state: unknown, seat: Seat, action: unknown) => string | undefined
}>()
const emit = defineEmits<{ close: [] }>()

// 打开时的样子记下来：同桌的人随时可能开下一局，不能做到一半换成新的
const { players, result, state, mySeat } = props.session
const crowd = props.ranking.map(({ score, win, ...player }) => ({ player, score, win }))
const info: BookInfo = { kind: props.meta.id, name: props.meta.name, at: Date.now(), headline: winLine(crowd, result?.cooperative), reason: result?.reason ?? '', players: crowd }

const pages = shallowRef<Page[]>([])
const files = shallowRef<File[]>([])
const total = ref(0)
/** making 一页页做，binding 拼长图，idle 停着或做完了 */
const stage = ref<'making' | 'binding' | 'idle'>('idle')
const note = ref('')
const failed = ref('')
const done = computed(() => total.value > 0 && pages.value.length === total.value)
let steps: BookStep[] | null = null
/** 换一次加一，做到一半的那一趟看到对不上就收手 */
let turn = 0

// ---------------- 照盘面 ----------------
const frame = shallowRef<{ key: number; session: GameSession } | null>(null)
const board = ref<HTMLElement | null>(null)
let broken = false, misses = 0, shots = 0
onErrorCaptured((error) => { if (!frame.value) return; console.warn('[flipbook]', error); broken = true; return false })
const wait = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms))
const seen = () => (document.hidden ? new Promise<void>((r) => { const look = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', look); r() }; document.addEventListener('visibilitychange', look) }) : Promise.resolve())
/** 不少棋盘挂上之后要量一次尺寸再排：等两帧。帧被系统停掉时不死等 */
const settled = () => Promise.race([new Promise<void>((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))) }), wait(400)])
async function shoot(step: BookStep, last: boolean, alive: () => boolean): Promise<HTMLCanvasElement | null> {
  // 连着两次照不出来，后面的也不用试了
  if (misses >= 2 || !hasBoard(props.meta.id) || !(await canShoot())) return null
  broken = false
  const session: GameSession = { mode: 'replay', state: step.state, players, mySeat: step.view, active: [], isMyTurn: false, result: last ? result : null, busy: false, dispatch() {}, onEvents: () => () => {} }
  try {
    frame.value = { key: ++shots, session }
    await nextTick()
    await settled()
    if (!alive()) return null
    if (broken || !board.value) throw new Error('这一步的盘面没有摆出来')
    const photo = await photograph(board.value, SHOT_W * 1.8)
    misses = 0
    return photo
  } catch (error) { console.warn('[flipbook]', error); misses++; return null } finally { if (alive()) frame.value = null }
}

// ---------------- 做书 ----------------
async function gather(): Promise<BookStep[]> {
  note.value = ''
  if (!props.load) note.value = '登录后能收最后十步，这里先收好终局这一页。'
  else try {
    const found = lastSteps(props.module, await props.load(), props.say)
    if (found) return found
    note.value = '这一局没有留下步骤，只收了终局这一页。'
  } catch { note.value = '这一局的步骤没有取到，先收好终局这一页。关掉再打开可以重取。' }
  return [{ n: 0, seat: null, text: info.reason || info.headline, state, view: mySeat }]
}
/** 多了一页，之前拼好的长图就旧了 */
function add(blob: Blob, label: string) { pages.value = [...pages.value, { blob, url: URL.createObjectURL(blob), label }]; files.value = [] }
async function make() {
  const own = ++turn, alive = () => own === turn
  stage.value = 'making'
  failed.value = ''
  try {
    const list = steps ??= await gather()
    if (!alive()) return
    total.value = list.length + 1
    while (pages.value.length < total.value) {
      const i = pages.value.length - 1
      await seen()
      await wait()
      if (!alive()) return
      const photo = i < 0 ? null : await shoot(list[i]!, i === list.length - 1, alive)
      if (!alive()) return
      const blob = i < 0 ? await paintCover(info, list) : await paintStep(info, players, list, i, photo)
      if (!alive()) return
      add(blob, i < 0 ? coverLabel(info) : stepLabel(list[i]!, players))
    }
    await bind(alive)
  } catch (error) { if (alive()) failed.value = error instanceof Error ? error.message : '没有画出来，再试一次' } finally { if (alive()) stage.value = 'idle' }
}
/** 停在一半也能拼：做好几页就拼几页 */
async function bind(alive: () => boolean) {
  stage.value = 'binding'
  await wait()
  const made = await bindBook(pages.value.map((p) => p.blob), props.meta.name)
  if (alive()) files.value = made
}
function stop() { turn++; stage.value = 'idle'; frame.value = null }
const working = computed(() => (stage.value === 'binding' ? '正在装订' : total.value ? `正在画 ${pages.value.length + 1} / ${total.value}` : '正在取这一局'))

/** 「取消」「接着画」点完就换掉了，焦点会掉到页面上：交回弹窗，不然 Esc 关不掉 */
const book = ref<HTMLElement | null>(null)
watch(stage, () => { if (document.activeElement === document.body) book.value?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true }) }, { flush: 'post' })

async function save(file?: File) {
  try {
    if (!file) {
      const own = ++turn
      await bind(() => own === turn)
      if (own !== turn) return
      stage.value = 'idle'
      file = files.value[0]
      // 拆成几张时由人一张一张点
      if (!file || files.value.length > 1) return
    }
    if (await saveSheet(file, `《${props.meta.name}》最后${pages.value.length - 1}步`)) { play('stamp'); vibrate(10) }
  } catch (error) { stage.value = 'idle'; toast.error(error instanceof Error ? error.message : '没有保存成功') }
}

// ---------------- 翻 ----------------
const at = ref(0)
const page = computed(() => pages.value[at.value])
/** 正在翻过去的那一张，翻完拿掉 */
const leaf = shallowRef<{ key: number; url: string; back: boolean } | null>(null)
let leaves = 0, lift: ReturnType<typeof setTimeout> | undefined
function flip(step: 1 | -1) {
  const to = at.value + step, from = page.value, next = pages.value[to]
  if (!from || !next) return
  leaf.value = { key: ++leaves, url: step > 0 ? from.url : next.url, back: step < 0 }
  at.value = to
  play('slide')
  clearTimeout(lift)
  lift = setTimeout(() => { leaf.value = null }, 700)
}
function onKey(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
  e.preventDefault()
  flip(e.key === 'ArrowRight' ? 1 : -1)
}
/** 左右滑，或者点书的左右两边 */
let grip: { id: number; x: number; y: number } | null = null
function lay(e: PointerEvent) { if (e.button === 0) grip = { id: e.pointerId, x: e.clientX, y: e.clientY } }
function release(e: PointerEvent) {
  if (grip?.id !== e.pointerId) return
  const dx = e.clientX - grip.x, dy = e.clientY - grip.y, box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  grip = null
  if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) flip(dx < 0 ? 1 : -1)
  else if (Math.hypot(dx, dy) < 8) flip(e.clientX > box.left + box.width / 2 ? 1 : -1)
}
onMounted(() => { document.addEventListener('keydown', onKey); void make() })
onBeforeUnmount(() => { stop(); clearTimeout(lift); document.removeEventListener('keydown', onKey); for (const p of pages.value) URL.revokeObjectURL(p.url) })
</script>

<template>
  <BaseDialog open title="名局翻页书" @close="emit('close')">
    <EmptyState v-if="failed && !pages.length" mood="puzzled" title="没有画出来" :description="failed"><UiButton @click="make">再试一次</UiButton></EmptyState>
    <div v-else ref="book" class="flip-book" :class="{ noted: failed || note }">
      <div class="desk">
        <div class="volume" @pointerdown="lay" @pointerup="release" @pointercancel="grip = null">
          <img v-if="page" class="sheet" :src="page.url" :alt="page.label" draggable="false" />
          <div v-else class="sheet skeleton" />
          <div v-if="leaf" :key="leaf.key" class="sheet turning" :class="leaf.back ? 'homeward' : 'onward'" aria-hidden="true" @animationend.self="leaf = null"><img :src="leaf.url" alt="" draggable="false" /><i /></div>
        </div>
      </div>
      <p class="aloud" aria-live="polite">{{ page?.label }}</p>
      <p v-if="failed || note" class="note">{{ failed || note }}</p>
      <div class="tools">
        <div class="pager" role="group" aria-label="翻页">
          <button class="icon-button" type="button" data-silent aria-label="上一页" :aria-disabled="!at" @click="flip(-1)"><ChevronLeft :size="20" /></button>
          <span class="num">{{ page ? at + 1 : 0 }} / {{ total || '…' }}</span>
          <button class="icon-button" type="button" data-silent aria-label="下一页" :aria-disabled="at >= pages.length - 1" @click="flip(1)"><ChevronRight :size="20" /></button>
        </div>
        <template v-if="stage !== 'idle'"><span class="doing num" role="status">{{ working }}</span><UiButton size="sm" @click="stop">取消</UiButton></template>
        <template v-else>
          <UiButton v-if="!done" size="sm" @click="make">接着画</UiButton>
          <template v-if="files.length > 1"><UiButton v-for="(file, i) in files" :key="file.name" size="sm" variant="primary" data-silent :aria-label="`存第 ${i + 1} 张长图`" @click="save(file)"><Download :size="15" />第 {{ i + 1 }} 张</UiButton></template>
          <UiButton v-else-if="pages.length" size="sm" variant="primary" data-silent @click="save(files[0])"><Download :size="15" />存长图</UiButton>
        </template>
      </div>
      <i class="bar" aria-hidden="true" :class="{ over: stage === 'idle' }"><b :style="{ transform: `scaleX(${total ? pages.length / total : 0})` }" /></i>
    </div>
  </BaseDialog>
  <!-- 屏幕外的小桌子：摆一步、照一步、收一步。放在弹窗外面，不混进弹窗的焦点圈里 -->
  <div class="backroom" aria-hidden="true" inert><div v-if="frame" ref="board" :style="{ width: `${SHOT_W}px`, height: `${SHOT_H}px` }"><component :is="view" :key="frame.key" :session="frame.session" :conn="null" /></div></div>
</template>

<style scoped>
.flip-book { --rest: 172px; position: relative; display: grid; justify-items: center; gap: 12px; } .noted { --rest: 206px; }
/* 书页翻起来会伸出书外，在这一层裁掉，不能让弹窗冒出滚动条 */
.desk { display: grid; place-items: center; width: calc(100% + 24px); margin: -10px -12px; padding: 10px 12px 16px; overflow: hidden; perspective: 1500px; perspective-origin: 50% 40%; }
/* 高度按弹窗能给的留：书加上一行按钮，手机上正好一屏 */
.volume { position: relative; width: min(100%, calc((min(86dvh, 820px) - var(--rest)) * 1000 / 1440)); aspect-ratio: 1000 / 1440; border-radius: 3px 9px 9px 3px; background: #f3ecde; box-shadow: 2.5px 2px 0 #fffdf7, 3.5px 3px 0 #d6cab4, 6px 5px 0 #fffdf7, 7px 6px 0 #d6cab4, 0 14px 26px -12px rgba(38, 28, 16, .5); cursor: pointer; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
.sheet { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; }
.turning { transform-origin: 0 50%; backface-visibility: hidden; -webkit-backface-visibility: hidden; will-change: transform; pointer-events: none; } .turning img { width: 100%; height: 100%; border-radius: inherit; }
.turning i { position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(90deg, rgba(38, 28, 16, .5), rgba(38, 28, 16, .08) 60%); opacity: 0; }
.onward { animation: page-over .52s cubic-bezier(.45, .05, .35, 1) forwards; } .onward i { animation: page-shade .52s ease-in forwards; }
.homeward { animation: page-over .52s cubic-bezier(.65, 0, .55, .95) reverse backwards; } .homeward i { animation: page-shade .52s ease-out reverse backwards; }
@keyframes page-over { to { transform: rotateY(-178deg); } } @keyframes page-shade { to { opacity: 1; } }
.aloud { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.note { font-size: 12.5px; line-height: 1.55; text-align: center; }
.tools { display: flex; align-items: center; justify-content: flex-end; gap: 8px; width: 100%; min-height: 40px; }
/* 翻到头不用 disabled：按钮一禁用焦点就掉出弹窗，Esc 关不掉 */
.pager [aria-disabled='true'] { opacity: .38; cursor: default; box-shadow: none; } .pager { display: flex; align-items: center; gap: 2px; margin-right: auto; } .pager span { min-width: 50px; color: var(--text-h); font-size: 13px; font-weight: 700; text-align: center; white-space: nowrap; } .pager .icon-button:disabled { opacity: .35; }
.doing { min-width: 0; overflow: hidden; font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; }
.bar { display: block; width: 100%; height: 3px; margin-top: -4px; overflow: hidden; border-radius: 2px; background: var(--surface-3); transition: opacity .3s .3s; } .bar b { display: block; height: 100%; background: var(--accent); transform-origin: 0 50%; transition: transform .25s var(--ease-out); } .over { opacity: 0; }
.backroom { position: fixed; left: 0; top: 0; overflow: hidden; pointer-events: none; transform: translateX(-300vw); }
</style>
