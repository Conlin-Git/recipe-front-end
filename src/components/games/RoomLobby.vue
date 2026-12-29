<script setup lang="ts">
/** 等待室：座位、AI 补位、房规与邀请链接。 */
import { Armchair, Bot, Copy, Crown, DoorOpen, Eye, Image as Picture, Play, Share2, Trash2, UserPlus, X } from 'lucide-vue-next'
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { tableBell, toggleTableBell } from '../../composables/useDinnerBell'
import { toast } from '../../composables/useToast'
import { play } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { VoiceRoom } from '../../games/core/voice'
import { vAnchor } from '../../games/social/anchor'
import { palName, palOf } from '../../games/pals'
import { hasHands } from '../../games/social/handZones'
import { SOCIAL } from '../../games/social/social'
import type { RoomConnection } from '../../games/core/connection'
import { isCustom, type GameModule, type RoomModule } from '../../games/core/registry'
import { normalizeRoomOptions } from '../../games/core/extensions'
import type { PlayerInfo } from '../../games/core/types'
import { copyText, inviteLines, inviteLink, inviteOf, inviteText } from '../../utils/share'
import BaseDialog from '../common/BaseDialog.vue'
import { lazyDesk } from '../desk/lazy'
import MascotFigure from '../mascot/MascotFigure.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import HandIcon from '../ui/HandIcon.vue'
import UiButton from '../ui/UiButton.vue'
import ChatPanel from './ChatPanel.vue'
import { echoAt, TINTS } from '../../design-system/comicPop'
import GameArt from './GameArt.vue'
import GameOptions from './GameOptions.vue'
import PlayerFace from './PlayerFace.vue'
import VoiceControl from './VoiceControl.vue'

/** 海报连同二维码点开才下载 */
const InvitePoster = lazyDesk('海报', () => import('./InvitePoster.vue'), () => { poster.value = false })
const props = defineProps<{ conn: RoomConnection; meta: GameMeta; module: RoomModule; starting: boolean; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ start: []; exit: []; dissolve: [] }>()
const info = computed(() => props.conn.room.info!)
const social = inject(SOCIAL, null)
const engine = computed(() => (isCustom(props.module) ? null : (props.module as GameModule)))
const invite = computed(() => inviteOf(info.value, props.meta))
const link = computed(() => inviteLink(invite.value))
const level = ref<'easy' | 'normal' | 'hard'>('normal')
const filled = computed(() => info.value.seats.filter((s) => s.kind !== 'empty').length)
const least = computed(() => (engine.value?.realtime ? 2 : props.meta.players[0]))
const enough = computed(() => filled.value >= least.value)
const seated = computed(() => props.conn.mySeat !== null)
const allowAi = computed(() => !!engine.value && props.meta.solo && engine.value.soloSeats?.[0] !== 1)
const copied = ref(false)
/** 断着线时点什么都送不到：横幅说一声，按钮先停用 */
const cut = computed(() => props.conn.status.phase !== 'open')
/** 座位开少了、上一局打完把空位收走了：房主随时能再添，人数不超过这款游戏的上限 */
const roomy = computed(() => !!engine.value && info.value.seats.length < props.meta.players[1])
const full = computed(() => info.value.seats.every((s) => s.kind !== 'empty'))
const addSeat = () => props.conn.send({ t: 'seat', op: 'resize', size: info.value.seats.length + 1 })
/** 掉线的朋友只是空出座位，回来自动坐下；人在线才是真的请出去，这个房间他就进不来了，先问一声 */
const ousting = ref<PlayerInfo | null>(null)
function clear(s: PlayerInfo) { if (s.kind === 'ai' || !s.connected) props.conn.send({ t: 'seat', op: 'clear', seat: s.seat }); else ousting.value = s }
function oust() { if (ousting.value && props.conn.isHost && !cut.value) props.conn.send({ t: 'kick', member: ousting.value.id }); ousting.value = null }
watch(() => props.conn.isHost, (host) => { if (!host) ousting.value = null })
// 联机只在明确确认时提交整份房规。服务器快照覆盖本地生效值，不通过 watch 回写。
const fields = computed(() => (props.module.options ?? []).filter(f => !f.soloOnly &&
  (props.meta.id !== 'nes' && props.meta.id !== 'jump' || !/^x[A-Z]/.test(f.key))))
