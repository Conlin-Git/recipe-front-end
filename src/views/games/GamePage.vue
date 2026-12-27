<script setup lang="ts">
/** 单款游戏的总入口：开局设置 → 等待室 → 对局，单机与联机共用。 */
import { Gamepad2 } from 'lucide-vue-next'
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, provide, ref, shallowRef, toRef, watch, type Component, type ShallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter, type RouteLocationNormalized } from 'vue-router'
import { ApiError } from '../../api/request'
import { createRoom, previewRoom, type RoomPreview } from '../../api/rooms'
import BellPulse from '../../components/games/BellPulse.vue'
import GameSetup from '../../components/games/GameSetup.vue'
import GameTable from '../../components/games/GameTable.vue'
import { fitsTable } from '../../components/games/tableForm'
import GuestJoin from '../../components/games/GuestJoin.vue'
import RoomClosing from '../../components/games/RoomClosing.vue'
import RoomLobby from '../../components/games/RoomLobby.vue'
import RulesDialog from '../../components/games/RulesDialog.vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import { wearOf } from '../../components/mascot/wear'
import EmptyState from '../../components/ui/EmptyState.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { knockRelay } from '../../components/desk/deskLife'
import { tableBell } from '../../composables/useDinnerBell'
import { toast } from '../../composables/useToast'
import { useWakeLock } from '../../composables/useWakeLock'
import { gameById } from '../../games/catalog'
import { awayTable } from '../../games/core/away'
import { lostTable, owner, voiceWasOn } from '../../games/core/comeback'
import { RoomConnection, type RoomInfo } from '../../games/core/connection'
import { attend, clearDesk, desk, endSocial, hangUp, park, takeBack, unattend } from '../../games/core/keeper'
import { lendMic } from '../../games/core/micLoan'
import { normalizeRoomOptions } from '../../games/core/extensions'
import { isCustom, loadGame, type GameModule, type RoomModule } from '../../games/core/registry'
import { dropSolo, findSolo, replaySolo, saveSolo, type Save, type SoloSetup } from '../../games/core/saves'
import { LocalSession, OnlineSession } from '../../games/core/session'
import type { PlayerInfo } from '../../games/core/types'
import { VoiceRoom } from '../../games/core/voice'
import { palName } from '../../games/pals'
import { hasHands } from '../../games/social/handZones'
import { SOCIAL, SocialRoom } from '../../games/social/social'
import { ACTS, TableActs } from '../../games/social/tableActs'
import { brokenGames } from '../../router/prefetch'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import { depart } from '../../utils/depart'
import { playedGame } from '../../utils/lastGame'
import { letterOpened, rememberLetter } from '../../utils/letters'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()
const kind = computed(() => String(route.params.kind))
const code = computed(() => String(route.query.room ?? '').toUpperCase())
const meta = computed(() => gameById(kind.value))
// 桌上的东西都在 games/core/keeper.ts 里保管：暂时离开时这一页收掉，它们还在
const module = toRef(desk, 'module')
const view = toRef(desk, 'view')
const conn = toRef(desk, 'conn')
const session = toRef(desk, 'session')
const voice = toRef(desk, 'voice')
/** 道具、表情、话术：等待室、对局和放映室共用一套；界面和素材进了房间才下载 */
const social = toRef(desk, 'social')
provide(SOCIAL, social as ShallowRef<SocialRoom | null>)
const InteractionStage = defineAsyncComponent(() => import('../../games/social/InteractionStage.vue'))
const RoomSocialDock = defineAsyncComponent(() => import('../../games/social/RoomSocialDock.vue'))
/** 第一次进这个房间入座时，撕一张票根；只是看的，不挡操作 */
const TicketTear = defineAsyncComponent(() => import('../../components/table/TicketTear.vue'))
/** 敲桌子、纸飞机、碰杯：同样跟着房间走 */
const acts = toRef(desk, 'acts')
provide(ACTS, acts as ShallowRef<TableActs | null>)
const RoomMicroActs = defineAsyncComponent(() => import('../../components/games/RoomMicroActs.vue'))
const customSolo = toRef(desk, 'customSolo')
// 真坐下来玩了才算「上次玩的」，只看看开局页、还在等人的都不算
watch(() => (!!session.value && conn.value?.room.info?.status !== 'waiting') || customSolo.value || (!!module.value && isCustom(module.value) && !!conn.value?.room.info), (on) => { if (on && meta.value) playedGame(meta.value.id) })
// 单人练习原来在「生活」里，和联机对战合成一个入口
const TypingArena = defineAsyncComponent(() => import('../life/TypingPage.vue'))
// 保留座位不等于正在看牌桌。路由切走的那一刻就停止收发，不等退场动画结束。
watch(() => {
  const c = conn.value
  return route.name === 'game' && !awayTable.value && c && !c.status.fatal &&
    c.code === code.value && c.room.info?.kind === kind.value ? social.value?.bell ?? null : null
}, (bell) => { tableBell.value = bell }, { immediate: true, flush: 'sync' })
const preview = ref<RoomPreview | null>(null)
const error = ref('')
/** 房间不在了（没人用自动关闭、过期）：说明原因，可以再开一桌同样的 */
const gone = ref('')
/** 开局时空座位会去掉，所以座位数只记最多的时候 */
const note = (room: RoomInfo) => { desk.lastTable = { size: Math.max(desk.lastTable?.size ?? 0, room.seats.length), options: room.options } }
/** 没登录的朋友第一次点开邀请链接：先看到盖着火漆的信封。加载不出来就直接到加入界面 */
const sealed = ref(false)
const SealedInvite = defineAsyncComponent({ loader: () => import('../../components/games/SealedInvite.vue'), onError: (_error, _retry, fail) => { sealed.value = false; fail() } })
function unseal() { rememberLetter(code.value); sealed.value = false }
const creating = ref(false)
const starting = toRef(desk, 'starting')
const redealing = toRef(desk, 'redealing')
const rules = ref(false)
const dissolving = ref(false)
const engine = computed(() => (module.value && !isCustom(module.value) ? (module.value as GameModule) : null))

