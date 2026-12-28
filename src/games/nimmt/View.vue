<script setup lang="ts">
import { ArrowRight, TriangleAlert } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CardFan from '../shared/CardFan.vue'
import { openPicks } from '../shared/simultaneous'
import Bull from './Bull.vue'
import NimmtCard from './NimmtCard.vue'
import { forecast, capacity, narrowRow, reverseTrick, FULL, HAND, headsOf, type NimmtAction, type NimmtState, asideOf, sumHeads, totalsOf } from './rules'

const props = defineProps<{ session: GameSession<NimmtState, NimmtAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<NimmtState>(props.session.state)
const animating = ref(false)
const news = ref('')
/** 正在接的那张属于谁 */
const acting = ref<Seat | null>(null)
/** 从座位上起飞的牌：先按桌上的大小画出来，再复制一份飞走 */
const lifted = ref<{ seat: Seat; card: number } | null>(null)
/** 第 6 张刚落下、前 5 张还没被收走 */
const sixth = ref<{ row: number; card: number } | null>(null)
const bites = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const summary = ref<{ round: number; gained: number[]; totals: number[] } | null>(null)
const root = ref<HTMLElement | null>(null)
interface Item { events: GameEvent[]; state: NimmtState }
const queue: Item[] = []
let alive = true
let biteId = 0
/** 还没演的整轮结算数；单纯「某人选好了」不算积压 */
const backlog = () => queue.filter((item) => item.events.some((e) => e.type !== 'pick')).length
/** 人多时整体快一点，积压时再快一点 */
const pace = () => (backlog() ? 0.6 : 1) * (shown.value.hands.length > 6 ? 0.85 : 1)
const sleeping = new Set<() => void>()
function wait(ms: number) {
  if (document.hidden) return Promise.resolve()
  return new Promise<void>((done) => {
    const finish = () => { clearTimeout(timer); sleeping.delete(finish); done() }
    const timer = setTimeout(finish, ms * pace())
    sleeping.add(finish)
  })
}
/** 切到后台时不再等，直接追上 */
const onHide = () => { if (document.hidden) [...sleeping].forEach((finish) => finish()) }
document.addEventListener('visibilitychange', onHide)
onBeforeUnmount(() => { alive = false; document.removeEventListener('visibilitychange', onHide); [...sleeping].forEach((finish) => finish()) })

const find = (selector: string) => root.value?.querySelector(selector) ?? null
const cell = (row: number, i: number) => find(`[data-row="${row}"] [data-cell="${i}"]`)
/** 动画迟迟不结束时超时就继续，不让牌局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number, options: { arc?: number; catcher?: Element | null } = {}) => Promise.race([flyTo(from, to, { duration: duration * pace(), ...options }), wait(duration + 220)])
function edit(change: (s: NimmtState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as NimmtState; change(s); shown.value = s }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    if (!document.hidden && backlog() < 2) {
      try {
        for (const e of events) {
          if (e.type === 'pick') picking(e, events, state)
          else { animating.value = true; await perform(e) }
          if (!alive) return
          if (document.hidden) break
        }
        await landing()
      } catch (error) { console.warn('[nimmt] 演出中断，直接显示结果', error) }
    }
    acting.value = null
    lifted.value = null
    sixth.value = null
    summary.value = null
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}

/** 有人扣好了一张。自己的牌从手里飞到座位上，别人的只冒出一张牌背 */
function picking(e: GameEvent, all: GameEvent[], state: NimmtState) {
  const mine = e.seat === props.session.mySeat
  const card = mine ? (state.picks.value[e.seat] ?? (all.find((x) => x.type === 'reveal')?.cards as Array<{ seat: Seat; card: number }> | undefined)?.find((c) => c.seat === e.seat)?.card ?? null) : null
  if (mine) { void fly(find(`.hand [data-card="${card}"]`), find(`[data-seat="${e.seat}"] [data-slot]`), 340); play('card') } else play('tick')
  edit((s) => { s.picks.done[e.seat] = true; s.picks.value[e.seat] = card })
}

const flights = new Set<Promise<unknown>>()
const track = (flight: Promise<unknown>) => { flights.add(flight); void flight.finally(() => flights.delete(flight)) }
const landing = () => Promise.all([...flights])
/** 人越多每张接得越快，一轮总时长差不多 */
const beat = () => Math.max(190, Math.min(420, 1900 / shown.value.hands.length))

async function lift(seat: Seat, card: number) {
  acting.value = seat
  lifted.value = { seat, card }
  await nextTick()
  return find(`[data-seat="${seat}"] .lifted`)
}
function bite(seat: Seat, amount: number) {
  const id = ++biteId
  bites.value = [...bites.value, { id, seat, amount }]
  setTimeout(() => { bites.value = bites.value.filter((b) => b.id !== id) }, 1100)
}
/** 吃得越多震得越明显 */
function quake(heads: number) {
  if (reducedMotion() || document.hidden) return
  const d = Math.min(7, 2 + heads / 4)
  find('.board')?.animate([0, -d, d * 0.8, -d * 0.5, d * 0.25, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? d / 3 : 0}px)` })), { duration: 340, easing: 'ease-out' })
}
/** 第 6 张从最后一格滑回行首 */
function slide(from: DOMRect | undefined, to: Element | null) {
  if (!from || !to || reducedMotion() || document.hidden) return
  const now = to.getBoundingClientRect()
  to.animate([{ transform: `translate(${from.left - now.left}px, ${from.top - now.top}px)` }, { transform: 'none' }], { duration: 320 * pace(), easing: 'cubic-bezier(.22,1,.36,1)' })
}
/** 接在左边：整行往右挪一格，空出第一格（记作 0）；已经有 5 张时，最右边那张挪进第 6 格 */
async function shove(row: number, cards: number[]) {
  const spots = cards.map((_, i) => cell(row, i)?.firstElementChild?.getBoundingClientRect())
  edit((s) => { s.rows[row] = [0, ...cards.slice(0, FULL - 1)] })
  if (cards.length >= FULL) sixth.value = { row, card: cards[FULL - 1]! }
  await nextTick()
  spots.forEach((from, i) => slide(from, i === FULL - 1 ? find(`[data-row="${row}"] .over`) : cell(row, i + 1)?.firstElementChild ?? null))
  await wait(Math.min(220, beat()))
}

async function perform(e: GameEvent) {
  const who = e.seat === undefined ? '' : nameOf(e.seat), mine = e.seat === props.session.mySeat
  switch (e.type) {
    case 'reveal':
      await landing()
      await wait(320)
      news.value = reverseTrick(shown.value) ? '赶集日，从大到小依次接' : '同时翻开，从小到大依次接'
      edit((s) => {
        s.queue = e.cards
        s.hands = s.hands.map((hand, i) => hand.filter((card) => !e.cards.some((c: { seat: Seat; card: number }) => c.seat === i && c.card === card)))
        s.picks = openPicks(s.hands.length)
      })
      play('slide')
      await wait(700)
      break
    case 'place': {
      news.value = `${who}的 ${e.card} 接到第 ${e.row + 1} 行${e.left ? '左边' : ''}`
      if (e.left) {
        // 左边要先让位：等前面几张都落定再挪，不然落点会错开
        await landing()
        await shove(e.row, shown.value.rows[e.row]!)
        const flight = fly(await lift(e.seat, e.card), cell(e.row, 0), Math.max(300, beat()))
        edit((s) => { s.queue = s.queue.filter((q) => q.seat !== e.seat) })
        await flight
        edit((s) => { s.rows[e.row]![0] = e.card })
        play('card')
        break
      }
      const source = await lift(e.seat, e.card)
      track(fly(source, cell(e.row, e.nth - 1), Math.max(300, beat())).then(() => { edit((s) => { s.rows[e.row]!.push(e.card) }); play('card') }))
      edit((s) => { s.queue = s.queue.filter((q) => q.seat !== e.seat) })
      await wait(beat())
      break
    }
    case 'low':
      await landing()
      acting.value = e.seat
      news.value = `${who}的 ${e.card} ${misfit.value}`
      play('pop')
      await wait(mine ? 120 : 420)
      break
    case 'take': {
      await landing()
      const chosen = e.why === 'low', chip = find(`[data-seat="${e.seat}"]`)
      news.value = chosen ? `${who}收走第 ${e.row + 1} 行，吃 ${e.heads} 个牛头` : `${who}的 ${e.card} 是第 ${e.cards.length + 1} 张，吃掉 ${e.heads} 个牛头`
      acting.value = e.seat
      let from: DOMRect | undefined
      if (e.left) {
        await shove(e.row, e.cards)
        const flight = fly(await lift(e.seat, e.card), cell(e.row, 0), Math.max(320, beat()))
        edit((s) => { s.queue = s.queue.filter((q) => q.seat !== e.seat) })
        await flight
        edit((s) => { s.rows[e.row]![0] = e.card })
        await nextTick()
        play('stamp')
        await wait(180)
      } else if (!chosen) {
        const flight = fly(await lift(e.seat, e.card), cell(e.row, FULL), Math.max(320, beat()))
        edit((s) => { s.queue = s.queue.filter((q) => q.seat !== e.seat) })
        await flight
        sixth.value = { row: e.row, card: e.card }
        play('stamp')
        await wait(180)
        from = cell(e.row, FULL)?.getBoundingClientRect()
      }
      // 整行飞向吃牛头的人
      const eaten = Array.from({ length: e.cards.length }, (_, i) => (e.left ? (i === FULL - 1 ? find(`[data-row="${e.row}"] .over`) : cell(e.row, i + 1)?.firstElementChild) : cell(e.row, i)?.firstElementChild) ?? null)
      await Promise.all(eaten.map(async (el, i) => {
        await wait(i * 45)
        const flight = fly(el, chip?.querySelector('[data-heads]') ?? null, 420, { arc: 30, catcher: chip })
        // 副本已经起飞，原来的位置先空出来；这几张牌随后就从行里移除
        if (el instanceof HTMLElement) el.style.visibility = 'hidden'
        await flight
        play('tick')
      }))
      edit((s) => { s.rows[e.row] = chosen ? [] : [e.card]; s.rounds.at(-1)![e.seat]! += e.heads })
      sixth.value = null
      bite(e.seat, e.heads)
      quake(e.heads)
      play(e.heads >= 10 ? 'error' : 'stamp')
      if (mine) vibrate([20, 40, 20])
      await nextTick()
      if (chosen) {
        const flight = fly(await lift(e.seat, e.card), cell(e.row, 0), 320)
        edit((s) => { s.queue = s.queue.filter((q) => q.seat !== e.seat) })
        await flight
        edit((s) => { s.rows[e.row] = [e.card] })
        play('card')
      } else slide(from, cell(e.row, 0))
      await wait(300)
      break
    }
    case 'round':
      await landing()
      acting.value = null
      if (e.over) { news.value = '对局结束'; break }
      await wait(350)
      news.value = `第 ${e.round} 局打完`
      summary.value = { round: e.round, gained: e.gained, totals: e.totals }
      play('success')
      await Promise.race([wait(4200 / pace()), new Promise<void>((done) => { closeSummary = done })])
      summary.value = null
      break
    case 'deal': play('slide'); break
  }
}
let closeSummary = () => {}
const standings = computed(() => (summary.value ? summary.value.totals.map((total, seat, all) => ({ seat, total, rank: 1 + all.filter((t) => t < total).length, gained: summary.value!.gained[seat]! })).sort((a, b) => a.total - b.total) : []))

// ---------------- 座位 ----------------
const replaying = computed(() => props.session.mode === 'replay')
const me = computed(() => props.session.mySeat)
/** 复盘可以切换视角，统一用名字，不然分不清「你」是谁 */
const nameOf = (seat: Seat) => (seat === me.value && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const totals = computed(() => totalsOf(shown.value))
const limit = computed(() => shown.value.options.limit)
const both = computed(() => !!shown.value.options.both)
/** 要自己选一行收走的原因 */
const misfit = computed(() => (both.value ? '四行的两头都接不上' : '比四行末尾都小'))
/** 进度条的满格：有上限时是上限，一局定胜负时取全场最多的人 */
const scale = computed(() => limit.value || Math.max(1, ...totals.value))
const seats = computed(() => {
  const s = shown.value, choosing = s.phase === 'row' && !animating.value ? s.queue[0]?.seat : undefined
  return s.hands.map((_, i) => (i + (me.value ?? 0)) % s.hands.length).map((seat) => {
    const open = s.queue.find((q) => q.seat === seat)?.card ?? null, picked = s.picks.value[seat] ?? null
    const before = replaying.value && !s.picks.done.some(Boolean) && s.phase !== 'row' ? s.last.find((p) => p.seat === seat)?.card ?? null : null
    const done = !!s.picks.done[seat]
    return {
      seat, name: nameOf(seat), total: totals.value[seat]!, gained: s.rounds.at(-1)![seat]!, open, done, before, picked: replaying.value ? picked : null,
      todo: s.phase === 'pick' && !done && !animating.value && !props.session.result, turn: acting.value === seat || choosing === seat,
      status: open !== null ? `亮出 ${open}` : done ? '已出牌' : s.phase === 'pick' ? '还没出牌' : '',
    }
  })
})
const columns = computed(() => { const n = seats.value.length; return n > 5 ? Math.ceil(n / 2) : n })

// ---------------- 手牌与预告 ----------------
/** 复盘全明牌时点座位可以换着看谁的手牌 */
const looked = ref<Seat>(me.value ?? 0)
const holder = computed(() => me.value ?? (replaying.value ? looked.value : null))
const hand = computed(() => (holder.value === null ? [] : shown.value.hands[holder.value]!.filter((card) => card !== shown.value.picks.value[holder.value!]).map(String)))
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && !replaying.value)
const canPick = computed(() => ready.value && shown.value.phase === 'pick')
const canRow = computed(() => ready.value && shown.value.phase === 'row')
/** 手牌大小：矮屏上让出高度给牌阵和提示 */
const box = ref({ w: 375, h: 560 })
const fanSize = computed(() => { const { w, h } = box.value; return h < 300 ? 46 : h < 480 ? 56 : w >= 760 ? 88 : h < 560 ? 60 : 72 })
let observer: ResizeObserver | null = null
let measuring = 0
// 等下一帧再改手牌大小：在观察回调里直接改布局，浏览器会报「ResizeObserver loop」
onMounted(() => {
  const measure = () => { if (root.value) box.value = { w: root.value.clientWidth, h: root.value.clientHeight } }
  measure()
  observer = new ResizeObserver(() => { cancelAnimationFrame(measuring); measuring = requestAnimationFrame(measure) })
  observer.observe(root.value!)
})
onBeforeUnmount(() => { observer?.disconnect(); cancelAnimationFrame(measuring) })
const selected = ref<string[]>([])
watch(() => [shown.value.round, shown.value.trick, shown.value.phase, canPick.value], () => { if (!canPick.value) selected.value = [] })
const chosen = computed(() => (selected.value.length && canPick.value ? Number(selected.value[0]) : null))
/** 选中的牌、或者自己已经扣下的牌，按现在的桌面会接到哪里 */
const waitingCard = computed(() => (me.value !== null && !animating.value ? shown.value.picks.value[me.value] ?? null : null))
const aim = computed(() => { const card = chosen.value ?? waitingCard.value; return card === null ? null : { card, ...forecast(shown.value.rows, card, both.value, narrowRow(shown.value)) } })
function submit(card: string | undefined) {
  if (!card || !canPick.value) return
  vibrate(10)
  props.session.dispatch({ type: 'play', card: Number(card) })
  selected.value = []
}
function take(row: number) {
  if (!canRow.value) return
  vibrate(10)
  props.session.dispatch({ type: 'row', row })
}

const lines = computed(() => shown.value.rows.map((cards, i) => {
  // 0 是演出时空出来的第一格；要接在左边的预告也先空一格出来
  const limit = capacity(shown.value, i), heads = sumHeads(cards.filter(Boolean)), full = cards.length >= limit, aimed = aim.value?.row === i ? aim.value : null, front = !!aimed?.left && !aimed.heads
  return {
    cards: front ? [0, ...cards] : cards, heads, full, aimed, preview: front ? 0 : aimed && !aimed.heads ? aimed.nth - 1 : -1, doom: !!aimed && aimed.nth > limit,
    note: full ? '已满' : `可放 ${limit - cards.length}`,
    tip: `第 ${i + 1} 行，${cards.length} 张、${heads} 个牛头|${full ? `再接上来就是第 ${limit + 1} 张，要吃掉整行。` : `还能放 ${limit - cards.length} 张，之后再接的人要吃掉整行。`}`,
  }
}))
/** 要选行时标出牛头最少的；四行一样多就不用标 */
const lightest = computed(() => { const heads = lines.value.map((l) => l.heads), least = Math.min(...heads); return heads.every((n) => n === least) ? -1 : least })

const tip = computed(() => {
  const s = shown.value
  if (props.session.result && !animating.value) return '对局结束'
  if (animating.value) return news.value
  if (replaying.value) return s.phase === 'row' ? `等 ${nameOf(s.queue[0]!.seat)} 选一行收走` : s.phase === 'over' ? '对局结束' : `第 ${s.round} 局第 ${s.trick} 张，暗中选牌`
  if (s.phase === 'row') {
    const { seat, card } = s.queue[0]!
    return canRow.value ? `你的 ${card} ${misfit.value}，点一行收走` : `${nameOf(seat)}的 ${card} ${misfit.value}，等 ${nameOf(seat)} 选一行收走`
  }
  if (canPick.value) {
    const a = aim.value
    if (!a) return '选一张扣下，大家选好后一起翻开'
    if (a.row < 0) return `${a.card} ${both.value ? misfit.value : '比四行都小'}，要自己选一行吃掉，最少 ${a.heads} 个牛头`
    const side = !both.value ? '' : a.left ? '左边' : '右边'
    return a.heads > 0 ? `${a.card} 现在会成为第 ${a.row + 1} 行${side}的第 ${a.nth} 张，吃 ${a.heads} 个牛头` : `${a.card} 现在会接到第 ${a.row + 1} 行${side}，是第 ${a.nth} 张`
  }
  const slow = props.session.active.filter((seat) => seat !== me.value)
  const who = slow.length > 3 ? `还差 ${slow.length} 人` : slow.length ? `等 ${slow.map(nameOf).join('、')} 出牌` : '马上翻牌'
  return waitingCard.value === null ? who : `你扣下了 ${waitingCard.value}，${who}`
})
const labelOf = (card: string) => `${card}，${headsOf(Number(card))} 个牛头`
</script>

<template>
  <div ref="root" class="nimmt">
    <div class="layout" :class="{ crowd: seats.length > 5, blind: holder === null }">
      <section class="seats" data-tour="step-3" aria-label="所有玩家" :style="{ '--cols': columns, '--rows': seats.length }">
        <component
          :is="replaying && me === null ? 'button' : 'div'" v-for="p in seats" :key="p.seat" class="seat" :type="replaying && me === null ? 'button' : undefined" :data-seat="p.seat"
          :class="{ self: p.seat === me, todo: p.todo, turn: p.turn, watched: replaying && me === null && p.seat === holder }" :aria-label="`${p.name}，累计 ${p.total} 个牛头，本局 ${p.gained} 个${p.status ? `，${p.status}` : ''}`"
          :data-tip="`${p.name}|累计 ${p.total} 个牛头，本局吃了 ${p.gained} 个${p.status ? `。${p.status}` : ''}`" @click="replaying && me === null && (looked = p.seat)"
        >
          <b class="name">{{ p.name }}</b>
          <span class="heads" data-heads><Bull /><RollingNumber :value="p.total" /><small v-if="p.gained">本局 {{ p.gained }}</small></span>
          <span class="slot" data-slot>
            <span v-if="p.done || p.open !== null" class="flip" :class="{ up: p.open !== null || p.picked !== null }"><span class="side"><NimmtCard :card="null" mini /></span><span class="side front"><NimmtCard :card="p.open ?? p.picked ?? 1" mini /></span></span>
            <span v-else-if="p.before !== null" class="past"><NimmtCard :card="p.before" mini /></span>
          </span>
          <span class="gauge" aria-hidden="true"><i :style="{ width: `${Math.min(100, (p.total / scale) * 100)}%` }" :class="{ near: limit && p.total >= limit * 0.75 }" /></span>
          <span v-if="lifted?.seat === p.seat" class="lifted"><NimmtCard :card="lifted.card" /></span>
          <FloatingDelta class="bite" :items="bites.filter((b) => b.seat === p.seat)" />
        </component>
      </section>

      <p class="meta num"><span>第 {{ shown.round }} 局 · 第 {{ shown.trick }}/{{ HAND }} 张</span><span v-if="shown.options.xMarketTrick" tabindex="0" data-tip-tap data-table-keep data-tip="赶集日|指定手数的倍数倒序接牌，暂停选行后沿用同一顺序。">{{ reverseTrick(shown) ? '↓ 大先' : '↑ 小先' }} · 每{{ shown.options.xMarketTrick }}手</span><span>{{ limit ? `${limit} 个牛头结束` : '一局定胜负' }}<em v-if="asideOf(shown)"> · {{ asideOf(shown) }} 张没发</em><em v-if="both"> · 两头接</em></span></p>

      <section class="board" data-tour="step-1" aria-label="四行牌阵">
        <div class="lines">
          <div v-for="(line, r) in lines" :key="r" class="line" :data-row="r" :class="{ full: line.full, aimed: line.aimed, doom: line.doom, pickable: canRow }">
            <span v-for="i in FULL" :key="i" class="cell" :data-cell="i - 1">
              <small v-if="i === FULL && narrowRow(shown) === r && !line.cards[i - 1]" tabindex="0" data-table-keep data-tip-tap data-tip="窄牧道|本行只放 4 张，接第 5 张时收走原来的 4 张。">限 4</small>
              <NimmtCard v-else-if="line.cards[i - 1]"  :key="line.cards[i - 1]" :card="line.cards[i - 1]!" />
              <span v-else-if="line.preview === i - 1" class="preview"><NimmtCard :card="line.aimed!.card" /></span>
            </span>
            <span class="cell trap" :data-cell="FULL" :data-tip="line.tip">
              <strong class="num"><Bull />{{ line.heads }}</strong>
              <small><TriangleAlert v-if="line.full && !canRow" :size="12" aria-label="再接一张就要吃掉整行" />{{ canRow ? (line.heads === lightest ? '最少' : '收走') : line.doom ? '要吃' : line.note }}</small>
              <span v-if="sixth?.row === r" class="over"><NimmtCard :card="sixth.card" /></span>
            </span>
            <button v-if="canRow" type="button" class="grab" :aria-label="`收走第 ${r + 1} 行，吃 ${line.heads} 个牛头`" @click="take(r)" />
          </div>
        </div>
      </section>

      <footer class="tip" :class="{ call: ready, bad: canPick && aim && aim.heads > 0 }"><p aria-live="polite">{{ tip }}</p><UiButton v-if="chosen !== null" size="sm" variant="primary" class="send" @click="submit(selected[0])">扣下 {{ chosen }}</UiButton></footer>

      <section v-if="holder !== null" class="hand" data-tour="step-2" :class="{ idle: !canPick && !replaying }">
        <span v-if="replaying" class="whose">{{ nameOf(holder) }}的手牌</span>
        <CardFan v-if="hand.length" v-model="selected" :cards="hand" :disabled="!canPick" :label-of="labelOf" :size="Math.min(62, fanSize)" :min-gap="46" :row-step=".85" @confirm="submit"><template #card="{ card }"><NimmtCard :card="Number(card)" held :lift="canPick" /></template></CardFan>
        <p v-else class="empty">手牌出完了</p>
      </section>
    </div>

    <div v-if="summary" class="recap" @click.self="closeSummary()">
      <div class="panel" role="dialog" :aria-label="`第 ${summary.round} 局小结`">
        <header><b>第 {{ summary.round }} 局打完</b><span>{{ `累计到 ${limit} 个牛头结束` }}</span></header>
        <ol :class="{ two: standings.length > 5 }"><li v-for="p in standings" :key="p.seat" :class="{ self: p.seat === me, best: p.rank === 1 }"><i class="num">{{ p.rank }}</i><b>{{ nameOf(p.seat) }}</b><small class="num" :class="{ clean: !p.gained }">{{ p.gained ? `+${p.gained}` : '没吃' }}</small><strong class="num"><Bull />{{ p.total }}</strong></li></ol>
        <UiButton variant="primary" class="next" @click="closeSummary()">下一局<ArrowRight :size="17" /></UiButton>
        <span class="timer" aria-hidden="true"><i /></span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nimmt { position: relative; height: 100%; overflow: hidden; container: nimmt / size; }
.layout { display: grid; grid-template: 'seats' auto 'meta' auto 'board' minmax(0, 1fr) 'tip' auto 'hand' auto / minmax(0, 1fr); height: 100%; padding: 4px 8px max(4px, env(safe-area-inset-bottom)); }
i, em { font-style: normal; }

/* ---- 座位 ---- */
.seats { grid-area: seats; display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 4px; }
.seat { --mini: 21px; --round: 4px; position: relative; display: grid; grid-template: 'name name' 16px 'heads slot' minmax(0, 1fr) / minmax(0, 1fr) auto; align-items: center; gap: 0 2px; min-width: 0; height: 52px; padding: 2px 4px 5px 5px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); text-align: left; transition: border-color .2s, box-shadow .2s; }
button.seat { cursor: pointer; }
.seat.self { background: color-mix(in srgb, var(--accent) 9%, var(--surface)); }
.seat.todo { border-color: var(--accent-border); }
.seat.turn { border-color: var(--warning); box-shadow: 0 2px 0 var(--edge-3d), 0 0 0 3px var(--amber-bg); }
.seat.watched { border-color: var(--accent); }
.name { grid-area: name; overflow: hidden; font-size: 12px; font-weight: 600; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; }
.heads { grid-area: heads; display: flex; align-items: center; gap: 1px; min-width: 0; font-size: 14px; font-weight: 750; line-height: 1; }
.heads .bull { font-size: 13px; color: var(--clay); }
.heads small { display: none; margin-left: 6px; color: var(--text); font-size: 12px; font-weight: 500; white-space: nowrap; }
.slot { grid-area: slot; position: relative; width: var(--mini); height: calc(var(--mini) * 1.4); border-radius: 4px; perspective: 260px; }
.slot::before { content: ''; position: absolute; inset: 1px; border: 1.5px dashed var(--border-strong); border-radius: inherit; }
.flip { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .46s var(--ease-out); animation: drop .28s var(--ease-spring) backwards; }
.flip.up { transform: rotateY(180deg); }
.side { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.front { transform: rotateY(180deg); }
.past { position: absolute; inset: 0; opacity: .45; }
@keyframes drop { from { opacity: 0; transform: translateY(-9px) scale(.8); } }
.gauge { position: absolute; right: 7px; bottom: 1.5px; left: 7px; height: 2.5px; overflow: hidden; border-radius: 2px; background: var(--surface-3); }
.gauge i { display: block; height: 100%; border-radius: inherit; background: var(--text-faint); transition: width .5s var(--ease-out), background-color .3s; }
.gauge .near { background: var(--danger); }
.lifted { --round: 6px; position: absolute; z-index: 3; top: 0; left: 50%; width: 54px; height: var(--fly, 50px); margin-left: -27px; opacity: 0; pointer-events: none; }
.lifted .nimmt-card { height: 100%; aspect-ratio: auto; }
.bite { top: 24px; }
.bite :deep(i) { color: var(--danger); font-size: 19px; }

.meta { grid-area: meta; display: flex; justify-content: space-between; gap: 10px; padding: 3px 4px 1px; font-size: 12px; line-height: 18px; white-space: nowrap; }

/* ---- 牌阵：按可用区域算出最大的牌；每行是一条浅木托盘 ---- */
.board { --rail: color-mix(in srgb, var(--wood) 34%, var(--surface-2)); --rail-line: #8c623966; --slot: #8c623980; }
[data-theme='dark'] .board { --rail: #3d2c1d; --rail-line: #b98a5552; --slot: #b98a5566; }
.board { grid-area: board; min-height: 0; container-type: size; }
.lines { --gap: 4px; --rowgap: 4px; --squat: .86; --tall: calc((100cqh - var(--rowgap) * 3 - 8 * var(--pad)) / 4); --pad: 2px; --w: min(calc((100cqw - var(--gap) * 5 - 8px) / 6), calc(var(--tall) / var(--squat)), 104px); --h: min(calc(var(--w) * 1.4), var(--tall)); display: grid; align-content: center; justify-content: center; gap: var(--rowgap); height: 100%; }
.line { position: relative; display: grid; grid-template-columns: repeat(6, var(--w)); gap: var(--gap); padding: var(--pad) 4px; border-radius: 11px; background: var(--rail); box-shadow: inset 0 0 0 1.5px var(--rail-line); transition: background-color .2s, box-shadow .2s; }
.cell { position: relative; display: block; width: var(--w); height: var(--h); border-radius: 6px; }
.cell:not(.trap)::before { content: ''; position: absolute; inset: 2px; border: 1.5px dashed var(--slot); border-radius: inherit; }
.cell .nimmt-card { height: 100%; aspect-ratio: auto; }
.preview { position: relative; display: block; height: 100%; opacity: .5; animation: hover-in .3s var(--ease-spring) backwards; }
.preview::after { content: ''; position: absolute; inset: -2px; border: 2.5px dashed var(--pine); border-radius: 8px; }
@keyframes hover-in { from { opacity: 0; transform: translateY(8px); } }
.trap { display: grid; align-content: center; justify-items: center; gap: 2px; border: 1.5px dashed var(--slot); background: var(--surface); color: var(--text-h); }
.trap strong { display: flex; align-items: center; gap: 2px; font-size: clamp(14px, calc(var(--w) * .28), 22px); line-height: 1.1; }
.trap .bull { color: var(--clay); }
.trap small { display: flex; align-items: center; gap: 2px; color: var(--text); font-size: clamp(11px, calc(var(--w) * .19), 14px); line-height: 1.3; white-space: nowrap; }
.full .trap { border: 2px solid var(--danger); background: color-mix(in srgb, var(--danger) 13%, var(--surface)); color: var(--danger); }
.full .trap .bull, .full .trap small { color: inherit; } .full .trap small { font-weight: 650; }
.over { position: absolute; inset: 0; }
/* 接得上是抹茶，要吃掉整行是朱砂，轮到自己挑一行收走是黄铜：三种状态不靠深浅区分 */
.aimed { background: color-mix(in srgb, var(--pine) 20%, var(--rail)); box-shadow: 0 0 0 2px var(--pine); }
.doom { background: color-mix(in srgb, var(--danger) 20%, var(--rail)); box-shadow: 0 0 0 2px var(--danger); }
.doom .preview::after { border-color: var(--danger); }
.doom .trap { background: var(--danger); color: var(--surface); }
.pickable { box-shadow: 0 0 0 2px var(--brass); }
.pickable .trap { border: 2px solid var(--brass-dark); background: color-mix(in srgb, var(--brass) 18%, var(--surface)); color: color-mix(in srgb, var(--brass) 62%, var(--text-h)); } .pickable .trap .bull, .pickable .trap small { color: inherit; font-weight: 650; }
.grab { position: absolute; z-index: 2; inset: 0; padding: 0; border: 0; border-radius: inherit; background: none; cursor: pointer; }
.pickable:has(.grab:hover), .pickable:has(.grab:focus-visible) { background: color-mix(in srgb, var(--brass) 26%, var(--rail)); box-shadow: 0 0 0 3px var(--brass); }
.pickable:has(.grab:active) { transform: scale(.985); }
@media (prefers-reduced-motion: no-preference) {
  .full .trap { animation: throb 1.1s ease-in-out infinite alternate; }
  .pickable { animation: beckon .9s ease-in-out infinite alternate; }
}
@keyframes throb { to { box-shadow: 0 0 0 4px color-mix(in srgb, var(--danger) 20%, transparent); } }
@keyframes beckon { to { box-shadow: 0 0 0 4px var(--brass-soft), 0 0 0 2px var(--brass-dark); } }

/* ---- 提示与手牌 ---- */
.tip { grid-area: tip; display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 42px; padding: 2px 4px; }
.tip p { font-size: 14px; line-height: 1.35; color: var(--text); text-wrap: balance; }
.call p { color: var(--text-h); font-weight: 600; } .bad p { color: var(--danger); }
.send { flex: none; min-height: 40px; }
.hand { grid-area: hand; position: relative; min-width: 0; min-height: 96px; }
.hand :deep(.held) { transition-property: transform, left, top, filter; }
.idle :deep(.held) { filter: saturate(.75) brightness(.9); }
.whose { position: absolute; z-index: 2; top: -2px; left: 4px; font-size: 12px; }
.empty { display: grid; place-items: center; height: 96px; font-size: 13px; }

/* ---- 本局小结 ---- */
.recap { position: absolute; z-index: 20; inset: 0; display: grid; place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 62%, transparent); animation: fade .2s; }
@keyframes fade { from { opacity: 0; } }
.panel { position: relative; display: grid; gap: 10px; width: min(400px, 100%); max-height: 100%; padding: 14px 16px 16px; overflow: hidden auto; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); animation: rise .34s var(--ease-spring) backwards; }
@keyframes rise { from { opacity: 0; transform: translateY(18px) scale(.96); } }
.panel header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; } .panel header b { color: var(--text-h); font-size: 18px; } .panel header span { font-size: 12.5px; }
.panel ol { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
.panel li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 3px 11px; border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 14px; line-height: 1.55; }
.panel li i { width: 15px; color: var(--text-faint); font-size: 12.5px; } .panel li b { flex: 1; overflow: hidden; font-weight: 550; text-overflow: ellipsis; white-space: nowrap; }
.panel li small { color: var(--danger); font-size: 13px; } .panel li .clean { color: var(--emerald); } .panel li strong { display: flex; align-items: center; gap: 3px; min-width: 42px; justify-content: flex-end; font-size: 16px; } .panel li .bull { color: var(--clay); }
.panel li.self { box-shadow: inset 0 0 0 1.5px var(--accent-border); } .panel li.best { background: var(--emerald-bg); }
.timer { position: absolute; right: 0; bottom: 0; left: 0; height: 3px; } .timer i { display: block; height: 100%; background: var(--accent); transform-origin: 0 50%; animation: drain 4.2s linear forwards; }
@keyframes drain { from { transform: none; } to { transform: scaleX(0); } }

@container nimmt (min-width: 420px) and (min-height: 480px) { .two { grid-template-columns: 1fr 1fr; } .panel:has(.two) { width: min(560px, 100%); } .panel { gap: 14px; padding: 20px 20px 22px; } .panel ol { gap: 7px; } .panel li { padding-block: 6px; } }
/* 桌面：座位在左边排成一列，牌阵居中 */
@container nimmt (min-width: 760px) and (min-height: 480px) {
  .layout { grid-template: 'seats meta' auto 'seats board' minmax(0, 1fr) 'seats tip' auto 'seats hand' auto / clamp(190px, 23cqw, 260px) minmax(0, 1fr); gap: 0 22px; padding: 8px 20px 14px; }
  .seats { grid-template-columns: minmax(0, 1fr); align-content: center; gap: min(8px, .9cqh); }
  .seat { --mini: min(38px, calc((100cqh - 40px) / 10 / 1.4 - 13px)); --fly: 98px; grid-template: 'name slot' auto 'heads slot' auto / minmax(0, 1fr) auto; align-content: center; gap: 3px 10px; height: min(74px, calc((100cqh - 22px) / 10 - .9cqh)); padding: 3px 10px 6px 13px; border-radius: 14px; }
  .name { font-size: 14px; line-height: 19px; } .heads { gap: 3px; font-size: 18px; } .heads .bull { font-size: 17px; } .heads small { display: inline; }
  .gauge { right: 13px; left: 13px; bottom: 2.5px; }
  .bite { top: 30px; } .bite :deep(i) { font-size: 24px; }
  .meta { justify-content: center; gap: 22px; padding: 2px 4px 6px; font-size: 13px; }
  .lines { --gap: 9px; --rowgap: 9px; --pad: 4px; --squat: 1.4; }
  .line { padding-inline: 9px; border-radius: 15px; } .cell, .hand { --round: 8px; border-radius: 8px; }
  .lifted { --round: 8px; width: 70px; margin-left: -35px; }
  .tip { min-height: 52px; gap: 16px; } .tip p { font-size: 16px; }
  .hand { min-height: 138px; } .empty { height: 138px; }
}
/* 手机横屏：牌阵在左，座位、提示、手牌在右 */
@container nimmt (min-width: 540px) and (max-height: 479.98px) {
  .layout { grid-template: 'board seats' auto 'board meta' auto 'board tip' minmax(38px, 1fr) 'board hand' auto / minmax(0, 47%) minmax(0, 1fr); gap: 0 10px; padding: 2px 8px 2px; }
  .seats { gap: 3px 4px; }
  .crowd .seat { --mini: 15px; } .crowd .heads { font-size: 12px; } .crowd .heads .bull { display: none; }
  .seat { --mini: 18px; grid-template: 'name slot' 16px 'heads slot' 1fr / minmax(0, 1fr) auto; height: 40px; padding: 1px 4px 4px 5px; } .name { font-size: 11.5px; } .heads { font-size: 13px; } .heads .bull { font-size: 11px; }
  .meta { padding: 1px 4px 0; line-height: 16px; }
  .lines { --rowgap: 3px; --pad: 1.5px; --squat: 1.2; }
  .lifted { width: 42px; margin-left: -21px; --fly: 58px; }
  .tip { min-height: 0; padding-block: 0; } .tip p { font-size: 13px; }
  .hand { min-height: 80px; } .empty { height: 80px; } .hand :deep(.card-fan) { padding-top: 18px; padding-bottom: 2px; }
  .panel { grid-template-columns: minmax(0, 1fr) auto; align-items: center; width: min(600px, 100%); gap: 6px; padding: 6px 14px 9px; } .panel header { grid-area: 1 / 1; } .next { grid-area: 1 / 2; min-height: 40px; } .panel ol { grid-area: 2 / 1 / 3 / 3; grid-template-columns: 1fr 1fr; } .panel li { padding: 1px 10px; font-size: 13px; } .recap { padding: 4px; }
}
</style>
