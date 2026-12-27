<script setup lang="ts">
/**
 * 手牌：按宽度自动叠放，放不下时分成两排，再放不下才横向滑动。
 * multiple：按住滑过去可以一次选中一片，点一下切换单张。
 * 单选：点一下抬起，再点一次触发 confirm；direct 时鼠标一次点击直接触发（触屏仍要两下，避免叠牌点错）。
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type CSSProperties } from 'vue'
import { play } from '../../design-system/sound'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(defineProps<{
  cards: string[]
  multiple?: boolean
  /** 支持鼠标拉框、触屏防抖与紧凑双排。仅多选时启用框选 */
  boxSelect?: boolean
  direct?: boolean
  disabled?: boolean
  /** 能不能选；不能选的变暗。不给就是都能选 */
  usable?: (card: string) => boolean
  labelOf?: (card: string) => string
  /** 牌宽上限，实际会随容器缩小 */
  size?: number
  /** 相邻两张至少露出多少像素 */
  minGap?: number
  /** 两排手牌时，第二排起点相对牌宽的比例 */
  rowStep?: number
}>(), { size: 92, minGap: 26, rowStep: 0.62 })
const emit = defineEmits<{ confirm: [card: string]; refuse: [card: string] }>()
const selected = defineModel<string[]>({ default: () => [] })
const box = ref<HTMLElement | null>(null)
const width = ref(360)
let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(() => {
    cancel()
    if (box.value?.clientWidth) width.value = box.value.clientWidth
  })
  observer.observe(box.value!)
  if (props.boxSelect) {
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    window.addEventListener('keydown', escape)
    document.addEventListener('visibilitychange', cancel)
  }
})
onBeforeUnmount(() => {
  cancel()
  observer?.disconnect()
  window.removeEventListener('blur', cancel)
  window.removeEventListener('resize', cancel)
  window.removeEventListener('keydown', escape)
  document.removeEventListener('visibilitychange', cancel)
})

const layout = computed(() => {
  const n = props.cards.length, room = Math.max(1, width.value - 4)
  const limit = Math.round(Math.min(props.size, Math.max(48, width.value * 0.19)))
  const gapFor = (count: number, size: number) => count > 1 ? Math.min(size * 0.78, (room - size) / (count - 1)) : 0
  const rows = n > 1 && gapFor(n, limit) < props.minGap ? 2 : 1, per = Math.ceil(n / rows)
  // 给「10」两位点数及花色留出牌角，满手两排时不依赖被 touch-action 禁用的横向滚动。
  const fit = Math.max(1, Math.floor(room / (1 + 0.54 * Math.max(0, per - 1))))
  const card = props.boxSelect ? Math.min(limit, fit) : limit
  const gap = Math.max(props.boxSelect ? 0 : props.minGap, gapFor(per, card))
  const step = Math.round(card * Math.max(.78, props.rowStep))
  return { card, rows, per, gap, total: card + gap * Math.max(0, per - 1), step, height: Math.round(card * 1.4) + (rows - 1) * step }
})
const usable = (card: string) => props.usable?.(card) ?? true
/** 后一排压在前一排下面，每排各自居中 */
function place(i: number) {
  const { per, gap, card, step, total } = layout.value, row = Math.floor(i / per), inRow = Math.min(per, props.cards.length - row * per)
  const left = (total - card - gap * (inRow - 1)) / 2 + (i - row * per) * gap
  return { left: `${left}px`, top: `${row * step}px`, width: `${card}px`, zIndex: i + 1 }
}

