<script setup lang="ts">
/** 单款游戏的总入口：开局设置 → 等待室 → 对局，单机与联机共用。 */
import { Gamepad2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onBeforeUnmount, provide, ref, shallowRef, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createRoom, previewRoom, type RoomPreview } from '../../api/rooms'
import BellPulse from '../../components/games/BellPulse.vue'
import GameSetup from '../../components/games/GameSetup.vue'
import GameTable from '../../components/games/GameTable.vue'
import GuestJoin from '../../components/games/GuestJoin.vue'
import RoomClosing from '../../components/games/RoomClosing.vue'
import RoomLobby from '../../components/games/RoomLobby.vue'
import RulesDialog from '../../components/games/RulesDialog.vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { wearOf } from '../../components/mascot/wear'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { bellRoom } from '../../composables/useDinnerBell'
import { toast } from '../../composables/useToast'
import { gameById } from '../../games/catalog'
import { RoomConnection } from '../../games/core/connection'
import { isCustom, loadGame, type GameModule, type RoomModule } from '../../games/core/registry'
import { LocalSession, OnlineSession } from '../../games/core/session'
import type { Difficulty, PlayerInfo } from '../../games/core/types'
import { VoiceRoom } from '../../games/core/voice'
import { SOCIAL, SocialRoom } from '../../games/social/social'
import { useAuthStore } from '../../stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const kind = computed(() => String(route.params.kind))
const code = computed(() => String(route.query.room ?? '').toUpperCase())
const meta = computed(() => gameById(kind.value))
const module = shallowRef<RoomModule | null>(null)
const view = shallowRef<Component | null>(null)
const conn = shallowRef<RoomConnection | null>(null)
const session = shallowRef<LocalSession | OnlineSession | null>(null)
/** 语音跟着房间走，不跟着界面走：等待室、对局、再来一局之间不会断 */
const voice = shallowRef<VoiceRoom | null>(null)
function hangUp() { voice.value?.dispose(); voice.value = null }
/** 道具、表情、话术：同样跟着房间走，等待室、对局和放映室共用一套；界面和素材进了房间才下载 */
const social = shallowRef<SocialRoom | null>(null)
provide(SOCIAL, social)
const InteractionStage = defineAsyncComponent(() => import('../../games/social/InteractionStage.vue'))
const RoomSocialDock = defineAsyncComponent(() => import('../../games/social/RoomSocialDock.vue'))
function endSocial() { social.value?.dispose(); social.value = null }
const customSolo = ref(false)
// 单人练习原来在「生活」里，和联机对战合成一个入口
const TypingArena = defineAsyncComponent(() => import('../life/TypingPage.vue'))
// 顶栏的铜铃摇给当前这一桌听
watch(conn, (now) => { bellRoom.value = now })
const preview = ref<RoomPreview | null>(null)
const error = ref('')
const creating = ref(false)
const starting = ref(false)
const rules = ref(false)
const engine = computed(() => (module.value && !isCustom(module.value) ? (module.value as GameModule) : null))

const guestKey = (room: string) => `afu_guest_${room}`
const readGuest = (room: string) => { try { return localStorage.getItem(guestKey(room)) ?? '' } catch { return '' } }

function cleanup() {
  hangUp()
  endSocial()
  session.value?.dispose()
  session.value = null
  conn.value?.dispose()
  conn.value = null
  customSolo.value = false
  preview.value = null
  starting.value = false
}

let version = 0
watch([kind, code], async ([k, room]) => {
  if (route.name !== 'game') return
  const own = ++version
  if (conn.value && conn.value.code === room) return // 刚建好房间，地址栏同步而已
  cleanup()
  error.value = ''
  module.value = view.value = null
  if (!meta.value) { error.value = '没有这款游戏'; return }
  try {
    if (room) {
      const info = await previewRoom(room)
      if (own !== version) return
      // 从大厅输入房间码时不知道游戏类型，这里纠正到正确的游戏
      if (info.kind !== k) return void router.replace({ path: `/games/${info.kind}`, query: { room } })
      preview.value = info
    }
    const loaded = await loadGame(meta.value.id)
    const component = (await loaded.view()).default
    if (own !== version) return
    module.value = loaded
    view.value = component
    document.title = `${meta.value.name} · 方桌`
    if (room && auth.isLoggedIn && !preview.value?.hasPassword) connect(room)
    else if (room && !auth.isLoggedIn && readGuest(room)) connect(room, readGuest(room))
    else if (room && auth.isLoggedIn) connect(room) // 有密码但可能已是成员：先直连，失败再问密码
  } catch (e) { if (own === version) error.value = e instanceof Error ? e.message : '加载失败，请重试' }
}, { immediate: true })
onBeforeUnmount(() => { version++; cleanup(); bellRoom.value = null })

