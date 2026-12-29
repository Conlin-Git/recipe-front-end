<script setup lang="ts">
/**
 * 对局外壳：桌沿、聊天、规则、托管、结算与复盘。具体棋盘由各游戏的 View 渲染在中间，对局中站点顶栏不画。
 * 电脑右侧常驻玩家与聊天，按钮在它最上面一行；手机竖屏只有一条桌沿，横屏挪到左边，把高度让给棋盘。
 */
import { BookImage, Camera, ChevronLeft, Crown, Eye, Music, PanelRightClose, Pause, Play, RotateCcw, SkipBack, SkipForward, Smartphone, Trophy, X } from 'lucide-vue-next'
import { computed, defineAsyncComponent, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter, type RouteLocationNormalized } from 'vue-router'
import { getRoomLog } from '../../api/rooms'
import { useLongPress } from '../../composables/useLongPress'
import { useStanding } from '../../composables/useStanding'
import { toast } from '../../composables/useToast'
import { celebrate } from '../../design-system/motion'
import { confettiRain } from '../../design-system/comicPop'
import { feast, season } from '../../design-system/season'
import { clothOf } from '../../design-system/seasonCloth'
import { play, vibrate } from '../../design-system/sound'
import type { GameMeta } from '../../games/catalog'
import type { AwayWhy } from '../../games/core/away'
import type { RoomConnection } from '../../games/core/connection'
import { desk, nudge } from '../../games/core/keeper'
import type { Explained, GameModule } from '../../games/core/registry'
import { LocalSession, ReplaySession, type OnlineSession, type ReplayData } from '../../games/core/session'
import type { PlayerInfo } from '../../games/core/types'
import type { VoiceRoom } from '../../games/core/voice'
import { anchorOf } from '../../games/social/anchor'
import { usePalTalk } from '../../games/palTalk'
import { palOf } from '../../games/pals'
import { handsOn, hasHands, ownTurnOnly } from '../../games/social/handZones'
import { SOCIAL } from '../../games/social/social'
import { ACTS } from '../../games/social/tableActs'
import { useAuthStore } from '../../stores/auth'
import { useUiStore } from '../../stores/ui'
import type { Stamped } from '../../utils/cinnabar'
import { depart } from '../../utils/depart'
import { satDown } from '../../utils/deskTally'
import { copyText, inviteLines, inviteLink, inviteOf, inviteText, sharePanel } from '../../utils/share'
import { award } from '../../utils/trophies'
import BaseDialog from '../common/BaseDialog.vue'
import { extensionNotes } from '../../games/core/extensions'
import { lazyDesk } from '../desk/lazy'
import MascotFigure from '../mascot/MascotFigure.vue'
import { wearOf } from '../mascot/wear'
import { SPACES } from '../shell/spaces'
import UiButton from '../ui/UiButton.vue'
import UiSelect from '../ui/UiSelect.vue'
import HandIcon from '../ui/HandIcon.vue'
import '../ui/handIconsMore'
import { peelAll } from '../../games/shared/PeelCard'
import ChatPanel from './ChatPanel.vue'
import ChatPeek from './ChatPeek.vue'
import EdgeActs from './EdgeActs.vue'
import GameLeaderboard from './GameLeaderboard.vue'
import HintOverlay from './HintOverlay.vue'
import LeaveSheet from './LeaveSheet.vue'
import OnboardingTour from './OnboardingTour.vue'
import PalBubble from './PalBubble.vue'
import PlayerFace from './PlayerFace.vue'
import PlayerStrip from './PlayerStrip.vue'
import RecapCard from './RecapCard.vue'
import RulesDialog from './RulesDialog.vue'
import TableEdge from './TableEdge.vue'
import { fitsTable, slim, useRosterSpace, useTableForm } from './tableForm'
import { vTableBubble } from './tableBubbles'
import TableMore from './TableMore.vue'
import TipLayer from './TipLayer.vue'

// 点了才下载：网站更新以后旧页面取不到，要说一声，不能点了没反应
const PolaroidRecap = lazyDesk('拍立得', () => import('./PolaroidRecap.vue'), () => { polaroid.value = false })
const TapeRecap = lazyDesk('这一局的曲子', () => import('./TapeRecap.vue'), () => { tape.value = false })
const FlipBook = lazyDesk('翻页书', () => import('./FlipBook.vue'), () => { album.value = false })
const TableFlip = lazyDesk('掀桌', () => import('./TableFlip.vue'), () => { flipping.value = false })
const HandsLayer = defineAsyncComponent(() => import('../../games/social/HandsLayer.vue'))
const CinnabarStamp = defineAsyncComponent(() => import('../desk/CinnabarStamp.vue'))

const props = defineProps<{ meta: GameMeta; module: GameModule; view: Component; session: LocalSession | OnlineSession; conn: RoomConnection | null; voice?: VoiceRoom | null }>()
const emit = defineEmits<{ again: []; /** 回等待室，换人、换房规 */ lobby: []; exit: []; dissolve: [sure?: boolean]; /** 离开面板里选好了，等页面真的换走时照办；没走成就收回 */ intend: [intent: { kind: 'away'; why: AwayWhy } | { kind: 'quit' } | null] }>()
const ui = useUiStore()
const router = useRouter()
const rules = ref(false)
/** 全站排行榜要登录才能看，游客不显示入口 */
const auth = useAuthStore()
const hasBoard = computed(() => auth.isLoggedIn && props.meta.board !== 'none')
const board = ref(false)
const standing = useStanding(() => ({ meta: props.meta, session: props.session, realtime: !!props.module.realtime }))
const chat = ref(false)
/** 三种摆法，见 tableForm.ts。电脑上收起侧栏时，桌沿竖着站到右边 */
const fit = computed(() => fitsTable(props.meta.id))
const form = useTableForm()
const rosterSpace = useRosterSpace()
const sidebar = computed(() => form.value === 'side' && rosterSpace.value && !slim.side)
const more = ref(false), people = ref(false)
const tools = ref<InstanceType<typeof EdgeActs> | null>(null)
const showResult = ref(false)
const manage = ref<PlayerInfo | null>(null)
/** 点别人的头像：弹出互动转盘；房主在转盘里点「管理」再打开原来的管理弹窗 */
const social = inject(SOCIAL, null)
function pick(p: PlayerInfo, el: HTMLElement) { people.value = false; social?.value?.openRing(p.id, el) }
function call(p: PlayerInfo) { if (nudge(p.id)) { play('bell'); vibrate(12); toast.success(`喊了${p.name}一声`, { silent: true }) } else toast.error('刚喊过，等他一会儿') }
watch(() => social?.value?.state.managing, (id) => {
  if (!id) return
  manage.value = props.session.players.find((p) => p.id === id) ?? null
  if (social?.value) social.value.state.managing = null
})
const unread = ref(0)
const replay = shallowRef<ReplaySession | null>(null)
/** 换了一局就换一个编号，让界面重新装上：不然「再来一局」以后它还听着上一局，动画和音效全没了 */
const table = ref(0)
watch(() => props.session, () => { table.value++ }, { flush: 'sync' })
const current = computed(() => replay.value ?? props.session)
// 麻将手机横桌的四个座位由牌桌自己画，沿用横排工具和向下弹出的聊天气泡。
const panorama = computed(() => props.meta.id === 'mahjong' && form.value === 'rail' && !replay.value)
const edgeForm = computed(() => panorama.value ? 'bar' : form.value)
/** 大棋盘在手机竖屏下提示横过来看：浮在棋盘上，几秒自己收，只出现这一次。横屏时由样式隐藏 */
const TIP_KEY = 'afu_tip_landscape'
const rotateTip = ref(!!props.meta.wide && !seenTip())
function seenTip() { try { return localStorage.getItem(TIP_KEY) === '1' } catch { return false } }
function closeTip() { rotateTip.value = false }
let tipTimer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  if (!rotateTip.value || !matchMedia('(max-width: 767px) and (orientation: portrait)').matches) return
  try { localStorage.setItem(TIP_KEY, '1') } catch { /* 不可写时下次再提示 */ }
  tipTimer = setTimeout(closeTip, 7000)
})
onBeforeUnmount(() => clearTimeout(tipTimer))

