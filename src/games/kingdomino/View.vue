<script setup lang="ts">
import { Check, RotateCw, Trash2, Undo2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import PanZoom from '../../components/games/PanZoom.vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import { usePlacing } from '../shared/placing'
import type { Cell } from '../shared/polyomino'
import TilePreview from '../shared/TilePreview.vue'
import { vAnchor } from '../social/anchor'
import ArtDefs from './ArtDefs.vue'
import { dominoName, dominoOf } from './data'
import { bestGain, gainOf, ledger, orderOf, signed } from './explain'
import HalfArt from './HalfArt.vue'
import { mayPost } from './rules'
import Lane, { type Stand } from './Lane.vue'
import QuestMark from './QuestMark.vue'
import RealmBoard, { type Lit } from './RealmBoard.vue'
import { cellsOf, gridOf, HARMONY_BONUS, inHand, MIDDLE_BONUS, questName, seatOf, SHAPE, spotProblem, spotsFor, tallies, type KdAction, type KdState, type Spot } from './rules'
import Scenery from './Scenery.vue'
import { FINALE, PALETTE } from './theme'

const props = defineProps<{ session: GameSession<KdState, KdAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<KdState>(props.session.state)
const animating = ref(false)
/** 赢下那一刻：清点到最后一片时，赢家的城堡放两朵烟花，放完就撤掉。清点得久时也不再等，赶在结算弹窗之前放完 */
const won = useWin(() => props.session), cheering = ref(false)
let saluted = false
watch(won, (now) => { saluted = cheering.value = false; if (now) { if (animating.value) later(salute, FINALE - 100); else salute() } })
function salute() { if (!won.value || saluted) return; saluted = cheering.value = true; later(() => { cheering.value = false }, 1000) }
const cheers = (seat: Seat) => cheering.value && !!props.session.result?.winners.includes(seat)
/** 演出里手上地块的朝向；自己摆的时候用 placing.turn */
const carried = ref(0)
/** 地块已经飞出去，手上先空着 */
const away = ref(false)
const tossed = ref(false)
const leaving = ref('')
const landing = ref<{ seat: Seat; cells: Cell[] } | null>(null)
const fresh = ref(0)
const news = ref('')
const deltas = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
/** 终局清点：每座王国同时逐片点亮，rows 是已经数过的分 */
const count = shallowRef<{ rows: number[][]; lit: Array<Lit | null> } | null>(null)
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: KdState }> = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true, serial = 0
/** 积压的步子加快演出，不让人干等 */
const pace = () => (queue.length > 3 ? 0.35 : queue.length > 1 ? 0.65 : 1)
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const wait = (ms: number) => new Promise<void>((done) => later(done, ms))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration: duration * pace() }), wait(duration * pace() + 200)])
const find = (selector: string) => root.value?.querySelector(selector) ?? null
const skipping = () => document.hidden || queue.length > 6

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (state && !animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    for (const e of events) {
      // 页面在后台，或积压太多：不演了，直接追上
      if (skipping()) break
      await perform(e, state)
      if (!alive) return
    }
    away.value = tossed.value = false
    leaving.value = news.value = ''
    carried.value = 0
    landing.value = count.value = null
    shown.value = state
  }
  animating.value = false
  if (props.session.state) shown.value = props.session.state
}
function delta(seat: Seat, amount: number) {
  if (!amount) return
  const id = ++serial
  deltas.value = [...deltas.value, { id, seat, amount }]
  later(() => { deltas.value = deltas.value.filter((d) => d.id !== id) }, 1100)
}

