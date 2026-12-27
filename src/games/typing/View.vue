<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import TypingBoard, { type TypingProgress } from '../../components/games/TypingBoard.vue'
import { useNow } from '../../composables/useCountdown'
import { play } from '../../design-system/sound'
import type { RoomConnection } from '../core/connection'
import type { GameSession } from '../core/types'
import { accuracy, blindAt, netScore, type TypingAction, type TypingState } from './engine'
import { blankReceipt, replayEdits, type Edit } from './proof'
import { buildText, speedOf, unitOf } from './texts'

const props = defineProps<{ session: GameSession<TypingState, TypingAction>; conn: RoomConnection | null }>()
const s = computed(() => props.session.state)
const text = computed(() => buildText(s.value.options.mode, s.value.seed))
const now = useNow(() => props.conn?.clockOffset ?? 0, 100)
const board = ref<InstanceType<typeof TypingBoard> | null>(null)
const mine = reactive<TypingProgress>({ index: 0, correct: 0, keys: 0, wrong: 0 })
const rivals = reactive<Record<string, TypingProgress>>({})
const phase = computed(() => (now.value < s.value.startAt ? 'ready' : now.value < s.value.endAt ? 'run' : 'end'))
const count = computed(() => Math.ceil((s.value.startAt - now.value) / 1000))
const seconds = computed(() => Math.max(0, Math.ceil((s.value.endAt - now.value) / 1000)))
const elapsed = computed(() => Math.max(1000, Math.min(now.value, s.value.endAt) - s.value.startAt))
const playing = computed(() => props.session.mySeat !== null && props.session.mode !== 'replay')

const blind = computed(() => blindAt(s.value, now.value) && !props.session.result)
const rows = computed(() => props.session.players.map((p) => {
  const done = s.value.done[p.seat]
  const live = p.seat === props.session.mySeat ? mine : rivals[p.id] ?? { index: 0, correct: 0, keys: 0, wrong: 0 }
  const value = done ?? live
  return { seat: p.seat, hidden: blind.value && p.seat !== props.session.mySeat, points: netScore(s.value, value), name: p.name, me: p.seat === props.session.mySeat, speed: done?.speed ?? speedOf(s.value.options.mode, live.correct, elapsed.value), accuracy: accuracy(value), part: Math.min(1, value.correct / Math.max(1, (s.value.options.mode === 'poem' ? 90 : 350) * (s.value.options.seconds / 60))), index: live.index }
}))
const rival = computed(() => blind.value ? undefined : rows.value.find((r) => !r.me)?.index)

const edits: Edit[] = []
let offset = 0, previous = 0, lastSend = 0
const clock = () => (typeof props.conn?.now === 'function' ? props.conn.now() : Date.now() + (props.conn?.clockOffset ?? 0))
function recordEdit(keep: number, added: string) {
  previous = Math.max(previous, Math.min(s.value.endAt - s.value.startAt, Math.round(clock() - s.value.startAt)))
  edits.push([previous, keep, added])
}
const receipt = computed(() => s.value.receipts?.[props.session.mySeat ?? -1])
function restore() {
  const r = receipt.value
  if (!r || !r.n) return
  offset = r.n; previous = r.at
  board.value?.restore(r)
  Object.assign(mine, { index: r.text.length, correct: r.correct, keys: r.keys, wrong: r.wrong })
}
function flush(final: boolean) {
  const seat = props.session.mySeat
  if (seat === null || !playing.value || props.session.busy || s.value.done[seat] || props.session.result ||
      (props.conn && props.conn.status.phase !== 'open')) return
  const prev = receipt.value ?? blankReceipt()
  if (prev.n > offset) {
    if (prev.n > offset + edits.length) { edits.length = 0; restore() }
    else { edits.splice(0, prev.n - offset); offset = prev.n }
  }
  if (!final && !edits.length) return
  let n = 0, keys = 0
  while (n < edits.length && keys + edits[n]![2].length <= 128) keys += edits[n++]![2].length
  if (!n && edits.length) return
  const batch = edits.slice(0, n)
  const r = replayEdits(text.value, prev, batch, s.value.endAt - s.value.startAt)
  if (!r) return
  lastSend = clock()
  props.session.dispatch({ type: final && n === edits.length ? 'finish' : 'batch', correct: r.correct, keys: r.keys,
    wrong: r.wrong, offset, edits: batch })
}
let timer: ReturnType<typeof setInterval> | undefined
let last = ''
onMounted(() => {
  restore()
  if (!props.conn) return
  lastSend = clock()
  const off = props.conn.onRelay('typing', (data, from) => {
    if (blindAt(s.value, Date.now() + (props.conn?.clockOffset ?? 0))) return
    const d = data as TypingProgress
    if ([d?.index, d?.correct, d?.keys, d?.wrong].every((n) => Number.isInteger(n) && n >= 0 && n < 5000)) rivals[from] = { index: d.index, correct: d.correct, keys: d.keys, wrong: d.wrong }
  })
  timer = setInterval(() => {
    if (phase.value === 'end') flush(true)
    else if (phase.value === 'run' && clock() - lastSend >= 2000) flush(false)
    const key = JSON.stringify(mine); if (playing.value && !blindAt(s.value, Date.now() + (props.conn?.clockOffset ?? 0)) && phase.value !== 'ready' && key !== last) { last = key; props.conn!.relay('typing', { ...mine }) } }, 250)
  onBeforeUnmount(off)
})
onBeforeUnmount(() => clearInterval(timer))
watch(count, (n) => { if (n > 0 && n <= 3) play('tick'); if (n === 0) { play('notify'); board.value?.focus() } })
watch(phase, p => { if (p === 'end') { play('success'); flush(true) } })
/** 双方都交卷后，标出胜者；彩带和胜利音效由对局外壳负责 */
const leaders = computed(() => {
  const winners = props.session.result?.winners ?? []
  return winners.length === props.session.players.length ? [] : winners
})
</script>

