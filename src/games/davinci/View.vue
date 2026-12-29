<script setup lang="ts">
import { ArrowRight, Check, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { usePeel } from '../shared/PeelCard'
import PeelCard from '../shared/PeelCard.vue'
import NumberPad from './NumberPad.vue'
import Rack, { type Ask } from './Rack.vue'
import { relayColor, relayStuck, blockedAt, COLOR_NAMES, COLORS, gapsFor, hiddenCount, JOKER, tileName, type Color, type DavinciAction, type DavinciState, type Tile } from './rules'
import Stone from './Stone.vue'

const props = defineProps<{ session: GameSession<DavinciState, DavinciAction>; conn: unknown }>()
const root = ref<HTMLElement | null>(null)
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const live = computed(() => props.session.mode !== 'replay' && props.session.mySeat !== null)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && props.session.mode !== 'replay' ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
/** 句子里称呼自己用「你」 */
const youOr = (seat: Seat) => (seat === props.session.mySeat && live.value ? '你' : nameOf(seat))

/** 自己抽到的那块先盖着，自己掀 */
const { state: peel, closed: sealed, cover, open: uncover, drop: bare } = usePeel(() => live.value && !props.session.result && !props.session.players[me.value]?.autopilot)

// ---------------- 演出队列：画面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<DavinciState>(props.session.state)
const animating = ref(false)
const caption = ref('')
const fx = ref<Record<number, string>>({})
const landing = ref<number | null>(null)
const ask = ref<Ask | null>(null)
const said = ref<{ key: number; seat: Seat; text: string } | null>(null)
const glow = ref<{ key: number; tone: 'hit' | 'miss' } | null>(null)
const combo = ref<{ key: number; count: number } | null>(null)
const queue: Array<{ events: GameEvent[]; state: DavinciState }> = []
let alive = true
let serial = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => { alive = false; timers.forEach(clearTimeout) })
const wait = (ms: number) => new Promise((r) => setTimeout(r, reducedMotion() ? ms * 0.5 : ms))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration }), new Promise((r) => setTimeout(r, duration + 200))])
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 复制一份再改，保证每次都触发更新 */
function edit(change: (s: DavinciState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as DavinciState; change(s); shown.value = s }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })
// 牌已经插走，或者演出被跳过
watch(() => shown.value.drawn === null, (gone) => { if (gone) bare() })

async function run() {
  animating.value = true
  try {
    while (queue.length && alive) {
      const { events, state } = queue.shift()!
      // 切到后台或积压太多时不演，直接追上
      for (const e of events) { if (document.hidden || queue.length > 2 || !alive) break; await perform(e, state) }
      settle(state)
    }
  } finally {
    settle(props.session.state)
    animating.value = false
  }
}
/** 收掉所有演出中的临时值，画面与局面一致 */
function settle(state: DavinciState) { fx.value = {}; landing.value = null; ask.value = null; caption.value = ''; shown.value = state }
function shine(tone: 'hit' | 'miss') { const key = ++serial; glow.value = { key, tone }; later(() => { if (glow.value?.key === key) glow.value = null }, 760) }
function say(seat: Seat, text: string) { const key = ++serial; said.value = { key, seat, text }; later(() => { if (said.value?.key === key) said.value = null }, 1300) }
/** 立牌翻倒亮出：倒下、换上牌面、落平 */
async function topple(k: number, tone: 'good' | 'bad', change: (s: DavinciState) => void) {
  fx.value = { ...fx.value, [k]: 'fall' }
  await wait(165)
  edit(change)
  fx.value = { ...fx.value, [k]: `rise ${tone}` }
  play('ceramic', tone === 'good' ? 3 : 0)
  await wait(400)
}
const locate = (s: DavinciState, k: number) => s.rows.flat().find((t) => t.k === k)

