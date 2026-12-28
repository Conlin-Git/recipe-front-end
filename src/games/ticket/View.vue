<script setup lang="ts">
import { SkipForward, Ticket, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import PanZoom from '../../components/games/PanZoom.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CardBack from '../shared/CardBack.vue'
import { useAlive } from '../shared/moments'
import { vAnchor } from '../social/anchor'
import { railCost } from './ai'
import CarCard from './CarCard.vue'
import ClaimSheet from './ClaimSheet.vue'
import { CITIES, COLORS, GLOBE_BONUS, cardLabel, LOCO, MAP_H, MAP_W, POINTS, TICKETS, ticketLabel, trackLabel, TRACKS } from './data'
import Finale from './Finale.vue'
import { path } from './graph'
import { SEAT_COLOR } from './palette'
import RailMap from './RailMap.vue'
import { cityName, hubBonus, hubCount, canDeck, claimReason, claimable, isMade, minKeep, NARROW, OFFER, passReason, takeReason, type Payment, type RailAction, type RailState } from './rules'
import SeatPanel from './SeatPanel.vue'
import TicketCard from './TicketCard.vue'
import TicketPicker from './TicketPicker.vue'
import { CAR, CLAIM_HOLD, FINALE_IN, FINALE_SUM, FINALE_TRAIL, FLOW, FLY, ticketPace } from './timing'

const props = defineProps<{ session: GameSession<RailState, RailAction>; conn: unknown }>()
const root = ref<HTMLElement | null>(null)
/** 等别人走的时候，棋盘上才有小动静 */
const idle = useAlive(() => props.session)

// ---------------- 演出队列：画面跟着动画走，放完再追上真实局面 ----------------
const shown = shallowRef<RailState>(props.session.state)
const animating = ref(false)
const news = ref('')
const fresh = ref<number | null>(null)
const flow = ref<{ tracks: number[]; color: string } | null>(null)
const alert = ref(false)
const finale = ref<{ open: number; trail: boolean; globe: boolean; running: boolean } | null>(null)
const queue: Array<{ events: GameEvent[]; state: RailState }> = []
const sleepers = new Set<() => void>()
let alive = true
/** 点了跳过：剩下的等待全部归零 */
let hurry = false
function wake() { for (const end of [...sleepers]) end() }
onBeforeUnmount(() => { alive = false; wake(); clearTimeout(noteTimer) })
/** 积压越多演得越快 */
const pace = () => (queue.length > 4 ? 0.35 : queue.length > 1 ? 0.6 : 1)
const wait = (ms: number) => new Promise<void>((resolve) => {
  if (hurry || !alive) return resolve()
  const end = () => { clearTimeout(timer); sleepers.delete(end); resolve() }
  const timer = setTimeout(end, ms * pace())
  sleepers.add(end)
})
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 后台标签页里动画可能不结束，超时就往下走 */
const fly = (from: Element | null, to: Element | null, catcher?: Element | null) => (hurry ? Promise.resolve() : Promise.race([flyTo(from, to, { duration: FLY * pace(), catcher }), wait(FLY + 200)]))
/** 复制一份再改，保证每次都触发更新 */
function edit(change: (s: RailState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as RailState; change(s); shown.value = s }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) { shown.value = state; rest() } })
/** 没有演出时，终局明细直接是全部翻开的样子 */
function rest() { finale.value = shown.value.tally ? { open: Infinity, trail: true, globe: true, running: false } : null }
rest()

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 切到后台或积压太多时不演，直接追上
    if (queue.length < 9) for (const e of events) { if (!alive) return; if (document.hidden) break; await perform(e, state) }
    if (!alive) return
    hurry = false
    flow.value = null
    alert.value = false
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
  rest()
}
const wallet = (seat: Seat, card: number | null) => (seat === who.value && card !== null ? find(`[data-hand="${card}"]`) : find(`[data-seat="${seat}"] [data-cards]`))
function gainCard(seat: Seat, card: number | null) { edit((s) => { const p = s.players[seat]!; p.cards++; if (p.hand && card !== null) p.hand[card]!++ }) }

