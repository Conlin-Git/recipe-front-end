<script setup lang="ts">
/**
 * 对局外壳：玩家条、聊天、规则、托管、结算与复盘。具体棋盘由各游戏的 View 渲染在中间。
 * 桌面右侧常驻玩家与聊天；手机上玩家条压成一行，聊天收进抽屉，把高度让给棋盘。
 */
import { BookOpen, ChevronLeft, Crown, Eye, Lightbulb, MessageCircle, Pause, Play, RotateCcw, SkipBack, SkipForward, Smartphone, Trophy, Undo2, X } from 'lucide-vue-next'
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { getRoomLog } from '../../api/rooms'
import { useStanding } from '../../composables/useStanding'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { RoomConnection } from '../../games/core/connection'
import type { Explained, GameModule } from '../../games/core/registry'
import { LocalSession, ReplaySession, type OnlineSession } from '../../games/core/session'
import type { PlayerInfo } from '../../games/core/types'
import type { VoiceRoom } from '../../games/core/voice'
import { SOCIAL } from '../../games/social/social'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import UiButton from '../ui/UiButton.vue'
import ChatPanel from './ChatPanel.vue'
import GameLeaderboard from './GameLeaderboard.vue'
import HintOverlay from './HintOverlay.vue'
import OnboardingTour from './OnboardingTour.vue'
import PlayerStrip from './PlayerStrip.vue'
import RulesDialog from './RulesDialog.vue'
import TipLayer from './TipLayer.vue'
import VoiceControl from './VoiceControl.vue'

const props = defineProps<{ meta: GameMeta; module: GameModule; view: Component; session: LocalSession | OnlineSession; conn: RoomConnection | null; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ again: []; exit: []; dissolve: [sure?: boolean] }>()
const ui = useUiStore()
const rules = ref(false)
/** 全站排行榜要登录才能看，游客不显示入口 */
const auth = useAuthStore()
const hasBoard = computed(() => auth.isLoggedIn && props.meta.board !== 'none')
const board = ref(false)
const standing = useStanding(() => ({ meta: props.meta, session: props.session, realtime: !!props.module.realtime }))
const chat = ref(false)
const showResult = ref(false)
const manage = ref<PlayerInfo | null>(null)
/** 点别人的头像：弹出互动转盘；房主在转盘里点「管理」再打开原来的管理弹窗 */
const social = inject(SOCIAL, null)
function pick(p: PlayerInfo, el: HTMLElement) { social?.value?.openRing(p.id, el) }
watch(() => social?.value?.state.managing, (id) => {
  if (!id) return
  manage.value = props.session.players.find((p) => p.id === id) ?? null
  if (social?.value) social.value.state.managing = null
})
const unread = ref(0)
const replay = shallowRef<ReplaySession | null>(null)
const current = computed(() => replay.value ?? props.session)
/** 大棋盘在手机竖屏下提示横过来看；关掉后不再出现，横屏时由样式自动隐藏 */
const TIP_KEY = 'afu_tip_landscape'
const rotateTip = ref(!!props.meta.wide && !seenTip())
function seenTip() { try { return localStorage.getItem(TIP_KEY) === '1' } catch { return false } }
function closeTip() { rotateTip.value = false; try { localStorage.setItem(TIP_KEY, '1') } catch { /* 不可写时下次再提示 */ } }

const scores = computed(() => {
  const { score } = props.module.engine
  const state = current.value.state
  return score && state ? Object.fromEntries(current.value.players.map((p) => [p.seat, score(state, p.seat)])) : undefined
})
/** 正在说话的人，头像外圈亮声波 */
const speaking = computed(() => {
  const v = props.voice
  return v ? new Set([...[...v.peers.values()].filter((p) => p.speaking).map((p) => p.id), ...(v.state.speaking ? [props.conn?.room.you ?? ''] : [])]) : undefined
})
const winners = computed(() => props.session.result?.winners ?? [])
const won = computed(() => props.session.mySeat !== null && winners.value.includes(props.session.mySeat))
const ranking = computed(() => {
  const result = props.session.result
  if (!result) return []
  return [...props.session.players].map((p) => ({ ...p, score: result.scores?.[p.seat], win: result.winners.includes(p.seat) }))
    .sort((a, b) => Number(b.win) - Number(a.win) || (b.score ?? 0) - (a.score ?? 0))
})
const headline = computed(() => {
  if (!winners.value.length) return '这一局结束了'
  if (winners.value.length === props.session.players.length) return '平局'
  if (won.value) return '你赢了'
  return `${winners.value.map((s) => props.session.players[s]?.name).join('、')}获胜`
})
const watching = computed(() => props.session.mode === 'online' && props.session.mySeat === null)
const myPlayer = computed(() => props.session.players.find((p) => p.seat === props.session.mySeat))

