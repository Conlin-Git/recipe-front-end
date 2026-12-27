<script setup lang="ts">
import { Check, Layers, RotateCw, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import PanZoom from '../../components/games/PanZoom.vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import { vAnchor } from '../social/anchor'
import { SEAT_COLORS, SEAT_NAMES } from './art'
import Board, { type Dot, type Ghost, type Glow } from './Board.vue'
import { CELL, useCamera, type World } from './camera'
import { MEN, TYPES } from './data'
import { facing, outlookOf, outlookText, PARTS, spotNote } from './explain'
import { adjacencies, recallable, infill, award, castles, finals, freeMen, spotsFor, totalOf, type CcAction, type CcState, type Settled } from './rules'
import Scenery from './Scenery.vue'
import TileArt from './TileArt.vue'
import TileDefs from './TileDefs.vue'
import { FINALE } from './timing'
import Villager from './Villager.vue'

const props = defineProps<{ session: GameSession<CcState, CcAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<CcState>(props.session.state)
const animating = ref(false)
const fresh = ref(-1)
const freshMan = ref('')
const glows = shallowRef<Glow[]>([])
/** 终局已经数过的草地 */
const counted = shallowRef<Glow[] | null>(null)
const news = ref('')
const deltas = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: CcState }> = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true, serial = 0
const pace = () => (queue.length > 3 ? 0.35 : queue.length > 1 ? 0.65 : 1)
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const wait = (ms: number) => new Promise<void>((done) => later(done, ms))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, catcher: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration: duration * pace(), catcher }), wait(duration * pace() + 200)])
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
    fresh.value = -1
    freshMan.value = news.value = ''
    glows.value = []
    counted.value = null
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
const colorOf = (winners: Seat[]) => (winners.length === 1 ? SEAT_COLORS[winners[0]! % SEAT_COLORS.length]! : '#e6ae47')