async function perform(e: GameEvent, next: RailState) {
  const mine = e.seat === props.session.mySeat, name = e.seat === undefined ? '' : nameOf(e.seat)
  switch (e.type) {
    case 'take': {
      news.value = `${name}拿走${cardLabel(e.card)}`
      play('card')
      if (mine) vibrate(10)
      await fly(find(`[data-slot="${e.slot}"] .car-card`), wallet(e.seat, e.card), mine ? undefined : find(`[data-seat="${e.seat}"]`))
      edit((s) => { s.market[e.slot] = null })
      gainCard(e.seat, e.card)
      break
    }
    case 'draw': {
      news.value = mine && e.card !== null ? `摸到${cardLabel(e.card)}` : `${name}从牌堆摸了一张`
      play('card')
      if (mine) vibrate(10)
      await fly(find('[data-deck] .car-card'), wallet(e.seat, e.card), mine ? undefined : find(`[data-seat="${e.seat}"]`))
      edit((s) => { s.deckLeft = Math.max(0, s.deckLeft - 1) })
      gainCard(e.seat, e.card)
      break
    }
    case 'reveal':
      edit((s) => { s.market[e.slot] = e.card; s.deckLeft = Math.max(0, s.deckLeft - 1) })
      play('slide')
      await wait(110)
      break
    case 'flush':
      news.value = '明牌里有三张机车，全部弃掉重翻'
      await wait(620)
      edit((s) => { s.market = s.market.map(() => null); for (const c of e.cards) s.discard[c]!++ })
      play('slide')
      await wait(260)
      break
    case 'shuffle':
      news.value = `牌堆空了，${e.count} 张弃牌洗回去`
      edit((s) => { s.deckLeft = e.count; s.discard = s.discard.map(() => 0) })
      play('slide')
      await wait(360)
      break
    case 'claim': {
      const { len } = TRACKS[e.track]!
      picked.value = null
      news.value = `${name}占下${trackLabel(e.track)}，得 ${e.points} 分${e.hub ? '（含枢纽 +' + e.hub + '）' : ''}`
      fresh.value = e.track
      if (mine) vibrate(10)
      edit((s) => { const p = s.players[e.seat]!; s.owner[e.track] = e.seat; e.paid.forEach((n: number, c: number) => { p.cards -= n; s.discard[c]! += n; if (p.hand) p.hand[c]! -= n }) })
      // 一节一节落下，咔嗒声越来越高
      for (let i = 0; i < len; i++) { play('tick'); play('step', i); await wait(CAR) }
      edit((s) => { const p = s.players[e.seat]!; p.trains -= len; p.score += e.points; if (e.hub && s.hub) s.hub.winner = e.seat; if (e.interline) p.interline!-- })
      play('stamp')
      await wait(CLAIM_HOLD)
      break
    }
    case 'made': {
      const way = routeOf(shown.value, e.seat, e.ticket)
      news.value = `完成车票 ${ticketLabel(e.ticket)}，终局加 ${TICKETS[e.ticket]!.points} 分`
      flow.value = { tracks: way, color: '#2d7353' }
      play('success')
      if (mine) vibrate([12, 40, 12])
      await wait(FLOW)
      flow.value = null
      break
    }
    case 'offer':
      news.value = `${name}抽了 ${e.count} 张车票`
      play('card')
      await fly(find('[data-pile] .stub'), find(`[data-seat="${e.seat}"] [data-fares]`), find(`[data-seat="${e.seat}"]`))
      break
    case 'keep':
      news.value = `${name}留下 ${e.count} 张车票`
      if (mine) { play('card'); focus.value = null }
      edit((s) => { const p = s.players[e.seat]!; p.ticketCount += e.count; p.offerCount = 0; p.offer = null; if (p.tickets && e.tickets) p.tickets.push(...e.tickets) })
      await wait(mine ? 260 : 80)
      break
    case 'begin': news.value = `${name}先走`; play('notify'); break
    case 'last':
      alert.value = true
      news.value = `${name}只剩 ${e.trains} 节车厢，最后一轮开始`
      edit((s) => { s.lastTurns = s.players.length; s.lastBy = e.seat })
      play('notify')
      vibrate([20, 60, 20])
      await wait(1700)
      alert.value = false
      break
    case 'pass': news.value = `${name}没有能做的事，跳过`; await wait(420); break
    case 'over': await closing(next); break
  }
}
/** 终局：逐张亮票，图上画出路线；最后画出最长铁路 */
async function closing(next: RailState) {
  picked.value = null
  focus.value = null
  shown.value = next
  const tally = next.tally!, all = next.players.flatMap((p, seat) => p.tickets!.map((ticket) => ({ seat, ticket })))
  finale.value = { open: 0, trail: false, globe: false, running: true }
  news.value = '对局结束，逐张翻开车票'
  play('slide')
  await wait(FINALE_IN)
  for (const [i, { seat, ticket }] of all.entries()) {
    const made = tally[seat]!.made.includes(ticket)
    finale.value = { open: i + 1, trail: false, globe: false, running: true }
    news.value = `${nameOf(seat)}的 ${ticketLabel(ticket)}：${made ? `完成，+${TICKETS[ticket]!.points}` : `没完成，-${TICKETS[ticket]!.points}`}`
    flow.value = made ? { tracks: routeOf(next, seat, ticket), color: SEAT_COLOR[seat]! } : null
    focus.value = { seat, ticket }
    if (made) play('coin')
    else play('pop')
    await wait(ticketPace(all.length))
  }
  focus.value = null
  const top = tally.flatMap((t, seat) => (t.bonus ? [seat] : []))
  if (top.length) {
    news.value = `最长铁路：${top.map(nameOf).join('、')}，连续 ${tally[top[0]!]!.longest} 节，+10`
    flow.value = { tracks: top.flatMap((seat) => tally[seat]!.trail), color: '#e6ae47' }
    play('combo', 6)
  }
  finale.value = { open: all.length, trail: true, globe: false, running: true }
  // 多一项环球旅客时两段各演一会儿，加起来还是原来那么久，结算弹窗不用等更久
  await wait(next.globe ? FINALE_TRAIL * 0.6 : FINALE_TRAIL)
  flow.value = null
  if (next.globe) {
    const far = tally.flatMap((t, seat) => (t.globe ? [seat] : []))
    news.value = far.length ? `环球旅客：${far.map(nameOf).join('、')}，完成 ${tally[far[0]!]!.made.length} 张，+${GLOBE_BONUS}` : '环球旅客：谁都没完成车票，不加分'
    finale.value = { open: all.length, trail: true, globe: true, running: true }
    play(far.length ? 'combo' : 'pop', 7)
    await wait(FINALE_TRAIL * 0.6)
  }
  await wait(next.globe ? FINALE_SUM - FINALE_TRAIL * 0.2 : FINALE_SUM)
}
function skip() { hurry = true; wake() }

