<script setup lang="ts">
/**
 * 对局界面：单人冲榜与双人对战共用。
 * 局面由 sim.ts 推进，这里负责喂时间和按键、把事件变成动效与音效，以及开局、暂停、结算。
 */
import { ArrowLeftRight, Pause, Play as PlayIcon, RotateCcw, Settings2, Trophy } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowReactive, shallowRef, watch } from 'vue'
import { getLeaderboard, type BoardRow } from '../../api/rooms'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UserAvatar from '../../components/common/UserAvatar.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import SegmentedControl from '../../components/ui/SegmentedControl.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { announceUnlocked } from '../../composables/useAchievements'
import { ambient } from '../../design-system/lively'
import { celebrate, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { useAuthStore } from '../../stores/auth'
import { draftScore, leaveWithScore, newScoreId, settleScore } from '../../utils/scoreBox'
import { reach } from '../../utils/trophies'
import type { RoomConnection } from '../core/connection'
import { freshSeed } from '../core/rng'
import type { GameSession } from '../core/types'
import { vAnchor } from '../social/anchor'
import { emptyBoard } from './board'
import { clock, OFFLINE_LIMIT, SETTLE, type Action, type State } from './engine'
import Cabinet from './Cabinet.vue'
import { Gesture, type Command } from './gesture'
import MiniBoard from './MiniBoard.vue'
import Mino from './Mino.vue'
import type { Frame } from './net'
import { Stage } from './render'
import { LOCK_DELAY, PREVIEW, Tetris, type Key, type SimEvent } from './sim'
import TouchPad from './TouchPad.vue'
import { Duel } from './versus'

const props = defineProps<{ session: GameSession<State, Action>; conn: RoomConnection | null }>()
const auth = useAuthStore()
const rules = props.session.state
const practice = !!(rules.holdWait || rules.preview)
const seat = props.session.mySeat!
/** 联机（含房间里只有我一个人）按真实时间走，不能暂停；本地单人可以 */
const online = props.conn !== null
const foe = computed(() => (props.session.players.length === 2 ? props.session.players[1 - seat]! : null))
const me = computed(() => props.session.players[seat]!)

type Phase = 'ready' | 'run' | 'pause' | 'over'
const phase = ref<Phase>(online ? 'run' : 'ready')
const hud = shallowReactive({ score: 0, level: 1, lines: 0, ms: 0, combo: -1, back: false, hold: 0, held: false, cooldown: 0, next: [] as number[], incoming: 0, count: 0 })
const rival = shallowRef<Frame | null>(null)
const EMPTY = emptyBoard()
const silent = ref(0)

const root = ref<HTMLElement | null>(null)
const center = ref<HTMLElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let stage: Stage | null = null
let duel: Duel | null = null
let game: Tetris
let disposed = false

// ---------------- 时钟 ----------------
/** 开局、继续之前的倒数：三拍，每拍半秒 */
const LEAD = 1500
/** 单人局的 0 时刻，按 performance.now() 计 */
let base = 0
const elapsed = () => (duel ? duel.elapsed() : performance.now() - base)

function begin() {
  if (online) return
  leaveEarly() // 打到一半重开：上一局已经拿到的分照记
  game = new Tetris(freshSeed(), false, rules)
  if (!practice) game.record()
  runId = newScoreId()
  stage?.reset()
  pops.value = []
  result.value = null
  base = performance.now() + LEAD
  phase.value = 'run'
  refresh()
  run()
}
function pause() {
  if (online || phase.value !== 'run') return
  game.release()
  draft(true)
  phase.value = 'pause'
  dirty = true
}
function resume() {
  if (phase.value !== 'pause') return
  // 接着原来的进度，先倒数三拍找回手感
  base = performance.now() - game.time + LEAD
  phase.value = 'run'
  run()
}

// ---------------- 循环：有画面时逐帧，切到后台由定时器接着推进对战 ----------------
let raf = 0
let dirty = true
let drawn = ''
function run() { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame) }
function frame() {
  if (disposed) return
  const now = performance.now()
  advance()
  paint(now)
  // 停着且没有动画时不再空转；对战期间一直转
  if ((phase.value === 'run' && (!online || duel)) || dirty || stage?.busy(now)) raf = requestAnimationFrame(frame)
}
function advance() {
  if (online ? !duel : phase.value !== 'run') return
  let events: SimEvent[]
  if (duel) {
    if (props.session.state.over) { duel.forget(); duel.dispose(); duel = null; return }
    events = duel.tick()
    if (rival.value !== duel.foe) rival.value = duel.foe
    const quiet = Math.floor(duel.silent / 1000)
    if (quiet !== silent.value) silent.value = quiet
  } else {
    // 电脑睡眠、页面被冻住又回来：单人局不追时间，停下来等玩家
    if (elapsed() - game.time > 1500) { pause(); return }
    game.advance(elapsed())
    events = game.drain()
  }
  const wait = game.time - elapsed(), beat = online ? 1000 : LEAD / 3, count = wait > 0 && !game.dead ? Math.ceil(wait / beat) : 0
  if (count !== hud.count) { if (count && count <= 3) play('tick'); else if (!count) play('notify'); hud.count = count }
  // 切到后台时只推进，不演出
  for (const e of events) if (!document.hidden || e.type === 'dead') react(e)
  refresh()
  draft()
}
let shown = -1
function refresh() {
  if (game.version !== shown) {
    shown = game.version
    dirty = true
    Object.assign(hud, { score: game.score, level: game.level, lines: game.lines, combo: game.combo, back: game.b2b > 0, hold: game.hold, held: game.holdUsed || game.cooldown > 0, cooldown: game.cooldown, incoming: game.incoming })
    const next = game.next
    if (next.join() !== hud.next.join()) hud.next = next
  }
  const ms = Math.floor(game.time / 1000) * 1000
  if (ms !== hud.ms) hud.ms = ms
}
function paint(now: number) {
  if (!stage) return
  const lock = Math.round((game.lockMs / LOCK_DELAY) * 8) / 8, ripe = game.ripe, hidden = phase.value === 'pause' || phase.value === 'ready'
  const key = `${lock}|${ripe}|${hidden}`
  if (!dirty && key === drawn && !stage.busy(now)) return
  drawn = key
  dirty = false
  stage.paint(now, { board: game.board, piece: game.piece, ghost: game.ghost, lock, incoming: game.incoming, ripe, hidden })
}