const scores = computed(() => {
  const { score } = props.module.engine
  const state = current.value.state
  return score && state ? Object.fromEntries(current.value.players.map((p) => [p.seat, score(state, p.seat)])) : undefined
})
/** AI 牌友插的话 */
/** 牌友的脸和收尾那句话用的结果：身份、底牌还在一张张翻的时候先不给，临弹结算才揭晓 */
const unveiled = shallowRef(props.session.result)
const said = usePalTalk(() => props.meta.id, () => props.session, () => { const { score } = props.module.engine, state = props.session.state; return score && state ? Object.fromEntries(props.session.players.map((p) => [p.seat, score(state, p.seat)])) : undefined }, () => unveiled.value)
/** 正在说话的人，头像外圈亮声波 */
const speaking = computed(() => {
  const v = props.voice
  return v ? new Set([...[...v.peers.values()].filter((p) => p.speaking).map((p) => p.id), ...(v.state.speaking ? [props.conn?.room.you ?? ''] : [])]) : undefined
})
const winners = computed(() => props.session.result?.winners ?? [])
const tied = computed(() => !props.session.result?.cooperative && props.session.players.length > 1 && winners.value.length === props.session.players.length)
const won = computed(() => !tied.value && props.session.mySeat !== null && winners.value.includes(props.session.mySeat))
const ranking = computed(() => {
  const result = props.session.result
  if (!result) return []
  return [...props.session.players].map((p) => ({ ...p, score: result.scores?.[p.seat], win: !tied.value && result.winners.includes(p.seat) }))
    .sort((a, b) => Number(b.win) - Number(a.win) || (b.score ?? 0) - (a.score ?? 0))
})
const headline = computed(() => {
  if (props.session.result?.unranked) return '本局不计胜负'
  if (props.session.result?.cooperative) return winners.value.length ? '合作成功' : '挑战失败'
  if (!winners.value.length) return '这一局结束了'
  if (tied.value) return '平局'
  if (won.value) return '你赢了'
  return `${winners.value.map((s) => props.session.players[s]?.name).join('、')}获胜`
})
/** 坐下来开了一局：桌底记着最晚一次是几点。回来看结果、复盘都不算 */
watch(() => props.session, (session) => { if (!session.result) satDown() }, { immediate: true })
/** 联机赢下来的一局，盖一枚印；打平时引擎把全桌都算赢家，不算。同一局只留一枚，刷新回来还是那枚 */
const winRef = computed(() => (props.conn && won.value && (props.session.result?.cooperative || winners.value.length < props.session.players.length) ? `${props.conn.code}:${props.conn.room.info?.round ?? 0}` : ''))
const winStamp = shallowRef<Stamped | null>(null)
watch(winRef, async (own) => {
  winStamp.value = null
  if (!own) return
  const kept = await import('../../utils/cinnabar').then((m) => m.stampOn('win', own), () => null)
  if (own === winRef.value) winStamp.value ??= kept
}, { immediate: true })
/** 散场前碰一杯：同桌有第二个人也举杯才碰得上，桌上没有别的真人就和方糖碰 */
const acts = inject(ACTS, null)
const toastWord = computed(() => { const s = acts?.value?.state; return s?.toasted ? '已碰杯' : s?.raised ? '等人来碰' : s?.calling ? `和${s.calling}碰杯` : '碰杯' })
/** 举过杯按钮就点不了了，焦点先交回弹窗，不然 Esc 关不掉 */
function cheer(e: Event) { (e.currentTarget as HTMLElement | null)?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true }); play('ceramic', 1); vibrate(10); if (!acts?.value?.cheer()) toast.error('网络断了，杯子没递过去') }
const watching = computed(() => props.session.mode === 'online' && props.session.mySeat === null)
const myPlayer = computed(() => props.session.players.find((p) => p.seat === props.session.mySeat))

