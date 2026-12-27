<script setup lang="ts">
/** 打字竞技场：单人冲榜和联机对战合在一页，联机的开局设置由对局页从插槽放进来。 */
import { RotateCcw, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { getLeaderboard, type BoardRow } from '../../api/rooms'
import UserAvatar from '../../components/common/UserAvatar.vue'
import TypingBoard, { type TypingProgress } from '../../components/games/TypingBoard.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { announceUnlocked } from '../../composables/useAchievements'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { freshSeed } from '../../games/core/rng'
import { buildText, MODES, speedOf, unitOf, type TypingMode } from '../../games/typing/texts'
import { useAuthStore } from '../../stores/auth'
import { newScoreId, settleScore } from '../../utils/scoreBox'

const side = ref<'solo' | 'online'>('solo')
const auth = useAuthStore()
const mode = ref<TypingMode>('poem')
const seconds = ref(30)
const seed = ref(freshSeed())
const text = computed(() => buildText(mode.value, seed.value))
const board = ref<InstanceType<typeof TypingBoard> | null>(null)
const phase = ref<'idle' | 'run' | 'done'>('idle')
const now = ref(0)
const startAt = ref(0)
const edits: Array<[number, number, string]> = []
function recordEdit(keep: number, added: string) {
  const ms = Math.min(seconds.value * 1000, Math.max(edits.at(-1)?.[0] ?? 0, Math.round(performance.now() - startAt.value)))
  edits.push([ms, keep, added])
}
const progress = reactive<TypingProgress>({ index: 0, correct: 0, keys: 0, wrong: 0 })
/** 每秒一个采样点：累计速度与准确率 */
const samples = ref<Array<{ t: number; speed: number; acc: number }>>([])
const outcome = ref<{ best: number; record: boolean } | null>(null)
const ranking = ref<BoardRow[]>([])

const elapsed = computed(() => (phase.value === 'idle' ? 0 : Math.min(seconds.value * 1000, now.value - startAt.value)))
const left = computed(() => Math.ceil(seconds.value - elapsed.value / 1000))
const speed = computed(() => speedOf(mode.value, progress.correct, Math.max(1000, elapsed.value)))
const accuracy = computed(() => (progress.keys ? Math.round(((progress.keys - progress.wrong) / progress.keys) * 100) : 100))
const loadRanking = async () => { try { ranking.value = (await getLeaderboard('typing', { mode: 'solo', limit: 8 })).items } catch { ranking.value = [] } }
onMounted(loadRanking)

let timer: ReturnType<typeof setInterval> | undefined
function begin() {
  phase.value = 'run'
  startAt.value = now.value = performance.now()
  timer = setInterval(() => {
    now.value = performance.now()
    const t = Math.floor(elapsed.value / 1000)
    if (t > (samples.value.at(-1)?.t ?? 0)) samples.value.push({ t, speed: speed.value, acc: accuracy.value })
    if (elapsed.value >= seconds.value * 1000) void finish()
  }, 100)
}
async function finish() {
  clearInterval(timer)
  phase.value = 'done'
  play('win')
  if (!progress.correct) return
  const r = await settleScore({ id: newScoreId(), game: 'typing', score: speed.value, proof: { seed: seed.value, edits: edits.slice(), correct: progress.correct, keys: progress.keys, wrong: progress.wrong }, detail: { mode: mode.value, seconds: seconds.value, accuracy: accuracy.value } })
  if (!r.ok) { if (!r.kept) toast.error(r.message); return } // 会自动补交的不用说
  outcome.value = r
  if (r.record) void celebrate()
  announceUnlocked(r.unlocked)
  void loadRanking()
}
function restart(next = true) {
  clearInterval(timer)
  phase.value = 'idle'
  edits.length = 0
  samples.value = []
  outcome.value = null
  Object.assign(progress, { index: 0, correct: 0, keys: 0, wrong: 0 })
  if (next) seed.value = freshSeed()
  board.value?.reset()
  setTimeout(() => board.value?.focus(), 30)
}
watch([mode, seconds, side], () => restart())
function onKey(e: KeyboardEvent) { if (side.value === 'solo' && e.key === 'Tab' && phase.value !== 'idle' && !(e.target as HTMLElement).closest('[role=dialog]')) { e.preventDefault(); restart() } }
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => { clearInterval(timer); removeEventListener('keydown', onKey) })

