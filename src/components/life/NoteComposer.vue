<script setup lang="ts">
/**
 * 写手账便条：首页现场贴和亲友手账本共用。
 * 支持选纸色、手账纸材、胶带/回形针、主题手绘 SVG 贴纸，也可按住录 5 秒语音贴一盘小磁带。
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { createNote, createVoiceNote, getNotePages, type NoteColor, type NoteDoodle, type NotePaper, type NoteTape } from '../../api/life'
import { announceUnlocked, trackAct } from '../../composables/useAchievements'
import { useInkTyping } from '../../composables/useInkTyping'
import { MAX_RECORD_MS, useRecorder } from '../../composables/useRecorder'
import { toast } from '../../composables/useToast'
import { echoAt, TINTS } from '../../design-system/comicPop'
import { play, vibrate } from '../../design-system/sound'
import BaseDialog from '../common/BaseDialog.vue'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import UiButton from '../ui/UiButton.vue'
import { openDraft } from './drafts'
import { CLIP_SVG, DOODLE_MAP, JOURNAL_DOODLES, JOURNAL_PAPERS, JOURNAL_TAPES, TOTAL_JOURNAL_PAGES as TOTAL } from './journalAssets'
import { NOTE_COLORS } from './noteColors'
import { CROWDED, roomyFrom, spotOn, type PlacedNote } from './noteSpot'

const props = defineProps<{
  open: boolean
  quick?: boolean
  /** 默认贴在哪一页（1–100） */
  page?: number
  /** 桌面双页时供用户二选一（如 [1, 2]） */
  pageChoices?: number[]
  /** 这页已经贴着哪些，用来找空位；手上没有就不给，贴的时候现取 */
  held?: (page: number) => PlacedNote[] | undefined
}>()
const emit = defineEmits<{ close: []; posted: [id: number, page: number] }>()

const QUICK: NoteColor[] = ['yellow', 'pink', 'blue', 'green']
const NAMES: Record<NoteColor, string> = { yellow: '奶油黄', pink: '樱花粉', blue: '晴空蓝', green: '抹茶绿', purple: '香芋紫', orange: '蜜橘橙' }
const colors = computed(() => (props.quick ? QUICK : (Object.keys(NOTE_COLORS) as NoteColor[])))

const targetPage = ref(props.page ?? 1)
let looking: Promise<void> | undefined
const draft = reactive({
  text: '',
  color: 'yellow' as NoteColor,
  paper: 'grid' as NotePaper,
  tape: 'white' as NoteTape,
  doodle: '' as NoteDoodle,
})
const saving = ref(false)
const ink = useInkTyping()
// ---- 写到一半关掉的先留着，录好的那段也算 ----
type Draft = typeof draft & { voice: { blob: Blob; ms: number } | null }
let slip: ReturnType<typeof openDraft<Draft>> | null = null
/** 打开时把上次没写完的摆了回来 */
const restored = ref(false)
function takeOut() {
  slip = openDraft<Draft>(props.quick ? 'note-quick' : 'note')
  restored.value = !!slip.kept
  if (!slip.kept) return
  const { voice, ...words } = slip.kept
  Object.assign(draft, words)
  if (voice) clip.value = { ...voice, url: URL.createObjectURL(voice.blob) }
}
function putAway() {
  const voice = clip.value && { blob: clip.value.blob, ms: clip.value.ms }
  slip?.keep(draft.text.trim() || voice ? { ...draft, voice } : null)
  slip = null
}
function wipe() { draft.text = draft.doodle = ''; drop(); restored.value = false }
// 要登记在录音前面：离开时录音那边会把录好的一段丢掉
onBeforeUnmount(putAway)
const { state, elapsed, clip, failed, start, stop, drop } = useRecorder()
watch(failed, (text) => { if (text) toast.error(text) })
// ---- 首页现场贴：没有翻开的页，默认贴到最近有新留言的那页，贴满了就往后找；写明是第几页，也能改 ----
/** 每页已有几张；没取到是 null */
const counts = ref<Record<string, number> | null>(null)
const finding = ref(false)
/** 自己改过页码，就不再替他挑 */
let chosen = false
async function suggest() {
  finding.value = true
  chosen = false
  try {
    const data = await getNotePages()
    counts.value = data.counts
    if (!chosen) targetPage.value = roomyFrom(data.latest ?? 1, data.counts)
  } catch { /* 取不到就从第 1 页开始，照样能改 */ } finally { finding.value = false }
}
function turn(page: number) {
  chosen = true
  targetPage.value = Math.min(TOTAL, Math.max(1, page))
  play('tick')
}
/** 直接输页码：不是 1–100 的整数就还原成原来那页 */
function typed(e: Event) {
  const input = e.target as HTMLInputElement, page = Number(input.value)
  if (input.value !== '' && Number.isInteger(page) && page >= 1 && page <= TOTAL) turn(page)
  else toast.error(`请输入 1 到 ${TOTAL} 之间的页码`)
  input.value = String(targetPage.value)
}