function connect(room: string, guest = '', password = '') {
  conn.value?.dispose()
  const next = new RoomConnection(room, () => guest || auth.token, password)
  conn.value = next
  // 会话必须先于首条消息创建：重连时完整局面就在 welcome 里，晚一步订阅就会错过
  session.value?.dispose()
  session.value = null
  hangUp()
  endSocial()
  social.value = new SocialRoom(next)
  social.value.onMute = (id, on) => voice.value?.setBlocked(id, on)
  if (engine.value) {
    const online = new OnlineSession(kind.value, engine.value, next)
    online.onError = (message) => toast.error(message)
    session.value = online
  }
  next.on('room', () => { starting.value = false })
  // 房主解散，或太久没人用：说明原因并回大厅，不再重连
  next.on('closed', (m) => {
    try { localStorage.removeItem(guestKey(room)) } catch { /* 忽略 */ }
    cleanup()
    toast.success(m.message, { duration: 4000 })
    goHome()
  })
  next.on('error', (m) => {
    if (!next.status.fatal) { toast.error(m.message); starting.value = false; return }
    voice.value?.leave()
    if (m.code === 'auth') {
      // 凭证失效或需要密码：回到邀请页重新填写
      try { localStorage.removeItem(guestKey(room)) } catch { /* 忽略 */ }
      next.dispose()
      if (conn.value === next) { hangUp(); endSocial(); session.value?.dispose(); session.value = null; conn.value = null }
      if (password || guest) toast.error(m.message)
    }
  })
}
/** 服务器开着语音才建：没开的服务器不显示入口，也不监听、不转发任何语音消息 */
watch(() => conn.value?.room.info?.voice?.enabled === true, (enabled) => {
  if (!enabled || !conn.value || voice.value) return
  const talk = (voice.value = new VoiceRoom(conn.value))
  talk.onError = (message) => toast.error(message)
  // 晚于互动面板创建：之前屏蔽过的人在语音里也不听
  social.value?.muted.forEach((id) => talk.setBlocked(id, true))
})
function onGuest(token: string) {
  try { localStorage.setItem(guestKey(code.value), token) } catch { /* 不可写时刷新后需重新填昵称 */ }
  connect(code.value, token)
}

async function create(setup: { size: number; password: string; options: object }) {
  creating.value = true
  const own = version
  try {
    const room = await createRoom({ kind: kind.value, size: setup.size, password: setup.password || undefined, options: setup.options })
    if (own !== version) return // 等待期间已经离开，不能再连进去占座位
    connect(room.code, '', setup.password)
    await router.replace({ query: { room: room.code } })
  } catch (e) { toast.error(e instanceof Error ? e.message : '创建失败，请重试') } finally { creating.value = false }
}

let lastSolo: { seats: number; difficulty: Difficulty; hotseat: boolean; options: object } | null = null
async function solo(setup: NonNullable<typeof lastSolo>) {
  lastSolo = setup
  const own = version
  if (!engine.value) { customSolo.value = true; return }
  const names = ['小麦', '阿橘', '团子', '豆包', '芝麻', '年糕', '布丁', '可乐', '汤圆', '麻薯']
  const players: PlayerInfo[] = Array.from({ length: setup.seats }, (_, seat) => {
    const human = setup.hotseat || seat === 0
    return {
      seat, id: `local:${seat}`, kind: human ? 'human' : 'ai', difficulty: setup.difficulty, connected: true, autopilot: false,
      name: human ? (setup.hotseat ? `玩家 ${seat + 1}` : auth.user?.nickname || auth.user?.username || '你') : names[(seat - 1) % names.length]!,
      avatar: human && seat === 0 ? auth.user?.avatar_url ?? null : null,
    }
  })
  try {
    const options = { ...engine.value.engine.defaultOptions, ...setup.options, ...(setup.hotseat ? { hotseat: true } : {}) }
    const ready = engine.value.prepare ? await engine.value.prepare(options, { room: null }) : options
    if (own !== version || !engine.value) return
    session.value?.dispose()
    const local = new LocalSession(kind.value, engine.value, players, ready)
    local.onError = (message) => toast.error(message)
    session.value = local
  } catch (e) { toast.error(e instanceof Error ? e.message : '开局失败，请重试') }
}
async function start() {
  const c = conn.value
  if (!c) return
  starting.value = true
  try {
    const options = { ...engine.value?.engine.defaultOptions, ...c.room.info?.options }
    const ready = engine.value?.prepare ? await engine.value.prepare(options, { room: c.code }) : options
    c.send({ t: 'start', options: ready })
  } catch (e) { starting.value = false; toast.error(e instanceof Error ? e.message : '开局失败，请重试') }
}
function again() {
  if (conn.value) conn.value.send({ t: 'lobby' })
  else if (lastSolo) void solo(lastSolo)
}
const goHome = () => void router.push(auth.isLoggedIn ? '/games' : '/')
function exit() {
  // 和掉线不同：服务端马上让出位置，最后一个人离开时房间随即关闭
  conn.value?.send({ t: 'leave' })
  const online = !!conn.value
  cleanup()
  if (online) goHome()
}
/** 房主解散房间：还有别人在时先确认一次；真正退出等服务端的 closed 消息 */
const dissolving = ref(false)
const company = computed(() => {
  const info = conn.value?.room.info
  return info ? info.seats.filter((s) => s.kind === 'human' && s.connected && s.id !== conn.value!.room.you).length + info.spectators.filter((s) => s.id !== conn.value!.room.you).length : 0
})
function dissolve(sure = false) {
  if (!sure && company.value) { dissolving.value = true; return }
  dissolving.value = false
  if (!conn.value?.send({ t: 'dissolve' })) toast.error('网络已断开，正在重连')
}
const waiting = computed(() => conn.value?.room.info?.status === 'waiting')
</script>