async function perform(e: GameEvent, after: DavinciState) {
  const mine = live.value && e.seat === props.session.mySeat
  switch (e.type) {
    case 'ready': if (!mine) play('tick'); return
    case 'start': shown.value = after; play('slide'); return wait(320)
    case 'draw':
      caption.value = `${youOr(e.seat)}抽了一块${COLOR_NAMES[e.c as Color]}牌`
      play('card')
      if (mine) vibrate(10)
      await fly(find(`[data-pool="${e.c}"] .stone`), find('[data-stand]'), 420)
      // 数字盘开着就是正在盘算，直接给他看
      if (mine && after.drawn?.k === e.k && after.drawn!.n !== null && aim.value === null) cover()
      edit((s) => { s.left[e.c as Color]--; s.phase = 'guess'; s.drawn = { k: e.k, c: e.c, n: after.drawn?.k === e.k ? after.drawn!.n : null, up: false } })
      play('wood')
      return wait(mine ? 240 : 160)
    case 'guess': {
      const at = shown.value.rows[e.to]!.findIndex((t) => t.k === e.k)
      caption.value = `${youOr(e.seat)}猜${youOr(e.to)}的第 ${at + 1} 块是${tileName(e.c, e.n)}`
      ask.value = { k: e.k, n: e.n, verdict: null }
      play('tick')
      if (mine) vibrate(10)
      await wait(mine ? 360 : 640)
      ask.value = { k: e.k, n: e.n, verdict: e.ok ? 'hit' : 'miss' }
      caption.value += e.ok ? '，猜中了' : '，猜错了'
      shine(e.ok ? 'hit' : 'miss')
      edit((s) => { s.log = after.log; s.streak = e.streak })
      if (e.ok) {
        play('combo', Math.min(7, e.streak + 1))
        if (e.streak > 1) { const key = ++serial; combo.value = { key, count: e.streak }; later(() => { if (combo.value?.key === key) combo.value = null }, 1100) }
        await topple(e.k, 'good', (s) => { const t = locate(s, e.k); if (t) { t.up = true; t.n = e.n } })
      } else {
        play('error')
        if (mine) vibrate([20, 40, 20])
        fx.value = { ...fx.value, [e.k]: 'wobble' }
        await wait(420)
      }
      await wait(120)
      ask.value = null
      return
    }
    case 'flip': return topple(e.k, 'bad', (s) => { if (s.drawn) { s.drawn.up = true; s.drawn.n = e.n } })
    case 'reveal':
      caption.value = `${youOr(e.seat)}亮出${tileName(e.c, e.n)}`
      shine('miss')
      await topple(e.k, 'bad', (s) => { const t = locate(s, e.k); if (t) { t.up = true; t.n = e.n } })
      return wait(160)
    case 'insert': {
      const tile = shown.value.drawn
      if (!tile) return
      caption.value = `${youOr(e.seat)}把${e.up ? '亮出的' : '新'}牌插到了第 ${e.at + 1} 位`
      // 先腾出位置让其他牌滑开，再从旁边飞进来
      landing.value = e.k
      edit((s) => { s.rows[e.seat]!.splice(e.at, 0, { ...tile, up: e.up }) })
      play('slide')
      await nextTick()
      const flight = fly(find('[data-stand] .stone'), find(`[data-tile="${e.k}"]`), 460)
      edit((s) => { s.drawn = null })
      await flight
      landing.value = null
      play('wood')
      return wait(180)
    }
    case 'stop': say(e.seat, '停手'); return wait(mine ? 60 : 260)
    case 'out': caption.value = `${youOr(e.seat)}出局了`; say(e.seat, '全部亮出'); play('stamp'); return wait(480)
    case 'over': caption.value = `${youOr(e.seat)}守到了最后`; return wait(200)
  }
}

// ---------------- 轮到我 ----------------
const canAct = computed(() => live.value && props.session.isMyTurn && !props.session.busy && !props.session.result && !animating.value)
const send = (action: DavinciAction) => { uncover(); props.session.dispatch(action) }
const myRow = computed(() => shown.value.rows[me.value]!)

