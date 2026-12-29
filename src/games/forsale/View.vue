<script setup lang="ts">
import { Check, Flag, Gavel, HandCoins, Landmark, Timer, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import BidBar from '../shared/BidBar.vue'
import CardFan from '../shared/CardFan.vue'
import { openPicks, waiting } from '../shared/simultaneous'
import { vAnchor } from '../social/anchor'
import ChequeCard from './ChequeCard.vue'
import CoinStack from './CoinStack.vue'
import { nameOfHouse, tierOf } from './data'
import HouseCard from './HouseCard.vue'
import { canRedeem, midSale, ascending, chequesOf, type ForsaleAction, type ForsaleState, halfOf, lastSales, lotsLeft, roundsOf, type Sale, seatsOf, topBid, totalOf } from './rules'

const props = defineProps<{ session: GameSession<ForsaleState, ForsaleAction>; conn: RoomConnection | null }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
interface Batch { events: GameEvent[]; state: ForsaleState; before: ForsaleState | null }
type Row = Sale & { seat: Seat }
const live = computed(() => props.session.state)
const shown = shallowRef<ForsaleState>(props.session.state)
const animating = ref(false)
const news = ref('')
/** 正在揭晓的一轮：open 已翻开，sorted 已按编号排好，paid 已领到支票的座位 */
const show = ref<{ rows: Row[]; open: boolean; sorted: boolean; paid: Seat[] } | null>(null)
/** 换阶段时盖在中央的告示 */
const sign = ref<{ title: string; text: string } | null>(null)
const floats = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const root = ref<HTMLElement | null>(null)
const queue: Batch[] = []
const timers = new Set<ReturnType<typeof setTimeout>>()
const sleeping = new Set<() => void>()
let alive = true
let serial = 0

/** 积压越多放得越快；整局结束后稍快一点，赶在结算弹出之前放完 */
const pace = () => (queue.length > 3 ? 0.3 : queue.length > 1 ? 0.5 : queue.length ? 0.75 : props.session.result ? 0.9 : 1)
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
function wait(ms: number) {
  if (document.hidden || !alive) return Promise.resolve()
  return new Promise<void>((resolve) => {
    const finish = () => { clearTimeout(timer); sleeping.delete(finish); resolve() }
    const timer = setTimeout(finish, ms * pace())
    sleeping.add(finish)
  })
}
/** 切到后台时不再等，直接追上 */
const onHide = () => { if (document.hidden) [...sleeping].forEach((finish) => finish()) }
document.addEventListener('visibilitychange', onHide)
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 动画迟迟不结束时超时就继续，不让牌局卡住 */
const fly = (from: Element | null, to: Element | null, ms: number) => Promise.race([flyTo(from, to, { duration: ms * pace() }), wait(ms + 260)])
function edit(change: (s: ForsaleState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as ForsaleState; change(s); shown.value = s }
function float(seat: Seat, amount: number) {
  if (!amount || document.hidden || reducedMotion()) return
  const id = ++serial
  floats.value = [...floats.value, { id, seat, amount }]
  later(() => { floats.value = floats.value.filter((f) => f.id !== id) }, 1100)
}
const floatsOf = (seat: Seat) => floats.value.filter((f) => f.seat === seat)

props.session.onEvents((events, state, before) => {
  // 只是有人选好了：直接看真实局面，不进队列，免得和揭晓动画抢时间
  if (events.every((e) => e.type === 'pick')) { if (!animating.value) play('tick'); return }
  queue.push({ events, state, before })
  if (!animating.value) void run()
})
watch(live, (state) => { if (!animating.value) shown.value = state })
function settle() { show.value = null; sign.value = null }
async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state, before } = queue.shift()!
    // 从事件发生前的局面演起：断线重连跳过几步之后，也不会对着旧画面演
    if (before) shown.value = before
    try {
      // 页面在后台或积压太多：直接追上，不补放
      for (const e of events) { if (!alive) return; if (!before || document.hidden || queue.length > 6) break; await perform(e, state) }
    } catch (error) { console.warn('[forsale] 演出中断，直接显示结果', error) }
    settle()
    shown.value = state
  }
  if (!alive) return
  news.value = ''
  animating.value = false
  shown.value = props.session.state
}