const guestKey = (room: string) => `afu_guest_${room}`
const readGuest = (room: string) => { try { return localStorage.getItem(guestKey(room)) ?? '' } catch { return '' } }

function cleanup() {
  rules.value = dissolving.value = false
  clearDesk()
  preview.value = null
}
/** 暂时离开后回来的：桌上还是走的时候那样，不用重新进 */
const returned = takeBack(kind.value, code.value)
if (!returned && awayTable.value) clearDesk() // 走到这里说明没有先问过，不能两桌都留着
/** 从小牌点回来的：断掉的语音、存下的单机局直接接上。先取出来，收桌时会清掉 */
let rejoin = desk.rejoin
desk.rejoin = false
/** 坐在哪一桌：换页时路由先变，等到卸载再看就看不出是哪款了 */
let here = { path: route.fullPath, meta: meta.value }
watch(() => route.fullPath, (path) => { if (route.name === 'game') here = { path, meta: meta.value } }, { flush: 'sync' })

let version = 0
watch([kind, code], async ([k, room]) => {
  if (route.name !== 'game') return
  const own = ++version
  if (conn.value && conn.value.code === room) {
    // 同一个房间码只对应一款游戏，不能把另一款的桌面和规则套到旧连接上。
    const actual = conn.value.room.info?.kind
    if (actual && actual !== k) return void router.replace({ path: `/games/${actual}`, query: { room } })
    if (returned) settleIn()
    return
  }
  if (returned && own === 1) { settleIn(); return }
  cleanup()
  error.value = gone.value = ''
  desk.lastTable = null
  lostTable.value = null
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
      desk.lastTable = { size: info.capacity, options: {} }
    }
    if (!(await prepare(own))) return
    if (room && auth.isLoggedIn && !preview.value?.hasPassword) connect(room)
    else if (room && !auth.isLoggedIn && readGuest(room)) connect(room, readGuest(room))
    else if (room && auth.isLoggedIn) connect(room) // 有密码但可能已是成员：先直连，失败再问密码
  } catch (e) {
    if (own !== version) return
    const message = e instanceof ApiError || !brokenGames.has(meta.value!.id) ? (e instanceof Error ? e.message : '加载失败，请重试') : '游戏没有下载下来，检查一下网络再试'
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
/** 坐回来：标题换回这一桌，敲桌子重新传给大家 */
function settleIn() { document.title = session.value?.isMyTurn && !session.value.result ? `轮到你了 · ${meta.value!.name}` : `${meta.value!.name} · 方桌`; const own = acts.value; if (own) knockRelay.value = (x, y) => own.knock(x, y) }
onBeforeUnmount(() => {
  version++
  const { intent } = desk
  if (intent?.kind === 'away' && here.meta && (conn.value || session.value)) park(router, here.path, here.meta, intent.why)
  else cleanup()
  tableBell.value = null
})

function connect(room: string, guest = '', password = '') {
  conn.value?.dispose()
  const next = new RoomConnection(room, () => guest || auth.token, password)
  conn.value = next
  // 会话必须先于首条消息创建：重连时完整局面就在 welcome 里，晚一步订阅就会错过
  session.value?.dispose()
  session.value = null
  hangUp()
  endSocial()
  unattend()
  const wasTalking = voiceWasOn(room)
  offerVoice = wasTalking && !rejoin
  social.value = new SocialRoom(next)
  social.value.onMute = (id, on) => voice.value?.setBlocked(id, on)
  const own = (acts.value = new TableActs(next, social.value.muted))
  knockRelay.value = (x, y) => own.knock(x, y)
  if (engine.value) {
    const online = new OnlineSession(kind.value, engine.value, next)
    online.onError = (message) => toast.error(message)
    session.value = online
    attend(next, online)
  } else attend(next, null)
  // 点「开始」时线正好断了：那条没送到，重新连上只会收到 welcome，要在这里把按钮放开
  let status = ''
  const seen = (now: string, moved: boolean) => {
    starting.value = false
    // 从结算直接又开一局：新局面还没到的这一下别闪回等待室
    if (now !== status) { if (moved) desk.redealing = status === 'finished' && now === 'playing'; status = now }
  }
  next.on('welcome', (m) => { seen(m.room.status, false); note(m.room) })
  next.on('room', (m) => { seen(m.room.status, true); note(m.room) })
  // 房主解散，或太久没人用：说明原因并回大厅，不再重连
  next.on('closed', (m) => {
    try { localStorage.removeItem(guestKey(room)) } catch { /* 忽略 */ }
    const away = !!awayTable.value
    cleanup()
    toast.success(m.message, { duration: 4000 })
    if (!away) goHome() // 人在别的页面，不打断他
  })
  next.on('error', (m) => {
    if (!next.status.fatal) {
      starting.value = false
      // 刚交出房主、座位刚换人时，路上那条替 AI 发的才会被挡下，不是谁点的；对局里自己点的由会话去说
      if (m.code !== 'not_host' && m.code !== 'not_your_seat') toast.error(m.message)
      return
    }
    voice.value?.leave()
    // 人不在这一页，没有地方重新填密码：收桌，说一声
    if (awayTable.value) { cleanup(); toast.error(m.message, { duration: 5000 }); return }
    if (m.code === 'auth') {
      // 凭证失效或需要密码：回到邀请页重新填写
      try { localStorage.removeItem(guestKey(room)) } catch { /* 忽略 */ }
      next.dispose()
      if (conn.value === next) { hangUp(); endSocial(); unattend(); session.value?.dispose(); session.value = null; conn.value = null }
      if (password || guest) toast.error(m.message)
      // 从别的页面回桌的，这一页没有问过房间的样子：补问一次，才有地方重新加入
      const own = version
      if (!preview.value) previewRoom(room).then((info) => {
        if (own === version && code.value === room && !conn.value) preview.value = info
      }, () => {})
    }
  })
}
let offerVoice = false
/** 服务器开着语音才建：没开的服务器不显示入口，也不监听、不转发任何语音消息 */
watch(() => conn.value?.room.info?.voice?.enabled === true, (enabled) => {
  if (!enabled || !conn.value || voice.value) return
  const talk = (voice.value = new VoiceRoom(conn.value))
  talk.onError = (message) => toast.error(message)
  // 晚于互动面板创建：之前屏蔽过的人在语音里也不听
  social.value?.muted.forEach((id) => talk.setBlocked(id, true))
  lendMic.value = () => talk.lend()
  // 刷新前人在语音里：从小牌点回来的直接接上（先只听），刷新这一页的问一声，浏览器要点一下才让出声
  if (rejoin) { rejoin = false; void talk.join() } else if (offerVoice) toast.success('刚才的语音断开了', { silent: true, duration: 8000, action: { label: '接上', run: () => { if (voice.value === talk) void talk.join() } } })
  offerVoice = false
}, { immediate: true })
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
  const own = version, table = desk.lastTable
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
  const rulesOf = (module.value?.options ?? []).filter((f) => table && f.key in table.options).map((f) => [f.key, table!.options[f.key]])
  // 「看得见对面的手」不是规则，没登记在上面；关掉过的要接着关
  if (table?.options.hands === false && hasHands(kind.value)) rulesOf.push(['hands', false])
  await create({ size: table?.size ?? meta.value!.players[1], password: '', options: normalizeRoomOptions(kind.value, Object.fromEntries(rulesOf)) })
}

