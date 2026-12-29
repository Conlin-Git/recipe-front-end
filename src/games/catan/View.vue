<script setup lang="ts">
import { Dices, Handshake, Landmark, Layers, Milestone, Shield, Swords, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import { mids, verts } from './layout'
import PanZoom from '../../components/games/PanZoom.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession } from '../core/types'
import { useAlive } from '../shared/moments'
import Board, { type Pick } from './Board.vue'
import { BUILD_NAME, CARDS, COST, KNIGHT, LAND_NAME, LIMIT, MAX_OFFERS, MONOPOLY, PLENTY, POINT, RES_NAME, ROADS, type Build } from './data'
import { MAX_ROUNDS, CONTRACT_COST, longestRoad, visitingPort, buildReason, buildSpots, built, covers, playReason, rate, robberSpots, sum, waiting, type CatanAction, type CatanState } from './engine'
import { SEAT_COLOR, SEAT_INK } from './palette'
import ResIcon from './ResIcon.vue'

const props = defineProps<{ session: GameSession<CatanState, CatanAction> }>()
const root = ref<HTMLElement | null>(null)
/** 等别人走的时候，棋盘上才有小动静 */
const idle = useAlive(() => props.session)
const s = computed(() => props.session.state)
const me = computed(() => props.session.mySeat)
const name = (seat: number) => (seat === me.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const hand = computed(() => (me.value === null ? null : s.value.hands[me.value] ?? null))
const devs = computed(() => (me.value === null ? null : s.value.devs[me.value] ?? null))
const mine = computed(() => props.session.isMyTurn && !props.session.busy)
const myMain = computed(() => mine.value && s.value.phase === 'main')
const RES = [0, 1, 2, 3, 4]
const zero = () => [0, 0, 0, 0, 0]

function send(action: CatanAction) {
  if (!mine.value) return
  building.value = null
  contract.value = false
  armed.value = null
  card.value = null
  props.session.dispatch(action)
}

// ---------------- 棋盘选择 ----------------
const contract = ref(false)
const building = ref<Exclude<Build, 'card'> | null>(null)
/** 触屏第一下只标记位置，再点一次才确认 */
const armed = ref<number | null>(null)
const mode = computed<Pick>(() => {
  if (!mine.value) return null
  const p = s.value.phase
  if (p === 'setup-town') return 'town'
  if (p === 'setup-road' || p === 'roads') return 'road'
  if (p === 'robber') return 'robber'
  return p === 'main' ? building.value : null
})
const spots = computed(() => {
  if (!mode.value || me.value === null) return []
  return mode.value === 'robber' ? robberSpots(s.value) : buildSpots(s.value, me.value, mode.value)
})
const construction = computed(() => {
  if (!props.session.isMyTurn || (mode.value !== 'town' && mode.value !== 'road') || !spots.value.length) return null
  const points = mode.value === 'road' ? mids : verts
  const choice = armed.value !== null ? points[armed.value] : null
  // 先看全岛，点中候选后再放大。首路只有两三处合法边，直接定位。
  if (spots.value.length <= 4) {
    // 几处分散时对准中间、放宽到都看得见，不能只对着第一处
    const at = spots.value.map((i) => points[i]!), xs = at.map((p) => p.x), ys = at.map((p) => p.y)
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    return { x: (left + right) / 2, y: (top + bottom) / 2, width: Math.max(300, right - left + 120), height: Math.max(300, bottom - top + 120) }
  }
  if (!choice) return null
  const center = choice
  return { x: center.x, y: center.y, width: 300, height: 300, pin: !!choice }
})
watch(mode, () => { armed.value = null })
function choose(at: number, touch: boolean) {
  if (touch && armed.value !== at) { armed.value = at; play('tick'); return }
  if (mode.value === 'road' && contract.value && myMain.value) send({ type: 'road', at, contract: true })
  else if (mode.value) send({ type: mode.value, at })
}
function start(kind: Build, hire = false) {
  const reason = me.value === null ? null : myMain.value ? buildReason(s.value, me.value, kind, hire) : '轮到你并掷骰后才能建造'
  if (reason) { tell(reason === '资源不够' ? (hire ? '雇工要 1 木、2 羊毛' : `${BUILD_NAME[kind]}要 ${costText(kind)}`) : reason); play('error'); return }
  if (kind === 'card') { send({ type: 'card' }); return }
  building.value = building.value === kind && contract.value === hire ? null : kind
  contract.value = !!building.value && hire
  armed.value = null
  play('tick')
}
const costText = (kind: Build) => COST[kind].flatMap((n, r) => (n ? [`${n} ${RES_NAME[r]}`] : [])).join('、')
const leftOf = (kind: Build) => (kind === 'card' ? s.value.deckLeft : me.value === null ? 0 : LIMIT[kind] - built(s.value, me.value, kind))

// ---------------- 交易与弃牌 ----------------
const giving = ref(zero())
const wanting = ref(zero())
const owe = computed(() => (me.value !== null && s.value.phase === 'discard' ? s.value.owe[me.value]! : 0))
function clear() { giving.value = zero(); wanting.value = zero() }
watch(() => [s.value.phase, s.value.turn], clear)
watch(hand, (h) => { if (h && !covers(h, giving.value)) giving.value = giving.value.map((n, r) => Math.min(n, h[r]!)) })
/** 点一次加一张，超过手里的张数回到 0 */
function addGive(r: number) {
  const h = hand.value
  if (!h) return
  if (!h[r]) { tell(`你手里没有${RES_NAME[r]}`); return }
  if (!owe.value && !myMain.value) { tell('轮到你并掷骰后才能交易'); return }
  play('tick')
  const next = giving.value[r]! + 1
  if (owe.value && sum(giving.value) >= owe.value && next <= h[r]!) { giving.value = giving.value.map((n, i) => (i === r ? 0 : n)); return }
  giving.value = giving.value.map((n, i) => (i === r ? (next > h[r]! ? 0 : next) : n))
  if (giving.value[r]) wanting.value = wanting.value.map((n, i) => (i === r ? 0 : n))
}
function addWant(r: number) {
  if (!myMain.value) { tell('轮到你并掷骰后才能交易'); return }
  play('tick')
  wanting.value = wanting.value.map((n, i) => (i === r ? (n >= 4 ? 0 : n + 1) : n))
  if (wanting.value[r]) giving.value = giving.value.map((n, i) => (i === r ? 0 : n))
}
const only = (list: number[]) => { const kinds = RES.filter((r) => list[r]); return kinds.length === 1 ? kinds[0]! : null }
/** 银行交易：给出的和想要的都只选一种时，自动按当前汇率换 1 张 */
const bank = computed(() => {
  const from = only(giving.value), to = only(wanting.value)
  if (from === null || to === null || me.value === null || !hand.value) return null
  const n = rate(s.value, me.value, from)
  return { from, to, n, ok: hand.value[from]! >= n && s.value.bank[to]! > 0 }
})
const canOffer = computed(() => myMain.value && s.value.offers < MAX_OFFERS && sum(giving.value) > 0 && sum(wanting.value) > 0)
function toBank() {
  const b = bank.value
  if (!b) { tell('先选一种要给的、一种想要的'); return }
  if (!b.ok) { tell(s.value.bank[b.to] ? `${RES_NAME[b.from]}要 ${b.n} 张才能换 1 张` : `银行没有${RES_NAME[b.to]}了`); play('error'); return }
  send({ type: 'bank', give: b.from, want: b.to })
}
function toAll() {
  if (s.value.offers >= MAX_OFFERS) { tell(`每回合最多报价 ${MAX_OFFERS} 次`); return }
  if (!canOffer.value) { tell('点上面选要给的，点下面选想要的'); return }
  send({ type: 'offer', give: [...giving.value], want: [...wanting.value] })
}
const trade = computed(() => s.value.trade)
const asked = computed(() => trade.value !== null && me.value !== null && waiting(s.value).includes(me.value))
/** 有人接受后，发起者不必等所有人回应 */
const proposing = computed(() => trade.value !== null && s.value.turn === me.value)
const canAccept = computed(() => !!hand.value && !!trade.value && covers(hand.value, trade.value.want))
function reply(yes: boolean) { if (asked.value && !props.session.busy) props.session.dispatch({ type: 'reply', yes }) }
function close(action: CatanAction) { if (proposing.value && !props.session.busy) props.session.dispatch(action) }

// ---------------- 发展卡 ----------------
const card = ref<number | null>(null)
const picks = ref<number[]>([])
watch(card, () => { picks.value = [] })
const cardWhy = computed(() => (card.value === null || me.value === null ? null : mine.value ? playReason(s.value, me.value, card.value) : '轮到你时才能用'))
/** 丰收只能拿银行还有的 */
const lacks = (r: number) => card.value === PLENTY && s.value.bank[r]! <= (picks.value.length >= 2 ? 0 : picks.value.filter((x) => x === r).length)
function pickRes(r: number) {
  if (lacks(r)) return
  play('tick')
  if (card.value === MONOPOLY) { picks.value = [r]; return }
  picks.value = picks.value.length >= 2 ? [r] : [...picks.value, r]
}
const ready = computed(() => card.value === KNIGHT || card.value === ROADS || (card.value === MONOPOLY && picks.value.length === 1) || (card.value === PLENTY && picks.value.length === 2))
function playCard() {
  if (card.value === KNIGHT) send({ type: 'knight' })
  else if (card.value === ROADS) send({ type: 'roads' })
  else if (card.value === PLENTY) send({ type: 'plenty', a: picks.value[0]!, b: picks.value[1]! })
  else if (card.value === MONOPOLY) send({ type: 'monopoly', res: picks.value[0]! })
}

// ---------------- 提示 ----------------
const note = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
function tell(text: string) { note.value = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.value = '' }, 2600) }
const feed = ref('')
/** 最近动态，桌面右栏显示 */
const log = ref<Array<{ id: number; text: string }>>([])
let logId = 0
watch(feed, (text) => { if (text) log.value = [...log.value, { id: ++logId, text }].slice(-9) }, { flush: 'sync' })
const prompt = computed(() => {
  if (note.value) return note.value
  const st = s.value
  if (st.phase === 'over') return '对局结束'
  if (props.session.mode === 'replay') return `第 ${Math.max(1, Math.ceil(st.turns / st.hands.length))} 轮，${name(st.turn)}`
  if (owe.value) return `掷出 7，手牌太多，选 ${owe.value} 张弃掉`
  if (st.phase === 'discard') return '等手牌超过 7 张的人弃牌'
  if (asked.value) return `${name(st.turn)}想和你交易`
  if (st.phase === 'trade') return proposing.value ? (st.trade!.replies.includes(true) ? '有人接受了，选一位成交' : '等其他人回应') : `${name(st.turn)}正在报价`
  if (!props.session.isMyTurn) return feed.value || `等${name(st.turn)}行动`
  if (armed.value !== null && contract.value && me.value !== null) {
    const roads = [...st.roads]
    roads[armed.value] = me.value
    return `雇工余 ${st.contracts![me.value]! - 1} · 连路 ${st.roadLen[me.value]} → ${longestRoad(roads, st.owner, me.value)} · 再点确认`
  }
  if (armed.value !== null) return '再点一次确认'
  switch (st.phase) {
    case 'setup-town': return st.step < st.hands.length ? '放第一个村庄，选点数多的路口' : '放第二个村庄，会立刻得到周围的资源'
    case 'setup-road': return '在村庄旁边铺一条路'
    case 'roll': return devs.value?.[KNIGHT] && !playReason(st, me.value!, KNIGHT) ? '掷骰，或者先打出骑士' : '轮到你，掷骰'
    case 'robber': {
      if (!st.friendly) return '把强盗移到另一块地'
      return spots.value.includes(st.robber) ? '别处都挨着只有 2 分的人，点沙漠让强盗留下' : '把强盗移到亮起的地块，不碰只有 2 分的人'
    }
    case 'steal': return '选一位抢一张牌'
    case 'roads': return `免费铺路，还剩 ${st.freeRoads} 条`
    default: return building.value ? `点亮起的位置建${BUILD_NAME[building.value]}` : '可以交易、建造，或者结束回合'
  }
})