/** 终局演出放完再弹结算；这期间离开就不弹也不响 */
let finale: ReturnType<typeof setTimeout> | undefined
watch(() => props.session.result, (result, old) => {
  if (!result || old) return
  finale = setTimeout(() => {
    showResult.value = true
    if (won.value || (props.session.mode === 'local' && winners.value.some((s) => props.session.players[s]?.kind === 'human'))) { play('win'); void celebrate() } else play('lose')
  }, props.module.outro ?? 900)
}, { immediate: true })
watch(() => props.session.result, (result) => { if (!result) { showResult.value = false; replay.value = null } })
// 轮到自己时轻提示一声，切到后台时在标题上标出来
watch(() => props.session.isMyTurn, (mine) => {
  if (mine) play('notify')
  document.title = mine ? `轮到你了 · ${props.meta.name}` : `${props.meta.name} · 阿福`
})
// 自己说的（包括从悬浮坞喊的话术）不算未读
watch(() => props.conn?.chat.at(-1)?.id, (id) => { if (id && !chat.value && props.conn?.chat.at(-1)?.from !== props.conn?.room.you) unread.value++ })
watch(chat, (open) => { if (open) unread.value = 0 })

async function startReplay() {
  try {
    if (props.session instanceof LocalSession) replay.value = new ReplaySession(props.module, props.session.replay)
    else {
      const data = await getRoomLog(props.conn!.code)
      const log = data.log.filter((e) => e.seat !== null).map((e) => ({ seat: e.seat!, action: e.action, rand: e.rand, now: e.now }))
      replay.value = new ReplaySession(props.module, { players: props.session.players, seed: data.seed, options: data.options, startedAt: data.startedAt ?? log[0]?.now ?? 0, log })
    }
    showResult.value = false
  } catch (e) { toast.error(e instanceof Error ? e.message : '复盘加载失败') }
}
let timer: ReturnType<typeof setInterval> | undefined
const playing = ref(false)
const SPEEDS = [0.5, 1, 2] as const
const speed = ref<(typeof SPEEDS)[number]>(1)
function tickReplay() { const r = replay.value; if (!r || r.index >= r.states.length - 1) { clearInterval(timer); playing.value = false } else r.index++ }
function toggleAuto() {
  clearInterval(timer)
  playing.value = !playing.value
  if (!playing.value || !replay.value) return
  if (replay.value.index >= replay.value.states.length - 1) replay.value.index = 0
  timer = setInterval(tickReplay, 700 / speed.value)
}
function changeSpeed() {
  speed.value = SPEEDS[(SPEEDS.indexOf(speed.value) + 1) % SPEEDS.length]!
  if (playing.value) { clearInterval(timer); timer = setInterval(tickReplay, 700 / speed.value) }
}
function endReplay() { clearInterval(timer); playing.value = false; replay.value = null; showResult.value = true }
const nameOf = (seat: number) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`
const fill = (text: string) => text.replace(/@(\d+)/g, (_, seat: string) => nameOf(Number(seat)))
/** 解说只是锦上添花，任何异常都退回通用文案，不影响对局和复盘 */
function explain(state: unknown, seat: number, action: unknown): Explained | null {
  try {
    const e = props.module.explain?.(state, seat, action)
    return e ? { ...e, text: fill(e.text), why: e.why ? fill(e.why) : undefined } : null
  } catch (error) { console.warn('[explain]', error); return null }
}
const narration = computed(() => {
  const r = replay.value
  if (!r) return ''
  if (!r.entry) return '开局'
  const text = explain(r.states[r.index - 1], r.entry.seat, r.entry.action)?.text
  return `${nameOf(r.entry.seat)}：${text ?? `第 ${r.index} 步`}`
})

// ---------------- 单机：提示一步与悔棋 ----------------
const stage = ref<HTMLElement | null>(null)
const tour = ref<InstanceType<typeof OnboardingTour> | null>(null)
const local = computed(() => (props.session instanceof LocalSession && !replay.value ? props.session : null))
const canHint = computed(() => !!local.value && !!props.module.hint && !local.value.result && local.value.players.filter((p) => p.kind === 'human').length === 1)
const hint = shallowRef<Explained | null>(null)
const pondering = ref(false)
async function askHint() {
  const session = local.value
  if (!session || pondering.value) return
  if (hint.value) { hint.value = null; return }
  pondering.value = true
  try {
    const state = session.state, action = await session.suggest()
    // 想的时候局面变了就作废，不提示过期的走法
    if (session.state !== state) return
    const found = action ? explain(state, session.mySeat!, action) : null
    if (found) { hint.value = found; play('notify') } else toast.error('这一步没有想出好建议，换个思路试试')
  } catch { toast.error('提示没有算出来，再点一次试试') } finally { pondering.value = false }
}
function undo() { hint.value = null; local.value?.undo(); play('slide') }
watch(() => props.session.state, () => { hint.value = null })

/** 终局得分构成 */
const breakdown = computed(() => {
  const state = props.session.state
  if (!props.session.result || !state) return []
  try { return props.module.summarize?.(state).breakdown ?? [] } catch (error) { console.warn('[summarize]', error); return [] }
})
const bestOf = (row: { values: number[]; plain?: boolean }) => { const top = Math.max(...row.values); return row.plain || top <= 0 || row.values.every((v) => v === top) ? null : top }
function act(message: Record<string, unknown> & { t: string }) { props.conn?.send(message); manage.value = null }
const leaving = ref(false)
/** 联机房间里除了自己，没有别的真人在线 */
const alone = computed(() => !!props.conn && !props.conn.room.info?.spectators.length && !props.session.players.some((p) => p.kind === 'human' && p.connected && p.seat !== props.session.mySeat))
const tryExit = () => { if (props.session.result || replay.value || watching.value) emit('exit'); else leaving.value = true }

onMounted(() => { ui.immersive = true })
onBeforeUnmount(() => { ui.immersive = false; clearInterval(timer); clearTimeout(finale) })
</script>

<template>
  <div class="table" :style="{ '--hue': meta.hue }">
    <header class="bar">
      <button class="icon-button" type="button" aria-label="离开对局" @click="tryExit"><ChevronLeft :size="21" /></button>
      <PlayerStrip class="top-players" :players="current.players" :active="current.active" :me="session.mySeat" :scores="scores" :thinking="session.thinking" :speaking="speaking" :can-pick="!!conn && !replay" @select="pick" />
      <div class="acts">
        <button v-if="local && module.undo && !session.result" class="icon-button" type="button" aria-label="悔棋，回到上一步操作之前" title="悔棋" :disabled="!local.canUndo" @click="undo"><Undo2 :size="19" /></button>
        <button v-if="canHint" class="icon-button bulb" type="button" aria-label="让 AI 提示一步" title="提示一步" :class="{ busy: pondering }" :aria-pressed="!!hint" :disabled="!session.isMyTurn" @click="askHint"><Lightbulb :size="19" /></button>
        <button class="icon-button" type="button" aria-label="规则" @click="rules = true"><BookOpen :size="19" /></button>
        <button v-if="hasBoard" class="icon-button" type="button" aria-label="全站排行榜" title="全站排行榜" @click="board = true"><Trophy :size="19" /></button>
        <VoiceControl v-if="voice" :voice="voice" />
        <button v-if="conn" class="icon-button chat-toggle" type="button" aria-label="聊天" @click="chat = true"><MessageCircle :size="19" /><i v-if="unread" class="num">{{ unread > 9 ? '9+' : unread }}</i></button>
      </div>
    </header>
    <p v-if="rotateTip" class="rotate"><Smartphone :size="15" /><span>横屏游玩视野更佳</span><button type="button" aria-label="不再提示" @click="closeTip"><X :size="15" /></button></p>

    <div class="body">
      <div ref="stage" class="stage" :class="{ replaying: !!replay }">
        <p v-if="conn && conn.status.phase === 'reconnecting'" class="banner">网络断开，正在重连…</p>
        <p v-else-if="watching && !session.result" class="banner calm">你在观战</p>
        <button v-else-if="myPlayer?.autopilot" class="banner calm" type="button" @click="act({ t: 'seat', op: 'autopilot', seat: myPlayer.seat, on: false })">AI 正在替你打，点这里收回</button>
        <!-- 结束后保留棋盘，方便回看最后局面 -->
        <component :is="view" v-if="current.state" :key="replay ? `replay-${replay.seat}` : `live-${conn?.room.info?.round ?? 0}-${session.epoch}`" :session="current" :conn="conn" />
        <div v-if="replay" class="replay card">
          <div class="talk"><p aria-live="polite">{{ narration }}</p>
            <label v-if="module.secrets" class="eye"><Eye :size="15" /><select :value="replay.seat ?? ''" aria-label="复盘视角" @change="replay.seat = ($event.target as HTMLSelectElement).value === '' ? null : Number(($event.target as HTMLSelectElement).value)"><option value="">全明牌</option><option v-for="p in replay.players" :key="p.seat" :value="p.seat">{{ p.name }}的视角</option></select></label></div>
          <div class="keys">
            <button class="icon-button" type="button" aria-label="上一步" @click="replay.index--"><SkipBack :size="17" /></button>
            <button class="icon-button" type="button" :aria-label="playing ? '暂停' : '自动播放'" @click="toggleAuto"><Pause v-if="playing" :size="18" /><Play v-else :size="18" /></button>
            <button class="icon-button" type="button" aria-label="下一步" @click="replay.index++"><SkipForward :size="17" /></button>
            <button class="speed num" type="button" :aria-label="`播放速度 ${speed} 倍，点击切换`" @click="changeSpeed">{{ speed }}×</button>
            <input v-model.number="replay.index" type="range" min="0" :max="replay.states.length - 1" aria-label="复盘进度" />
            <span class="num">{{ replay.index }}/{{ replay.states.length - 1 }}</span>
            <UiButton size="sm" @click="endReplay">结束</UiButton>
          </div>
        </div>
        <UiButton v-else-if="session.result && !showResult" class="reopen" variant="primary" @click="showResult = true"><Trophy :size="16" />查看结果</UiButton>
      </div>
      <aside class="side">
        <PlayerStrip vertical :players="current.players" :active="current.active" :me="session.mySeat" :scores="scores" :thinking="session.thinking" :speaking="speaking" :can-pick="!!conn && !replay" @select="pick" />
        <ChatPanel v-if="conn" :conn="conn" class="side-chat" />
        <template v-else><p class="solo-tip">{{ meta.tagline }}</p></template>
      </aside>
    </div>

    <RulesDialog :open="rules" :name="meta.name" :rules="module.rules" :guide="module.guide" :tour="!!module.guide?.tour.length && !replay" @close="rules = false" @tour="tour?.start()" />
    <GameLeaderboard v-if="hasBoard" v-model:open="board" :meta="meta" />
    <OnboardingTour v-if="module.guide && !replay" ref="tour" :id="meta.id" :steps="module.guide.tour" :auto="!watching && !session.result && !(conn && module.realtime)" />
    <HintOverlay v-if="hint" :hint="hint" :root="stage" @close="hint = null" />
    <TipLayer />
    <BaseDialog v-if="conn" :open="chat" title="聊天" @close="chat = false"><div class="sheet"><ChatPanel :conn="conn" /></div></BaseDialog>
    <BaseDialog :open="showResult" :title="headline" :wide="breakdown.length > 0" @close="showResult = false">
      <p v-if="session.result?.reason" class="reason">{{ session.result.reason }}</p>
      <p v-if="standing" class="standing" :class="{ fresh: standing.fresh }" aria-live="polite"><Trophy :size="16" />{{ standing.text }}</p>
      <ol class="rank"><li v-for="(p, i) in ranking" :key="p.seat" :class="{ win: p.win }"><span class="num">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="p.avatar" :size="34" /><b>{{ p.name }}</b><Trophy v-if="p.win" :size="16" /><em v-if="p.score !== undefined" class="num">{{ p.score }}</em></li></ol>
      <div v-if="breakdown.length" class="detail"><table><caption>得分构成</caption>
        <thead><tr><th scope="col">项目</th><th v-for="p in session.players" :key="p.seat" scope="col">{{ p.name }}</th></tr></thead>
        <tbody><tr v-for="row in breakdown" :key="row.label" :class="{ plain: row.plain }"><th scope="row">{{ row.label }}</th><td v-for="p in session.players" :key="p.seat" class="num" :class="{ best: bestOf(row) === row.values[p.seat], minus: (row.values[p.seat] ?? 0) < 0 }"><Crown v-if="bestOf(row) === row.values[p.seat]" :size="13" aria-label="这一项最高" />{{ row.values[p.seat] ?? 0 }}</td></tr></tbody>
      </table></div>
      <div class="result-acts"><UiButton @click="startReplay"><RotateCcw :size="16" />复盘</UiButton><UiButton v-if="!conn || conn.isHost" variant="primary" @click="emit('again')">再来一局</UiButton><span v-else class="hint">等房主再开一局</span><UiButton v-if="conn?.isHost" variant="ghost" aria-label="解散房间" @click="showResult = false; emit('dissolve')">解散</UiButton><UiButton variant="ghost" @click="emit('exit')">离开</UiButton></div>
    </BaseDialog>
    <BaseDialog :open="!!manage" :title="manage?.name ?? ''" @close="manage = null">
      <div v-if="manage" class="manage">
        <UiButton v-if="manage.kind === 'human'" block @click="act({ t: 'seat', op: 'autopilot', seat: manage.seat, on: !manage.autopilot })">{{ manage.autopilot ? '取消托管' : '让 AI 暂时接管' }}</UiButton>
        <UiButton v-if="manage.kind === 'human' && manage.connected" block @click="act({ t: 'host', member: manage.id })">把房主转给他</UiButton>
        <UiButton v-if="manage.kind === 'human'" block variant="danger" @click="act({ t: 'kick', member: manage.id })">移出房间，座位换成 AI</UiButton>
        <p v-if="manage.kind === 'ai'">这是 AI 玩家，对局结束后可以在等待室更换。</p>
      </div>
    </BaseDialog>
    <BaseDialog :open="leaving" title="离开这局？" @close="leaving = false">
      <p>{{ conn ? (alone ? '房间里没有别人了，离开后 1 分钟内没人回来就会关闭。' : module.realtime?.leave ?? '你的座位会由 AI 接着打，用同一个链接可以随时回来。') : module.realtime?.leaveSolo ?? '单机对局不会保存进度。' }}</p>
      <div class="result-acts"><UiButton @click="leaving = false">继续玩</UiButton><UiButton v-if="conn?.isHost" variant="ghost" @click="leaving = false; emit('dissolve', alone)">解散房间</UiButton><UiButton variant="danger" @click="emit('exit')">{{ conn?.isHost ? '仅自己离开' : '离开' }}</UiButton></div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.table { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--table-felt); }
.bar { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 10px; }
.top-players { flex: 1; min-width: 0; }
.acts { flex: none; display: flex; margin-left: auto; }
.acts .icon-button:disabled { opacity: .35; }
.bulb[aria-pressed='true'] { background: var(--accent-bg); color: var(--accent); } .busy { animation: think 1s ease-in-out infinite alternate; }
@keyframes think { to { color: var(--warning); transform: scale(1.12); } }
.chat-toggle { position: relative; }
.chat-toggle i { position: absolute; top: 3px; right: 2px; min-width: 17px; padding: 0 4px; border-radius: 9px; background: var(--danger); color: #fff; font-size: 10.5px; font-style: normal; font-weight: 700; line-height: 17px; text-align: center; }
.rotate { display: none; }
.body { flex: 1; min-height: 0; display: flex; }
.stage { position: relative; flex: 1; min-width: 0; min-height: 0; }
.replaying { padding-bottom: calc(112px + env(safe-area-inset-bottom)); }
.side { display: none; }
.banner { position: absolute; z-index: 20; top: 6px; left: 50%; padding: 7px 16px; border: 0; border-radius: 99px; background: var(--danger); color: #fff; font-size: 13px; white-space: nowrap; transform: translateX(-50%); box-shadow: var(--shadow-2); }
.calm { background: var(--text-h); color: var(--surface); }
.replay { position: absolute; z-index: 20; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); display: grid; gap: 2px; width: min(600px, calc(100% - 20px)); padding: 9px 12px 7px; border-radius: 18px; box-shadow: var(--shadow-3); transform: translateX(-50%); }
.replay input { flex: 1; min-width: 0; accent-color: var(--accent); }
.keys { display: flex; align-items: center; gap: 4px; } .replay .keys span { font-size: 13px; white-space: nowrap; }
/* 窄屏放不下一整行：进度条单独占一行，步数再长也不会把「结束」挤出去 */
@media (max-width: 480px) { .keys { flex-wrap: wrap; } .replay .keys input { order: -1; flex: 1 0 100%; } .replay .keys span { margin-left: auto; } .replaying { padding-bottom: calc(136px + env(safe-area-inset-bottom)); } }
.talk { display: flex; align-items: center; gap: 10px; min-height: 30px; padding: 0 6px; } .talk p { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; line-height: 1.45; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.eye { flex: none; display: flex; align-items: center; gap: 5px; } .eye select { max-width: 128px; height: 30px; padding: 0 6px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface-2); color: var(--text-h); font-size: 12.5px; }
.speed { flex: none; min-width: 46px; height: 34px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 13px; font-weight: 650; }
.reopen { position: absolute !important; z-index: 20; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); translate: -50% 0; }
.sheet { height: min(60dvh, 480px); }
.reason { margin-bottom: 14px; }
.standing { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; padding: 10px 14px; border-radius: 12px; background: var(--surface-2); color: var(--text-h); font-size: 14px; } .standing svg { flex: none; color: var(--amber); } .fresh { background: var(--amber-bg); color: var(--amber); font-weight: 600; }
.rank { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.rank li { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 14px; background: var(--surface-2); }
.rank .win { background: var(--accent-bg); }
.rank li > span { width: 16px; color: var(--text-faint); }
.rank b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.rank svg { color: var(--warning); }
.rank em { font-size: 19px; font-style: normal; font-weight: 700; color: var(--text-h); }
.detail { margin-top: 18px; overflow-x: auto; } .detail table { width: 100%; border-collapse: collapse; font-size: 14px; } .detail caption { padding-bottom: 8px; color: var(--text-h); font-size: 14px; font-weight: 650; text-align: left; }
.detail th, .detail td { padding: 8px 12px; border-top: 1px solid var(--border); text-align: right; white-space: nowrap; } .detail tr > :first-child { padding-left: 4px; text-align: left; } .detail thead th { max-width: 110px; overflow: hidden; border: 0; font-size: 12.5px; font-weight: 500; color: var(--text); text-overflow: ellipsis; }
.detail tbody th { font-weight: 500; color: var(--text-h); } .detail td { color: var(--text-h); font-weight: 600; } .detail .best { color: var(--warning); } .detail .best svg { display: inline-block; margin-right: 4px; vertical-align: -1px; } .detail .minus { color: var(--danger); } .detail .plain > * { color: var(--text); font-weight: 400; }
.result-acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 20px; }
.hint { font-size: 14px; }
.manage { display: grid; gap: 10px; }
@media (max-width: 767px) and (orientation: portrait) {
  .rotate { flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0 10px 4px; border-radius: 10px; background: var(--accent-bg); color: var(--accent); font-size: 12.5px; }
  .rotate svg { flex: none; } .rotate > svg { transform: rotate(90deg); }
  .rotate button { display: grid; place-items: center; width: 40px; height: 32px; padding: 0; border: 0; background: none; color: inherit; }
}
@media (min-width: 1080px) {
  .top-players, .chat-toggle { display: none; }
  .bar { padding: 8px 16px 0; }
  .side { flex: none; width: 300px; display: flex; flex-direction: column; gap: 14px; min-height: 0; padding: 6px 16px 16px 0; }
  .side-chat { flex: 1; min-height: 0; padding: 14px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
  .solo-tip { padding: 0 6px; font-size: 13px; color: var(--text-faint); }
}
@media (max-height: 480px) and (orientation: landscape) { .bar { padding-block: 2px; } }
/* 触屏上输入控件小于 16px，iPhone 一点就会放大整页 */
@media (pointer: coarse) { .eye select { font-size: 16px; } }
</style>