async function perform(e: GameEvent, state: CcState) {
  const mine = e.seat === props.session.mySeat, s = shown.value
  if (e.type === 'place') {
    fresh.value = e.tile
    shown.value = { ...s, tiles: state.tiles.slice(0, e.tile + 1), hand: null, stage: 'man' }
    clear()
    play('wood')
    if (mine) vibrate(10)
    await wait((mine ? 440 : 640) * pace())
  }
  if (e.type === 'recall') {
    shown.value = { ...s, men:s.men.filter(m => m.tile !== e.tile || m.feat !== e.feat), recalls:state.recalls }
    news.value = nameOf(e.seat) + '召回一枚米宝'
    await wait(350 * pace())
  }
  if (e.type === 'infill') {
    shown.value = { ...s, points:s.points.map((p,i) => i === e.seat ? { ...p, fill:(p.fill ?? 0) + e.points } : p) }
    delta(e.seat, e.points)
    news.value = nameOf(e.seat) + '补缺 +' + e.points
    await wait(350 * pace())
  }
  if (e.type === 'claim') {
    freshMan.value = `${e.tile}-${e.feat}`
    shown.value = { ...s, men: [...s.men, { seat: e.seat, tile: e.tile, feat: e.feat }] }
    play('pop')
    if (mine) vibrate(10)
    await wait(480 * pace())
  }
  if (e.type === 'close') await celebrate(e)
  if (e.type === 'drop') {
    news.value = `「${TYPES[e.t]!.name}」哪儿都放不下，弃掉重摸`
    shown.value = { ...s, hand: e.t, turn: state.turn, stage: 'tile' }
    play('slide')
    await wait(1000 * pace())
  }
  if (e.type === 'draw') { shown.value = { ...shown.value, hand: e.t, turn: e.seat, left: state.left, stage: 'tile' }; play('card') }
  if (e.type === 'over') await settleUp(state)
}
/** 一处闭合：整片亮起、飘分，米宝飞回主人那里 */
async function celebrate(e: GameEvent) {
  const nodes = e.nodes as Array<[number, number]>, men = e.men as CcState['men'], winners = e.winners as Seat[]
  const top = men.find((m) => winners.includes(m.seat)), at: [number, number] = top ? [top.tile, top.feat] : nodes[nodes.length - 1]!
  glows.value = [{ key: `close-${++serial}`, kind: e.kind, nodes, color: colorOf(winners), text: winners.length ? `+${e.points}` : '', at }]
  if (!winners.length) { play('tick'); await wait(420 * pace()); glows.value = []; return }
  play('combo', Math.min(9, Math.ceil(e.points / 2)))
  if (winners.includes(props.session.mySeat ?? -1)) vibrate(18)
  await wait(620 * pace())
  winners.forEach((seat) => delta(seat, e.points))
  shown.value = { ...shown.value, points: award(shown.value.points, [{ group: { kind: e.kind }, points: e.points, winners } as Settled]) }
  const flights = men.map((m) => fly(find(`[data-man="${m.tile}-${m.feat}"] .villager`), find(`[data-home="${m.seat}"] .villager`), find(`[data-home="${m.seat}"]`), 560))
  shown.value = { ...shown.value, men: shown.value.men.filter((m) => !men.some((x) => x.tile === m.tile && x.feat === m.feat)) }
  await Promise.all(flights)
  play('pop')
  glows.value = []
  await wait(120 * pace())
}
const glowOf = (d: Settled): Glow => {
  const top = d.men.find((m) => d.winners.includes(m.seat))!
  return { key: `end-${d.group.id}`, kind: d.group.kind, nodes: d.group.nodes, color: colorOf(d.winners), text: `+${d.points}`, at: [top.tile, top.feat] }
}
/** 终局：路、城、修道院各亮一次，再把草地一片一片染色 */
async function settleUp(state: CcState) {
  const all = finals(state), worth = all.filter((d) => d.points)
  const steps: Settled[][] = [...(['road', 'city', 'cloister'] as const).map((k) => worth.filter((d) => d.group.kind === k)).filter((x) => x.length), ...worth.filter((d) => d.group.kind === 'field').map((d) => [d])]
  const before = state.points.map((p) => ({ ...p }))
  for (const { group, points, winners } of all) for (const seat of winners) before[seat]![group.kind] -= points
  shown.value = { ...state, points: before }
  counted.value = []
  play('slide')
  await wait(500)
  const beat = Math.min(1150, (FINALE - 1200) / Math.max(1, steps.length))
  for (const [i, step] of steps.entries()) {
    if (!alive || document.hidden) break
    const { kind } = step[0]!.group
    news.value = kind === 'field' ? `草地：挨着 ${step[0]!.points / 3} 座闭合的城，${step[0]!.winners.map(nameOf).join('、')} +${step[0]!.points}` : { road: '没闭合的路，每块 1 分', city: '没闭合的城，每块和每面盾各 1 分', cloister: '没补满的修道院，有几块算几分' }[kind]
    glows.value = step.map(glowOf)
    shown.value = { ...shown.value, points: award(shown.value.points, step) }
    const gain = state.points.map((_, seat) => step.reduce((n, d) => n + (d.winners.includes(seat) ? d.points : 0), 0))
    gain.forEach((n, seat) => delta(seat, n))
    play('combo', Math.min(9, i))
    await wait(beat)
    if (kind === 'field') counted.value = [...counted.value!, { ...glows.value[0]!, key: `end-${step[0]!.group.id}` }]
    glows.value = []
  }
  await wait(300)
}
/** 对局结束后草地一直染着色，复盘跳到最后一步也看得到 */
const meadows = computed<Glow[]>(() => counted.value ?? (shown.value.stage === 'over' ? finals(shown.value).filter((d) => d.group.kind === 'field' && d.points).map(glowOf) : []))

/** 赢下那一刻：清点完，地图上每座修好的城都升起赢家的旗。清点拖得太久也不再等，赶在结算弹窗之前升完 */
const won = useWin(() => props.session), late = ref(false)
let due: ReturnType<typeof setTimeout> | undefined
watch(won, (now) => { clearTimeout(due); late.value = false; if (now) due = setTimeout(() => { late.value = true }, FINALE - 600) })
const flags = computed(() => (won.value && (late.value || !animating.value) ? { color: colorOf(props.session.result!.winners), at: castles(shown.value.tiles) } : null))

// ---------------- 座位 ----------------
const me = computed<Seat>(() => props.session.mySeat ?? 0)
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !shared.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const folks = computed(() => shown.value.points.map((p, seat) => ({ seat, name: nameOf(seat), free: freeMen(shown.value, seat), total: totalOf(p), tip: `${nameOf(seat)}（${SEAT_NAMES[seat]}）|${PARTS.map(({ kind, label }) => `${label} ${p[kind]}`).join('，')}。手上还有 ${freeMen(shown.value, seat)} 个米宝${shown.value.fill ? '，补缺 ' + (p.fill ?? 0) + ' 分' : ''}${shown.value.recalls ? '，返乡余 ' + shown.value.recalls[seat] + ' 次' : ''}` })))
const deltasOf = (seat: Seat) => deltas.value.filter((d) => d.seat === seat)