// ---------------- 动效 ----------------
const pulse = ref<Set<number>>(new Set())
const rolling = ref(false)
const badge = ref('')
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => { timers.forEach(clearTimeout); clearTimeout(noteTimer) })
const find = (q: string) => root.value?.querySelector(q) ?? null
/** 资源飞向谁：自己飞到手牌，别人飞到玩家条 */
const home = (seat: number, res: number | null) => find(seat === me.value && res !== null ? `[data-hand="${res}"]` : `[data-seat="${seat}"]`)
const cards = (list: number[]) => list.flatMap((n, r) => (n ? [`${n} ${RES_NAME[r]}`] : [])).join('、')
props.session.onEvents((events) => {
  let delay = 0
  for (const e of events) {
    const who = e.seat === undefined ? '' : name(e.seat)
    switch (e.type) {
      case 'roll': rolling.value = true; play('dice'); later(() => { rolling.value = false }, 700); delay = 700; feed.value = `${who}掷出 ${e.dice[0] + e.dice[1]}`; break
      case 'seven': later(() => play('alarm'), delay); break
      case 'produce':
        later(() => {
          if (e.hexes) { pulse.value = new Set(e.hexes); later(() => { pulse.value = new Set() }, 1500) }
          e.gains.forEach((g: { seat: number; res: number; hex: number }, i: number) => later(() => { play('card'); void flyTo(find(`[data-hex="${g.hex}"]`), home(g.seat, g.res), { duration: 620 }) }, 180 + i * 110))
          if (e.short?.length) tell(`银行的${e.short.map((r: number) => RES_NAME[r]).join('、')}不够，这次没有全部发出`)
        }, delay)
        break
      case 'road': play('wood'); feed.value = `${who}${e.contract ? '雇工' : ''}铺了一条路`; break
      case 'town': play('stamp'); vibrate(10); feed.value = `${who}建了村庄`; break
      case 'city': play('stamp'); later(() => play('combo', 4), 140); feed.value = `${who}升级了城市`; break
      case 'card': play('card'); feed.value = `${who}买了一张发展卡`; if (e.kind !== null && e.seat === me.value) tell(`买到：${CARDS[e.kind]!.name}`); break
      case 'robber': play('slide'); later(() => play('step', 0), 320); feed.value = e.from === e.to ? '强盗留在沙漠' : `${who}移动了强盗`; break
      case 'steal':
        void flyTo(find(`[data-seat="${e.from}"] .deck`), home(e.to, e.res), { duration: 560 })
        play('card')
        if (e.to === me.value) tell(`从${name(e.from)}那里抢到 1 ${RES_NAME[e.res]}`)
        else if (e.from === me.value) tell(`${name(e.to)}抢走了你 1 ${RES_NAME[e.res]}`)
        else feed.value = `${name(e.to)}抢了${name(e.from)}一张牌`
        break
      case 'discard': play('slide'); feed.value = `${who}弃了 ${e.n} 张牌`; break
      case 'play': play('pop'); feed.value = `${who}打出${CARDS[e.kind]!.name}`; break
      case 'monopoly': play('coin'); feed.value = `${who}垄断了${RES_NAME[e.res]}，拿走 ${sum(e.taken)} 张`; if (e.seat !== me.value && me.value !== null && e.taken[me.value]) tell(`${who}垄断，拿走你 ${e.taken[me.value]} ${RES_NAME[e.res]}`); break
      case 'bank': play('coin'); feed.value = `${who}和银行用 ${e.n} ${RES_NAME[e.give]}换了 1 ${RES_NAME[e.want]}`; break
      case 'offer': play('pop'); feed.value = `${who}想用 ${cards(e.give)}换 ${cards(e.want)}`; break
      case 'reply': play('tick'); break
      case 'deal': play('success'); feed.value = `${who}和${name(e.with)}成交`; if (e.seat === me.value) clear(); break
      case 'nodeal': play('slide'); if (e.seat === me.value) tell('没有人接受这个报价'); else feed.value = '没有人接受报价'; break
      case 'army': case 'longest':
        if (e.seat === null) { tell('最长道路被截断，暂时没有主人'); break }
        badge.value = e.type
        later(() => play('success'), 200)
        later(() => { badge.value = '' }, 1400)
        tell(`${who}拿到${e.type === 'army' ? '最大骑士' : '最长道路'} +2 分`)
        break
    }
  }
})
const PIP: Record<number, number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
/** 发展卡的可替换插画，按 CARDS 的顺序 */
const DEV_ART = ['knight', 'vp', 'road', 'plenty', 'monopoly'] as const
const KINDS: Build[] = ['road', 'town', 'city', 'card']
const showTray = computed(() => me.value !== null && hand.value !== null && props.session.mode !== 'replay')
</script>