async function solo(setup: SoloSetup) {
  desk.lastSolo = setup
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
    dropSolo(meta.value!.id)
    sitDown(new LocalSession(kind.value, engine.value, players, ready), setup)
  } catch (e) { toast.error(e instanceof Error ? e.message : '开局失败，请重试') }
}
/** 走一步存一步，刷新、关掉再来都能接着打 */
function sitDown(local: LocalSession, setup: SoloSetup) {
  const id = meta.value!.id, played = engine.value!, who = owner()
  local.onError = (message) => toast.error(message)
  local.onStep = () => saveSolo(id, who, played, setup, local)
  session.value = local
  desk.soloKind = id
}
/** 上次没打完的那一局。开着局的时候不看 */
const saved = shallowRef<Save | null>(null)
watch([module, session], () => { saved.value = !session.value && engine.value && !code.value && meta.value ? findSolo(meta.value.id, owner()) : null }, { immediate: true })
function resume() {
  const save = saved.value, played = engine.value
  if (!save || !played) return
  const found = replaySolo(played, save)
  if (!found) { dropSolo(save.kind); saved.value = null; toast.error('规则更新过，上次那一局接不上了，重新开一局吧'); return }
  desk.lastSolo = save.setup
  sitDown(new LocalSession(kind.value, played, save.replay.players, save.replay.options, found), save.setup)
}
function discard() { if (saved.value) dropSolo(saved.value.kind); saved.value = null }
// 从小牌点回来的，不用再点一次「接着玩」
watch(saved, (save) => { if (save && rejoin) { rejoin = false; resume() } }, { immediate: true, flush: 'post' })
/** size：结算时直接再来一局，跟服务端对一下人数，正好有人走了就不开 */
async function start(size?: number) {
  const c = conn.value
  if (!c || starting.value) return
  starting.value = true
  try {
    const { optionsRev } = c.room.info ?? {}
    const options = { ...engine.value?.engine.defaultOptions, ...c.room.info?.options }
    const ready = engine.value?.prepare ? await engine.value.prepare(options, { room: c.code }) : options
    if (optionsRev !== c.room.info?.optionsRev) throw new Error('房规已变化，请重新确认开局')
    if (!c.send({ t: 'start', options: ready, size, ...(optionsRev != null ? { optionsRev } : {}) })) throw new Error('网络断了，正在重连，连上后再点一次')
  } catch (e) { starting.value = false; toast.error(e instanceof Error ? e.message : '开局失败，请重试') }
}
function toLobby() {
  const room = conn.value?.room.info
  if (room?.status !== 'finished') return
  if (!conn.value?.send({ t: 'lobby', round: room.round })) toast.error('网络断了，正在重连，连上后再点一次')
}
/** 原班人马都在就直接开，不用先回等待室再点一次开始；有人不在，回等待室等他或者换人 */
function again() {
  const c = conn.value, seats = c?.room.info?.seats
  if (!c) { if (desk.lastSolo) void solo(desk.lastSolo) } else if (seats?.length && seats.every((s) => s.kind === 'ai' || (s.kind === 'human' && s.connected))) void start(seats.length)
  else toLobby()
}
/** 等新局面的这一下，顶栏底栏接着藏着，不闪出来；是这里藏的，没等到也要由这里放回来 */
let hid = false
watch([redealing, () => !!session.value?.state], ([on, dealt]) => {
  if (dealt) { redealing.value = hid = false } else if (on) ui.immersive = hid = true
  else if (hid) ui.immersive = hid = false
}, { flush: 'post' })
onBeforeUnmount(() => { if (hid) ui.immersive = false })
const goHome = () => void router.push(auth.isLoggedIn ? '/games' : '/')
function exit() {
  custom.value?.beforeExit?.()
  // 和掉线不同：服务端马上让出位置，最后一个人离开时房间随即关闭
  const online = !!conn.value
  desk.intent = { kind: 'quit' }
  cleanup()
  if (online) goHome()
}