<template>
  <div class="game">
    <div v-if="error" class="center"><EmptyState :icon="Gamepad2" title="进不去这个房间" mood="search" :description="error"><UiButton variant="primary" @click="goHome">返回</UiButton></EmptyState></div>
    <div v-else-if="conn?.status.fatal" class="center"><EmptyState :icon="Gamepad2" title="已离开房间" mood="sleepy" :description="conn.status.error"><UiButton variant="primary" @click="router.go(0)">重新进入</UiButton><UiButton @click="exit">回大厅</UiButton></EmptyState></div>
    <div v-else-if="!module || !view || !meta" class="center"><div class="skeleton load" /></div>
    <GuestJoin v-else-if="preview && !conn" :preview="preview" :meta="meta" @guest="onGuest" @member="connect(code, '', $event)" />
    <component :is="view" v-else-if="isCustom(module) && (customSolo || conn?.room.info)" :conn="conn" :meta="meta" :rules="module.rules" :guide="module.guide" :voice="voice" @exit="exit" />
    <GameTable v-else-if="session?.state && !waiting" :meta="meta" :module="engine!" :view="view" :session="session" :conn="conn" :voice="voice" @again="again" @exit="exit" @dissolve="dissolve" />
    <RoomLobby v-else-if="conn?.room.info" :conn="conn" :meta="meta" :module="module" :starting="starting" :voice="voice" @start="start" @exit="exit" @dissolve="dissolve" />
    <div v-else-if="conn" class="center"><EmptyState :mood="conn.status.phase === 'reconnecting' ? 'mend' : 'happy'" :title="conn.status.phase === 'reconnecting' ? '线断了，方糖正在重新系上' : '正在进入房间…'" /></div>
    <div v-else-if="kind === 'typing'" class="setup-scroll"><TypingArena><GameSetup :meta="meta" :module="module" :creating="creating" @solo="solo" @create="create" @rules="rules = true" /></TypingArena></div>
    <div v-else class="setup-scroll"><GameSetup :key="kind" :meta="meta" :module="module" :creating="creating" @solo="solo" @create="create" @rules="rules = true" /></div>
    <template v-if="social && conn?.room.info && !conn.status.fatal"><InteractionStage :key="conn.code" :social="social" /><RoomSocialDock :social="social" :home="kind === 'nes' ? 0.3 : undefined" /></template>
    <BellPulse v-if="conn?.room.info && !conn.status.fatal" :key="`bell-${conn.code}`" :conn="conn" />
    <RoomClosing v-if="conn?.room.info && !conn.status.fatal" :conn="conn" />
    <BaseDialog :open="dissolving && !!conn" title="解散房间？" @close="dissolving = false">
      <p>房间里还有 {{ company }} 个人，解散后所有人都会离开，这个房间码也不能再用。</p>
      <div class="sure"><UiButton @click="dissolving = false">再等等</UiButton><UiButton variant="danger" @click="dissolve(true)">解散房间</UiButton></div>
    </BaseDialog>
    <RulesDialog v-if="module && meta" :open="rules" :wear="wearOf(meta.id)" :name="meta.name" :rules="module.rules" :guide="module.guide" @close="rules = false" />
  </div>
</template>

<style scoped>
.game { height: 100%; min-height: 0; }
@media (max-height: 500px) and (orientation: landscape) { .game { padding-inline: max(12px, env(safe-area-inset-left)) max(12px, env(safe-area-inset-right)); } }
.center { display: grid; place-items: center; height: 100%; padding: 20px; }
.load { width: min(420px, 80vw); height: 260px; border-radius: 24px; }
.sure { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.setup-scroll { height: 100%; overflow: auto; }
</style>
