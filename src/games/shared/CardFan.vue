<script setup lang="ts">
/**
 * 手牌：按宽度自动叠放，放不下时分成两排，再放不下才横向滑动。
 * multiple：按住滑过去可以一次选中一片，点一下切换单张。
 * 单选：点一下抬起，再点一次触发 confirm；direct 时鼠标一次点击直接触发（触屏仍要两下，避免叠牌点错）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { play } from '../../design-system/sound'
import PlayingCard from './PlayingCard.vue'

const props = withDefaults(defineProps<{
  cards: string[]
  multiple?: boolean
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
onMounted(() => { observer = new ResizeObserver(() => { if (box.value) width.value = box.value.clientWidth }); observer.observe(box.value!) })
onBeforeUnmount(() => observer?.disconnect())

const layout = computed(() => {
  const n = props.cards.length, card = Math.round(Math.min(props.size, Math.max(48, width.value * 0.19)))
  const gapFor = (count: number) => (count > 1 ? Math.min(card * 0.78, (width.value - card - 4) / (count - 1)) : 0)
  const rows = n > 1 && gapFor(n) < props.minGap ? 2 : 1, per = Math.ceil(n / rows)
  const gap = Math.max(props.minGap, gapFor(per))
  const step = Math.round(card * props.rowStep)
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
const sweep = ref<{ from: number; to: number } | null>(null)
const range = computed(() => (sweep.value ? [Math.min(sweep.value.from, sweep.value.to), Math.max(sweep.value.from, sweep.value.to)] as const : null))
const swept = (i: number) => !!range.value && range.value[0] !== range.value[1] && i >= range.value[0] && i <= range.value[1]
function indexAt(e: PointerEvent) {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]')
  return el && box.value?.contains(el) ? Number(el.dataset.i) : null
}
let pointer = 'mouse'
function down(e: PointerEvent) {
  pointer = e.pointerType
  const i = props.multiple && !props.disabled && e.button === 0 ? indexAt(e) : null
  if (i !== null) sweep.value = { from: i, to: i }
}
function move(e: PointerEvent) { if (sweep.value) { const i = indexAt(e); if (i !== null && i !== sweep.value.to) { sweep.value = { ...sweep.value, to: i }; play('tick') } } }
/** 滑过一片：起点原来没选就全选上，选着就全取消 */
let skipClick = false
function up() {
  const r = range.value, from = sweep.value?.from
  sweep.value = null
  if (!r || r[0] === r[1] || from === undefined) return
  const list = props.cards.slice(r[0], r[1] + 1).filter(usable), on = !selected.value.includes(props.cards[from]!)
  selected.value = on ? [...new Set([...selected.value, ...list])] : selected.value.filter((c) => !list.includes(c))
  skipClick = true
  setTimeout(() => { skipClick = false })
}
function tap(card: string) {
  if (skipClick || props.disabled) return
  if (!usable(card)) { play('error'); emit('refuse', card); return }
  const on = selected.value.includes(card)
  if (props.multiple) { selected.value = on ? selected.value.filter((c) => c !== card) : [...selected.value, card]; play('tick'); return }
  if (on || (props.direct && pointer === 'mouse')) { selected.value = []; emit('confirm', card); return }
  selected.value = [card]
  play('tick')
}
</script>

<template>
  <div ref="box" class="card-fan" :class="{ multiple, still: disabled }" role="group" :aria-label="`手牌，${cards.length} 张`" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="sweep = null" @pointerleave="up">
    <div class="spread" :style="{ width: `${layout.total}px`, height: `${layout.height}px` }">
      <button
        v-for="(card, i) in cards" :key="card" type="button" class="held" :data-i="i" :data-card="card" :style="place(i)" :class="{ on: selected.includes(card), swept: swept(i), off: !disabled && !usable(card) }"
        :aria-pressed="selected.includes(card)" :aria-label="labelOf?.(card)" :aria-disabled="disabled || !usable(card)" @click="tap(card)"
      ><slot name="card" :card="card" :selected="selected.includes(card)" :covered="i + 1 < cards.length && (i + 1) % layout.per !== 0"><PlayingCard :card="card" lift :dim="!disabled && !usable(card)" /></slot></button>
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
</style>