async function perform(e: GameEvent, state: KdState) {
  const mine = e.seat === props.session.mySeat
  if (e.type === 'pick') {
    const from = find(`[data-king="${e.step}"]`), to = find(`[data-next="${e.id}"] .base`)
    const flight = fly(from, to, 460)
    leaving.value = stands.value.row[e.step]?.key ?? ''
    await flight
    play('wood')
    if (mine) vibrate(8)
    // 这一列刚好选完时，它已经变成了「本轮」：先让人看清最后一个国王站在哪儿，再换列
    const turned = !state.next.some((x) => x.id === e.id)
    shown.value = { ...shown.value, next: turned ? state.row : state.next }
    if (turned) await wait(360 * pace())
  }
  if (e.type === 'place') {
    if (!mine || carried.value !== e.turn) { carried.value = e.turn; await wait(260 * pace()) }
    landing.value = { seat: e.seat, cells: cellsOf(e as unknown as Spot) }
    await wait(20)
    const flight = fly(find('[data-hand] .shape'), find(`[data-board="${e.seat}"] [data-landing]`), 440)
    away.value = true
    await flight
    landing.value = null
    fresh.value = e.id
    shown.value = { ...shown.value, kingdoms: state.kingdoms }
    delta(e.seat, e.gain)
    if (e.gain > 5) play('combo', Math.min(8, e.gain - 4)); else play('ceramic', Math.max(0, e.gain))
    if (mine) vibrate(8)
    await wait(300 * pace())
  }
  if (e.type === 'drop') {
    news.value = `${spaced(nameOf(e.seat))}的 ${e.id} 号放不下，弃掉了`.trim()
    tossed.value = true
    play('slide')
    await wait(720 * pace())
    shown.value = { ...shown.value, kingdoms: state.kingdoms }
  }
  if (e.type === 'flip' && e.ids.length) play('card')
  if (e.type === 'over') await settleUp(state)
}

/** 终局：每片有皇冠的领地依次点亮，算式一条条加进总分 */
async function settleUp(state: KdState) {
  const all = tallies(state)
  const plans = all.map((t, seat) => [
    ...[...t.realms].filter((r) => r.points).sort((a, b) => a.kind - b.kind || a.points - b.points).map((r) => ({ index: r.kind as number, points: r.points, cells: r.cells, text: `${r.cells.length}×${r.crowns}=${r.points}` })),
    ...(t.middle ? [{ index: 6, points: MIDDLE_BONUS, cells: [[0, 0]] as Cell[], text: `居中 +${MIDDLE_BONUS}` }] : []),
    ...(t.harmony ? [{ index: 7, points: HARMONY_BONUS, cells: [[0, 0] as Cell, ...state.kingdoms[seat]!.tiles.flatMap((x) => cellsOf(x))], text: `圆满 +${HARMONY_BONUS}` }] : []),
    ...(t.trade ? [{ index: 8, points: t.trade, cells: [] as Cell[], text: '商路 +' + t.trade }] : []),
    ...(t.post ? [{ index: 9, points: t.post, cells: cellsOf(state.kingdoms[seat]!.tiles.find(t => t.id === state.kingdoms[seat]!.post)!), text: '驿站 +6' }] : []),
    ...t.quests.flatMap((q, i) => (q.points ? [{ index: 6 + i, points: q.points, cells: q.cells, text: `${questName(state.quests![i]!)} +${q.points}` }] : [])),
  ])
  const rows = all.map(() => Array<number>(10).fill(0)), steps = Math.max(...plans.map((p) => p.length))
  shown.value = state
  count.value = { rows, lit: all.map(() => null) }
  play('slide')
  await wait(500)
  const beat = Math.min(760, (FINALE - 900) / Math.max(1, steps))
  for (let i = 0; i < steps && alive && !document.hidden; i++) {
    count.value = {
      rows: count.value!.rows.map((r, seat) => { const p = plans[seat]![i]; return p ? r.map((v, k) => (k === p.index ? v + p.points : v)) : r }),
      lit: plans.map((p) => p[i] ?? null),
    }
    plans.forEach((p, seat) => { if (p[i]) delta(seat, p[i]!.points) })
    play('combo', Math.min(9, i))
    if (i === steps - 1) salute()
    await wait(beat)
  }
  if (count.value) count.value = { ...count.value, lit: all.map(() => null) }
  if (!steps) salute()
  await wait(400)
}