// ---------------- 预放地形块 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
const placing = computed(() => ready.value && shown.value.stage === 'tile' && shown.value.hand !== null)
const claiming = computed(() => ready.value && shown.value.stage === 'man')
const recalling = ref(false)
const recalls = computed(() => claiming.value ? recallable(shown.value, me.value) : [])
watch(claiming, () => { recalling.value = false })
const legal = computed(() => {
  const out = new Map<string, { x: number; y: number; turns: number[] }>()
  if (placing.value) for (const { x, y, r } of spotsFor(shown.value.tiles, shown.value.hand!)) { const k = `${x},${y}`; if (!out.has(k)) out.set(k, { x, y, turns: [] }); out.get(k)!.turns.push(r) }
  return out
})
const cells = computed(() => [...legal.value.values()])
const pin = shallowRef<{ x: number; y: number } | null>(null)
const peek = shallowRef<{ x: number; y: number } | null>(null)
/** 累加的转数；取余才是方向 */
const turn = ref(0)
const target = computed(() => { const at = pin.value ?? peek.value; return at ? legal.value.get(`${at.x},${at.y}`) ?? null : null })
/** 这一格里，从现在的方向起第一个放得下的方向 */
const fitTurn = (turns: number[], from: number) => { for (let i = 0; i < 4; i++) if (turns.includes((from + i) % 4)) return from + i; return from }
const shownTurn = computed(() => (target.value ? fitTurn(target.value.turns, turn.value) : turn.value))
const spot = computed(() => (target.value ? { x: target.value.x, y: target.value.y, r: shownTurn.value % 4 } : null))
const outlook = computed(() => (spot.value ? outlookOf(shown.value, me.value, spot.value) : null))
const ghost = computed<Ghost | null>(() => (target.value ? { x: target.value.x, y: target.value.y, turn: shownTurn.value, pinned: !!pin.value, good: !!(outlook.value?.scoring.length || outlook.value?.vacant.length) } : null))
/** 贴在预放那块上的得失 */
const ghostNote = computed(() => {
  const o = outlook.value
  if (!o) return null
  if (shown.value.fill && spot.value) {
    const n = adjacencies(shown.value.tiles, spot.value)
    return { text:n + ' 边' + (n >= 3 ? ' · 不放 +' + shown.value.fill : ''), color:'var(--accent)' }
  }
  if (o.scoring.length) return { text: o.scoring.map((d) => `${d.winners.map(nameOf).join('、')} +${d.points}`).join('，'), color: colorOf([...new Set(o.scoring.flatMap((d) => d.winners))]) }
  const free = freeMen(shown.value, me.value)
  return o.vacant.length && free ? { text: `可得 ${Math.max(...o.vacant.map((d) => d.points))} 分`, color: '#e6ae47' } : null
})
const canTurn = computed(() => (target.value?.turns.length ?? 0) > 1)
function clear() { pin.value = peek.value = null; turn.value = 0 }
watch(() => [shown.value.hand, shown.value.tiles.length, me.value], clear)

function press(x: number, y: number) {
  if (!placing.value) return
  if (pin.value?.x === x && pin.value.y === y) return rotate()
  turn.value = shownTurn.value
  pin.value = { x, y }
  play('tick')
  camera.near(x, y)
}
function rotate() {
  if (!placing.value || !target.value) return
  if (!canTurn.value) { play('error'); return }
  pin.value ??= { x: target.value.x, y: target.value.y }
  turn.value = fitTurn(target.value.turns, shownTurn.value + 1)
  play('tick')
}
function put() { if (placing.value && spot.value && pin.value) props.session.dispatch({ type: 'place', ...spot.value }) }
function claim(feat: number) { if (claiming.value) props.session.dispatch({ type: 'claim', feat }) }
function skip() { if (claiming.value) { props.session.dispatch({ type: 'skip' }); play('tick') } }
function onKey(e: KeyboardEvent) {
  if (!ready.value || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element | null)?.closest?.('input, textarea, select, [role="dialog"]')) return
  if (e.key === 'r' || e.key === 'R') rotate()
  else if (e.key === 'Escape') { pin.value = null } else if (e.key === 'Enter' && pin.value && !(e.target as Element | null)?.closest?.('button')) put()
}