// ---- 掌机、放映室、跳一跳：画面就在这一页里，换页会丢，留不住，离开前先问 ----
const custom = ref<{ busy?: boolean; beforeExit?: () => void } | null>(null)
const parting = ref(false)
let bound = '', steps = 0, sure = false
const position = () => Number(history.state?.position ?? NaN), seat = position()
const guard = (to: RouteLocationNormalized) => {
  if (sure || !custom.value?.busy) return
  bound = to.fullPath
  steps = position() - seat || 0
  parting.value = true
  return false
}
onBeforeRouteLeave(guard)
onBeforeRouteUpdate((to, from) => (to.params.kind === from.params.kind ? undefined : guard(to)))
function tryPart() { bound = ''; if (custom.value?.busy) parting.value = true; else exit() }
function part() {
  parting.value = false
  if (!bound) return exit()
  sure = true
  custom.value?.beforeExit?.()
  if (conn.value) desk.intent = { kind: 'quit' }
  depart(router, bound, steps, () => { sure = false; desk.intent = null }) // 没走成（比如要先登录），下次照样问
}
const beforeUnload = (e: BeforeUnloadEvent) => { if (custom.value?.busy && !sure) e.preventDefault() }
onMounted(() => addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => removeEventListener('beforeunload', beforeUnload))
// 等别人想的时候手机自己锁屏，就掉线了
useWakeLock(() => ui.immersive && !session.value?.result)
/** 房主解散房间：还有别人在时先确认一次；真正退出等服务端的 closed 消息 */
watch(() => conn.value?.isHost, (host) => { if (!host) dissolving.value = false })
const company = computed(() => {
  const info = conn.value?.room.info
  return info ? info.seats.filter((s) => s.kind === 'human' && s.connected && s.id !== conn.value!.room.you).length + info.spectators.filter((s) => s.id !== conn.value!.room.you).length : 0
})
function dissolve(sure = false) {
  if (!conn.value?.isHost || (sure && !dissolving.value)) return
  if (!sure && company.value) { dissolving.value = true; return }
  dissolving.value = false
  if (!conn.value?.send({ t: 'dissolve' })) toast.error('网络已断开，正在重连')
}
const waiting = computed(() => conn.value?.room.info?.status === 'waiting')
</script>

