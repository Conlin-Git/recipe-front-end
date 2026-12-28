<script setup lang="ts">
import { Dices, History, Ticket, Trees, Trophy, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useAlive } from '../shared/moments'
import BetCard from './BetCard.vue'
import CamelPiece from './CamelPiece.vue'
import GoldCoin from './GoldCoin.vue'
import PipDie from './PipDie.vue'
import PyramidArt from './PyramidArt.vue'
import { spotStyle } from './ring'
import {
  holders, nextStation, BLACK, CAMEL_NAMES, FINISH, finalHand, isCrazy, LEG_ROLLS, nameOfCamel, nextTicket, PALE, PRIZES, RACERS, ranking, relocate, SPACES, spaceOf, takenOf, ticketsOf, tileReason,
  type CamelAction, type CamelState, type LegReport, type Pile, type TileKind,
} from './rules'
import SettleBoard, { type Settle } from './SettleBoard.vue'
import TerrainTile from './TerrainTile.vue'
import { DROP, flipPace, POP, SETTLE_HOLD, SETTLE_IN, SHAKE, STEP } from './timing'

const props = defineProps<{ session: GameSession<CamelState, CamelAction>; conn: unknown }>()
const PILE_NAMES: Record<Pile, string> = { win: '冠军', lose: '垫底' }
const PILES: Pile[] = ['win', 'lose']
/** 等别人走的时候，赛道上才有小动静 */
const idle = useAlive(() => props.session)

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<CamelState>(props.session.state)
const animating = ref(false)
const shaking = ref(false)
const popped = ref<{ camel: number; value: number } | null>(null)
const news = ref('')
const settle = ref<Settle | null>(null)
/** 骆驼跳一格的时长，跟着演出速度走 */
const stride = ref(STEP)
const gains = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: CamelState }> = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true
let gainId = 0
/** 玩家点了跳过：这一次结算剩下的等待全部归零 */
let hurry = false
const sleepers = new Set<() => void>()
onBeforeUnmount(() => { alive = false; wake(); timers.forEach(clearTimeout) })
function wake() { for (const end of [...sleepers]) end() }
/** 积压的步数越多演得越快，不让人干等 */
const pace = () => (queue.length > 4 ? 0.35 : queue.length > 1 ? 0.6 : 1)
const wait = (ms: number) => new Promise<void>((done) => {
  if (hurry || !alive) return done()
  const end = () => { clearTimeout(timer); sleepers.delete(end); done() }
  const timer = setTimeout(end, ms * pace())
  sleepers.add(end)
})
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 手机上收在标签页里的目标宽度为 0，换下一个看得见的 */
const seen = (...selectors: string[]) => selectors.map(find).find((el) => el && el.getBoundingClientRect().width > 2) ?? null
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number) => (hurry ? Promise.resolve() : Promise.race([flyTo(from, to, { duration: duration * pace(), catcher: to?.closest('[data-wallet]') }), wait(duration + 200)]))

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  settle.value = null
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 切到后台或积压太多时不演，直接追上
    if (queue.length < 9) for (const e of events) { if (!alive) return; if (document.hidden) break; await perform(e, events) }
    if (!alive) return
    shaking.value = false
    popped.value = null
    hurry = false
    if (!state.over) settle.value = null
    else freeze()
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}
/** 终局结算放完后留在桌面上，全部翻开，由玩家自己关 */
function freeze() { const now = settle.value; if (now) settle.value = { ...now, open: now.cards.length, still: true } }
/** 复制一份再改，保证每次都触发更新 */
function edit(change: (s: CamelState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as CamelState; change(s); shown.value = s }
function gain(seat: Seat, amount: number) {
  const id = ++gainId
  gains.value = [...gains.value, { id, seat, amount }]
  const timer = setTimeout(() => { timers.delete(timer); gains.value = gains.value.filter((g) => g.id !== id) }, 1100)
  timers.add(timer)
}
function earn(seat: Seat) { edit((s) => { s.players[seat]!.coins++ }); gain(seat, 1); play('coin') }
function bounce(camels: number[]) {
  if (reducedMotion()) return
  for (const c of camels) find(`[data-camel="${c}"] .bounce`)?.animate([{ transform: 'none' }, { transform: 'translateY(-26%) rotate(-4deg)', offset: 0.45 }, { transform: 'none' }], { duration: stride.value, easing: 'ease-in-out' })
}

/** 这只疯狂骆驼正好直接压着另一只 */
const onBack = (camel: number) => { const stack = shown.value.track[spaceOf(shown.value.track, camel)]!; return isCrazy(stack[stack.indexOf(camel) - 1] ?? 0) }

async function perform(e: GameEvent, all: GameEvent[]) {
  const mine = e.seat === props.session.mySeat
  switch (e.type) {
    case 'roll': {
      news.value = `${nameOf(e.seat)}摇金字塔`
      shaking.value = true
      play('dice')
      if (mine) vibrate([10, 50, 10])
      await wait(SHAKE)
      shaking.value = false
      popped.value = { camel: e.camel, value: e.value }
      news.value = e.mover === undefined ? `${nameOf(e.seat)}摇出${nameOfCamel(e.camel)} ${e.value} 点，得 1 枚`
        : `${nameOf(e.seat)}摇出${nameOfCamel(e.camel)} ${e.value} 点，但${nameOfCamel(e.mover)}${onBack(e.mover) ? '压在它上面' : '驮着参赛骆驼'}，换它走`
      play('pop')
      await wait(POP)
      const flights = [fly(find('[data-popped]'), find(`[data-slot="${Math.min(e.camel, BLACK)}"]`), DROP), e.seat === who.value ? fly(find('[data-bank]'), find('[data-wallet] .gold'), DROP + 80) : null]
      popped.value = null
      await Promise.all(flights)
      edit((s) => { s.dice.push({ camel: e.camel, value: e.value, ...(e.mover === undefined ? {} : { mover: e.mover }) }) })
      earn(e.seat)
      break
    }
    case 'walk': {
      const dir = Math.sign(e.to - e.from)
      stride.value = Math.round(STEP * pace())
      for (let at = e.from + dir, i = 0; ; at += dir, i++) {
        edit((s) => { s.track = relocate(s.track, e.camels, at, e.under && at === e.to) })
        bounce(e.camels)
        play('step', i)
        await wait(STEP)
        if (at === e.to) break
      }
      if (!e.to) { news.value = `${nameOfCamel(e.camels[0])}逆行越过终点线，比赛结束`; await wait(400) }
      break
    }
    case 'trap': {
      news.value = `停在${nameOf(e.seat)}的${e.kind > 0 ? '绿洲，再走' : '沙漠，退'} 1 格，${nameOf(e.seat)}得 ${e.station ? 2 : 1} 枚`
      if (e.seat === who.value) await fly(find(`[data-board-tile="${e.seat}"] .toll`), find('[data-wallet] .gold'), 420)
      earn(e.seat)
      if (e.station) { earn(e.seat); edit(s => { s.station = 0 }) }
      await wait(300)
      break
    }
    case 'bet': {
      news.value = `${nameOf(e.seat)}拿走${nameOfCamel(e.camel)}的 ${e.value} 元票`
      play('card')
      if (mine) vibrate(10)
      const slot = `[data-taker="${e.camel}-${takenOf(shown.value, e.camel)}"]`
      await fly(seen(`[data-ticket="${e.camel}"] .bet-card`), e.seat === who.value ? seen('[data-mine]', slot) : seen(slot, '[data-tab="bet"]'), 380)
      edit((s) => { s.players[e.seat]!.bets.push({ camel: e.camel, value: e.value }) })
      await wait(180)
      break
    }
    case 'tile':
      news.value = `${nameOf(e.seat)}${e.from === e.at ? '把地形板翻成' : e.from ? '挪动' : '放下'}${e.kind > 0 ? '绿洲' : '沙漠'}${e.from === e.at ? '' : `，第 ${e.at} 格`}`
      edit((s) => { s.tiles[e.seat] = { at: e.at, kind: e.kind } })
      play('stamp')
      if (mine) vibrate(10)
      await wait(520)
      break
    case 'final': {
      news.value = `${nameOf(e.seat)}${e.camel === null ? '悄悄押了一张' : `押${nameOfCamel(e.camel)}`}${PILE_NAMES[e.pile as Pile]}`
      play('card')
      if (mine) vibrate(10)
      await fly(e.camel === null ? null : seen(`[data-hand="${e.camel}"]`), seen('[data-mine]'), 380)
      edit((s) => { s.finals[e.pile as Pile].push({ seat: e.seat, camel: e.camel, delta: null }) })
      await wait(320)
      break
    }
    case 'leg': {
      news.value = `第 ${e.leg} 赛段结束`
      await wait(260)
      settle.value = legSettle({ leg: e.leg, first: e.first, second: e.second, items: all.filter((x) => x.type === 'ticket') as unknown as LegReport['items'], coins: [] }, 0)
      play('success')
      await wait(SETTLE_IN)
      break
    }
    case 'finish': {
      await wait(SETTLE_HOLD)
      const cards = all.filter((x) => x.type === 'reveal')
      news.value = `${nameOfCamel(e.winner)}夺冠`
      settle.value = { title: '终局押注', heads: [{ camel: e.winner, label: '冠军' }, { camel: e.loser, label: '垫底' }], cards: cards.map((c) => ({ seat: c.seat, camel: c.camel, mark: c.pile === 'win' ? '冠' : '底', delta: c.delta })), open: 0, secret: true, still: false }
      play('combo', 5)
      await wait(SETTLE_IN)
      break
    }
    case 'ticket': case 'reveal': {
      const cards = all.filter((x) => x.type === e.type), i = cards.indexOf(e)
      if (settle.value) settle.value = { ...settle.value, open: i + 1 }
      edit((s) => { s.players[e.seat]!.coins = e.coins })
      play('card')
      if (e.delta > 0) {
        // 只是演出，不等落地：账已经记好了
        void fly(find('[data-bank]'), find(`[data-purse="${e.seat}"] .gold`), 380)
        play('coin')
      }
      await wait(flipPace(cards.length))
      if (e.type === 'reveal' && i === cards.length - 1) await wait(SETTLE_HOLD)
      break
    }
    case 'reset':
      await wait(SETTLE_HOLD)
      settle.value = null
      hurry = false
      edit((s) => { s.dice = []; s.tiles = s.tiles.map(() => null); s.leg = e.leg; if (s.station !== undefined) s.station = nextStation(s.track); for (const p of s.players) p.bets = [] })
      news.value = `第 ${e.leg} 赛段开始，票和地形板都收回了`
      play('slide')
      await wait(420)
      break
  }
}
const legSettle = (r: LegReport, open: number, still = false): Settle => ({ title: `第 ${r.leg} 赛段结算`, heads: [{ camel: r.first, label: '第一' }, { camel: r.second, label: '第二' }], cards: r.items.map((t) => ({ seat: t.seat, camel: t.camel, mark: t.bonus ? '独' : t.value, delta: t.delta })), open, secret: false, still })
function skip() { hurry = true; wake() }
/** 回看上一赛段：金币按当时的数字显示 */
const review = ref(false)
function openLast() { const last = shown.value.last; if (last && !animating.value) { review.value = true; settle.value = legSettle(last, last.items.length, true); play('slide') } }
function closeSettle() { settle.value = null; review.value = false }
watch(animating, (on) => { if (on) review.value = false })
const purses = computed(() => (review.value && shown.value.last ? shown.value.last.coins : shown.value.players.map((p) => p.coins)))

// ---------------- 看谁的 ----------------
const nameOf = (seat: Seat) => (seat === props.session.mySeat ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const names = computed(() => shown.value.players.map((_, seat) => nameOf(seat)))
/** 观战和全明牌复盘时没有「我」，钱包跟着轮到的人走 */
const who = computed<Seat>(() => props.session.mySeat ?? shown.value.turn)
const wallet = computed(() => shown.value.players[who.value]!)
const myGains = computed(() => gains.value.filter((g) => g.seat === who.value))
const myFinals = computed(() => PILES.flatMap((pile) => shown.value.finals[pile].flatMap((b, i) => (b.seat === who.value ? [{ ...b, pile, i }] : []))))
const hand = computed(() => finalHand(shown.value, who.value))

// ---------------- 赛道 ----------------
const order = computed(() => ranking(shown.value.track))
const herd = computed(() => [...RACERS, ...(shown.value.crazy ? [BLACK, PALE] : [])].map((camel) => {
  const at = spaceOf(shown.value.track, camel), stack = shown.value.track[at]!
  return { camel, at, level: stack.indexOf(camel), size: stack.length }
}))
/** 打瞌睡的那一头：驮得最多的一摞里最底下的；一样多就挑走得最慢的。疯骆驼瞪着眼睛，不睡 */
const dozer = computed(() => (idle.value ? herd.value.filter((c) => !c.level && !isCrazy(c.camel)).sort((a, b) => b.size - a.size || a.at - b.at)[0]?.camel ?? null : null))
const cells = computed(() => Array.from({ length: SPACES }, (_, i) => {
  const at = i + 1, stack = shown.value.track[at]!, tile = shown.value.tiles.findIndex((t) => t?.at === at)
  const text = stack.length ? `从下到上：${stack.map((c) => CAMEL_NAMES[c]).join('、')}` : tile >= 0 ? `${nameOf(tile)}的${shown.value.tiles[tile]!.kind > 0 ? '绿洲：骆驼停到这里再走 1 格' : '沙漠：骆驼停到这里退 1 格'}` : at === 1 ? '起点，不能放地形板' : '空格'
  return { at, text: shown.value.station === at ? `观测站，首次踩板多得 1 币。${tileReason(shown.value, who.value, at) ?? '可放地形板'}。${text}` : text }
}))
const slots = computed(() => [...RACERS, ...(shown.value.crazy ? [BLACK] : [])].map((d) => ({ d, rolled: shown.value.dice.find((x) => Math.min(x.camel, BLACK) === d) ?? null })))

// ---------------- 操作 ----------------
type Mode = 'bet' | 'tile' | 'final'
type Choice = { type: 'bet'; camel: number } | { type: 'tile'; at: number | null; kind: TileKind } | { type: 'final'; camel: number }
const TABS: Array<{ id: Mode; label: string; icon: typeof Ticket }> = [{ id: 'bet', label: '赛段票', icon: Ticket }, { id: 'tile', label: '地形板', icon: Trees }, { id: 'final', label: '终局', icon: Trophy }]
const mode = ref<Mode>('bet')
const choice = ref<Choice | null>(null)
/** 点了不能点的地方，说明原因 */
const refusal = ref('')
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
watch(ready, (now) => { refusal.value = ''; if (!now) choice.value = null; else if (settle.value) closeSettle(); if (now && mode.value === 'tile') pickTile(shown.value.tiles[who.value]?.kind ?? 1) })
function act(action: CamelAction) { if (!ready.value) return; choice.value = null; refusal.value = ''; props.session.dispatch(action) }
function set(next: Choice | null) { choice.value = next; refusal.value = ''; play('tick') }
function show(tab: Mode) {
  mode.value = tab
  if (!ready.value) return
  if (tab === 'tile') pickTile(shown.value.tiles[who.value]?.kind ?? 1)
  else set(null)
}
function pickBet(camel: number) {
  if (!ready.value) return
  if (nextTicket(shown.value, camel) === null) { choice.value = null; refusal.value = `${nameOfCamel(camel)}的票已经拿光`; return }
  mode.value = 'bet'
  set(choice.value?.type === 'bet' && choice.value.camel === camel ? null : { type: 'bet', camel })
}
function pickFinal(camel: number) {
  if (!ready.value) return
  mode.value = 'final'
  set(choice.value?.type === 'final' && choice.value.camel === camel ? null : { type: 'final', camel })
}
function pickTile(kind: TileKind) {
  if (!ready.value) return
  mode.value = 'tile'
  set({ type: 'tile', kind, at: choice.value?.type === 'tile' ? choice.value.at : null })
}
const blocked = (at: number) => tileReason(shown.value, who.value, at)
const open = computed(() => new Set(ready.value && choice.value?.type === 'tile' ? cells.value.map((c) => c.at).filter((at) => !blocked(at)) : []))
function tapSpace(at: number) {
  if (!ready.value) return
  const why = blocked(at)
  if (why) { if (choice.value?.type === 'tile') { choice.value = { ...choice.value, at: null }; refusal.value = why } return }
  mode.value = 'tile'
  const mine = shown.value.tiles[who.value]
  // 点自己已经放下的板子，意思是翻面
  const kind: TileKind = mine?.at === at ? (mine.kind > 0 ? -1 : 1) : choice.value?.type === 'tile' ? choice.value.kind : 1
  set({ type: 'tile', at, kind })
}
const same = computed(() => { const c = choice.value, mine = shown.value.tiles[who.value]; return c?.type === 'tile' && c.at !== null && mine?.at === c.at && mine.kind === c.kind })
const ghostly = computed(() => (choice.value?.type === 'tile' && choice.value.at !== null && !same.value ? { at: choice.value.at, kind: choice.value.kind } : null))
function placeTile() { const c = choice.value; if (c?.type !== 'tile' || c.at === null) return; mode.value = 'bet'; act({ type: 'tile', at: c.at, kind: c.kind }) }
const placeText = computed(() => {
  const c = choice.value
  if (c?.type !== 'tile' || c.at === null) return '先选一格'
  const mine = shown.value.tiles[who.value]
  return same.value ? '和现在一样' : mine?.at === c.at ? '翻面' : `${mine ? '挪到' : '放在'}第 ${c.at} 格`
})

const tip = computed(() => {
  const s = shown.value, c = choice.value
  if (s.over && !animating.value) return `比赛结束，${nameOfCamel(order.value[0]!)}夺冠`
  if (animating.value) return news.value || '结算中'
  if (props.session.mode === 'replay') return `第 ${s.leg} 赛段，轮到${nameOf(s.turn)}`
  if (props.session.mySeat !== null && props.session.isMyTurn && props.session.busy) return '已提交，等待确认'
  if (!ready.value) return `等${nameOf(props.session.active[0] ?? s.turn)}行动${news.value ? `。${news.value}` : ''}`
  if (refusal.value) return refusal.value
  if (c?.type === 'bet') return `${nameOfCamel(c.camel)}本赛段第一得 ${nextTicket(s, c.camel)} 枚，第二得 1 枚，否则扣 1 枚`
  if (c?.type === 'final') return `押${nameOfCamel(c.camel)}夺冠还是垫底？押对按先后得 ${PRIZES.join(' / ')} 枚，押错扣 1 枚`
  if (c?.type === 'tile') return s.idle >= s.players.length ? blocked(2)! : `${c.kind > 0 ? '绿洲：停到这里的骆驼再走 1 格' : '沙漠：停到这里的骆驼退 1 格'}，你得 ${s.station === c.at ? 2 : 1} 枚。${c.at === null ? '点赛道上发亮的格子' : ''}`
  return '轮到你：摇金字塔、拿票、放地形板或终局押注'
})
/** 票下面每张一格：面额和拿走它的人 */
const spare = (camel: number) => ticketsOf(shown.value).map((value, i) => ({ value, seat: takers.value[camel]![i] ?? null }))
/** 每种颜色的票依次被谁拿走：同色的票从大到小拿，按面额排就是先后 */
const takers = computed(() => RACERS.map((camel) => {
  const taken = shown.value.players.flatMap((p, seat) => p.bets.filter((b) => b.camel === camel).map((b) => ({ seat, value: b.value })))
  return taken.sort((a, b) => b.value - a.value).map((t) => t.seat)
}))
const hold = computed(() => wallet.value.bets.length + myFinals.value.length)
</script>

<template>
  <div ref="root" class="cu" :style="{ '--stride': `${stride}ms` }">
    <div class="layout">
      <section class="board" data-tour="step-1" aria-label="赛道">
        <div class="field">
          <button
            v-for="c in cells" :key="c.at" type="button" class="spot cell" :class="{ start: c.at === 1, can: open.has(c.at), aim: ghostly?.at === c.at }" :style="spotStyle(c.at)" :data-space="c.at"
            :data-tip="`第 ${c.at} 格|${c.text}`" :aria-label="`第 ${c.at} 格，${c.text}`" @click="tapSpace(c.at)"
          ><i class="way" /><b class="num">{{ c.at }}{{ shown.station === c.at ? '站' : '' }}</b></button>
          <span class="spot line" :style="spotStyle(1)" aria-hidden="true"><i /><small>终点</small></span>

          <template v-for="(t, seat) in shown.tiles" :key="seat"><span v-if="t && ghostly?.at !== t.at" class="spot plot" :class="{ leaving: ghostly && seat === who }" :style="spotStyle(t.at)" :data-board-tile="seat">
            <span class="slab"><TerrainTile :kind="t.kind" /><small :class="{ own: seat === session.mySeat }">{{ nameOf(seat) }}</small><GoldCoin class="toll" /></span>
          </span></template>
          <span v-if="ghostly" class="spot plot draft" :style="spotStyle(ghostly.at)"><span class="slab"><TerrainTile :kind="ghostly.kind" /></span></span>

          <div class="hub">
            <div class="race">
              <small>第 {{ shown.leg }} 赛段<span class="word">领先</span></small>
              <TransitionGroup tag="ol" name="swap" aria-label="当前名次"><li v-for="(camel, i) in order" :key="camel" :class="{ lead: !i }" :data-tip="`第 ${i + 1} 名|${nameOfCamel(camel)}，在${spaceOf(shown.track, camel) >= FINISH ? '终点之后' : spaceOf(shown.track, camel) ? `第 ${spaceOf(shown.track, camel)} 格` : '起点之前'}`"><b class="num">{{ i + 1 }}</b><CamelPiece :camel="camel" /></li></TransitionGroup>
            </div>
            <button type="button" class="tomb" :class="{ live: ready }" data-pyramid :aria-disabled="!ready" aria-label="摇金字塔，得 1 枚金币" data-tip="摇金字塔|随机出一颗还没出过的骰子，对应的骆驼走 1–3 格。你得 1 枚金币" @click="act({ type: 'roll' })">
              <PyramidArt :shaking="shaking" :popped="popped" />
              <span class="fee num"><GoldCoin data-bank />+1</span>
            </button>
            <div class="rolled">
              <small :data-tip="`本赛段的骰子|已出 ${shown.dice.length} 颗，出满 ${LEG_ROLLS} 颗结算`"><span class="word">已出 </span>{{ shown.dice.length }} / {{ LEG_ROLLS }}</small>
              <span class="dice"><span v-for="x in slots" :key="x.d" class="die-slot" :data-slot="x.d" :data-tip="x.rolled ? `${nameOfCamel(x.rolled.mover ?? x.rolled.camel)}|本赛段已走 ${x.rolled.value} 点${x.rolled.mover === undefined ? '' : `。灰骰子掷出的是${nameOfCamel(x.rolled.camel)}，按例外换它走`}` : `${x.d === BLACK ? '灰骰子' : nameOfCamel(x.d)}|还在金字塔里`"><PipDie :camel="x.rolled?.camel ?? x.d" :value="x.rolled?.value ?? null" /></span></span>
            </div>
            <button v-if="shown.last && !animating" type="button" class="recap" @click="openLast"><History :size="14" /><span>上赛段<br>结算</span></button>
          </div>

          <span v-for="c in herd" :key="c.camel" class="spot racer" :class="{ rogue: isCrazy(c.camel) }" :style="{ ...spotStyle(c.at), '--level': c.level, '--size': c.size }" :data-camel="c.camel"><span class="stand"><span class="bounce"><CamelPiece :camel="c.camel" :doze="c.camel === dozer" /></span></span></span>
        </div>
      </section>

      <section class="dock" :class="`on-${mode}`" aria-label="押注与地形板">
        <nav class="tabs" role="tablist">
          <button v-for="t in TABS" :key="t.id" type="button" role="tab" :aria-selected="mode === t.id" :data-tab="t.id" :data-tour="t.id === 'bet' && mode !== 'bet' ? 'step-2' : undefined" @click="show(t.id)"><component :is="t.icon" :size="16" />{{ t.label }}</button>
        </nav>
        <div class="pane p-bet" data-tour="step-2">
          <h3>赛段押注<small>第一得票面，第二得 1，其余扣 1</small></h3>
          <div class="tickets">
            <div v-for="camel in RACERS" :key="camel" class="column">
              <button type="button" class="slot" :data-ticket="camel" :aria-disabled="!ready" :aria-label="nextTicket(shown, camel) === null ? `${nameOfCamel(camel)}的票已拿光` : `${nameOfCamel(camel)} ${nextTicket(shown, camel)} 元票，剩 ${ticketsOf(shown).length - takenOf(shown, camel)} 张`" @click="pickBet(camel)">
                <BetCard v-if="nextTicket(shown, camel) !== null" :key="takenOf(shown, camel)" class="fresh" :camel="camel" :mark="nextTicket(shown, camel)!" :picked="choice?.type === 'bet' && choice.camel === camel" />
                <span v-else class="gone">拿光</span>
              </button>
              <small v-if="shown.exclusive" class="solo-count" data-table-keep data-tip-tap tabindex="0" :data-tip="`独家票|赛段结束时独持亚军票，多得 ${shown.exclusive} 币，只奖一次。`">{{ holders(shown, camel).length }} 人</small>
              <span class="takers" :class="{ four: shown.crazy }"><i v-for="(t, i) in spare(camel)" :key="i" class="num" :class="{ own: t.seat !== null && t.seat === session.mySeat, vacant: t.seat === null }" :data-taker="`${camel}-${i}`" :data-tip="t.seat === null ? `${t.value} 元票|还没人拿` : `${t.value} 元票|${nameOf(t.seat)}`"><b>{{ t.value }}</b><span v-if="t.seat !== null">{{ nameOf(t.seat) }}</span></i></span>
            </div>
          </div>
        </div>
        <div class="pane p-final">
          <h3>终局押注<small>押对按先后得 {{ PRIZES.join(' / ') }}</small></h3>
          <div class="ends">
            <div class="fan" :class="{ dull: !ready }">
              <button v-for="camel in hand" :key="camel" type="button" class="slot" :data-hand="camel" :aria-disabled="!ready" :aria-label="`用${nameOfCamel(camel)}做终局押注`" @click="pickFinal(camel)"><BetCard :camel="camel" :picked="choice?.type === 'final' && choice.camel === camel" /></button>
              <small v-if="!hand.length" class="spent">五种颜色都押过了</small>
            </div>
            <div class="heaps">
              <p v-for="pile in PILES" :key="pile" :data-heap="pile"><b>{{ PILE_NAMES[pile] }}<em class="num">{{ shown.finals[pile].length }}</em></b>
                <span class="line-up"><i v-for="(b, i) in shown.finals[pile]" :key="i" :class="{ own: b.seat === session.mySeat }" :data-tip="`第 ${i + 1} 张|${nameOf(b.seat)}${b.camel === null ? '，押的是谁还不知道' : `押${nameOfCamel(b.camel)}`}${b.delta === null ? '' : `，${b.delta > 0 ? '+' : ''}${b.delta} 枚`}`"><BetCard mini :camel="b.camel" /><small>{{ b.delta === null ? nameOf(b.seat).slice(0, 2) : b.delta > 0 ? `+${b.delta}` : b.delta }}</small></i><small v-if="!shown.finals[pile].length" class="none">还没人押</small></span>
              </p>
            </div>
          </div>
        </div>
        <div class="pane p-tile">
          <h3>我的地形板<small v-if="shown.station !== undefined" data-table-keep data-tip-tap tabindex="0" :data-tip="shown.station ? `沙丘观测站|${cells[shown.station - 1]!.text}` : '沙丘观测站|本赛段已撤标或站点超出终点。'">{{ shown.station ? '第 ' + shown.station + ' 格首踩 2 枚' : '本段休站' }}</small><small v-else>骆驼每停一次得 1 枚</small></h3>
          <div class="sides">
            <button v-for="kind in ([1, -1] as const)" :key="kind" type="button" class="side" :class="{ picked: choice?.type === 'tile' && choice.kind === kind }" :aria-disabled="!ready" :aria-pressed="choice?.type === 'tile' && choice.kind === kind" @click="pickTile(kind)"><TerrainTile :kind="kind" /><span><b>{{ kind > 0 ? '绿洲' : '沙漠' }}</b><small>{{ kind > 0 ? '再走 1 格' : '退 1 格' }}</small></span></button>
          </div>
        </div>
      </section>

      <footer class="bar" data-tour="step-3">
        <p class="say" :class="{ no: !!refusal }" aria-live="polite">{{ tip }}</p>
        <div class="mine">
          <span class="wallet num" data-wallet :data-tip="`${nameOf(who)}的金币|金币最多的人获胜`"><small v-if="session.mySeat === null">{{ nameOf(who) }}</small><GoldCoin /><RollingNumber :key="who" :value="wallet.coins" /><FloatingDelta class="rise" :items="myGains" /></span>
          <span class="holding" data-mine :aria-label="`${nameOf(who)}的押注`">
            <i v-for="(b, i) in wallet.bets" :key="`${b.camel}-${b.value}-${i}`" :data-tip="`${nameOfCamel(b.camel)} ${b.value} 元票|本赛段第一得 ${b.value} 枚，第二得 1 枚，否则扣 1 枚`"><BetCard mini :camel="b.camel" :mark="b.value" /></i>
            <i v-for="b in myFinals" :key="`${b.pile}-${b.i}`" :data-tip="`终局押${PILE_NAMES[b.pile]}|${b.camel === null ? '翻牌前保密' : nameOfCamel(b.camel)}，这一堆的第 ${b.i + 1} 张`"><BetCard mini :camel="b.camel" :mark="b.pile === 'win' ? '冠' : '底'" /></i>
            <small v-if="!hold" class="none">还没有押注</small>
          </span>
        </div>
        <div v-if="ready" class="btns">
          <button v-if="choice" type="button" class="icon-button" aria-label="取消选择" @click="mode === 'tile' && (mode = 'bet'); set(null)"><X :size="19" /></button>
          <UiButton v-if="!choice" variant="primary" @click="act({ type: 'roll' })"><Dices :size="18" />摇金字塔</UiButton>
          <UiButton v-else-if="choice.type === 'bet'" variant="primary" @click="act({ type: 'bet', camel: choice.camel })"><Ticket :size="17" />拿这张票</UiButton>
          <UiButton v-else-if="choice.type === 'tile'" variant="primary" :disabled="choice.at === null || same" @click="placeTile">{{ placeText }}</UiButton>
          <template v-else><UiButton v-for="pile in PILES" :key="pile" variant="primary" @click="act({ type: 'final', camel: choice.camel, pile })">押{{ PILE_NAMES[pile] }}</UiButton></template>
        </div>
      </footer>
    </div>
    <SettleBoard v-if="settle" :settle="settle" :coins="purses" :names="names" :me="session.mySeat" @skip="skip" @close="closeSettle" />
  </div>
</template>

<style scoped>
.cu {
  --sand: #fbedcb; --sand-2: #f2dba9; --sand-line: #b98d4e; --sand-ink: #7a5a22; --dune: #e8c98d;
  position: relative; container: cu / size; height: 100%; overflow: hidden;
}
/* 夜里的沙漠：格子压暗，骆驼的颜色仍然跳得出来 */
[data-theme='dark'] .cu { --sand: #b89a6c; --sand-2: #a6875a; --sand-line: #5f482a; --sand-ink: #2f210d; --dune: #57432c; }
.layout { display: grid; grid-template: "board" minmax(0, 1fr) "dock" auto "bar" auto / minmax(0, 1fr); gap: 8px; height: 100%; padding: 2px 8px max(8px, env(safe-area-inset-bottom)); }
h3 { display: none; }
small { font-size: 11.5px; }

/* ---------------- 赛道：沙丘底纹是一小张矢量图平铺，格子是一块块砂岩板 ---------------- */
.board { grid-area: board; position: relative; min-width: 0; min-height: 0; border-radius: 18px; background: radial-gradient(80% 90% at 50% 45%, #fff6df4d, transparent), url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='120'%3E%3Cg fill='none' stroke-linecap='round'%3E%3Cpath d='M0 26q34-22 68-4t66 2 62-8 64 10M20 70q30-16 62-2t58-2 74 8M-10 104q42-18 84-2t70-4 60-4 66 6' stroke='%23a87c42' stroke-opacity='.3' stroke-width='2.200'/%3E%3Cpath d='M0 32q34-22 68-4t66 2 62-8 64 10M20 76q30-16 62-2t58-2 74 8' stroke='%23fff6df' stroke-opacity='.32' stroke-width='2'/%3E%3C/g%3E%3C/svg%3E"), var(--dune); box-shadow: inset 0 0 0 1.5px var(--ink), 0 3px 0 var(--sand-line); }
/* 顶上留出一截：第一排叠高时不会伸出棋盘。骆驼的层级只在赛道内部比较，不会盖住结算板 */
.field { isolation: isolate; position: absolute; inset: 20px 5px 5px; container: field / size; }
.spot { --x: var(--tx); --y: var(--ty); --f: var(--tf); --r: var(--tr); position: absolute; left: calc(var(--x) / 5 * 100%); top: calc(var(--y) / 5 * 100%); width: 20%; height: 20%; }
.cell { padding: 0; border: 2px solid transparent; border-radius: 12px; background: linear-gradient(var(--sand), var(--sand-2)) padding-box, var(--dune) border-box; box-shadow: inset 0 0 0 1.5px var(--sand-line), inset 0 -4px 0 color-mix(in srgb, var(--sand-line) 34%, transparent); cursor: default; transition: box-shadow .2s, filter .2s; }
.cell b { position: absolute; left: 6px; top: 3px; color: var(--sand-ink); font-size: 11.5px; font-weight: 700; line-height: 1.2; }
.way { position: absolute; inset: 0; display: grid; place-items: center; rotate: calc(var(--r) * 1deg); }
.way::before { content: ''; width: 9px; height: 12px; background: var(--sand-ink); clip-path: polygon(0 0, 45% 0, 100% 50%, 45% 100%, 0 100%, 55% 50%); opacity: .2; }
.can { cursor: pointer; box-shadow: inset 0 0 0 2.5px var(--accent), inset 0 0 14px var(--accent-border); filter: brightness(1.07); }
.aim { box-shadow: inset 0 0 0 3px var(--accent); }
.line { pointer-events: none; height: 0; margin-top: 20cqh; }
.line i { position: absolute; z-index: 1; left: 3px; right: 3px; top: -5px; height: 10px; border: 1.2px solid #211b16; border-radius: 2px; background: repeating-conic-gradient(#fffdf7 0 25%, #211b16 0 50%) 0 0 / 9px 9px; }
.line small { position: absolute; z-index: 1; left: 50%; top: 0; padding: 0 5px; border-radius: 5px; background: #211b16; color: #fff6df; font-size: 11px; font-weight: 650; line-height: 15px; white-space: nowrap; translate: -50% -50%; }

.plot { display: grid; place-items: center; pointer-events: none; }
.slab { position: relative; display: block; width: min(80%, calc(20cqh * .98)); animation: drop .34s var(--ease-spring) backwards; }
@keyframes drop { from { opacity: 0; transform: translateY(-30px) scale(1.2); } }
.slab > small { position: absolute; left: 50%; bottom: -5px; max-width: 112%; overflow: hidden; padding: 0 6px; border-radius: 7px; background: #211b16e6; color: #fff6df; font-size: 11px; font-weight: 600; line-height: 16px; text-overflow: ellipsis; white-space: nowrap; translate: -50% 0; }
.slab > .own { background: var(--accent-solid); color: var(--on-accent); }
.toll { position: absolute; left: 38%; top: 28%; opacity: 0; }
.draft { opacity: .86; }
.leaving { opacity: .35; }

/* 骆驼：位置和层数都是变量，过渡就是走路；同一行里靠下的格子盖住上面的 */
.racer { z-index: calc(10 + var(--y) * 10 + var(--level)); --w: min(20cqw * .66, 20cqh * .86, 88px); pointer-events: none; transition: left var(--stride) ease-in-out, top var(--stride) ease-in-out; }
.stand { --high: calc(var(--w) * .776); --gap: min(var(--high) * .54, 20cqh * .95 / max(var(--size) - 1, 1)); position: absolute; left: 50%; bottom: 7%; width: var(--w); margin-left: calc(var(--w) / -2); transform: translateY(calc(var(--level) * var(--gap) * -1)) scaleX(var(--f)); transition: transform var(--stride) ease-in-out; }
.rogue .stand { transform: translateY(calc(var(--level) * var(--gap) * -1)) scaleX(calc(var(--f) * -1)); }
.bounce { display: block; filter: drop-shadow(0 2px 0 #211b1640); }

/* ---------------- 棋盘中央 ---------------- */
.hub { position: absolute; left: 20%; top: 20%; display: grid; grid-template: "race" auto "tomb" minmax(0, 1fr) "rolled" auto / minmax(0, 1fr); justify-items: center; gap: 4px; width: 60%; height: 60%; padding: 6px 8px; color: var(--hub-ink); --hub-ink: #5b4218; }
[data-theme='dark'] .hub { --hub-ink: #f1dfbb; }
.hub small { color: inherit; font-size: 11.5px; font-weight: 600; line-height: 1.3; white-space: nowrap; }
.word { display: none; }
.race { grid-area: race; display: flex; align-items: center; gap: 4px; }
.hub .race > small { width: 30px; white-space: normal; text-align: center; }
.race ol { display: flex; gap: 3px; margin: 0; padding: 0; list-style: none; }
.race li { position: relative; width: 32px; padding: 9px 2px 1px; border-radius: 8px; }
.race li b { position: absolute; left: 3px; top: 0; font-size: 11px; line-height: 13px; }
.lead { background: #fffdf799; box-shadow: inset 0 0 0 1.5px #c4821a; }
[data-theme='dark'] .lead { background: #fff2de2e; }
.swap-move { transition: transform .34s var(--ease-spring); }
.tomb { grid-area: tomb; place-self: stretch; position: relative; display: grid; place-items: center; min-width: 0; min-height: 0; width: 100%; padding: 0; border: 0; border-radius: 14px; background: none; cursor: default; transition: transform .28s var(--ease-spring); }
.tomb > .pyramid { position: absolute; inset: 0; height: min(100%, var(--tall, 100%)); margin: auto; }
.live { cursor: pointer; }
.live > .pyramid { filter: drop-shadow(0 0 7px #f6d365); }
@media (hover: hover) { .live:hover { transform: scale(1.04); } }
.live:active { transform: scale(.96); }
.fee { position: absolute; right: 2px; bottom: 2px; display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px 1px 3px; border-radius: 99px; background: #211b16e0; color: #fbe3a2; font-size: 12.5px; font-weight: 750; line-height: 18px; --coin: 16px; }
.rolled { grid-area: rolled; display: flex; align-items: center; gap: 7px; }
.dice { display: flex; gap: 4px; }
.die-slot { display: block; width: var(--die, 24px); height: var(--die, 24px); }
.die-slot > * { width: 100%; height: 100%; }
.recap { z-index: 1; grid-area: tomb; place-self: center start; display: grid; justify-items: center; gap: 2px; width: 46px; min-height: 44px; padding: 4px 2px; border: 1.5px solid color-mix(in srgb, var(--hub-ink) 45%, transparent); border-radius: 10px; background: #fff6df59; box-shadow: 0 2px 0 var(--sand-line); color: inherit; font-size: 11px; font-weight: 600; line-height: 1.25; }

.recap:active { transform: translateY(2px); box-shadow: 0 0 0 var(--sand-line); }
[data-theme='dark'] .recap { background: #fff2de24; }

/* ---------------- 押注区 ---------------- */
.dock { grid-area: dock; display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; }
.tabs { flex: none; display: flex; gap: 6px; }
.tabs button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 0 4px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
.tabs [aria-selected='true'] { border-color: var(--accent-border); background: var(--accent-bg); box-shadow: 0 2px 0 var(--accent-border); color: var(--accent); }
.tabs button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.pane { display: none; height: 82px; }
.on-bet .p-bet, .on-final .p-final, .on-tile .p-tile { display: block; }
.slot { display: block; width: 100%; padding: 0; border: 0; background: none; }
.slot[aria-disabled='true'] { cursor: default; }
.tickets { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; height: 100%; }
.column { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.column .slot { flex: 1; min-height: 0; }
.fresh { animation: deal .3s var(--ease-out) backwards; }
@keyframes deal { from { opacity: 0; transform: translateY(8px) scale(.94); } }
.p-bet .bet-card { flex-direction: row; align-items: center; gap: 2px; padding: 2px 6px 3px 8px; --mark: 22px; }
.p-bet .bet-card :deep(.mark) { align-self: center; }
.p-bet .bet-card :deep(.rider) { width: min(62%, 58px); margin: 0; }
.gone { display: grid; place-items: center; height: 100%; border: 1.5px dashed var(--border-strong); border-radius: 10px; color: var(--text); font-size: 12px; }
.takers { flex: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
.takers i { display: block; overflow: hidden; border-radius: 5px; background: var(--surface-3); color: var(--text-h); font-size: 11.5px; font-style: normal; font-weight: 600; line-height: 18px; text-align: center; }
.takers b { display: none; font-weight: 700; }
.takers span { display: block; width: 1.05em; margin: 0 auto; overflow: hidden; white-space: nowrap; }
.takers .vacant { background: var(--surface-2); color: var(--text); font-weight: 500; }
.takers .vacant b { display: inline; font-weight: 500; }
.takers .own { background: var(--accent-solid); color: var(--on-accent); }
/* 第二版每色四张票，占的地方和三张一样 */
.four { grid-template-columns: repeat(4, 1fr); gap: 1px; }
.four i { font-size: 11px; }

.ends { display: grid; grid-template-columns: 214px minmax(0, 1fr); gap: 8px; height: 100%; }
.fan { display: flex; align-items: center; gap: 3px; min-width: 0; }
.fan .slot { flex: 0 0 40px; height: 62px; }
.spent { margin: auto; color: var(--text); text-align: center; }
.heaps { display: grid; grid-template-rows: 1fr 1fr; gap: 4px; min-width: 0; }
.heaps p { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 6px; border-radius: 9px; background: var(--surface-2); }
.heaps p > b { flex: none; color: var(--text-h); font-size: 12px; font-weight: 650; }
.heaps em { margin-left: 4px; color: var(--text); font-style: normal; font-weight: 600; }
.line-up { display: flex; align-items: center; gap: 3px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.line-up i { flex: none; display: flex; flex-direction: column; align-items: center; width: 24px; font-style: normal; }
.line-up .bet-card { width: 20px; height: 20px; padding: 1px; }
.line-up .bet-card :deep(.rider) { margin: auto; }
.line-up small { max-width: 100%; overflow: hidden; color: var(--text-h); font-size: 11px; line-height: 14px; white-space: nowrap; }
.line-up .own small { color: var(--accent); font-weight: 700; }
.none { color: var(--text); white-space: nowrap; }

.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; height: 100%; }
.side { display: flex; align-items: center; justify-content: center; gap: 12px; min-width: 0; padding: 6px 10px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); text-align: left; transition: border-color .2s, box-shadow .2s, transform .28s var(--ease-spring); }
.side:active { transform: translateY(2.5px); box-shadow: 0 0 0 var(--edge-3d); }
.side[aria-disabled='true'] { cursor: default; }
.side > .terrain { flex: none; width: 66px; }
.side b { display: block; color: var(--text-h); font-size: 14px; line-height: 1.35; }
.side small { display: block; color: var(--text); line-height: 1.35; white-space: nowrap; }
.side.picked { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-bg), 0 2.5px 0 2px var(--accent-border); }

/* ---------------- 提示与按钮 ---------------- */
.bar { grid-area: bar; display: grid; grid-template: "say say" minmax(38px, auto) "mine btns" 46px / minmax(0, 1fr) auto; align-items: center; gap: 4px 10px; }
.say { grid-area: say; color: var(--text-h); font-size: 13.5px; line-height: 1.4; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.say.no { color: var(--rose); }
.mine { grid-area: mine; display: flex; align-items: center; gap: 10px; min-width: 0; }
.wallet { position: relative; flex: none; display: inline-flex; align-items: center; gap: 5px; color: var(--text-h); font-size: 20px; font-weight: 750; --coin: 24px; }
.wallet small { max-width: 48px; overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.wallet .rise { left: calc(100% + 6px); top: 14px; }
.holding { display: flex; align-items: center; gap: 4px; min-width: 40px; min-height: 40px; padding: 3px 2px; overflow-x: auto; scrollbar-width: none; }
.holding i { flex: none; width: 27px; height: 34px; font-style: normal; }
.btns { grid-area: btns; display: flex; align-items: center; gap: 6px; }
.btns > .ui-button { padding: 0 16px; }

/* 平板竖屏：中央的名次、骰子跟着放大 */
@container cu (min-width: 600px) and (max-aspect-ratio: 1/1) {
  .field { inset: 34px 8px 8px; }
  .hub { padding: 16px; --die: 36px; }
  .tomb { --tall: 240px; }
  .hub .race > small { width: auto; }
  .word { display: inline; }
  .race, .rolled { gap: 12px; }
  .race li { width: 50px; padding-top: 12px; }
  .hub small, .recap { font-size: 13px; }
  .recap { width: 60px; }
}
/* 横向空间充足：赛道换成 6 × 4 */
@container cu (min-aspect-ratio: 1/1) {
  .spot { --x: var(--wx); --y: var(--wy); --f: var(--wf); --r: var(--wr); left: calc(var(--x) / 6 * 100%); top: calc(var(--y) / 4 * 100%); width: calc(100% / 6); height: 25%; }
  .line { height: 0; margin-top: 25cqh; }
  .slab { width: min(80%, calc(25cqh * .98)); }
  .racer { --w: min(16.66cqw * .66, 25cqh * .8); }
  .stand { --gap: min(var(--high) * .54, 25cqh * .92 / max(var(--size) - 1, 1)); }
  .hub { left: 16.66%; top: 25%; width: 66.66%; height: 50%; grid-template: "tomb race" 1fr "tomb rolled" 1fr / minmax(0, 1fr) auto; gap: 6px 14px; align-items: center; }
  .race { align-self: end; }
  .hub .race > small { width: auto; }
  .race, .rolled { flex-direction: column; }
  .word { display: inline; }
  .rolled { align-self: start; gap: 3px; }
}
/* 手机横屏：左赛道，右押注 */
@container cu (max-height: 479.98px) and (min-aspect-ratio: 1/1) {
  .layout { grid-template: "board dock" minmax(0, 1fr) "board bar" auto / minmax(0, 1fr) minmax(0, 272px); gap: 6px 10px; padding: 0 10px max(6px, env(safe-area-inset-bottom)); }
  .field { inset: 16px 4px 4px; }
  .hub { grid-template: "race race" auto "tomb rolled" minmax(0, 1fr) / minmax(0, 1fr) auto; padding: 1px 5px 3px; gap: 3px 8px; --die: 23px; }
  .race { flex-direction: row; }
  .hub .race > small { width: 30px; }
  .hub .word, .rolled > small { display: none; }
  .race li { width: 30px; }
  .rolled { align-self: center; }
  .dice { display: grid; grid-template-columns: repeat(3, auto); }
  /* 左边让给「上赛段结算」，金字塔不会被挡住 */
  .tomb > .pyramid { left: 44px; }
  .recap { min-height: 48px; padding: 2px 0; }
  .tabs button { gap: 4px; font-size: 13px; }
  .pane { flex: 1; height: auto; min-height: 0; }
  .tickets, .ends, .sides { max-height: 96px; }
  .ends { grid-template-columns: minmax(0, 1fr); grid-template-rows: 1fr 40px; gap: 5px; }
  .fan { gap: 6px; }
  .fan .slot { flex: 0 1 48px; height: 100%; }
  .heaps { grid-template: 1fr / 1fr 1fr; }
  .side { flex-direction: column; gap: 3px; padding: 4px; text-align: center; }
  .side > .terrain { width: 52px; }
  .bar { grid-template-rows: minmax(36px, auto) 44px; gap: 2px 6px; }
  .say { font-size: 12.5px; }
  .btns > .ui-button { min-height: 42px; padding: 0 12px; }
}
/* 桌面：押注、终局、地形板全部摊开 */
@container cu (min-width: 820px) and (min-height: 480px) {
  .layout { grid-template: "board dock" minmax(0, 1fr) "bar bar" auto / minmax(0, 1fr) 316px; gap: 14px 18px; padding: 6px 18px 16px; }
  .field { inset: 34px 10px 10px; }
  .cell { border-width: 3px; border-radius: 16px; }
  .cell b { left: 10px; top: 7px; font-size: 14px; }
  .way::before { width: 14px; height: 18px; }
  .line small { padding: 0 8px; font-size: 12px; line-height: 18px; }
  .line i { top: -7px; height: 14px; background-size: 12px 12px; }
  .slab > small { font-size: 12.5px; line-height: 19px; }
  .hub { grid-template: "race race" auto "tomb tomb" minmax(0, 1fr) "rolled rolled" auto / minmax(0, 1fr); justify-items: center; gap: 8px; padding: 14px 20px; --die: 36px; }
  .hub small { font-size: 13px; }
  .race { align-self: auto; gap: 4px; }
  .race ol { gap: 8px; }
  .race li { width: 54px; padding: 12px 5px 3px; border-radius: 11px; }
  .race li b { left: 6px; top: 2px; font-size: 12.5px; }
  .rolled { flex-direction: row; gap: 14px; }
  .dice { gap: 7px; }
  .tomb { --tall: 190px; }
  .fee { right: calc(50% - 158px); bottom: 8px; padding: 3px 11px 3px 5px; font-size: 15px; --coin: 20px; }
  .recap { gap: 4px; width: 62px; padding: 8px 4px; font-size: 12.5px; }
  .dock { gap: 14px; overflow-y: auto; scrollbar-width: none; }
  .tabs { display: none; }
  .pane, .on-bet .p-bet, .on-final .p-final, .on-tile .p-tile { display: block; flex: none; height: auto; padding: 14px 14px 16px; border: 1.5px solid var(--border); border-radius: 18px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); }
  h3 { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 11px; font-size: 14.5px; }
  h3 small { color: var(--text); font-size: 12px; font-weight: 450; }
  .tickets { gap: 7px; height: auto; }
  .column { gap: 7px; }
  .column .slot { flex: none; height: 76px; }
  .p-bet .bet-card { flex-direction: column; align-items: center; padding: 4px 4px 7px; --mark: 24px; }
  .p-bet .bet-card :deep(.mark) { align-self: flex-start; padding-left: 4px; }
  .p-bet .bet-card :deep(.rider) { width: 44px; margin-top: auto; }
  .takers { grid-template-columns: 1fr; gap: 3px; }
  .takers i { display: flex; gap: 4px; padding: 0 5px; font-size: 12px; line-height: 21px; }
  .four { gap: 2px; }
  .four i { line-height: 15.5px; }
  .takers b, .takers .vacant b { display: inline; }
  .takers span { flex: 1; width: auto; min-width: 0; margin: 0; text-overflow: ellipsis; text-align: left; }
  .ends { grid-template-columns: minmax(0, 1fr); gap: 10px; height: auto; }
  .fan { gap: 7px; min-height: 62px; }
  .fan .slot { flex: 0 0 51px; height: 62px; }
  .heaps { grid-template-rows: auto auto; gap: 6px; }
  .heaps p { min-height: 46px; padding: 3px 11px; gap: 11px; }
  .heaps p > b { font-size: 13px; }
  .line-up { gap: 5px; }
  .line-up i { width: 28px; }
  .line-up .bet-card { width: 23px; height: 23px; }
  .sides { height: auto; gap: 10px; }
  .side { gap: 9px; padding: 9px 8px; }
  .side > .terrain { width: 58px; }
  .bar { grid-template: "mine say btns" 52px / auto minmax(0, 1fr) auto; gap: 20px; padding: 0 4px; }
  .say { font-size: 15.5px; }
  .mine { gap: 16px; max-width: 420px; }
  .wallet { font-size: 26px; --coin: 32px; }
  .holding { padding-left: 14px; border-left: 1.5px solid var(--border-strong); }
  .btns { gap: 10px; }
  .btns > .ui-button { min-height: 48px; padding: 0 24px; font-size: 15px; }
}
/* 桌面矮一些时收紧右栏，三块都不用滚动 */
@container cu (min-width: 820px) and (min-height: 480px) and (max-height: 690px) {
  .dock { gap: 10px; }
  .pane, .on-bet .p-bet, .on-final .p-final, .on-tile .p-tile { padding: 10px 14px 11px; }
  h3 { margin-bottom: 8px; }
  .column { gap: 5px; }
  .column .slot { height: 62px; }
  .p-bet .bet-card { padding-bottom: 5px; }
  .p-bet .bet-card :deep(.rider) { width: 36px; }
  .takers i { line-height: 18px; }
  .four i { font-size: 11.5px; line-height: 13.5px; }
  .fan { min-height: 54px; }
  .fan .slot { height: 54px; }
  .ends { gap: 7px; }
  .heaps { gap: 5px; }
  .heaps p { min-height: 42px; }
  .side { padding: 7px 8px; }
}
@container cu (min-width: 1000px) and (min-height: 700px) { .layout { grid-template-columns: minmax(0, 1fr) 340px; } .fan .slot { flex-basis: 55px; height: 68px; } .column .slot { height: 82px; } }
.column { position: relative; }
.solo-count { position: absolute; top: 0; right: 0; z-index: 2; color: var(--text-h); background: var(--surface); border-radius: 5px; padding: 1px 3px; font-size: 11px; }
</style>