/** 几枚硬币一前一后飞过去；最多画 5 枚 */
const coinsFly = (count: number, from: string, to: string) => Array.from({ length: Math.min(5, count) }, (_, i) => fly(find(from), find(to), 340 + i * 60))
async function perform(e: GameEvent, state: ForsaleState) {
  const seat = e.seat as Seat, who = seat === undefined ? '' : nameOf(seat), mine = seat === props.session.mySeat
  switch (e.type) {
    case 'bid': {
      news.value = `${who}出价 ${e.amount} 枚`
      const flight = coinsFly(e.amount - e.from, `[data-purse="${seat}"] .coin`, `[data-bid="${seat}"]`)
      await wait(180)
      edit((s) => { s.bids[seat] = e.amount })
      play('coin')
      await Promise.all(flight)
      await wait(140)
      break
    }
    case 'pass':
    case 'win': {
      const won = e.type === 'win', back = won ? 0 : e.back as number
      news.value = won ? `${who}留到最后，付 ${e.paid} 枚，拿走 ${e.house} 号` : e.bid ? `${who}${e.voucher ? '用早退券' : ''}弃权，付 ${e.paid} 枚${back ? `，拿回 ${back} 枚` : ''}` : `${who}弃权，没出过价不用付`
      if (won) await wait(320)
      const flight = [...coinsFly(e.paid, `[data-bid="${seat}"] .chip-coin`, '[data-bank]'), ...coinsFly(back, `[data-bid="${seat}"] .chip-coin`, `[data-purse="${seat}"]`)]
      if (e.paid) play('coin')
      edit((s) => { if (e.voucher && s.vouchers) s.vouchers[seat] = false; s.bids[seat] = 0; s.paid[seat] = e.paid; if (s.coins[seat] !== null) s.coins[seat]! -= e.paid })
      // 出价时已经从手里扣掉，弃权只是把拿回的一半加回来
      if (mine) float(seat, back)
      const card = fly(find(`[data-lot="${e.at}"] .house-card`), find(`[data-houses="${seat}"]`), 560)
      edit((s) => { s.takers.push(seat) })
      play('slide')
      await Promise.all([...flight, card])
      edit((s) => { s.houses[seat] = ascending([...s.houses[seat]!, e.house]) })
      if (won) { play('success'); await wait(820) } else await wait(220)
      break
    }
    case 'lots':
      edit((s) => { Object.assign(s, { round: e.round, lots: e.lots, takers: [], first: e.first, turn: e.first, bids: s.bids.map(() => 0), paid: s.paid.map(() => 0), housesLeft: state.housesLeft }) })
      news.value = `第 ${e.round} 轮，${nameOf(e.first)}先出价`
      play('card')
      await wait(520)
      break
    case 'stage':
      sign.value = { title: '房产全部售出', text: '现在用房产换支票：每轮同时出一套，编号越大，领到的支票越多' + (shown.value.options.xMidSale ? `。每 ${shown.value.options.xMidSale} 轮一次中档专场，最接近 15 的先拿最大支票` : '') }
      play('success')
      await wait(2300)
      sign.value = null
      break
    case 'cheques':
      show.value = null
      edit((s) => { Object.assign(s, { phase: 'sell', round: e.round, cheques: e.cheques, chequesLeft: state.chequesLeft, lots: [], takers: [], picks: openPicks<number>(s.houses.length) }) })
      news.value = `第 ${e.round} 轮支票翻开了`
      play('card')
      await wait(420)
      break
    case 'reveal': {
      const rows = e.rows as Row[]
      news.value = '全员选好，同时亮出'
      show.value = { rows: orderFrom(rows), open: false, sorted: false, paid: [] }
      edit((s) => { s.houses = s.houses.map((list, i) => list.filter((house) => !rows.some((row) => row.seat === i && row.house === house))) })
      await wait(360)
      show.value = { ...show.value, open: true }
      play('card')
      await wait(860)
      show.value = { ...show.value, rows: [...rows].reverse(), sorted: true }
      play('slide')
      await wait(560)
      for (const { seat: to, house, cheque } of rows) {
        if (!alive || !show.value) return
        news.value = `${midSale(shown.value) && to === rows[0]?.seat ? '优先 · ' : ''}${nameOf(to)}的 ${house} 号换到 ${cheque} 万`
        const at = rows.length - 1 - rows.findIndex((row) => row.seat === to)
        const flight = fly(find(`[data-cheque="${at}"] .cheque-card`), find(`[data-total="${to}"]`), 420)
        show.value = { ...show.value, paid: [...show.value.paid, to] }
        await flight
        edit((s) => { s.sales[to]!.push({ house, cheque }) })
        float(to, cheque)
        play(cheque ? 'coin' : 'tick')
        if (to === props.session.mySeat) vibrate(10)
        await wait(90)
      }
      // 揭晓结果留到下一轮支票翻开（或终局）时一起换掉，中间不闪回旧支票
      await wait(520)
      break
    }
    case 'over':
      show.value = null
      edit((s) => { s.phase = 'over'; s.coins = state.coins })
      news.value = '房产全部卖完，加上剩余硬币结算'
      play('combo', 6)
      await wait(400)
      break
  }
}

// ---------------- 尺寸与倒计时 ----------------
const box = ref({ w: 375, h: 560 })
const roomy = computed(() => box.value.w >= 760 && box.value.h >= 480)
const flat = computed(() => box.value.h < 400)
let observer: ResizeObserver | null = null
let measuring = 0
// 等下一帧再改：在观察回调里直接改布局，浏览器会报「ResizeObserver loop」
onMounted(() => {
  const measure = () => { if (root.value) box.value = { w: root.value.clientWidth, h: root.value.clientHeight } }
  measure()
  observer = new ResizeObserver(() => { cancelAnimationFrame(measuring); measuring = requestAnimationFrame(measure) })
  observer.observe(root.value!)
})
const clock = ref(0)
const beat = () => { clock.value = tableNow(props.session, props.conn) }
const ticker = props.session.state.options.limit && props.session.mode !== 'replay' ? setInterval(beat, 250) : undefined
beat()
const countdown = computed(() => {
  const { dueAt, options } = live.value
  return dueAt === null || animating.value || replaying.value || props.session.result ? null : Math.min(options.limit, Math.max(0, Math.ceil((dueAt - clock.value) / 1000)))
})
onBeforeUnmount(() => {
  alive = false
  clearInterval(ticker)
  observer?.disconnect()
  cancelAnimationFrame(measuring)
  document.removeEventListener('visibilitychange', onHide)
  timers.forEach(clearTimeout)
  ;[...sleeping].forEach((finish) => finish())
})