// 摆牌：数字牌已经排好，百搭逐块点缺口放进去；点放好的百搭可以拿回来
const arranging = computed(() => live.value && shown.value.phase === 'ready' && !shown.value.ready[me.value])
const placed = ref<number[]>([])
const wild = computed(() => (arranging.value ? myRow.value.filter((t) => t.n === JOKER) : []))
const loose = computed(() => wild.value.filter((t) => !placed.value.includes(t.k)))
watch(() => (arranging.value ? myRow.value.map((t) => `${t.k}:${t.n}`).join() : ''), (mine) => { placed.value = mine ? myRow.value.filter((t) => t.n !== JOKER).map((t) => t.k) : [] }, { immediate: true })
const ownTiles = computed(() => (arranging.value ? placed.value.flatMap((k) => myRow.value.filter((t) => t.k === k)) : myRow.value))
function finishArranging() { if (canAct.value && !loose.value.length) send({ type: 'ready', at: wild.value.map((t) => placed.value.indexOf(t.k)) }) }

const gaps = computed(() => {
  if (!canAct.value) return []
  if (arranging.value) return loose.value.length ? Array.from({ length: placed.value.length + 1 }, (_, i) => i) : []
  return shown.value.phase === 'place' && shown.value.drawn ? gapsFor(myRow.value, shown.value.drawn) : []
})
function fillGap(at: number) {
  if (!canAct.value) return
  if (!arranging.value) { send({ type: 'place', at }); return }
  const next = loose.value[0]
  if (next) { placed.value = [...placed.value.slice(0, at), next.k, ...placed.value.slice(at)]; play('wood') }
}

// 亮自己的牌：先选中再确认，免得误触
const chosen = ref<number | null>(null)
watch(() => [shown.value.phase, shown.value.turn], () => { chosen.value = null })
const mustReveal = computed(() => canAct.value && shown.value.phase === 'reveal')
const ownUsable = (t: Tile) => (mustReveal.value ? !t.up : canAct.value && arranging.value && t.n === JOKER)
function pickOwn(t: Tile) {
  if (arranging.value) { placed.value = placed.value.filter((k) => k !== t.k); play('slide'); return }
  chosen.value = chosen.value === t.k ? null : t.k
  play('tick')
}
function revealChosen() { const at = myRow.value.findIndex((t) => t.k === chosen.value); if (at >= 0) send({ type: 'reveal', at }) }

// ---------------- 数字盘与笔记 ----------------
const target = ref<number | null>(null)
const aim = computed(() => {
  if (target.value === null || !live.value || props.session.result) return null
  for (const [to, row] of shown.value.rows.entries()) { const at = row.findIndex((t) => t.k === target.value); if (at >= 0 && !row[at]!.up && to !== me.value) return { to, at, tile: row[at]! } }
  return null
})
const color = computed(() => relayColor(shown.value))
const wrongColor = computed(() => color.value !== null && !!aim.value && color.value !== aim.value.tile.c)
const canGuess = computed(() => canAct.value && shown.value.phase === 'guess' && !wrongColor.value)
const fallen = computed(() => shown.value.out.includes(me.value))
const canOpen = computed(() => live.value && !props.session.result && !fallen.value && shown.value.phase !== 'ready')
const foeUsable = (t: Tile) => canOpen.value && !t.up
const whyNot = computed(() => (wrongColor.value ? '黑白接力须换色才能继续猜。' : canGuess.value ? '' : canAct.value ? (shown.value.phase === 'draw' ? '先抽一块牌再猜。' : '先处理好自己的牌。') : '还没轮到你，可以先做笔记。'))
function openPad(t: Tile) { uncover(); target.value = target.value === t.k ? null : t.k; play('tick') }
function makeGuess(n: number) { if (aim.value && canGuess.value) { const { to, at } = aim.value; target.value = null; send({ type: 'guess', to, at, n }) } }
// 轮到别人时收起数字盘里的猜测，笔记可以继续写
watch(() => aim.value === null, (gone) => { if (gone) target.value = null })