// ---------------- 看谁的王国 ----------------
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const main = ref<Seat>(me.value)
const others = computed(() => shown.value.kingdoms.map((_, i) => (me.value + i) % shown.value.kingdoms.length).filter((i) => i !== main.value))
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (seat: Seat | null) => (seat === null ? '' : seat === props.session.mySeat && !shared.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
/** 名字以字母数字开头或结尾时，和中文之间留个空 */
const spaced = (name: string) => name.replace(/^(?=\w)/, ' ').replace(/(\w)$/, '$1 ')
const totals = computed(() => tallies(shown.value))
const scoreOf = (seat: Seat) => (count.value ? count.value.rows[seat]!.reduce((a, b) => a + b, 0) : totals.value[seat]!.total)
const book = computed(() => {
  const counted = count.value?.rows[main.value]
  return ledger(shown.value, totals.value[main.value]!).map((r) => ({ ...r, color: PALETTE[r.slot], value: counted?.[r.slot] ?? r.value }))
})
/** 开局时在提示里报一遍题目，之后点得分明细里的图示就能看 */
const exam = computed(() => (shown.value.quests?.length ? `考题：${shown.value.quests.map(questName).join('、')}，点上面的图示看说明` : ''))
const deltasOf = (seat: Seat) => deltas.value.filter((d) => d.seat === seat)

// ---------------- 选地块 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
const picking = computed(() => ready.value && shown.value.stage === 'pick')
const placingNow = computed(() => ready.value && shown.value.stage === 'place')
const hovered = ref<number | null>(null)
const picked = ref<number | null>(null)
const look = computed(() => (picking.value ? hovered.value ?? picked.value : null))
function pick(id: number, touch: boolean, post = false) {
  if (!picking.value) return
  if (touch && picked.value !== id) { picked.value = id; play('tick'); return }
  props.session.dispatch({ type: 'pick', id, ...(post ? { post } : {}) })
  picked.value = hovered.value = null
  vibrate(10)
}

const turnSeat = computed(() => seatOf(shown.value))
const stands = computed<{ row: Stand[]; next: Stand[] }>(() => {
  const s = shown.value
  const row: Stand[] = s.row.length
    ? s.row.map((x, i) => {
      const placed = i < s.step || (i === s.step && s.stage !== 'place')
      return { key: `r${x.id}`, id: placed ? null : x.id, king: i < s.step ? null : x.seat, order: i + 1, state: i < s.step ? 'gone' : i === s.step && s.stage !== 'over' ? 'now' : 'wait', tip: placed ? undefined : `${x.id} 号 ${dominoName(x.id)}|${nameOf(x.seat)}的，第 ${i + 1} 个行动` }
    })
    : s.opening.map((seat, i) => ({ key: `o${i}`, id: null, king: i < s.step ? null : seat, order: i + 1, state: i < s.step ? 'gone' : i === s.step ? 'now' : 'wait', tip: i < s.step ? undefined : `第 ${i + 1} 个选|第一轮的顺序随机决定` }))
  const next: Stand[] = s.next.map((x, i) => ({ key: `n${x.id}`, id: x.id, king: x.seat, order: i + 1, state: x.seat === null ? 'free' : 'taken', tip: `${x.id} 号 ${dominoName(x.id)}|${x.seat === null ? '还没人选' : `${nameOf(x.seat)}选了`}，下一轮第 ${i + 1} 个行动` }))
  return { row, next }
})

// ---------------- 拼地块 ----------------
const size = props.session.state.size, side = size * 2 + 1
const hand = computed(() => inHand(shown.value))
const mineToPlace = computed(() => (placingNow.value ? hand.value : null))
/** 换了一块就是新的数组，摆放状态随之清零 */
const shape = computed(() => (mineToPlace.value === null ? null : [...SHAPE]))
const kingdom = computed(() => shown.value.kingdoms[me.value]!)
const grid = computed(() => gridOf(kingdom.value, size))
const problemAt = (spot: Spot) => spotProblem(grid.value, mineToPlace.value!, spot)
const spots = computed(() => (mineToPlace.value === null ? [] : spotsFor(grid.value, mineToPlace.value)))
const placing = usePlacing({ shape: () => shape.value, h: side, w: side, legal: () => !problem.value })
const { turn } = placing
const spot = computed<Spot | null>(() => (placing.origin.value && mineToPlace.value !== null ? { row: placing.origin.value[0] - size, col: placing.origin.value[1] - size, turn: turn.value } : null))
const problem = computed(() => (spot.value ? problemAt(spot.value) : null))
const gain = computed(() => (spot.value && !problem.value ? gainOf(shown.value, kingdom.value, mineToPlace.value!, spot.value) : null))
const ghost = computed(() => (spot.value && main.value === me.value ? { id: mineToPlace.value!, cells: cellsOf(spot.value), ok: !problem.value, gain: gain.value?.points ?? 0 } : null))
/** 可放的格子：all 任意方向都算，now 只算眼下这个方向 */
const hot = computed(() => {
  if (mineToPlace.value === null || main.value !== me.value) return null
  const all = new Set<string>(), now = new Set<string>()
  for (const { cells } of spots.value) for (const c of cells) all.add(c.join())
  for (const key of all) {
    const [r, c] = key.split(',').map(Number) as [number, number]
    for (const at of reach([r, c], turn.value)) if (!problemAt(at)) cellsOf(at).forEach((x) => now.add(x.join()))
  }
  return { all, now }
})

/** 指着的格子；pinned 表示点过、鼠标移开也不收起 */
const cursor = shallowRef<Cell | null>(null)
let pinned = false
/** 同一方向下盖住这一格的两种放法 */
const reach = ([r, c]: Cell, t: number): Spot[] => [{ row: r, col: c, turn: t }, t % 2 ? { row: r - 1, col: c, turn: t } : { row: r, col: c - 1, turn: t }]
function retarget() {
  if (!cursor.value || mineToPlace.value === null) { placing.anchor.value = null; return }
  // 指到哪一格都尽量给出能放的位置，指的是右边或下边那格也行
  const options = reach(cursor.value, turn.value), best = options.find((x) => !problemAt(x)) ?? options[0]!
  placing.aim(best.row + size, best.col + size)
}
watch([cursor, turn, mineToPlace], retarget)
watch(mineToPlace, () => { cursor.value = null; pinned = false })
function hover(cell: Cell | null) {
  if (!placingNow.value || (cell && cursor.value?.join() === cell.join()) || (!cell && pinned)) return
  pinned = false
  cursor.value = cell
}
function rotate() { if (placingNow.value) placing.rotate() }
/** 这个方向放不下时，帮忙转到第一个能放的方向 */
function turnToFit(cell: Cell) {
  for (let i = 0; i < 4; i++) if (reach(cell, (turn.value + i) % 4).some((x) => !problemAt(x))) { if (i) placing.rotate(i); return true }
  return false
}
function press(cell: Cell, touch: boolean) {
  if (!placingNow.value) return
  const again = !!ghost.value?.ok && ghost.value.cells.some((x) => x.join() === cell.join())
  if (again && (pinned || !touch)) return put()
  const fits = turnToFit(cell)
  cursor.value = cell
  pinned = true
  retarget()
  play(fits ? 'tick' : 'error')
}
function put() {
  if (!spot.value || problem.value || !placingNow.value) return
  carried.value = turn.value
  props.session.dispatch({ type: 'place', ...spot.value })
  vibrate(10)
}
function drop() { if (placingNow.value && !spots.value.length) props.session.dispatch({ type: 'drop' }) }
function onKey(e: KeyboardEvent) {
  if (!placingNow.value || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element | null)?.closest?.('input, textarea, select, [role="dialog"]')) return
  if (e.key === 'r' || e.key === 'R') { rotate(); play('tick') } else if (e.key === 'Escape') { pinned = false; cursor.value = null }
}
// 轮到自己拼、或同屏换人时，大图回到自己的王国；等动画放完再换
watch([me, mineToPlace, animating], () => { if (!animating.value && (mineToPlace.value !== null || (shared.value && ready.value))) main.value = me.value }, { immediate: true })

