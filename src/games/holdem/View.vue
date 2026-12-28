<script setup lang="ts">
import { ArrowRight, Eye, ListOrdered } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play as sound, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import BidBar from '../shared/BidBar.vue'
import { usePeel } from '../shared/PeelCard'
import PeelCard from '../shared/PeelCard.vue'
import { vAnchor } from '../social/anchor'
import Chips from './Chips.vue'
import { needOf } from './explain'
import Face from './Face.vue'
import { placeOf } from './layout'
import { bestOf, rowOf, shortName } from './poker'
import Ranks from './Ranks.vue'
import { alive, around, blindsOf, bountyOf, handOf, type HoldemAction, type HoldemState, legal, LEVEL_HANDS, live, type Move, type Player, potsOf, prizeOf, STREETS, totalPot, waitingFor } from './rules'
import SeatPlate from './SeatPlate.vue'

const props = defineProps<{ session: GameSession<HoldemState, HoldemAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
const replaying = computed(() => props.session.mode === 'replay')
const seated = computed(() => props.session.mySeat !== null)
/** 观战与全明牌复盘时，下方固定显示 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !replaying.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<HoldemState>(props.session.state)
const animating = ref(false)
/** 演出中的一句话，盖过平时的提示 */
const news = ref('')
const splash = ref<{ key: number; text: string; note: string; hot: boolean } | null>(null)
const floats = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
/** 正在分的池：winners 高亮；下标之后的池已经分完，paid 是已经分出去的总数 */
const award = ref<{ pot: number; winners: Seat[]; paid: number } | null>(null)
/** 摊牌时自动盖牌的人 */
const mucked = ref<Seat[]>([])
interface Item { events: GameEvent[]; state: HoldemState }
const queue: Item[] = []
let on = true, serial = 0
const play: typeof sound = (name, ...args) => { if (on && !document.hidden) sound(name, ...args) }
/** 真人都出局后，剩下的手数加快演 */
const lonely = computed(() => !alive(shown.value).some((i) => shown.value.humans[i]))
const pace = () => (queue.length > 1 ? 0.45 : queue.length ? 0.75 : 1) * (lonely.value ? 0.5 : 1)
const sleeping = new Set<() => void>()
const scheduled = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  if (!on || document.hidden) return
  const timer = setTimeout(() => { scheduled.delete(timer); if (on && !document.hidden) fn() }, ms)
  scheduled.add(timer)
}
function clearScheduled() { scheduled.forEach(clearTimeout); scheduled.clear() }
function wait(ms: number) {
  if (!on) return Promise.resolve()
  if (document.hidden) return Promise.resolve()
  return new Promise<void>((done) => {
    const finish = () => { clearTimeout(timer); sleeping.delete(finish); done() }
    const timer = setTimeout(finish, ms * pace())
    sleeping.add(finish)
  })
}
/** 切到后台时不再等，直接追上 */
const onHide = () => { if (!document.hidden) return; clearScheduled(); floats.value = []; splash.value = null; [...sleeping].forEach((finish) => finish()) }
let ticker: ReturnType<typeof setInterval> | undefined
const now = ref(0)
const clock = () => tableNow(props.session, props.conn)
onMounted(() => {
  document.addEventListener('visibilitychange', onHide)
  now.value = clock()
  ticker = setInterval(() => { now.value = clock() }, 250)
  // 第一手没有事件，补一段发牌；悔棋回到第一手开头时也一样
  const s = props.session.state
  if (s.hand === 1 && !s.log.length && s.phase === 'bet' && !replaying.value && !queue.length) push(opening(s), s)
})
onBeforeUnmount(() => { on = false; clearScheduled(); document.removeEventListener('visibilitychange', onHide); clearInterval(ticker); [...sleeping].forEach((finish) => finish()) })

// ---------------- 搓河牌：第五张先盖着，只在自己屏幕上；弃了牌的直接看 ----------------
const { state: peel, closed: sealed, cover, open: uncover, drop: bare } = usePeel(() => seated.value && !replaying.value && !props.session.result && !props.session.players[me.value]?.autopilot)
// 演出被跳过、直接到了下一手
watch(() => shown.value.board.length < 5, (gone) => { if (gone) bare() })
/** 都全下了、只剩翻牌：留一小会儿给他掀，到点自己翻开 */
async function squeeze() {
  let off = () => {}
  await Promise.race([new Promise<void>((done) => { off = watch(sealed, (shut) => { if (!shut) done() }) }), wait(1200)])
  off()
  uncover()
  await wait(300)
}