// ---------------- 动效与音效 ----------------
interface Pop { id: number; text: string; tone: string }
const pops = ref<Pop[]>([])
let serial = 0
function pop(text: string, tone = '') {
  const id = ++serial
  pops.value = [...pops.value.slice(-3), { id, text, tone }]
  setTimeout(() => { pops.value = pops.value.filter((p) => p.id !== id) }, 1150)
}
/** 四行一起推进去：连木框带里面的积木一震，只放一次 */
const crate = ref<HTMLElement | null>(null)
function slam() {
  if (!stage || stage.calm || !ambient()) return
  crate.value?.animate([[0, 0], [7, 0.5], [-5, -0.45], [3, 0.25], [-1, -0.1], [0, 0]].map(([y, a]) => ({ transform: `translateY(${y}px) rotate(${a}deg)` })), { duration: 340, delay: 90, easing: 'ease-out' })
}
const COUNT = ['', '单消', '双消', '三消', '四消']
function react(e: SimEvent) {
  const now = performance.now()
  switch (e.type) {
    case 'move': play('step', 2); break
    case 'turn': if (e.spin) play('pop'); else play('tap'); break
    case 'hold': play('card'); break
    case 'drop': stage?.drop(e.cells, e.rows, e.piece, now); play('stamp'); break
    case 'lock': stage?.lock(e.cells, now); play('wood'); break
    case 'clear':
      stage?.clear(e.rows, e.before, now)
      if (e.lines) play('combo', e.combo)
      if (e.spin) { pop(`${e.spin === 1 ? '小 ' : ''}T 旋${COUNT[e.lines]}`, 'spin'); play('sparkle') } else if (e.lines === 4) { slam(); pop('四消', 'quad'); play('gem', 4); vibrate(24) }
      if (e.back) pop('背靠背', 'back')
      if (e.combo > 0) pop(`连击 ×${e.combo}`, 'combo')
      if (e.perfect) { pop('全清', 'quad'); play('success') }
      break
    case 'level': pop(online && foe.value ? `加速 ${e.level} 级` : `升到 ${e.level} 级`, 'level'); play('notify'); break
    case 'rise': stage?.rise(e.lines, now); play('crack'); vibrate(16); break
    case 'dead': stage?.die(now); play(online ? 'crack' : 'lose'); if (!online) void finish(); break
  }
}

// ---------------- 单人收场 ----------------
const result = ref<{ score: number; lines: number; level: number; ms: number; record: boolean; best: number; failed: string; saving: boolean } | null>(null)
const board = ref<BoardRow[]>([])
const myRank = computed(() => board.value.findIndex((r) => r.user_id === auth.user?.id) + 1)
/** 后端接受的上限，超过也按上限存 */
const MAX_SCORE = 5_000_000
/** 这一局的编号，和已经存下的分数。分数只涨不跌，所以中途离开也按拿到的记 */
let runId = newScoreId()
let drafted = 0, draftedAt = 0
const scoreNow = () => ({ id: runId, game: 'tetris', proof: game.proof() ?? undefined, score: Math.min(MAX_SCORE, game.score), detail: { lines: game.lines, level: game.level, ms: game.time } })
const unfinished = () => !practice && !online && !game.dead && game.score > 0 && (phase.value === 'run' || phase.value === 'pause')
/** 软降每格都加分，隔一秒存一次就够；切到后台、暂停时马上存 */
function draft(now = false) {
  if (!unfinished() || game.score === drafted || (!now && performance.now() - draftedAt < 1000)) return
  drafted = game.score
  draftedAt = performance.now()
  draftScore(scoreNow())
}
function leaveEarly() {
  if (unfinished()) { reach('tetris', game.lines); void leaveWithScore(scoreNow(), '俄罗斯方块') }
  drafted = 0
}
async function finish() {
  const mine = game, score = Math.min(MAX_SCORE, mine.score)
  if (!practice) reach('tetris', mine.lines)
  const patch = (v: object) => { if (game === mine && result.value) result.value = { ...result.value, ...v } }
  // 成绩马上就交，成绩单等顶死的动画放完再出来
  const curtain = new Promise((done) => setTimeout(done, stage?.calm ? 200 : 900)).then(() => { if (game === mine && !disposed) phase.value = 'over' })
  result.value = { score: mine.score, lines: mine.lines, level: mine.level, ms: mine.time, record: false, best: 0, failed: '', saving: score > 0 && !practice }
  if (practice) return
  if (score) {
    const saved = await settleScore({ id: runId, game: 'tetris', proof: mine.proof() ?? undefined, score, detail: { lines: mine.lines, level: mine.level, ms: mine.time } })
    if (saved.ok) {
      patch({ record: saved.record, best: saved.best, saving: false })
      await curtain
      if (game === mine && saved.record && !disposed) { play('win'); void celebrate() }
      announceUnlocked(saved.unlocked)
    } else patch({ failed: saved.kept ? `${saved.message}。成绩${saved.later}` : saved.message, saving: false })
  }
  try { board.value = (await getLeaderboard('tetris', { mode: 'solo' })).items } catch { /* 榜单取不到不影响游玩 */ }
}