const turnNow = computed(() => (placingNow.value ? turn.value : carried.value))
/** 手边那块：正在拼的，或者选地时指着的 */
const showing = computed(() => (away.value ? null : hand.value ?? look.value))
const halves = computed(() => dominoOf(showing.value ?? 1).halves)

const round = computed(() => (shown.value.stage === 'over' ? '全部拼完' : shown.value.next.length ? `第 ${shown.value.round}/${shown.value.rounds} 轮` : '收尾，只拼不选'))
const tip = computed<{ head: string; note: string }>(() => {
  const s = shown.value, who = shared.value ? spaced(nameOf(me.value)) : '你'
  if (news.value) return { head: news.value, note: '' }
  if (count.value) return { head: '清点王国', note: '格数 × 皇冠数' }
  if (s.stage === 'over') return { head: '对局结束', note: '点小图可放大' }
  if (props.session.mode === 'replay' || !props.session.isMyTurn || animating.value) {
    const lead = props.session.mode === 'replay' ? '轮到' : animating.value ? '' : '等', name = spaced(nameOf(turnSeat.value))
    return { head: `${lead}${name}${s.stage === 'place' ? `拼 ${hand.value} 号地块` : '选地块'}`.trim(), note: round.value }
  }
  if (!ready.value) return { head: '正在确认…', note: '' }
  if (s.stage === 'pick') {
    if (look.value !== null && mayPost(s, me.value, look.value)) return { head: look.value + ' 号 · 可设驿站', note:'再点地块普通选取，点驿站指定' }
    if (look.value === null) return { head: `轮到${who}选地块`, note: s.round === 1 && exam.value ? exam.value : '点没人占的一块，编号小的下轮先行动' }
    const best = bestGain(s, kingdom.value, look.value)
    return { head: `${look.value} 号 ${dominoName(look.value)}`, note: `${best === null ? '眼下放不进王国' : `放进王国最多 ${signed(best)} 分`}，下一轮第 ${orderOf(s, look.value)} 个行动` }
  }
  if (!spots.value.length) return { head: `${hand.value} 号地块没有地方放`, note: '只能弃掉，这块不计分' }
  if (main.value !== me.value) return { head: '先回到自己的王国再拼', note: '' }
  if (!spot.value && hand.value === kingdom.value.post) return {head:'王室驿站 #' + hand.value,note:'两格各贴原有同类地形加六分'}
  if (!spot.value) return { head: `轮到${who}拼 ${hand.value} 号`, note: keyboard ? '点亮起的格子，按 R 旋转' : '点亮起的格子，先看能得几分' }
  if (problem.value) return { head: '这里放不了', note: problem.value }
  return { head: `这块放这里 ${signed(gain.value!.points)} 分`, note: gain.value!.notes.join('，') || '眼前不得分，先占好位置' }
})

