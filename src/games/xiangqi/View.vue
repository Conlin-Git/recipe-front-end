<script setup lang="ts">
import { ChevronUp, Flag, Handshake, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import { vAnchor } from '../social/anchor'
import BoardArt from './BoardArt.vue'
import Disc from './Disc.vue'
import { offerWait, reasonOf, riverFiles, signals, seatOf, sideAt, type EndKind, type XiangqiAction, type XiangqiState } from './engine'
import { cramped, geometry, WIDE } from './geometry'
import MoveList from './MoveList.vue'
import { CELLS, colOf, kingAt, lead, legalMoves, ODDS, opening, rowOf, sideName, sideOf, toOf, whyNot, type Side } from './rules'

const props = defineProps<{ session: GameSession<XiangqiState, XiangqiAction>; conn: unknown }>()
const s = computed(() => props.session.state)
const replaying = computed(() => props.session.mode === 'replay')
const mySide = computed<Side | null>(() => (props.session.mySeat === null ? null : sideAt(s.value, props.session.mySeat)))

// ---------------- 摆放：我执黑时整盘翻转 ----------------
const bottom = computed<Side>(() => {
  // 同屏两个人共用一块屏，来回翻转反而看不清，固定红方在下
  if (s.value.hotseat) return 1
  if (mySide.value !== null) return mySide.value
  // 复盘没有「我」：单机局按真人的方向摆
  const humans = props.session.players.filter((p) => p.kind === 'human')
  return humans.length === 1 ? sideAt(s.value, humans[0]!.seat) : 1
})
const flipped = computed(() => bottom.value < 0)
const turnAt = (at: number) => (flipped.value ? CELLS - 1 - at : at)
const place = (at: number) => ({ '--x': colOf(turnAt(at)), '--y': rowOf(turnAt(at)) })
const cells = Array.from({ length: CELLS }, (_, at) => at)

const root = ref<HTMLElement | null>(null)
const board = ref<HTMLElement | null>(null)
/** 高度不够时去掉路数，竖屏再把两边的名牌并成一行，保证格子够大 */
const slim = ref(false)
const tight = ref(false)
const geo = computed(() => geometry(slim.value))
/** 棋格在整块木板里的位置（比例）：边上写不写路数会让木板高矮不同，两边屏幕要按格子对齐 */
const frame = computed(() => [(geo.value.ox - 50) / geo.value.width, (geo.value.oy - 50) / geo.value.height, 900 / geo.value.width, 1000 / geo.value.height].map((n) => n.toFixed(4)).join(' '))
const deckVars = computed(() => ({ '--ratio': geo.value.width / geo.value.height, '--oy': geo.value.oy / 100 - 0.5 }))
function fit() {
  const w = root.value?.clientWidth ?? 0, h = root.value?.clientHeight ?? 0
  if (!w || !h) return
  slim.value = cramped(w, h)
  tight.value = slim.value && w / h < WIDE
}
const sizer = new ResizeObserver(fit)
onMounted(() => { fit(); sizer.observe(root.value!) })
onBeforeUnmount(() => sizer.disconnect())

interface Man { id: number; piece: number; at: number }
/** 从开局把棋谱走一遍，给每个子一个固定编号（它的起始位置），这样移动时是同一个元素在滑 */
const men = computed(() => {
  const now = new Map<number, Man>()
  opening(s.value.odds).forEach((piece, at) => { if (piece) now.set(at, { id: at, piece, at }) })
  for (const m of s.value.moves) {
    const man = now.get(m.from)
    now.delete(m.from)
    if (man) now.set(m.to, { ...man, at: m.to })
  }
  return [...now.values()].sort((a, b) => a.id - b.id)
})
const last = computed(() => s.value.moves.at(-1) ?? null)
const turnSide = computed(() => sideAt(s.value, s.value.turn))
/** 正被将军的将帅在哪；认输、议和之后不再发光 */
const alarm = computed(() => (last.value?.check && (!s.value.over || s.value.over.kind === 'mate') ? kingAt(s.value.board, turnSide.value) : -1))

// ---------------- 两边的名牌与吃掉的子 ----------------
/** 吃子区从值钱的排起：车炮马相仕兵 */
const RANK = [0, 7, 2, 3, 4, 6, 5, 1]
const camps = computed(() => ([-bottom.value, bottom.value] as Side[]).map((side, i) => {
  const player = props.session.players[seatOf(s.value, side)]
  const loot = s.value.moves.flatMap((m, k) => (m.taken && sideOf(m.piece) === side ? [{ k, piece: m.taken }] : [])).sort((a, b) => RANK[Math.abs(b.piece)]! - RANK[Math.abs(a.piece)]! || a.k - b.k)
  return { side, player, loot, area: i ? 'me' : 'opp', more: lead(s.value.board, side), files: s.value.river ? riverFiles(s.value.board, side) : 0 }
}))
const tenth = (n: number) => `+${n / 10}`

// ---------------- 选子、落子、拖动 ----------------
const chosen = ref<number | null>(null)
const drag = ref<{ at: number; x: number; y: number; dx: number; dy: number; moved: boolean; again: boolean; touch: boolean } | null>(null)
/** 已经发出、还没得到确认的一步：先把子摆过去，联机时不会弹回原位再走 */
const pending = ref<{ from: number; to: number; since: number; dragged: boolean } | null>(null)
const canPlay = computed(() => props.session.isMyTurn && !props.session.busy && s.value.offer === null && !s.value.over && !replaying.value)
const targets = computed(() => new Set(canPlay.value && chosen.value !== null ? legalMoves(s.value.board, mySide.value!, chosen.value).map(toOf) : []))
const mine = (at: number) => (s.value.board[at] ?? 0) * (mySide.value ?? 0) > 0

const say = ref<{ text: string; id: number } | null>(null)
let sayTimer: ReturnType<typeof setTimeout> | undefined
function tell(text: string, wrong = true) {
  say.value = { text, id: (say.value?.id ?? 0) + 1 }
  clearTimeout(sayTimer)
  sayTimer = setTimeout(() => { say.value = null }, 2600)
  if (wrong) play('error')
}

const unitOf = () => (board.value!.clientWidth / geo.value.width) * 100
/** 画面坐标（以格为单位）对应哪一格。格子太小时手指点不准，就近吸到能操作的位置上 */
function pick(fx: number, fy: number, touch: boolean): number | null {
  const x = Math.round(fx), y = Math.round(fy), unit = unitOf()
  const exact = x >= 0 && x < 9 && y >= 0 && y < 10 ? turnAt(y * 9 + x) : null
  if (!touch || unit >= 36 || !canPlay.value || (exact !== null && (mine(exact) || targets.value.has(exact)))) return exact
  let best = exact, near = 22 / unit
  for (const at of cells) {
    if (!targets.value.has(at) && !(mine(at) && !drag.value)) continue
    const away = Math.hypot(colOf(turnAt(at)) - fx, rowOf(turnAt(at)) - fy)
    if (away < near) { near = away; best = at }
  }
  return best
}
function locate(e: PointerEvent) {
  const r = board.value!.getBoundingClientRect(), unit = unitOf()
  return pick((e.clientX - r.left) / unit - geo.value.ox / 100, (e.clientY - r.top) / unit - geo.value.oy / 100, e.pointerType !== 'mouse')
}
/** 拖动时看的是棋子中心落在哪，不是指针在哪；亮起的落点就是松手会走的地方 */
const aim = computed(() => {
  const d = drag.value
  return d?.moved && board.value ? pick(colOf(turnAt(d.at)) + d.dx / unitOf(), rowOf(turnAt(d.at)) + d.dy / unitOf(), d.touch) : null
})
function refuse(at: number) {
  if (props.session.mySeat === null || replaying.value || s.value.over || !s.value.board[at]) return
  if (s.value.offer !== null) tell(s.value.offer === props.session.mySeat ? '已经提和，等对方答复' : '先答复对方的提和')
  else if (!props.session.isMyTurn) tell('还没轮到你，等对方走完')
}
function onDown(e: PointerEvent) {
  if (!e.isPrimary || e.button) return
  const at = locate(e)
  if (at === null) { chosen.value = null; return }
  if (!canPlay.value) { refuse(at); return }
  if (mine(at)) {
    drag.value = { at, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false, again: chosen.value === at, touch: e.pointerType !== 'mouse' }
    if (chosen.value !== at) { chosen.value = at; play('tick'); explainStuck(at) }
    board.value!.setPointerCapture(e.pointerId)
    return
  }
  if (chosen.value !== null) attempt(chosen.value, at)
  else if (s.value.board[at]) tell('这是对方的棋子，先点自己的')
}
function explainStuck(at: number) {
  if (!targets.value.size) tell(last.value?.check ? '正被将军，动这个子解不了' : legalAlone(at) ? '这个子一动就会被将军' : '这个子现在没有地方可走', false)
}
/** 只看走法本身走得动，是因为会露将才不能走 */
const legalAlone = (at: number) => cells.some((to) => { const why = whyNot(s.value.board, mySide.value!, at, to); return why === '走了会被将军' || why === '走了会和对方的将帅照面' })
function onMove(e: PointerEvent) {
  const d = drag.value
  if (!d) return
  const dx = e.clientX - d.x, dy = e.clientY - d.y
  if (d.moved || Math.hypot(dx, dy) > 7) drag.value = { ...d, dx, dy, moved: true }
}
function onUp() {
  const d = drag.value, to = aim.value
  if (!d) return
  drag.value = null
  if (!d.moved) { if (d.again) chosen.value = null; return }
  if (to !== null && to !== d.at) attempt(d.at, to, true)
}
function attempt(from: number, to: number, dragged = false) {
  const why = whyNot(s.value.board, mySide.value!, from, to)
  if (why) { tell(why); return }
  const before = s.value
  pending.value = { from, to, since: performance.now(), dragged }
  chosen.value = null
  say.value = null
  vibrate(10)
  props.session.dispatch({ type: 'move', from, to })
  hold()
  // 没发出去（例如断线）就摆回原位
  if (!props.session.busy && s.value === before) pending.value = null
}
watch(() => props.session.busy, (busy) => { if (!busy) pending.value = null })
/** 联机时这一步先摆给自己看：被吃的子留在原地，等确认了再演飞进吃子区 */
function hold() {
  const k = s.value.moves.length - 1, taken = s.value.moves[k]?.taken
  if (!props.session.previewing || !taken || document.hidden || reducedMotion()) return
  settle()
  victim.value = { piece: taken, at: s.value.moves[k]!.to }
  flying.value = k
}
watch(s, () => {
  if (props.session.previewing) { chosen.value = null; drag.value = null; sure.value = false; return }
  // 没走成、退回来了：留在原地的那枚本来就在，不用再垫。断线重连补回来的局面不带事件，没有演出在跑，也直接收进吃子区
  if (flying.value !== null && (flying.value >= s.value.moves.length || !timers.size)) victim.value = flying.value = null
  pending.value = null; chosen.value = null; drag.value = null; sure.value = false
})
/** 每个子现在画在哪：拖动中的跟手，已发出的先摆到落点 */
const spotOf = (man: Man) => place(pending.value?.from === man.at ? pending.value.to : man.at)
const offset = (man: Man) => (drag.value?.moved && drag.value.at === man.at ? { '--dx': `${drag.value.dx}px`, '--dy': `${drag.value.dy}px` } : {})

// ---------------- 提和与认输 ----------------
const sure = ref(false)
let sureTimer: ReturnType<typeof setTimeout> | undefined
function resign() {
  clearTimeout(sureTimer)
  if (sure.value) { sure.value = false; props.session.dispatch({ type: 'resign' }); return }
  sure.value = true
  sureTimer = setTimeout(() => { sure.value = false }, 3000)
}
const wait = computed(() => (props.session.mySeat === null ? 0 : offerWait(s.value, props.session.mySeat)))
function offer() {
  if (!props.session.isMyTurn) tell('轮到你走的时候才能提和')
  else if (wait.value) tell(`刚提过和，再走 ${wait.value} 回合才能再提`)
  else props.session.dispatch({ type: 'offer' })
}
const asked = computed(() => s.value.offer !== null && props.session.isMyTurn)
const seated = computed(() => props.session.mySeat !== null && !replaying.value && !s.value.over)

// ---------------- 演出：都是锦上添花，局面本身只看 state ----------------
const victim = ref<{ piece: number; at: number } | null>(null)
/** 还在飞往吃子区的那一枚（棋谱序号） */
const flying = ref<number | null>(null)
const landed = ref<number | null>(null)
const flash = ref<{ text: string; big: boolean; id: number } | null>(null)
const quake = ref(false)
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(ms: number, fn: () => void) { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
/** 新的一步来了：上一步没演完的直接收掉 */
function settle() { timers.forEach(clearTimeout); timers.clear(); victim.value = flying.value = landed.value = flash.value = say.value = null; quake.value = false }
function shout(text: string, big: boolean, ms: number) { flash.value = { text, big, id: Date.now() }; later(ms, () => { flash.value = null }) }
const BANNER: Record<EndKind, string> = { river: '军令', signal: '烽火', mate: '绝杀', stale: '困毙', resign: '认输', perpetual: '长将判负', repeat: '和棋', quiet: '和棋', bare: '和棋', agreed: '和棋' }

props.session.onEvents((events, state) => {
  settle()
  const quick = document.hidden || reducedMotion()
  let glide = 0
  for (const e of events) {
    if (e.type === 'move') {
      // 等棋子滑到位再落子；自己拖过去的、联机时已经先滑了一段的，相应少等
      const p = pending.value
      glide = quick ? 0 : p?.dragged ? 60 : Math.max(60, 240 - (p ? performance.now() - p.since : 0))
      const k = state.moves.length - 1
      if (e.taken && !quick) { victim.value = { piece: e.taken, at: e.to }; flying.value = k }
      later(glide, () => {
        play('wood')
        landed.value = e.to
        if (e.taken) { play('stamp'); void carry(k) }
        if (e.check && !state.over) { play('combo', 3); shout(e.double ? '双将' : '将军', false, 900) }
      })
      later(glide + 320, () => { landed.value = null })
    }
    if (e.type === 'over') later(glide + 160, () => {
      if (e.kind === 'mate' || e.kind === 'stale') { quake.value = !quick; play('stamp'); play('combo', 6); vibrate([20, 40, 30]) }
      shout(BANNER[e.kind as EndKind], true, 2000)
    })
    if (e.type === 'offer') play('notify')
    if (e.type === 'declined') tell(`${sideName(sideAt(state, e.seat))}不同意和棋，继续下`, false)
  }
})
/** 被吃的子缩小飞进吃子区 */
async function carry(k: number) {
  const from = board.value?.querySelector('.victim .disc') ?? null, to = root.value?.querySelector(`[data-loot="${k}"] .disc`) ?? null
  const flight = flyTo(from, to, { duration: 420 })
  victim.value = null
  await Promise.race([flight, new Promise((r) => setTimeout(r, 620))])
  if (flying.value === k) flying.value = null
}
onBeforeUnmount(() => { timers.forEach(clearTimeout); clearTimeout(sayTimer); clearTimeout(sureTimer) })

// ---------------- 收尾与提示 ----------------
/** 结算弹窗出来以后，宽屏给「查看结果」按钮让出底部，免得压住棋子 */
const ended = ref(!!s.value.over && !replaying.value)
watch(() => s.value.over, (over) => { if (!over) ended.value = false; else if (!replaying.value) later(2600, () => { ended.value = !!s.value.over }) })
const open = ref(false)
const lastText = computed(() => (last.value ? `${Math.ceil(s.value.moves.length / 2)}. ${last.value.text}` : '还没落子'))
/** 让子局开局先说清楚少了什么 */
const odds = computed(() => (s.value.odds && s.value.odds !== 'none' && !s.value.moves.length ? `红方${ODDS[s.value.odds].name}，` : ''))
const nameAt = (seat: number) => props.session.players[seat]?.name ?? sideName(sideAt(s.value, seat))
const prompt = computed(() => {
  const st = s.value, side = sideName(turnSide.value)
  if (st.over) return reasonOf(st)
  if (replaying.value) return last.value ? `${sideName(sideOf(last.value.piece))}走了${last.value.text}` : `${odds.value || '开局，'}红方先走`
  if (st.offer !== null) return asked.value ? `${sideName(sideAt(st, st.offer))}提和，同意吗？` : `${st.offer === props.session.mySeat ? '已' : sideName(sideAt(st, st.offer))}提和，等${nameAt(1 - st.offer)}答复`
  if (!props.session.isMyTurn) return `${odds.value}${last.value?.check ? `${side}被将军，` : ''}等${nameAt(st.turn)}走棋`
  if (props.session.busy) return '正在落子…'
  const who = st.hotseat ? `轮到${side}` : `轮到你走，执${turnSide.value > 0 ? '红' : '黑'}`
  if (chosen.value !== null && targets.value.size) return [...targets.value].some((at) => st.board[at]) ? '点圆点落子，带圈的可以吃' : '点圆点落子，或直接拖过去'
  return last.value?.check ? `${st.hotseat ? side : '你'}被将军了，先解将` : `${odds.value}${who}`
})
const hot = computed(() => !s.value.over && !!last.value?.check && props.session.isMyTurn)
const label = computed(() => `中国象棋棋盘，已走 ${s.value.moves.length} 步${last.value ? `，上一步${last.value.text}` : ''}`)
</script>

<template>
  <div ref="root" class="xq"><div class="deck" :class="{ replaying, ended, tight }" :style="deckVars">
    <section v-for="c in camps" :key="c.side" v-anchor.main="c.player?.id" class="camp" :class="[c.area, { on: !s.over && turnSide === c.side, many: c.loot.length > 4 }]">
      <i class="dot" :class="{ red: c.side > 0 }" /><b class="name">{{ sideName(c.side) }}<small>{{ c.player?.name }}</small></b>
      <span v-if="s.river" class="more" data-tip-tap tabindex="0" :data-tip="`渡河军令|回合开始时守住 ${s.river} 路过河兵卒且未被将军即胜。`">{{ c.files >= s.river && c.side !== turnSide ? '守到下手' : `河${c.files}/${s.river}` }}</span>
      <span v-if="s.palace" class="more" data-tip-tap tabindex="0" data-tip="九宫烽火|两枚不同的兵卒抵达对方九宫中心即胜。棋谱记录兵卒起始路数。">烽{{ signals(s.moves, c.side).size }}/2</span>
      <span class="loot" :aria-label="`${sideName(c.side)}吃掉 ${c.loot.length} 子`"><span v-for="l in c.loot" :key="l.k" class="mini" :class="{ away: flying === l.k }" :data-loot="l.k"><Disc :piece="l.piece" /></span></span>
      <span v-if="c.more > 0" class="more" data-tip="子力差|车 9、炮 4.5、马 4、仕相 2、兵 1，过河兵算 2"><RollingNumber :value="c.more" :format="tenth" /></span>
    </section>

    <div class="hold">
      <div ref="board" class="board" data-tour="step-1" data-open-zone="board" :data-open-frame="frame" :data-open-turn="flipped ? '' : undefined" :class="{ quake, live: canPlay }" role="img" :aria-label="label" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="drag = null" @contextmenu.prevent>
        <BoardArt :key="geo.height" :flipped="flipped" :geo="geo" :numbered="!slim" />
        <template v-if="s.palace"><i v-for="at in [13, 76]" :key="'signal'+at" class="cell signal" :style="place(at)" /></template>
        <i v-for="at in cells" :key="at" class="cell" :data-at="at" :style="place(at)" :class="{ from: last?.from === at, to: last?.to === at, go: targets.has(at), eat: targets.has(at) && s.board[at], aim: aim === at && targets.has(at) }" />
        <span v-if="victim" class="man victim" :style="place(victim.at)"><Disc :piece="victim.piece" /></span>
        <span v-for="m in men" :key="m.id" class="man" :class="{ held: chosen === m.at, dragging: drag?.moved && drag.at === m.at, finger: drag?.touch, fresh: last?.to === m.at || pending?.from === m.at, land: landed === m.at, alarm: alarm === m.at }" :style="[spotOf(m), offset(m)]"><Disc :piece="m.piece" /></span>
        <span v-if="flash" :key="flash.id" class="flash" :class="{ big: flash.big }" role="status"><b>{{ flash.text }}</b></span>
      </div>
    </div>

    <p :key="say?.id ?? 0" class="note" data-tour="step-2" :class="{ hot: hot && !say, no: say }" aria-live="polite">{{ say?.text ?? prompt }}</p>
    <div class="log" data-tour="step-3" :class="{ open }">
      <header><b>棋谱</b><span class="num">{{ Math.ceil(s.moves.length / 2) }} 回合</span><button class="icon-button shut" type="button" aria-label="收起棋谱" @click="open = false"><X :size="18" /></button></header>
      <MoveList class="list" :moves="s.moves" />
    </div>
    <button class="line" type="button" data-tour="step-3" :aria-expanded="open" aria-label="展开棋谱" @click="open = !open"><span>{{ lastText }}</span><ChevronUp :size="15" /></button>
    <div class="acts">
      <template v-if="seated">
        <template v-if="asked">
          <UiButton size="sm" data-act="decline" @click="session.dispatch({ type: 'answer', accept: false })">继续下</UiButton>
          <UiButton size="sm" variant="primary" data-act="accept" @click="session.dispatch({ type: 'answer', accept: true })"><Handshake :size="15" />同意和棋</UiButton>
        </template>
        <template v-else>
          <UiButton size="sm" data-act="offer" :class="{ dim: !session.isMyTurn || wait }" @click="offer"><Handshake :size="15" />提和</UiButton>
          <UiButton size="sm" :variant="sure ? 'danger' : 'ghost'" @click="resign"><Flag :size="15" />{{ sure ? '确定认输？' : '认输' }}</UiButton>
        </template>
      </template>
    </div>
  </div></div>
</template>

<style scoped>
.xq {
  --xq-a: #ecc892; --xq-b: #e2b574; --xq-c: #d6a45f; --xq-rim-a: #a9773d; --xq-rim-b: #8c6239; --xq-line: #6b4e38; --xq-ink: #6b4e38; --xq-mark: #1f6246; --xq-go: #2d7353;
  position: relative; height: 100%; overflow: hidden; container-type: size;
}
/* 夜间换胡桃木，线条改用浅金色，深色木头上才看得清 */
[data-theme='dark'] .xq { --xq-a: #7d5535; --xq-b: #6c4628; --xq-c: #5b391f; --xq-rim-a: #4a2e19; --xq-rim-b: #2f1c0e; --xq-line: #d9b57f; --xq-ink: #e6c795; --xq-mark: #a5d8ae; --xq-go: #7ec99b; }

/* ---------------- 竖排：手机竖屏和窄窗口 ---------------- */
/* --chrome 是棋盘以外几行的总高 */
.deck { --chrome: 142px; position: relative; display: grid; grid-template: 'opp opp' auto 'board board' auto 'me me' auto 'note note' auto 'line acts' auto / 1fr auto; align-content: center; gap: 4px 8px; height: 100%; padding: 2px 0 max(4px, env(safe-area-inset-bottom)); }
.hold { grid-area: board; display: grid; place-items: center; }
.board { --w: min(100cqw, (100cqh - var(--chrome) - env(safe-area-inset-bottom, 0px)) * var(--ratio), 860px); position: relative; width: var(--w); aspect-ratio: var(--ratio); container-type: inline-size; touch-action: none; user-select: none; -webkit-user-select: none; }
.opp { grid-area: opp; } .me { grid-area: me; }
.note { grid-area: note; } .line { grid-area: line; } .acts { grid-area: acts; }

.camp { display: flex; align-items: center; gap: 8px; min-width: 0; height: 26px; padding: 0 12px; }
.dot { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 1.5px var(--border-strong); }
[data-theme='dark'] .dot { background: #0d0b09; box-shadow: 0 0 0 1.5px #a99e90; }
.dot.red, [data-theme='dark'] .dot.red { background: var(--accent); }
.name { flex: none; display: flex; align-items: baseline; gap: 6px; max-width: 46%; color: var(--text); font-size: 13px; font-weight: 600; line-height: 1.4; white-space: nowrap; }
.name small { overflow: hidden; color: var(--text); font-size: 12px; font-weight: 400; text-overflow: ellipsis; }
.on .name { color: var(--text-h); }
.on .dot { outline: 2px solid var(--brass); outline-offset: 3px; }
.loot { flex: 1; display: flex; align-items: center; min-width: 0; padding-left: 2px; font-size: 21px; }
/* 子多了自动叠紧，不会把一行撑破 */
.mini { flex: 0 1 .7em; min-width: 0; } .mini:last-child { flex: none; }
.away { visibility: hidden; }
.more { flex: none; padding: 0 8px; border-radius: 8px; background: var(--emerald-bg); color: var(--emerald); font-size: 12px; font-weight: 700; line-height: 20px; }

/* ---------------- 棋盘 ---------------- */
.cell, .man, .flash { position: absolute; }
.cell.signal { border: 2px dashed var(--accent); border-radius: 50%; pointer-events: none; }
.cell, .man {
  --u: calc(100cqw / 9.16);
  left: calc(var(--u) * .08); top: calc(var(--u) * var(--oy)); width: var(--u); height: var(--u); pointer-events: none;
  /* 用百分比：窗口缩放时位置不变，不会引起棋子集体滑动 */
  translate: calc(var(--x) * 100% + var(--dx, 0px)) calc(var(--y) * 100% + var(--dy, 0px));
}
.live { cursor: pointer; }
.board :deep(.files) { --xq-file: 24px; }
.man { z-index: 2; display: grid; place-items: center; font-size: calc(var(--u) * .92); transition: translate .24s cubic-bezier(.35, .05, .25, 1); }
.man > * { transition: scale .2s var(--ease-spring), filter .2s; }
.fresh { z-index: 4; }
.victim { z-index: 3; transition: none; }
.held { z-index: 6; }
.held > * { scale: 1.1; filter: drop-shadow(0 .1em .1em #26180c80); }
.held::before { content: ''; position: absolute; inset: -3%; border-radius: 50%; box-shadow: 0 0 0 calc(var(--u) * .06) #c4821a, 0 0 calc(var(--u) * .3) calc(var(--u) * .08) #f6d365cc; }
.dragging { z-index: 9; transition: none; cursor: grabbing; }
.dragging > * { scale: 1.2; }
/* 手指会挡住棋子，放大一圈让字露出来 */
.dragging.finger > * { scale: 1.75; }
/* 上一步：起点留四角框和小圈，落点四角框 */
.from::before, .to::before {
  content: ''; position: absolute; inset: 2%; opacity: .95;
  --l: calc(var(--u) * .045); --k: calc(var(--u) * .2); --m: var(--xq-mark);
  background: linear-gradient(var(--m) 0 0) 0 0 / var(--k) var(--l), linear-gradient(var(--m) 0 0) 0 0 / var(--l) var(--k), linear-gradient(var(--m) 0 0) 100% 0 / var(--k) var(--l), linear-gradient(var(--m) 0 0) 100% 0 / var(--l) var(--k),
    linear-gradient(var(--m) 0 0) 0 100% / var(--k) var(--l), linear-gradient(var(--m) 0 0) 0 100% / var(--l) var(--k), linear-gradient(var(--m) 0 0) 100% 100% / var(--k) var(--l), linear-gradient(var(--m) 0 0) 100% 100% / var(--l) var(--k);
  background-repeat: no-repeat;
}
.from::before { inset: 14%; }
/* 能走的位置：空位实心圆点，能吃的套红圈 */
.go { z-index: 5; }
.go::after { content: ''; position: absolute; inset: 36%; border-radius: 50%; background: var(--xq-go); box-shadow: 0 0 0 calc(var(--u) * .04) #fffdf7cc, 0 1px 4px #26180c66; transition: scale .16s var(--ease-spring); }
.go.eat::after { inset: 0; background: none; border: calc(var(--u) * .07) solid #d94a2b; box-shadow: 0 0 0 calc(var(--u) * .025) #fffdf7aa, inset 0 0 0 calc(var(--u) * .025) #fffdf7aa; }
.go.aim::after { scale: 1.7; } .go.eat.aim::after { scale: 1.12; }
@media (prefers-reduced-motion: no-preference) {
  .go::after { animation: sprout .22s var(--ease-spring) backwards; }
  .land > * { animation: thud .26s var(--ease-out) backwards; }
  .alarm::before { animation: danger .8s ease-in-out infinite alternate; }
  .quake { animation: quake .52s var(--ease-out); }
}
@keyframes sprout { from { opacity: 0; scale: .2; } }
@keyframes thud { 0% { transform: scale(1.13); } 55% { transform: scale(.96); } 100% { transform: scale(1); } }
.alarm::before { content: ''; position: absolute; inset: -4%; border-radius: 50%; box-shadow: 0 0 0 calc(var(--u) * .06) #d94a2b, 0 0 calc(var(--u) * .4) calc(var(--u) * .12) #d94a2bb8; }
@keyframes danger { from { opacity: .45; scale: .96; } to { opacity: 1; scale: 1.06; } }
@keyframes quake { 12% { transform: translate(-7px, 3px); } 28% { transform: translate(6px, -3px); } 46% { transform: translate(-5px, 2px); } 66% { transform: translate(3px, -1px); } 84% { transform: translate(-1px, 0); } }
/* 棋盘中央的大字 */
.flash { z-index: 20; inset: 0; display: grid; place-items: center; pointer-events: none; }
.flash b {
  padding: .16em .7em .2em; border-radius: .3em; background: linear-gradient(90deg, #a6321800, #a63218ee 18% 82%, #a6321800); color: #fff3d6; font-size: calc(100cqw * .1); font-weight: 700; line-height: 1.3; letter-spacing: .16em; text-indent: .16em; white-space: nowrap; font-synthesis: weight; text-shadow: 0 .035em 0 #5c1a0b;
  font-family: 'Kaiti SC', STKaiti, KaiTi, 楷体, 'TW-Kai', 'BiauKai', 'AR PL UKai CN', 'LXGW WenKai', 'Songti SC', 'Noto Serif CJK SC', SimSun, serif; animation: shout .32s var(--ease-spring);
}
.flash.big b { width: 100%; font-size: calc(100cqw * .15); text-align: center; }
@keyframes shout { from { opacity: 0; transform: scale(1.7); } }

/* ---------------- 提示、棋谱、按钮 ---------------- */
.note { min-height: 24px; padding: 0 12px; color: var(--text-h); font-size: 14.5px; font-weight: 550; line-height: 24px; text-align: center; }
.note.hot { color: var(--danger); }
.note.no { color: var(--warning); animation: nudge .36s var(--ease-out); }
@keyframes nudge { 25% { transform: translateX(-5px); } 55% { transform: translateX(4px); } 80% { transform: translateX(-2px); } }
.acts { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-height: 40px; padding-right: 10px; }
.acts > * { min-height: 40px; }
.dim { opacity: .55; }
.line { justify-self: start; display: flex; align-items: center; gap: 4px; min-height: 40px; margin-left: 10px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.line:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.line svg { color: var(--text-faint); }
.log { position: absolute; z-index: 30; left: 10px; right: 10px; bottom: 54px; display: none; flex-direction: column; max-height: min(62cqh, 420px); padding: 8px 10px 10px; border: 1.5px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-3); }
.log.open { display: flex; animation: rise .26s var(--ease-out); }
@keyframes rise { from { opacity: 0; transform: translateY(14px); } }
.log header { flex: none; display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 6px; }
.log header b { color: var(--text-h); font-size: 14px; } .log header span { flex: 1; font-size: 12.5px; }
.list { flex: 1; }
.replaying .note, .replaying .line, .replaying .acts, .replaying .log { display: none; }
.replaying .board { --w: min(100cqw, (100cqh - 70px) * var(--ratio), 860px); }

/* 竖屏高度紧张：两边名牌并成一行，棋盘照样占满宽度 */
.tight { --chrome: 105px; grid-template: 'opp me' auto 'board board' auto 'note note' auto 'line acts' auto / minmax(0, 1fr) minmax(0, 1fr); gap: 3px 8px; }
.tight .name small, .tight .many .name { display: none; } .tight .loot { font-size: 19px; } .tight .camp { gap: 6px; padding: 0 10px; }
.tight .acts { justify-self: end; min-width: max-content; }
.tight.replaying .board { --w: min(100cqw, (100cqh - 36px) * var(--ratio)); }
/* 终局后底部中间会出现「查看结果」，留出 62px；胜负原因弹窗里有，地方不够就不重复写 */
.ended { --chrome: 164px; } .ended .line, .ended .acts { min-height: 62px; } .ended .line { align-self: center; min-height: 40px; }
.tight.ended { --chrome: 100px; } .tight.ended .note { display: none; }

/* ---------------- 横排：手机横屏和桌面，棋谱常驻右侧 ---------------- */
@container (min-aspect-ratio: 21/20) {
  .deck { grid-template: 'board opp' auto 'board log' 1fr 'board note' auto 'board acts' auto 'board me' auto / auto minmax(210px, 320px); justify-content: center; align-content: stretch; gap: 10px 26px; padding: 14px 20px; }
  .board, .replaying .board { --w: min((100cqh - 28px) * var(--ratio), 100cqw - 276px); }
  .ended:not(.replaying) .hold { place-items: start center; }
  .ended:not(.replaying) .board { --w: min((100cqh - 88px) * var(--ratio), 100cqw - 276px); }
  .camp { height: auto; min-height: 48px; flex-wrap: wrap; padding: 9px 14px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: var(--shadow-1); }
  .camp.on { border-color: var(--brass); }
  .name { flex: 1; max-width: none; font-size: 14px; }
  .loot { flex: 1 0 100%; order: 1; flex-wrap: wrap; min-height: 26px; padding: 0; font-size: 24px; }
  .mini, .mini:last-child { flex: none; width: .86em; }
  .log, .replaying .log { grid-area: log; position: static; display: flex; min-height: 0; max-height: none; padding: 8px 10px; border-color: var(--border); border-radius: 14px; box-shadow: var(--shadow-1); animation: none; }
  .log header { min-height: 32px; } .shut, .line { display: none; }
  .note { min-height: 44px; display: grid; place-items: center; padding: 4px 6px; font-size: 15.5px; line-height: 1.5; }
  .replaying .note { display: grid; }
  .acts, .ended .acts { min-height: 40px; justify-content: stretch; padding: 0; } .acts > * { flex: 1; }
}
/* 手机横屏：每一寸高度都给棋盘 */
@container (min-aspect-ratio: 21/20) and (max-height: 480px) {
  .deck { grid-template-columns: auto minmax(210px, 340px); gap: 5px 14px; padding: 3px 12px; }
  .board, .replaying .board, .ended:not(.replaying) .board { --w: min((100cqh - 6px) * var(--ratio), 100cqw - 250px); }
  .camp { flex-wrap: nowrap; min-height: 28px; padding: 2px 10px; border-radius: 9px; }
  .name { flex: none; max-width: 42%; font-size: 12.5px; } .loot { flex: 1; order: 0; flex-wrap: nowrap; min-height: 0; font-size: 19px; } .mini { flex: 0 1 .7em; width: auto; }
  .log { padding: 2px 6px; border-radius: 9px; } .log header { display: none; }
  .note { min-height: 24px; padding: 0; font-size: 13.5px; }
  .ended .acts { display: none; } .ended .me { margin-bottom: 60px; }
}
/* 复盘时更矮：只留棋盘、棋谱和两边的吃子 */
@container (min-aspect-ratio: 21/20) and (max-height: 230px) { .replaying .note, .replaying .acts { display: none; } .deck { gap: 3px 14px; } }
/* 棋盘小时路数放大，保证看得清；再小就把棋子的字放大、去掉圈 */
@container (max-width: 480px) { .board :deep(.files) { --xq-file: 29px; } }
@container (max-width: 200px) { .man :deep(b) { font-size: .8em; } .man :deep(.disc)::before { display: none; } }
.line, .acts, .acts :deep(.ui-button.sm) { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