// ---------------- 联机收场 ----------------
/** 上报过但没确认记上（断线、正忙）就隔一会儿再报 */
let reported = 0
function referee() {
  if (!duel || props.session.busy || props.conn?.status.phase !== 'open' || performance.now() - reported < 1500) return
  const action = duel.verdict(props.session.state)
  if (!action || (action.type === 'claim' && foe.value?.connected !== false)) return
  reported = performance.now()
  props.session.dispatch(action)
}
const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | undefined
function say(text: string) { notice.value = text; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice.value = '' }, 6000) }

/** 一行提示。平时写在左侧；掉线、切后台和没在打的时候才盖到场地顶上（over），免得挡住刚出来的方块 */
const status = computed<{ text: string; over?: boolean; warn?: boolean }>(() => {
  const s = props.session.state
  if (online) {
    if (s.over) return { text: '这一局结束了', over: true }
    if (s.fate[seat] === 'dead') return { text: foe.value?.connected === false ? `你顶到顶了，对手断开了，最多等他 ${SETTLE / 1000} 秒` : '你顶到顶了，正在结算', over: true }
    if (foe.value && (silent.value >= 3 || !foe.value.connected) && s.fate[1 - seat] === 'play') {
      return { text: foe.value.connected ? '正在同步对手的场地' : `对手已断开，连续离线 ${OFFLINE_LIMIT / 1000} 秒后判定`, over: true, warn: true }
    }
    if (notice.value) return { text: notice.value, over: true, warn: true }
    if (hud.count) return { text: foe.value ? '方块顺序两人一样，先顶到顶的输' : '只有你一个人，这局不进排行榜', over: true }
    if (hud.incoming) return { text: `${hud.incoming} 行垃圾要顶上来，消行可以抵消`, warn: true }
    return { text: foe.value ? '一次多消几行，给对手送垃圾行' : '练习中，不能暂停' }
  }
  if (phase.value === 'ready') return { text: '填满整行就能消掉', over: true }
  if (phase.value !== 'run') return { text: '' }
  return { text: `再消 ${10 - (hud.lines % 10)} 行升到 ${hud.level + 1} 级，下落会更快` }
})