// ---------------- 尺寸 ----------------
/** 有键盘鼠标才提 R 键 */
const keyboard = matchMedia('(hover: hover)').matches
/** 5×5 中局也会额外显示两侧候选格，两种尺寸都允许双指放大。 */
const grand = size > 5
const unit = ref(30)
let observer: ResizeObserver | null = null
onMounted(() => {
  addEventListener('keydown', onKey)
  observer = new ResizeObserver(() => { const el = root.value; if (el) unit.value = el.clientHeight < 460 ? 26 : el.clientWidth >= 860 ? 40 : 27 })
  observer.observe(root.value!)
})
onBeforeUnmount(() => { alive = false; timers.forEach(clearTimeout); observer?.disconnect(); removeEventListener('keydown', onKey) })
</script>

<template>
  <div ref="root" class="kingdom">
    <ArtDefs />
    <Scenery :kingdom="kingdom" />
    <div class="layout" :class="[`n${shown.kingdoms.length}`, { grand }]" :style="{ '--n': shown.opening.length }">
      <div class="lanes" data-tour="step-1">
        <Lane :key="`row-${shown.row[0]?.id ?? 'open'}`" kind="row" :title="shown.row.length ? '本轮' : '顺序'" :stands="stands.row" :leaving="leaving" />
        <Lane v-if="shown.next.length" :key="`next-${shown.next[0]!.id}`" kind="next" :title="shown.row.length ? '下轮' : '选地'" :stands="stands.next" :ready="picking" :picked="picked" @hover="hovered = $event" @press="pick" />
        <p v-else class="last">{{ shown.stage === 'over' ? '地块全部用完' : '没有新地块了，拼完就结算' }}</p>
      </div>

      <section class="foes" aria-label="其他人的王国">
        <button v-for="seat in others" :key="seat" v-anchor.main="session.players[seat]?.id" type="button" class="foe" :class="{ on: turnSeat === seat }" :aria-label="`${nameOf(seat)}的王国，${scoreOf(seat)} 分，点开放大`" @click="main = seat">
          <RealmBoard mini class="small" :kingdom="shown.kingdoms[seat]!" :size="shown.size" :seat="seat" :landing="landing?.seat === seat ? landing.cells : null" :fresh="fresh" :lit="count?.lit[seat]" :cheer="cheers(seat)" />
          <span class="who"><b>{{ nameOf(seat) }}</b><em class="num"><RollingNumber :value="scoreOf(seat)" /><FloatingDelta :items="deltasOf(seat)" /></em></span>
        </button>
      </section>

      <header class="head">
        <p><b>{{ nameOf(main) }}<template v-if="nameOf(main) === '我'">的王国</template></b><button v-if="main !== me && !animating" type="button" class="back" @click="main = me"><Undo2 :size="14" />{{ session.mySeat === null ? '第一位' : '回到我的' }}</button><span v-else class="round">{{ round }}</span><em class="num"><RollingNumber :key="main" :value="scoreOf(main)" /><small>分</small><FloatingDelta :items="deltasOf(main)" /></em></p>
        <ul class="book" aria-label="得分构成"><li v-for="r in book" :key="r.label" :class="{ zero: !r.value, exam: r.quest }" :data-tip="`${r.label}|${r.note}${r.quest && r.value ? `。已得 ${r.value} 分` : ''}`" :data-tip-tap="r.quest || r.slot >= 8 ? '' : undefined"><QuestMark v-if="r.quest" :quest="r.quest" /><strong v-else-if="r.slot >= 8">{{ r.label[0] }}</strong><i v-else :style="{ background: r.color ?? 'var(--amber)' }" /><span>{{ r.label }}</span><b class="num">{{ r.value }}</b></li></ul>
      </header>

      <section :key="main" v-anchor.main="session.players[main]?.id" class="field" data-tour="step-2">
        <PanZoom :width="640" :height="640" :padding="grand ? 2 : 0" class="canvas"><RealmBoard :trade="shown.trade" :kingdom="shown.kingdoms[main]!" :size="shown.size" :seat="main" :hot="hot" :ghost="ghost" :landing="landing?.seat === main ? landing.cells : null" :fresh="fresh" :lit="count?.lit[main]" :cheer="cheers(main)" @hover="hover" @leave="hover(null)" @press="press" /></PanZoom>
      </section>

      <footer class="tray" data-tour="step-3">
        <div class="hand" :class="{ tossed }" data-hand>
          <TilePreview v-if="showing !== null" :shape="SHAPE" :turn="hand === null ? 0 : turnNow" :unit="unit" :mirror="false"><template #cell="{ index }"><svg class="half" viewBox="0 0 100 100"><HalfArt :half="halves[index]!" /></svg></template></TilePreview>
        </div>
        <p aria-live="polite"><b>{{ tip.head }}</b><small v-if="tip.note">{{ tip.note }}</small></p>
        <div v-if="placingNow && spots.length" class="keys"><button type="button" class="turn-key" aria-label="顺时针旋转" title="旋转（R）" @click="rotate(); play('tick')"><RotateCw :size="20" /></button><UiButton variant="primary" size="sm" :disabled="!ghost?.ok" @click="put"><Check :size="16" />放下</UiButton></div>
        <UiButton v-else-if="placingNow" size="sm" @click="drop"><Trash2 :size="16" />弃掉</UiButton>
        <UiButton v-else-if="picking && (picked === null || picked === shown.next[0]!.id) && mayPost(shown, me, shown.next[0]!.id)" size="sm" data-tip="王室驿站|立即选定列首地块为驿站。两格各自贴合原有同类地形加六分，每人一次。" @click="pick(shown.next[0]!.id, false, true)">驿站 #{{ shown.next[0]!.id }}</UiButton>
        <UiButton v-else-if="picking && picked !== null" variant="primary" size="sm" @click="pick(picked, false)"><Check :size="16" />选这块</UiButton>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.kingdom { position: relative; isolation: isolate; height: 100%; container-type: size; overflow: hidden; }
