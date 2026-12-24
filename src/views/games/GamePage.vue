<script setup lang="ts">
/** 单款游戏的总入口：开局设置 → 等待室 → 对局，单机与联机共用。 */
import { Gamepad2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onBeforeUnmount, provide, ref, shallowRef, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../../api/request'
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
import { knockRelay } from '../../components/desk/deskLife'
import { bellRoom } from '../../composables/useDinnerBell'
import { toast } from '../../composables/useToast'
import { gameById } from '../../games/catalog'
import { RoomConnection, type RoomInfo } from '../../games/core/connection'
import { isCustom, loadGame, type GameModule, type RoomModule } from '../../games/core/registry'
import { LocalSession, OnlineSession } from '../../games/core/session'
import type { Difficulty, PlayerInfo } from '../../games/core/types'
import { VoiceRoom } from '../../games/core/voice'
import { palName } from '../../games/pals'
import { hasHands } from '../../games/social/handZones'
import { SOCIAL, SocialRoom } from '../../games/social/social'
import { ACTS, TableActs } from '../../games/social/tableActs'
import { brokenGames } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { playedGame } from '../../utils/lastGame'
import { letterOpened, rememberLetter } from '../../utils/letters'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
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
/** 第一次进这个房间入座时，撕一张票根；只是看的，不挡操作 */
const TicketTear = defineAsyncComponent(() => import('../../components/table/TicketTear.vue'))
/** 敲桌子、纸飞机、碰杯：同样跟着房间走 */
const acts = shallowRef<TableActs | null>(null)
provide(ACTS, acts)
const RoomMicroActs = defineAsyncComponent(() => import('../../components/games/RoomMicroActs.vue'))
function endSocial() { knockRelay.value = null; acts.value?.dispose(); acts.value = null; social.value?.dispose(); social.value = null }
const customSolo = ref(false)
// 真坐下来玩了才算「上次玩的」，只看看开局页、还在等人的都不算
watch(() => (!!session.value && conn.value?.room.info?.status !== 'waiting') || customSolo.value || (!!module.value && isCustom(module.value) && !!conn.value?.room.info), (on) => { if (on && meta.value) playedGame(meta.value.id) })
// 单人练习原来在「生活」里，和联机对战合成一个入口
const TypingArena = defineAsyncComponent(() => import('../life/TypingPage.vue'))
// 顶栏的铜铃摇给当前这一桌听
watch(conn, (now) => { bellRoom.value = now })
const preview = ref<RoomPreview | null>(null)
const error = ref('')
/** 房间不在了（没人用自动关闭、过期）：说明原因，可以再开一桌同样的 */
const gone = ref('')
/** 上一次见到的座位数和房规，再开一桌时照旧 */
let lastTable: { size: number; options: Record<string, unknown> } | null = null
/** 开局时空座位会去掉，所以座位数只记最多的时候 */
const note = (room: RoomInfo) => { lastTable = { size: Math.max(lastTable?.size ?? 0, room.seats.length), options: room.options } }
/** 没登录的朋友第一次点开邀请链接：先看到盖着火漆的信封。加载不出来就直接到加入界面 */
const sealed = ref(false)
const SealedInvite = defineAsyncComponent({ loader: () => import('../../components/games/SealedInvite.vue'), onError: (_error, _retry, fail) => { sealed.value = false; fail() } })
function unseal() { rememberLetter(code.value); sealed.value = false }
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
  error.value = gone.value = ''
  lastTable = null
  sealed.value = !!room && !auth.isLoggedIn && !readGuest(room) && !letterOpened(room)
  module.value = view.value = null
  if (!meta.value) { error.value = '没有这款游戏'; return }
  try {
    if (room) {
      const info = await previewRoom(room)
      if (own !== version) return
      // 从大厅输入房间码时不知道游戏类型，这里纠正到正确的游戏
      if (info.kind !== k) return void router.replace({ path: `/games/${info.kind}`, query: { room } })
      preview.value = info
      lastTable = { size: info.capacity, options: {} }
    }
    if (!(await prepare(own))) return
    if (room && auth.isLoggedIn && !preview.value?.hasPassword) connect(room)
    else if (room && !auth.isLoggedIn && readGuest(room)) connect(room, readGuest(room))
    else if (room && auth.isLoggedIn) connect(room) // 有密码但可能已是成员：先直连，失败再问密码
  } catch (e) {
    if (own !== version) return
    const message = e instanceof Error ? e.message : '加载失败，请重试'
    // 在大厅手输的房间码不带游戏类型，多半是输错了，不能当成「散了」去开一桌别的游戏
    if (room && e instanceof ApiError && e.status === 404 && router.options.history.state.back !== '/games') gone.value = message
    else error.value = message
  }
}, { immediate: true })
/** 下载这款游戏的规则和界面；等待期间换了页面就返回 false */
async function prepare(own: number) {
  const id = meta.value!.id
  let loaded: RoomModule, component: Component
  try { loaded = await loadGame(id); component = (await loaded.view()).default } catch (e) { brokenGames.add(id); throw e }
  if (own !== version) return false
  module.value = loaded
  view.value = component
  document.title = `${meta.value!.name} · 方桌`
  return true
}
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
  const own = (acts.value = new TableActs(next, social.value.muted))
  knockRelay.value = (x, y) => own.knock(x, y)
  if (engine.value) {
    const online = new OnlineSession(kind.value, engine.value, next)
    online.onError = (message) => toast.error(message)
    session.value = online
  }
  next.on('welcome', (m) => note(m.room))
  next.on('room', (m) => { starting.value = false; note(m.room) })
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
    gone.value = ''
    await router.replace({ query: { room: room.code } })
  } catch (e) { toast.error(e instanceof Error ? e.message : '创建失败，请重试') } finally { creating.value = false }
}
/** 房间散了：同一款游戏、同样的座位和房规再开一桌。开房要登录，密码不沿用 */
const scattered = computed(() => gone.value || (conn.value?.status.fatal && conn.value.status.gone ? conn.value.status.error : ''))
async function reopen() {
  const own = version, table = lastTable
  if (!auth.isLoggedIn) {
    ui.requireLogin(route.fullPath)
    // 登录好了接着开；没登录就关掉弹窗则作罢
    const stop = watch(() => ui.authOpen, (open) => { if (open) return; stop(); if (auth.isLoggedIn && own === version) void reopen() })
    return
  }
  if (creating.value) return
  creating.value = true
  try { if (!module.value && !(await prepare(own))) return } catch (e) { toast.error(e instanceof Error ? e.message : '加载失败，请重试'); return } finally { creating.value = false }
  // 只带房规：开局时现出的题目、词语也存在选项里，不能带到新的一桌。不知道原来几个座位就开满，开局时空位会自动去掉
  const rulesOf = (engine.value?.options ?? []).filter((f) => table && f.key in table.options).map((f) => [f.key, table!.options[f.key]])
  // 「看得见对面的手」不是规则，没登记在上面；关掉过的要接着关
  if (table?.options.hands === false && hasHands(kind.value)) rulesOf.push(['hands', false])
  await create({ size: table?.size ?? meta.value!.players[1], password: '', options: Object.fromEntries(rulesOf) })
}