// ---------------- 看谁的 ----------------
const nameOf = (seat: Seat) => (seat === props.session.mySeat ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const names = computed(() => shown.value.players.map((_, seat) => nameOf(seat)))
/** 观战和全明牌复盘时没有「我」，手牌区跟着轮到的人走 */
const who = computed<Seat>(() => props.session.mySeat ?? shown.value.turn)
const me = computed(() => shown.value.players[who.value]!)
/** 把 @座位 换成名字 */
const fill = (text: string) => text.replace(/@(\d+)/g, (_, seat: string) => nameOf(Number(seat)))
const replaying = computed(() => props.session.mode === 'replay')

// ---------------- 操作 ----------------
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && !replaying.value)
const phase = computed(() => shown.value.phase)
const picked = ref<number | null>(null)
const asking = ref(false)
const note = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
function tell(text: string) { note.value = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.value = '' }, 2800) }
function act(action: RailAction) { if (!ready.value) return; picked.value = null; asking.value = false; note.value = ''; props.session.dispatch(action) }
watch(ready, (now) => { if (!now) asking.value = false; note.value = '' })

const waiting = computed(() => (props.session.mySeat === null ? '你在观战' : props.session.busy ? '已提交，等待确认' : animating.value ? '等这一步演完' : `还没轮到你，等${nameOf(props.session.active[0] ?? shown.value.turn)}`))
const playable = computed(() => ready.value && (phase.value === 'turn' || phase.value === 'second'))
const can = computed(() => new Set(ready.value && phase.value === 'turn' ? claimable(shown.value, who.value) : []))
/** 2–3 人局里，双轨的另一条被占后就没用了 */
const shut = computed(() => new Set(shown.value.players.length > NARROW ? [] : TRACKS.filter((t) => t.twin !== null && shown.value.owner[t.id] === null && shown.value.owner[t.twin] !== null).map((t) => t.id)))
function pickTrack(id: number | null) {
  if (replaying.value || phase.value === 'over' || offer.value) return
  picked.value = id === picked.value ? null : id
  asking.value = false
  note.value = ''
  if (id !== null) play('tick')
}
const claimWhy = computed(() => {
  if (picked.value === null) return null
  const holder = shown.value.owner[picked.value]
  if (props.session.mySeat === null) return holder === null || holder === undefined ? '这条线路还空着' : `${nameOf(holder)}占了这条线路`
  const why = claimReason(shown.value, who.value, picked.value)
  if (why) return fill(why)
  return phase.value === 'second' && ready.value ? '这回合选了摸牌，还要再摸一张' : ready.value ? null : waiting.value
})
function claim(pay: Payment) { if (picked.value !== null) act({ type: 'claim', track: picked.value, ...pay }) }
function take(slot: number) {
  if (!playable.value) return tell(offer.value ? '先选好车票' : waiting.value)
  const why = takeReason(shown.value, slot)
  if (why) { play('error'); return tell(why) }
  act({ type: 'take', slot })
}
function draw() { if (!playable.value) return tell(offer.value ? '先选好车票' : waiting.value); if (!canDeck(shown.value)) return tell('牌堆和弃牌都空了'); act({ type: 'deck' }) }
function ask() {
  if (!playable.value) return tell(offer.value ? '先选好车票' : waiting.value)
  if (phase.value === 'second') return tell('这回合选了摸牌，还要再摸一张')
  if (!shown.value.pileLeft) return tell('车票已经抽完了')
  picked.value = null
  asking.value = !asking.value
  play('tick')
}
const stuck = computed(() => playable.value && !passReason(shown.value, who.value))