/** 笔记只存在本机，跟着这一局的会话走：悔棋会重建界面，但不丢笔记；新开一局清空 */
const NOTES = notebook(props.session, props.session.state.turns === 0 && !props.session.state.log.length)
const notes = ref<Record<number, number[]>>(NOTES.pages)
watch(notes, (pages) => { NOTES.pages = pages })
/** 新抽的牌还盖着时当作不知道，不然对手牌上的笔记会少掉那个数字 */
const seen = computed<DavinciState>(() => { const s = shown.value; return sealed.value && s.drawn ? { ...s, drawn: { ...s.drawn, n: null } } : s })
const known = computed(() => Object.fromEntries(seen.value.rows.flatMap((row, to) => (to === me.value ? [] : row.flatMap((t, at) => (t.up ? [] : [[t.k, blockedAt(seen.value, props.session.mySeat, to, at)]]))))) as Record<number, ReturnType<typeof blockedAt>>)
/** 后来被排除的数字自动从笔记里隐去 */
const notesOf = (t: Tile) => (live.value && !t.up ? (notes.value[t.k] ?? []).filter((n) => !known.value[t.k]?.[n]) : [])
const missesOf = (t: Tile) => (t.up || t.n !== null ? [] : [...new Set(shown.value.log.filter((g) => g.k === t.k && !g.ok).map((g) => g.n))])
function jot(n: number) { if (!aim.value) return; const { k } = aim.value.tile, old = notes.value[k] ?? []; notes.value = { ...notes.value, [k]: old.includes(n) ? old.filter((x) => x !== n) : [...old, n].sort((a, b) => a - b) } }
function wipe() { if (aim.value) notes.value = { ...notes.value, [aim.value.tile.k]: [] } }

// ---------------- 桌面 ----------------
/** 手机上坐满四人：对手的名字挪到牌列左边，省出一行高度 */
const cramped = ref(false)
let observer: ResizeObserver | null = null
onMounted(() => {
  const measure = () => { const el = root.value; if (el) cramped.value = (el.clientWidth < 540 || el.clientHeight < 480) && shown.value.rows.length > 3 }
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(root.value!)
})
onBeforeUnmount(() => observer?.disconnect())
/** 对手从自己的下家起按行动顺序排 */
const rivals = computed(() => shown.value.rows.map((_, i) => (me.value + i) % shown.value.rows.length).slice(1))
const acting = (seat: Seat) => !props.session.result && (shown.value.phase === 'ready' ? !shown.value.ready[seat] : shown.value.phase !== 'over' && shown.value.turn === seat)
const badgeOf = (seat: Seat) => (shown.value.phase === 'ready' ? (shown.value.ready[seat] ? '已就绪' : '摆牌中') : shown.value.phase === 'over' && !shown.value.out.includes(seat) ? '获胜' : '')
const canDraw = computed(() => canAct.value && shown.value.phase === 'draw')
const history = computed(() => shown.value.log.map((g, i) => ({ ...g, id: i })).reverse())
const standText = computed(() => {
  const { drawn, turn, phase, left } = shown.value
  if (arranging.value) return loose.value.length ? '百搭待放' : ''
  if (sealed.value) return '点一下翻开'
  if (drawn) return drawn.up ? '猜错亮出' : `${nameOf(turn)}刚抽的`
  return phase === 'ready' ? '' : left[0] + left[1] ? '抽到的牌' : '牌已抽完'
})

const hint = computed(() => {
  const s = shown.value
  if (caption.value) return caption.value
  if (props.session.result || s.phase === 'over') return `对局结束，${youOr(s.rows.findIndex((_, i) => !s.out.includes(i)))}守到了最后`
  if (s.phase === 'ready') {
    if (!live.value) return '大家正在摆牌'
    if (s.ready[me.value]) return `等 ${s.ready.filter((r) => !r).length} 位玩家摆好牌`
    if (loose.value.length) return `你有${tileName(loose.value[0]!.c, JOKER)}，点一个缺口放进去`
    return wild.value.length ? '点百搭可以拿回来重放，没问题就点就绪' : '看好自己的牌，没问题就点就绪'
  }
  const doing = s.phase === 'draw' ? '抽牌' : s.phase === 'guess' ? '猜牌' : s.phase === 'place' ? '把牌插进牌列' : '选一块牌亮出'
  if (live.value && fallen.value) return `你已出局，可以继续观看。${nameOf(s.turn)}正在${doing}`
  if (!live.value || s.turn !== me.value) return `等${nameOf(s.turn)}${doing}`
  if (!props.session.isMyTurn) return '稍等，马上轮到下一位'
  if (s.phase === 'draw') return s.left[0] && s.left[1] ? '轮到你：先抽一块，黑还是白？' : `${COLOR_NAMES[s.left[0] ? 1 : 0]}牌抽完了，抽一块${COLOR_NAMES[s.left[0] ? 0 : 1]}牌`
  if (s.phase === 'place') return s.drawn?.up ? '猜错了，点缺口把这块牌亮着插进去' : '点缺口，把新牌藏进牌列'
  if (s.phase === 'reveal' && s.drawn) return '亮新牌或用一次移花接木，改亮一块旧暗牌'
  if (relayStuck(s)) return `对手没有${COLOR_NAMES[color.value!]}色暗牌了，只能停手`
  if (color.value !== null) return '接力只能猜' + COLOR_NAMES[color.value] + '牌，也可停手'
  if (s.phase === 'reveal') return chosen.value === null ? '猜错了，选自己的一块暗牌亮出' : '确定亮这一块？也可以换一块'
  if (s.streak) return s.drawn ? '猜中了！接着猜，或者停手把新牌藏好' : '猜中了！接着猜，或者停手'
  return s.drawn ? '点对手的一块暗牌，猜它的数字' : '牌抽完了，直接猜；猜错要亮自己的一块'
})
</script>