const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 动画迟迟不结束时超时就继续，不让牌局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number, arc = 24) => Promise.race([flyTo(from, to, { duration: duration * pace(), arc }), wait(duration + 220)])
/** 牌从牌堆飞到自己的位置上，落地时才是原来的大小 */
function arrive(el: Element | null, delay = 0, flip = false) {
  const deck = find('[data-deck]')
  if (!el || !deck || reducedMotion() || document.hidden) return
  const a = deck.getBoundingClientRect(), b = el.getBoundingClientRect()
  if (!a.width || !b.width) return
  const from = `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px)`
  el.animate([{ transform: `${from} scale(${a.width / b.width}) rotate(-14deg)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, ...(flip ? [{ transform: 'translate(0, -6px) rotateY(88deg)', offset: 0.6 }] : []), { transform: 'none' }], { duration: (flip ? 460 : 300) * pace(), delay: delay * pace(), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
}
function edit(change: (s: HoldemState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as HoldemState; change(s); shown.value = s }

function push(events: GameEvent[], state: HoldemState) { queue.push({ events, state }); if (!animating.value) void run() }
props.session.onEvents((events, state) => push(events, state))
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

const calm = () => { news.value = ''; award.value = null }
// 演出被跳过时也要清掉上一手的盖牌标记
watch(() => shown.value.hand, () => { mucked.value = [] })
async function run() {
  animating.value = true
  while (queue.length && on) {
    const { events, state } = queue.shift()!
    // 页面在后台或积压太多：不演了，直接到最新
    if (!document.hidden && queue.length < 4) {
      try { for (const e of events) { await perform(e, state); if (!on) return; if (document.hidden) break } } catch (error) { console.warn('[holdem] 演出中断，直接显示结果', error) }
    }
    calm()
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}
/** 开局时按当前局面补出发牌和下盲注的事件 */
function opening(s: HoldemState): GameEvent[] {
  return [
    { type: 'hand', hand: s.hand, order: around(s, s.button).filter((i) => s.players[i]!.dealt), small: s.small, big: s.big, raised: false },
    { type: 'blind', seat: s.sb, amount: s.players[s.sb]!.put, big: false }, { type: 'blind', seat: s.bb, amount: s.players[s.bb]!.put, big: true },
  ]
}
function float(seat: Seat, amount: number) {
  const id = ++serial
  floats.value = [...floats.value, { id, seat, amount }]
  later(() => { floats.value = floats.value.filter((f) => f.id !== id) }, 1150)
}
function flash(text: string, note: string, hot: boolean) {
  const key = ++serial
  splash.value = { key, text, note, hot }
  later(() => { if (splash.value?.key === key) splash.value = null }, 1500)
}
/** 筹码从名牌推到面前 */
async function stake(seat: Seat, amount: number) {
  edit((s) => { const p = s.players[seat]!; p.stack -= amount; p.bet += amount; p.put += amount; s.high = Math.max(s.high, p.bet) })
  await nextTick()
  const pile = pileOf(seat), from = find(`[data-plate="${seat}"]`)
  if (pile && from && !reducedMotion() && !document.hidden) {
    const a = from.getBoundingClientRect(), b = pile.getBoundingClientRect()
    // 用独立的 translate / scale，不动它自己定位用的 transform
    pile.animate([{ translate: `${a.left + a.width / 2 - b.left - b.width / 2}px ${a.top + a.height / 2 - b.top - b.height / 2}px`, scale: '.6', opacity: 0 }, { opacity: 1, offset: 0.3 }, { translate: '0 0', scale: '1' }], { duration: 280 * pace(), easing: 'cubic-bezier(.22,1,.36,1)' })
  }
}
/** 某人面前的筹码堆：自己的在两种布局里位置不同，取看得见的那个 */
const pileOf = (seat: Seat) => [...root.value?.querySelectorAll(`[data-bet="${seat}"]`) ?? []].find((el) => el.getBoundingClientRect().width > 0) ?? null
const cardsOf = (seat: Seat) => find(seat === me.value ? '.hole' : `[data-held="${seat}"]`)

async function perform(e: GameEvent, final: HoldemState) {
  const mine = seated.value && e.seat === props.session.mySeat
  // 要亮牌、分池了，河牌不能还盖着
  if (['show', 'muck', 'win', 'hand'].includes(e.type)) uncover()
  switch (e.type) {
    case 'hand': {
      calm()
      splash.value = null
      // 盲注一下就全下时，final 可能已经打完：只取开局时的样子，亮牌留给后面的事件
      shown.value = {
        ...final, phase: 'bet', turn: -1, street: 0, board: [], high: 0, log: [], dueAt: null, recap: null, ready: final.ready.map(() => false),
        players: final.players.map((p, i): Player => ({ ...p, stack: p.from, bet: 0, put: 0, folded: false, acted: false, shown: false, out: !p.dealt, cards: i === props.session.mySeat ? p.cards : [] })),
      }
      if (e.raised) { flash(`盲注 ${e.small} / ${e.big}`, '盲注翻倍了', false); play('notify') }
      await nextTick()
      const beat = Math.max(45, 90 - e.order.length * 5)
      for (let round = 0, i = 0; round < 2; round++) for (const seat of e.order as Seat[]) arrive(cardsOf(seat)?.children[round] ?? null, i++ * beat)
      for (let i = 0; i < e.order.length * 2; i += 2) { play('card'); await wait(beat * 2) }
      await wait(240)
      break
    }
    case 'blind': play('ceramic', e.big ? 1 : 0); await stake(e.seat, e.amount); await wait(200); break
    case 'act': await move(e as GameEvent & Move, mine); break
    case 'collect': {
      const pot = find('[data-pot]')
      await Promise.all((e.bets as number[]).map((bet, seat) => (bet ? fly(pileOf(seat)?.querySelector('svg') ?? null, pot, 320) : null)))
      play('ceramic', 2)
      edit((s) => { for (const p of s.players) { p.bet = 0; p.acted = false } s.high = 0 })
      await wait(140)
      break
    }
    case 'refund':
      edit((s) => { const p = s.players[e.seat]!; p.stack += e.amount; p.put -= e.amount; p.bet -= e.amount })
      news.value = `${e.amount} 没人跟，退回给${nameOf(e.seat)}`
      play('slide')
      await wait(420)
      break
    case 'street': {
      const tense = shown.value.players.filter((p) => live(p) && p.stack > 0).length < 2
      news.value = tense ? '没有下注了，把公共牌发完' : ''
      edit((s) => { s.street = e.street; s.bettor = null })
      await wait(tense ? 620 : 160)
      const from = shown.value.board.length
      if (e.street === 3 && live(shown.value.players[me.value]!)) cover()
      edit((s) => { s.board.push(...(e.cards as string[])) })
      await nextTick()
      for (let i = 0; i < e.cards.length; i++) { arrive(find(`[data-board="${from + i}"] .pc`), i * 130, !sealed.value); later(() => play('card'), i * 130 * pace()) }
      await wait(e.cards.length * 130 + (tense ? 760 : 460))
      if (tense && sealed.value) await squeeze()
      break
    }
    case 'show':
      edit((s) => { const p = s.players[e.seat]!; p.cards = e.cards; p.shown = true })
      news.value = e.how === 'free' ? `${nameOf(e.seat)}亮出底牌` : e.how === 'bounty' ? `${nameOf(e.seat)}亮出 7 和 2` : e.name ? `${nameOf(e.seat)}亮牌：${e.name}` : `${nameOf(e.seat)}亮牌`
      await nextTick()
      if (e.seat !== props.session.mySeat && !reducedMotion() && !document.hidden) for (const el of cardsOf(e.seat)?.children ?? []) el.animate([{ transform: 'rotateY(90deg) scale(1.150)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.34,1.56,.64,1)' })
      play('card')
      await wait(e.how === 'showdown' ? 620 : 420)
      break
    case 'muck':
      mucked.value = [...mucked.value, e.seat]
      news.value = `${nameOf(e.seat)}比不过，盖牌`
      play('slide')
      await wait(360)
      break
    case 'win': await payout(e); break
    case 'bounty': await reward(e); break
    case 'bust':
      edit((s) => { s.players[e.seat]!.out = true })
      news.value = `${nameOf(e.seat)}筹码输光，出局`
      play('error')
      await wait(620)
      break
  }
}
/** 一次下注决定 */
async function move(e: GameEvent & Move, mine: boolean) {
  const { seat } = e, { type: _, ...record } = e
  edit((s) => { s.turn = seat; s.dueAt = null; s.log.push(record as Move) })
  if (mine) vibrate(10)
  if (e.kind === 'fold') {
    play('slide')
    if (e.late) news.value = `${nameOf(seat)}超时，自动弃牌`
    await fly(cardsOf(seat)?.firstElementChild ?? null, find('[data-deck]'), 260)
    edit((s) => { s.players[seat]!.folded = true })
  } else if (e.kind === 'check') {
    play('wood')
    if (e.late) news.value = `${nameOf(seat)}超时，自动过牌`
  } else {
    if (e.allin) {
      play('stamp')
      flash('全下', `${nameOf(seat)}推入 ${e.paid}`, true)
      if (!reducedMotion() && !document.hidden) find('.table')?.animate([0, -5, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320, easing: 'ease-out' })
      if (seated.value) vibrate([15, 40, 15])
    } else play('ceramic', e.kind === 'call' ? 0 : 3)
    await stake(seat, e.paid)
    if (e.allin) await wait(560)
  }
  await wait(320)
}
/** 编号用汉字，免得和后面的数额连成一个数 */
const poolName = (i: number) => (i ? `边池${'一二三四五六七'[i - 1]}` : '主池')
/** 分一个池：筹码飞向赢家并飘字 */
async function payout(e: GameEvent) {
  const winners = e.winners as Seat[], label = e.pots > 1 ? poolName(e.pot) : '底池', who = winners.map(nameOf).join('、')
  const best = e.how === 'showdown' && shown.value.players[winners[0]!]!.cards.length ? handOf(shown.value, winners[0]!) : null
  award.value = { pot: e.pot, winners, paid: award.value?.paid ?? 0 }
  news.value = `${who}${winners.length > 1 ? '平分' : '赢得'}${label} ${e.amount}${best ? `，${best.name}` : ''}`
  await wait(e.how === 'showdown' ? 620 : 200)
  const lucky = seated.value && winners.includes(props.session.mySeat!)
  play(lucky ? 'success' : 'coin')
  if (lucky) vibrate([12, 30, 12])
  await Promise.all(winners.flatMap((seat) => [0, 1, 2].map(async (i) => { await wait(i * 70); await fly(find('[data-pot] svg'), find(`[data-plate="${seat}"]`), 460, 50) })))
  award.value = { pot: e.pot - 1, winners, paid: award.value.paid + e.amount }
  edit((s) => { winners.forEach((seat, i) => { s.players[seat]!.stack += e.gains[i] }) })
  winners.forEach((seat, i) => float(seat, e.gains[i]))
  await wait(e.how === 'showdown' ? 900 : 520)
}

/** 72 赏金：每个人面前飞出一枚筹码给赢家 */
async function reward(e: GameEvent) {
  const { seat, total, big } = e as unknown as { seat: Seat; total: number; big: number }, paid = e.paid as number[], mine = seated.value && seat === props.session.mySeat
  news.value = `72 赏金：每人赔${nameOf(seat)} ${big}，共 ${total}`
  flash('72 赏金', `${nameOf(seat)}多收 ${total}`, true)
  play('sparkle', 3)
  if (mine) vibrate([12, 30, 12])
  await wait(420)
  edit((s) => { paid.forEach((n, i) => { s.players[i]!.stack -= n }) })
  paid.forEach((n, i) => { if (n) float(i, -n) })
  await Promise.all(paid.map((n, i) => (n ? fly(find(`[data-plate="${i}"]`), find(`[data-plate="${seat}"]`), 520, 50) : null)))
  play(mine ? 'success' : 'coin')
  edit((s) => { s.players[seat]!.stack += total })
  float(seat, total)
  await wait(620)
}

// ---------------- 桌面 ----------------
const rivals = computed(() => Array.from({ length: shown.value.players.length - 1 }, (_, i) => (me.value + 1 + i) % shown.value.players.length))
const places = computed(() => rivals.value.map((_, i) => placeOf(i, rivals.value.length)))
const resting = computed(() => shown.value.phase !== 'bet')
/** 摊牌后正在展示谁的牌：分池时是这个池的赢家，之后是主池赢家 */
const star = computed<Seat | null>(() => {
  const s = shown.value, seat = award.value ? award.value.winners[0] : s.recap?.how === 'showdown' ? s.recap.pots[0]?.winners[0] : undefined
  return seat !== undefined && s.board.length === 5 && s.players[seat]?.shown ? seat : null
})
/** 河牌还盖着时，牌型只按前四张算，不提前说 */
const mineBest = computed(() => { const s = sealed.value ? { ...shown.value, board: shown.value.board.slice(0, 4) } : shown.value, p = s.players[me.value]!; return p.cards.length && !p.folded ? handOf(s, me.value) : null })
/** 组成当前最佳牌型的那几张：打牌时是我的，摊牌时是赢家的 */
const glow = computed(() => new Set(star.value !== null ? bestOf([...shown.value.players[star.value]!.cards, ...shown.value.board])!.cards : shown.value.board.length >= 3 && !resting.value ? mineBest.value?.cards ?? [] : []))
const judging = computed(() => star.value !== null)
const winners = computed(() => award.value?.winners ?? (resting.value ? shown.value.players.flatMap((_, i) => (shown.value.recap?.won[i] ? [i] : [])) : []))
const pot = computed(() => (resting.value ? 0 : totalPot(shown.value) - (award.value?.paid ?? 0)))
/** 收拢后的主池与边池；只有一个池时不用分开写 */
const pools = computed(() => {
  if (resting.value) return []
  const list = potsOf(shown.value).filter((p) => p.amount).map((p, i) => ({ label: poolName(i), amount: p.amount, seats: p.seats }))
  const paying = award.value?.pot ?? -1, rows = (award.value ? list.slice(0, paying + 1) : list).map((p, i) => ({ ...p, now: i === paying }))
  if (list.length < 2) return []
  return rows
})
/** 手机竖屏放不下一排边池：并成「边池共」，点一下看明细 */
const brief = computed(() => {
  const [main, ...sides] = pools.value
  return main ? [main, ...(sides.length ? [{ label: sides.length > 1 ? '边池共' : '边池', amount: sides.reduce((a, p) => a + p.amount, 0), now: sides.some((p) => p.now) }] : [])] : []
})
const poolTip = computed(() => `主池与边池|${pools.value.map((p) => `${p.label} ${p.amount}：${p.seats.map(nameOf).join('、')}`).join('；')}`)
const tense = computed(() => !resting.value && shown.value.players.some((p) => live(p) && !p.stack))
const levelTip = computed(() => {
  const s = shown.value, left = LEVEL_HANDS - ((s.hand - 1) % LEVEL_HANDS), up = blindsOf(s.options, s.hand + left, s.players.reduce((a, p) => a + p.stack + p.put, 0))
  return `盲注 ${s.small} / ${s.big}|${s.options.rising && up.small > s.small ? `再过 ${left} 手涨到 ${up.small} / ${up.big}` : '整场不再上涨'}${s.options.bounty ? `；拿 7 和 2 独赢，其他人每人赔 ${s.big}` : ''}`
})

const TEXT: Record<Move['kind'], string> = { fold: '弃牌', check: '过牌', call: '跟注', bet: '下注', raise: '加注' }
const textOf = (m: Move) => (m.allin ? '全下' : TEXT[m.kind])
function tagOf(seat: Seat) {
  const s = shown.value, p = s.players[seat]!
  if (p.out) return { text: '出局', tone: 'gone' as const }
  if (winners.value.includes(seat)) return { text: star.value !== null && p.shown && !p.folded ? shortName(handOf(s, seat)!.score) : '赢', tone: 'win' as const }
  if (p.folded) return { text: '弃牌', tone: 'gone' as const }
  if (mucked.value.includes(seat) || (resting.value && s.recap?.how === 'showdown' && live(p) && !p.shown)) return { text: '盖牌', tone: 'gone' as const }
  if (judging.value && p.shown) return { text: shortName(handOf(s, seat)!.score), tone: 'calm' as const }
  if (live(p) && !p.stack && !resting.value) return { text: '全下', tone: 'hot' as const }
  if (resting.value) return null
  const last = [...s.log].reverse().find((m) => m.seat === seat && m.street === s.street)
  if (!last || (s.turn === seat && !animating.value)) return null
  return { text: textOf(last), tone: last.kind === 'call' ? ('call' as const) : last.kind === 'check' ? ('calm' as const) : ('bold' as const) }
}
const active = computed(() => (shown.value.phase === 'bet' && !props.session.result ? shown.value.turn : -1))
function clockOf(seat: Seat) {
  const s = shown.value, left = s.dueAt === null ? -1 : s.dueAt - now.value
  if (seat !== active.value || s.dueAt === null || left < -1500 || replaying.value) return null
  return { ratio: Math.min(1, Math.max(0, left / (s.options.clock * 1000))), // 借了 10 秒会超过原来的限时，不能还按限时封顶
    seconds: Math.min(s.options.clock + (s.bank ? 10 : 0), Math.max(0, Math.ceil(left / 1000))) }
}
const plate = (seat: Seat) => {
  const s = shown.value, p = s.players[seat]!
  const back = p.dealt && !p.folded && !mucked.value.includes(seat) && !(resting.value && s.recap?.how === 'showdown' && !p.shown)
  return {
    seat, name: nameOf(seat), stack: p.stack, bet: p.bet, folded: p.folded, out: p.out, active: active.value === seat, clock: clockOf(seat), tag: tagOf(seat),
    cards: p.cards.length ? p.cards : p.openCard ? [p.openCard, null] : back ? [null, null] : [], winner: winners.value.includes(seat), glow: glow.value, judging: judging.value, floats: floats.value.filter((f) => f.seat === seat),
    mark: p.out ? [] : [seat === s.button ? '庄' : '', seat === s.sb && s.sb !== s.button ? '小' : '', seat === s.bb ? '大' : ''].filter(Boolean),
  }
}
const hole = computed(() => plate(me.value))

// ---------------- 我的操作 ----------------
const turn = computed(() => seated.value && !replaying.value && props.session.isMyTurn && !props.session.result)
const acting = computed(() => turn.value && !animating.value && shown.value.phase === 'bet' && shown.value.turn === me.value)
const canGo = computed(() => turn.value && !animating.value && shown.value.phase === 'rest')
const rule = computed(() => legal(shown.value, me.value))
const amount = ref(0)
/** 前面没人下注却点了弃牌：再点一次才真的弃 */
const sure = ref(false)
// 每次轮到我，加注条都从最小加注开始
watch(() => `${shown.value.hand}-${shown.value.log.length}-${acting.value}`, () => { sure.value = false; if (acting.value) amount.value = rule.value.min }, { immediate: true })
const quick = computed(() => {
  const s = shown.value, { owe, target, min, max } = rule.value, base = totalPot(s) + owe
  const part = (f: number) => Math.round((target + base * f) / s.small) * s.small
  return [{ label: '最小', value: min }, { label: '半池', value: part(0.5) }, { label: '满池', value: part(1) }, { label: '全下', value: max }]
})
const confirm = computed(() => (amount.value >= rule.value.max ? '全下 {n}' : shown.value.high ? '加注到 {n}' : '下注 {n}'))
const callText = computed(() => { const { owe } = rule.value; return !owe ? '过牌' : owe === shown.value.players[me.value]!.stack ? `跟注全下 ${owe}` : `跟注 ${owe}` })
const odds = computed(() => {
  const { owe } = rule.value
  if (!owe) return null
  const prize = prizeOf(shown.value, me.value), ratio = (prize - owe) / owe
  return { prize, ratio: ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10, need: needOf(shown.value, me.value) }
})
function send(action: HoldemAction) { if (!acting.value || props.session.busy) return; uncover(); props.session.dispatch(action) }
function fold() { uncover(); if (!rule.value.owe && !sure.value) { sure.value = true; play('error'); return } send({ type: 'fold' }) }
const follow = () => send({ type: rule.value.owe ? 'call' : 'check' })
const bid = (to: number) => send(to >= rule.value.max ? { type: 'allin' } : { type: 'raise', to })

/** 第一行：现在该做什么 */
const say = computed(() => {
  const s = shown.value, p = s.players[me.value]!
  if (news.value) return news.value
  if (s.phase === 'over') return `整场结束，${outcome.value}`
  if (acting.value) {
    if (sure.value) return '现在过牌不花积分，确定要弃牌就再点一次'
    if (!rule.value.owe) return s.high && !s.street ? '没有人加注：过牌看翻牌，或者再加一点' : '前面没人下注：过牌，或者主动下注'
    const by = s.bettor
    return by === null || by === me.value ? `跟上大盲要 ${rule.value.owe}` : `${nameOf(by)}${s.players[by]!.stack ? '加到' : '全下，共'} ${s.high}，跟注要 ${rule.value.owe}`
  }
  if (s.phase === 'rest') return outcome.value
  const who = s.turn >= 0 ? nameOf(s.turn) : ''
  if (!seated.value || replaying.value) return who ? `${STREETS[s.street]}，等${who}行动` : STREETS[s.street]!
  if (s.turn === me.value) return animating.value ? '看完这一步就轮到你' : '正在等待确认…'
  if (!who) return '正在发牌…'
  return p.out ? `你已出局，正在观战，等${who}行动` : p.folded ? `你已弃牌，等${who}行动` : !p.stack ? `你已全下，等${who}行动` : `等${who}行动`
})
/** 这一手的结果 */
const outcome = computed(() => {
  const s = shown.value, r = s.recap
  if (!r) return ''
  const main = r.pots[0]!
  return `${main.winners.map(nameOf).join('、')}${main.winners.length > 1 ? '平分' : '赢得'} ${main.amount}${r.names[main.winners[0]!] ? `，${r.names[main.winners[0]!]}` : '，其他人都弃牌'}`
})
const lines = computed(() => {
  const s = shown.value, r = s.recap
  if (!r) return []
  const sides = r.pots.slice(1).map((p, i) => `${poolName(i + 1)}：${p.winners.map(nameOf).join('、')}${p.winners.length > 1 ? '平分' : '赢得'} ${p.amount}${r.names[p.winners[0]!] ? `，${r.names[p.winners[0]!]}` : ''}`)
  const gain = r.net[me.value]!, own = seated.value && s.players[me.value]!.dealt ? [gain > 0 ? `你这一手赢了 ${gain}` : gain < 0 ? `你这一手输了 ${-gain}` : '你这一手不输不赢'] : []
  // 牌型说法一样却分出了胜负：差在单张上，说清楚
  const top = r.pots[0]!, best = r.names[top.winners[0]!], close = best ? top.seats.filter((i) => !top.winners.includes(i) && r.names[i] === best) : []
  const { bounty } = r, prize = bounty ? [`72 赏金：每人赔${nameOf(bounty.seat)}一个大盲，共 ${bounty.paid.reduce((a, b) => a + b, 0)}`] : []
  return [...own, ...prize, ...(close.length ? [`${close.map(nameOf).join('、')}也是${best}，剩下的单张小一点`] : []), ...sides, ...(r.busted.length ? [`${r.busted.map(nameOf).join('、')}出局`] : [])]
})
const others = computed(() => waitingFor(shown.value).filter((i) => i !== props.session.mySeat))
const restLeft = computed(() => Math.max(0, Math.ceil((shown.value.restUntil - now.value) / 1000)))
const canShow = computed(() => seated.value && !replaying.value && !props.session.result && !animating.value && shown.value.phase === 'rest' && shown.value.players[me.value]!.cards.length > 0 && !shown.value.players[me.value]!.shown)
/** 最近的行动，新的在前 */
const feed = computed(() => shown.value.log.map((m, i) => ({ key: `${shown.value.hand}-${i}`, seat: m.seat, street: STREETS[m.street]!, text: `${m.late ? '超时，' : ''}${m.allin ? `全下 ${m.paid}` : m.kind === 'raise' ? `加注到 ${m.to}` : `${TEXT[m.kind]}${m.paid ? ` ${m.paid}` : ''}`}` })).reverse())
const ranks = ref(false)
/** 外壳的横幅会压住最上面的座位，往下让一点 */
const banner = computed(() => props.session.mode === 'online' && (!seated.value || !!props.session.players[me.value]?.autopilot))
const bestText = computed(() => {
  const p = shown.value.players[me.value]!
  if (p.out) return { title: '', text: '已出局，观战中' }
  if (p.folded) return { title: '', text: p.dealt ? '这一手已弃牌' : '' }
  if (sealed.value) return { title: '河牌盖着', text: '点一下翻开' }
  return mineBest.value ? { title: seated.value && !resting.value && bountyOf(shown.value, me.value) ? '独赢有赏金' : shown.value.board.length >= 3 ? '当前最佳牌型' : '你的起手牌', text: mineBest.value.name } : { title: '', text: '' }
})
</script>

<template>
  <div ref="root" class="hd" :class="{ 'under-banner': banner, 'in-replay': replaying, flanked: rivals.length > 2 }">
    <div class="frame">
      <section class="table" :class="{ tense }">
        <span class="oval" aria-hidden="true" />
        <div class="circle">
          <div class="mid" data-tour="step-2">
            <div class="pot">
              <span class="deck" data-deck data-tip="牌堆|每轮翻公共牌前先烧掉一张，谁都看不到"><Face :card="null" /></span>
              <span class="total num" data-pot :class="{ empty: !pot }"><Chips :amount="Math.max(1, pot)" /><small>底池</small><RollingNumber :value="pot" /></span>
              <span v-if="pools.length" class="pools full"><i v-for="p in pools" :key="p.label" class="num" :class="{ paying: p.now }" :data-tip="`${p.label} ${p.amount}|${p.seats.map(nameOf).join('、')}在争这一池`">{{ p.label }} {{ p.amount }}</i></span>
              <span v-if="brief.length" class="pools brief" :data-tip="poolTip" data-tip-tap><i v-for="p in brief" :key="p.label" class="num" :class="{ paying: p.now }">{{ p.label }} {{ p.amount }}</i></span>
            </div>
            <div class="board" aria-label="公共牌"><span v-for="i in 5" :key="i" class="cell" :data-board="i - 1"><PeelCard v-if="shown.board[i - 1]" :state="i === 5 ? peel : 'none'" label="河牌" @open="uncover"><Face :card="shown.board[i - 1]" :best="glow.has(shown.board[i - 1]!)" :faded="judging && !glow.has(shown.board[i - 1]!)" /><template #back><Face :card="null" /></template></PeelCard></span></div>
            <p class="level"><span>第 {{ shown.hand }}{{ shown.options.hands ? ` / ${shown.options.hands}` : '' }} 手</span><span :data-tip="levelTip">盲注 {{ shown.small }} / {{ shown.big }}<i> 积分</i></span></p>
          </div>
          <SeatPlate v-for="(seat, i) in rivals" :key="seat" v-anchor.main="session.players[seat]?.id" class="spot" :style="places[i]" v-bind="plate(seat)" />
          <span v-show="hole.bet" class="mybet num" :data-bet="me"><Chips :amount="hole.bet || 1" /><RollingNumber :value="hole.bet" /></span>
          <div v-if="splash" :key="splash.key" class="splash" :class="{ hot: splash.hot }" aria-hidden="true"><b>{{ splash.text }}</b><small>{{ splash.note }}</small></div>
        </div>
        <div class="self" data-tour="step-1">
          <SeatPlate v-anchor.main="session.players[me]?.id" v-bind="hole" own />
          <span class="hole" :class="{ folded: hole.folded }"><Face v-for="(c, i) in hole.cards" :key="i" :card="c" lift :best="!!c && glow.has(c)" :faded="hole.folded || (judging && !!c && !glow.has(c))" /></span>
          <p class="verdict" aria-live="polite"><template v-if="bestText.text"><small v-if="bestText.title">{{ bestText.title }}</small><b>{{ bestText.text }}</b></template></p>
        </div>
      </section>

      <section class="dock" :class="{ turn: acting || canGo }" data-tour="step-3">
        <div class="line"><p aria-live="polite"><b><template v-if="shown.options.xOpenEvery">{{ shown.hand % shown.options.xOpenEvery === 0 ? '半明局' : '距半明' + (shown.options.xOpenEvery - shown.hand % shown.options.xOpenEvery) + '手' }} · </template>{{ say }}</b><small v-if="acting && odds">跟注后底池 {{ odds.prize }}，赔率 {{ odds.ratio }} : 1，胜率 {{ odds.need }}% 保本</small><small v-if="pools.length" class="extra sums" :class="{ tight: acting }">{{ pools.map((p) => `${p.label} ${p.amount}`).join('，') }}</small><small v-else-if="!acting" class="extra">第 {{ shown.hand }}{{ shown.options.hands ? ` / ${shown.options.hands}` : '' }} 手，盲注 {{ shown.small }} / {{ shown.big }} 积分</small></p>
          <UiButton v-if="acting && shown.bank" size="sm" :disabled="session.busy || !shown.bank.left[me] || shown.bank.debt[me] || shown.bank.repaying" @click="send({ type: 'borrow' })">{{ shown.bank.repaying ? '还时 −10秒' : shown.bank.debt[me] ? '下次 −10秒' : '借10秒 ×' + shown.bank.left[me] }}</UiButton>
          <button type="button" class="book-button" :aria-expanded="ranks" @click="ranks = !ranks"><ListOrdered :size="17" />牌型</button></div>
        <div v-if="acting" class="controls">
          <UiButton class="fold" data-act="fold" :variant="sure ? 'danger' : 'secondary'" :disabled="session.busy" @click="fold">{{ sure ? '确定弃牌' : '弃牌' }}</UiButton>
          <UiButton class="call" data-act="call" :disabled="session.busy" @click="follow">{{ callText }}</UiButton>
          <BidBar v-model="amount" class="raise" data-raise :min="rule.min" :max="rule.max" :step="shown.small" :quick="quick" :confirm="confirm" :disabled="session.busy" :blocked="rule.why || undefined" @bid="bid" />
        </div>
        <div v-else-if="shown.phase !== 'bet' && !animating" class="after">
          <ul><li v-for="t in lines" :key="t">{{ t }}</li></ul>
          <div v-if="!replaying && shown.phase === 'rest'" class="acts">
            <UiButton v-if="canShow" data-show @click="session.dispatch({ type: 'show' })"><Eye :size="16" />亮牌</UiButton>
            <UiButton v-if="canGo" data-go variant="primary" :disabled="session.busy" @click="session.dispatch({ type: 'ready' })">下一手<span class="num">{{ restLeft }}</span><ArrowRight :size="16" /></UiButton>
            <span v-else class="soon">{{ others.length && seated && !shown.players[me]!.out ? `等${others.map(nameOf).join('、')}，` : '' }}{{ lonely ? '马上' : `${restLeft} 秒后` }}发下一手</span>
          </div>
        </div>
        <ol v-else class="feed" aria-label="这一手的行动"><li v-for="f in feed" :key="f.key"><i>{{ f.street }}</i><b>{{ nameOf(f.seat) }}</b><span>{{ f.text }}</span></li><li v-if="!feed.length" class="quiet">这一手刚开始，还没有人行动</li></ol>
      </section>
    </div>
    <Ranks v-if="ranks" :current="mineBest ? rowOf(mineBest.score) : null" @close="ranks = false" />
  </div>
</template>

<style scoped>
.hd { position: relative; height: 100%; overflow: hidden; container: hd / size; --felt-1: #4a9470; --felt-2: #2d7353; --felt-3: #235c41; --rim: #d29a57; --rim-2: #a8743c; --rim-line: #211b16; }
:global([data-theme='dark'] .hd) { --felt-1: #33674f; --felt-2: #22503b; --felt-3: #173a2a; --rim: #6b4a2c; --rim-2: #4a321d; --rim-line: #120c07; }
.frame { display: grid; grid-template: minmax(0, 1fr) auto / minmax(0, 1fr); gap: 10px; height: 100%; padding: 10px 18px max(14px, env(safe-area-inset-bottom)); }
.under-banner .frame { padding-top: 46px; }

/* 桌子 */
.table { --w: clamp(116px, 14.500cqw, 164px); --h: 58px; --mini: clamp(30px, 3.600cqw, 38px); --board: clamp(46px, 7.400cqw, 80px); --hole: clamp(56px, 8.600cqw, 88px); position: relative; display: grid; grid-template-rows: minmax(0, 1fr) auto; min-height: 0; }
.oval { position: absolute; inset: 24px 4% 34px; border: 13px solid var(--rim); border-radius: 50% / 50%; border-color: var(--rim) var(--rim-2) var(--rim-2) var(--rim); background: radial-gradient(circle, #fffdf712 .8px, transparent 1.4px) 0 0 / 5px 5px, radial-gradient(70% 62% at 50% 42%, var(--felt-1), var(--felt-2) 62%, var(--felt-3)); background-origin: border-box; --rim-shadow: 0 0 0 1.5px var(--rim-line), 0 6px 0 1px #6b4727, 0 18px 26px -14px #211b168c; box-shadow: inset 0 0 0 1.5px var(--rim-line), inset 0 6px 22px #211b1666, var(--rim-shadow); transition: box-shadow .4s; }
.oval::after { content: ''; position: absolute; inset: 7%; border: 1.500px dashed #f6d3658c; border-radius: inherit; }
.tense .oval { box-shadow: inset 0 0 0 1.5px var(--rim-line), inset 0 0 0 4px #f6d36580, inset 0 0 80px #a63218a6, var(--rim-shadow); }
.circle { position: relative; min-height: 0; }
.spot { --x: var(--wide-x); --y: var(--wide-y); --bl: var(--wide-l); --bt: var(--wide-t); --bm: var(--wide-m); --dir: var(--wide-d); --tag-l: var(--wide-tl); --tag-r: var(--wide-tr); --mark-l: var(--wide-ml); --mark-r: var(--wide-mr); position: absolute; left: var(--x); top: var(--y); transform: translate(-50%, -50%); }
.mid { position: absolute; left: 50%; top: 56%; transform: translate(-50%, -50%); }
.board { display: flex; gap: clamp(4px, .800cqw, 9px); }
.cell { width: var(--board); aspect-ratio: 5 / 7; border: 1.500px dashed #fffdf766; border-radius: 9% / 6.500%; perspective: 500px; } .cell:has(.poker-face) { border-color: transparent; } .cell > * { width: calc(100% + 3px); margin: -1.500px; }
.pot { position: absolute; left: 50%; bottom: calc(100% + 10px); display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 10px; width: max-content; max-width: 46cqw; transform: translateX(-50%); }
.deck { flex: none; width: 21px; transform: rotate(-7deg); }
.total { display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 14px 0 9px; border-radius: 15px; background: #211b16d9; color: var(--ivory); font-size: 18px; font-weight: 750; } .total small { color: #fffdf7cc; font-size: 12px; font-weight: 500; } .total :deep(.chip-pile) { font-size: 14px; } .empty { visibility: hidden; }
.pools { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 6px; flex-basis: 100%; } .pools i { padding: 0 8px; border-radius: 9px; background: #fffdf72e; color: var(--ivory); font-size: 11.500px; font-style: normal; font-weight: 600; line-height: 19px; } .brief { display: none; } .pools .paying { background: var(--gold); color: var(--ink); }
.level i { font-style: normal; }
.level { width: max-content; position: absolute; left: 50%; top: calc(100% + 9px); display: flex; gap: 12px; color: #fffdf7e0; font-size: 12.500px; line-height: 18px; white-space: nowrap; transform: translateX(-50%); }
.mybet { width: max-content; border: 1px solid #fffdf733; position: absolute; left: 50%; bottom: 8px; display: inline-flex; align-items: center; gap: 5px; height: 25px; padding: 0 11px 0 6px; border-radius: 13px; background: #211b16e6; color: var(--ivory); font-size: 14.500px; font-weight: 700; transform: translateX(-50%); } .mybet :deep(.chip-pile) { font-size: 12px; }
.splash { position: absolute; z-index: 8; left: 50%; top: 50%; display: grid; justify-items: center; padding: 10px 34px 12px; border: 1.5px solid var(--ink); border-radius: 18px; background: #362d26f2; color: var(--ivory); pointer-events: none; transform: translate(-50%, -50%); box-shadow: 0 4px 0 var(--ink), 0 18px 30px -12px #211b16a6; } .splash b { font-size: 30px; line-height: 1.250; letter-spacing: .080em; } .splash small { color: #fffdf7d9; font-size: 13px; white-space: nowrap; }
.splash.hot { background: linear-gradient(135deg, #c03a1df5, #a86a10f5); }

/* 我的位置 */
.self { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 18px; } .self > .seat { justify-self: end; width: clamp(126px, 100%, 176px); }
.hole { display: flex; gap: 7px; min-width: calc(var(--hole) * 2 + 7px); min-height: calc(var(--hole) * 1.400); } .hole > * { flex: none; width: var(--hole); }
.verdict { display: grid; justify-self: start; gap: 1px; min-width: 0; max-width: 190px; padding: 8px 14px; border-radius: 13px; background: #211b16db; color: var(--ivory); } .verdict:empty { visibility: hidden; } .verdict small { color: #fffdf7cc; font-size: 11.500px; line-height: 1.400; } .verdict b { font-size: 15.500px; font-weight: 700; line-height: 1.400; }

/* 操作区：不管轮到谁高度都一样，桌子不会跳 */
.dock { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; padding: 9px 16px 11px; border: 1.5px solid var(--border-strong); border-radius: 18px; background: var(--surface); box-shadow: var(--shadow-1); transition: border-color .2s; } .turn { border-color: var(--accent-border); }
.line { display: flex; align-items: center; gap: 12px; min-height: 40px; } .line p { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 14px; } .line b { color: var(--text-h); font-size: 15px; font-weight: 650; line-height: 1.450; } .line small { font-size: 13px; line-height: 1.450; }
.extra { display: none; }
.book-button { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 13px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface); color: var(--text-h); font-size: 13px; box-shadow: 0 2px 0 var(--edge-3d); } .book-button:hover { background: var(--surface-2); } .book-button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.controls, .after, .feed { height: 46px; }
.controls { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
.controls :deep(.bid-bar) { flex: 1; flex-wrap: nowrap; justify-content: flex-end; gap: 14px; }
.controls :deep(.chips) { flex-wrap: nowrap; } .controls :deep(.chips .chip) { min-height: 40px; padding: 0 13px; } .controls :deep(.amount) { flex: 0 1 330px; min-width: 0; } .controls :deep(.amount input) { flex: 1; width: 60px; min-width: 0; }
.controls :deep(.blocked) { flex: 1; text-align: center; } .controls :deep(.ui-button) { padding-inline: 16px; }
.controls > .call { min-width: 104px; } .controls :deep(.acts .ui-button) { min-width: 118px; }
.after { display: flex; align-items: center; gap: 16px; } .after ul { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 0 18px; max-height: 100%; margin: 0; padding: 0; overflow-y: auto; list-style: none; font-size: 13.500px; line-height: 1.600; }
.acts { flex: none; display: flex; align-items: center; gap: 10px; } .soon { font-size: 13px; }
.feed { display: flex; align-items: center; gap: 8px; margin: 0; padding: 0; overflow: hidden; list-style: none; font-size: 13px; }
.feed li { flex: none; display: flex; align-items: baseline; gap: 7px; padding: 6px 12px; border-radius: 11px; background: var(--surface-2); white-space: nowrap; } .feed li:not(:first-child) { opacity: .78; } .feed i { color: var(--text); font-size: 11.500px; font-style: normal; } .feed b { color: var(--text-h); font-weight: 600; } .feed .quiet { background: none; padding-inline: 0; }

/* 复盘：底部被进度条占掉一截，操作区只留一行说明。类名不能和外壳的 replaying、banner 重名，外壳的样式会落到这个根节点上 */
.in-replay .controls, .in-replay .after, .in-replay .feed { display: none; }

@media (prefers-reduced-motion: no-preference) {
  .splash { animation: splash 1.450s var(--ease-out) both; } .tense .oval { animation: tension 1.200s ease-in-out infinite alternate; }
  .controls, .after { animation: rise .26s var(--ease-out) backwards; } .feed li:first-child { animation: rise .26s var(--ease-out) backwards; }
}
@keyframes splash { 0% { opacity: 0; transform: translate(-50%, -50%) scale(.5); } 14% { opacity: 1; transform: translate(-50%, -50%) scale(1.080); } 24%, 78% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -62%) scale(.96); } }
@keyframes tension { to { box-shadow: inset 0 0 0 1.5px var(--rim-line), inset 0 0 0 4px #f6d365b3, inset 0 0 110px #a63218c7, var(--rim-shadow); } }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } }

/* 手机竖屏 */
@container hd (max-width: 599.98px) {
  .frame { gap: 6px; padding: 4px 8px max(8px, env(safe-area-inset-bottom)); }
  .table { --w: 98px; --h: 46px; --mini: 25px; --board: clamp(36px, 11.200cqw, 50px); --hole: clamp(46px, 14.800cqw, 66px); }
  .oval { inset: 18px 20px 26px; border-width: 10px; border-radius: 46% / 32%; }
  .spot { --x: var(--tall-x); --y: var(--tall-y); --bl: var(--tall-l); --bt: var(--tall-t); --bm: var(--tall-m); --dir: var(--tall-d); --tag-l: var(--tall-tl); --tag-r: var(--tall-tr); --mark-l: var(--tall-ml); --mark-r: var(--tall-mr); }
  .spot :deep(.plate) { gap: 5px; padding: 5px 6px 5px 5px; } .spot :deep(.stack) { font-size: 14px; }
  .mid { top: 62%; } .board { gap: 4px; } .pot { bottom: calc(100% + 5px); max-width: 164px; gap: 3px 7px; } .total { height: 25px; font-size: 15.500px; } .deck { width: 17px; } .level { top: calc(100% + 5px); gap: 9px; font-size: 11.500px; } .level i { display: none; }
  .full { display: none; } .brief { display: flex; flex-wrap: nowrap; } .brief i { padding: 0 7px; font-size: 11px; line-height: 18px; white-space: nowrap; } .sums:not(.tight) { display: inline; }
  .mybet { bottom: 4px; }
  .self { gap: 9px; } .self > .seat { width: 100%; } .verdict { padding: 6px 10px; } .verdict b { font-size: 13.500px; } .verdict small { font-size: 11px; }
  .dock { gap: 7px; padding: 6px 10px 9px; border-radius: 16px; }
  .line { min-height: 42px; gap: 8px; } .line b { font-size: 14px; line-height: 1.350; } .line small { font-size: 11.500px; line-height: 1.400; } .book-button { padding: 0 10px; gap: 4px; }
  .controls, .after, .feed { height: 139px; }
  .controls { display: grid; grid-template: 'chips chips chips' 40px 'amount amount amount' 41px 'fold call acts' 46px / 1fr 1.150fr 1.500fr; gap: 6px 8px; }
  .controls :deep(.bid-bar) { display: contents; } .controls :deep(.chips) { grid-area: chips; display: grid; grid-auto-columns: 1fr; grid-auto-flow: column; gap: 7px; } .controls :deep(.chips .chip) { justify-content: center; padding: 0; }
  .controls :deep(.amount) { grid-area: amount; } .controls :deep(.blocked) { grid-area: chips / chips / amount / amount; align-self: center; } .controls :deep(.acts) { grid-area: acts; } .controls :deep(.acts .ui-button) { width: 100%; }
  .controls > .fold { grid-area: fold; } .controls > .call { grid-area: call; min-width: 0; } .controls :deep(.ui-button) { min-width: 0; min-height: 46px; padding-inline: 6px; }
  .after { flex-direction: column; align-items: stretch; gap: 8px; } .after ul { display: block; } .after .acts { justify-content: center; } .after .acts > .ui-button { flex: 1; }
  .feed { flex-direction: column; align-items: stretch; gap: 5px; } .feed li { padding: 5px 12px; }
}
/* 手机横屏：操作区放到右边 */
@container hd (min-width: 520px) and (max-height: 479.98px) {
  .frame { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 262px; gap: 8px; padding: 4px 10px max(6px, env(safe-area-inset-bottom)); }
  .under-banner .frame { padding-top: 40px; }
  .table { --w: 88px; --h: 40px; --mini: 21px; --board: clamp(26px, calc(8cqw - 23px), 42px); --hole: 40px; }
  .oval { inset: 12px 12px 16px; border-width: 8px; border-radius: 44% / 50%; }
  .spot { --x: var(--flat-x); --y: var(--flat-y); --bl: var(--flat-l); --bt: var(--flat-t); --bm: var(--flat-m); --dir: var(--flat-d); --tag-l: var(--flat-tl); --tag-r: var(--flat-tr); --mark-l: var(--flat-ml); --mark-r: var(--flat-mr); }
  .spot :deep(.plate) { gap: 5px; padding: 2px 5px 2px 4px; } .spot :deep(.stack) { font-size: 14px; } .self :deep(.plate) { padding: 4px 11px; } .self :deep(.stack) { font-size: 18px; }
  .self :deep(.bet) { display: inline-flex; left: auto; right: 6px; top: 0; transform: translateY(-60%); }
  .mid { top: 57%; } .board { gap: 3px; } .pot { top: calc(100% + 4px); bottom: auto; flex-wrap: nowrap; max-width: none; gap: 6px; } .total { height: 22px; padding: 0 9px 0 6px; font-size: 14px; } .total :deep(.chip-pile) { font-size: 10px; } .deck { width: 14px; } .pools { display: none; }
  .level, .mybet { display: none; } .extra { display: inline; }
  .self { gap: 10px; } .self > .seat { width: 112px; } .verdict { max-width: 130px; padding: 4px 10px; } .verdict b { font-size: 12.500px; } .verdict small { font-size: 11px; }
  .dock { grid-template-rows: auto minmax(0, 1fr); gap: 5px; padding: 5px 9px 7px; border-radius: 15px; }
  .line { min-height: 40px; gap: 6px; } .line b { font-size: 13px; line-height: 1.350; } .line small { font-size: 11px; line-height: 1.350; } .book-button { padding: 0 8px; gap: 3px; font-size: 12px; }
  .controls, .after, .feed { height: auto; min-height: 0; }
  .controls { display: grid; grid-template: 'chips chips chips' 40px 'amount amount amount' 40px 'fold call acts' 42px / 1fr 1.250fr 1.450fr; align-content: end; gap: 5px 6px; }
  .controls :deep(.bid-bar) { display: contents; } .controls :deep(.chips) { grid-area: chips; display: grid; grid-auto-columns: 1fr; grid-auto-flow: column; gap: 5px; } .controls :deep(.chips .chip) { justify-content: center; padding: 0; font-size: 12.500px; }
  .controls :deep(.amount) { grid-area: amount; gap: 3px; } .controls :deep(.amount b) { min-width: 46px; font-size: 19px; } .controls :deep(.blocked) { grid-area: chips / chips / amount / amount; align-self: center; } .controls :deep(.acts) { grid-area: acts; } .controls :deep(.acts .ui-button) { width: 100%; }
  .controls > .fold { grid-area: fold; } .controls > .call { grid-area: call; min-width: 0; } .controls :deep(.ui-button) { min-width: 0; min-height: 42px; padding-inline: 4px; font-size: 13px; line-height: 1.250; white-space: normal; }
  .after { flex-direction: column; align-items: stretch; gap: 6px; } .after ul { display: block; font-size: 13px; } .after .acts { justify-content: center; } .after .acts > .ui-button { flex: 1; min-height: 42px; padding-inline: 8px; }
  .feed { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 4px; } .feed li { padding: 4px 10px; }
}
/* 手机横屏复盘：只剩一条，座位排成两行，公共牌和我的牌放右边 */
@container hd (max-height: 210px) {
  .frame, .under-banner .frame { grid-template: minmax(0, 1fr) / minmax(0, 1fr); gap: 0; padding: 4px 10px; } .dock, .oval, .splash, .deck, .mybet, .verdict { display: none; }
  .table { --w: auto; --h: 0px; --mini: 20px; --board: clamp(24px, 4.400cqw, 36px); --hole: clamp(24px, 5cqw, 36px); grid-template: minmax(0, 1fr) / minmax(0, 1fr) auto; gap: 10px; }
  .circle { display: grid; grid-template: repeat(2, minmax(0, 1fr)) / repeat(4, minmax(0, 1fr)) auto; align-items: center; gap: 4px 6px; } .spot { position: relative; left: auto; top: auto; transform: none; } .spot :deep(.plate) { gap: 4px; padding: 3px 5px; } .spot :deep(.stack) { font-size: 13px; } .spot :deep(.bet), .spot :deep(.tag) { display: none; }
  .mid { position: relative; grid-area: 1 / 5 / 3 / 6; left: auto; top: auto; display: grid; justify-items: center; gap: 5px; transform: none; } .pot { position: static; order: 2; flex-wrap: nowrap; transform: none; } .pools { display: none; } .cell { border-color: var(--border-strong); }
  .self { display: grid; grid-template-columns: auto; justify-items: center; align-content: center; gap: 4px; } .self > .seat { width: 98px; } .self :deep(.plate) { padding: 3px 9px; } .self :deep(.stack) { font-size: 16px; } .hole { min-height: 0; gap: 4px; }
}
/* 平板竖屏和窄窗口：一排放不下快捷筹码、滑杆和三个按钮，分成两排 */
@container hd (min-width: 600px) and (max-width: 899.98px) and (min-height: 480px) {
  .controls, .after, .feed { height: 98px; }
  .controls { display: grid; grid-template: 'chips amount amount' 44px 'fold call acts' 46px / 1fr 1fr 1.4fr; gap: 8px 12px; }
  .controls :deep(.bid-bar) { display: contents; } .controls :deep(.chips) { grid-area: chips; justify-content: flex-start; min-width: max-content; } .controls :deep(.amount) { grid-area: amount; justify-self: end; width: min(100%, 360px); }
  .controls :deep(.blocked) { grid-area: chips / chips / amount / amount; align-self: center; } .controls :deep(.acts) { grid-area: acts; } .controls :deep(.acts .ui-button) { width: 100%; }
  .controls > .fold { grid-area: fold; } .controls > .call { grid-area: call; } .controls > .ui-button, .controls :deep(.acts .ui-button) { min-height: 46px; }
}
/* 矮屏手机坐满：两侧座位和公共牌几乎同高，公共牌收小、往下让一点 */
@container hd (max-width: 599.98px) and (max-height: 620px) {
  .table { --board: clamp(30px, 9cqw, 42px); }
  .flanked .mid { top: 66%; }
}
</style>