// ---------------- 车票 ----------------
/** 正在看的车票：图上亮出两端和走法 */
const focus = ref<{ seat: Seat; ticket: number } | null>(null)
const routeOf = (s: RailState, seat: Seat, ticket: number) => path(TICKETS[ticket]!.a, TICKETS[ticket]!.b, (t) => (s.owner[t] === seat ? TRACKS[t]!.len : Infinity))?.tracks ?? []
const costs = computed(() => railCost(shown.value, who.value))
/** 一张票现在的情况：完成、连不上，或者还差几节 */
function fareOf(ticket: number) {
  const t = TICKETS[ticket]!
  if (isMade(shown.value, who.value, ticket)) return { state: 'made' as const, note: '已连上', need: [] as number[] }
  const way = path(t.a, t.b, (x) => costs.value[x]!)
  if (!way) return { state: 'lost' as const, note: '路都被堵死了', need: [] as number[] }
  const need = way.tracks.filter((x) => shown.value.owner[x] !== who.value), rest = need.reduce((n, x) => n + TRACKS[x]!.len, 0)
  return { state: 'open' as const, note: rest > me.value.trains ? `差 ${rest} 节，车厢不够` : `还差 ${rest} 节`, need }
}
const fares = computed(() => (me.value.tickets ?? []).map((id) => ({ id, ...fareOf(id) })))
const offer = computed(() => (props.session.mySeat !== null && !replaying.value ? me.value.offer : null))
const notes = computed(() => Object.fromEntries((offer.value ?? []).map((t) => [t, fareOf(t).note])))
const over = computed(() => phase.value === 'over')
function look(ticket: number) {
  focus.value = focus.value?.ticket === ticket && !offer.value ? null : { seat: who.value, ticket }
  picked.value = null
  play('tick')
}
/** 挑车票、对着自己的车票看路线时，手在图上划过哪里等于说出了目的地：这时的地图不算公开 */
const openMap = computed(() => !offer.value?.length && !focus.value && phase.value !== 'setup' && phase.value !== 'over')
const ticketRegion = computed(() => {
  if (!focus.value) return null
  const t = TICKETS[focus.value.ticket]!
  const a = CITIES[t.a]!, b = CITIES[t.b]!
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, width: Math.abs(a.x - b.x) + 172, height: Math.abs(a.y - b.y) + 124 }
})
const ends = computed(() => (focus.value ? [TICKETS[focus.value.ticket]!.a, TICKETS[focus.value.ticket]!.b] : []))
const advice = computed(() => {
  const f = focus.value
  if (!f || over.value) return []
  const made = routeOf(shown.value, f.seat, f.ticket)
  return made.length ? made : fareOf(f.ticket).need
})
/** 终局后点明细里的车票或最长铁路，在图上回看 */
const looking = ref<string | null>(null)
function review(key: string, tracks: number[], color: string, seat: Seat, ticket: number | null) {
  if (looking.value === key) { looking.value = null; flow.value = null; focus.value = null; return }
  looking.value = key
  flow.value = tracks.length ? { tracks, color } : null
  focus.value = ticket === null ? null : { seat, ticket }
  play('tick')
}
function reviewTicket(seat: Seat, ticket: number) { review(`ticket-${ticket}`, routeOf(shown.value, seat, ticket), SEAT_COLOR[seat]!, seat, ticket) }
function reviewTrail(seat: Seat) { review(`trail-${seat}`, shown.value.tally![seat]!.trail, '#e6ae47', seat, null) }
watch(over, (now) => { if (!now) { looking.value = null; flow.value = null; focus.value = null } })