<template>
  <div ref="root" class="cat"><div class="layout">
    <ul class="seats">
      <li v-for="(n, i) in s.count" :key="i" :data-seat="i" :class="{ now: session.active.includes(i) }" :style="{ '--c': SEAT_COLOR[i], '--i': SEAT_INK[i] }">
        <span class="nm"><i />{{ i === me ? '我' : session.players[i]?.name }}</span>
        <span class="stat num"><b class="deck" title="资源牌"><Layers :size="12" />{{ n }}</b><b title="发展卡"><Landmark :size="12" />{{ s.cards[i] }}</b></span>
        <span class="stat num"><b title="已打出的骑士" :class="{ own: s.army === i, flip: badge === 'army' && s.army === i }"><Swords :size="12" />{{ s.knights[i] }}</b><b title="最长连续道路" :class="{ own: s.longest === i, flip: badge === 'longest' && s.longest === i }"><Milestone :size="12" />{{ s.roadLen[i] }}</b></span>
      </li>
    </ul>

    <div class="sea" data-tour="step-1">
      <PanZoom :region="construction" :width="680" :height="628" :padding="4">
        <Board data-open-zone="board" :state="s" :mode="mode" :spots="spots" :armed="armed" :color="SEAT_COLOR[me ?? 0]!" :pulse="pulse" :idle="idle" @choose="choose" />
      </PanZoom>
      <div v-if="s.dice" class="dice" :class="{ rolling }" :aria-label="`掷出 ${s.dice[0]! + s.dice[1]!}`">
        <svg v-for="(d, i) in s.dice" :key="i" viewBox="0 0 40 40"><rect x="1.500" y="1.500" width="37" height="37" rx="9" :fill="i ? '#f6d365' : '#fffdf7'" stroke="#211b16" stroke-width="2" /><path d="M9 5.500H26" stroke="#fffdf7" stroke-opacity=".8" stroke-width="2.200" stroke-linecap="round" /><circle v-for="k in PIP[d]" :key="k" :cx="10 + (k % 3) * 10" :cy="10 + Math.floor(k / 3) * 10" r="3.700" fill="#211b16" /></svg>
      </div>
      <Transition name="sheet">
        <div v-if="s.phase === 'steal' && mine" class="sheet card"><p>抢谁的牌？</p><UiButton v-for="v in s.victims" :key="v" size="sm" @click="send({ type: 'steal', from: v })"><i class="dot" :style="{ background: SEAT_COLOR[v] }" />{{ name(v) }} · {{ s.count[v] }} 张</UiButton></div>
        <div v-else-if="card !== null" class="sheet card">
          <AssetImage :src="`catan/devs/${DEV_ART[card]}`" class="devpic" />
          <div class="words"><b>{{ CARDS[card]!.name }}</b><span>{{ CARDS[card]!.text }}</span><small v-if="cardWhy">{{ cardWhy }}</small></div>
          <div v-if="!cardWhy && (card === PLENTY || card === MONOPOLY)" class="picks"><button v-for="r in RES" :key="r" type="button" class="res" :class="{ sel: picks.includes(r) }" :disabled="lacks(r)" :title="lacks(r) ? '银行不够了' : undefined" :aria-label="RES_NAME[r]" @click="pickRes(r)"><ResIcon :res="r" /><em v-if="picks.filter((x) => x === r).length" class="num">{{ picks.filter((x) => x === r).length }}</em></button></div>
          <UiButton v-if="!cardWhy" size="sm" variant="primary" :disabled="!ready" @click="playCard">打出</UiButton>
          <button class="icon-button x" type="button" aria-label="关闭" @click="card = null"><X :size="17" /></button>
        </div>
      </Transition>
    </div>

    <TransitionGroup name="log" tag="ol" class="log" aria-label="最近动态"><li v-for="l in log" :key="l.id">{{ l.text }}</li></TransitionGroup>

    <section class="panel">
      <p class="prompt" :class="{ hot: session.isMyTurn && !session.result }" aria-live="polite"><span v-if="visitingPort(s) >= 0" data-tip-tap data-table-keep tabindex="0" data-tip="流动商港|商船两端有村庄或城市，首次用普通资源可 2 换 1。专港不耗优惠，下轮移至标「下港」处。">{{ s.portUsed ? '船已用' : '船 2:1' }} · </span><span v-if="s.phase !== 'over' && Math.ceil(s.turns / s.hands.length) > MAX_ROUNDS - 3">含本轮余 {{ MAX_ROUNDS + 1 - Math.ceil(s.turns / s.hands.length) }} 轮 · </span>{{ prompt }}</p>
      <template v-if="showTray && hand">
        <div v-if="trade && (asked || proposing)" class="deal">
          <div class="swap">
            <span class="side"><small>{{ proposing ? '你给' : '你得到' }}</small><template v-for="(n, r) in trade.give" :key="r"><span v-if="n" class="res flat"><ResIcon :res="r" /><em class="num">{{ n }}</em></span></template></span>
            <Handshake :size="20" />
            <span class="side"><small>{{ proposing ? '你要' : '你付出' }}</small><template v-for="(n, r) in trade.want" :key="r"><span v-if="n" class="res flat"><ResIcon :res="r" /><em class="num">{{ n }}</em></span></template></span>
          </div>
          <div v-if="asked" class="answer"><UiButton size="sm" @click="reply(false)">不换</UiButton><UiButton size="sm" variant="primary" :disabled="!canAccept" @click="reply(true)">{{ canAccept ? '接受' : '资源不够' }}</UiButton></div>
          <div v-else class="answer">
            <template v-for="(r, i) in trade.replies" :key="i"><UiButton v-if="i !== me" size="sm" :variant="r ? 'primary' : 'secondary'" :disabled="!r" @click="close({ type: 'deal', with: i })">{{ name(i) }} {{ r === null ? '…' : r ? '成交' : '不换' }}</UiButton></template>
            <UiButton size="sm" variant="ghost" @click="close({ type: 'cancel' })">取消</UiButton>
          </div>
        </div>
        <template v-else>
          <div class="line" data-tour="step-2">
            <span class="lab">{{ owe ? '弃' : '我给' }}</span>
            <button v-for="r in RES" :key="r" type="button" class="res" :class="{ sel: giving[r], none: !hand[r] }" :data-hand="r" :aria-label="`${RES_NAME[r]} ${hand[r]} 张${giving[r] ? `，选了 ${giving[r]} 张` : ''}`" @click="addGive(r)"><AssetImage :src="`catan/resources/res-${r}`" class="photo"><template #fallback><ResIcon :res="r" /></template></AssetImage><b class="num">{{ hand[r]! - giving[r]! }}</b><em v-if="giving[r]" class="num">−{{ giving[r] }}</em><small v-if="!owe && me !== null" class="num">{{ rate(s, me, r) }}:1</small></button>
            <UiButton v-if="owe" class="side-btn" size="sm" variant="primary" :disabled="sum(giving) !== owe" @click="send({ type: 'discard', cards: [...giving] })">弃 {{ sum(giving) }}/{{ owe }}</UiButton>
            <UiButton v-else class="side-btn" size="sm" :variant="bank?.ok ? 'primary' : 'secondary'" :disabled="!myMain" @click="toBank">{{ bank ? `银行 ${bank.n}换1` : '银行' }}</UiButton>
          </div>
          <div v-if="!owe" class="line">
            <span class="lab">我要</span>
            <button v-for="r in RES" :key="r" type="button" class="res want" :class="{ sel: wanting[r] }" :aria-label="`想要${RES_NAME[r]}${wanting[r] ? ` ${wanting[r]} 张` : ''}`" @click="addWant(r)"><ResIcon :res="r" /><em v-if="wanting[r]" class="num">+{{ wanting[r] }}</em></button>
            <UiButton class="side-btn" size="sm" :variant="canOffer && !bank?.ok ? 'primary' : 'secondary'" :disabled="!myMain" @click="toAll">问大家</UiButton>
          </div>
        </template>
        <div class="builds" :class="{ expanded: s.contracts }" data-tour="step-3">
          <button v-for="k in KINDS" :key="k" type="button" class="build" :data-tip="`${BUILD_NAME[k]}|要 ${costText(k)}，还剩 ${leftOf(k)}。${me === null ? '' : buildReason(s, me, k) ?? '现在就能建'}`" :class="{ can: myMain && me !== null && !buildReason(s, me, k), sel: building === k && !contract }" :aria-label="`${BUILD_NAME[k]}，需要 ${costText(k)}，还剩 ${leftOf(k)}`" @click="start(k)">
            <b>{{ BUILD_NAME[k] }}<small class="num">{{ leftOf(k) }}</small></b>
            <span class="cost"><template v-for="(n, r) in COST[k]" :key="r"><i v-for="x in n" :key="`${r}-${x}`" :class="{ miss: hand[r]! < x }" :title="RES_NAME[r]"><ResIcon :res="r" /></i></template></span>
          </button>
          <button v-if="s.contracts && me !== null" type="button" class="build" :class="{ can: myMain && !buildReason(s, me, 'road', true), sel: contract }" data-tip="雇工修路|主阶段花 1 木与 2 羊毛，不需砖。免费铺路不耗次数。" @click="start('road', true)">
            <b>雇工<small>{{ s.contracts[me] }}</small></b>
            <span class="cost"><template v-for="(n, r) in CONTRACT_COST" :key="r"><i v-for="x in n" :key="x" :class="{ miss: hand[r]! < x }"><ResIcon :res="r" /></i></template></span>
          </button>
        </div>
        <div class="foot">
          <div class="mycards">
            <template v-for="(n, k) in devs ?? []" :key="k"><button v-if="n" type="button" class="dev" :data-tip="`${CARDS[k]!.name}|${CARDS[k]!.text}`" :class="{ sel: card === k, can: mine && me !== null && !playReason(s, me, k) }" @click="card = card === k ? null : k"><Shield v-if="k === KNIGHT" :size="14" /><Landmark v-else :size="14" />{{ CARDS[k]!.name }}<em v-if="n > 1" class="num">×{{ n }}</em><small v-if="k === POINT">+{{ n }}</small></button></template>
            <span v-if="!devs?.some(Boolean)" class="nocard">还没有发展卡</span>
          </div>
          <UiButton v-if="mine && s.phase === 'roll'" variant="primary" @click="send({ type: 'roll' })"><Dices :size="18" />掷骰</UiButton>
          <UiButton v-else-if="mine && s.phase === 'roads'" @click="send({ type: 'stop' })">不修了</UiButton>
          <UiButton v-else :disabled="!myMain" :variant="myMain ? 'primary' : 'secondary'" @click="send({ type: 'end' })">结束回合</UiButton>
        </div>
      </template>
      <p v-else class="legend"><span v-for="r in RES" :key="r"><i><ResIcon :res="r" /></i>{{ LAND_NAME[r] }}产{{ RES_NAME[r] }}</span></p>
    </section>
  </div></div>