let lastSolo: { seats: number; difficulty: Difficulty; hotseat: boolean; options: object } | null = null
async function solo(setup: NonNullable<typeof lastSolo>) {
  lastSolo = setup
  const own = version
  if (!engine.value) { customSolo.value = true; return }
  const players: PlayerInfo[] = Array.from({ length: setup.seats }, (_, seat) => {
    const human = setup.hotseat || seat === 0
    return {
      seat, id: `local:${seat}`, kind: human ? 'human' : 'ai', difficulty: setup.difficulty, connected: true, autopilot: false,
      name: human ? (setup.hotseat ? `玩家 ${seat + 1}` : auth.user?.nickname || auth.user?.username || '你') : palName(seat - 1),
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
    <div v-else-if="scattered && meta" class="center"><EmptyState mood="sleepy" title="这桌已经散了" :description="`${scattered}。没人在的桌子过一阵会自己收起来，旧链接和海报就进不去了。`"><UiButton variant="primary" :loading="creating" @click="reopen">{{ auth.isLoggedIn ? '再开一桌同样的' : '登录后再开一桌同样的' }}</UiButton><UiButton @click="goHome">{{ auth.isLoggedIn ? '回大厅' : '去方桌看看' }}</UiButton></EmptyState></div>
    <div v-else-if="conn?.status.fatal" class="center"><EmptyState :icon="Gamepad2" title="已离开房间" mood="sleepy" :description="conn.status.error"><UiButton variant="primary" @click="router.go(0)">重新进入</UiButton><UiButton @click="exit">回大厅</UiButton></EmptyState></div>
    <!-- 拆信的工夫，游戏在后面下载 -->
    <SealedInvite v-else-if="sealed && preview && meta && !conn && !auth.isLoggedIn" :preview="preview" :meta="meta" @open="unseal" />
    <div v-else-if="!module || !view || !meta" class="center"><div class="skeleton load" /></div>
    <GuestJoin v-else-if="preview && !conn" :preview="preview" :meta="meta" @guest="onGuest" @member="connect(code, '', $event)" />
    <component :is="view" v-else-if="isCustom(module) && (customSolo || conn?.room.info)" :conn="conn" :meta="meta" :rules="module.rules" :guide="module.guide" :voice="voice" @exit="exit" />
    <GameTable v-else-if="session?.state && !waiting" :meta="meta" :module="engine!" :view="view" :session="session" :conn="conn" :voice="voice" @again="again" @exit="exit" @dissolve="dissolve" />
    <RoomLobby v-else-if="conn?.room.info" :conn="conn" :meta="meta" :module="module" :starting="starting" :voice="voice" @start="start" @exit="exit" @dissolve="dissolve" />
    <div v-else-if="conn" class="center"><EmptyState :mood="conn.status.phase === 'reconnecting' ? 'mend' : 'happy'" :title="conn.status.phase === 'reconnecting' ? '线断了，方糖正在重新系上' : '正在进入房间…'" /></div>
    <div v-else-if="kind === 'typing'" class="setup-scroll"><TypingArena><GameSetup :meta="meta" :module="module" :creating="creating" @solo="solo" @create="create" @rules="rules = true" /></TypingArena></div>
    <div v-else class="setup-scroll"><GameSetup :key="kind" :meta="meta" :module="module" :creating="creating" @solo="solo" @create="create" @rules="rules = true" /></div>
    <template v-if="social && conn?.room.info && !conn.status.fatal"><InteractionStage :key="conn.code" :social="social" /><RoomSocialDock :social="social" :acts="acts" :home="kind === 'nes' ? 0.3 : undefined" /><RoomMicroActs v-if="acts" :key="`acts-${conn.code}`" :acts="acts" /></template>
    <TicketTear v-if="waiting && conn && meta && conn.mySeat !== null && !conn.status.fatal" :key="`tear-${conn.code}`" :kind="meta.id" :code="conn.code" />
    <BellPulse v-if="conn?.room.info && !conn.status.fatal" :key="`bell-${conn.code}`" :conn="conn" />
    <RoomClosing v-if="conn?.room.info && !conn.status.fatal" :conn="conn" />
    <BaseDialog :open="dissolving && !!conn" title="解散房间？" @close="dissolving = false">
      <p>房间里还有 {{ company }} 个人，解散后所有人都会离开，这个房间码也不能再用。<template v-if="conn?.room.info?.status === 'playing'">这一局没打完，谁都不计成绩。</template></p>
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