const extras = computed(() => fields.value.filter(f => /^x[A-Z]/.test(f.key)))
const hasPanel = computed(() => !!extras.value.length || fields.value.length > 10)
const roomOptions = () => ({ ...engine.value?.engine.defaultOptions, ...info.value.options })
const options = ref<Record<string, unknown>>(roomOptions())
const draft = ref<Record<string, unknown>>({})
const house = ref(false)
const canEdit = computed(() => props.conn.isHost && !cut.value && !props.starting)
const enabled = computed(() => extras.value.filter(f => options.value[f.key]).length)
const snapshot = computed(() => JSON.stringify([info.value.optionsRev, roomOptions()]))
let editing = ''
function editHouse() {
  editing = snapshot.value
  draft.value = { ...options.value }
  house.value = true
}
function sendOptions(next: Record<string, unknown>) {
  if (!canEdit.value) return
  const settings = normalizeRoomOptions(props.meta.id, next)
  const { optionsRev } = info.value
  if (JSON.stringify(settings) !== JSON.stringify(roomOptions()) &&
    !props.conn.send({ t: 'options', options: settings, ...(optionsRev == null ? {} : { optionsRev }) })) {
    options.value = roomOptions()
    toast.error('房规没有发出，请重试')
    return
  }
  options.value = settings
}
function applyHouse() {
  if (editing === snapshot.value) sendOptions(draft.value)
  house.value = false
}
watch([snapshot, canEdit], () => {
  options.value = roomOptions()
  if (house.value) {
    house.value = false
    if (!cut.value) toast.error('房间已更新，请重新查看房规')
  }
})
watch(filled, (n, old) => { if (n > old) play('notify') })

const addAi = (seat: number) => props.conn.send({ t: 'seat', op: 'ai', seat, difficulty: level.value, name: palName(seat) })
function fillAi() { info.value.seats.filter((s) => s.kind === 'empty').forEach((s) => addAi(s.seat)) }
let copiedTimer: ReturnType<typeof setTimeout> | undefined, disposed = false
onBeforeUnmount(() => { disposed = true; clearTimeout(copiedTimer) })
async function copy(e: Event) {
  const ok = await copyText(inviteText(invite.value))
  if (disposed) return
  if (!ok) { toast.error('复制失败，请长按链接手动复制'); return }
  copied.value = true
  play('pop')
  echoAt(e, '已复制✨', TINTS.pine)
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = false }, 1600)
}
const poster = ref(false)
const canShare = 'share' in navigator
const share = () => navigator.share({ title: `来玩${props.meta.name}`, text: inviteLines(invite.value), url: link.value }).catch(() => {})
</script>