// ---------------- 输入：键盘、按键、手势 ----------------
const HOLDABLE: Key[] = ['left', 'right', 'soft']
function press(key: Key, down: boolean) {
  if (phase.value !== 'run' || game.dead || props.session.state.over) return
  // 倒数时只接受提前按住方向，免得第一块直接被硬降掉
  if (down && hud.count && !HOLDABLE.includes(key)) return
  game.input({ t: Math.max(game.time, elapsed()), key, down })
}
const KEYS: Record<string, Key> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'soft', ArrowUp: 'cw', KeyX: 'cw', KeyZ: 'ccw', Space: 'hard', KeyC: 'hold', ShiftLeft: 'hold', ShiftRight: 'hold' }
function onKey(e: KeyboardEvent) {
  const down = e.type === 'keydown', key = KEYS[e.code], target = e.target as HTMLElement
  // 抬键一定要收，否则打字打到一半会一直往一边跑
  if (!down) { if (key) press(key, false); return }
  if (e.metaKey || e.ctrlKey || e.altKey || target.closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return
  if (!key && e.code !== 'KeyP' && e.code !== 'KeyR' && !(e.code === 'Enter' && target === document.body)) return
  e.preventDefault()
  if (e.repeat) return
  if (key) {
    if (!online && phase.value === 'ready') begin()
    else if (!online && phase.value === 'pause' && e.code === 'Space') resume()
    else press(key, true)
  } else if (!online) {
    if (e.code === 'KeyP') { if (phase.value === 'pause') resume(); else pause() }
    else if (e.code === 'KeyR' || phase.value === 'ready' || phase.value === 'over') begin()
    else if (phase.value === 'pause') resume()
  }
}
const release = () => game.release()

type Touch = 'both' | 'keys' | 'swipe'
const TOUCH = 'afu_tetris_touch'
function savedTouch(): Touch { try { const v = localStorage.getItem(TOUCH); return v === 'keys' || v === 'swipe' ? v : 'both' } catch { return 'both' } }
const touch = ref<Touch>(savedTouch())
const settings = ref(false)
const touchModel = computed({ get: () => touch.value, set: (v: Touch) => { touch.value = v; try { localStorage.setItem(TOUCH, v) } catch { /* 只在这次生效 */ } } })
const TOUCH_TEXT = { both: '下方有按键，也可以在场地上拖动、轻点。', keys: '只认下方按键，手碰到场地不会误操作。', swipe: '收起按键，场地更大：左右拖动移动，轻点右旋，快速下划硬降，慢慢下拉软降，上划暂存。' }
const coarse = matchMedia('(pointer: coarse)').matches
const narrow = ref(false)
/** 触屏设备或窄窗口才需要触屏操作 */
const touchable = computed(() => coarse || narrow.value)
const pad = computed(() => touchable.value && touch.value !== 'swipe')

const gesture = new Gesture()
let finger: number | null = null
function send(list: Command[]) {
  for (const { key, down } of list) {
    if (down !== undefined) { press(key, down); continue }
    press(key, true); press(key, false)
    vibrate(6)
  }
}
function touchDown(e: PointerEvent) {
  if (finger !== null || phase.value !== 'run' || e.pointerType === 'mouse' || touch.value === 'keys') return
  finger = e.pointerId
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  gesture.unit = Math.max(18, stage?.cell ?? 24)
  gesture.start(e.clientX, e.clientY, e.timeStamp)
}
function touchMove(e: PointerEvent) { if (e.pointerId === finger) send(gesture.move(e.clientX, e.clientY, e.timeStamp)) }
function touchUp(e: PointerEvent) { if (e.pointerId !== finger) return; finger = null; send(e.type === 'pointerup' ? gesture.end(e.clientX, e.clientY, e.timeStamp) : gesture.cancel()) }
function tapHold() { press('hold', true) }

// ---------------- 尺寸 ----------------
const size = shallowReactive({ w: 0, h: 0 })
/** 竖排：按键在场地下面；横排：按键分在两侧 */
const tall = ref(innerWidth < innerHeight)
const between = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v))
function fit() {
  const el = root.value, mid = center.value
  if (!el || !mid || !stage) return
  const width = el.clientWidth, full = el.clientHeight, before = tall.value
  narrow.value = width < 700
  // 场地两边至少要留多宽：竖排是暂存和预览两窄列；横排再加上两侧的按键
  const slim = 2 * 52 + 36, small = full < 420
  const wide = pad.value ? 2 * between(112, width * 0.19, 190) + 2 * 84 + (foe.value ? (small ? 34 : 70) : 0) + (small ? 80 : 146) : width * 0.5
  // 有按键时两种排法都算一遍，哪种场地更大用哪种
  tall.value = pad.value ? Stage.fit(width - slim, full - 2 * between(40, full * 0.096, 58) - 30, online) > Stage.fit(width - wide, full - 30, online) : width / full < 0.9
  // 换了排法，场地的可用高度也变了，等排好再量
  if (tall.value !== before) { void nextTick(fit); return }
  const cell = Stage.fit(width - (tall.value ? slim : wide), mid.clientHeight, online)
  stage.resize(cell)
  size.w = parseFloat(canvas.value!.style.width); size.h = parseFloat(canvas.value!.style.height)
  // 改尺寸会清空画布；收场后循环已经停了，也要补画一次
  dirty = true
  run()
}
watch(pad, () => nextTick(fit))
let observer: ResizeObserver | null = null

// ---------------- 生命周期 ----------------
let timer: ReturnType<typeof setInterval> | undefined
function watchdog() {
  if (online) { advance(); referee(); return }
  // 规则、设置、离开确认或引导弹出来时，单人局自动暂停
  if (phase.value === 'run' && !game.dead && document.querySelector('[role=dialog]')) pause()
}
let hiddenAt = 0
function onHide() {
  game.release()
  if (document.hidden) { hiddenAt = Date.now(); pause(); return }
  const away = hiddenAt ? Date.now() - hiddenAt : 0
  hiddenAt = 0
  if (duel && !game.dead && away > 2000 && duel.elapsed() > 0) left(away)
}
const left = (ms: number) => say(`离开了 ${Math.max(1, Math.round(ms / 1000))} 秒：对战不暂停，方块照常下落`)

if (props.conn) {
  duel = new Duel({ preview: rules.preview, holdWait: rules.holdWait, conn: props.conn, seat, foe: foe.value?.id ?? null, seed: props.session.state.seed, startAt: props.session.state.startAt })
  duel.onAway = left
  duel.onHit = (lines) => { play(lines >= 4 ? 'alarm' : 'zap'); vibrate(12) }
  game = duel.game
} else { game = new Tetris(freshSeed(), false, rules); if (!practice) game.record() }
refresh()

onMounted(() => {
  stage = new Stage(canvas.value!, online)
  stage.calm = reducedMotion()
  // 量完会改画布大小，放到下一拍再改，免得观察器报循环
  observer = new ResizeObserver(() => setTimeout(fit))
  observer.observe(root.value!); observer.observe(center.value!)
  fit()
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', release); document.addEventListener('visibilitychange', onHide)
  timer = setInterval(watchdog, 100)
  run()
})
onBeforeUnmount(() => {
  leaveEarly()
  disposed = true
  cancelAnimationFrame(raf); clearInterval(timer); clearTimeout(noticeTimer)
  observer?.disconnect(); duel?.dispose()
  removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', release); document.removeEventListener('visibilitychange', onHide)
})
const HELP = [['← →', '移动，长按连走'], ['↓', '软降'], ['空格', '硬降'], ['↑ / X', '右旋'], ['Z', '左旋'], ['C / Shift', rules.holdWait ? '暂存后冷却 ' + rules.holdWait + ' 块' : '暂存'], ...(online ? [] : [['P', '暂停'], ['R', '重开']])] as Array<[string, string]>
</script>