// ---------------- 手牌与提示 ----------------
const kinds = [...COLORS, LOCO]
const total = computed(() => me.value.cards)
const sheet = computed(() => (finale.value && shown.value.tally ? 'finale' : offer.value?.length ? 'offer' : picked.value !== null ? 'claim' : null))
const tip = computed(() => {
  const s = shown.value
  if (note.value) return note.value
  if (animating.value) return news.value || '进行中'
  if (s.phase === 'over') return '对局结束，点车票可以在图上回看'
  if (replaying.value) return s.phase === 'setup' ? '开局选车票' : `轮到${nameOf(s.turn)}${s.lastTurns === null ? '' : `，最后一轮还剩 ${s.lastTurns} 个回合`}`
  if (!ready.value) {
    if (s.phase === 'setup' && props.session.mySeat !== null && !props.session.busy) return `你选好了，等${props.session.active.map(nameOf).join('、')}`
    return props.session.busy ? '已提交，等待确认' : `等${props.session.active.map(nameOf).join('、') || nameOf(s.turn)}行动${news.value ? `。${news.value}` : ''}`
  }
  if (s.phase === 'setup' || s.phase === 'tickets') return `挑车票，至少留 ${minKeep(s, who.value)} 张。点一张，图上会亮出两端`
  if (s.phase === 'second') return '再摸一张：明牌（机车除外）或牌堆'
  if (stuck.value) return '没牌可摸、没票可抽，也占不了线路，只能跳过'
  if (asking.value) return `抽 ${Math.min(OFFER, s.pileLeft)} 张车票，至少留 1 张，没完成要扣分`
  const last = s.lastTurns === null ? '' : '最后一回合！'
  return `${last}轮到你：摸车厢、点发亮的线路占下来，或抽车票`
})
</script>