// ---------------- 局面 ----------------
const replaying = computed(() => props.session.mode === 'replay')
const me = computed(() => props.session.mySeat)
const total = computed(() => shown.value.houses.length)
/** 从我开始顺时针；观战和全明牌复盘从 0 号座位开始 */
const around = computed(() => seatsOf(shown.value).map((_, i) => (i + (me.value ?? 0)) % total.value))
/** 横屏复盘只剩一百多像素高：不放我的资产区，和其他人一起一行一个列在右边 */
const tiny = computed(() => replaying.value && box.value.h < 200)
const mySide = computed(() => me.value !== null && !tiny.value)
const others = computed(() => around.value.filter((seat) => !mySide.value || seat !== me.value))
const orderFrom = (rows: Row[]) => around.value.map((seat) => rows.find((row) => row.seat === seat)!)
/** 复盘可以切换视角，统一用名字，不然分不清「你」是谁 */
const nameOf = (seat: Seat) => (seat === me.value && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const label = (house: number) => `${house} 号「${nameOfHouse(house)}」`
const rounds = computed(() => roundsOf(total.value))
const over = computed(() => shown.value.phase === 'over')
const buying = computed(() => shown.value.phase === 'buy')
const top = computed(() => topBid(shown.value))
const rest = computed(() => lotsLeft(shown.value))
/** 手里没放到桌上的硬币；看不到时为 null */
const inHand = (seat: Seat) => { const coins = shown.value.coins[seat] ?? null; return coins === null ? null : coins - shown.value.bids[seat]! }
const turnSeat = computed(() => (buying.value && !animating.value && !props.session.result ? shown.value.turn : null))
const gone = (seat: Seat) => shown.value.takers.includes(seat)
const pickOf = (seat: Seat) => shown.value.picks.value[seat] ?? null
const picked = (seat: Seat) => !!shown.value.picks.done[seat]
const houseTip = (seat: Seat) => {
  const { houses, sales } = shown.value, held = houses[seat]!, sold = sales[seat]!
  return `${nameOf(seat)}的房产|${held.length ? `手里：${held.map((h) => `${h} ${nameOfHouse(h)}`).join('、')}` : '手里没有房产'}${sold.length ? `。已卖出：${sold.map((x) => `${x.house} 号换 ${x.cheque} 万`).join('、')}` : ''}`
}
const recap = computed(() => {
  const s = shown.value
  if (s.phase === 'buy') return s.last ? s.last.takers.map((seat, i) => `${nameOf(seat)}付 ${s.last!.paid[seat]} 枚拿 ${s.last!.lots[i]} 号`).join('，') : ''
  return lastSales(s).map((x) => `${nameOf(x.seat)} ${x.house} 号换 ${x.cheque} 万`).join('，')
})
const roundTip = computed(() => `${buying.value ? '第一阶段：买房' : '第二阶段：卖房'}，共 ${rounds.value} 轮|${recap.value ? `上一轮：${recap.value}` : '第一轮还没有结果'}`)
/** 桌上每人一格：没选的空着，选好的盖着，揭晓时翻开并按编号排到支票下面 */
const desk = computed(() => {
  if (show.value) return show.value.rows.map(({ seat, house }) => ({ seat, done: true, house: show.value!.open || seat === me.value ? house : null, turning: show.value!.open && seat !== me.value }))
  return around.value.map((seat) => ({ seat, done: picked(seat), house: pickOf(seat), turning: false }))
})
const chequeGone = (at: number) => !!show.value?.sorted && show.value.paid.includes(show.value.rows[at]!.seat)
const standings = computed(() => seatsOf(shown.value).map((seat) => ({ seat, cheques: chequesOf(shown.value, seat), coins: shown.value.coins[seat] ?? 0, total: totalOf(shown.value, seat) })).sort((a, b) => b.total - a.total || b.coins - a.coins))
const best = computed(() => Math.max(1, standings.value[0]?.total ?? 1))
const champion = (row: { total: number; coins: number }) => row.total === standings.value[0]!.total && row.coins === standings.value[0]!.coins

// ---------------- 操作 ----------------
const idle = computed(() => !props.session.busy && !animating.value && !props.session.result && !replaying.value && me.value !== null)
const canBid = computed(() => idle.value && buying.value && props.session.isMyTurn)
/** 选好之后还能换，所以不看 isMyTurn */
const canSell = computed(() => idle.value && shown.value.phase === 'sell' && waiting(shown.value.picks).length > 0)
const amount = ref(1)
const myCoins = computed(() => (me.value === null ? 0 : shown.value.coins[me.value] ?? 0))
const myBid = computed(() => (me.value === null ? 0 : shown.value.bids[me.value]!))
// 每次轮到我都从最低价开始，不沿用上一轮留下的金额
watch(canBid, (yes) => { if (yes) amount.value = top.value + 1 }, { immediate: true })
const quick = computed(() => (roomy.value ? [1, 2, 3].map((n) => ({ label: `加 ${n}`, value: top.value + n })) : []))
const refund = computed(() => ({ pay: halfOf(myBid.value), back: myBid.value - halfOf(myBid.value) }))
function bid(n: number) { if (!canBid.value) return; vibrate(10); props.session.dispatch({ type: 'bid', amount: n }) }
function pass(voucher = false) { if (!canBid.value) return; vibrate(10); props.session.dispatch({ type: 'pass', ...(voucher ? { voucher } : {}) }) }

const hand = computed(() => (me.value === null ? [] : shown.value.houses[me.value]!).map(String))
const selected = ref<string[]>([])
const myPick = computed(() => (me.value === null ? null : pickOf(me.value)))
const aimed = computed(() => (selected.value.length ? Number(selected.value[0]) : null))
watch(() => [shown.value.round, shown.value.phase, canSell.value], () => { if (!canSell.value) selected.value = [] })
function sell(card: string | number | null) {
  const house = Number(card)
  if (!canSell.value || !house || house === myPick.value) return
  vibrate(10)
  play('card')
  props.session.dispatch({ type: 'sell', house, round: shown.value.round })
  selected.value = []
}
/** 复盘时不用选牌，窄屏上手牌改成编号小格，把高度让给中间 */
const fanned = computed(() => !buying.value && (roomy.value || !replaying.value))
const fanSize = computed(() => (flat.value ? 50 : roomy.value ? 104 : box.value.h < 560 ? 62 : 74))
/** 手牌区先按同样的排法算好高度并固定住：牌的大小跟着宽度变时不会反过来撑动外框 */
const hold = ref<HTMLElement | null>(null)
const fanHeight = computed(() => {
  const n = hand.value.length, w = box.value.w && hold.value ? hold.value.clientWidth : 0
  if (!w || !n) return undefined
  const card = Math.round(Math.min(fanSize.value, Math.max(48, w * 0.19))), twoRows = n > 1 && Math.min(card * 0.78, (w - card - 4) / (n - 1)) < 26
  return `${Math.round(card * 1.4) + (twoRows ? Math.round(card * 0.62) : 0) + 24}px`
})

const tip = computed(() => {
  const s = shown.value
  if (animating.value) return news.value || '正在揭晓'
  if (over.value) return `对局结束。${standings.value.filter(champion).map((row) => nameOf(row.seat)).join('、')}以 ${standings.value[0]!.total} 万获胜`
  if (buying.value) {
    const now = top.value ? `最高价 ${top.value} 枚` : '还没人出价'
    if (replaying.value) return s.takers.length || top.value || !recap.value ? `轮到${nameOf(s.turn)}，${now}` : `上一轮：${recap.value}`
    if (me.value !== null && gone(me.value)) return `你拿到了 ${s.lots[s.takers.indexOf(me.value)]} 号，等其他人竞价`
    if (!props.session.isMyTurn) return `等${nameOf(s.turn)}决定，${now}`
    if (props.session.busy) return '正在提交'
    return myCoins.value <= top.value ? `最高价 ${top.value} 枚，你的硬币不够再加，只能弃权` : `轮到你：${top.value ? `出价高过 ${top.value} 枚` : '出价'}，或者弃权`
  }
  const left = waiting(s.picks).length
  if (replaying.value) return s.picks.done.some(Boolean) || !recap.value ? `暗选中，还差 ${left} 人` : `上一轮：${recap.value}`
  if (me.value === null) return `等 ${total.value} 人暗选房产，还差 ${left} 人`
  if (myPick.value !== null) return `已选 ${label(myPick.value)}，还差 ${left} 人，揭晓前可以换`
  if (midSale(s)) return '中档专场，最接近 15 的房产先拿最大支票，同距大号优先'
  return props.session.busy ? '正在提交' : '选一套房产换支票，编号越大，领到的支票越多'
})
</script>

<template>
  <div ref="root" class="forsale">
    <div class="layout" :class="[shown.phase, { watching: !mySide, tiny }]">
      <header class="head">
        <p class="phase" :data-tip="roundTip"><Gavel v-if="buying" :size="15" /><HandCoins v-else :size="15" /><b>{{ buying ? '买房' : over ? '结算' : '卖房' }}</b><span v-if="!over" class="num">第 {{ shown.round }} / {{ rounds }} 轮</span></p>
        <b v-if="buying && shown.vouchers" class="phase" data-table-keep data-tip-tap tabindex="0" data-tip="早退券|出过价且首位弃权可减付一枚，每人一次">{{ me !== null && !shown.vouchers[me] ? '券已用' : '早退券' }}</b>
        <b v-if="shown.phase === 'sell' && shown.options.xMidSale" class="phase" data-table-keep data-tip-tap tabindex="0" data-tip="中档专场|离 15 最近的房产先拿最大支票，同距大号优先，剩余按编号从大到小">{{ midSale(shown) ? '中档优先' : `每${shown.options.xMidSale}轮专场` }}</b>
        <p class="deck num" data-bank :data-tip="buying ? `没翻开的房产|还剩 ${shown.housesLeft} 套。付掉的硬币都交到这里` : `没翻开的支票|还剩 ${shown.chequesLeft} 张`"><Landmark :size="15" />{{ over ? '全部卖完' : buying ? `未翻 ${shown.housesLeft} 套` : `未翻 ${shown.chequesLeft} 张` }}</p>
      </header>

      <section class="folk" :class="`of-${others.length}`" data-tour="step-3" aria-label="其他玩家">
        <div v-for="seat in others" :key="seat" v-anchor.main="session.players[seat]?.id" class="mate" :class="{ now: turnSeat === seat, out: buying && gone(seat) }">
          <p class="who">
            <Flag v-if="buying && shown.first === seat" :size="12" class="lead" aria-label="本轮起始玩家" /><b>{{ nameOf(seat) }}</b>
            <small v-if="buying && shown.vouchers">{{ shown.vouchers[seat] ? '券' : '已用' }}</small><span class="purse num" :class="{ secret: inHand(seat) === null }" :data-purse="seat" :data-tip="inHand(seat) === null ? `${nameOf(seat)}的硬币|数量保密，只有自己知道` : `${nameOf(seat)}手里的硬币|不含桌上的出价`"><i class="coin" />{{ inHand(seat) ?? '?' }}</span>
          </p>
          <p v-if="buying" class="offer" :data-bid="seat">
            <template v-if="shown.bids[seat]"><CoinStack :count="shown.bids[seat]!" /><b class="num">{{ shown.bids[seat] }} 枚</b></template>
            <span v-else-if="gone(seat)" class="quit">{{ shown.takers.indexOf(seat) === total - 1 ? '拍得' : '弃权' }}<template v-if="shown.paid[seat]"> 付 {{ shown.paid[seat] }}</template></span>
            <span v-else class="mute">{{ turnSeat === seat ? '考虑中' : '没出价' }}</span>
          </p>
          <p v-else class="offer" :data-total="seat"><b class="num sum"><RollingNumber :value="over ? totalOf(shown, seat) : chequesOf(shown, seat)" /> 万</b><span v-if="!over && !show" class="ready" :class="{ set: picked(seat) }"><Check v-if="picked(seat)" :size="13" /><i>{{ picked(seat) ? '已选好' : '在选' }}</i></span><FloatingDelta class="puff" :items="floatsOf(seat)" /></p>
          <p class="plots num" :data-houses="seat" :data-tip="houseTip(seat)"><i v-for="h in shown.houses[seat]" :key="h" :class="`lv-${tierOf(h)}`">{{ h }}</i><span v-if="!shown.houses[seat]!.length" class="mute">{{ over ? '已卖完' : '暂无房产' }}</span></p>
        </div>
      </section>

      <section class="market" data-tour="step-1" :aria-label="buying ? '本轮房产' : '本轮支票'" :style="{ '--n': total }">
        <div v-if="buying" class="lots">
          <div v-for="(house, i) in shown.lots" :key="`${shown.round}-${house}`" class="lot" :class="{ low: i === shown.takers.length && rest.length > 1, high: i === shown.lots.length - 1 && i >= shown.takers.length }" :data-lot="i" :style="{ '--i': i }">
            <span class="flagged"><template v-if="i === shown.takers.length && rest.length > 1">下一个弃权<wbr />的人拿这张</template><template v-else-if="i === shown.lots.length - 1 && i >= shown.takers.length">最后留下的<wbr />人拿这张</template></span>
            <span class="frame"><HouseCard v-if="i >= shown.takers.length" :house="house" /><span v-else class="hole num">{{ house }}</span></span>
            <span class="taker">{{ i < shown.takers.length ? nameOf(shown.takers[i]!) : '' }}</span>
          </div>
        </div>
        <div v-else-if="!over" :key="shown.round" class="deal">
          <div v-for="(value, i) in shown.cheques" :key="`${shown.round}-${i}`" class="note" :class="{ spent: chequeGone(i) }" :data-cheque="i" :style="{ '--i': i, gridColumn: i + 1, gridRow: 1 }"><ChequeCard :value="value" /></div>
          <TransitionGroup name="shift">
            <div v-for="(slot, i) in desk" :key="slot.seat" class="spot" :class="{ mine: slot.seat === me }" :style="{ gridColumn: i + 1, gridRow: 2 }">
              <span class="frame"><HouseCard v-if="slot.done" :key="String(slot.house)" :house="slot.house" :turning="slot.turning" still /><span v-else class="hole">待选</span></span>
              <span class="taker">{{ show?.sorted && midSale(shown) && i === shown.cheques.length - 1 ? '优先 · ' : '' }}{{ nameOf(slot.seat) }}</span>
            </div>
          </TransitionGroup>
        </div>
        <ol v-else class="final">
          <li v-for="(row, i) in standings" :key="row.seat" :class="{ first: champion(row) }" :style="{ '--i': i }">
            <b class="rank num"><Trophy v-if="champion(row)" :size="16" /><template v-else>{{ i + 1 }}</template></b><span class="name">{{ nameOf(row.seat) }}</span>
            <span class="bar"><i class="cash" :style="{ width: `${(row.cheques / best) * 100}%` }" /><i class="left" :style="{ width: `${(row.coins / best) * 100}%` }" /></span>
            <span class="detail num">支票 {{ row.cheques }}，硬币 {{ row.coins }}</span><b class="num">{{ row.total }} 万</b>
          </li>
        </ol>
        <Transition name="sign"><div v-if="sign" class="sign" role="status"><p><b>{{ sign.title }}</b><span>{{ sign.text }}</span></p></div></Transition>
      </section>

      <section v-if="me !== null && mySide && !over" v-anchor.main="session.players[me]?.id" class="mine-box" :class="{ now: turnSeat === me, slim: !fanned }" data-tour="step-2" aria-label="我的资产">
        <div class="wealth">
          <p class="pile" :data-purse="me" data-tip="我的硬币|只有你看得到。没花完的硬币，终局每枚算 1 万"><i class="coin big" /><span><small>我的硬币</small><b class="num"><RollingNumber :value="inHand(me) ?? 0" /> 枚</b></span><FloatingDelta v-if="buying" class="puff" :items="floatsOf(me)" /></p>
          <p v-if="buying" class="pile table" :data-bid="me" data-tip="桌上的出价|留到最后付全额，中途弃权只付一半"><CoinStack v-if="myBid" :count="myBid" /><span><small>{{ gone(me) ? '本轮已付' : '我的出价' }}</small><b class="num">{{ gone(me) ? shown.paid[me] : myBid }} 枚</b></span></p>
          <p v-else class="pile" :data-total="me" data-tip="支票合计|已经换到手的支票，全场公开"><Landmark :size="22" /><span><small>支票合计</small><b class="num"><RollingNumber :value="chequesOf(shown, me)" /> 万</b></span><FloatingDelta class="puff" :items="floatsOf(me)" /></p>
        </div>
        <div v-if="!fanned" class="deeds" :data-houses="me" :data-tip="houseTip(me)">
          <template v-if="roomy"><span v-for="h in shown.houses[me]" :key="h" class="deed"><HouseCard :house="h" /></span></template>
          <span v-else-if="shown.houses[me]!.length" class="plots num"><i v-for="h in shown.houses[me]" :key="h" :class="`lv-${tierOf(h)}`">{{ h }}</i></span>
          <span v-if="!shown.houses[me]!.length" class="mute">买到的房产放在这里</span>
        </div>
        <div v-else ref="hold" class="hold" :data-houses="me" :style="{ '--fan': fanHeight }">
          <CardFan v-model="selected" :cards="hand" :size="fanSize" :disabled="!canSell" :usable="(c) => Number(c) !== myPick || !!show" :label-of="(c) => label(Number(c))" @confirm="sell">
            <template #card="{ card }"><span class="held-card" :class="{ chosen: Number(card) === myPick && !show }"><HouseCard :house="Number(card)" /><em v-if="Number(card) === myPick && !show"><Check :size="13" />已选</em></span></template>
          </CardFan>
        </div>
      </section>

      <footer class="act">
        <div class="say"><p aria-live="polite">{{ tip }}</p><span v-if="countdown !== null" class="clock num" :class="{ late: countdown <= 5 }"><Timer :size="14" />{{ countdown }} 秒</span></div>
        <template v-if="me !== null && !over && !replaying">
          <template v-if="buying">
            <div v-if="canRedeem(shown, me)" class="terms">弃权付 {{ refund.pay }} 枚，拿 {{ rest[0] }} 号 <UiButton class="voucher" size="sm" :disabled="!canBid" @click="pass(true)">用券弃权 · 付 {{ refund.pay - 1 }}</UiButton></div>
            <p v-else-if="!gone(me) && rest.length" class="terms">现在弃权：<template v-if="myBid">付 <b class="num">{{ refund.pay }}</b> 枚，拿回 <b class="num">{{ refund.back }}</b> 枚</template><template v-else>不用付钱</template>，得到 {{ label(rest[0]!) }}</p>
            <p v-else class="terms">这一轮已经拿到房产，下一轮再出价</p>
            <BidBar v-model="amount" :min="top + 1" :max="Math.max(myCoins, 0)" :quick="quick" confirm="出 {n} 枚" pass="弃权" :disabled="!canBid" :blocked="myCoins <= top ? '硬币不够再加价' : undefined" @bid="bid" @pass="pass()" />
          </template>
          <UiButton v-else class="go" variant="primary" :disabled="!canSell || aimed === null" @click="sell(aimed)">{{ aimed !== null ? `${myPick === null ? '卖出' : '换成'} ${label(aimed)}` : myPick !== null ? '已选好，点别的房产可以换' : '先点一套房产' }}</UiButton>
        </template>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.forsale { height: 100%; container: forsale / size; overflow: hidden; }
.layout { display: grid; grid-template: "head" auto "folk" auto "market" minmax(0, 1fr) "mine" auto "act" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 4px 10px max(10px, env(safe-area-inset-bottom)); }
.layout p { margin: 0; }
.mute { color: var(--text); font-size: 12px; }
.coin { flex: none; display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: radial-gradient(circle at 45% 40%, #f9dc85 0 26%, #e9b13c 32% 62%, #d1922a); box-shadow: inset 0 0 0 1.200px #211b16, 0 1.500px 0 #8f5c0d; }
.coin.big { width: 26px; height: 26px; box-shadow: inset 0 0 0 1.5px #211b16, inset 0 0 0 4px #f9dc85aa, 0 2px 0 #8f5c0d; }

/* ---------- 顶栏 ---------- */
.head { grid-area: head; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 26px; }
.phase, .deck { display: flex; align-items: center; gap: 6px; color: var(--text); font-size: 13px; line-height: 1.5; white-space: nowrap; }
.phase { padding: 2px 11px; border-radius: 99px; background: var(--accent-bg); color: var(--accent); }
.phase b { font-weight: 700; }
.phase span { color: var(--text-h); font-size: 12.5px; }

/* ---------- 其他玩家 ---------- */
.folk { grid-area: folk; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 5px; }
.mate { position: relative; display: grid; align-content: start; gap: 1px; min-width: 0; padding: 3px 6px 5px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .25s, background-color .25s, box-shadow .25s; }
.mate.now, .mine-box.now { border-color: var(--accent); box-shadow: 0 2px 0 var(--edge-3d), 0 0 0 3px var(--accent-bg); }
.mate.out { background: var(--surface-2); }
.who { display: flex; align-items: center; gap: 4px; min-width: 0; }
.who b { flex: 1; min-width: 0; overflow: hidden; color: var(--text-h); font-size: 12.5px; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.lead { color: var(--amber); }
.purse { flex: none; display: inline-flex; align-items: center; gap: 3px; color: var(--text); font-size: 12px; line-height: 1.5; }
/* 手机上名字要紧，看不到的硬币数就不占地方 */
.purse.secret { display: none; }
.offer { position: relative; display: flex; align-items: center; gap: 5px; min-height: 22px; color: var(--text-h); font-size: 13px; line-height: 1.4; white-space: nowrap; }
.offer .coin-stack { flex: none; font-size: 10px; }
:is(.of-4, .of-5, .of-6) .offer { gap: 3px; }
/* 窄格子里只画第一摞，数字说明有多少 */
:is(.of-4, .of-5, .of-6) .coin-stack :deep(.pile + .pile) { display: none; }
.offer b { font-weight: 700; }
.quit { color: var(--text); font-size: 12px; }
.sum { font-size: 14.5px; }
.ready { display: inline-flex; align-items: center; gap: 2px; margin-left: auto; color: var(--text); font-size: 11.5px; }
.ready i { font-style: normal; }
:is(.of-4, .of-5, .of-6) .ready i { display: none; }
.ready.set { color: var(--emerald); font-weight: 600; }
.puff { top: 18px; left: 30%; }
.plots { display: flex; flex-wrap: wrap; align-content: start; gap: 2px; line-height: 18px; }
.mate .plots { min-height: 18px; }
/* 窄格子先留好两排的高度，房产变多时下面的拍卖台不会跟着跳 */
@container forsale (max-width: 560px) { .folk:not(.of-2) .plots { min-height: 38px; } }
.plots i { width: 17px; border-radius: 5px; box-shadow: inset 0 0 0 1px #211b1699; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 700; line-height: 18px; letter-spacing: -.04em; text-align: center; }
.mute { white-space: nowrap; }
.lv-0 { background: #7d7163; } .lv-1 { background: #3a7a52; } .lv-2 { background: #2d6699; } .lv-3 { background: #8a5a7c; } .lv-4 { background: #a8690c; }

/* ---------- 拍卖台 ---------- */
.market { grid-area: market; position: relative; isolation: isolate; display: grid; place-items: center; min-width: 0; min-height: 0; container: market / size; }
/* 拍卖台：一块暖木桌面，伸出边界一点，不占版面 */
.market::before { content: ''; position: absolute; z-index: -1; inset: -3px -7px; border: 1.5px solid var(--ink); border-radius: 16px; background: repeating-linear-gradient(91deg, #8c623914 0 2px, transparent 2px 17px, #8c62390d 17px 18px, transparent 18px 41px), radial-gradient(80% 70% at 50% 40%, #f6e2bd, transparent), #e6c692; }
[data-theme='dark'] .market::before { background: repeating-linear-gradient(91deg, #0000001f 0 2px, transparent 2px 17px, #00000014 17px 18px, transparent 18px 41px), radial-gradient(80% 70% at 50% 40%, #54402c, transparent), #3b2d20; }
.lots { --gap: 6px; --w: max(34px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 54px) * .75, 168px)); display: flex; align-items: flex-end; justify-content: center; gap: var(--gap); }
.lot { display: grid; grid-template-rows: 32px auto 18px; justify-items: center; gap: 2px; width: var(--w); }
.lot > .frame, .spot > .frame { display: block; width: var(--w); }
.flagged { align-self: end; color: var(--text-h); font-size: 11px; font-weight: 650; line-height: 1.4; text-align: center; word-break: keep-all; }
.low .flagged { color: color-mix(in srgb, var(--accent) 72%, var(--text-h)); }
.high .flagged { color: color-mix(in srgb, var(--brass) 60%, var(--text-h)); }
.low .frame, .high .frame { border-radius: max(7px, 8%); outline: 2.5px solid #d94a2b; outline-offset: 2px; }
.high .frame { outline-color: #c4821a; }
.hole { display: grid; place-items: center; width: 100%; aspect-ratio: 3 / 4; border: 1.5px dashed color-mix(in srgb, var(--text-h) 40%, transparent); border-radius: max(5px, 7%); background: color-mix(in srgb, var(--surface) 34%, transparent); color: var(--text-h); font-size: 13px; font-weight: 600; }
.taker { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 11.5px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
.deal { --gap: 6px; --w: max(34px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 34px) / 1.88, 158px)); position: relative; display: grid; grid-template-columns: repeat(var(--n), var(--w)); gap: 8px var(--gap); justify-content: center; }
.note { transition: opacity .2s; }
.spent { opacity: .12; }
.spot { display: grid; justify-items: center; gap: 2px; width: var(--w); }
.spot.mine .taker { color: color-mix(in srgb, var(--accent) 72%, var(--text-h)); font-weight: 700; }
.shift-move { transition: transform .5s var(--ease-out); }
@media (prefers-reduced-motion: no-preference) { .lot .frame, .note { animation: arrive .38s var(--ease-out) backwards; animation-delay: calc(var(--i) * 55ms); } .final li { animation: arrive .4s var(--ease-out) backwards; animation-delay: calc(var(--i) * 90ms); } .bar i { animation: grow .9s var(--ease-out) backwards; } }
@keyframes arrive { from { opacity: 0; transform: translateY(-16px) rotate(-2deg); } }
@keyframes grow { from { width: 0; } }
.sign { position: absolute; z-index: 5; inset: -4px 0; display: grid; place-items: center; padding: 10px; pointer-events: none; }
.sign p { display: grid; gap: 4px; max-width: 420px; padding: 14px 24px; border: 2px solid var(--ink); border-radius: 16px; outline: 1.5px dashed #a6321899; outline-offset: -8px; background: linear-gradient(#fff3cf, #f6d98f); box-shadow: 0 4px 0 #b8863a, var(--shadow-3); color: var(--ink); text-align: center; }
.sign b { font-size: 20px; line-height: 1.4; }
.sign span { font-size: 13.5px; line-height: 1.55; }
.sign-enter-active { transition: opacity .2s, transform .4s var(--ease-spring); } .sign-leave-active { transition: opacity .2s; }
.sign-enter-from { opacity: 0; transform: scale(.85); } .sign-leave-to { opacity: 0; }

/* ---------- 终局 ---------- */
.final { display: grid; gap: 6px; width: min(100%, 620px); max-height: 100%; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.final li { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; gap: 1px 10px; padding: 6px 12px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); font-size: 14px; line-height: 1.4; }
.final .first { border-color: #c4821a; background: linear-gradient(var(--amber-bg), var(--amber-bg)), var(--surface); }
.rank { display: grid; place-items: center; color: var(--text); } .first .rank { color: var(--amber); }
.final .name { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.final li > b:last-child { grid-column: 3; grid-row: 1; font-size: 17px; font-weight: 800; }
.bar { grid-column: 2; display: flex; height: 7px; overflow: hidden; border-radius: 4px; background: var(--surface-3); }
.bar i { height: 100%; } .bar .cash { background: #5a9f74; } .bar .left { background: #e9b13c; }
.final .detail { grid-column: 3; color: var(--text); font-size: 11.5px; white-space: nowrap; }

/* 竖屏复盘时高度不够：每人压成一行，不用滚动就能看全 */
@container market (max-height: 280px) {
  .final { gap: 4px; }
  .final li { grid-template-columns: 22px 76px minmax(0, 1fr) auto; padding: 2px 10px; font-size: 13px; }
  .final .bar { grid-column: 3; grid-row: 1; }
  .final .detail { display: none; }
  .final li > b:last-child { grid-column: 4; font-size: 14.5px; }
}

/* ---------- 我 ---------- */
.mine-box { grid-area: mine; display: grid; gap: 4px 10px; min-width: 0; padding: 6px 10px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .25s, box-shadow .25s; }
.mine-box.slim { grid-template-columns: auto minmax(0, 1fr); align-items: center; }
.wealth { display: flex; gap: 14px; min-width: 0; }
.pile { position: relative; display: flex; align-items: center; gap: 8px; color: var(--emerald); }
.pile > span:not(.coin-stack, .deltas) { display: grid; }
.pile small { color: var(--text); font-size: 11.5px; line-height: 1.35; white-space: nowrap; }
.pile b { color: var(--text-h); font-size: 17px; font-weight: 750; line-height: 1.3; white-space: nowrap; }
.pile .coin-stack { font-size: 13px; }
.pile .puff { left: calc(100% + 16px); top: 26px; }
.sell .wealth { gap: 18px; }
.sell .pile { gap: 5px; }
.sell .pile > span:not(.coin-stack, .deltas) { display: flex; align-items: baseline; gap: 6px; }
.sell .pile b { font-size: 15px; }
.sell .pile .lucide { width: 17px; height: 17px; }
.sell .coin.big { width: 17px; height: 17px; box-shadow: inset 0 0 0 1.200px #211b16, 0 1.500px 0 #8f5c0d; }
.deeds { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px; min-width: 0; }
.deeds .plots { justify-content: flex-end; }
.deed { width: 50px; }
.hold { min-width: 0; margin: -9px 0 -4px; }
.hold :deep(.card-fan) { height: var(--fan, auto); }
.held-card { position: relative; display: block; }
/* 牌会叠住右边一截：名字靠左写，别被下一张盖掉 */
.held-card :deep(.title) { padding-inline: 7% 22%; font-size: clamp(11px, 11cqw, 13px); text-align: left; }
.held-card.chosen { opacity: .62; }
.held-card em { position: absolute; z-index: 3; left: 50%; bottom: 8%; display: flex; align-items: center; gap: 2px; padding: 0 6px; border-radius: 99px; border: 1px solid var(--ink); background: #2d7353; color: var(--ivory); font-size: 11px; font-style: normal; font-weight: 650; line-height: 19px; white-space: nowrap; translate: -50% 0; }

/* ---------- 操作 ---------- */
.act { grid-area: act; display: grid; gap: 6px; min-width: 0; }
.say { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 21px; }
.say p { min-width: 0; overflow: hidden; color: var(--text-h); font-size: 14px; font-weight: 550; line-height: 1.45; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.clock { flex: none; display: flex; align-items: center; gap: 4px; padding: 1px 9px; border-radius: 99px; background: var(--amber-bg); color: var(--amber); font-size: 13px; font-weight: 700; }
.clock.late { background: var(--rose-bg); color: var(--rose); }
.terms { color: var(--text); font-size: 12.5px; line-height: 1.5; }
.terms b { color: var(--text-h); }
.act :deep(.bid-bar) { gap: 6px 12px; }
.act :deep(.chip) { min-height: 40px; }
.go { width: 100%; }

/* ---------- 手机横屏：左边拍卖台，右边自己和按钮 ---------- */
@container forsale (max-height: 479.98px) and (min-width: 520px) {
  .layout { grid-template: "head mine" auto "folk mine" auto "market mine" auto "market act" minmax(0, 1fr) / minmax(0, 1fr) 226px; gap: 5px 10px; padding-block: 2px max(6px, env(safe-area-inset-bottom)); }
  .layout:is(.watching, .over) { grid-template: "head" auto "folk" auto "market" minmax(0, 1fr) "act" auto / minmax(0, 1fr); }
  .head { min-height: 22px; }
  .folk { gap: 4px; }
  .mate { gap: 0; padding: 1px 6px 2px; }
  .mate .plots { display: none; }
  .lots { --w: max(30px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 52px) * .75, 168px)); }
  .mine-box { gap: 3px; padding: 4px 9px; }
  .mine-box.slim { gap: 3px 8px; }
  .wealth { gap: 9px; }
  .pile { gap: 5px; }
  .pile .coin-stack, .sell .pile small { display: none; }
  .pile b { font-size: 15px; }
  .coin.big { width: 20px; height: 20px; }
  .hold { margin: -12px 0 -2px; }
  .act { align-content: end; gap: 4px; }
  .say p { font-size: 13px; line-height: 1.4; }
  .terms { font-size: 12px; line-height: 1.4; }
  .act :deep(.bid-bar input) { display: none; }
  .act :deep(.bid-bar) { gap: 4px; }
  .go { min-height: 42px; }
}
/* ---------- 横屏复盘 ---------- */
@container forsale (max-height: 200px) and (min-width: 520px) {
  .layout.tiny { grid-template: "market folk" minmax(0, 1fr) "act act" auto / minmax(0, 1fr) 250px; gap: 3px 10px; }
  .tiny .head { display: none; }
  .tiny .folk { grid-auto-flow: row; grid-auto-columns: auto; grid-auto-rows: minmax(0, 24px); align-content: center; gap: 2px; }
  .tiny .mate { display: flex; align-items: center; gap: 8px; padding: 0 8px; border-radius: 7px; }
  .tiny .who { flex: 1; } .tiny .who b { line-height: 1.2; } .tiny .offer { min-height: 0; line-height: 1.2; }
  .tiny .offer .coin-stack { display: none; }
  .tiny .say { min-height: 18px; } .tiny .say p { font-size: 12.5px; -webkit-line-clamp: 1; }
  .tiny .lot { grid-template-rows: auto; } .tiny :is(.flagged, .lot .taker) { display: none; }
  .tiny .lots { --w: max(30px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 10px) * .75)); }
  .tiny .deal { gap: 3px var(--gap); --w: max(30px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 20px) / 1.88)); }
  .tiny .taker { font-size: 11px; line-height: 15px; } .tiny .spot { gap: 0; } .tiny .hole { font-size: 11px; }
  .tiny .final { gap: 2px; } .tiny .final li { grid-template-columns: 22px 90px minmax(0, 1fr) auto 60px; padding: 0 10px; border-radius: 7px; font-size: 12px; }
  .tiny .final .bar { grid-column: 3; grid-row: 1; } .tiny .final .detail { display: none; } .tiny .final li > b:last-child { grid-column: 5; font-size: 13px; text-align: right; }
}
/* ---------- 桌面 ---------- */
@container forsale (min-width: 760px) and (min-height: 480px) {
  .layout { grid-template: "head head" auto "folk folk" auto "market market" minmax(0, 1fr) "mine act" auto / minmax(0, 1fr) minmax(340px, 40%); gap: 14px 18px; padding: 8px 18px 18px; }
  .layout.over { grid-template: "head" auto "folk" auto "market" minmax(0, 1fr) "act" auto / minmax(0, 1fr); }
  .layout.watching { grid-template: "head" auto "folk" auto "market" minmax(0, 1fr) "act" auto / minmax(0, 1fr); }
  .phase, .deck { font-size: 14px; } .phase { padding: 4px 14px; } .phase span { font-size: 13.5px; }
  .folk { grid-auto-columns: minmax(0, 260px); justify-content: center; gap: 10px; }
  .mate { gap: 5px; padding: 9px 12px 10px; }
  .purse.secret { display: inline-flex; }
  :is(.of-4, .of-5, .of-6) .ready i { display: inline; }
  :is(.of-4, .of-5, .of-6) .coin-stack :deep(.pile + .pile) { display: block; }
  .mate .plots { min-height: 21px; }
  .who b { font-size: 14px; } .purse { font-size: 13px; }
  .offer { min-height: 28px; font-size: 15px; } .offer .coin-stack { font-size: 14px; } .quit, .mute { font-size: 13px; }
  .sum { font-size: 18px; } .ready { font-size: 12.5px; }
  .plots { gap: 3px; min-height: 21px; } .plots i { width: 23px; font-size: 12.5px; line-height: 21px; letter-spacing: 0; }
  .lots, .deal { --gap: 14px; }
  .lot { grid-template-rows: 22px auto 22px; gap: 6px; }
  .flagged { font-size: 13px; white-space: nowrap; }
  .taker { font-size: 13.5px; line-height: 22px; }
  .deal { gap: 14px var(--gap); --w: max(34px, min((100cqw - (var(--n) - 1) * var(--gap)) / var(--n), (100cqh - 44px) / 1.88, 158px)); }
  .hole { font-size: 15px; }
  .sign b { font-size: 26px; } .sign span { font-size: 15px; }
  .final { gap: 10px; } .final li { grid-template-columns: 30px 130px minmax(0, 1fr) auto 78px; padding: 10px 18px; font-size: 15px; }
  .final .bar { grid-column: 3; grid-row: 1; height: 12px; border-radius: 6px; } .final .detail { grid-column: 4; font-size: 13px; } .final li > b:last-child { grid-column: 5; font-size: 20px; text-align: right; }
  .mine-box { align-content: center; gap: 8px 16px; padding: 12px 16px; }
  .mine-box.slim { grid-template-columns: minmax(0, 1fr); }
  .layout .wealth { gap: 26px; } .layout .pile { gap: 10px; } .layout .pile b { font-size: 21px; } .sell .pile > span:not(.coin-stack, .deltas) { display: grid; gap: 0; } .sell .pile .lucide { width: 24px; height: 24px; } .pile small { font-size: 12.5px; } .pile .coin-stack { font-size: 17px; }
  .layout .coin.big { width: 32px; height: 32px; box-shadow: inset 0 0 0 1.5px #211b16, inset 0 0 0 4px #f9dc85aa, 0 2.500px 0 #8f5c0d; }
  .deeds { flex-wrap: nowrap; justify-content: flex-start; gap: 7px; min-height: 72px; }
  .deed { flex: 0 1 54px; }
  .act { align-content: center; gap: 12px; }
  .say p { font-size: 16px; } .terms { font-size: 14px; }
  .act :deep(.bid-bar) { gap: 12px 16px; justify-content: flex-start; }
  .go { min-height: 48px; }
}
/* 桌面宽但拍卖台标签一行放不下时（6 人局），折成两行 */
@container market (max-width: 900px) { .flagged { white-space: normal; } }
</style>