<template>
  <div ref="root" class="tetris" :class="[tall ? 'tall' : 'flat', { duo: !!foe, 'with-pad': pad, touchable }]">
    <Cabinet />
    <div class="layout">
      <aside class="mine" data-tour="step-2">
        <b v-if="foe" v-anchor.main="me.id" class="plate">{{ me.name }}</b>
        <button type="button" class="slot" data-silent tabindex="-1" aria-label="暂存当前方块" :disabled="hud.held" @pointerdown.prevent="tapHold"><small>{{ hud.cooldown ? '冷却 ' + hud.cooldown : '暂存' }}</small><Mino :type="hud.hold" :dim="hud.held" /></button>
        <dl>
          <div><dt>分数</dt><dd class="num big" :class="{ long: hud.score > 99999 }"><RollingNumber :value="hud.score" :duration="180" /></dd></div>
          <div><dt>等级</dt><dd class="num">{{ hud.level }}</dd></div>
          <div><dt>行数</dt><dd class="num">{{ hud.lines }}</dd></div>
          <div><dt>时间</dt><dd class="num">{{ clock(hud.ms) }}</dd></div>
        </dl>
        <p v-if="foe" class="streak" :class="{ hot: hud.combo > 0 }">{{ hud.combo > 0 ? `连击 ×${hud.combo}` : hud.back ? '背靠背' : '连击 –' }}</p>
        <p class="tip" :class="{ warn: status.warn }">{{ status.over ? '' : status.text }}</p>
        <div class="tools">
          <button v-if="!online" type="button" class="icon-button" :aria-label="phase === 'pause' ? '继续' : '暂停'" :disabled="phase === 'ready' || phase === 'over'" @click="phase === 'pause' ? resume() : pause()"><PlayIcon v-if="phase === 'pause'" :size="19" /><Pause v-else :size="19" /></button>
          <button v-if="!online" type="button" class="icon-button redo" aria-label="重开一局" @click="begin"><RotateCcw :size="18" /></button>
          <button type="button" class="icon-button" aria-label="操作设置" @click="settings = true"><Settings2 :size="19" /></button>
        </div>
      </aside>

      <div ref="center" class="center" :style="{ width: size.w ? `${size.w}px` : undefined }">
        <div ref="crate" class="screen" data-tour="step-1" :style="{ width: `${size.w}px`, height: `${size.h}px` }" @pointerdown="touchDown" @pointermove="touchMove" @pointerup="touchUp" @pointercancel="touchUp" @contextmenu.prevent>
          <canvas ref="canvas" role="img" aria-label="俄罗斯方块场地" />
          <p v-if="status.over" class="status" :class="{ warn: status.warn }" role="status">{{ status.text }}</p>
          <TransitionGroup name="pop" tag="div" class="pops" aria-hidden="true"><b v-for="p in pops" :key="p.id" :class="p.tone && `is-${p.tone}`">{{ p.text }}</b></TransitionGroup>
          <Transition name="beat" mode="out-in"><strong v-if="hud.count && phase === 'run'" :key="hud.count" class="count num" :class="{ word: hud.count > 3 }">{{ hud.count > 3 ? '准备' : hud.count }}</strong></Transition>
          <div v-if="phase === 'ready' || phase === 'pause'" class="cover">
            <b>{{ phase === 'ready' ? '准备好了吗' : '已暂停' }}</b>
            <UiButton variant="primary" @click="phase === 'ready' ? begin() : resume()"><PlayIcon :size="16" />{{ phase === 'ready' ? '开始' : '继续' }}</UiButton>
            <UiButton v-if="phase === 'pause'" size="sm" @click="begin"><RotateCcw :size="15" />重开</UiButton>
            <small v-if="!touchable">{{ phase === 'ready' ? '按任意操作键也能开始' : '按 P 或空格继续' }}</small>
          </div>
        </div>
      </div>

      <aside class="queue" data-tour="step-3">
        <small>{{ rules.preview ? '预览 ' + rules.preview : '接下来' }}</small>
        <Mino v-for="(type, i) in hud.next.slice(0, PREVIEW)" :key="i" :type="type" />
        <dl v-if="!foe" class="help"><div v-for="[k, text] in HELP" :key="k"><dt><kbd>{{ k }}</kbd></dt><dd>{{ text }}</dd></div></dl>
      </aside>

      <aside v-if="foe" class="rival" :class="{ lost: silent >= 3 || !foe.connected }">
        <b v-anchor.main="foe.id" class="plate">{{ foe.name }}</b>
        <MiniBoard class="field" :board="rival?.board ?? EMPTY" :piece="rival && !rival.dead ? rival.piece : null" :incoming="rival?.incoming ?? 0" :dead="rival?.dead" :label="`${foe.name}的场地`" />
        <p class="streak" :class="{ hot: (rival?.combo ?? 0) > 0 }">{{ (rival?.combo ?? 0) > 0 ? `连击 ×${rival!.combo}` : '连击 –' }}</p>
        <p class="tally num">{{ rival?.score ?? 0 }}<small>分</small></p>
        <dl class="help"><div v-for="[k, text] in HELP" :key="k"><dt><kbd>{{ k }}</kbd></dt><dd>{{ text }}</dd></div></dl>
      </aside>

      <TouchPad v-if="pad" :cooldown="hud.cooldown" :flat="!tall" @key="press" />
      <p v-else-if="touchable" class="swipe"><ArrowLeftRight :size="14" />拖动移动，轻点旋转，下划硬降，上划暂存</p>
    </div>

    <Transition name="sheet">
      <div v-if="result && phase === 'over'" class="sheet">
        <section class="card" aria-label="本局成绩">
          <div class="sum">
            <small :class="{ record: result.record }">{{ result.record ? '新纪录' : '这一局' }}</small>
            <strong class="num">{{ result.score }}</strong>
            <p class="facts num">{{ result.lines }} 行 · {{ result.level }} 级 · {{ clock(result.ms) }}</p>
            <p v-if="result.failed" class="failed" role="alert">{{ result.failed }}</p>
            <p v-else-if="result.saving">正在保存成绩…</p>
            <p v-else-if="result.best">个人最好 <b class="num">{{ result.best }}</b><template v-if="myRank">，全站第 {{ myRank }}</template></p>
            <UiButton variant="primary" size="lg" block @click="begin"><RotateCcw :size="17" />再来一次</UiButton>
          </div>
          <small v-if="practice">扩展练习 · 本局不计入榜单</small><div v-else class="ranks">
            <h2><Trophy :size="16" />排行榜</h2>
            <ol v-if="board.length"><li v-for="(r, i) in board" :key="r.user_id" :class="{ self: r.user_id === auth.user?.id }"><span class="num">{{ i + 1 }}</span><UserAvatar role="user" :avatar-url="r.avatar" :size="26" /><b>{{ r.name }}</b><em class="num">{{ r.score }}</em></li></ol>
            <p v-else class="none">还没有人上榜，第一名等你</p>
          </div>
        </section>
      </div>
    </Transition>

    <BaseDialog :open="settings" title="操作设置" @close="settings = false">
      <div class="prefs">
        <p v-if="online" class="note">对战不会暂停，设置完尽快回来。</p>
        <div><h3>触屏操作</h3><SegmentedControl v-model="touchModel" block label="触屏操作" :options="[{ value: 'both', label: '按键和手势' }, { value: 'keys', label: '只用按键' }, { value: 'swipe', label: '只用手势' }]" /><p>{{ TOUCH_TEXT[touch] }}</p></div>
        <div><h3>键盘</h3><dl class="keys"><div v-for="[k, text] in HELP" :key="k"><dt><kbd>{{ k }}</kbd></dt><dd>{{ text }}</dd></div></dl></div>
      </div>
    </BaseDialog>
  </div>