.layout { --tw: min((100cqw - 34px - 6px * var(--n)) / var(--n), 13.4cqh, 170px); display: grid; grid-template: "lanes" auto "foes" auto "head" auto "field" minmax(0, 1fr) "tray" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 6px 8px max(6px, env(safe-area-inset-bottom)); }

.lanes { grid-area: lanes; display: grid; justify-content: center; gap: 9px; min-width: 0; }
.last { display: grid; place-items: center; height: calc(var(--tw) / 2); border: 1.5px dashed var(--border-strong); border-radius: 10px; font-size: 13px; color: var(--text); }

.foes { grid-area: foes; display: flex; gap: 6px; min-width: 0; }
.foe { flex: 1 1 0; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 4px 8px 4px 4px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); text-align: left; transition: box-shadow .14s; }
.foe:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.foe.on { border-color: var(--accent); }
.small { flex: none; width: 56px; height: 56px; }
.who { display: grid; flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.35; color: var(--text-h); }
.who b { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.who em { position: relative; justify-self: start; font-size: 18px; font-style: normal; font-weight: 750; }

.head { grid-area: head; display: grid; gap: 4px; min-width: 0; }
.head p { display: flex; align-items: center; gap: 8px; min-height: 24px; padding: 0 4px; font-size: 14px; line-height: 1.3; color: var(--text-h); }
.head p > b { overflow: hidden; min-width: 0; text-overflow: ellipsis; white-space: nowrap; }
.head em { position: relative; flex: none; margin-left: auto; font-size: 21px; font-style: normal; font-weight: 780; line-height: 1.1; }
.head em small { margin-left: 2px; font-size: 12px; font-weight: 500; color: var(--text); }
.round { flex: none; font-size: 12.5px; color: var(--text); }
.back { position: relative; display: inline-flex; flex: none; align-items: center; gap: 4px; min-height: 28px; padding: 0 10px; border: 1.5px solid var(--border-strong); border-radius: 99px; background: var(--surface); font-size: 12.5px; color: var(--text-h); }
/* 看着小巧，点击区仍有 40px 高 */
.back::after { content: ''; position: absolute; inset: -7px -4px; }
.book:has(strong) { overflow-x: auto; grid-auto-columns: minmax(30px, 1fr); }
.book { display: grid; grid-auto-columns: 1fr; grid-auto-flow: column; gap: 3px; margin: 0; padding: 0; list-style: none; }
.book li { display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; height: 22px; border-radius: 7px; background: var(--surface-2); font-size: 12px; color: var(--text-h); transition: opacity .2s; }
.book i { flex: none; width: 9px; height: 9px; border-radius: 3px; box-shadow: 0 0 0 1.2px var(--ink); }
.book span { display: none; }
.zero { opacity: .55; } .exam { position: relative; opacity: 1; } .book .exam { background: var(--brass-soft); } .exam .quest-mark { align-self: center; }
/* 点图示看题目：看着小巧，点击区仍有 40px 高 */
.exam::after { content: ''; position: absolute; inset: -9px -1px; }

.field { grid-area: field; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); min-width: 0; min-height: 0; }
.canvas { min-width: 0; min-height: 0; }
@media (prefers-reduced-motion: no-preference) { .field { animation: change .26s var(--ease-out) backwards; } }
@keyframes change { from { opacity: 0; transform: scale(.96); } }