<template>
  <div class="game" :class="{ fitted: session?.state && !waiting && fitsTable(kind) }">
    <div v-if="error" class="center"><EmptyState :icon="Gamepad2" :title="code ? '进不去这个房间' : '这款游戏没有打开'" mood="search" :description="error"><UiButton v-if="meta" variant="primary" @click="router.go(0)">再试一次</UiButton><UiButton :variant="meta ? 'secondary' : 'primary'" @click="goHome">返回</UiButton></EmptyState></div>
    <div v-else-if="scattered && meta" class="center"><EmptyState mood="sleepy" title="这桌已经散了" :description="`${scattered}。没人在的桌子过一阵会自己收起来，旧链接和海报就进不去了。`"><UiButton variant="primary" :loading="creating" @click="reopen">{{ auth.isLoggedIn ? '再开一桌同样的' : '登录后再开一桌同样的' }}</UiButton><UiButton @click="goHome">{{ auth.isLoggedIn ? '回大厅' : '去方桌看看' }}</UiButton></EmptyState></div>
    <div v-else-if="conn?.status.fatal" class="center"><EmptyState :icon="Gamepad2" title="已离开房间" mood="sleepy" :description="conn.status.error"><UiButton variant="primary" @click="router.go(0)">重新进入</UiButton><UiButton @click="exit">回大厅</UiButton></EmptyState></div>
    <!-- 拆信的工夫，游戏在后面下载 -->
    <SealedInvite v-else-if="sealed && preview && meta && !conn && !auth.isLoggedIn" :preview="preview" :meta="meta" @open="unseal" />
    <div v-else-if="!module || !view || !meta" class="center"><div class="skeleton load" /></div>
    <GuestJoin v-else-if="preview && !conn" :preview="preview" :meta="meta" @guest="onGuest" @member="connect(code, '', $event)" />
    <component :is="view" v-else-if="isCustom(module) && (customSolo || conn?.room.info)" ref="custom" :conn="conn" :options="conn ? conn.room.info?.options : desk.lastSolo?.options" :meta="meta" :rules="module.rules" :guide="module.guide" :voice="voice" @exit="tryPart" />
    <GameTable v-else-if="session?.state && !waiting" :meta="meta" :module="engine!" :view="view" :session="session" :conn="conn" :voice="voice" @again="again" @lobby="toLobby" @exit="exit" @dissolve="dissolve" @intend="desk.intent = $event" />
    <div v-else-if="redealing && conn?.room.info && !waiting" class="center"><EmptyState :mood="conn.status.phase === 'open' ? 'happy' : 'mend'" :title="conn.status.phase === 'open' ? '重新发牌…' : '线断了，方糖正在重新系上'"><UiButton size="sm" variant="ghost" @click="exit">离开房间</UiButton></EmptyState></div>
    <RoomLobby v-else-if="conn?.room.info" :conn="conn" :meta="meta" :module="module" :starting="starting" :voice="voice" @start="start()" @exit="exit" @dissolve="dissolve" />
    <div v-else-if="conn" class="center"><EmptyState :mood="conn.status.phase === 'reconnecting' ? 'mend' : 'happy'" :title="conn.status.phase === 'reconnecting' ? '线断了，方糖正在重新系上' : '正在进入房间…'" /></div>
    <div v-else-if="kind === 'typing'" class="setup-scroll"><TypingArena><GameSetup :meta="meta" :module="module" :creating="creating" @solo="solo" @create="create" @rules="rules = true" /></TypingArena></div>
    <div v-else class="setup-scroll"><GameSetup :key="kind" :meta="meta" :module="module" :creating="creating" :saved="saved" @resume="resume" @discard="discard" @solo="solo" @create="create" @rules="rules = true" /></div>
    <template v-if="social && conn?.room.info && !conn.status.fatal"><InteractionStage :key="conn.code" :social="social" /><RoomSocialDock :social="social" :acts="acts" :home="kind === 'nes' ? 0.3 : undefined" /><RoomMicroActs v-if="acts" :key="`acts-${conn.code}`" :acts="acts" /></template>
    <TicketTear v-if="waiting && conn && meta && conn.mySeat !== null && !conn.status.fatal" :key="`tear-${conn.code}`" :kind="meta.id" :code="conn.code" />
    <BellPulse v-if="conn && tableBell" :key="`bell-${conn.code}`" :conn="conn" />
    <RoomClosing v-if="conn?.room.info && !conn.status.fatal" :conn="conn" />
    <BaseDialog :open="dissolving && !!conn" title="解散房间？" @close="dissolving = false">
      <p>房间里还有 {{ company }} 个人，解散后所有人都会离开，这个房间码也不能再用。<template v-if="conn?.room.info?.status === 'playing'">这一局没打完，谁都不计成绩。</template></p>
      <div class="sure"><UiButton @click="dissolving = false">再等等</UiButton><UiButton variant="danger" @click="dissolve(true)">解散房间</UiButton></div>
    </BaseDialog>
    <BaseDialog :open="parting" title="现在离开？" @close="parting = false">
      <p>{{ conn ? '这一桌的画面离开就断了，不能先放着。' : kind === 'jump' ? '现在离开，就按已经跳到的分数记成绩。' : '没存档的进度会丢，要留着就先存个档。' }}</p>
      <div class="sure"><UiButton @click="parting = false">再待会儿</UiButton><UiButton variant="danger" @click="part">离开</UiButton></div>
    </BaseDialog>
    <RulesDialog v-if="module && meta" :open="rules" :wear="wearOf(meta.id)" :name="meta.name" :rules="module.rules" :guide="module.guide" @close="rules = false" />
  </div>
</template>

<style scoped>
.game { height: 100%; min-height: 0; }
@media (max-height: 500px) and (orientation: landscape) { .game:not(.fitted) { padding-inline: max(12px, env(safe-area-inset-left)) max(12px, env(safe-area-inset-right)); } }
.center { display: grid; place-items: center; height: 100%; padding: 20px; }
.load { width: min(420px, 80vw); height: 260px; border-radius: 24px; }
.sure { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 20px; }
.setup-scroll { height: 100%; overflow: auto; }
</style>