</template>

<style scoped>
.tetris { container: tetris / size; position: relative; isolation: isolate; height: 100%; min-height: 0; overflow: hidden; }
.layout { display: grid; grid-template: 'mine center queue' minmax(0, 1fr) / minmax(0, 1fr) auto minmax(0, 1fr); gap: 10px 22px; height: 100%; padding: 12px 18px 18px; }
.duo .layout { grid-template: 'mine center queue rival' minmax(0, 1fr) / minmax(0, 1fr) auto auto minmax(0, 1fr); }
aside { min-width: 0; min-height: 0; overflow: hidden; }
.mine { grid-area: mine; justify-self: end; display: flex; flex-direction: column; gap: 16px; width: min(100%, 150px); }
.plate { flex: none; overflow: hidden; color: var(--text-h); font-size: 15px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.slot { flex: none; display: grid; gap: 8px; width: 100%; padding: 10px 14px 14px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); text-align: left; touch-action: manipulation; }
.slot:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.slot small, .queue > small { font-size: 12px; line-height: 1.3; color: var(--text); }
.slot .mino { width: min(100%, 92px); margin: 0 auto; }
dl { display: grid; gap: 12px; margin: 0; } dt { font-size: 12px; line-height: 1.35; } dd { margin: 0; color: var(--text-h); font-size: 19px; font-weight: 700; line-height: 1.25; } .big { font-size: 25px; }
.streak { flex: none; font-size: 13px; line-height: 1.4; color: var(--text-faint); } .hot { color: var(--warning); font-weight: 700; }
.tip { font-size: 13px; line-height: 1.6; } .tip.warn { color: var(--danger); font-weight: 600; }
.tools { display: flex; flex-wrap: wrap; gap: 4px; margin: auto 0 0 -8px; } .tools .icon-button:disabled { opacity: .35; }