// ---- 点选与滑选 ----
// 只在按下时取一次可见牌角的边界。按整张牌算会把压在框下的前面几张也选上。
function mouseArea(el: HTMLElement) {
  const origin = el.querySelector('.spread')!.getBoundingClientRect()
  const view = el.getBoundingClientRect()
  const cards = Array.from(el.querySelectorAll('.held'), n => n.getBoundingClientRect())
  const { per } = layout.value
  const corners = cards.map(({ left, top, right, bottom }, i) => {
    if ((i + 1) % per && cards[i + 1]) right = Math.min(right, cards[i + 1]!.left)
    // 两排奇数张时下排居中，末张仍会压住上排最后一张的左半边。
    // 框选只命中露出的牌角，不能把背后的上排末张一并抬起。
    if (i < per && cards.length > per) {
      const below = cards[Math.min(i + per, cards.length - 1)]!
      bottom = Math.min(bottom, below.top)
    }
    return { left, top, right, bottom }
  })
  return { origin, view, corners }
}
type Gesture = {
  id: number
  x: number
  y: number
  from: number | null
  mouse?: ReturnType<typeof mouseArea>
  capture?: HTMLElement
  moved: boolean
}
let gesture: Gesture | null = null
let pointer = 'mouse', skipClick = false
const preview = shallowRef<number[]>([])
const reading = ref<number | null>(null)
const marquee = shallowRef<CSSProperties | null>(null)
function indexAt(e: PointerEvent) {
  const node = e.type === 'pointerdown' ? e.target as Element : document.elementFromPoint(e.clientX, e.clientY)
  const el = node?.closest<HTMLElement>('[data-i]')
  return el && box.value?.contains(el) ? Number(el.dataset.i) : null
}
function down(e: PointerEvent) {
  if (gesture || e.button !== 0 || e.isPrimary === false) return
  pointer = e.pointerType
  skipClick = false
  if (!props.multiple || props.disabled) return
  const from = indexAt(e)
  const mouse = props.boxSelect && pointer === 'mouse' ? mouseArea(box.value!) : undefined
  if (from === null && !mouse) return
  // 让点击仍落在原按钮上，拖到手牌外也能收到抬起或取消。
  const capture = props.boxSelect ? (e.target as Element).closest<HTMLElement>('.held') ?? box.value! : undefined
  capture?.setPointerCapture?.(e.pointerId)
  if (props.boxSelect && pointer !== 'mouse') reading.value = from
  gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, from, mouse, capture, moved: false }
}
function move(e: PointerEvent) {
  const g = gesture
  if (!g || g.id !== e.pointerId) return
  const x = e.clientX, y = e.clientY
  if (props.boxSelect && !g.moved && Math.hypot(x - g.x, y - g.y) < 5) return
  let indices: number[]
  if (g.mouse) {
    const { origin, view, corners } = g.mouse
    const left = Math.max(view.left, Math.min(x, g.x)), right = Math.min(view.right, Math.max(x, g.x))
    const top = Math.max(view.top, Math.min(y, g.y)), bottom = Math.min(view.bottom, Math.max(y, g.y))
    marquee.value = {
      left: left - origin.left + 'px', top: top - origin.top + 'px',
      width: Math.max(2, right - left) + 'px', height: Math.max(2, bottom - top) + 'px',
    }
    indices = []
    corners.forEach((r, i) => {
      if (i === g.from || (r.left < right && r.right > left && r.top < bottom && r.bottom > top)) indices.push(i)
    })
  } else {
    const i = indexAt(e)
    if (props.boxSelect && i !== null) reading.value = i
    if (i === null || g.from === null || (i === g.from && !g.moved)) return
    const first = Math.min(i, g.from)
    indices = i === g.from ? [] : Array.from({ length: Math.abs(i - g.from) + 1 }, (_, k) => first + k)
  }
  g.moved = true
  const next = indices.filter(i => usable(props.cards[i]!))
  if (next.length === preview.value.length && next.every((v, i) => preview.value[i] === v)) return
  preview.value = next
  play('tick')
}
function finish(commit: boolean) {
  const g = gesture
  if (!g) return
  const list = commit ? preview.value.map(i => props.cards[i]!).filter(usable) : []
  gesture = null
  reading.value = null
  preview.value = []
  marquee.value = null
  if (g.capture?.hasPointerCapture?.(g.id)) g.capture.releasePointerCapture(g.id)
  skipClick = !commit || g.moved
  if (!commit || !list.length || props.disabled) return
  const remove = g.from !== null && selected.value.includes(props.cards[g.from]!)
  selected.value = remove ? selected.value.filter(c => !list.includes(c)) : [...new Set([...selected.value, ...list])]
}
function up(e: PointerEvent) {
  if (gesture?.id !== e.pointerId) return
  if (props.boxSelect) move(e)
  finish(true)
}
function cancelPointer(e: PointerEvent) {
  if (gesture?.id === e.pointerId) finish(false)
}
function cancel() { finish(false) }
function escape(e: KeyboardEvent) { if (e.key === 'Escape') cancel() }
watch([() => props.cards.join('\0'), () => props.disabled, () => props.multiple, layout], cancel)
function tap(card: string, e: MouseEvent) {
  // 键盘触发的 click 没有对应的 pointerdown，不能被上一次拖动吞掉。
  if ((skipClick && e.detail !== 0) || props.disabled) return
  if (!usable(card)) { play('error'); emit('refuse', card); return }
  const on = selected.value.includes(card)
  if (props.multiple) { selected.value = on ? selected.value.filter((c) => c !== card) : [...selected.value, card]; play('tick'); return }
  if (on || (props.direct && pointer === 'mouse')) { selected.value = []; emit('confirm', card); return }
  selected.value = [card]
  play('tick')
}
</script>

