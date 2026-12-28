<script setup lang="ts">
import { BookOpen, ChevronLeft, Ellipsis, RotateCcw, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getLeaderboard, type BoardRow } from '../../api/rooms'
import UserAvatar from '../../components/common/UserAvatar.vue'
import OnboardingTour from '../../components/games/OnboardingTour.vue'
import TableMore from '../../components/games/TableMore.vue'
import RulesDialog from '../../components/games/RulesDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { announceUnlocked } from '../../composables/useAchievements'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import { theme } from '../../design-system/theme'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { draftScore, leaveWithScore, newScoreId, settleScore } from '../../utils/scoreBox'
import { reach } from '../../utils/trophies'
import type { GameMeta } from '../catalog'
import type { RoomConnection } from '../core/connection'
import type { CustomModule, GameGuide } from '../core/registry'
import { checkpointDue, JumpChallenge, type JumpOptions } from './rules'
import { JumpWorld } from './world'

const props = defineProps<{ options?: JumpOptions; conn: RoomConnection | null; meta: GameMeta; rules: CustomModule['rules']; guide?: GameGuide }>()
const emit = defineEmits<{ exit: [] }>()
const help = ref(false)
const more = ref(false)
const tour = ref<InstanceType<typeof OnboardingTour> | null>(null)
const auth = useAuthStore()
const ui = useUiStore()
const canvas = ref<HTMLCanvasElement | null>(null)
const box = ref<HTMLElement | null>(null)
const score = ref(0)
const combo = ref(0)
const challengeOptions = props.conn ? {} : props.options
const challenge = new JumpChallenge(challengeOptions)
const practice = challenge.active
const ring = ref(false), chosen = ref(false), tickets = ref(challenge.supply)
function syncChallenge() {
  if (!world || !practice) return
  ring.value = world.challenge.ring
  chosen.value = world.challenge.chosen
  tickets.value = world.challenge.tickets
}
/** 点完就放开焦点：不然再按空格会被当成又点了一次，起不了跳 */
function toggleTicket(e: MouseEvent) { (e.currentTarget as HTMLElement).blur(); world?.toggleTicket(); syncChallenge() }
function cancel() { world?.cancel?.() }
const over = ref(false)
const best = ref(0)
const record = ref(false)
const board = ref<BoardRow[]>([])
const failed = ref('')
const hint = ref(true)
const myRank = computed(() => board.value.findIndex((r) => r.user_id === auth.user?.id) + 1)
let world: JumpWorld | null = null
let observer: ResizeObserver | null = null