/** 自己挑的页再挤也照贴，只提醒一句 */
const crowded = computed(() => ((props.quick ? counts.value?.[targetPage.value] : props.held?.(targetPage.value)?.length) ?? 0) >= CROWDED)

watch(() => props.open, (open, was) => {
  if (open) { targetPage.value = props.page ?? props.pageChoices?.[0] ?? 1; takeOut(); if (props.quick) looking = suggest() }
  else if (was) { putAway(); stop(); drop() }
}, { immediate: true })

const dialogTitle = computed(() => (props.quick ? '贴一张新手账' : `贴在第 ${targetPage.value} 页`))

async function hold(e: PointerEvent) {
  if (e.button > 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  vibrate(12)
  try { await start() } catch (err) { toast.error((err as Error).message) }
}
/** 键盘：按一下开始，再按一下停 */
async function press() { if (state.value === 'recording') return stop(); try { await start() } catch (err) { toast.error((err as Error).message) } }
let listening: HTMLAudioElement | null = null
function listen() { listening?.pause(); listening = new Audio(clip.value!.url); void listening.play().catch(() => {}) }

const ready = computed(() => (!!draft.text.trim() || !!clip.value) && state.value === 'idle')
async function post(e: Event) {
  if (!ready.value || saving.value) return
  saving.value = true
  const own = slip
  const target = (e as SubmitEvent).submitter ?? (e.currentTarget as Element)
  // 手快、页码还没挑好就点了：等一下，别贴到没说过的页上
  if (finding.value && !chosen) await looking
  // 找空位要等一下，先把这一刻的内容定下来
  const page = targetPage.value, voice = clip.value
  const note = {
    text: draft.text.trim(),
    color: draft.color,
    emoji: '',
    page,
    paper: draft.paper,
    tape: draft.tape,
    doodle: draft.doodle,
    rotate: Math.round((Math.random() * 8 - 4) * 10) / 10,
  }
  try {
    const data = { ...note, ...await spotOn(page, { ...note, voice }, props.held?.(page)) }
    const { id, unlocked } = voice ? await createVoiceNote(data, voice.blob) : await createNote(data)
    play('stamp')
    setTimeout(() => play('win'), 120)
    echoAt(target, '啪！贴好啦', TINTS.accent, TINTS.brass)
    trackAct('note')
    draft.text = ''
    draft.doodle = ''
    drop()
    own?.keep(null) // 没等贴完就关了弹窗的，那时先留了一份，贴上了就不用了
    emit('posted', id, page)
    emit('close')
    announceUnlocked(unlocked)
  } catch (err) { toast.error(err instanceof Error ? err.message : '没有贴上，请重试') } finally { saving.value = false }
}
</script>

<template>
  <BaseDialog :open="open" icon="book" :title="dialogTitle" @close="emit('close')">
    <form class="compose" @submit.prevent="post">
      <p v-if="restored" class="kept">上次没写完的还在<button type="button" @click="wipe">清空</button></p>
      <div v-if="pageChoices && pageChoices.length > 1" class="row">
        <small>贴在哪页</small>
        <div class="chips" role="radiogroup" aria-label="选择页码">
          <button v-for="p in pageChoices" :key="p" type="button" role="radio" :aria-checked="targetPage === p" @click="targetPage = p; play('tick')">
            第 {{ p }} 页
          </button>
        </div>
        <small v-if="crowded" role="status">这页有点挤了</small>
      </div>

      <div class="paper" :class="`paper-${draft.paper}`" :style="{ backgroundColor: draft.paper === 'kraft' ? '#e6cca8' : draft.paper === 'polaroid' ? '#fffdf8' : NOTE_COLORS[draft.color] }">
        <span v-if="draft.tape === 'clip'" class="fix tape-clip" aria-hidden="true" v-html="CLIP_SVG" />
        <span v-else class="fix" :class="`tape-${draft.tape}`" aria-hidden="true" />
        <textarea v-model="draft.text" v-on="ink" maxlength="140" :rows="quick ? 3 : 4" placeholder="写点给亲友的留言吧，比如：晚上带杯奶茶～" aria-label="手账内容" />
        <span class="num">{{ draft.text.length }}/140</span>
        <span v-if="draft.doodle && DOODLE_MAP[draft.doodle]" class="preview-doodle" aria-hidden="true" v-html="DOODLE_MAP[draft.doodle]" />
      </div>

      <!-- 牛皮纸、拍立得有自己的底色，选了纸色也看不出来 -->
      <div v-if="draft.paper !== 'kraft' && draft.paper !== 'polaroid'" class="row">
        <small>纸色</small>
        <div class="swatches" role="radiogroup" aria-label="纸色">
          <button v-for="k in colors" :key="k" type="button" role="radio" data-silent :aria-checked="draft.color === k" :aria-label="NAMES[k]" :style="{ background: NOTE_COLORS[k] }" @click="draft.color = k; play('tick', colors.indexOf(k))" />
        </div>
      </div>

      <div class="row">
        <small>纸材</small>
        <div class="chips" role="radiogroup" aria-label="手账纸材">
          <button v-for="p in JOURNAL_PAPERS" :key="p.id" type="button" role="radio" :aria-checked="draft.paper === p.id" @click="draft.paper = p.id; play('tick')">{{ p.name }}</button>
        </div>
      </div>

      <div v-if="!quick" class="row">
        <small>固定</small>
        <div class="chips" role="radiogroup" aria-label="胶带与回形针">
          <button v-for="t in JOURNAL_TAPES" :key="t.id" type="button" role="radio" :aria-checked="draft.tape === t.id" @click="draft.tape = t.id; play('tick')">{{ t.name }}</button>
        </div>
      </div>

      <div v-if="!quick" class="doodle-wrap">
        <small>手绘贴纸</small>
        <div class="doodles" role="radiogroup" aria-label="主题手绘贴纸">
          <button type="button" role="radio" :aria-checked="draft.doodle === ''" aria-label="不贴贴纸" @click="draft.doodle = ''">无</button>
          <button v-for="d in JOURNAL_DOODLES" :key="d.id" type="button" role="radio" :aria-checked="draft.doodle === d.id" :aria-label="d.name" :title="d.name" @click="draft.doodle = d.id; play('tick')">
            <span class="d-svg" aria-hidden="true" v-html="d.svg" />
          </button>
        </div>
      </div>

      <div class="voice">
        <template v-if="clip"><button type="button" class="mini-btn" @click="listen"><HandIcon name="play" :size="13" />试听 {{ Math.max(1, Math.round(clip.ms / 1000)) }} 秒</button><button type="button" class="mini-btn" @click="drop">重录</button><small>贴上去会变成一盘小磁带</small></template>
        <template v-else><button type="button" class="mini-btn mic" :class="{ on: state === 'recording' }" data-silent :aria-label="state === 'recording' ? '松手结束录音' : '按住录音'" @pointerdown.prevent="hold" @pointerup="stop" @pointercancel="stop" @contextmenu.prevent @keydown.enter.prevent="press" @keydown.space.prevent="press"><HandIcon name="mic" :size="17" />{{ state === 'recording' ? `松手结束 ${Math.ceil((MAX_RECORD_MS - elapsed) / 1000)}″` : state === 'working' ? '正在处理…' : '按住说 5 秒' }}<i :style="{ transform: `scaleX(${state === 'recording' ? elapsed / MAX_RECORD_MS : 0})` }" /></button><small>不想打字，就留句话</small></template>
      </div>
      <div v-if="quick" class="row">
        <small>贴在哪页</small>
        <div class="pager" role="group" aria-label="贴在哪页">
          <button type="button" data-silent aria-label="往前一页" :disabled="targetPage <= 1" @click="turn(targetPage - 1)">‹</button>
          <label>第<input class="num" type="number" inputmode="numeric" min="1" :max="TOTAL" :value="targetPage" aria-label="页码" @change="typed" @keydown.enter.prevent="typed" />页</label>
          <button type="button" data-silent aria-label="往后一页" :disabled="targetPage >= TOTAL" @click="turn(targetPage + 1)">›</button>
        </div>
        <small class="tally" role="status"><span>{{ finding ? '正在看哪页有新留言…' : !counts ? '' : counts[targetPage] ? `已有 ${counts[targetPage]} 张` : '还空着' }}</span><span v-if="crowded">这页有点挤了</span></small>
      </div>
      <UiButton type="submit" variant="primary" size="lg" block :loading="saving" :disabled="!ready">啪！贴到第 {{ targetPage }} 页</UiButton>
    </form>
  </BaseDialog>
</template>

<style scoped>
.compose { display: grid; gap: 12px; }
.kept { display: flex; align-items: center; margin: -8px 0; font-size: 13px; } .kept button { min-height: 40px; padding: 0 10px; border: 0; background: none; color: var(--accent); font-size: 13px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.paper { position: relative; padding: 18px 13px 12px; border: 1.5px solid rgba(43, 35, 22, .14); border-radius: 5px 5px 18px 5px; box-shadow: 0 2.5px 0 var(--edge-3d); transition: background-color .2s; }
.paper-grid { background-image: linear-gradient(rgba(80, 62, 40, .06) 1px, transparent 1px), linear-gradient(90deg, rgba(80, 62, 40, .06) 1px, transparent 1px); background-size: 14px 14px; }
.paper-kraft { border-top: 2px dashed rgba(120, 82, 42, .3); border-bottom: 2px dashed rgba(120, 82, 42, .3); border-radius: 3px; }
.paper-stamp { border: 3px dotted rgba(255, 253, 247, .92); outline: 1px solid rgba(38, 30, 22, .16); border-radius: 3px; }
.paper-ticket { border-left: 3px dotted rgba(38, 30, 22, .25); border-right: 3px dotted rgba(38, 30, 22, .25); border-radius: 8px; }
.paper-polaroid { border: 1.5px solid rgba(38, 30, 22, .14); border-radius: 5px; }
.fix { position: absolute; left: 50%; top: -7px; width: 58px; height: 14px; margin-left: -29px; border-radius: 2px; box-shadow: 0 1px 2px rgba(0, 0, 0, .1); transform: rotate(-2deg); pointer-events: none; }
.tape-white { background: rgba(255, 255, 255, .64); }
.tape-plaid { background: repeating-linear-gradient(45deg, rgba(217, 74, 43, .45) 0 5px, rgba(240, 196, 110, .45) 5px 10px); }
.tape-sakura { background: radial-gradient(circle at 12px 7px, #ff8da8 2.5px, transparent 3px), radial-gradient(circle at 32px 9px, #ff8da8 2px, transparent 2.5px), radial-gradient(circle at 46px 6px, #ff8da8 2.5px, transparent 3px), rgba(255, 230, 238, .82); }
.tape-clip { width: 17px; height: 32px; margin-left: -8.5px; top: -12px; background: none; box-shadow: none; transform: rotate(8deg); }
.paper textarea { width: 100%; border: 0; outline: 0; resize: none; background: none; color: #2b2316; font-size: 16px; line-height: 1.5; } .paper textarea::placeholder { color: #2b231680; } .paper .num { font-size: 12px; color: #2b2316a0; }
.preview-doodle { position: absolute; right: 12px; bottom: 8px; width: 34px; height: 34px; pointer-events: none; }
.row, .voice { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } small { flex: none; font-size: 12px; color: var(--text); }
.swatches, .chips { display: flex; flex-wrap: wrap; gap: 7px; }
.swatches button { width: 32px; height: 32px; border: 1.5px solid rgba(43, 35, 22, .18); border-radius: 9px; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .2s var(--ease-spring); } .swatches [aria-checked='true'] { border: 2.5px solid var(--text-h); transform: scale(1.1); }
.chips button { padding: 5px 10px; border: 1.5px solid var(--border-strong); border-radius: 9px; background: var(--surface-2); color: var(--text-h); font-size: 12px; font-weight: 700; }
.chips [aria-checked='true'] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
@media (pointer: coarse) { .chips button { min-height: 40px; padding: 0 13px; } .swatches button { width: 40px; height: 40px; } .doodles button { height: 42px; } }
.pager { display: flex; align-items: center; gap: 6px; } .pager button { width: 40px; height: 40px; padding: 0; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface-2); color: var(--text-h); font-size: 19px; font-weight: 700; line-height: 1; } .pager button:disabled { opacity: .4; }
.pager label { display: flex; align-items: center; gap: 5px; color: var(--text-h); font-size: 14px; font-weight: 700; } .pager input { width: 58px; height: 40px; padding: 0 4px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); color: var(--accent); font-size: 16px; font-weight: 800; text-align: center; appearance: textfield; -moz-appearance: textfield; } .pager input::-webkit-inner-spin-button { appearance: none; }
/* 多出来的那句在旁边折成两行，不把弹窗撑高 */
.tally { flex: 1 1 56px; } .tally span { display: inline-block; margin-right: 8px; }
.doodle-wrap { display: grid; gap: 6px; }
.doodles { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
.doodles button { height: 38px; padding: 0; border: 1.5px solid transparent; border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 12px; font-weight: 700; display: grid; place-items: center; }
.doodles [aria-checked='true'] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.d-svg { width: 26px; height: 26px; display: block; }
.mic { position: relative; min-height: 40px; padding: 0 14px; overflow: hidden; font-size: 13px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; } .mic.on { border-image-source: none; border-color: var(--accent); color: var(--accent); }
.mic i { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: var(--accent); transform-origin: left; }
</style>