/** 终局演出放完再弹结算；这期间离开就不弹也不响 */
let finale: ReturnType<typeof setTimeout> | undefined, reveal: ReturnType<typeof setTimeout> | undefined
watch(() => props.session.result, (result, old) => {
  if (!result || old) return
  // 平局时引擎把全桌都算赢家，不算赢；同屏多人分不清是谁赢的，也不算
  if (won.value && (props.session.result?.cooperative || props.session.players.length === 1 || winners.value.length < props.session.players.length) && (props.conn || props.session.players.filter((p) => p.kind === 'human').length === 1)) award(props.meta.id, props.module.outro ?? 900)
  const outro = props.module.outro ?? 900
  if (outro <= 1500) unveiled.value = result; else reveal = setTimeout(() => { unveiled.value = result }, outro - 600)
  finale = setTimeout(() => {
    showResult.value = true
    if (result.unranked) return
    if (tied.value) { play('success'); return }
    if (won.value || (props.session.mode === 'local' && winners.value.some((s) => props.session.players[s]?.kind === 'human'))) { play('win'); void celebrate(); if (won.value) confettiRain(season.value === 'spring' ? ['#ffb8ce', '#ffd1e0', '#e66487'] : undefined) } else play('lose')
  }, props.module.outro ?? 900)
}, { immediate: true })
watch(() => props.session.result, (result) => { if (!result) { clearTimeout(finale); clearTimeout(reveal); unveiled.value = null; showResult.value = false; replay.value = null; polaroid.value = tape.value = album.value = flipping.value = false } })
/** 破纪录：盖一枚朱砂印，带一声闷响和轻微震动 */
watch(() => standing.value?.fresh && showResult.value, (now) => { if (now) { play('stamp'); vibrate([30, 40, 18]) } })
const polaroid = ref(false)
/** 一局一曲 */
const tape = ref(false)
/** 翻页书：最后十步做成小册子 */
const album = ref(false)
/** 掀桌：只有对局结束后、这台设备上有人输了才行。长按「再来一局」或点「掀桌」，短按照旧是再来一局 */
const flipping = ref(false)
const canFlip = computed(() => {
  const { session } = props
  if (!session.result || replay.value || !winners.value.length || tied.value) return false
  return session.mode === 'online' ? session.mySeat !== null && !won.value : session.players.some((p) => p.kind === 'human' && !winners.value.includes(p.seat))
})
function flip() {
  if (!canFlip.value || flipping.value) return
  flipping.value = true
  // 同桌的人只看到头像上冒一句话，不在他们屏幕上放
  social?.value?.send('emote', 'flip-table')
}
const { holding, on: hold, click: tapped } = useLongPress(flip, () => canFlip.value && !flipping.value)
const recap = computed(() => ranking.value.map((p) => ({ name: p.name, score: p.score, win: p.win, me: p.seat === props.session.mySeat })))
// 轮到自己时轻提示一声，切到后台时在标题上标出来
watch(() => props.session.isMyTurn, (mine) => {
  if (mine) play('notify')
  document.title = mine ? `轮到你了 · ${props.meta.name}` : `${props.meta.name} · 方桌`
})
// 自己说的（包括从悬浮坞喊的话术）不算未读
watch(() => props.conn?.chat.at(-1)?.id, (id) => { if (id && !chat.value && !sidebar.value && props.conn?.chat.at(-1)?.from !== props.conn?.room.you) unread.value++ })
watch([chat, sidebar], () => { if (chat.value || sidebar.value) unread.value = 0 })
/** 回桌小牌先下载好：等到离开那一刻再下，正赶上网站更新就出不来了，人离了桌、麦还开着却没有地方看 */
onMounted(() => { tokenTimer = setTimeout(() => void import('./ReturnToken.vue').catch(() => {}), 3000) })
let tokenTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(tokenTimer))