/** 自己以前的最好成绩：跳着跳着超过它，跳过的台子会撒花 */
let top = 0
function know(mine = 0) { top = Math.max(top, mine); if (world) world.best = top }
async function loadBoard() { try { const got = await getLeaderboard('jump'); board.value = got.items; know(got.me?.score) } catch { /* 榜单取不到不影响游玩 */ } }
/** 这一局的编号。边跳边存，中途离开也按已经跳到的分数记 */
let run = newScoreId(), savedJumps = -1, landed = 0
function checkpoint(force = false) {
  if (!world || practice || over.value || !score.value || savedJumps >= landed) return
  if (!force && !checkpointDue(landed, savedJumps)) return
  draftScore({ id: run, game: 'jump', proof: auth.user?.id ? world.proof(landed) : undefined, score: capped(score.value), detail: { jumps: landed } })
  savedJumps = landed
}
const hidden = () => { if (document.hidden) checkpoint(true) }
/** 榜上最高记到 100 万，超出的按这个数交 */
const MAX_SCORE = 1_000_000
const capped = (n: number) => Math.min(MAX_SCORE, n)
async function finish(final: number, jumps: number) {
  over.value = true
  failed.value = ''
  record.value = false
  if (practice) return
  know(final)
  if (!final) return void loadBoard()
  reach('jump', final)
  const result = await settleScore({ id: run, game: 'jump', proof: auth.user?.id ? world?.proof?.() : undefined, score: capped(final), detail: { jumps } })
  if (result.ok) {
    best.value = result.best
    know(result.best)
    record.value = result.record
    if (result.record) { play('win'); void celebrate() }
    announceUnlocked(result.unlocked)
  } else failed.value = result.kept ? `${result.message}。成绩${result.later}` : result.message
  void loadBoard()
}
/** 正跳着：外壳据此先问一句 */
defineExpose({ busy: computed(() => score.value > 0 && !over.value) })
function restart() { savedJumps = -1; landed = 0; over.value = false; run = newScoreId(); world?.reset() }
function down(e: Event) { if (over.value) return; e.preventDefault(); hint.value = false; world?.press() }
function up() { world?.release() }
function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' || (e.target as HTMLElement).closest?.('button, input, a, [role=dialog]')) return
  e.preventDefault()
  if (e.type === 'keydown' && !e.repeat) { if (over.value) restart(); else down(e) }
  if (e.type === 'keyup') up()
}
onMounted(() => {
  document.addEventListener('visibilitychange', hidden)
  ui.immersive = true
  world = new JumpWorld(canvas.value!, { score: (s, c) => { score.value = s; combo.value = c; syncChallenge(); if (s && world) { landed = world.jumps; checkpoint() } }, over: finish }, challengeOptions)
  world.setDark(theme.value === 'dark')
  observer = new ResizeObserver(([e]) => { cancel(); world?.resize(e!.contentRect.width, e!.contentRect.height) })
  observer.observe(box.value!)
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('blur', cancel)
  if (!practice) void loadBoard()
})
watch(theme, (t) => world?.setDark(t === 'dark'))
onBeforeUnmount(() => {
  if (!practice && !over.value && score.value) { reach('jump', score.value); void leaveWithScore({ id: run, game: 'jump', proof: auth.user?.id ? world?.proof?.(landed) : undefined, score: capped(score.value), detail: { jumps: landed } }, '跳一跳') }
  document.removeEventListener('visibilitychange', hidden)
  ui.immersive = false
  world?.destroy(); observer?.disconnect()
  removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('blur', cancel)
})
</script>

<template>
  <div class="jump" :class="{ practice }">
    <div ref="box" class="stage" @pointerdown="down" @contextmenu.prevent>
      <canvas ref="canvas" data-tour="step-1" aria-label="跳一跳" />
      <button class="icon-button back" type="button" aria-label="返回" @pointerdown.stop @click="emit('exit')"><ChevronLeft :size="22" /></button>
      <button class="icon-button help" type="button" aria-label="规则" @pointerdown.stop @click="help = true"><BookOpen :size="19" /></button>
      <button class="icon-button extra" type="button" aria-label="更多：小工具、去别处" title="更多" @pointerdown.stop @click="more = true"><Ellipsis :size="20" /></button>
      <div class="hud"><strong :key="score" class="num" data-tour="step-2">{{ score }}</strong><span v-if="combo > 1">连击 ×{{ combo }}</span></div>
      <div v-if="practice && !over" class="challenge" @pointerdown.stop>
        <span v-if="ring">下台瞄环</span>
        <UiButton v-if="tickets" size="sm" :aria-pressed="chosen" :disabled="!combo" @click="toggleTicket($event)">{{ chosen ? '已选保连' : '保连' }} ×{{ tickets }}</UiButton>
      </div>
      <p v-if="hint" class="hint">按住蓄力，松开起跳。落在正中心有连击加分。</p>
      <Transition name="over">
        <div v-if="over" class="over" @pointerdown.stop>
          <div class="card">
            <small>{{ record ? '新纪录' : '这一局' }}</small><strong class="num">{{ score }}</strong>
            <p v-if="practice">扩展练习 · 本局不计入榜单</p><p v-else-if="failed" role="alert">{{ failed }}</p><p v-else-if="best">个人最好 {{ best }}<template v-if="myRank">，全站第 {{ myRank }}</template></p><p v-else>跳上第一块平台就能上榜</p>
            <UiButton variant="primary" size="lg" block @click="restart"><RotateCcw :size="17" />再来一次</UiButton>
          </div>
        </div>
      </Transition>
    </div>
    <aside v-if="!practice" class="card board" aria-label="排行榜">
      <h2><Trophy :size="17" />排行榜</h2>
      <ol v-if="board.length"><li v-for="(r, i) in board" :key="r.user_id" :class="{ me: r.user_id === auth.user?.id }"><span class="num">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="r.avatar" :size="28" /><b>{{ r.name }}</b><em class="num">{{ r.score }}</em></li></ol>
      <p v-else>还没有人上榜，第一名等你</p>
    </aside>
    <TableMore :open="more" @close="more = false" />
    <RulesDialog :open="help" :name="meta.name" :rules="rules" :guide="guide" :tour="!!guide" @close="help = false" @tour="tour?.start()" />
    <OnboardingTour v-if="guide" ref="tour" :id="meta.id" :steps="guide.tour" />
  </div>