<template>
  <div class="lobby">
    <p v-if="cut" class="cut" role="status"><MascotFigure :size="30" mood="mend" plain />线断了，方糖正在重新系上…</p>
    <!-- 火漆邀请函：右上角贴着这款游戏的邮票 -->
    <section class="card invite">
      <div class="code"><small>邀请函 · 房间码</small><strong class="num">{{ conn.code }}</strong></div>
      <span class="stamp" aria-hidden="true"><GameArt :kind="meta.id" /></span>
      <div class="acts"><UiButton :done="copied" variant="primary" @click="copy"><Copy v-if="!copied" :size="16" />{{ copied ? '已复制' : '复制邀请' }}</UiButton><UiButton @click="poster = true"><Picture :size="16" />邀请海报</UiButton><UiButton v-if="canShare" @click="share"><Share2 :size="16" />分享</UiButton><VoiceControl v-if="voice" :voice="voice" labelled /></div>
      <UiButton v-if="tableBell" size="sm" variant="ghost" :aria-pressed="tableBell.muted" title="只影响自己收到的本桌铃声和提示" @click="toggleTableBell"><HandIcon :name="tableBell.muted ? 'bell' : 'mute'" :size="16" />{{ tableBell.muted ? '恢复桌铃' : '屏蔽桌铃' }}</UiButton>
      <p class="link">{{ link }}</p>
      <p v-if="info.hasPassword" class="tip">这个房间有密码，邀请和海报里都不会写，记得单独告诉朋友。</p>
    </section>
    <InvitePoster v-if="poster" :invite="invite" :closes-at="info.closesAt" :now="conn.now()" @close="poster = false" />

    <section class="card seats" aria-label="座位">
      <header><h2>座位 <span class="num">{{ filled }}/{{ info.seats.length }}</span></h2>
        <div v-if="conn.isHost && allowAi" class="ai"><SegmentedControl v-model="level" small label="AI 水平" :options="[{ value: 'easy', label: '轻松' }, { value: 'normal', label: '普通' }, { value: 'hard', label: '大师' }]" /><UiButton size="sm" :disabled="cut || full" @click="fillAi"><Bot :size="15" />补满 AI</UiButton></div></header>
      <TransitionGroup name="seat" tag="ul">
        <li v-for="s in info.seats" :key="`${s.seat}-${s.kind}-${s.id}`" :class="s.kind">
          <template v-if="s.kind !== 'empty'">
            <component :is="s.id === conn.room.you ? 'span' : 'button'" v-anchor.main="s.id" class="face" :type="s.id === conn.room.you ? undefined : 'button'" :aria-label="s.id === conn.room.you ? undefined : `和${s.name}互动`" @click="s.id !== conn.room.you && social?.openRing(s.id, $event.currentTarget)">
              <PlayerFace :player="s" :size="42" :class="{ puppet: s.kind === 'ai' }" /></component>
            <span class="name"><b>{{ s.name }}<Crown v-if="s.id === info.host" :size="14" aria-label="房主" /></b><small>{{ s.kind === 'ai' ? [{ easy: '轻松', normal: '普通', hard: '大师' }[s.difficulty], palOf(s.name)?.trait].filter(Boolean).join(' · ') : s.connected ? (s.id === conn.room.you ? '你' : '已就位') : '掉线' }}</small></span>
            <svg class="drink" viewBox="0 0 30 30" aria-hidden="true" stroke="#211b16" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><template v-if="s.kind !== 'ai' && s.seat % 2"><path d="M9 10h12l-1.500 16h-9Z" fill="#ffd166" /><path d="M9.500 15h11" stroke="#d94a2b" /><path d="m16 10 3-7 3 1" fill="none" stroke="#2d7353" /></template><template v-else-if="s.kind !== 'ai'"><path class="steam" d="M11 9q-2-3 0-5M16 9q-2-3 0-5" stroke="#988c7d" fill="none" /><path d="M6 13h15v6q0 6-7.500 6T6 19Z" fill="#fffdf7" /><path d="M21 15h2.500a3 3 0 0 1 0 6H20" fill="none" /><path d="M7.500 15.500h12" stroke="#2d7353" stroke-width="2.200" /></template><template v-else><path d="M8 12h14v13H8Z" fill="#c4821a" /><path d="M10 12V8h10v4M15 15v6M12 18h6" fill="none" /></template></svg>
            <button v-if="conn.isHost && s.id !== conn.room.you" class="icon-button" type="button" :disabled="cut" :aria-label="s.kind === 'ai' ? '移除 AI' : s.connected ? `请 ${s.name} 离开` : `空出 ${s.name} 的座位`" @click="clear(s)"><X :size="17" /></button>
            <UiButton v-else-if="s.id === conn.room.you" size="sm" variant="ghost" :disabled="cut" @click="conn.send({ t: 'seat', op: 'leave' })">改为观战</UiButton>
          </template>
          <template v-else>
            <svg class="chair" viewBox="0 0 42 46" aria-hidden="true"><path d="M9 4v38M33 4v38M9 8h24M9 15h24M5 25h32v6H5ZM12 31v11M30 31v11" /></svg><span class="name"><b class="faint">空位</b></span>
            <UiButton v-if="!seated" size="sm" :disabled="cut" @click="conn.send({ t: 'seat', op: 'take', seat: s.seat })"><UserPlus :size="15" />坐下</UiButton>
            <UiButton v-else-if="conn.isHost && allowAi" size="sm" variant="ghost" :disabled="cut" @click="addAi(s.seat)"><Bot :size="15" />AI</UiButton>
          </template>
        </li>
        <li v-if="conn.isHost && roomy" key="more" class="add"><button type="button" :disabled="cut" @click="addSeat"><Armchair :size="19" />加一个座位</button></li>
      </TransitionGroup>
      <p v-if="!seated && full" class="tip">座位满了，先看着。{{ roomy ? '房主加了座位，你就会坐下。' : `这款最多 ${meta.players[1]} 个人，有人让出座位才能坐。` }}</p>
      <p v-if="info.spectators.length" class="watchers"><Eye :size="14" />观战：{{ info.spectators.map((s) => s.name).join('、') }}</p>
      <UiButton v-if="hasPanel" aria-haspopup="dialog" :disabled="cut" @click="editHouse">{{ conn.isHost ? '设置房规' : '查看房规' }}{{ extras.length ? ' · 已开 ' + enabled + ' 项扩展' : '' }}</UiButton>
      <GameOptions v-else-if="fields.length || hasHands(meta.id)" :model-value="options" @update:model-value="sendOptions" :kind="meta.id" :fields="fields" :hands="hasHands(meta.id)" :disabled="!canEdit" class="opts" />
      <UiButton v-if="conn.isHost" size="lg" variant="primary" block :loading="starting" :disabled="!enough || cut" @click="emit('start')"><Play :size="18" />{{ enough ? '开始' : `还差 ${least - filled} 人` }}</UiButton>
      <p v-else class="tip wait">等房主 {{ info.seats.find((s) => s.id === info.host)?.name }} 开始</p>
      <div class="quit"><UiButton size="sm" variant="ghost" @click="emit('exit')"><DoorOpen :size="15" />离开房间</UiButton><UiButton v-if="conn.isHost" size="sm" variant="ghost" @click="emit('dissolve')"><Trash2 :size="15" />解散房间</UiButton></div>
    </section>
    <section class="card talk" aria-label="聊天"><ChatPanel :conn="conn" /></section>
    <BaseDialog :open="house" title="本桌房规" room-layout wide @close="house = false">
      <GameOptions v-model="draft" panel :kind="meta.id" :fields="fields" :hands="hasHands(meta.id)" :disabled="!canEdit" :summary="meta.name + ' · ' + filled + ' 人在座'" />
      <template #footer><UiButton v-if="canEdit" block variant="primary" @click="applyHouse">就这样</UiButton><UiButton v-else block @click="house = false">知道了</UiButton></template>
    </BaseDialog>
    <BaseDialog :open="!!ousting" :title="`请${ousting?.name ?? ''}离开？`" @close="ousting = null">
      <p>请出去以后，这个房间他就不能再进来了。只是想让他先看着，可以让他自己点「改为观战」。</p>
      <template #footer><div class="oust"><UiButton @click="ousting = null">算了</UiButton><UiButton variant="danger" @click="oust">请他离开</UiButton></div></template>
    </BaseDialog>
  </div>