/** 这一局的完整日志，复盘和「听听这一局」共用 */
async function gameLog(): Promise<ReplayData> {
  if (props.session instanceof LocalSession) return props.session.replay
  const data = await getRoomLog(props.conn!.code, props.conn!.credential)
  const log = data.log.filter((e) => e.seat !== null).map((e) => ({ seat: e.seat!, action: e.action, rand: e.rand, now: e.now }))
  // 有的游戏按座位是真人还是 AI 决定流程。中途请出过人的，得用开局时的座位才对得上
  const players = data.start?.length === props.session.players.length ? props.session.players.map((p, i) => ({ ...p, kind: data.start![i]!.kind })) : props.session.players
  return { players, seed: data.seed, options: data.options, startedAt: data.startedAt ?? log[0]?.now ?? 0, log }
}
// 日志下载期间可能已经关掉结算、离桌或者开了下一局。
let replayRequest = 0
watch(showResult, (open) => { if (!open) replayRequest++ }, { flush: 'sync' })
async function startReplay() {
  if (!showResult.value) return
  const request = ++replayRequest, session = props.session, round = props.conn?.room.info?.round
  const current = () => request === replayRequest && session === props.session && !!session.result && round === props.conn?.room.info?.round
  try {
    const log = await gameLog()
    if (!current()) return
    replay.value = new ReplaySession(props.module, log)
    showResult.value = false
  } catch (e) { if (current()) toast.error(e instanceof Error ? e.message : '复盘加载失败') }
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
// 切后台停在当前步，回来按原速接着看。开新局也会直接清掉 replay。
watch(replay, (active, _, onCleanup) => {
  if (!active) return
  function resume() {
    clearInterval(timer)
    if (!document.hidden && playing.value) timer = setInterval(tickReplay, 700 / speed.value)
  }
  document.addEventListener('visibilitychange', resume)
  onCleanup(() => {
    document.removeEventListener('visibilitychange', resume)
    clearInterval(timer)
    playing.value = false
  })
})
/** 对局中有人想来看：发邀请。链接进来先观战，下一局坐下 */
async function invite() {
  const info = props.conn?.room.info
  if (!info) return
  const own = inviteOf(info, props.meta)
  if (await sharePanel({ title: `来玩${props.meta.name}`, text: inviteLines(own), url: inviteLink(own) })) return
  if (await copyText(inviteText(own))) { play('pop'); toast.success('邀请已复制，去发给朋友吧', { silent: true }) } else toast.error('复制失败，回等待室可以长按链接复制')
}
const nameOf = (seat: number) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`
const fill = (text: string) => text.replace(/@(\d+)/g, (_, seat: string) => nameOf(Number(seat)))
/** 解说只是锦上添花，任何异常都退回通用文案，不影响对局和复盘 */
function explain(state: unknown, seat: number, action: unknown, viewer?: number): Explained | null {
  try {
    const e = props.module.explain?.(state, seat, action, viewer)
    return e ? { ...e, text: fill(e.text), why: e.why ? fill(e.why) : undefined } : null
  } catch (error) { console.warn('[explain]', error); return null }
}
const narration = computed(() => {
  const r = replay.value
  if (!r) return ''
  if (!r.entry) return '开局'
  const before = r.states[r.index - 1], { engine } = props.module, { seat } = r
  // 选了某人的视角：别人走的那几步，只说他当时看得到的
  const text = seat !== null && seat !== r.entry.seat && engine.view ? explain(engine.view(before, seat), r.entry.seat, r.entry.action, seat)?.text : explain(before, r.entry.seat, r.entry.action)?.text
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
  peelAll()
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
/** 看得见对面的手：联机、这款游戏有公共区域、房规没关掉。没轮到单独一个人行动时（一起选、一起弃牌）谁的手都不发 */
const handsLive = computed(() => !!props.conn && hasHands(props.meta.id) && handsOn(props.conn.room.info?.options) && !props.session.result && !replay.value)
const handsOut = computed(() => props.session.mySeat !== null && props.session.active.length === 1 && !alone.value && (props.session.isMyTurn || !ownTurnOnly(props.meta.id)))
/** 这一手从什么时候开始想的 */
const turnAt = ref(Date.now())
/** 方糖看向正在行动的人，别人优先 */
const watched = shallowRef<HTMLElement | null>(null)
watch(() => current.value.active.join(), () => { turnAt.value = Date.now() })
watch(() => current.value.active.join(), () => nextTick(() => {
  const { active, players, mySeat } = current.value, seat = active.find((s) => s !== mySeat) ?? active[0]
  watched.value = seat === undefined ? null : anchorOf(players.find((p) => p.seat === seat)?.id ?? null)
}), { immediate: true })
/** 单机桌游自己动过手、还没打完：分数还没出来，走了就什么都没有。方块自己会按已经拿到的分记 */
// 走过的每一步不是响应式的：跟着局面重新算，不然一开局算出的「没动过」会一直留着
const wasted = computed(() => !!props.session.state && !props.conn && !props.module.realtime && !props.session.result && !replay.value && props.session instanceof LocalSession && props.session.replay.log.some((step) => props.session.players.some((p) => p.seat === step.seat && p.kind === 'human')))
/** 对 AI 的分数局才会上榜；同屏多人和只比胜场的本来就不记 */
const counts = computed(() => props.meta.board === undefined && props.session.players.filter((p) => p.kind === 'human').length === 1)
/** 走了会丢东西：联机的座位和语音，单机打到一半的这一局。被移出房间、房间散了就不拦 */
const attached = computed(() => (props.conn ? !props.conn.status.fatal : wasted.value))
/** 能不能先放着。方块没有代打，离开就是认输 */
const canStay = computed(() => attached.value && !props.module.realtime && !props.module.attended)
const talking = computed(() => props.voice?.state.phase === 'on')
// 返回手势、快速跳转、「更多」里去别处都会离开这一页，先问一句；选好了再去他原来想去的地方
// 历史里的位置：按返回时浏览器已经先退过去了，和坐下时的差几步就是退了几步
let bound = '', steps = 0, sureToLeave = false
let departure: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(departure))
const position = () => Number(history.state?.position ?? NaN)
const here = position()
/** 想去的地方叫什么；去的是另一桌时两桌不能都留着 */
const heading = ref(''), entangled = ref(false), hinted = ref<AwayWhy>('')
const guard = (to: RouteLocationNormalized) => {
  clearTimeout(departure)
  // 刚收完桌、正要回大厅时，这里还拿着旧的连接：不拦
  if (sureToLeave || !attached.value || (props.conn && desk.conn !== props.conn)) return
  bound = to.fullPath
  steps = position() - here || 0
  entangled.value = to.name === 'game' || to.params.kind !== undefined
  heading.value = to.path === '/me' ? '我的' : to.path === '/' ? '' : SPACES.find((s) => s.to === to.path)?.label ?? ''
  hinted.value = to.path === '/kitchen' || to.path.startsWith('/recipe/') ? 'recipe' : ''
  // 等这一次被拦下的跳转收完尾再走；按返回的，浏览器还要先退回原处
  if (desk.noAsk && canStay.value && !entangled.value) { departure = setTimeout(() => goAway({ kind: 'away', why: hinted.value }), steps ? 60 : 0); return false }
  leaving.value = true
  return false
}
onBeforeRouteLeave(guard)
onBeforeRouteUpdate((to, from) => {
  if (to.params.kind !== from.params.kind) return guard(to)
  const room = String(to.query.room ?? '').toUpperCase(), own = props.conn?.code ?? ''
  if (room === own || (props.conn && desk.conn !== props.conn)) return
  // 从快速跳转点了同一款游戏，没写房间码：人已经在这一桌，不动
  return room ? guard(to) : false
})
watch(leaving, (open) => { if (!open) bound = '' }, { flush: 'post' })
/** 带着选好的打算走。从桌沿点的离开没有目的地，暂时离开就回客厅。没走成就留在原地，下次照样要问 */
function goAway(intent: { kind: 'away'; why: AwayWhy } | { kind: 'quit' }) {
  const to = bound || '/', back = bound ? steps : 0
  sureToLeave = true
  emit('intend', intent)
  leaving.value = false
  depart(router, to, back, () => { sureToLeave = false; emit('intend', null) })
}
function stepAway(why: AwayWhy, quiet: boolean) { if (quiet) desk.noAsk = true; goAway({ kind: 'away', why }) }
function leaveNow() { if (bound) goAway({ kind: 'quit' }); else emit('exit') }
// 刷新、关页面只能用浏览器自带的提示；iPhone 上不会出现
const beforeUnload = (e: BeforeUnloadEvent) => { if ((props.conn ? attached.value && !props.session.result && !watching.value : wasted.value) && !sureToLeave) e.preventDefault() }
onMounted(() => addEventListener('beforeunload', beforeUnload))
onBeforeUnmount(() => removeEventListener('beforeunload', beforeUnload))
/** 不玩了会怎样 */
const cost = computed(() => {
  if (!props.conn) return props.module.realtime?.leaveSolo ?? `收桌，进度不留${counts.value ? '，没打完的这一局不计成绩' : ''}。`
  if (props.module.realtime) return props.module.realtime.leave
  if (watching.value || props.session.result) return talking.value ? '语音挂断，用同一个链接可以随时回来。' : '用同一个链接可以随时回来。'
  return alone.value ? '房间里没有别人了，离开后 1 分钟内没人回来就会关闭，这一局不计成绩。' : `你的座位会由 AI 接着打${talking.value ? '，语音挂断' : ''}。用同一个链接可以随时回来。`
})
const tryExit = () => {
  if (props.session.result || replay.value || watching.value) return emit('exit')
  heading.value = hinted.value = ''
  entangled.value = false
  if (desk.noAsk && canStay.value) goAway({ kind: 'away', why: '' }); else leaving.value = true
}

/** 桌沿和侧栏里的按钮、玩家列表，两处摆法用的是同一份数据 */
const extensionLines = computed(() => extensionNotes(props.meta.id, props.session instanceof LocalSession
  ? props.session.replay.options : props.session.roomOptions))
const acting = computed(() => ({
  // 悬浮桌沿右侧最多四个入口（含名册）。扩展说明仍在「更多 → 规则」里。
  extensions: panorama.value ? undefined : extensionLines.value,
  undo: !!local.value && !!props.module.undo && !props.session.result, canUndo: !!local.value?.canUndo, hint: canHint.value, hinting: !!hint.value, pondering: pondering.value, myTurn: props.session.isMyTurn,
  voice: props.voice, chat: !!props.conn && !sidebar.value, unread: unread.value,
}))
const roster = computed(() => ({
  players: current.value.players, active: current.value.active, me: props.session.mySeat, scores: scores.value, thinking: props.session.thinking, speaking: speaking.value, result: replay.value ? null : unveiled.value, said: replay.value ? null : said.value,
  canPick: !!props.conn && !replay.value, clock: props.conn?.clockOffset ?? 0, canNudge: !!props.conn && !replay.value && !props.session.result, turnAt: turnAt.value, busy: current.value.state ? props.module.busy?.(current.value.state) : undefined,
}))
/** 四季桌布：桌边绣一圈当季花边。手机上棋盘几乎贴边，绣了也只露出半截，就不画 */
const cloth = shallowRef<Record<string, string>>()
const roomy = matchMedia('(min-width: 768px) and (min-height: 560px)'), spread = () => { cloth.value = roomy.matches ? clothOf(feast.value ? 'eve' : season.value) : undefined }
watch([season, feast], spread, { immediate: true })
// 开局时窗口小、后来拉大了，也铺上
roomy.addEventListener('change', spread)
onBeforeUnmount(() => roomy.removeEventListener('change', spread))
onMounted(() => { ui.immersive = true })
onBeforeUnmount(() => { replayRequest++; ui.immersive = false; clearInterval(timer); clearTimeout(finale); clearTimeout(reveal) })
</script>

<template>
  <div class="table" :class="[`at-${edgeForm}`, { fit, sidebar, panorama }]" :style="{ '--hue': meta.hue }">
    <TableEdge v-if="!sidebar" :form="edgeForm" :floating="panorama" :slim="!panorama && form !== 'side' && slim.edge" :players="current.players" :active="current.active" :me="session.mySeat" :scores="scores" :speaking="speaking" :result="replay ? null : unveiled" :said="replay ? null : said" :mine="session.isMyTurn && !replay" :clock="conn?.clockOffset" @out="tryExit" @people="people = true">
      <EdgeActs ref="tools" v-bind="acting" @rules="rules = true" @undo="undo" @hint="askHint" @chat="chat = true" @more="more = true" />
    </TableEdge>

    <div class="body">
      <div ref="stage" class="stage" :data-table-stage="fit ? meta.id : undefined" :class="{ replaying: !!replay }" :style="cloth">
        <p v-if="rotateTip" class="rotate"><Smartphone :size="15" /><span>横屏游玩视野更佳</span><button type="button" aria-label="知道了" @click="closeTip"><X :size="15" /></button></p>
        <p v-if="conn && conn.status.phase === 'reconnecting'" class="banner mending"><MascotFigure :size="30" mood="mend" plain />线断了，方糖正在重新系上…</p>
        <p v-else-if="watching && !session.result" class="banner calm">你在观战</p>
        <button v-else-if="myPlayer?.autopilot" class="banner calm" type="button" @click="act({ t: 'seat', op: 'autopilot', seat: myPlayer.seat, on: false })">AI 正在替你打，点这里收回</button>
        <!-- 结束后保留棋盘，方便回看最后局面 -->
        <component :is="view" v-if="current.state" :key="replay ? `replay-${replay.seat}` : `live-${conn?.room.info?.round ?? 0}-${session.epoch}-${table}`" :session="current" :conn="conn" />
        <RecapCard v-if="desk.recap" :recap="desk.recap" @close="desk.recap = null" />
        <HandsLayer v-if="handsLive && stage" :conn="conn!" :kind="meta.id" :root="stage" :sending="handsOut" :muted="social?.muted" />
        <div v-if="replay" class="replay card">
          <div class="talk"><p aria-live="polite">{{ narration }}</p>
            <span v-if="module.secrets" class="eye"><Eye :size="15" /><UiSelect :model-value="replay.seat ?? -1" shape="mini" label="复盘视角" :options="[{ value: -1, label: '全明牌' }, ...replay.players.map((p) => ({ value: p.seat, label: `${p.name}的视角` }))]" @update:model-value="replay.seat = $event < 0 ? null : $event" /></span></div>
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
      <aside v-if="sidebar" class="side">
        <div class="tools">
          <button class="out" type="button" aria-label="离开对局" @click="tryExit"><ChevronLeft :size="19" />离开</button>
          <EdgeActs ref="tools" v-bind="acting" full @undo="undo" @hint="askHint" @rules="rules = true" @chat="chat = true" @more="more = true" />
          <button class="icon-button" type="button" aria-label="收起侧栏" title="收起侧栏" @click="slim.side = true"><PanelRightClose :size="19" /></button>
        </div>
        <!-- 桌灵趴在玩家列表上沿，看着正在行动的人。只动眼睛，不做呼吸眨眼，对局里不多占一帧 -->
        <span class="perch"><MascotFigure :size="40" :wear="wearOf(meta.id)" :look="watched" still /></span>
        <PlayerStrip v-bind="roster" @select="pick" @nudge="call" />
        <ChatPanel v-if="conn" :conn="conn" class="side-chat" />
        <template v-else><p class="solo-tip">{{ meta.tagline }}</p></template>
      </aside>
    </div>

    <RulesDialog :extensions="extensionLines" :open="rules" :name="meta.name" :wear="wearOf(meta.id)" :rules="module.rules" :guide="module.guide" :tour="!!module.guide?.tour.length && !replay" @close="rules = false" @tour="tour?.start()" />
    <GameLeaderboard v-if="hasBoard" v-model:open="board" :meta="meta" />
    <OnboardingTour v-if="module.guide && !replay" ref="tour" :id="meta.id" :steps="module.guide.tour" :auto="!watching && !session.result && !(conn && module.realtime)" />
    <HintOverlay v-if="hint" :hint="hint" :root="stage" @close="hint = null" />
    <TipLayer />
    <PalBubble v-if="said && !replay && !sidebar" :line="said" :pin="vTableBubble" :player="session.players[said.seat]" :form="edgeForm" />
    <ChatPeek v-if="conn && !sidebar" :conn="conn" :form="edgeForm" :quiet="chat" @open="chat = true" />
    <TableMore :open="more" :form="panorama || (form === 'side' && !rosterSpace) ? undefined : form" rules :board="hasBoard" :voice="talking" :keeps="canStay ? (conn ? 'seat' : 'pause') : ''" @close="more = false" @rules="rules = true" @board="board = true" :invite="!!conn && !conn.status.fatal" @voice="tools?.voiceSettings()" @invite="invite" />
    <BaseDialog :open="people" :title="`${current.players.length} 位玩家`" @close="people = false"><PlayerStrip v-bind="roster" @select="pick" @nudge="call" /></BaseDialog>
    <BaseDialog v-if="conn" :open="chat" title="聊天" @close="chat = false"><div class="sheet"><ChatPanel :conn="conn" /></div></BaseDialog>
    <BaseDialog :open="showResult" :title="headline" :wide="breakdown.length > 0" @close="showResult = false">
      <div class="bill" :class="{ shaken: standing?.fresh }">
        <header><MascotFigure :size="58" :mood="won ? 'happy' : watching || session.result?.unranked ? 'calm' : 'cheer'" :wear="wearOf(meta.id)" /><div><small>方桌对局账单 · {{ meta.name }}</small><p v-if="session.result?.reason" class="reason">{{ session.result.reason }}</p><p v-else class="reason">{{ won ? '漂亮的一局，方糖给你撒花。' : '收拾桌面，下一局再来。' }}</p></div><span v-if="standing?.fresh" class="cinnabar-stamp">新<br />纪录</span></header>
        <p v-if="standing" class="standing" :class="{ fresh: standing.fresh }" aria-live="polite"><Trophy :size="15" />{{ standing.text }}</p>
        <ol v-if="!session.result?.unranked" class="rank"><li v-for="(p, i) in ranking" :key="p.seat" :class="{ win: p.win, me: p.seat === session.mySeat }"><i class="num" :class="i < 3 && ranking.length > 1 ? `medal-wax wax-${i + 1}` : 'plain'">{{ i + 1 }}</i><PlayerFace :player="p" :size="30" :mood="p.win ? 'win' : 'lose'" /><b>{{ p.name }}</b><Crown v-if="p.win" class="crown" :size="16" /><em v-if="p.score !== undefined" class="num">{{ p.score }}</em></li></ol>
      </div>
      <div v-if="breakdown.length" class="detail"><table><caption>得分构成</caption>
        <thead><tr><th scope="col">项目</th><th v-for="p in session.players" :key="p.seat" scope="col">{{ p.name }}</th></tr></thead>
        <tbody><tr v-for="row in breakdown" :key="row.label" :class="{ plain: row.plain }"><th scope="row">{{ row.label }}</th><td v-for="p in session.players" :key="p.seat" class="num" :class="{ best: bestOf(row) === row.values[p.seat], minus: (row.values[p.seat] ?? 0) < 0 }"><Crown v-if="bestOf(row) === row.values[p.seat]" :size="13" aria-label="这一项最高" />{{ row.values[p.seat] ?? 0 }}</td></tr></tbody>
      </table></div>
      <div v-if="winRef" class="win-pad"><CinnabarStamp :key="winRef" text="旗开得胜" scene="win" :on="meta.name" :ref-id="winRef" :height="104" :size="82" :done="winStamp" hint="按住这里，给赢下的一局盖枚印" @stamped="winStamp = $event"><span class="win-slip"><b>{{ meta.name }}</b><small>赢下这一局</small></span></CinnabarStamp></div>
      <!-- 放在底栏：得分表再长，「再来一局」也一直看得见 -->
      <template #footer><div class="result-acts">
        <!-- 留个纪念：几样收成一行小方块，把地方让给「再来一局」 -->
        <div class="keepsakes" role="group" aria-label="留个纪念">
          <button type="button" @click="polaroid = true"><Camera :size="18" />拍立得</button>
          <button type="button" @click="tape = true"><Music :size="18" />听听这一局</button>
          <button type="button" @click="startReplay"><RotateCcw :size="18" />复盘</button>
          <button type="button" @click="album = true"><BookImage :size="18" />翻页书</button>
        </div>
        <UiButton v-if="conn && acts && session.mySeat !== null" data-silent :disabled="acts.state.raised" @click="cheer"><HandIcon name="clink" :size="18" />{{ toastWord }}</UiButton><UiButton v-if="!conn || conn.isHost" class="encore" variant="primary" :class="{ holding }" v-on="hold" @click="tapped(() => emit('again'))($event)">再来一局</UiButton><span v-else class="hint">等房主再开一局</span><UiButton v-if="canFlip" variant="ghost" @click="flip">掀桌</UiButton><UiButton v-if="conn?.isHost" variant="ghost" @click="emit('lobby')">回等待室</UiButton><UiButton v-if="conn?.isHost" variant="ghost" aria-label="解散房间" @click="showResult = false; emit('dissolve')">解散</UiButton><UiButton variant="ghost" @click="emit('exit')">离开</UiButton></div></template>
    </BaseDialog>
    <PolaroidRecap v-if="polaroid" :meta="meta" :ranking="recap" :headline="headline" :record="standing?.fresh" @close="polaroid = false" />
    <TapeRecap v-if="tape" :meta="meta" :module="module" :code="conn?.code" :load="gameLog" @close="tape = false" />
    <FlipBook v-if="album" :meta="meta" :module="module" :view="view" :session="session" :ranking="ranking" :load="gameLog" :say="(state, seat, action) => explain(state, seat, action)?.text" @close="album = false" />
    <TableFlip v-if="flipping" :wear="wearOf(meta.id)" @done="flipping = false" />
    <BaseDialog :open="!!manage" :title="manage?.name ?? ''" @close="manage = null">
      <div v-if="manage" class="manage">
        <UiButton v-if="manage.kind === 'human' && (!module.realtime || manage.seat === session.mySeat)" block @click="act({ t: 'seat', op: 'autopilot', seat: manage.seat, on: !manage.autopilot })">{{ manage.autopilot ? '取消托管' : '让 AI 暂时接管' }}</UiButton>
        <UiButton v-if="manage.kind === 'human' && manage.connected" block @click="act({ t: 'host', member: manage.id })">把房主转给他</UiButton>
        <UiButton v-if="manage.kind === 'human'" block variant="danger" @click="act({ t: 'kick', member: manage.id })">{{ module.realtime && !session.result ? '移出房间，本局不计胜负' : '移出房间，座位换成 AI' }}</UiButton>
        <p v-if="manage.kind === 'ai'">这是 AI 牌友{{ palOf(manage.name) ? `，脾气是「${palOf(manage.name)!.trait}」` : '' }}。对局结束后可以在等待室更换。</p>
      </div>
    </BaseDialog>
    <LeaveSheet :open="leaving" :online="!!conn" :alone="alone" :talking="talking" :seated="!watching" :host="!!conn?.isHost" :stay="canStay && !entangled" :entangled="entangled && canStay" :cost="cost" :to="heading" :why="hinted" @close="leaving = false" @away="stepAway" @quit="leaveNow" @dissolve="leaving = false; emit('dissolve', alone)" />
  </div>
</template>

<style scoped>
.table { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--table-felt); } .table.at-rail, .table.at-side { flex-direction: row; }
/* AppShell 已经避开顶部。底部一次性留给整张桌，复盘、桌沿和棋盘共用同一安全矩形。 */
.fit {
  --board-safe-bottom: 0px;
  padding-inline: env(safe-area-inset-left, 0px) env(safe-area-inset-right, 0px);
  padding-bottom: var(--safe-b, 0px);
}
.fit :deep(.edge.at-rail) { margin-left: 0; padding-left: 0; }
.fit :deep(.edge.at-rail.slim .deck) { left: 0; }
/* 同一网格内叠放，棋盘和悬浮按钮共用 .fit 内侧的安全矩形。 */
.table.panorama { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
.panorama > .edge, .panorama > .body { grid-area: 1 / 1; }
.panorama > .edge { align-self: start; }
/* 收薄的桌沿只接收边内点击，不拦截紧挨着它的手牌或座位。 */
.fit :deep(.edge .thin::before) { inset: 0; }
/* 矮横屏桌沿过长时只滚动按钮，不推动棋盘。 */
.table.at-rail :deep(.edge .deck) { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
.table.at-side { --roster-width: 0px; }
.table.at-side.sidebar { --roster-width: 300px; }
.table.at-side .body {
  height: 100%;
  max-height: 1000px;
  max-width: calc(min(1440px, 180dvh) + var(--roster-width));
  margin: auto;
}
@media (min-width: 1024px) and (orientation: landscape) and (min-height: 501px) {
  .table.at-bar .body { width: min(100%, 180dvh); max-height: 1000px; margin: auto; }
}
@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  .fit :deep(.edge .icon-button:enabled:hover), .fit .tools :deep(.icon-button:enabled:hover) { transform: translateY(-2px) rotate(-2deg); }
}
.rotate { display: none; }
.body { flex: 1; min-width: 0; min-height: 0; display: flex; }
.stage { position: relative; flex: 1; min-width: 0; min-height: 0; }
/* 桌布画在这一层的底色上：棋盘、桌景和字都压着它，也不占地方 */
@media (min-width: 768px) and (min-height: 560px) { .stage { border-image: var(--cloth-light, none) 25% / 29px / 0 round; } [data-theme='dark'] .stage { border-image-source: var(--cloth-dark, none); } }
.replaying { padding-bottom: calc(112px + var(--board-safe-bottom, env(safe-area-inset-bottom))); }
.banner { position: absolute; z-index: 20; top: 6px; left: 50%; padding: 7px 16px; border: 0; border-radius: 99px; background: var(--danger); color: #fff; font-size: 13px; white-space: nowrap; transform: translateX(-50%); box-shadow: var(--shadow-2); }
.mending { display: flex; align-items: center; gap: 9px; padding: 5px 17px 5px 10px; }
.calm { background: var(--text-h); color: var(--surface); }
/* 临时状态借用左上方的房间信息区，避开对家和右侧操作。 */
.panorama .banner {
  top: 0; left: 44px; transform: none; width: calc(34% - 44px); height: 44px;
  display: grid; place-items: center; padding: 2px 5px; border-radius: 10px;
  font-size: 12px; line-height: 1.2; white-space: normal; text-align: center;
}
.panorama .mending > :first-child { display: none; }
.table.panorama .stage:has(> .banner) :deep(.mj.panorama header) { visibility: hidden; }
.replay { position: absolute; z-index: 20; left: 50%; bottom: max(12px, var(--board-safe-bottom, env(safe-area-inset-bottom))); display: grid; gap: 2px; width: min(600px, calc(100% - 20px)); padding: 9px 12px 7px; border-radius: 18px; box-shadow: var(--shadow-3); transform: translateX(-50%); }
.replay input { flex: 1; min-width: 0; height: 26px; margin: 0; appearance: none; -webkit-appearance: none; border: 1.5px solid var(--ink); border-radius: 5px; background: repeating-linear-gradient(90deg, #fffdf7 0 5px, transparent 5px 11px) 0 3px / 100% 3px no-repeat, repeating-linear-gradient(90deg, #fffdf7 0 5px, transparent 5px 11px) 0 calc(100% - 3px) / 100% 3px no-repeat, #3a312a; }
/* 进度条画成一格格的胶片，滑块是取景框 */
.replay input::-webkit-slider-thumb { -webkit-appearance: none; width: 17px; height: 26px; border: 2.5px solid var(--accent); border-radius: 4px; background: rgba(255, 253, 247, .3); box-shadow: 0 0 0 1.5px #fffdf7; } .replay input::-moz-range-thumb { width: 13px; height: 22px; border: 2.5px solid var(--accent); border-radius: 4px; background: rgba(255, 253, 247, .3); }
.keys { display: flex; align-items: center; gap: 4px; } .replay .keys span { font-size: 13px; white-space: nowrap; }
/* 窄屏放不下一整行：进度条单独占一行，步数再长也不会把「结束」挤出去 */
@media (max-width: 480px) { .keys { flex-wrap: wrap; } .replay .keys input { order: -1; flex: 1 0 100%; } .replay .keys span { margin-left: auto; } .replaying { padding-bottom: calc(136px + var(--board-safe-bottom, env(safe-area-inset-bottom))); } }
.talk { display: flex; align-items: center; gap: 10px; min-height: 30px; padding: 0 6px; } .talk p { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; line-height: 1.45; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.eye { flex: none; display: flex; align-items: center; gap: 5px; } .eye .ui-select { max-width: 138px; }
.speed { flex: none; min-width: 46px; height: 34px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 13px; font-weight: 650; }
.reopen { position: absolute !important; z-index: 20; left: 50%; bottom: max(14px, var(--board-safe-bottom, env(safe-area-inset-bottom))); translate: -50% 0; }
.sheet { height: min(60dvh, 480px); }
/* 结算：一张撕下来的手账账单，下缘是锯齿 */
.bill { position: relative; padding: 13px 14px 20px; border: 1.5px solid var(--border-strong); border-bottom: 0; border-radius: 12px 12px 0 0; background: repeating-linear-gradient(0deg, transparent 0 25px, var(--border) 25px 26px) 0 8px, var(--surface-2); --teeth: radial-gradient(circle at 7px 100%, transparent 5px, #000 5.5px) 0 100% / 14px 100%; -webkit-mask: var(--teeth); mask: var(--teeth); }
.shaken { animation: thud .34s .25s; } @keyframes thud { 30% { transform: translate(2px, 3px); } 60% { transform: translate(-2px, -1px); } }
.bill header { display: flex; align-items: center; gap: 12px; margin-bottom: 11px; } .bill header > div { flex: 1; min-width: 0; } .bill header small { color: var(--accent); font-size: 11.5px; font-weight: 700; } .reason { color: var(--text-h); font-size: 13.5px; font-weight: 600; line-height: 1.5; }
.standing { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 600; } .standing svg { flex: none; color: var(--amber); } .fresh { border-color: var(--brass); background: linear-gradient(var(--brass-soft), var(--brass-soft)), var(--surface); color: var(--amber); font-weight: 800; }
.rank { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.rank li { display: flex; align-items: center; gap: 10px; padding: 6px 13px 6px 8px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.rank .win { border-color: var(--brass); background: linear-gradient(90deg, var(--brass-soft), transparent 70%), var(--surface); } .rank .me b { color: var(--accent); }
.rank .medal-wax { width: 26px; height: 26px; font-size: 12px; } .rank .plain { width: 26px; color: var(--text-faint); font-size: 13px; font-style: normal; font-weight: 800; text-align: center; }
.rank b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.crown { color: var(--amber); fill: var(--gold); }
.rank em { font-size: 18px; font-style: normal; font-weight: 800; color: var(--text-h); }
.detail { margin-top: 18px; overflow-x: auto; } .detail table { width: 100%; border-collapse: collapse; font-size: 14px; } .detail caption { padding-bottom: 8px; color: var(--text-h); font-size: 14px; font-weight: 650; text-align: left; }
.detail th, .detail td { padding: 8px 12px; border-top: 1px solid var(--border); text-align: right; white-space: nowrap; } .detail tr > :first-child { padding-left: 4px; text-align: left; } .detail thead th { max-width: 110px; overflow: hidden; border: 0; font-size: 12.5px; font-weight: 500; color: var(--text); text-overflow: ellipsis; }
.detail tbody th { font-weight: 500; color: var(--text-h); } .detail td { color: var(--text-h); font-weight: 600; } .detail .best { color: var(--amber); } .detail .best svg { display: inline-block; margin-right: 4px; vertical-align: -1px; } .detail .minus { color: var(--danger); } .detail .plain > * { color: var(--text); font-weight: 400; }
.result-acts { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 20px; } footer > .result-acts { margin-top: 0; }
.keepsakes { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: 7px; width: 100%; margin-bottom: 4px; }
.keepsakes button { display: grid; justify-items: center; align-content: center; gap: 4px; min-width: 0; min-height: 52px; padding: 6px 2px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); color: var(--text-h); font-size: 11.5px; font-weight: 700; line-height: 1.2; white-space: nowrap; box-shadow: 0 2px 0 var(--edge-3d); transition: transform .18s var(--ease-spring), box-shadow .14s; } .keepsakes button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); } .keepsakes svg { color: var(--accent); }
.hint { font-size: 14px; }
/* 印章现下载：先占好高度，免得晚一步出来把底下的按钮顶开 */
.win-pad { min-height: 104px; margin-top: 16px; } .win-slip { position: absolute; left: 16px; top: 13px; display: grid; gap: 2px; max-width: 52%; } .win-slip b { overflow: hidden; color: var(--text-h); font: 800 15px/1.3 var(--serif); text-overflow: ellipsis; white-space: nowrap; } .win-slip small { font-size: 11.5px; }
.holding { animation: tremble .12s linear infinite; } @keyframes tremble { 25% { transform: translate(-1.5px, 2px) rotate(-.6deg); } 75% { transform: translate(1.5px, 2px) rotate(.6deg); } }
.manage { display: grid; gap: 10px; }
/* 手机横屏：底栏占掉大半高度，名次就看不见了，改成整张一起滚 */
@media (max-height: 500px) {
  :global(.dialog.dialog:has(.keepsakes)) { overflow-y: auto; } :global(.dialog.dialog:has(.keepsakes) > .body) { flex: none; overflow: visible; }
  :global(.dialog.dialog:has(.keepsakes) > header) { position: sticky; top: 0; z-index: 2; background: var(--surface); }
}
@media (max-width: 640px) { footer > .result-acts > :not(.keepsakes) { padding-inline: 12px; } .encore { flex: 1 1 108px; } }
@media (max-width: 767px) and (orientation: portrait) {
  .rotate { position: absolute; z-index: 18; top: 8px; left: 50%; display: flex; align-items: center; gap: 8px; padding-left: 14px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); color: var(--accent); font-size: 12.5px; font-weight: 650; white-space: nowrap; box-shadow: var(--shadow-float); transform: translateX(-50%); }
  .rotate svg { flex: none; } .rotate > svg { transform: rotate(90deg); }
  .rotate button { display: grid; place-items: center; width: 40px; height: 32px; padding: 0; border: 0; background: none; color: inherit; }
}
.side { flex: none; width: 300px; display: flex; flex-direction: column; min-height: 0; padding: 14px 16px 16px 0; }
.tools { display: flex; align-items: center; gap: 1px; padding: 3px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.out { display: inline-flex; align-items: center; gap: 3px; height: 40px; margin-right: auto; padding: 0 9px 0 5px; border: 0; border-radius: 11px; background: none; color: var(--text-h); font-size: 13.5px; font-weight: 700; white-space: nowrap; } @media (hover: hover) { .out:hover { background: var(--surface-3); } }
.perch { align-self: flex-start; margin: 5px 0 -8px 12px; line-height: 0; pointer-events: none; }
.side-chat { flex: 1; margin-top: 14px; min-height: 0; padding: 14px; border: 1.5px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.solo-tip { margin-top: 14px; padding: 0 6px; font-size: 13px; color: var(--text-faint); }
@media (max-height: 640px) { .perch { display: none; } .tools { margin-bottom: 12px; } }
</style>