const chart = computed(() => {
  const s = samples.value
  if (s.length < 2) return null
  const top = Math.max(20, Math.ceil(Math.max(...s.map((p) => p.speed)) / 20) * 20)
  const x = (t: number) => 34 + ((t - 1) / Math.max(1, seconds.value - 1)) * 554
  const line = (y: (p: (typeof s)[number]) => number) => s.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p).toFixed(1)}`).join('')
  return { top, speed: line((p) => 150 - (p.speed / top) * 130), acc: line((p) => 150 - (p.acc / 100) * 130), ticks: [0, top / 2, top] }
})
</script>

<template>
  <div class="page typing">
    <header><div><h1 class="page-title">打字竞技场</h1><p class="page-lead">按下第一个键就开始计时<span class="fine">，Tab 换一段重来</span>。</p></div><SegmentedControl v-model="side" label="怎么玩" :options="[{ value: 'solo', label: '单人冲榜' }, { value: 'online', label: '和朋友联机' }]" /></header>
    <slot v-if="side === 'online'" />
    <template v-else>
    <div class="opts"><SegmentedControl v-model="mode" label="内容" :options="MODES" /><SegmentedControl v-model="seconds" label="时长" :options="[15, 30, 60].map((n) => ({ value: n, label: `${n} 秒` }))" />
      <div class="live num"><span><b>{{ phase === 'idle' ? seconds : Math.max(0, left) }}</b>秒</span><span><b>{{ speed }}</b>{{ unitOf(mode) }}</span><span><b>{{ accuracy }}</b>%</span></div></div>

    <div v-show="phase !== 'done'" class="arena"><TypingBoard ref="board" :text="text" :mode="mode" :disabled="phase === 'done'" @begin="begin" @edit="recordEdit" @progress="Object.assign(progress, $event)" /></div>
    <section v-if="phase === 'done'" class="card result">
      <div class="big"><div><strong class="num">{{ speed }}</strong><span>{{ unitOf(mode) }}</span></div><div><strong class="num">{{ accuracy }}%</strong><span>准确率</span></div><p v-if="outcome">{{ outcome.record ? '新纪录！' : `个人最好 ${outcome.best}` }}</p></div>
      <svg v-if="chart" viewBox="0 0 600 176" role="img" aria-label="速度与准确率变化">
        <g class="axis"><template v-for="t in chart.ticks" :key="t"><path :d="`M34 ${150 - (t / chart.top) * 130}H588`" /><text x="28" :y="154 - (t / chart.top) * 130" text-anchor="end">{{ t }}</text></template><text x="34" y="171">1 秒</text><text x="588" y="171" text-anchor="end">{{ seconds }} 秒</text></g>
        <path :d="chart.acc" class="acc" /><path :d="chart.speed" class="spd" />
      </svg>
      <p class="key"><span><i class="spd" />速度</span><span><i class="acc" />准确率（满格 100%）</span></p>
      <UiButton variant="primary" size="lg" @click="restart()"><RotateCcw :size="17" />再来一段</UiButton>
    </section>

    <section v-if="ranking.length" class="card board"><h2><Trophy :size="17" />手速榜</h2><ol><li v-for="(r, i) in ranking" :key="r.user_id" :class="{ me: r.user_id === auth.user?.id }"><span class="num">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="r.avatar" :size="28" /><b>{{ r.name }}</b><em class="num">{{ r.score }}</em></li></ol></section>
    </template>
  </div>
</template>

<style scoped>
.typing { max-width: 960px; }
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
.opts { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 18px; margin-bottom: 18px; }
.live { display: flex; gap: 28px; margin-left: auto; font-size: 14px; } .live b { margin-right: 4px; font-size: 26px; color: var(--text-h); }
.arena { height: clamp(230px, 40dvh, 360px); }
.result { display: grid; justify-items: center; gap: 20px; padding: 32px; }
.big { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 8px 36px; } .big strong { font-size: clamp(42px, 8vw, 64px); line-height: 1.1; letter-spacing: -.03em; color: var(--text-h); } .big span { margin-left: 8px; } .big p { color: var(--accent); font-weight: 600; }
.result > svg { width: min(720px, 100%); } .axis path { stroke: var(--border); } .axis text { fill: var(--text-faint); font-size: 12px; }
path.spd, path.acc { fill: none; stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; } path.spd { stroke: var(--accent); } path.acc { stroke: var(--success); stroke-width: 2; stroke-dasharray: 2 6; }
.key { display: flex; gap: 18px; font-size: 13px; } .key span { display: inline-flex; align-items: center; gap: 6px; } .key i { width: 16px; height: 3px; border-radius: 3px; background: var(--accent); } .key i.acc { background: var(--success); }
.board { margin-top: 24px; padding: 16px 18px; } h2 { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 800; } h2 svg { color: var(--warning); }
ol { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px 24px; margin: 16px 0 0; padding: 0; list-style: none; } li { display: flex; align-items: center; gap: 14px; min-height: 48px; padding: 0 14px; border-radius: 11px; } li > span { width: 16px; color: var(--text-faint); font-size: 13px; } li b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; } li em { font-style: normal; font-weight: 700; color: var(--text-h); } .me { background: var(--accent-bg); }
@media (pointer: coarse) { .fine { display: none; } }
@media (max-width: 640px) { .live { margin-left: 0; width: 100%; justify-content: space-between; } .arena { height: 240px; } .result { padding: 18px 14px; } }
</style>