<template>
  <div ref="root" class="tk"><div class="layout" :class="[sheet && `with-${sheet}`, { sheeted: sheet, replaying }]">
    <section class="seats" :class="{ crowd: shown.players.length > 3, odd: shown.players.length === 5 }" :style="{ '--n': shown.players.length }" aria-label="玩家">
      <SeatPanel v-for="(p, seat) in shown.players" :key="seat" v-anchor.main="session.players[seat]?.id" :player="p" :seat="seat" :name="names[seat]!" :turn="phase === 'setup' ? p.offerCount > 0 : phase !== 'over' && shown.turn === seat" :me="seat === session.mySeat" :tight="shown.players.length > 3" :still="replaying" :globe="shown.globe" />
    </section>

    <section class="board" data-tour="step-1" aria-label="地图">
      <PanZoom :region="ticketRegion" v-slot="{ scale }" :width="MAP_W" :height="MAP_H" :padding="2" :max-scale="4">
        <RailMap :hub="shown.hub?.city" :data-open-zone="openMap ? 'map' : undefined" :owner="shown.owner" :scale="scale" :names="names" :can="can" :picked="picked" :advice="advice" :ends="ends" :fresh="fresh" :flow="flow" :shut="shut" :live="!replaying && !over" :idle="idle" @pick="pickTrack" />
      </PanZoom>
      <table class="points num" aria-label="线路得分"><thead><tr><th scope="col">节</th><th scope="col">分</th></tr></thead><tbody><tr v-for="n in 6" :key="n"><td>{{ n }}</td><td>{{ POINTS[n] }}</td></tr></tbody></table>
      <small v-if="shown.hub" class="hub" tabindex="0" data-tip-tap :data-tip="'换乘枢纽|首位从' + cityName(shown.hub.city) + '直连两个不同邻城的玩家得 ' + shown.hub.bonus + ' 分。' + names.map((name,i) => name + ' ' + hubCount(shown,i) + ' 城').join('，')">
        {{ cityName(shown.hub.city) }} · {{ shown.hub.winner === null ? '枢纽 +' + shown.hub.bonus : names[shown.hub.winner] + ' 已得' }}
      </small>
      <p v-if="shown.lastTurns !== null && !over" class="last" role="status"><b>最后一轮</b>还剩 {{ shown.lastTurns }} 个回合</p>
      <Transition name="alert"><div v-if="alert" class="alert" aria-hidden="true"><b>最后一轮</b><span>每人再走一回合</span></div></Transition>
    </section>

    <section class="supply" data-tour="step-2" aria-label="明牌与牌堆">
      <button v-for="(card, slot) in shown.market" :key="slot" type="button" class="spot" :class="{ hot: playable && !takeReason(shown, slot), no: playable && !!takeReason(shown, slot) }" :data-slot="slot" :data-open-zone="`car-${slot}`" :aria-disabled="!playable || !!takeReason(shown, slot)" :aria-label="card === null ? '空位' : `明牌：${cardLabel(card)}`" :data-tip="card === LOCO ? '彩虹机车|明牌里拿它算两张：只能单独拿，也不能当第二张' : undefined" @click="take(slot)">
        <CarCard v-if="card !== null" :key="`${slot}-${card}-${shown.turns}`" class="dealt" :kind="card" :dim="playable && !!takeReason(shown, slot)" /><span v-else class="gap">空</span>
      </button>
      <button type="button" class="spot heap" :class="{ hot: playable && canDeck(shown) }" data-deck :aria-disabled="!playable || !canDeck(shown)" :aria-label="`从牌堆摸一张，剩 ${shown.deckLeft} 张`" :data-tip="`牌堆|剩 ${shown.deckLeft} 张，弃牌 ${shown.discard.reduce((a, b) => a + b, 0)} 张。摸完会把弃牌洗回去`" @click="draw"><CarCard :kind="null" /><b class="left num">{{ shown.deckLeft }}</b></button>
      <button type="button" class="spot heap" :class="{ hot: playable && phase === 'turn' && shown.pileLeft > 0, on: asking }" data-pile :aria-disabled="!playable || phase !== 'turn' || !shown.pileLeft" :aria-label="`抽车票，剩 ${shown.pileLeft} 张`" :data-tip="`车票|抽 ${OFFER} 张，至少留 1 张。剩 ${shown.pileLeft} 张${shown.globe ? '。终局完成张数最多的加 15 分' : ''}`" @click="ask"><span class="stub"><CardBack class="reverse" seal="票" /><small><Ticket :size="11" />车票</small></span><b class="left num">{{ shown.pileLeft }}</b></button>
    </section>

    <section class="hand" aria-label="手牌">
      <p class="cap"><span v-if="session.mySeat === null" class="whose">{{ names[who] }}的</span>手牌<b class="num">{{ total }}</b></p>
      <template v-if="me.hand"><span v-for="c in kinds" :key="c" class="group" :class="{ none: !me.hand[c] }" :data-hand="c" :data-tip="`${cardLabel(c)}|手里 ${me.hand[c]} 张${c === LOCO ? '，能顶任何颜色' : ''}`"><CarCard :kind="c" /><b class="num">{{ me.hand[c] }}</b></span></template>
      <p v-else class="unseen">观战时看不到手牌</p>
    </section>

    <section class="goals" data-tour="step-3" aria-label="我的车票">
      <p class="cap"><span class="whose">{{ session.mySeat === null ? names[who] : '我' }}的</span>车票<b class="num">{{ me.ticketCount }}</b></p>
      <div v-if="me.tickets?.length" class="fares"><button v-for="f in fares" :key="f.id" type="button" class="fare-btn" :data-fare="f.id" :aria-pressed="focus?.ticket === f.id" @click="look(f.id)"><TicketCard :ticket="f.id" :state="f.state" :picked="focus?.ticket === f.id" :note="f.note" /></button></div>
      <p v-else class="unseen">{{ me.tickets ? '还没有车票' : '观战时看不到车票' }}</p>
    </section>

    <footer class="say">
      <p :class="{ warn: !!note }" aria-live="polite">{{ tip }}</p>
      <template v-if="asking && ready"><button type="button" class="icon-button" aria-label="不抽了" @click="asking = false"><X :size="19" /></button><UiButton variant="primary" size="sm" data-ask @click="act({ type: 'tickets' })"><Ticket :size="16" />抽车票</UiButton></template>
      <UiButton v-else-if="stuck" variant="primary" size="sm" data-pass @click="act({ type: 'pass' })"><SkipForward :size="16" />跳过</UiButton>
    </footer>

    <div v-if="sheet" class="sheet">
      <Finale v-if="sheet === 'finale'" :tally="shown.tally!" :players="shown.players" :names="names" :open="finale!.open" :trail="finale!.trail" :globe="finale!.globe" :running="finale!.running" :looking="looking" :tucked="replaying" @skip="skip" @ticket="reviewTicket" @trail="reviewTrail" />
      <TicketPicker v-else-if="sheet === 'offer'" :offer="offer!" :least="minKeep(shown, who)" :notes="notes" :ready="ready" :opening="phase === 'setup'" @look="look" @keep="act({ type: 'keep', tickets: $event })" />
      <ClaimSheet v-else :bonus="hubBonus(shown,who,picked!)" :interline="me.interline" :track="picked!" :hand="me.hand" :reason="claimWhy" :ready="ready" @claim="claim" @swap="picked = $event" @close="picked = null" />
    </div>
  </div></div>
</template>