<script lang="ts">
/** 每局会话一本笔记 */
const books = new WeakMap<object, { pages: Record<number, number[]> }>()
function notebook(session: object, fresh: boolean) {
  const book = (!fresh && books.get(session)) || { pages: {} }
  books.set(session, book)
  return book
}
</script>

<template>
  <div ref="root" class="davinci"><div class="layout" :class="`foes-${rivals.length}`">
    <section class="foes" data-tour="step-3" aria-label="对手的牌列">
      <Rack
        v-for="seat in rivals" :key="seat" class="foe" :aside="cramped" :tiles="shown.rows[seat]!" :lives="hiddenCount(shown.rows[seat]!)" :name="nameOf(seat)" :on="acting(seat)" :out="shown.out.includes(seat)" :badge="badgeOf(seat)" :said="said?.seat === seat ? said.text : undefined" :limit="68"
        :fx="fx" :landing="landing" :ask="ask" :chosen="target" :usable="foeUsable" :lit="canGuess" :gaps="[]" :notes="notesOf" :misses="missesOf" @pick="openPad"
      />
    </section>

    <section class="middle">
      <div class="piles" data-tour="step-2">
        <button v-for="c in COLORS" :key="c" type="button" class="pile" :class="{ call: canDraw && shown.left[c], bare: !shown.left[c] }" :data-pool="c" :aria-disabled="!canDraw || !shown.left[c]" :aria-label="`抽一块${COLOR_NAMES[c]}牌，剩 ${shown.left[c]} 块`" :data-tip="shown.left[c] ? `${COLOR_NAMES[c]}牌|还有 ${shown.left[c]} 块没抽。` : `${COLOR_NAMES[c]}牌|已经抽完了。`" @click="canDraw && shown.left[c] && send({ type: 'draw', c })">
          <span class="heap"><i v-for="layer in Math.min(3, shown.left[c])" :key="layer" :style="{ '--i': Math.min(3, shown.left[c]) - layer }"><Stone :c="c" :n="null" /></i></span>
          <small>{{ COLOR_NAMES[c] }} <b class="num">{{ shown.left[c] }}</b></small>
        </button>
      </div>
      <div class="stand">
        <div class="plinth" data-stand :class="{ full: shown.drawn || loose.length }">
          <span v-if="arranging && loose.length" class="held"><Stone v-for="t in loose" :key="t.k" :c="t.c" :n="t.n" /></span>
          <span v-else-if="shown.drawn" :key="shown.drawn.k" class="held" :class="fx[shown.drawn.k] ?? 'fresh'" :data-tip="sealed ? undefined : `${tileName(shown.drawn.c, shown.drawn.n)}|${shown.drawn.up ? '猜错了，要亮着插进牌列。' : shown.phase === 'place' ? '暗着插进牌列。' : shown.decoys?.[shown.turn] && hiddenCount(shown.rows[shown.turn]!) ? '停手时暗着插进牌列；猜错就亮着插，或者用移花接木改亮一块旧暗牌。' : '停手时暗着插进牌列，猜错就亮着插。'}`"><PeelCard class="mystery" :state="peel" label="刚抽的牌" @open="uncover"><Stone :c="shown.drawn.c" :n="shown.drawn.n" :up="shown.drawn.up" /><template #back><Stone :c="shown.drawn.c" :n="null" /></template></PeelCard></span>
        </div>
        <small>{{ standText }}</small>
      </div>
      <div class="log" aria-label="猜牌记录" tabindex="0">
        <p v-if="!history.length">猜过的牌会记在这里</p>
        <ol v-else>
          <li v-for="g in history" :key="g.id" :class="g.ok ? 'yes' : 'no'"><span>{{ nameOf(g.seat) }}</span><ArrowRight :size="12" aria-label="猜" /><span>{{ nameOf(g.to) }}</span><i class="chip-tile num" :class="g.c ? 'pale' : 'dark'">{{ g.n === JOKER ? '–' : g.n }}</i><Check v-if="g.ok" :size="16" :stroke-width="2.8" aria-label="猜中" /><X v-else :size="16" :stroke-width="2.8" aria-label="猜错" /></li>
        </ol>
      </div>
      <div v-if="combo" :key="combo.key" class="combo" aria-hidden="true"><b>连中 <span class="num">{{ combo.count }}</span></b></div>
    </section>

    <section class="bar" :class="{ turn: canAct }">
      <p aria-live="polite"><small v-if="shown.decoys" data-tip-tap tabindex="0" data-tip="移花接木|猜错时改亮旧牌，保留新抽暗牌。没有抽牌时不扣次数。">换{{ shown.decoys[me] }} · </small>{{ hint }}</p>
      <div v-if="canAct" class="acts">
        <UiButton v-if="arranging" class="go-ready" variant="primary" :disabled="loose.length > 0" @click="finishArranging">就绪</UiButton>
        <UiButton v-if="shown.phase === 'guess' && shown.streak" class="go-stop" variant="primary" @click="send({ type: 'stop' })">停手</UiButton>
        <UiButton v-if="mustReveal && shown.drawn" size="sm" @click="send({ type: 'showDrawn' })">亮新牌</UiButton>
        <UiButton v-if="mustReveal" variant="primary" :disabled="chosen === null" @click="revealChosen">亮出这块</UiButton>
      </div>
    </section>

    <Rack
      class="mine" data-tour="step-1" own :tiles="ownTiles" :lives="hiddenCount(myRow)" :name="nameOf(me)" :on="acting(me)" :out="shown.out.includes(me)" :badge="badgeOf(me)" :said="said?.seat === me ? said.text : undefined" :limit="76"
      :fx="fx" :landing="landing" :ask="ask" :chosen="chosen" :usable="ownUsable" lit :gaps="gaps" :notes="() => []" :misses="missesOf" @pick="pickOwn" @gap="fillGap"
    />

    <NumberPad
      v-if="aim" class="dial" :class="{ wide: shown.options.joker }" :who="nameOf(aim.to)" :order="aim.at + 1" :c="aim.tile.c" :blocks="known[aim.tile.k]!" :notes="notesOf(aim.tile)" :can-guess="canGuess" :reason="whyNot"
      @guess="makeGuess" @note="jot" @wipe="wipe" @close="target = null"
    />
    <i v-if="glow" :key="glow.key" class="glow" :class="glow.tone" aria-hidden="true" />
  </div></div>