</template>

<style scoped>
.cat { height: 100%; container-type: size; overflow: hidden; }
/* 容器查询只能作用于容器内部的元素，网格放在里面这一层 */
.layout { display: grid; grid-template: 'seats' auto 'sea' minmax(0, 1fr) 'panel' auto / minmax(0, 1fr); height: 100%; }
.seats { grid-area: seats; display: flex; gap: 5px; margin: 0; padding: 4px 8px; list-style: none; }
.seats li { flex: 1 1 0; min-width: 0; padding: 3px 7px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); font-size: 12px; line-height: 1.45; transition: border-color .2s; }
.seats .now { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-bg), 0 2px 0 var(--edge-3d); }
.nm { display: flex; align-items: center; gap: 5px; overflow: hidden; color: var(--text-h); font-size: 12.5px; font-weight: 600; white-space: nowrap; }
.nm i, .dot { flex: none; width: 12px; height: 12px; border: 1.5px solid var(--ink); border-radius: 4px; background: var(--c); }
.stat { display: flex; gap: 8px; }
.stat b { display: inline-flex; align-items: center; gap: 2px; min-width: 24px; font-weight: 600; }
.own { padding: 0 4px; border-radius: 6px; background: var(--gold); color: var(--ink); }
.flip { animation: flip 1s var(--ease-out); }
@keyframes flip { 0% { transform: perspective(200px) rotateY(0) scale(1); } 50% { transform: perspective(200px) rotateY(360deg) scale(1.7); } 100% { transform: perspective(200px) rotateY(720deg) scale(1); } }