const dots = computed<Dot[]>(() => {
  if (!claiming.value || recalling.value) return []
  const s = shown.value, t = TYPES[s.tiles[s.tiles.length - 1]!.t]!
  return t.feats.map((f, feat) => ({ feat, kind: f.kind, ...spotNote(s, feat, nameOf) })).filter((d) => d.kind !== 'field' || !s.noFarmers)
})

// ---------------- 镜头 ----------------
const zoomer = ref<InstanceType<typeof PanZoom> | null>(null)
const board = ref<InstanceType<typeof Board> | null>(null)
const land = computed(() => board.value?.root ?? null)
const least = ref({ cols: 5, rows: 5 })
const world = computed<World>(() => {
  const { tiles } = shown.value, xs = tiles.map((p) => p.x), ys = tiles.map((p) => p.y)
  const span = (min: number, max: number, need: number) => { const n = max - min + 3, more = Math.max(0, need - n); return [min - 1 - Math.floor(more / 2), n + more] as const }
  const [x0, cols] = span(Math.min(...xs), Math.max(...xs), least.value.cols), [y0, rows] = span(Math.min(...ys), Math.max(...ys), least.value.rows)
  return { x0, y0, cols, rows }
})
const camera = useCamera(zoomer, land, () => world.value)
watch(recalling, on => {
  const tile = shown.value.tiles.at(-1)!
  if (on) camera.whole()
  else if (claiming.value) camera.close(tile.x,tile.y)
})
const fitPx = computed(() => camera.fitOf(world.value))
const maxScale = computed(() => Math.max(2.5, (260 / fitPx.value) * camera.NUDGE))
watch(() => [camera.view.value.w, camera.view.value.h], ([w, h]) => { least.value = { cols: Math.max(5, Math.round(w! / 122)), rows: Math.max(3, Math.round(h! / 122)) } })
const newest = computed(() => shown.value.tiles.length - 1)
watch([newest, () => camera.view.value.w, () => camera.view.value.h], () => { const p = shown.value.tiles[newest.value]!; if (shown.value.stage === 'over') camera.whole(); else if (claiming.value) camera.close(p.x, p.y); else camera.follow(p) })
/** 终局退到全景，草地一片片染色时都看得见 */
watch(() => shown.value.stage === 'over', (over) => { if (over) camera.whole() })
watch([claiming, newest], ([on], [was]) => { const p = shown.value.tiles[newest.value]!; if (on) camera.close(p.x, p.y); else if (was && shown.value.stage !== 'over') camera.follow(p) }, { flush: 'post' })

// ---------------- 提示 ----------------
const tip = computed<{ head: string; note: string }>(() => {
  const s = shown.value, who = nameOf(s.turn), t = s.hand === null ? null : TYPES[s.hand]!
  if (counted.value) return { head: '终局清点', note: news.value }
  if (news.value) return { head: news.value, note: '' }
  if (s.stage === 'over') return { head: '对局结束', note: '染了色的是有主的草地' }
  if (props.session.mode === 'replay' || animating.value || !props.session.isMyTurn) return { head: s.stage === 'man' ? (animating.value && s.turn === props.session.mySeat ? '看看有没有闭合…' : `${who}在考虑派不派米宝`) : `${props.session.mode === 'replay' || animating.value ? '' : '等'}${who}放「${t?.name ?? ''}」`, note: props.session.mySeat === null && props.session.mode !== 'replay' ? '你在观战' : `还剩 ${s.left} 张` }
  if (!ready.value) return { head: '正在确认…', note: '' }
  if (recalling.value) return {head:'点返乡召回一枚米宝',note:'本手不能再派遣或获补缺奖'}
  if (s.stage === 'man') return { head: `${shared.value ? who : '你'}要派米宝吗？`, note: `点圆点放上去，还剩 ${freeMen(s, me.value)} 个` }
  if (!target.value) return { head: `${shared.value ? who : '你'}摸到「${t!.name}」`, note: `点亮起的格子，${cells.value.length} 处能放` }
  const text = outlookText(outlook.value!, freeMen(s, me.value), nameOf)
  return { head: text || '这样放不会立即得分', note: pin.value ? (canTurn.value ? `${facing(s.hand!, spot.value!.r)}，再点一下换方向` : '这里只有这一个方向放得下') : '点一下放在这里' }
})
const handTurn = computed(() => (target.value ? shownTurn.value : 0))

onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => { alive = false; clearTimeout(due); timers.forEach(clearTimeout); removeEventListener('keydown', onKey) })
</script>

<template>
  <div ref="root" class="realm">
    <TileDefs />
    <Scenery />
    <div class="layout" :class="`n${folks.length}`">
      <ul class="folks" aria-label="玩家" data-tour="step-3">
        <li v-for="p in folks" :key="p.seat" v-anchor.main="session.players[p.seat]?.id" :class="{ on: shown.stage !== 'over' && shown.turn === p.seat }" :style="{ '--c': SEAT_COLORS[p.seat] }" :data-home="p.seat" :data-tip="p.tip" data-tip-tap tabindex="0">
          <span class="who"><Villager :seat="p.seat" /><b>{{ p.name }}</b></span>
          <span class="crew" :aria-label="`手上还有 ${p.free} 个米宝`"><i class="row" aria-hidden="true"><Villager v-for="n in MEN" :key="n" :seat="p.seat" :hollow="n > p.free" /></i><small class="num">×{{ p.free }}</small></span>
          <em class="num"><RollingNumber :value="p.total" /><FloatingDelta :items="deltasOf(p.seat)" /></em>
        </li>
      </ul>

      <section class="field" data-tour="step-2" aria-label="棋盘">
        <PanZoom ref="zoomer" :width="world.cols * CELL" :height="world.rows * CELL" :max-scale="maxScale">
          <template #default="{ scale }">
            <Board ref="board" :recalls="recalling ? recalls : []" @recall="m => session.dispatch({type:'recall', tile:m.tile,feat:m.feat})" :tiles="shown.tiles" :men="shown.men" :world="world" :scale="scale" :cells="cells" :hand="shown.hand" :ghost="ghost" :ghost-note="ghostNote" :fresh="fresh" :newest="newest" :fresh-man="freshMan" :glows="glows" :meadows="meadows" :dots="dots" :flags="flags" @press="press" @hover="peek = $event" @claim="claim" />
          </template>
        </PanZoom>
      </section>

      <footer class="tray" data-tour="step-1">
        <div class="hand" :class="{ mine: placing }">
          <TileArt v-if="shown.hand !== null" :key="`${shown.left}-${shown.hand}`" class="dealt" :t="shown.hand" :r="handTurn" /><span v-else class="none"><Layers :size="22" /></span>
        </div>
        <p class="tip" aria-live="polite"><b>{{ tip.head }}</b><small v-if="tip.note">{{ tip.note }}</small></p>
        <span class="deck" data-tip="牌堆|还没摸的地形块。摸完就终局清点"><Layers :size="15" /><b class="num">{{ shown.left }}</b><span>张</span></span>
        <div v-if="placing" class="keys">
          <button type="button" class="turn-key" aria-label="换个方向" title="换方向（R）" :disabled="!canTurn" @click="rotate"><RotateCw :size="20" /></button>
          <UiButton variant="primary" :disabled="!pin" @click="put"><Check :size="17" />放这里</UiButton>
        </div>
        <div v-else-if="claiming" class="keys"><UiButton v-if="recalls.length" size="sm" @click="recalling = !recalling">{{ recalling ? '取消' : '返乡 ×' + shown.recalls![me] }}</UiButton><UiButton v-if="!recalling" data-skip @click="skip"><X :size="17" />不放{{ infill(shown) ? ' +' + infill(shown) : '' }}</UiButton></div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.realm { position: relative; isolation: isolate; height: 100%; container-type: size; overflow: hidden; }
.layout { display: grid; grid-template: "folks" auto "field" minmax(0, 1fr) "tray" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 6px 8px max(8px, env(safe-area-inset-bottom)); }