</template>

<style scoped>
.davinci { position: relative; height: 100%; overflow: hidden; container-type: size; }
.layout { position: relative; display: grid; grid-template: 'foes' minmax(0, var(--foes)) 'middle' minmax(84px, 1fr) 'bar' auto 'mine' minmax(0, var(--mine)) / minmax(0, 1fr); gap: 6px; box-sizing: border-box; height: 100%; padding: 2px 10px max(8px, env(safe-area-inset-bottom)); --foes: 1.5fr; --mine: 1.25fr; }
.foes-2 { --foes: 1.95fr; --mine: 1.1fr; } .foes-3 { --foes: 2.75fr; --mine: 1.1fr; }
i { font-style: normal; }
.foes { grid-area: foes; display: grid; grid-auto-rows: minmax(0, 1fr); gap: 6px; min-height: 0; }
.mine { grid-area: mine; }

.middle { grid-area: middle; position: relative; display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 0; --w: clamp(34px, min((100cqh - 60px) * .075, 11.5cqw), 44px); }
.piles { flex: none; display: flex; gap: 8px; }
.pile { display: grid; justify-items: center; gap: 7px; min-width: 40px; padding: 4px 2px 2px; border: 0; border-radius: 12px; background: none; cursor: default; }
.heap { position: relative; display: block; width: var(--w); height: calc(var(--w) * 1.36); border-radius: 8px; }
.heap i { position: absolute; inset: 0; transform: translate(calc(var(--i) * 2px), calc(var(--i) * -2.5px)); }
.bare .heap, .plinth { box-shadow: inset 0 0 0 1.5px var(--border-strong); }
.pile small, .stand small { font-size: 12px; line-height: 1.25; color: var(--text); white-space: nowrap; }
.pile small b { color: var(--text-h); font-size: 13.5px; }
.pile .stone { --lift: 0px; }
.call { cursor: pointer; }
.call .heap { box-shadow: 0 0 0 4px var(--accent), 0 0 18px #f6d365; animation: beckon .75s ease-in-out infinite alternate; }
@keyframes beckon { to { transform: translateY(-4px); } }
.stand { flex: none; display: grid; justify-items: center; gap: 7px; min-width: 62px; padding-top: 4px; }
.plinth { position: relative; min-width: var(--w); height: calc(var(--w) * 1.36); border-radius: 8px; }
.plinth.full { box-shadow: none; }
.held { display: flex; gap: 4px; transform-origin: 50% 100%; } .mystery { --peel-r: calc(var(--w) * .15); }
/* 从牌堆飞到后竖起来 */
.fresh { animation: erect .34s var(--ease-spring) backwards; }
.held.fall { animation: tip .17s ease-in forwards; } .held.rise { animation: erect .4s var(--ease-spring) backwards; }
.held.bad :deep(.stone) { filter: drop-shadow(0 0 10px #ef6a46); }
@keyframes erect { from { transform: perspective(260px) rotateX(80deg); } }
@keyframes tip { to { transform: perspective(260px) rotateX(-88deg); } }

.log { flex: 1; align-self: stretch; min-width: 0; max-width: 340px; padding: 5px 9px 5px 10px; overflow: hidden auto; overscroll-behavior: contain; border: 1.5px solid var(--border); border-radius: 13px; background: color-mix(in srgb, var(--surface) 82%, transparent); }
.log p { display: grid; place-items: center; height: 100%; font-size: 12px; line-height: 1.5; text-align: center; color: var(--text); }
.log ol { display: grid; gap: 1px; margin: 0; padding: 0; list-style: none; }
.log li { display: flex; align-items: center; gap: 5px; min-height: 25px; font-size: 12.5px; color: var(--text-h); }
.log li:first-child { animation: note .3s var(--ease-out) backwards; }
@keyframes note { from { opacity: 0; transform: translateY(-8px); } }
.log li span { overflow: hidden; max-width: 5.2em; text-overflow: ellipsis; white-space: nowrap; }
.log li svg { flex: none; color: var(--text-faint); }
.log .yes > svg:last-child { color: var(--success); } .log .no > svg:last-child { color: var(--danger); }
.chip-tile { flex: none; min-width: 22px; margin-left: auto; padding: 0 4px; border-radius: 5px; font-family: Palatino, 'Palatino Linotype', 'Times New Roman', serif; font-size: 13px; font-weight: 700; line-height: 20px; text-align: center; }
.dark { background: #332b25; color: #fdf0d2; box-shadow: inset 0 0 0 1px #8c7d6c; } .pale { background: #f8f0e0; color: #211b16; box-shadow: inset 0 0 0 1.2px #211b16; }
.combo { position: absolute; z-index: 8; inset: -18px 0 auto; display: grid; place-items: center; pointer-events: none; }
.combo b { padding: 5px 22px; border-radius: 99px; background: #2d7353; color: var(--ivory); font-size: 24px; font-weight: 800; line-height: 1.5; box-shadow: 0 0 0 2px var(--ink), 0 4px 0 2px #1c4f38, 0 0 0 7px #f6d36555; animation: combo 1.08s var(--ease-out) both; }
@keyframes combo { 0% { transform: scale(.4); opacity: 0; } 18% { transform: scale(1.14); opacity: 1; } 32%, 74% { transform: scale(1); opacity: 1; } 100% { transform: translateY(-16px); opacity: 0; } }

.bar { grid-area: bar; display: flex; align-items: center; justify-content: center; gap: 12px; min-height: 48px; }
.bar p { padding: 5px 15px; border-radius: 17px; background: color-mix(in srgb, var(--surface) 70%, transparent); color: var(--text-h); font-size: 14px; line-height: 1.45; text-align: center; text-wrap: balance; transition: background-color .2s, color .2s; }
.bar.turn p { background: color-mix(in srgb, var(--accent) 16%, var(--surface)); box-shadow: inset 0 0 0 1.5px var(--accent-border); font-weight: 600; }
.acts { flex: none; display: flex; gap: 8px; } .acts:empty { display: none; }

.dial { z-index: 12; grid-column: 1 / -1; grid-row: middle-start / mine-end; align-self: end; justify-self: center; width: min(100%, 430px); }
.glow { position: absolute; z-index: 9; inset: 0; pointer-events: none; animation: glow .74s ease-out both; }
.glow.hit { box-shadow: inset 0 0 70px 6px #7ec99baa; } .glow.miss { box-shadow: inset 0 0 70px 6px #d94a2b99; }
@keyframes glow { 0% { opacity: 0; } 22% { opacity: 1; } 100% { opacity: 0; } }

/* 平板与桌面：对手横排，中间是牌堆与记录 */
@container (min-width: 700px) and (min-height: 480px) {
  .layout { grid-template-rows: minmax(0, 1.15fr) minmax(212px, 1fr) auto minmax(0, 1fr); gap: 12px; padding: 6px 22px 16px; }
  .foes { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 16px; }
  .middle { --w: clamp(48px, 9.4cqh, 66px); gap: 38px; }
  .piles { gap: 20px; } .pile, .stand { gap: 12px; }
  .pile small, .stand small { font-size: 13.5px; } .pile small b { font-size: 16px; }
  .stand { min-width: 96px; }
  .log { flex: 0 1 330px; max-height: 210px; padding: 8px 14px 8px 16px; }
  .log p { font-size: 13.5px; }
  .log li { min-height: 29px; gap: 8px; font-size: 14px; }
  .combo b { font-size: 34px; }
  .bar { min-height: 52px; } .bar p { padding: 8px 20px; font-size: 15.5px; }
  /* 盖住记录，留出牌堆和刚抽的牌 */
  .dial { grid-row: middle; justify-self: end; width: min(50cqw, 430px); --key: 41px; }
}
/* 手机横屏：对手在左，牌堆、提示和自己的牌在右 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .layout { grid-template: 'foes middle' minmax(76px, .8fr) 'foes bar' auto 'foes mine' minmax(0, 1.45fr) / minmax(0, 1.22fr) minmax(0, 1fr); gap: 4px 14px; padding: 0 10px 6px; }
  /* 两人局牌列长：对手和自己左右平分，各排两行 */
  .layout.foes-1 { grid-template: 'foes mine' minmax(0, 1fr) 'middle bar' 80px / minmax(0, 1fr) minmax(0, 1fr); }
  .foes { gap: 3px; }
  .middle { --w: 35px; gap: 7px; }
  .piles { gap: 4px; }
  .stand { min-width: 48px; }
  .log { padding: 3px 7px 3px 5px; }
  .log li { gap: 3px; min-height: 23px; font-size: 12px; } .log li span { max-width: 3em; } .chip-tile { min-width: 20px; padding: 0 2px; }
  .pile, .stand { gap: 5px; padding-top: 5px; }
  .bar { min-height: 46px; gap: 8px; } .bar p { padding: 3px 11px; font-size: 13px; line-height: 1.35; }
  .dial { grid-area: 1 / 1 / -1 / -1; align-self: center; justify-self: end; width: 296px; } .dial.wide { width: 344px; }
}
</style>