<style scoped>
.hub { position:absolute; left:6px; bottom:4px; padding:2px 5px; border-radius:8px; background:var(--surface); color:var(--text-h); }
.tk { container: ttr / size; position: relative; height: 100%; overflow: hidden; }
/* 手机竖屏：地图占满剩余高度，牌区在下面；弹层顶替牌区，地图始终看得见 */
.layout { display: grid; grid-template: "seats" auto "board" minmax(0, 1fr) "supply" auto "hand" auto "goals" auto "say" auto / minmax(0, 1fr); gap: 5px; height: 100%; padding: 2px 8px max(6px, env(safe-area-inset-bottom)); }
.seats { grid-area: seats; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 5px; min-width: 0; }
.board { grid-area: board; container: board / size; position: relative; min-width: 0; min-height: 0; }
.points { display: none; }
.last { position: absolute; left: 50%; top: 5px; padding: 4px 13px; border-radius: 99px; border: 1.5px solid var(--ink); background: #b3401f; color: var(--ivory); font-size: 12.5px; line-height: 19px; white-space: nowrap; box-shadow: 0 2.5px 0 var(--ink); pointer-events: none; translate: -50% 0; } .last b { margin-right: 6px; }
.alert { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 2px; border-radius: 16px; background: rgba(122, 36, 16, .82); color: var(--ivory); pointer-events: none; } .alert b { font-size: clamp(26px, 8cqw, 46px); line-height: 1.25; letter-spacing: .08em; } .alert span { font-size: 15px; }
.alert-enter-active, .alert-leave-active { transition: opacity .28s; } .alert-enter-from, .alert-leave-to { opacity: 0; }

.supply { grid-area: supply; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) 8px repeat(2, minmax(0, 1fr)); gap: 5px; height: 54px; }
.supply [data-deck] { grid-column: 7; }
.spot { position: relative; min-width: 0; padding: 0; border: 0; border-radius: 10px; background: none; cursor: default; }
.hot { cursor: pointer; } .hot :deep(.car-card), .hot .stub { outline: 2.500px solid var(--accent); outline-offset: -1px; } .no { cursor: not-allowed; }
.gap { display: grid; place-items: center; height: 100%; border: 1.500px dashed var(--border-strong); border-radius: 9px; color: var(--text); font-size: 12px; }
.left { position: absolute; right: -3px; top: -4px; min-width: 21px; padding: 0 5px; border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 11.5px; line-height: 18px; text-align: center; }
.stub { position: relative; display: grid; align-items: end; height: 100%; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--ivory); } .stub .reverse { position: absolute; inset: 0; }
/* 牌背下沿压一条票签，和车厢牌堆一眼分开 */
.stub small { position: relative; display: flex; align-items: center; justify-content: center; gap: 3px; border-top: 1.5px solid var(--ink); background: #fbf0d3; color: var(--ink); font-size: 11px; font-weight: 800; line-height: 15px; } [data-pile] { filter: drop-shadow(0 2.5px 0 var(--ivory-edge)) drop-shadow(0 1px 0 var(--ink)); } .on .stub { box-shadow: 0 0 0 3px var(--accent); }

.cap { flex: none; color: var(--text); font-size: 12px; line-height: 16px; } .cap b { margin-left: 5px; color: var(--text-h); font-size: 13px; }
.whose { display: none; }
.unseen { flex: 1; align-self: center; color: var(--text); font-size: 12.5px; }
.hand { grid-area: hand; display: flex; align-items: center; gap: 5px; min-width: 0; height: 43px; padding-top: 3px; } .hand .cap { width: 30px; } .hand .cap b { display: block; margin: 0; }
.group { position: relative; flex: 1; min-width: 0; max-width: 78px; height: 100%; } .group > b { position: absolute; right: -2px; top: -4px; min-width: 20px; padding: 0 5px; border: 1.500px solid var(--surface); border-radius: 10px; background: var(--accent-solid); color: var(--on-accent); font-size: 12.5px; line-height: 17px; text-align: center; }
.none { opacity: .36; } .none > b { background: var(--text); }
.goals { grid-area: goals; display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 44px; } .goals .cap { width: 30px; } .goals .cap b { display: block; margin: 0; }
.fares { display: flex; flex: 1; gap: 7px; min-width: 0; padding: 2px 3px; overflow-x: auto; } .fare-btn { flex: none; min-height: 40px; padding: 0; border: 0; border-radius: 9px; background: none; }
.say { grid-area: say; display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 3px 0 13px; border: 1.5px solid var(--border); border-radius: 13px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); } .say p { flex: 1; min-width: 0; color: var(--text-h); font-size: 13px; line-height: 17px; display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; } .say .warn { color: var(--amber); font-weight: 600; }

.sheet { z-index: 6; grid-column: 1; grid-row: 3 / 7; align-self: end; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); min-width: 0; min-height: 0; max-height: 54cqh; animation: sheet .26s var(--ease-out) backwards; }
@keyframes sheet { from { opacity: 0; transform: translateY(18px); } }
.sheeted > :is(.supply, .hand, .goals, .say) { display: none; }
/* 终局收起后只剩一条标题 */
.with-finale .sheet { max-height: 50cqh; }

@container ttr (max-width: 420px) { .goals .cap, .hand .cap { font-size: 11px; } }
/* 平板竖屏：牌面跟着变宽，牌区也要跟着变高，不然手牌会压到明牌上 */
@container ttr (min-width: 600px) and (max-aspect-ratio: 5 / 4) and (min-height: 640px) { .supply { height: 92px; } .hand { height: 62px; } }