<template>
  <div ref="box" class="card-fan" :class="{ multiple, still: disabled, precise: boxSelect }" role="group" :aria-label="`手牌，${cards.length} 张`" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="cancelPointer" @lostpointercapture="cancelPointer" @pointerleave="!boxSelect && up($event)">
    <div class="spread" :style="{ width: `${layout.total}px`, height: `${layout.height}px` }">
      <button
        v-for="(card, i) in cards" :key="card" type="button" class="held" :data-i="i" :data-card="card" :style="place(i)" :class="{ on: selected.includes(card), swept: preview.includes(i), off: !disabled && !usable(card) }"
        :aria-pressed="selected.includes(card)" :aria-label="labelOf?.(card)" :aria-disabled="disabled || !usable(card)" @click="tap(card, $event)"
      ><slot name="card" :card="card" :selected="selected.includes(card)" :covered="i + 1 < cards.length && (i + 1) % layout.per !== 0"><PlayingCard :card="card" lift :dim="!disabled && !usable(card)" /></slot></button>
      <strong v-if="reading !== null && cards[reading]" class="reading" aria-live="polite">{{ labelOf?.(cards[reading]!) ?? cards[reading] }}</strong>
      <span v-if="marquee" aria-hidden="true" class="marquee" :style="marquee" />
    </div>
  </div>
</template>

<style scoped>
.card-fan { width: 100%; padding: 20px 0 4px; overflow: auto hidden; scrollbar-width: none; user-select: none; -webkit-user-select: none; }
.multiple { touch-action: none; }
.spread { position: relative; margin: 0 auto; }
.held { position: absolute; padding: 0; border: 0; background: none; transition: transform .24s var(--ease-spring), left .28s var(--ease-out), top .28s var(--ease-out); animation: deal .32s var(--ease-spring) backwards; }
@keyframes deal { from { opacity: 0; transform: translateY(40px); } }
.held.on { transform: translateY(-16px); }
.held.swept { filter: brightness(.88) saturate(1.2); }
.still .held { cursor: default; }
.precise .held.on :deep(.playing-card) { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent), 0 2px 0 var(--accent-dark); }
.precise .held.swept :deep(.playing-card) { border-color: var(--gold); box-shadow: inset 0 0 0 2px var(--gold); }
.marquee { position: absolute; z-index: 100; pointer-events: none; border: 2px dashed var(--accent); border-radius: 6px 9px 5px 8px; background: rgba(211, 119, 46, .12); }
@media (hover: hover) and (pointer: fine) {
  .precise:not(.still) .held:not(.on, .off):hover { transform: translateY(-4px); }
}
.reading { position: absolute; z-index: 100; top: -17px; left: 50%; transform: translateX(-50%); padding: 1px 10px; border-radius: 9px; background: var(--ink); color: var(--ivory); font-size: 15px; line-height: 18px; pointer-events: none; white-space: nowrap; }
</style>