</template>

<style scoped>
/* 天色：淡晴空落到暖宣纸，再染一点樱粉；夜里是灯火映着的深棕 */
.jump { --sky-top: #dfe9e8; --sky-mid: #faf2e3; --sky-low: #f8dfdd; display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 14px; height: 100%; padding: 12px 16px 16px; }
[data-theme='dark'] .jump { --sky-top: #1b1d20; --sky-mid: #241e1a; --sky-low: #38241f; }
.stage { position: relative; min-height: 0; overflow: hidden; border-radius: 24px; background: linear-gradient(180deg, var(--sky-top), var(--sky-mid) 48%, var(--sky-low)); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }
canvas { width: 100%; height: 100%; max-width: none; }
.back, .help, .extra { position: absolute; z-index: 1; top: 10px; left: 10px; background: color-mix(in srgb, var(--surface) 70%, transparent); } .help { right: 58px; left: auto; } .extra { right: 10px; left: auto; }
.hud { position: absolute; top: 16px; left: 0; right: 0; display: grid; justify-items: center; pointer-events: none; }
.hud strong { font-size: 54px; line-height: 1; font-weight: 750; color: var(--text-h); letter-spacing: -.03em; animation: bump .34s var(--ease-spring); }
.hud span { margin-top: 4px; font-weight: 700; color: var(--amber); }
@keyframes bump { from { transform: scale(1.35); } }
.hint { position: absolute; left: 16px; right: 16px; bottom: 26px; text-align: center; font-size: 15px; pointer-events: none; }
.over { position: absolute; inset: 0; display: grid; place-items: center; padding: 20px; background: color-mix(in srgb, var(--canvas) 55%, transparent); backdrop-filter: blur(4px); cursor: default; }
.over .card { display: grid; justify-items: center; gap: 4px; width: min(300px, 100%); padding: 26px; box-shadow: var(--shadow-3); }
.over small { font-size: 15px; font-weight: 600; color: var(--accent); }
.over strong { font-size: 68px; line-height: 1.05; color: var(--text-h); letter-spacing: -.04em; }
.over p { margin-bottom: 14px; font-size: 14px; }
.over-enter-active { transition: opacity .2s; } .over-enter-active .card { transition: transform .34s var(--ease-spring); } .over-enter-from { opacity: 0; } .over-enter-from .card { transform: scale(.85); }
.board { display: flex; flex-direction: column; min-height: 0; padding: 18px; }
h2 { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; font-size: 16px; }
h2 svg { color: var(--warning); }
ol { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 12px; }
li.me { background: var(--accent-bg); }
li span:first-child { width: 20px; font-size: 13px; color: var(--text-faint); }
li b { flex: 1; min-width: 0; overflow: hidden; font-size: 14px; font-weight: 550; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
li em { font-size: 16px; font-style: normal; font-weight: 700; color: var(--text-h); }
.board p { font-size: 14px; }
@media (max-width: 900px) { .jump { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; padding: 0; gap: 0; } .stage { border-radius: 0; } .board { max-height: 132px; margin: 8px 10px max(10px, env(safe-area-inset-bottom)); padding: 10px 14px; border-radius: 16px; } h2 { margin-bottom: 4px; font-size: 14px; } }
@media (max-height: 480px) { .board { display: none; } }
.jump.practice { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
.challenge { position: absolute; top: clamp(5rem, 17vmin, 8rem); left: 1rem; display: flex; gap: .4em; align-items: center; color: var(--text-h); }
</style>
