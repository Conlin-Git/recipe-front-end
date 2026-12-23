<script setup lang="ts">
/**
 * 对局外壳：玩家条、聊天、规则、托管、结算与复盘。具体棋盘由各游戏的 View 渲染在中间。
 * 桌面右侧常驻玩家与聊天；手机上玩家条压成一行，聊天收进抽屉，把高度让给棋盘。
 */
import { BookOpen, ChevronLeft, MessageCircle, RotateCcw, RotateCw, SkipBack, SkipForward, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { getRoomLog } from '../../api/rooms'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { RoomConnection } from '../../games/core/connection'
import type { GameModule } from '../../games/core/registry'
import { LocalSession, ReplaySession, type OnlineSession } from '../../games/core/session'
import type { PlayerInfo } from '../../games/core/types'
import { useUiStore } from '../../stores/ui'
import BaseDialog from '../common/BaseDialog.vue'
import UserAvatar from '../common/UserAvatar.vue'
import UiButton from '../ui/UiButton.vue'
import ChatPanel from './ChatPanel.vue'
import PlayerStrip from './PlayerStrip.vue'
import RulesDialog from './RulesDialog.vue'

const props = defineProps<{ meta: GameMeta; module: GameModule; view: Component; session: LocalSession | OnlineSession; conn: RoomConnection | null }>()
const emit = defineEmits<{ again: []; exit: [] }>()
const ui = useUiStore()
const rules = ref(false)
const chat = ref(false)
const showResult = ref(false)
const manage = ref<PlayerInfo | null>(null)
const unread = ref(0)
const replay = shallowRef<ReplaySession | null>(null)
const current = computed(() => replay.value ?? props.session)

const scores = computed(() => {
  const { score } = props.module.engine
  const state = current.value.state
  return score && state ? Object.fromEntries(current.value.players.map((p) => [p.seat, score(state, p.seat)])) : undefined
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

watch(() => props.session.result, (result, old) => {
  if (!result || old) return
  setTimeout(() => {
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
watch(() => props.conn?.chat.length, (n, old) => { if (!chat.value && (n ?? 0) > (old ?? 0)) unread.value++ })
watch(chat, (open) => { if (open) unread.value = 0 })

async function startReplay() {
  try {
    if (props.session instanceof LocalSession) replay.value = new ReplaySession(props.module, props.session.replay)
    else {
      const data = await getRoomLog(props.conn!.code)
      const log = data.log.filter((e) => e.seat !== null).map((e) => ({ seat: e.seat!, action: e.action, rand: e.rand, now: e.now }))
      replay.value = new ReplaySession(props.module, { players: props.session.players, seed: data.seed, options: data.options, startedAt: log[0]?.now ?? 0, log })
    }
    showResult.value = false
  } catch (e) { toast.error(e instanceof Error ? e.message : '复盘加载失败') }
}
let timer: ReturnType<typeof setInterval> | undefined
const playing = ref(false)
function toggleAuto() {
  clearInterval(timer)
  playing.value = !playing.value
  if (!playing.value || !replay.value) return
  if (replay.value.index >= replay.value.states.length - 1) replay.value.index = 0
  timer = setInterval(() => { const r = replay.value; if (!r || r.index >= r.states.length - 1) { clearInterval(timer); playing.value = false } else r.index++ }, 700)
}
function act(message: Record<string, unknown> & { t: string }) { props.conn?.send(message); manage.value = null }
const leaving = ref(false)
const tryExit = () => { if (props.session.result || replay.value || watching.value) emit('exit'); else leaving.value = true }

onMounted(() => { ui.immersive = true })
onBeforeUnmount(() => { ui.immersive = false; clearInterval(timer) })
</script>

<template>
  <div class="table" :style="{ '--hue': meta.hue }">
    <header class="bar">
      <button class="icon-button" type="button" aria-label="离开对局" @click="tryExit"><ChevronLeft :size="21" /></button>
      <PlayerStrip class="top-players" :players="current.players" :active="current.active" :me="session.mySeat" :scores="scores" :thinking="session.thinking" :can-manage="!!conn?.isHost" @select="manage = $event" />
      <div class="acts">
        <button class="icon-button" type="button" aria-label="规则" @click="rules = true"><BookOpen :size="19" /></button>
        <button v-if="conn" class="icon-button chat-toggle" type="button" aria-label="聊天" @click="chat = true"><MessageCircle :size="19" /><i v-if="unread" class="num">{{ unread > 9 ? '9+' : unread }}</i></button>
      </div>
    </header>

    <div class="body">
      <div class="stage" :class="{ replaying: !!replay }">
        <p v-if="conn && conn.status.phase === 'reconnecting'" class="banner">网络断开，正在重连…</p>
        <p v-else-if="watching && !session.result" class="banner calm">你在观战</p>
        <button v-else-if="myPlayer?.autopilot" class="banner calm" type="button" @click="act({ t: 'seat', op: 'autopilot', seat: myPlayer.seat, on: false })">AI 正在替你打，点这里收回</button>
        <!-- 结束后保留棋盘，方便回看最后局面 -->
        <component :is="view" v-if="current.state" :key="replay ? 'replay' : `live-${conn?.room.info?.round ?? 0}`" :session="current" :conn="conn" />
        <div v-if="replay" class="replay card">
          <button class="icon-button" type="button" aria-label="上一步" @click="replay.index--"><SkipBack :size="17" /></button>
          <button class="icon-button" type="button" :aria-label="playing ? '暂停' : '自动播放'" @click="toggleAuto"><RotateCw :size="17" :class="{ spin: playing }" /></button>
          <button class="icon-button" type="button" aria-label="下一步" @click="replay.index++"><SkipForward :size="17" /></button>
          <input v-model.number="replay.index" type="range" min="0" :max="replay.states.length - 1" aria-label="复盘进度" />
          <span class="num">{{ replay.index }}/{{ replay.states.length - 1 }}</span>
          <UiButton size="sm" @click="replay = null; showResult = true">结束复盘</UiButton>
        </div>
        <UiButton v-else-if="session.result && !showResult" class="reopen" variant="primary" @click="showResult = true"><Trophy :size="16" />查看结果</UiButton>
      </div>
      <aside class="side">
        <PlayerStrip vertical :players="current.players" :active="current.active" :me="session.mySeat" :scores="scores" :thinking="session.thinking" :can-manage="!!conn?.isHost" @select="manage = $event" />
        <ChatPanel v-if="conn" :conn="conn" class="side-chat" />
        <template v-else><p class="solo-tip">{{ meta.tagline }}</p></template>
      </aside>
    </div>

    <RulesDialog :open="rules" :name="meta.name" :rules="module.rules" @close="rules = false" />
    <BaseDialog v-if="conn" :open="chat" title="聊天" @close="chat = false"><div class="sheet"><ChatPanel :conn="conn" /></div></BaseDialog>
    <BaseDialog :open="showResult" :title="headline" @close="showResult = false">
      <p v-if="session.result?.reason" class="reason">{{ session.result.reason }}</p>
      <ol class="rank"><li v-for="(p, i) in ranking" :key="p.seat" :class="{ win: p.win }"><span class="num">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="p.avatar" :size="34" /><b>{{ p.name }}</b><Trophy v-if="p.win" :size="16" /><em v-if="p.score !== undefined" class="num">{{ p.score }}</em></li></ol>
      <div class="result-acts"><UiButton @click="startReplay"><RotateCcw :size="16" />复盘</UiButton><UiButton v-if="!conn || conn.isHost" variant="primary" @click="emit('again')">再来一局</UiButton><span v-else class="hint">等房主再开一局</span><UiButton variant="ghost" @click="emit('exit')">离开</UiButton></div>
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
      <p>{{ conn ? '你的座位会由 AI 接着打，用同一个链接可以随时回来。' : '单机对局不会保存进度。' }}</p>
      <div class="result-acts"><UiButton @click="leaving = false">继续玩</UiButton><UiButton variant="danger" @click="emit('exit')">离开</UiButton></div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.table { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.bar { flex: none; display: flex; align-items: center; gap: 6px; padding: 6px 10px; }
.top-players { flex: 1; min-width: 0; }
.acts { display: flex; margin-left: auto; }
.chat-toggle { position: relative; }
.chat-toggle i { position: absolute; top: 3px; right: 2px; min-width: 17px; padding: 0 4px; border-radius: 9px; background: var(--danger); color: #fff; font-size: 10.5px; font-style: normal; font-weight: 700; line-height: 17px; text-align: center; }
.body { flex: 1; min-height: 0; display: flex; }
.stage { position: relative; flex: 1; min-width: 0; min-height: 0; }
.replaying { padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
.side { display: none; }
.banner { position: absolute; z-index: 20; top: 6px; left: 50%; padding: 7px 16px; border: 0; border-radius: 99px; background: var(--danger); color: #fff; font-size: 13px; white-space: nowrap; transform: translateX(-50%); box-shadow: var(--shadow-2); }
.calm { background: var(--text-h); color: var(--surface); }
.replay { position: absolute; z-index: 20; left: 50%; bottom: max(12px, env(safe-area-inset-bottom)); display: flex; align-items: center; gap: 4px; width: min(560px, calc(100% - 20px)); padding: 6px 10px; border-radius: 18px; box-shadow: var(--shadow-3); transform: translateX(-50%); }
.replay input { flex: 1; min-width: 0; accent-color: var(--accent); }
.replay span { font-size: 13px; }
.spin { animation: spin 1.4s linear infinite; }
@keyframes spin { to { transform: rotate(1turn); } }
.reopen { position: absolute !important; z-index: 20; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); translate: -50% 0; }
.sheet { height: min(60dvh, 480px); }
.reason { margin-bottom: 14px; }
.rank { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.rank li { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 14px; background: var(--surface-2); }
.rank .win { background: var(--accent-bg); }
.rank li > span { width: 16px; color: var(--text-faint); }
.rank b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.rank svg { color: var(--warning); }
.rank em { font-size: 19px; font-style: normal; font-weight: 700; color: var(--text-h); }
.result-acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.hint { font-size: 14px; }
.manage { display: grid; gap: 10px; }
@media (min-width: 1080px) {
  .top-players, .chat-toggle { display: none; }
  .bar { padding: 8px 16px 0; }
  .side { flex: none; width: 300px; display: flex; flex-direction: column; gap: 14px; min-height: 0; padding: 6px 16px 16px 0; }
  .side-chat { flex: 1; min-height: 0; padding: 14px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
  .solo-tip { padding: 0 6px; font-size: 13px; color: var(--text-faint); }
}
@media (max-height: 480px) and (orientation: landscape) { .bar { padding-block: 2px; } }
</style>