<template>
  <div class="duel">
    <ul class="lanes" data-tour="step-1"><li v-for="r in rows" :key="r.seat" :class="{ me: r.me, won: leaders.includes(r.seat) }"><b>{{ r.name }}</b><small v-if="r.hidden">{{ s.received?.[r.seat] ? '已交卷' : '盲冲中' }}</small><template v-else><span class="track"><i :style="{ transform: `scaleX(${r.part})` }" /></span><em class="num">{{ r.speed }}<small>{{ unitOf(s.options.mode) }}</small></em><small class="num acc">{{ r.accuracy }}%</small><small v-if="s.options.xMistakeCost" class="num">净分 {{ r.points }}</small></template></li></ul>
    <div class="arena" data-tour="step-2">
      <TypingBoard ref="board" :text="text" :mode="s.options.mode" :disabled="phase !== 'run' || !playing" :rival="rival" @edit="recordEdit" @progress="Object.assign(mine, $event)" />
      <Transition name="count" mode="out-in"><div v-if="phase === 'ready'" :key="count" class="count num">{{ count > 3 ? '准备' : count }}</div></Transition>
      <p v-if="phase === 'end' && !session.result && session.mode !== 'replay'" class="count small">时间到，正在比对成绩</p>
    </div>
    <p class="clock num" data-tour="step-3" :class="{ hurry: phase === 'run' && seconds <= 10 }"><small v-if="blind">盲冲 </small>{{ phase === 'ready' ? s.options.seconds : seconds }}</p>
  </div>
</template>

<style scoped>
.duel { display: flex; flex-direction: column; gap: 12px; height: 100%; min-height: 0; max-width: 960px; margin: 0 auto; padding: 10px 16px 16px; }
.lanes { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.lanes li { display: flex; align-items: center; gap: 12px; }
.lanes b { flex: 0 0 clamp(64px, 16vw, 120px); overflow: hidden; color: var(--text-h); font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.track { flex: 1; height: 12px; overflow: hidden; border-radius: 99px; background: var(--surface-3); }
.track i { display: block; height: 100%; border-radius: 99px; background: var(--hue-toys); transform-origin: left; transition: transform .3s var(--ease-out); }
.me .track i { background: var(--accent); }
.won .track i { background: linear-gradient(90deg, #c4821a, #e6ae47); } .won b { color: var(--warning); } .won em { animation: cheer .6s var(--ease-spring) 2; }
@keyframes cheer { 50% { transform: scale(1.28); } }
.lanes em { flex: 0 0 84px; font-size: 19px; font-style: normal; font-weight: 700; text-align: right; color: var(--text-h); }
.lanes small { margin-left: 3px; font-size: 12px; font-weight: 400; color: var(--text-faint); }
.acc { flex: 0 0 38px; text-align: right; }
.arena { position: relative; flex: 1; min-height: 0; }
.count { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 22px; background: color-mix(in srgb, var(--surface) 80%, transparent); color: var(--accent); font-size: clamp(70px, 16vw, 150px); font-weight: 800; }
.count.small { font-size: 18px; color: var(--text-h); }
.count-enter-active { transition: transform .34s var(--ease-spring), opacity .2s; } .count-enter-from { opacity: 0; transform: scale(1.4); } .count-leave-active { transition: opacity .1s; } .count-leave-to { opacity: 0; }
.clock { font-size: 30px; font-weight: 700; text-align: center; color: var(--text-h); line-height: 1.1; } .hurry { color: var(--danger); }
@media (max-width: 640px) { .duel { padding-inline: 12px; gap: 8px; } .acc { display: none; } .clock { font-size: 22px; } }
</style>