.center { grid-area: center; position: relative; min-height: 0; }
.screen { position: relative; margin: 0 auto; border-radius: 6px; --rim: 7px; box-shadow: 0 0 0 1.5px var(--line), 0 0 0 var(--rim) var(--rim-c), 0 0 0 calc(var(--rim) + 1.5px) var(--line), 0 20px 30px -10px #26180c73; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
/* 木框只用投影画，不占版面：场地大小由 Stage.fit 量出来 */
.tetris { --line: var(--ink); --rim-c: var(--wood-mid); }
[data-theme='dark'] .tetris { --line: #0d0b09; --rim-c: var(--wood-dark); }
canvas { max-width: none; border-radius: 6px; }
.status { position: absolute; z-index: 2; top: 6px; left: 50%; display: flex; align-items: center; justify-content: center; gap: 5px; width: max-content; max-width: calc(100% - 12px); padding: 3px 11px; border-radius: 99px; background: rgba(28, 22, 17, .74); color: #f0e3cd; font-size: 12px; line-height: 1.5; text-align: center; pointer-events: none; transform: translateX(-50%); }
.status.warn { background: #b92f2a; color: var(--on-accent); }
.pops { position: absolute; z-index: 3; top: 24%; left: 0; right: 0; display: grid; justify-items: center; gap: 2px; pointer-events: none; }
.pops b { color: var(--ivory); font-size: clamp(17px, 4.4cqh, 30px); font-weight: 800; line-height: 1.25; white-space: nowrap; text-shadow: 0 0 3px #1c1611, 0 2px 0 #1c1611, 0 2px 10px #1c1611cc; }
.pops .is-spin { color: #f0b9d8; } .pops .is-quad { color: #a9e3df; } .pops .is-back { color: #f6d365; font-size: clamp(14px, 3.3cqh, 22px); } .pops .is-combo { color: #f2ae66; font-size: clamp(14px, 3.3cqh, 22px); } .pops .is-level { color: #a9d98f; }
.pop-enter-active { transition: transform .26s var(--ease-spring), opacity .12s; } .pop-enter-from { opacity: 0; transform: scale(.5); } .pop-leave-active { position: absolute; transition: transform .24s ease-in, opacity .24s; } .pop-leave-to { opacity: 0; transform: translateY(-22px); }
.count { position: absolute; z-index: 2; inset: 0; display: grid; place-items: center; color: var(--ivory); font-size: clamp(64px, 18cqh, 120px); line-height: 1; text-shadow: 0 3px 0 #1c1611, 0 4px 24px #1c1611cc; pointer-events: none; }
.word { font-size: clamp(34px, 9cqh, 60px); }
.beat-enter-active { transition: transform .26s var(--ease-spring), opacity .12s; } .beat-enter-from { opacity: 0; transform: scale(1.5); } .beat-leave-active { transition: opacity .08s; } .beat-leave-to { opacity: 0; }
.cover { position: absolute; z-index: 4; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 10px; border-radius: 6px; text-align: center; } .cover b { color: var(--ivory); font-size: 20px; } .cover small { color: #d6cab4; font-size: 12.5px; }

.queue { grid-area: queue; display: flex; flex-direction: column; align-items: flex-start; gap: clamp(8px, 2cqh, 18px); }
.queue .mino { flex: none; width: auto; height: clamp(15px, 6cqh, 42px); }
.help { gap: 7px; margin-top: auto; } .help div, .keys div { display: flex; align-items: center; gap: 10px; } .help dt, .keys dt { flex: none; width: 84px; white-space: nowrap; } .help dd, .keys dd { font-size: 12.5px; font-weight: 400; line-height: 1.5; color: var(--text); white-space: nowrap; }
kbd { display: inline-block; padding: 2px 8px; border: 1.5px solid var(--border-strong); border-bottom-width: 2px; border-radius: 6px; background: var(--surface); color: var(--text-h); font: 600 11.5px/1.5 var(--mono); }
.rival { grid-area: rival; display: flex; flex-direction: column; gap: 6px; width: min(100%, 230px); padding-left: clamp(0px, 2cqw, 28px); }
.rival .field { flex: 0 1 auto; width: min(100%, 27cqh); aspect-ratio: 10.55 / 20; } .rival .streak { padding-top: 4px; }
.lost .field { opacity: .4; filter: grayscale(1); }
.tally { color: var(--text-h); font-size: 17px; font-weight: 700; line-height: 1.3; } .tally small { margin-left: 3px; font-size: 12px; font-weight: 400; color: var(--text); }
.touchable .help { display: none; }
.swipe { display: none; }

/* 竖屏：场地居中尽量大，两侧窄列，按键在下 */
.tall .layout, .tall.duo .layout { grid-template: 'mine center queue' auto 'mine center rival' minmax(0, 1fr) 'pad pad pad' auto / minmax(0, 1fr) auto minmax(0, 1fr); gap: 8px 10px; padding: 6px 8px max(10px, env(safe-area-inset-bottom)); }
/* 竖屏两侧只有 10px 空隙，木框收窄 */
.tall .screen { --rim: 4px; }
.tall .layout > .pad { margin-top: 3px; }
.tall .layout:not(.duo *) { grid-template: 'mine center queue' minmax(0, 1fr) 'pad pad pad' auto / minmax(0, 1fr) auto minmax(0, 1fr); }
.tall .layout > .pad, .tall .swipe { grid-area: pad; }
.tall .mine { gap: clamp(5px, 1.4cqh, 12px); width: min(100%, 130px); }
.tall .queue, .tall .rival { justify-self: start; width: min(100%, 130px); }
.tall .plate { font-size: 12.5px; }
.tall .slot { gap: 4px; padding: 6px 6px 8px; border-radius: 11px; }
.tall .slot small, .tall .queue > small { font-size: 11px; }
.tall dl { gap: clamp(2px, .9cqh, 8px); }
.tall dt { font-size: 11px; line-height: 1.25; }
.tall dd { font-size: 14px; line-height: 1.2; }
.tall .big { font-size: 15px; }
.tall .long { font-size: 12.5px; letter-spacing: -.03em; }
.tall .streak { font-size: 11.5px; }
.tall .tip { display: none; }
.tall .tools { flex-direction: column; margin-left: 0; gap: 0; }
.tall .redo { display: none; }
.tall .queue { align-items: center; gap: clamp(4px, 1.2cqh, 10px); }
.tall .queue .mino { width: min(100%, 48px); height: auto; }
.tall .rival { align-items: stretch; gap: 3px; padding: 0; }
.tall .rival .plate, .tall .rival .streak, .tall .tally { text-align: center; }
.tall .rival .field { width: 100%; }
.tall .tally { font-size: 13px; }
.tall .status { top: 4px; padding: 2px 8px; font-size: 11px; }
.tall .swipe { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 12px; }
/* 手机横屏：左右手各一组按键夹着场地 */
.flat.with-pad .layout { grid-template: 'keep mine center queue padr' auto 'padl mine center queue padr' minmax(0, 1fr) / auto minmax(0, 1fr) auto minmax(0, 1fr) auto; }
.flat.with-pad.duo .layout { grid-template: 'keep mine center queue rival padr' auto 'padl mine center queue rival padr' minmax(0, 1fr) / auto minmax(0, 1fr) auto auto minmax(0, 1fr) auto; }
@container tetris (max-height: 420px) {
  .flat .screen { --rim: 4px; }
  .flat .layout, .flat.duo .layout { gap: 6px 12px; padding: 6px 10px 8px; }
  .flat .mine { gap: 5px; width: min(100%, 84px); }
  .flat .slot { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px; padding: 4px 7px; }
  .flat .slot .mino { width: 44px; margin: 0; }
  .flat .plate { font-size: 12px; }
  .flat dl { grid-template-columns: 1fr 1fr; gap: 2px 8px; }
  .flat dl > div:first-child { grid-column: span 2; }
  .flat dt { font-size: 11px; line-height: 1.2; }
  .flat dd { font-size: 13px; line-height: 1.2; }
  .flat .big { font-size: 16px; }
  .flat .streak { font-size: 11px; }
  .flat .help, .flat .redo, .flat .tip { display: none; }
  .flat .tools { gap: 0; }
  .flat .queue { gap: 5px; }
  .flat .queue > small { font-size: 11px; }
  .flat .rival { gap: 2px; padding: 0; }
  .flat .tally { font-size: 12.5px; }
  .flat .status { font-size: 11px; padding: 1px 8px; }
  /* 窄横屏两侧放不下按键，仍是按键在下：左列要压矮，不然「操作设置」会被左移键盖住 */
  .tall .mine { gap: 4px; }
  .tall .slot { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px; padding: 4px 7px; }
  .tall .slot .mino { width: 44px; margin: 0; }
  .tall dl { grid-template-columns: 1fr 1fr; gap: 2px 8px; }
  .tall dl > div:first-child { grid-column: span 2; }
  .tall .tools { flex-direction: row; }
  .flat .cover { gap: 7px; }
  .flat .cover b { font-size: 15px; }
  .flat .cover small { display: none; }
}

.sheet { position: absolute; z-index: 10; inset: 0; display: grid; place-items: center; padding: 14px; background: color-mix(in srgb, var(--canvas) 62%, transparent); backdrop-filter: blur(4px); }
.sheet .card { display: flex; flex-direction: column; gap: 14px; width: min(360px, 100%); max-height: 100%; min-height: 0; padding: 24px 26px 18px; overflow: auto; box-shadow: var(--shadow-3); }
.sum { flex: none; display: grid; justify-items: center; gap: 4px; }
.sum > small { font-size: 15px; font-weight: 600; color: var(--accent); } .sum .record { color: var(--warning); }
.sum strong { color: var(--text-h); font-size: 50px; line-height: 1.1; letter-spacing: -.03em; } .sheet p { font-size: 14px; } .sheet p b { color: var(--text-h); }
.sum .failed { color: var(--danger); } .sum > .ui-button { margin-top: 12px; }
.ranks { display: flex; flex-direction: column; min-height: 0; }
h2 { display: flex; align-items: center; gap: 7px; font-size: 15px; } h2 svg { color: var(--warning); }
ol { flex: 1 1 auto; min-height: 84px; max-height: 260px; margin: 4px 0 0; padding: 0; overflow: auto; list-style: none; }
li { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px; } li.self { background: var(--accent-bg); } li > span:first-child { width: 20px; font-size: 13px; color: var(--text-faint); }
li b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; } li em { color: var(--text-h); font-size: 15px; font-style: normal; font-weight: 700; }
.sheet-enter-active { transition: opacity .2s; } .sheet-enter-active .card { transition: transform .34s var(--ease-spring); } .sheet-enter-from { opacity: 0; } .sheet-enter-from .card { transform: scale(.88); }
@container tetris (max-height: 420px) { .sheet .card { flex-direction: row; align-items: stretch; gap: 26px; width: min(560px, 100%); padding: 16px 22px; } .sum { flex: 1 1 0; align-content: center; } .ranks { flex: 1 1 0; } .sum strong { font-size: 36px; } .sum > .ui-button { margin-top: 6px; } ol { min-height: 0; } }

.prefs { display: grid; gap: 26px; } h3 { margin-bottom: 10px; font-size: 15px; } .prefs p { margin-top: 10px; font-size: 13.5px; } .prefs .note { margin: 0; color: var(--warning); } .keys { gap: 9px; }
</style>