.tray { grid-area: tray; display: flex; align-items: center; gap: 12px; min-height: 60px; padding: 3px 10px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.hand { display: grid; flex: none; place-items: center; width: 56px; height: 54px; }
.hand:empty { display: none; }
.half { width: 100%; height: 100%; border-radius: 4px; box-shadow: 0 0 0 1.5px var(--ink), 0 2.5px 0 1px var(--wood-dark); }
.tossed { opacity: 0; transform: translateY(24px) rotate(14deg); transition: opacity .5s .15s, transform .5s .15s; }
.tray p { flex: 1; min-width: 0; line-height: 1.4; }
.tray p b { display: block; text-wrap: balance; font-size: 14px; font-weight: 600; color: var(--text-h); }
.tray p small { display: block; font-size: 12.5px; }
.keys { display: flex; flex: none; align-items: center; gap: 8px; }
.turn-key { display: grid; place-items: center; width: 42px; height: 42px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); transition: transform .28s var(--ease-spring), box-shadow .14s; }
.turn-key:active { transform: translateY(2.5px) scale(.94); box-shadow: 0 0 0 var(--edge-3d); }
.turn-key svg { transition: transform .28s var(--ease-spring); }
.turn-key:active svg { transform: rotate(40deg); }
.tray :deep(.ui-button) { flex: none; min-height: 42px; }