/* 羊皮海图：中间一片水彩蓝，四边露出纸色；浪纹和罗盘都是画在图上的 */
.sea { grid-area: sea; position: relative; min-height: 0; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Cg stroke='%23211b16' stroke-width='1.4' stroke-linejoin='round'%3E%3Ccircle cx='40' cy='42' r='25' fill='none'/%3E%3Ccircle cx='40' cy='42' r='21' fill='none' stroke-width='.8' stroke-dasharray='2 3'/%3E%3Cpath d='M40 42 25 27 35 41ZM40 42 55 27 45 41ZM40 42 25 57 35 43ZM40 42 55 57 45 43Z' fill='%23c98f4c'/%3E%3Cpath d='M40 10 45 37 72 42 45 47 40 74 35 47 8 42 35 37Z' fill='%23fffdf7'/%3E%3Cpath d='M40 10V42H35Z M72 42H40V37Z M40 74V42H45Z M8 42H40V47Z' fill='%23d94a2b'/%3E%3C/g%3E%3C/svg%3E") right 10px bottom 8px / 74px no-repeat, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='56'%3E%3Cg fill='none' stroke='%234f8a96' stroke-width='1.6' stroke-linecap='round' opacity='.5'%3E%3Cpath d='M8 16q6-7 12 0t12 0 12 0M56 44q6-7 12 0t12 0 12 0'/%3E%3Cpath d='M18 23q5-5 10 0t10 0M66 51q5-5 10 0t10 0' opacity='.6'/%3E%3C/g%3E%3C/svg%3E"), radial-gradient(ellipse 78% 74% at 50% 47%, #9cc6cb 40%, #b4d3cf 66%, #dcd8bb 90%, #e8d8b0); box-shadow: inset 0 1.5px 0 var(--ink), inset 0 -1.5px 0 var(--ink), inset 0 0 26px rgba(107, 78, 56, .32); }
[data-theme='dark'] .sea { background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Cg stroke='%23211b16' stroke-width='1.4' stroke-linejoin='round'%3E%3Ccircle cx='40' cy='42' r='25' fill='none'/%3E%3Ccircle cx='40' cy='42' r='21' fill='none' stroke-width='.8' stroke-dasharray='2 3'/%3E%3Cpath d='M40 42 25 27 35 41ZM40 42 55 27 45 41ZM40 42 25 57 35 43ZM40 42 55 57 45 43Z' fill='%23c98f4c'/%3E%3Cpath d='M40 10 45 37 72 42 45 47 40 74 35 47 8 42 35 37Z' fill='%23fffdf7'/%3E%3Cpath d='M40 10V42H35Z M72 42H40V37Z M40 74V42H45Z M8 42H40V47Z' fill='%23d94a2b'/%3E%3C/g%3E%3C/svg%3E") right 10px bottom 8px / 74px no-repeat, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='56'%3E%3Cg fill='none' stroke='%237fb0b5' stroke-width='1.6' stroke-linecap='round' opacity='.5'%3E%3Cpath d='M8 16q6-7 12 0t12 0 12 0M56 44q6-7 12 0t12 0 12 0'/%3E%3Cpath d='M18 23q5-5 10 0t10 0M66 51q5-5 10 0t10 0' opacity='.6'/%3E%3C/g%3E%3C/svg%3E"), radial-gradient(ellipse 78% 74% at 50% 47%, #47727a 40%, #456568 66%, #5c5440 90%, #5a4b34); box-shadow: inset 0 0 40px rgba(17, 12, 8, .6); }
[data-theme='dark'] :is(.panel, .sheet) { --glyph-ink: #b89d78; }
/* 棋盘保持材质本色，深色下整体压暗一档 */
[data-theme='dark'] .sea :deep(.island), [data-theme='dark'] .dice { filter: brightness(.88); }
.dice { position: absolute; left: 10px; top: 8px; display: flex; gap: 6px; pointer-events: none; }
.dice svg { width: 38px; height: 38px; filter: drop-shadow(0 2.5px 0 #211b16) drop-shadow(0 4px 4px rgba(38, 28, 16, .35)); }
.rolling svg { animation: tumble .7s var(--ease-out); }
.rolling svg + svg { animation-delay: .06s; }
@keyframes tumble { 0% { transform: translate(90px, 60px) rotate(-460deg) scale(1.6); } 65% { transform: translate(-3px, 0) rotate(12deg) scale(1.1); } 100% { transform: none; } }
.sheet { position: absolute; z-index: 5; left: 50%; bottom: 8px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; width: max-content; max-width: min(460px, calc(100% - 16px)); padding: 10px 14px; box-shadow: var(--shadow-3); transform: translateX(-50%); }
.sheet:has(.x) { padding-right: 46px; }
.x { position: absolute; right: 4px; top: 4px; }
.words { flex: 1 1 170px; font-size: 13.5px; line-height: 1.45; }
.words b { display: block; color: var(--text-h); font-size: 15px; }
.words small { display: block; color: var(--warning); }
.picks { display: flex; gap: 5px; }
.sheet-enter-active, .sheet-leave-active { transition: transform .34s var(--ease-spring), opacity .18s; }
.sheet-enter-from, .sheet-leave-to { opacity: 0; transform: translate(-50%, 20px); }

.log { display: none; }
.panel { grid-area: panel; display: flex; flex-direction: column; gap: 6px; padding: 6px 8px max(8px, env(safe-area-inset-bottom)); background: var(--surface); }
.prompt { min-height: 22px; overflow: hidden; color: var(--text); font-size: 14px; line-height: 22px; text-align: center; text-overflow: ellipsis; white-space: nowrap; }
.prompt.hot { color: var(--text-h); font-weight: 600; }
.line { display: flex; align-items: center; gap: 5px; }
.lab { flex: none; width: 28px; color: var(--text); font-size: 13px; line-height: 1.2; text-align: center; }
.res { position: relative; flex: 1 1 0; display: flex; align-items: center; justify-content: center; gap: 3px; min-width: 40px; height: 44px; padding: 0 3px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); transition: border-color .15s, box-shadow .14s, transform .34s var(--ease-spring); }
button.res:active { transform: translateY(2px) scale(.95); box-shadow: 0 0 0 var(--edge-3d); }
.res :deep(svg) { width: 24px; height: 24px; }
.res b { position: relative; font-size: 16px; }
.photo { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 10px; object-fit: cover; } .photo ~ b { padding: 0 6px; border-radius: 8px; background: rgba(33, 27, 22, .72); color: var(--ivory); line-height: 1.4; }
.devpic { width: 52px; height: 75px; border-radius: 9px; object-fit: cover; }
.res em { position: absolute; right: -4px; top: -6px; min-width: 21px; padding: 0 4px; border-radius: 10px; background: var(--accent-solid); color: var(--on-accent); font-size: 12px; font-style: normal; font-weight: 700; line-height: 19px; text-align: center; }
.res small { position: absolute; left: 4px; bottom: 0; color: var(--text); font-size: 10px; line-height: 13px; }
.res.sel { border-color: var(--accent); background: var(--accent-bg); }
.res.none { opacity: .5; }
.res.want { height: 40px; border-color: var(--border-strong); border-style: dashed; }
.res.flat { flex: none; width: 44px; height: 40px; box-shadow: none; }
.picks .res { flex: none; width: 42px; } .picks .res:disabled { opacity: .4; }
.side-btn { flex: none; width: 84px; min-height: 40px !important; padding: 0 4px !important; font-size: 13px !important; }
.deal { display: grid; gap: 8px; min-height: 90px; align-content: center; }
.swap, .answer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 12px; }
.side { display: inline-flex; align-items: center; gap: 6px; }
.side small { color: var(--text); font-size: 13px; }
.answer { gap: 6px; }
.builds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
.build { display: grid; justify-items: center; align-content: center; gap: 1px; min-height: 48px; padding: 3px 2px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); transition: box-shadow .14s, transform .24s var(--ease-spring); }
.build:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.build b { font-size: 13.5px; line-height: 1.3; }
.build b small { margin-left: 4px; color: var(--text-faint); font-size: 11px; font-weight: 500; }
.build.can { border-color: var(--brass); background: color-mix(in srgb, var(--brass) 15%, var(--surface)); box-shadow: 0 2px 0 color-mix(in srgb, var(--brass) 55%, var(--edge-3d)); color: var(--text-h); }
.build.can:active { box-shadow: none; }
.build.sel { border-color: var(--accent); background: var(--accent-bg); }
.cost { display: flex; justify-content: center; }
.cost i { width: 17px; height: 17px; margin: 0 -1px; }
.cost .miss { opacity: .32; }
.foot { display: flex; align-items: center; gap: 8px; }
.mycards { flex: 1; min-width: 0; display: flex; gap: 5px; padding-bottom: 2px; overflow-x: auto; scrollbar-width: none; }
.dev { flex: none; display: inline-flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 9px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); font-size: 13px; transition: box-shadow .14s, transform .24s var(--ease-spring); }
.dev:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.dev em { font-style: normal; font-weight: 700; }
.dev small { color: var(--accent); font-weight: 700; }
.dev.can { border-color: var(--brass); color: var(--text-h); }
.dev.sel { border-color: var(--accent); background: var(--accent-bg); }
.nocard { color: var(--text-faint); font-size: 13px; }
.legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 14px; font-size: 13px; }
.legend span { display: inline-flex; align-items: center; gap: 4px; }
.legend i { width: 18px; height: 18px; }