.folks { grid-area: folks; display: flex; gap: 6px; min-width: 0; margin: 0; padding: 0; list-style: none; }
.folks li { position: relative; flex: 1 1 0; display: grid; grid-template: "who score" auto "crew score" auto / minmax(0, 1fr) auto; align-items: center; column-gap: 6px; min-width: 0; min-height: 46px; padding: 4px 9px 4px 8px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s, box-shadow .2s; }
.folks .on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-bg), 0 2px 0 var(--edge-3d); }
.who { grid-area: who; display: flex; align-items: center; gap: 5px; min-width: 0; --man: 15px; }
.who b { overflow: hidden; font-size: 12.5px; font-weight: 600; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.crew { grid-area: crew; display: flex; align-items: center; gap: 4px; min-width: 0; }
.row { display: none; }
.crew small { padding-left: 2px; font-size: 12px; line-height: 1.3; color: var(--text); }
.folks em { grid-area: score; position: relative; font-size: 20px; font-style: normal; font-weight: 760; line-height: 1.1; color: var(--text-h); }
.folks em :deep(.deltas) { top: 14px; }
/* 人多时名字放不下，外壳顶上那一行已经有了 */
.n4 .who b, .n5 .who b { display: none; }

.field { grid-area: field; min-width: 0; min-height: 0; border: 1.5px solid var(--border-strong); border-radius: 16px; background: radial-gradient(80% 70% at 50% 42%, #faf4e299, transparent 78%), #f3ead033; box-shadow: inset 0 2px 8px rgba(38, 28, 16, .12); overflow: hidden; }
[data-theme='dark'] .field { background: radial-gradient(80% 70% at 50% 42%, #33302880, transparent 78%), #211e1880; }

.tray { grid-area: tray; display: grid; grid-template: "hand tip deck" minmax(0, 1fr) "hand keys keys" 42px / auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; height: 128px; padding: 9px 12px; border: 1.5px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
.hand { grid-area: hand; display: grid; place-items: center; width: 84px; height: 84px; border-radius: 9px; transition: box-shadow .2s; }
.hand :deep(.cc-tile) { box-shadow: 0 0 0 1.5px var(--ink), 0 4px 0 1px var(--ink); }
.mine { box-shadow: 0 0 0 3px var(--accent-border); }
.none { display: grid; place-items: center; width: 100%; height: 100%; border: 1.5px dashed var(--border-strong); border-radius: 9px; color: var(--text-faint); }
.tip { grid-area: tip; align-self: start; min-width: 0; line-height: 1.4; }
.tip b { display: block; font-size: 14px; font-weight: 620; color: var(--text-h); }
.tip small { display: block; font-size: 12.5px; }
.deck { grid-area: deck; align-self: start; display: inline-flex; align-items: center; gap: 4px; min-height: 26px; padding: 0 9px; border-radius: 99px; background: var(--surface-2); font-size: 12px; color: var(--text); white-space: nowrap; }
.deck b { color: var(--text-h); font-size: 13.5px; }
.keys { grid-area: keys; display: flex; align-items: center; gap: 9px; }
.keys :deep(.ui-button) { flex: 1; min-height: 42px; }
.turn-key { flex: none; display: grid; place-items: center; width: 52px; height: 42px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); transition: transform .28s var(--ease-spring), box-shadow .14s, opacity .2s; }
.turn-key:active:enabled { transform: translateY(2.5px) scale(.94); box-shadow: 0 0 0 var(--edge-3d); }
.turn-key svg { transition: transform .28s var(--ease-spring); }
.turn-key:active:enabled svg { transform: rotate(40deg); }
.turn-key:disabled { opacity: .45; }
@media (prefers-reduced-motion: no-preference) { .dealt { animation: deal .32s var(--ease-spring) backwards; } }
@keyframes deal { from { opacity: 0; transform: translateY(-14px) rotate(-7deg) scale(.86); } }

/* 桌面：棋盘占满左边，玩家和手牌在右 */
@container (min-width: 760px) and (min-height: 461px) {
  .layout { grid-template: "field folks" minmax(0, 1fr) "field tray" auto / minmax(0, 1fr) 264px; gap: 14px 16px; padding: 10px 16px 16px; }
  .folks { flex-direction: column; gap: 9px; }
  .folks li { flex: none; min-height: 62px; padding: 8px 14px 8px 12px; border-radius: 15px; }
  .who { --man: 19px; } .layout .who b { display: block; font-size: 14px; }
  .crew { --man: 14px; margin-top: 3px; } .row { display: flex; gap: 2px; } .crew small { font-size: 12.5px; }
  .folks em { font-size: 27px; }
  .tray { height: auto; grid-template: "hand deck" auto "tip tip" auto "keys keys" auto / auto minmax(0, 1fr); gap: 12px; align-content: end; padding: 14px; }
  .hand { width: 124px; height: 124px; }
  .deck { flex-direction: column; justify-self: end; gap: 0; padding: 8px 14px; border-radius: 14px; } .deck b { font-size: 24px; line-height: 1.2; }
  .tip { min-height: 66px; } .tip b { font-size: 15px; } .tip small { margin-top: 3px; font-size: 13px; }
  .keys { min-height: 44px; }
}
/* 桌面但不够高：四五个人时收紧右栏，别压到手牌 */
@container (min-width: 760px) and (min-height: 461px) and (max-height: 690px) {
  .folks { gap: 6px; }
  .n4 .folks li, .n5 .folks li { min-height: 50px; padding-block: 4px; }
  .hand { width: 98px; height: 98px; }
  .tray { gap: 9px; padding: 12px 14px; } .tip { min-height: 62px; }
}
@container (min-width: 760px) and (min-height: 461px) and (max-height: 560px) {
  .n4 .crew, .n5 .crew { display: none; } .n4 .folks li, .n5 .folks li { min-height: 36px; grid-template: "who score" auto / minmax(0, 1fr) auto; }
  .hand { width: 76px; height: 76px; }
}
@container (min-width: 1040px) and (min-height: 461px) { .layout { grid-template-columns: minmax(0, 1fr) 290px; } }
/* 竖屏但很矮：浏览器工具栏占了高度，或者正在复盘 */
@container (max-height: 460px) and (max-width: 519px) {
  .layout { gap: 6px; }
  .tray { height: 108px; padding: 7px 10px; } .hand { width: 66px; height: 66px; }
}
@container (max-height: 400px) and (max-width: 519px) {
  .tray { height: auto; min-height: 46px; grid-template: "tip deck" auto "keys keys" auto / minmax(0, 1fr) auto; } .hand { display: none; } .tip { align-self: center; }
}
/* 手机横屏 */
@container (max-height: 460px) and (min-width: 520px) {
  .layout { grid-template: "field folks" auto "field tray" minmax(0, 1fr) / minmax(0, 1fr) 222px; gap: 6px 8px; padding: 4px 8px 6px; }
  .folks { flex-wrap: wrap; gap: 4px; }
  .folks li { flex: 1 1 30%; grid-template: "who score" auto / auto auto; justify-content: space-between; min-height: 30px; padding: 2px 7px; border-radius: 9px; }
  .n2 li { flex-basis: 40%; } .n4 li { flex-basis: 40%; }
  .who { gap: 2px; } .layout .who b { display: none; } .crew { grid-area: who; margin-left: 17px; } .crew small { font-size: 11.5px; }
  .folks em { font-size: 16px; } .folks em :deep(.deltas) { top: 12px; }
  .n3 li, .n5 li { column-gap: 2px; padding: 2px 6px; --man: 13px; } .n3 .who, .n5 .who { --man: 13px; } .n3 .crew, .n5 .crew { margin-left: 14px; }
  .tray { height: auto; grid-template: "hand tip" minmax(0, 1fr) "deck tip" auto "keys keys" auto / auto minmax(0, 1fr); gap: 5px 9px; padding: 8px; }
  .hand { width: 60px; height: 60px; }
  .hand { align-self: end; } .deck { justify-self: center; min-height: 22px; padding: 0 7px; font-size: 11.5px; }
  .tip { align-self: center; min-height: 0; line-height: 1.32; } .tip b { font-size: 13px; } .tip small { font-size: 11.5px; }
  .keys { min-height: 42px; }
}
/* 横屏复盘只剩一条：棋盘优先，留玩家分数 */
@container (max-height: 215px) and (min-width: 520px) {
  .hand, .deck { display: none; }
  .tray { grid-template: "tip" minmax(0, 1fr) "keys" auto / minmax(0, 1fr); padding: 4px 8px; } .keys:empty { display: none; }
}
@container (max-height: 150px) { .tip small { display: none; } .folks li { min-height: 26px; } }
@container (max-width: 519px) and (max-height: 610px) {
  .tray { height: 102px; gap: 3px 6px; padding: 5px 8px; }
  .hand { width: 68px; height: 68px; }
  .deck { padding: 0 4px; }
  .deck span, .tip small { display: none; }
}
</style>