/* 手机竖屏的两人局：只有一位对手，和自己的得分并排，省下的高度给棋盘 */
@container (max-width: 859px) and (min-height: 461px) {
  .n2 { grid-template: "lanes lanes" auto "foes head" auto "field field" minmax(0, 1fr) "tray tray" auto / minmax(0, 11fr) minmax(0, 14fr); }
  .n2 .book { grid-auto-flow: row; grid-template-columns: repeat(4, 1fr); }
  .n2 .head { align-content: center; }
  .n2 .round { display: none; }
}
/* 短竖桌把座位和计分并排，给五格王国留出完整的选格区域。 */
@container (max-width: 499px) and (min-height: 461px) and (max-height: 600px) {
  .layout { grid-template: "lanes lanes" auto "foes head" auto "field field" minmax(0, 1fr) "tray tray" auto / minmax(0, 1fr) minmax(0, 1fr); gap: 4px 8px; padding: 3px 8px max(4px, env(safe-area-inset-bottom)); }
  .foes { gap: 4px; }
  .foe { flex-direction: column; justify-content: center; gap: 2px; padding: 3px; }
  .small { width: 40px; height: 40px; }
  .who { display: flex; align-items: center; justify-content: center; gap: 3px; width: 100%; font-size: 11px; }
  .who em { font-size: 13px; }
  .head { align-content: center; gap: 2px; }
  .head p { font-size: 13px; gap: 5px; }
  .head em { font-size: 17px; }
  .head em small { display: none; }
  .book { grid-auto-flow: row; grid-template-columns: repeat(4, 1fr); gap: 2px; }
  .book li { height: 19px; }
}
/* 桌面：两列地块在左，王国在中间，其他人在右 */
@container (min-width: 860px) and (min-height: 461px) {
  .layout { --tw: min(13cqw, 21cqh, 168px); --from-x: 60px; --from-y: 0; grid-template: "lanes head foes" auto "lanes field foes" minmax(0, 1fr) "lanes tray foes" auto / auto minmax(0, 1fr) min(20cqw, 230px); gap: 10px 22px; padding: 8px 18px 16px; }
  .lanes { grid-auto-flow: column; align-content: center; gap: 18px; }
  .lanes :deep(.lane) { flex-direction: column; align-self: center; gap: 12px; }
  .lanes :deep(h3) { width: auto; font-size: 14px; line-height: 1.4; }
  .lanes :deep(ol) { flex-direction: column; gap: 16px; }
  .last { width: var(--tw); height: 100%; min-height: 160px; padding: 12px; text-align: center; }
  .foes { flex-direction: column; justify-content: center; gap: 14px; }
  .foe { flex: none; flex-direction: column; align-items: stretch; gap: 6px; padding: 10px; border-radius: 16px; transition: border-color .2s, transform .28s var(--ease-spring); }
  .foe:hover { border-color: var(--accent-border); transform: translateY(-2px); }
  .small { align-self: center; width: min(100%, 25cqh - 58px, 190px); height: auto; aspect-ratio: 1; }
  .who { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; }
  .who em { justify-self: auto; }
  .head p { font-size: 16px; } .head em { font-size: 26px; }
  .book { gap: 6px; } .book li { display: grid; grid-template-columns: auto auto; justify-content: center; align-content: center; gap: 0 5px; height: 42px; font-size: 14px; line-height: 1.25; } .book span { display: block; font-size: 12px; color: var(--text); } .book b { grid-column: 1 / -1; text-align: center; } .book i { align-self: center; }
  .tray { min-height: 92px; padding: 5px 18px; gap: 18px; border-radius: 18px; }
  .hand { width: 84px; height: 82px; }
  .tray p b { font-size: 16px; } .tray p small { font-size: 13.5px; }
}
/* 手机横屏：地块在左，王国在中间，其余在右 */
@container (max-height: 460px) {
  .layout, .n2 { --tw: min(88px, (100cqh - 46px) / 2); --from-x: 30px; --from-y: 0; grid-template: "lanes field head" auto "lanes field foes" auto "lanes field tray" minmax(0, 1fr) / auto minmax(0, 1fr) 172px; gap: 6px 10px; padding: 4px 8px; }
  /* 大王国格子多，两边让一点宽度给它 */
  .grand { --tw: min(72px, (100cqh - 46px) / 2); grid-template-columns: auto minmax(0, 1fr) 164px; }
  .lanes { grid-auto-flow: column; align-content: center; gap: 10px; }
  .lanes :deep(.lane) { flex-direction: column; align-self: center; gap: 5px; }
  .lanes :deep(h3) { width: auto; }
  .lanes :deep(ol) { flex-direction: column; gap: 7px; }
  .last { width: var(--tw); height: 100%; padding: 6px; text-align: center; font-size: 12px; }
  .round { display: none; }
  .book { grid-auto-flow: row; grid-template-columns: repeat(4, 1fr); }
  .foes { gap: 4px; }
  .foe { flex-direction: column; gap: 2px; padding: 3px; }
  .small { width: 46px; height: 46px; }
  .who { width: 100%; display: flex; align-items: center; justify-content: center; gap: 4px; font-size: 11px; } .who em { font-size: 13px; }
  .n2 .foe { flex-direction: row; } .n3 .who b, .n4 .who b { display: none; }
  .tray { flex-wrap: wrap; align-content: center; justify-content: center; gap: 6px 10px; padding: 6px; }
  .tray p { flex: 1 1 90px; } .tray p b { font-size: 13px; } .tray p small { font-size: 12px; line-height: 1.35; }
}
@container (max-height: 460px) and (max-width: 700px) {
  .layout { --tw: min(74px, (100cqh - 46px) / 2); }
}
.turn-key, .tray :deep(.ui-button) { min-width: var(--tap-min, 44px); min-height: var(--tap-min, 44px); }
/* 横屏复盘时只剩一条：收起得分明细和手边地块，看清王国与两列就好 */
@container (max-height: 260px) {
  .book, .hand { display: none; }
  .small { width: 34px; height: 34px; }
  .tray { min-height: 0; padding: 4px 8px; } .tray p small { display: none; }
}
@container (max-height: 125px) {
  .foes { display: none; }
}
</style>