/* 桌面与手机横屏：岛在左，右栏从上到下是玩家、动态、操作，动态占剩余高度 */
@container (min-width: 560px) {
  .layout { grid-template: 'sea seats' auto 'sea log' minmax(0, 1fr) 'sea panel' auto / minmax(0, 1fr) min(372px, 45cqw); }
  .sea { border-radius: 0 18px 18px 0; box-shadow: inset 0 0 0 1.5px var(--ink), inset 0 0 26px rgba(107, 78, 56, .32); }
  .seats { flex-wrap: wrap; padding: 6px 10px; }
  .seats li { flex: 1 1 calc(50% - 6px); display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; padding: 7px 10px; }
  .seats .nm { flex: 1 0 100%; font-size: 13.5px; }
  .stat { font-size: 13px; }
  .panel { min-width: 0; gap: 10px; padding: 12px 12px 14px; background: none; }
  .prompt { white-space: normal; font-size: 15px; }
  .line .res { min-width: 0; }
  .side-btn { width: 74px; }
  .build { min-height: 56px; }
}
@container (min-width: 560px) and (max-height: 430px) {
  .layout { grid-template-columns: minmax(0, 1fr) min(372px, 48cqw); }
  .seats { gap: 4px; padding: 2px 6px; }
  .seats li { flex: 1 1 calc(50% - 4px); justify-content: space-between; gap: 0 4px; padding: 1px 7px; font-size: 11.5px; }
  .stat { gap: 7px; font-size: 11.5px; }
  .stat b { min-width: 0; }
  .nm { font-size: 11.5px; }
  .panel { gap: 4px; padding: 4px 8px 6px; }
  .prompt { min-height: 18px; overflow: hidden; font-size: 12.5px; line-height: 18px; white-space: nowrap; }
  .res, .res.want { height: 40px; }
  .build { min-height: 44px; }
  .line { gap: 4px; }
}
@container (min-width: 560px) and (max-width: 700px) and (max-height: 430px) {
  .lab { width: 23px; font-size: 11px; }
  .side-btn { width: 50px; font-size: 12px !important; line-height: 1.2; white-space: normal; }
}
@container (min-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr) 380px; } }
@container (min-width: 700px) and (min-height: 600px) {
  .log { grid-area: log; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 4px; margin: 0; padding: 0 18px; overflow: hidden; list-style: none; font-size: 13.5px; }
  .log li { overflow: hidden; color: var(--text); text-overflow: ellipsis; white-space: nowrap; }
  .log li:last-child { color: var(--text-h); font-weight: 600; }
  .log-enter-active, .log-move { transition: transform .34s var(--ease-spring), opacity .25s; }
  .log-enter-from { opacity: 0; transform: translateY(14px); }
  .log-leave-active { display: none; }
  .res { height: 50px; }
  .res.want { height: 44px; }
}
.builds.expanded { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: clamp(2px, 1vmin, 5px); }
.builds.expanded .cost i { width: clamp(9px, 3vmin, 14px); }
</style>