</template>

<style scoped>
.lobby { display: grid; grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: auto minmax(0, 1fr); gap: 14px; max-width: 1020px; height: 100%; margin: 0 auto; padding: 18px 24px; overflow: auto; }
/* 邀请函：下缘虚线撕边 + 右上邮票 */
.invite { display: flex; flex-wrap: wrap; align-items: center; gap: 11px 20px; padding: 16px 20px 13px; background: linear-gradient(115deg, var(--accent-soft), transparent 45%), var(--surface); }
.code { flex: 1; min-width: 0; } .invite small { font-size: 12px; font-weight: 700; color: var(--accent); }
.invite strong { display: block; color: var(--text-h); font: 800 32px/1.2 var(--mono); letter-spacing: .12em; }
.stamp { flex: none; padding: 6px; background: radial-gradient(circle at 50% 0, var(--surface) 2.6px, transparent 3px) 0 -3px / 9px 9px repeat-x, radial-gradient(circle at 50% 100%, var(--surface) 2.6px, transparent 3px) 0 calc(100% + 3px) / 9px 9px repeat-x, #fffdf7; box-shadow: 0 1px 4px rgba(38, 28, 16, .25); transform: rotate(3deg); } .stamp :deep(.art) { width: 78px; border-radius: 2px; }
.acts { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 9px; padding-top: 13px; border-top: 2px dashed var(--border-strong); }
.link { flex-basis: 100%; overflow: hidden; font-size: 12px; color: var(--text-faint); text-overflow: ellipsis; white-space: nowrap; user-select: all; }
.seats { display: flex; flex-direction: column; gap: 14px; padding: 17px 20px; }
.seats header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h2 { font-size: 16px; font-weight: 800; } h2 span { color: var(--text-faint); font-weight: 600; }
.ai { display: flex; align-items: center; gap: 8px; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin: 0; padding: 0 0 3px; list-style: none; }
/* 有人坐下：木椅从虚线变成实木 */
li { position: relative; display: flex; align-items: center; gap: 11px; min-height: 68px; padding: 9px 10px 9px 13px; border: 1.5px solid var(--border-strong); border-radius: 15px; background: linear-gradient(180deg, transparent 72%, rgba(201, 143, 76, .2)), var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); }
li.empty { border-style: dashed; background: none; box-shadow: none; }
li.add { padding: 0; border-style: dashed; background: none; box-shadow: none; } .add button { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 64px; border: 0; border-radius: inherit; background: none; color: var(--accent); font-size: 14px; font-weight: 700; } .add button:disabled { opacity: .45; } .add button:active { transform: translateY(2px); }
/* 浮在上面，不挤动下面的排版；往下翻了也看得见 */
.cut { position: fixed; z-index: 30; top: 62px; left: 50%; display: flex; align-items: center; gap: 9px; margin: 0; transform: translateX(-50%); padding: 5px 17px 5px 10px; border-radius: 99px; background: var(--danger); color: #fff; font-size: 13px; white-space: nowrap; box-shadow: var(--shadow-2); }
.oust { display: flex; justify-content: flex-end; gap: 10px; }
.chair { flex: none; width: 42px; height: 46px; fill: none; stroke: var(--text-faint); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 4 3; }
.drink { flex: none; width: 28px; height: 28px; animation: serve .5s var(--ease-spring) .2s backwards; } .steam { animation: steam 2.2s ease-in-out infinite; } @keyframes steam { 0%, 100% { opacity: .35; } 50% { opacity: .9; } } @keyframes serve { from { opacity: 0; transform: translateX(24px) rotate(20deg); } }
.face { flex: none; display: grid; padding: 0; border: 0; border-radius: 50%; background: none; } button.face { transition: transform .24s var(--ease-spring); } button.face:active { transform: scale(.9); }
.puppet { width: 42px; height: 42px; animation: hop .6s var(--ease-spring); } @keyframes hop { from { transform: translateY(-26px) rotate(-24deg) scale(.6); opacity: 0; } 60% { transform: translateY(3px) rotate(6deg) scale(1.06); } }
.name { flex: 1; min-width: 0; }
.name b { display: flex; align-items: center; gap: 5px; color: var(--text-h); font-size: 14.5px; font-weight: 700; }
.name b svg { color: var(--amber); }
.name small { font-size: 12px; }
.faint { color: var(--text-faint) !important; font-weight: 500 !important; }
.watchers { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.opts { padding-top: 12px; border-top: 1.5px dashed var(--border-strong); }
.seats > .ui-button.primary { margin-top: auto; }
.quit { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.tip { font-size: 13px; } .wait { text-align: center; font-size: 14.5px; }
.talk { grid-column: 2; grid-row: 1 / 3; min-height: 0; padding: 16px; }
.seat-enter-active { transition: transform .36s var(--ease-spring), opacity .2s; }
.seat-enter-from { opacity: 0; transform: scale(.85) translateY(10px); }
.seat-leave-active { display: none; }
@media (max-width: 820px), (orientation: portrait) { .lobby { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; padding: 12px 15px 18px; gap: 11px; } .talk { grid-column: 1; grid-row: auto; min-height: 320px; } .invite, .seats { padding: 14px 15px; } .acts .ui-button { flex: 1; } .invite strong { font-size: 28px; } }
/* 手机竖屏：座位多了要往下翻，「开始」一直贴在屏幕底边，不用翻到头去找 */
@media (max-width: 599px) and (orientation: portrait) {
  .link { flex: 1 1 0; min-width: 0; }
  .seats { gap: 11px; } ul { gap: 8px; } li { min-height: 58px; padding-block: 6px; } .add button { min-height: 54px; }
  .seats > .ui-button.primary, .seats > .wait { position: sticky; z-index: 3; bottom: 6px; }
  .seats > .wait { padding: 9px 12px; border-radius: 12px; background: var(--surface-2); box-shadow: var(--shadow-2); }
}
@media (orientation: landscape) and (max-height: 500px) {
  .lobby { grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr); grid-template-rows: auto minmax(180px, 1fr); gap: 8px; padding: 4px 0 max(4px, env(safe-area-inset-bottom)); }
  .invite, .seats, .talk { min-width: 0; padding: clamp(6px, 2.5vmin, 12px); gap: 6px; }
  .invite { align-self: start; }
  .seats { grid-column: 2; grid-row: 1 / 3; overflow: auto; }
  .talk { grid-column: 1; grid-row: 2; min-height: 180px; }
  .stamp, .drink { display: none; }
  .acts { padding-top: 6px; gap: 6px; }
  .seats ul { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .seats li { min-height: 48px; padding: 4px 6px; gap: 5px; }
  .seats .ai { flex-wrap: wrap; }
  .invite strong { font-size: clamp(18px, 6vmin, 26px); }
  .lobby :deep(.ui-button) { min-height: 38px; padding-inline: 8px; }
}
</style>