/* 手机横屏：左图右牌 */
@container ttr (min-aspect-ratio: 5 / 4) {
  .layout { grid-template: "board seats" auto "board supply" auto "board hand" auto "board goals" minmax(0, 1fr) "board say" auto / minmax(0, min(47%, 122cqh)) minmax(0, 1fr); gap: 5px 9px; }
  .sheet, .with-finale .sheet { grid-column: 2; grid-row: 2 / 6; max-height: 100%; } .with-finale .sheet { grid-row: 1 / 6; } .with-finale > .seats { visibility: hidden; }
}
/* 很矮的横屏：行标题收掉，每一行都压到刚好能点 */
@container ttr (min-aspect-ratio: 5 / 4) and (max-height: 285px) {
  .layout { gap: 4px 9px; padding-bottom: max(4px, env(safe-area-inset-bottom)); }
  .supply { height: 44px; } .hand { height: 36px; } .goals { min-height: 42px; } .fares { padding-block: 1px; } .say { min-height: 34px; } .say p { font-size: 12px; line-height: 15px; }
  .hand .cap, .goals .cap { display: none; } .hand { padding-top: 2px; } .last { top: 3px; padding: 1px 10px; font-size: 11.5px; }
}
/* 桌面：右栏是玩家和车票，底部一整排牌 */
@container ttr (min-width: 860px) and (min-height: 520px) {
  .layout { grid-template: "board seats" auto "board goals" minmax(0, 1fr) "say say" auto "supply hand" auto / minmax(0, 1fr) clamp(286px, 31cqw, 372px); gap: 12px 16px; padding: 4px 16px 16px; }
  .seats { grid-template-columns: minmax(0, 1fr); gap: 7px; }
  /* 四五个人排成两列，把高度让给车票；五人时自己单独一行 */
  .seats.crowd { grid-template-columns: repeat(2, minmax(0, 1fr)); } .seats.odd > :first-child { grid-column: 1 / -1; }
  /* 得分表贴着地图左下角的空地：地图居中，左边缘按宽高比算出来 */
  .points { position: absolute; left: calc(50cqw - min(50cqw, 60cqh) + 13px); bottom: 13px; display: table; border-collapse: collapse; color: var(--ink); font-size: 12px; line-height: 16px; pointer-events: none; } .points th { padding: 0 9px 2px; color: #6b5636; font-weight: 600; } .points td { padding: 1px 9px; text-align: center; } .points td + td { font-weight: 800; } .points tbody tr { border-top: 1px solid rgba(33, 27, 22, .3); }
  .last { top: 12px; padding: 7px 20px; font-size: 15px; }
  .goals { flex-direction: column; align-items: stretch; gap: 8px; min-height: 0; padding: 12px 14px; border: 1.5px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); } .goals .cap { width: auto; font-size: 13.5px; } .goals .cap b { display: inline; margin-left: 6px; }
  .whose { display: inline; }
  .fares { flex-direction: column; min-height: 0; overflow: hidden auto; } .fare-btn { width: 100%; } .goals .unseen { flex: none; align-self: start; }
  .supply { height: 108px; gap: 10px; } .stub small { font-size: 13px; }
  .hand { height: 108px; gap: 7px; padding: 6px 0 0; } .hand .cap { display: none; } .group > b { min-width: 25px; font-size: 14.5px; line-height: 21px; } .hand .unseen { text-align: center; }
  .say { min-height: 52px; padding: 5px 9px 5px 18px; } .say p { font-size: 15px; line-height: 21px; }
  .sheeted > .supply { display: grid; } .sheeted > :is(.hand, .goals, .say) { display: flex; }
  .sheet, .with-finale .sheet { grid-column: 2; grid-row: 1 / 3; max-height: 100%; } .with-finale > .seats { visibility: visible; }
}
/* 复盘时高度被控制条占掉：先保住地图 */
@container ttr (max-height: 470px) and (max-aspect-ratio: 5 / 4) { .replaying > :is(.goals, .say) { display: none; } .replaying > .supply { height: 50px; } .replaying > .hand { height: 42px; } }
@container ttr (max-height: 235px) {
  .replaying > :is(.supply, .hand, .goals, .say) { display: none; }
  .replaying.layout { grid-template: "board seats" minmax(0, 1fr) / minmax(0, min(45%, 125cqh)) minmax(0, 1fr); } .replaying > .seats { grid-template-columns: repeat(auto-fit, minmax(82px, 1fr)); align-content: center; gap: 4px; }
  .replaying > .sheet { display: none; } .replaying > .seats { visibility: visible; }
}
@media (prefers-reduced-motion: no-preference) { .dealt { animation: deal .34s var(--ease-out) backwards; } @keyframes deal { from { opacity: 0; transform: translateY(-14px) rotateY(70deg); } } }
</style>
