<script setup lang="ts">
import { Banknote, Dices, Flame, HandCoins } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import CasinoCard from './CasinoCard.vue'
import { outlook, same } from './explain'
import FlatDie from './FlatDie.vue'
import RoyalChip from './RoyalChip.vue'
import { afterPlacement, swappedCasinos, nudgeSources, cash, CASINOS, CHIP_VALUE, chipsOf, force, handLeft, passBlock, rolled, ROUNDS, type CasinoResult, type Hand, type LvAction, type LvState, type Payout } from './rules'
import { casinoName, diceVars } from './theme'
import { fresh, settlePace, STEP } from './timing'
import TumbleDie from './TumbleDie.vue'

const props = defineProps<{ session: GameSession<LvState, LvAction>; conn: unknown }>()

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<LvState>(props.session.state)
const animating = ref(false)
const rolling = ref(false)
/** 每掷一次加一，骰子据此重新挂载并翻滚；spin 是翻滚毫秒数，0 表示直接摆好 */
const rollId = ref(0)
const spin = ref(0)
/** 正被押出去的那一堆：副本在飞，原件先隐去 */
const leaving = ref(0)
/** 正在结算的赌场、正在相撞的赌场、钞票正退回牌堆的赌场；0 表示没有 */
const stage = ref(0)
const clash = ref(0)
const returning = ref(0)
const clashMs = ref(STEP.clash)
/** 正在结算的赌场里已经飞走的钞票 */
const gone = ref<number[]>([])
const news = ref('')
/** 刚刚谁花筹码跳过 */
const passed = ref('')
const banner = ref('')
const gains = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: LvState }> = []
let alive = true
let gainId = 0
const delays = new Map<ReturnType<typeof setTimeout>, () => void>()
function later(ms: number, fn: () => void, cancel = () => {}) {
  if (!alive) return cancel()
  const timer = setTimeout(() => { delays.delete(timer); if (alive) fn() }, ms)
  delays.set(timer, cancel)
}
onBeforeUnmount(() => {
  alive = false
  queue.length = 0
  for (const [timer, cancel] of delays) { clearTimeout(timer); cancel() }
  delays.clear()
})
/** 积压的回合加快演出，不让人干等 */
const pace = () => (queue.length > 4 ? 0.4 : queue.length > 2 ? 0.65 : 1)
const wait = (ms: number) => new Promise<void>(resolve => later(ms * pace(), resolve, resolve))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让牌局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration: duration * pace(), catcher: to?.closest('[data-wallet]') }), wait(duration + 160)])
const find = (selector: string) => root.value?.querySelector(selector) ?? null

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (state && !animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    for (const e of events) {
      // 页面在后台，或积压太多：不演了，直接追上
      if (document.hidden || queue.length > 7) break
      await perform(e, state)
      if (!alive) return
    }
    stage.value = clash.value = returning.value = leaving.value = spin.value = 0
    rolling.value = false
    gone.value = []
    news.value = banner.value = passed.value = ''
    shown.value = state
  }
  animating.value = false
  if (props.session.state) shown.value = props.session.state
}
function edit(change: (s: LvState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as LvState; change(s); shown.value = s }
function gain(seat: Seat, amount: number) {
  const id = ++gainId
  gains.value = [...gains.value, { id, seat, amount }]
  later(1100, () => { gains.value = gains.value.filter((g) => g.id !== id) })
}

async function perform(e: GameEvent, state: LvState) {
  const mine = e.seat === props.session.mySeat
  switch (e.type) {
    case 'roll':
      picked.value = 0
      spin.value = 1000 * pace()
      rollId.value++
      rolling.value = true
      edit((s) => { s.turn = e.seat; s.phase = 'place'; s.roll = { own: e.own, neutral: e.neutral, ...(e.big ? { big: e.big } : {}) } })
      play('dice')
      if (mine) vibrate([10, 60, 10])
      await wait(1000)
      if (!alive) return
      rolling.value = false
      spin.value = 0
      break
    case 'place': {
      picked.value = 0
      stage.value = e.face
      await wait(mine ? 60 : 320)
      if (!alive) return
      play('slide')
      const landing = fly(find(`[data-group="${e.face}"] .pile`), find(`[data-casino="${e.face}"] [data-pit]`), 520)
      leaving.value = e.face
      await landing
      if (!alive) return
      play('wood')
      if (mine) vibrate(10)
      edit((s) => {
        const casino = s.casinos[e.face - 1]!, { dice } = casino, hand = s.hands[e.seat]!
        dice[e.seat]! += force(e as unknown as Hand)
        if (e.big) { casino.big?.push(e.seat); hand.big = false }
        dice[s.n]! += e.neutral
        if (e.nudgeFrom && s.nudgeLeft) {
          s.nudgeLeft[e.seat] = false
          s.chips[e.seat]!--
        }
        if (s.swap) s.swap.placed++
        hand.own -= e.own
        hand.neutral -= e.neutral
        s.roll = null
        s.phase = 'roll'
      })
      leaving.value = 0
      await wait(260)
      if (!alive) return
      stage.value = 0
      break
    }
    case 'swap':
      edit((s) => { s.casinos = swappedCasinos(s.casinos) })
      passed.value = `${e.pair[0]} 号与 ${e.pair[1]} 号换了头钞`
      play('card')
      await wait(700)
      if (!alive) return
      passed.value = ''
      break
    case 'pass':
      picked.value = 0
      play('coin')
      if (mine) vibrate(10)
      passed.value = `${nameOf(e.seat)}花 1 枚筹码跳过，骰子留着`
      edit((s) => { s.chips[e.seat]!--; s.roll = null; s.phase = 'roll' })
      gain(e.seat, -CHIP_VALUE)
      await wait(900)
      if (!alive) return
      passed.value = ''
      break
    case 'settle': await settle(e.casinos, e.round); break
    case 'round':
      shown.value = state
      banner.value = `第 ${e.round} 轮 · ${nameOf(e.seat)}先手`
      play('card')
      await wait(1300)
      if (!alive) return
      banner.value = ''
      break
    case 'over': shown.value = state; play('combo', 6); await wait(500); break
  }
}

/** 逐座赌场：同数相撞消散，剩下的按名次把钞票领回钱包 */
async function settle(casinos: CasinoResult[], round: number) {
  const k = settlePace(casinos)
  clashMs.value = STEP.clash * k * pace()
  news.value = `第 ${round} 轮结算`
  for (const [i, c] of casinos.entries()) {
    if (!alive || document.hidden) return
    const face = i + 1
    gone.value = []
    if (c.dice.some((d) => d)) {
      stage.value = face
      news.value = report(face, c)
      await wait(STEP.open * k)
      if (!alive) return
      if (c.tied.length) {
        clash.value = face
        play('stamp')
        if (props.session.mySeat !== null && c.tied.includes(props.session.mySeat)) vibrate([20, 40, 20])
        await wait(STEP.clash * k)
        if (!alive) return
        edit((s) => { for (const party of c.tied) s.casinos[i]!.dice[party] = 0 })
        clash.value = 0
      }
      for (const [rank, pay] of c.pays.entries()) await payOut(face, rank, pay, STEP.pay * k)
      if (c.back.length) { returning.value = face; await wait(STEP.back * k) }
    } else {
      returning.value = face
      await wait(STEP.empty * k)
      if (!alive) return
    }
    edit((s) => { s.casinos[i] = { bills: [], dice: c.dice.map(() => 0) }; s.deckLeft += c.back.length })
    returning.value = 0
  }
  stage.value = 0
}
async function payOut(face: number, rank: number, { party, bill }: Payout, ms: number) {
  if (!alive) return
  const discard = party === shown.value.n
  const landing = fly(find(`[data-casino="${face}"] [data-bill="${rank}"] .note`), find(discard ? '[data-discard]' : `[data-wallet="${party}"] .cash`), ms * 0.8)
  gone.value = [...gone.value, rank]
  await landing
  if (!alive) return
  edit((s) => { (discard ? s.discard : s.wallets[party]!).push(bill) })
  if (discard) play('slide')
  else { play('coin'); gain(party, bill) }
  await wait(ms * 0.2)
  if (!alive) return
}

// ---------------- 称呼 ----------------
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (party: number) => (party >= shown.value.n ? '搅局骰' : party === props.session.mySeat && !shared.value ? '我' : props.session.players[party]?.name ?? `玩家 ${party + 1}`)
const fill = (text: string) => text.replace(/@(\d+)/g, (_, seat: string) => nameOf(Number(seat)))
/** 结算时念出这座赌场发生了什么 */
function report(face: number, c: CasinoResult): string {
  const counts = [...new Set(c.tied.map((i) => c.dice[i]!))].sort((a, b) => b - a)
  const off = counts.map((d) => `${c.tied.filter((i) => c.dice[i] === d).map(nameOf).join('、')}${same(shown.value)} ${d} 颗，抵消`)
  const paid = c.pays.map((p) => (p.party === shown.value.n ? `搅局骰赢的 ${p.bill} 万弃掉` : `${nameOf(p.party)}拿走 ${p.bill} 万`))
  return `${casinoName(face)}：${[...off, ...(paid.length ? paid : ['没人拿到钱'])].join('；')}`
}

// ---------------- 操作 ----------------
const me = computed(() => props.session.mySeat)
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
const placing = computed(() => ready.value && shown.value.phase === 'place')
const picked = ref(0)
const borrowed = ref<number>()
const sources = computed(() => placing.value && picked.value ? nudgeSources(shown.value, shown.value.turn, picked.value) : [])
const nudgeFrom = computed(() => sources.value.includes(borrowed.value!) ? borrowed.value : undefined)
const nextGroup = computed(() => rolled(shown.value, picked.value, nudgeFrom.value))
watch(picked, () => { borrowed.value = undefined }, { flush: 'sync' })
/** 一堆骰子逐颗列出来：大骰子最前，然后是自己的，搅局骰在后 */
const diceOf = (h: Hand) => [...Array.from({ length: h.own }, (_, i) => ({ party: shown.value.turn as number, big: !!h.big && !i })), ...Array.from({ length: h.neutral }, () => ({ party: shown.value.n, big: false }))]
/** 掷出的骰子按点数归堆 */
const groups = computed(() => {
  const s = shown.value
  if (!s.roll) return []
  return Array.from({ length: CASINOS }, (_, i) => ({ face: i + 1, ...rolled(s, i + 1) })).filter((g) => handLeft(g) > 0).map((g) => ({ ...g, dice: diceOf(g) }))
})
/** 还没掷的骰子，摆在托盘里等着 */
const idle = computed(() => (shown.value.phase === 'roll' ? diceOf(shown.value.hands[shown.value.turn]!) : []))
const option = (face: number) => (placing.value ? groups.value.find((g) => g.face === face) ?? null : null)
const pendingAt = (face: number) => { const g = picked.value === face ? option(face) : null; return g && me.value !== null ? { ...nextGroup.value, seat: me.value } : null }
// 只掷出一种点数时没得选，直接替玩家选好；轮次变化时清掉旧选择
watch([placing, groups], () => { picked.value = placing.value && groups.value.length === 1 ? groups.value[0]!.face : 0 }, { immediate: true })

function act(action: LvAction) { if (ready.value) props.session.dispatch(action) }
/** 点一下预览，再点一下同一堆（或同一座赌场）就押下 */
function choose(face: number) {
  if (!option(face)) return
  if (picked.value === face) return place()
  picked.value = face
  play('tick')
}
/** 开了筹码房规才显示跳过；不能跳时说明原因 */
const passing = computed(() => (ready.value && shown.value.chips?.length ? { left: chipsOf(shown.value, shown.value.turn), blocked: passBlock(shown.value, shown.value.turn) } : null))
function place() { if (picked.value) act({ type: 'place', face: picked.value, ...(nudgeFrom.value ? { nudgeFrom: nudgeFrom.value } : {}) }) }

// ---------------- 展示 ----------------
/** 终局停在最后一次结算的样子，方便回看谁拿了什么 */
const board = computed(() => (shown.value.phase === 'over' && shown.value.last ? shown.value.last.casinos : shown.value.casinos))
const preview = computed(() => placing.value && picked.value && shown.value.swap?.placed === 2 ? afterPlacement(shown.value) : null)
const swapText = computed(() => {
  const swap = shown.value.swap
  if (!swap || shown.value.phase === 'over') return ''
  return swap.placed < 3 ? `再押 ${3 - swap.placed} 次换票` : '已换票'
})
const rules = computed(() => {
  const s = shown.value
  const small = board.value.flatMap((c, i) => c.smallFirst ? [i + 1] : [])
  return [
    ...(small.length ? [`少先 ${small.join('、')} 号，同数抵消后少的先领`] : []),
    ...(s.swapNight ? [s.swap ? `${s.swap.pair.join('、')} 号${s.swap.placed >= 3 ? '已换票' : '第三次押下后换票'}` : '第 2、4 轮换票，同额时不换'] : []),
    ...(s.nudgeLeft ? ['借一步，每人整局可花 1 筹码挪一颗相邻普通骰'] : []),
  ]
})
const settling = computed(() => !!news.value)
const standingOf = (seat: Seat) => shown.value.income.map((round) => round[seat]!)
const privateCash = (seat: Seat) => shown.value.secretCash && shown.value.phase !== 'over' && (shared.value || seat !== me.value)
const walletTip = (seat: Seat) => {
  if (privateCash(seat)) return nameOf(seat) + ' · 现金保密|四轮结束后一起公开账本'
  const rounds = standingOf(seat), h = shown.value.hands[seat]!
  return `${nameOf(seat)} · ${cash(shown.value, seat)} 万|手上还有 ${h.own} 颗骰子${h.big ? '（大骰子还在）' : ''}${h.neutral ? `和 ${h.neutral} 颗搅局骰` : ''}，共 ${shown.value.wallets[seat]!.length} 张钞票${shown.value.chips?.length ? `、${chipsOf(shown.value, seat)} 枚筹码（每枚算 1 万）` : ''}。${rounds.length ? rounds.map((v, i) => `第 ${i + 1} 轮 ${v} 万`).join('，') : '还没有进账'}`
}
const tip = computed(() => {
  const s = shown.value
  if (news.value) return news.value
  if (passed.value) return passed.value
  if (banner.value) return `${banner.value}，新的钞票已经摆好`
  if (s.phase === 'over') return '四轮结束，赌场上留着最后一次结算的结果'
  if (props.session.mode === 'replay') return fresh(s) ? `第 ${s.last!.round} 轮进账：${s.income.at(-1)!.map((v, i) => `${nameOf(i)} ${v} 万`).join('，')}` : `${nameOf(s.turn)}${s.phase === 'roll' ? '准备掷骰子' : '选择押哪个点数'}`
  if (rolling.value) return `${nameOf(s.turn)}掷骰子`
  if (!ready.value) return stage.value ? `${nameOf(s.turn)}押到${casinoName(stage.value)}` : `等${nameOf(s.turn)}${s.phase === 'roll' ? '掷骰子' : '选点数'}`
  const who = shared.value ? nameOf(s.turn) : '你'
  if (s.phase === 'roll') return `轮到${who}：掷出手上全部骰子`
  if (picked.value) return `${nudgeFrom.value ? `${nudgeFrom.value}→${picked.value} 花 1 筹码 · ` : ''}${preview.value ? '换后 · ' : ''}${fill(outlook(s, s.turn, picked.value, nudgeFrom.value))}`
  return `${who}来选：点一堆骰子，看看押下去的结果`
})
/** 桌面上每轮进账的小格子 */
const roundCells = (seat: Seat) => Array.from({ length: ROUNDS }, (_, i) => shown.value.income[i]?.[seat] ?? null)
</script>

<template>
  <div ref="root" class="lv" :style="{ '--clash': `${clashMs}ms` }">
    <div class="layout" :class="{ replay: session.mode === 'replay' }">
      <section class="wallets" :class="{ five: shown.n > 4, loans: shown.nudgeLeft }" :style="{ '--n': shown.n }" data-tour="step-3" aria-label="各位玩家的现金与骰子">
        <div v-for="(_, seat) in shown.wallets" :key="seat" class="wallet" :class="{ on: shown.turn === seat && shown.phase !== 'over' && !settling, mine: seat === me }" :style="diceVars(seat, shown.n)" :data-wallet="seat" :data-tip="walletTip(seat)">
          <b class="name"><span>{{ nameOf(seat) }}</span>
            <span v-if="shown.nudgeLeft" class="tag step-token" tabindex="0" data-table-keep data-tip-tap
              :data-tip="`借一步 · ${nameOf(seat)}|先选目标堆，再点「借」从相邻点数挪 1 颗自己的普通骰。押下时花 1 筹码，整局一次。${!shown.nudgeLeft[seat] ? '已使用。' : !chipsOf(shown, seat) ? '筹码不足。' : ''}`">{{ shown.nudgeLeft[seat] && chipsOf(shown, seat) ? '借 1' : '借 0' }}</span>
          </b>
          <span v-if="privateCash(seat)" class="cash num">?</span><span v-else class="cash num"><RollingNumber :value="cash(shown, seat)" /><small>万</small><FloatingDelta class="gain" :items="gains.filter((g) => g.seat === seat)" /></span>
          <span class="left num" :class="{ out: !handLeft(shown.hands[seat]!) }">
            <FlatDie :value="5" :big="shown.hands[seat]!.big" />{{ shown.hands[seat]!.own }}
            <span v-if="shown.neutral" class="white" :style="diceVars(shown.n, shown.n)"><FlatDie :value="5" />{{ shown.hands[seat]!.neutral }}</span>
            <span v-if="shown.chips?.length" class="chips"><RoyalChip :size="14" />{{ chipsOf(shown, seat) }}</span>
          </span>
          <span v-if="!privateCash(seat)" class="rounds num" aria-hidden="true"><i v-for="(v, i) in roundCells(seat)" :key="i" :class="{ now: v === null && i === shown.round - 1 }"><small>{{ i + 1 }} 轮</small>{{ v ?? '·' }}</i></span>
        </div>
      </section>

      <section class="strip" data-tour="step-2" aria-label="六座赌场">
        <CasinoCard
          v-for="(casino, i) in board" :key="i" :face="i + 1" :casino="casino" :projected="preview?.[i]?.bills" :n="shown.n" :round="shown.round" :me="me" :name-of="nameOf"
          :can="handLeft((placing && picked === i + 1 ? nextGroup : option(i + 1)) ?? { own: 0, neutral: 0 })" :picked="placing && picked === i + 1" :pending="pendingAt(i + 1)" :lit="stage === i + 1" :dim="(settling && stage !== i + 1) || (placing && !option(i + 1))"
          :clash="clash === i + 1" :gone="stage === i + 1 ? gone : []" :returning="returning === i + 1" :blocked="placing && !option(i + 1) ? `这次没有掷出 ${i + 1} 点，不能押这里` : ''" @choose="choose(i + 1)"
        />
      </section>

      <section class="tray" data-tour="step-1" aria-label="骰盘">
        <div class="bank num">
          <b>第 {{ shown.round }} 轮<small>共 {{ ROUNDS }} 轮</small></b>
          <span v-if="rules.length" class="tag lv-summary" tabindex="0" data-table-keep data-tip-tap :data-tip="`本局扩展|${rules.join('。')}`">{{ swapText || `扩展 ${rules.length}` }}</span>
          <span data-deck data-tip="牌堆|剩下的钞票。没人拿走的会放回牌堆底"><Banknote :size="15" />剩 {{ shown.deckLeft }} 张</span>
          <span v-if="shown.neutral" data-discard data-tip="弃掉的钞票|搅局骰赢走的钱，不再回到游戏里"><Flame :size="15" />弃 {{ shown.discard.length }} 张</span>
        </div>
        <div class="felt" :class="{ hot: ready && shown.phase === 'roll' }">
          <p v-if="settling || shown.phase === 'over'" class="caption"><HandCoins :size="22" />{{ settling ? '按骰子数发钱' : '对局结束' }}</p>
          <div v-else-if="groups.length" :key="`roll-${rollId}`" class="groups">
            <button
              v-for="g in groups" :key="g.face" type="button" class="group" :class="{ on: picked === g.face, chosen: !ready && stage === g.face, away: leaving === g.face }" :data-group="g.face" :disabled="!placing"
              :aria-label="`${g.face} 点，${g.own} 颗${g.big ? '，有大骰子' : ''}${g.neutral ? `和 ${g.neutral} 颗搅局骰` : ''}`" :aria-pressed="picked === g.face" @click="choose(g.face)"
            ><span class="pile"><TumbleDie v-for="(d, i) in g.dice" :key="i" :value="g.face" :index="i + g.face" :spin="spin" :big="d.big" :style="diceVars(d.party, shown.n)" /></span></button>
          </div>
          <div v-else key="idle" class="groups waiting"><TumbleDie v-for="(d, i) in idle" :key="i" :value="(i % 6) + 1" :index="i" :spin="0" :big="d.big" :style="diceVars(d.party, shown.n)" /></div>
        </div>
      </section>

      <footer class="act" :class="{ borrowing: sources.length }">
        <p aria-live="polite" :data-tip="tip" data-tip-tap>{{ tip }}</p>
        <div v-if="sources.length" class="nudges">
          <UiButton v-for="from in sources" :key="from" :data-nudge="from" data-table-keep size="sm" :aria-pressed="from === nudgeFrom"
            :aria-label="`${nudgeFrom === from ? '取消' : '花 1 筹码'}从 ${from} 点借到 ${picked} 点`" @click="borrowed = borrowed === from ? undefined : from">{{ from === nudgeFrom ? '撤' : '借' }}{{ from }}</UiButton>
        </div>
        <span v-if="passing && !nudgeFrom" class="pass" data-pass data-tip-tap :data-tip="passing.blocked ? `不能跳过|${passing.blocked}` : '花 1 枚筹码跳过|这次不押骰子，手上的骰子留着；筹码终局时每枚算 1 万'"><UiButton :disabled="!!passing.blocked" :aria-label="`花 1 枚筹码跳过，剩 ${passing.left} 枚`" @click="act({ type: 'pass' })"><RoyalChip :size="19" /><span class="long">花 1 筹码</span>跳过<small class="num">剩 {{ passing.left }}</small></UiButton></span>
        <UiButton v-if="ready && shown.phase === 'roll'" variant="primary" @click="act({ type: 'roll' })"><Dices :size="18" />掷 {{ idle.length }} 颗</UiButton>
        <UiButton v-else-if="placing" variant="primary" :disabled="!picked" @click="place">{{ picked ? `押下 ${handLeft(nextGroup)} 颗` : '先选一堆' }}</UiButton>
      </footer>
    </div>
    <p v-if="banner" class="banner" role="status">{{ banner }}</p>
  </div>
</template>

<style scoped>
.lv { container: lv / size; position: relative; height: 100%; overflow: hidden; }
.layout { display: grid; grid-template: "wallets" auto "strip" minmax(0, 1fr) "tray" auto "act" auto / minmax(0, 1fr); gap: 7px; height: 100%; max-width: 1320px; margin: 0 auto; padding: 4px 8px max(6px, env(safe-area-inset-bottom)); }

.wallets { grid-area: wallets; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 5px; }
.wallet { position: relative; display: grid; grid-template: "name cash" auto "left left" auto / minmax(0, 1fr) auto; align-items: center; gap: 1px 4px; min-width: 0; padding: 4px 6px 4px 8px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: linear-gradient(90deg, var(--fill) 3px, var(--surface) 3px) no-repeat border-box; box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s, box-shadow .2s; }
.wallet.on { border-color: var(--fill); box-shadow: 0 0 0 1.5px var(--fill), 0 0 12px -2px var(--gold); }
.name { grid-area: name; overflow: hidden; font-size: 12.5px; font-weight: 600; line-height: 1.45; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.wallet.mine .name { font-weight: 750; }
.cash { grid-area: cash; position: relative; font-size: 15px; font-weight: 750; line-height: 1.3; color: var(--text-h); white-space: nowrap; }
.cash small { margin-left: 1px; font-size: 11px; font-weight: 600; color: var(--text); }
/* 钱包贴着顶边，往上飘会被裁掉，改从数字下方起飞 */
.gain { top: 26px; }
.left { grid-area: left; display: flex; align-items: center; gap: 2px; font-size: 13px; line-height: 17px; color: var(--text-h); }
/* 钱包窄，大骰子在这里只镶金边、不放大 */
.left > .flat-die { width: 1em; height: 1em; }
.white { display: inline-flex; align-items: center; gap: 2px; margin-left: 3px; }
.left.out { opacity: .45; }
.rounds { display: none; }

.strip { grid-area: strip; position: relative; display: grid; grid-template: repeat(3, minmax(0, 1fr)) / repeat(2, minmax(0, 1fr)); gap: 7px; min-height: 0; }
/* 抹茶绒布铺在六座赌场底下，压一圈烫金虚线；伸出边界一点，不占版面 */
.strip::before { content: ''; position: absolute; z-index: 0; inset: -5px; border: 1.5px solid var(--ink); border-radius: 17px; background: var(--baize); }
.strip > * { position: relative; }
.lv { --baize: repeating-linear-gradient(45deg, #fffdf70b 0 1px, transparent 1px 3px), radial-gradient(90% 80% at 50% 30%, #4a8f6b, transparent), #2d7353; }
[data-theme='dark'] .lv { --baize: repeating-linear-gradient(45deg, #fffdf708 0 1px, transparent 1px 3px), radial-gradient(90% 80% at 50% 30%, #356d50, transparent), #1f523a; }

.tray { grid-area: tray; position: relative; z-index: 2; display: grid; grid-template-columns: 68px minmax(0, 1fr); gap: 8px; min-width: 0; }
.bank { display: flex; flex-direction: column; justify-content: center; gap: 5px; font-size: 12px; line-height: 1.3; color: var(--text); white-space: nowrap; }
.bank b { font-size: 14px; font-weight: 700; color: var(--text-h); }
.bank b small { display: block; font-size: 11px; font-weight: 500; color: var(--text); }
.bank span { display: flex; align-items: center; gap: 4px; }
.felt { display: grid; place-items: center; min-width: 0; height: 98px; padding: 4px; border: 1.5px solid var(--ink); border-radius: 14px; outline: 1.2px dashed #f6d365b3; outline-offset: -6px; background: var(--baize); box-shadow: inset 0 3px 7px #0f2a1c66; transition: outline-color .2s, box-shadow .2s; }
.felt.hot { outline-color: #f6d365; box-shadow: inset 0 3px 7px #0f2a1c66, 0 0 0 3px #f6d36566; }
.groups { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5px; font-size: 25px; }
.waiting { gap: 7px; max-width: 100%; opacity: .7; transition: opacity .2s; }
.hot .waiting { opacity: 1; }
.group { display: grid; place-items: center; min-width: 41px; min-height: 41px; padding: 5px 6px; border: 1.5px solid transparent; border-radius: 11px; background: none; font-size: inherit; line-height: 1; transition: border-color .2s, background-color .2s, box-shadow .2s, transform .28s var(--ease-spring); }
.group:enabled { border-color: #211b16; background: #f8efdb; box-shadow: 0 2.5px 0 var(--ivory-edge); cursor: pointer; }
[data-theme='dark'] .group:enabled { background: #ddd2bc; box-shadow: 0 2.5px 0 #a4967d; }
.group:enabled:active { transform: translateY(2.5px); box-shadow: none; }
@media (hover: hover) { .group:enabled:hover:not(:active) { transform: translateY(-2px); } }
.group.on, .group.chosen { border-color: #211b16; background: #fff3cf; box-shadow: 0 0 0 2.5px #d94a2b, 0 0 16px 2px #f6d365; }
.group.on:enabled:not(:active) { transform: translateY(-3px); }
.away .pile { visibility: hidden; }
.pile { display: flex; gap: .16em; }
.caption { display: flex; align-items: center; gap: 9px; font-size: 14.5px; font-weight: 600; color: #fbf1dc; }
.caption svg { color: var(--gold); }

.act { grid-area: act; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 48px; }
.act p { flex: 1; min-width: 0; display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 14px; line-height: 1.45; color: var(--text-h); }
.act :deep(button) { flex: none; min-width: 112px; }
.act .pass :deep(button) { min-width: 0; padding-inline: 13px; } .act .pass :deep(button:disabled) { pointer-events: none; } .pass small { font-size: 12px; font-weight: 400; color: var(--text); } .long { display: none; }
.chips { display: inline-flex; align-items: center; gap: 2px; margin-left: 3px; }

.banner { position: absolute; z-index: 6; left: 50%; top: 42%; padding: 14px 30px; border: 2px solid var(--ink); border-radius: 16px; outline: 1.5px dashed #a63218; outline-offset: -8px; background: linear-gradient(#f0cf95, #dcab66); color: #211b16; font-size: 20px; font-weight: 800; white-space: nowrap; pointer-events: none; translate: -50% -50%; box-shadow: 0 4px 0 var(--wood-dark), 0 0 30px -4px #f6d365, var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .banner { animation: flash 1.3s var(--ease-out) both; } }
@keyframes flash { 0% { opacity: 0; transform: scale(.7); } 18% { opacity: 1; transform: scale(1.05); } 28%, 82% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-12px); } }

/* 竖屏坐满五人时每格很窄：名字、现金、骰子和筹码各占一行 */
@container lv (max-width: 559px) {
  /* 四人开了搅局骰和筹码时一格要放三组数字，收紧一点才不会顶出边框 */
  .wallets:has(> :nth-child(4)) .left { gap: 1px; font-size: 12px; } .wallets:has(> :nth-child(4)) .left .royal-chip { width: 12px; height: 12px; }
  .five .wallet { grid-template: "name name" auto "cash cash" auto "left left" auto / minmax(0, 1fr); gap: 0; }
  .five .cash { justify-self: start; } .five .gain { top: 8px; }
}
/* 竖屏复盘：底部控制条占掉一截高度，骰盘压成一行（复盘时不用点），把空间留给赌场 */
@container lv (orientation: portrait) and (max-width: 559px) and (max-height: 460px) {
  .layout { gap: 5px; padding-block: 2px 4px; }
  .strip { gap: 5px; }
  .tray { grid-template-columns: auto minmax(0, 1fr); }
  .bank span, .bank b small { display: none; }
  .felt { height: 38px; padding: 2px; border-radius: 10px; }
  .groups { flex-wrap: nowrap; gap: 4px; font-size: 18px; }
  .waiting { gap: 4px; }
  .group { min-width: 0; min-height: 0; padding: 3px 4px; border-radius: 8px; }
  .act { min-height: 0; }
  .act p { font-size: 12.5px; -webkit-line-clamp: 1; }
}
/* 手机横屏：左边六座赌场，右边骰盘和按钮 */
@container lv (orientation: landscape) and (max-height: 500px) {
  .layout { grid-template: "wallets wallets" auto "strip tray" minmax(0, 1fr) "strip act" auto / minmax(0, 1fr) 216px; gap: 5px 10px; padding: 2px 8px max(4px, env(safe-area-inset-bottom)); }
  .strip { grid-template: repeat(2, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr)); gap: 6px; }
  .wallet { grid-template: "name left cash" auto / minmax(0, 1fr) auto auto; gap: 7px; padding-block: 3px; }
  .tray { grid-template-rows: auto minmax(0, 1fr); grid-template-columns: minmax(0, 1fr); gap: 3px; }
  .bank { flex-direction: row; align-items: center; justify-content: space-between; line-height: 1.2; }
  .bank b small { display: none; }
  .felt { height: auto; min-height: 0; padding: 1px 3px; }
  .groups { font-size: 22px; gap: 3px; }
  .group { min-width: 40px; min-height: 40px; padding: 4px; }
  /* 同一堆的骰子半叠着放，十二颗也只占两排 */
  .group .pile { gap: 0; }
  .group .pile > * + * { margin-left: -.35em; }
  .act { flex-direction: column; align-items: stretch; justify-content: flex-end; gap: 3px; min-height: 78px; }
  .act p { flex: 1 1 auto; font-size: 12.5px; line-height: 1.38; }
  .act :deep(button) { min-height: 40px; }
}
/* 横屏复盘只剩一条窄带：六座赌场排成一行，掷了什么由下方的解说说明 */
@container lv (orientation: landscape) and (max-height: 215px) {
  .layout.replay { grid-template: "wallets" auto "strip" minmax(0, 1fr) / minmax(0, 1fr); }
  .replay .strip { grid-template: minmax(0, 1fr) / repeat(6, minmax(0, 1fr)); gap: 5px; }
  .replay .tray, .replay .act { display: none; }
}
/* 桌面与平板 */
@container lv (min-width: 720px) and (min-height: 501px) {
  .layout { gap: 14px; padding: 6px 20px 16px; }
  .wallets { gap: 12px; }
  .wallet { grid-template: "name cash" auto "left cash" auto "rounds rounds" auto / minmax(0, 1fr) auto; gap: 3px 10px; padding: 9px 14px 10px 17px; border-radius: 15px; background: linear-gradient(90deg, var(--fill) 6px, var(--surface) 6px) no-repeat border-box; }
  .name { font-size: 15px; }
  .cash { font-size: 27px; line-height: 1.1; }
  .cash small { margin-left: 3px; font-size: 13px; }
  .gain { top: 44px; }
  .left { font-size: 15px; gap: 5px; }
  .white { gap: 5px; margin-left: 9px; }
  .rounds { grid-area: rounds; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin-top: 3px; }
  .rounds i { display: flex; align-items: baseline; justify-content: space-between; gap: 3px; padding: 1px 6px; border-radius: 6px; background: var(--surface-2); font-size: 12.5px; font-style: normal; font-weight: 650; color: var(--text-h); white-space: nowrap; }
  .rounds small { font-size: 11px; font-weight: 500; color: var(--text); }
  .rounds .now { box-shadow: inset 0 0 0 1px var(--border-strong); }
  .strip { grid-template: repeat(2, minmax(0, 1fr)) / repeat(3, minmax(0, 1fr)); gap: 14px; }
  .tray { grid-template-columns: 112px minmax(0, 1fr); gap: 16px; }
  .bank { gap: 7px; font-size: 13.5px; }
  .bank b { font-size: 18px; }
  .bank b small { display: inline; margin-left: 7px; font-size: 12.5px; }
  .felt { height: 104px; border-radius: 18px; }
  .groups { gap: 9px; font-size: 34px; flex-wrap: nowrap; }
  .waiting { gap: 12px; }
  .group { padding: 9px 10px; border-radius: 14px; }
  .act { min-height: 50px; }
  .act p { font-size: 16px; }
  .act :deep(button) { min-width: 148px; }
  .act .pass :deep(button) { padding-inline: 18px; } .long { display: inline; margin-right: -5px; }
  .chips { gap: 5px; margin-left: 9px; }
  .banner { padding: 20px 46px; font-size: 28px; }
}
/* 桌面但偏窄：十二颗骰子排不下一行时缩小一档 */
@container lv (min-width: 720px) and (max-width: 980px) and (min-height: 501px) { .groups { font-size: 28px; gap: 6px; } .group { padding: 8px 7px; } }

/* 桌边的剩余次数和总览沿用全局标签，详情交给 TipLayer。 */
.loans .name { display: flex; align-items: center; justify-content: space-between; gap: 2px; }
.loans .name > span:first-child { min-width: 0; text-overflow: ellipsis; overflow: hidden; }
.step-token, .bank .lv-summary { display: inline-flex; align-items: center; flex: none; padding: 1px 3px; font-size: 11px; line-height: 1.4; white-space: nowrap; color: var(--accent); background: var(--surface-2); border-radius: 6px; cursor: help; }
.bank .lv-summary { white-space: normal; }
.nudges { display: flex; flex: none; gap: 4px; }
.act .nudges :deep(button) { min-width: 40px; padding-inline: 5px; }
.act .nudges :deep(button[aria-pressed='true']) { background: var(--accent-solid); color: var(--on-accent); }
@media (hover: hover) {
  .step-token:hover, .bank .lv-summary:hover { box-shadow: inset 0 0 0 1px var(--accent); }
}
@container lv (max-width: 719px) {
  .loans .wallet { grid-template: "name name" auto "left left" auto "cash cash" auto / minmax(0, 1fr) auto; padding: 2px 4px 2px 5px; }
  .wallet .left, .wallet .white, .wallet .chips { gap: 1px; margin-left: 0; }
  .loans .left { font-size: 11px; }
  .loans .cash { font-size: 12px; line-height: 1.1; }
  .act.borrowing { flex-wrap: wrap; gap: 4px; }
  .act.borrowing p { flex: 1 0 100%; min-width: 100%; font-size: 12px; }
  .act.borrowing :deep(button) { min-width: 0; padding-inline: 8px; }
  .act.borrowing .pass :deep(button) { padding-inline: 7px; }
  .act.borrowing .pass small { display: none; }
}
@container lv (max-width: 400px) {
  .wallet .left { font-size: 11px; }
  .wallet .chips :deep(.royal-chip) { width: 11px; height: 11px; }
  .group .pile { gap: 0; }
  .group .pile > * + * { margin-left: -.3em; }
  .groups { font-size: 21px; gap: 4px; }
  .group { min-width: 32px; min-height: 34px; padding: 3px; }
  .waiting { gap: 3px; }
}
/* 实战即使比复盘还矮也保留右侧操作区，来源和主要操作各占一行。 */
@container lv (orientation: landscape) and (max-height: 500px) {
  .layout:not(.replay) { grid-template: "wallets wallets" auto "strip tray" minmax(0, 1fr) "strip act" auto / minmax(0, 1fr) clamp(150px, 32%, 232px); gap: 4px 8px; padding: 2px 6px 4px; }
  .strip { gap: clamp(4px, 1.5vmin, 7px); }
  .strip::before { inset: -3px; }
  .wallets { gap: 3px; }
  .wallet, .loans .wallet { grid-template: "name left cash" auto / minmax(0, 1fr) auto auto; padding: 2px 4px 2px 6px; gap: 3px; }
  .wallet .left, .wallet .chips, .wallet .white { font-size: 11px; margin-left: 0; gap: 1px; }
  .wallet .cash, .wallet .name { font-size: 12px; }
  .wallet .chips :deep(.royal-chip) { width: 11px; height: 11px; }
  .bank span[data-discard], .bank:has(.lv-summary) span[data-deck] { display: none; }
  .bank b { font-size: clamp(11px, 4vmin, 14px); }
  .bank .lv-summary { white-space: nowrap; padding-block: 0; }
  .groups { font-size: clamp(15px, 6vmin, 22px); gap: 3px; }
  .group { min-width: 33px; min-height: clamp(26px, 10vmin, 40px); padding: 3px; }
  .group .pile > * + * { margin-left: -.48em; }
  .act, .act.borrowing { flex-direction: row; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 3px; min-height: 0; }
  .act p, .act.borrowing p { flex: 0 0 100%; min-width: 100%; font-size: clamp(11px, 3.8vmin, 13px); line-height: 1.3; -webkit-line-clamp: 1; white-space: nowrap; text-overflow: ellipsis; }
  .act .nudges { width: 100%; }
  .act .nudges :deep(button) { flex: 1; min-height: clamp(24px, 10vmin, 36px); }
  .act :deep(button), .act .pass :deep(button) { min-height: clamp(30px, 12vmin, 42px); min-width: 0; padding: 0 6px; font-size: clamp(12px, 4.2vmin, 14px); gap: 3px; }
  .act .pass small { display: none; }
  .act :deep(.primary) { flex: 1; }
}
@container lv (orientation: landscape) and (max-width: 670px) {
  .five .wallet, .wallets:has(> :nth-child(4)) .wallet { grid-template: "name cash" auto "left left" auto / minmax(0, 1fr) auto; gap: 0 1px; padding-block: 1px; }
  .wallet .name, .wallet .cash, .wallet .left { font-size: 11px; line-height: 1.1; }
  .wallet .step-token { font-size: 10px; padding: 0 1px; }
}
@container lv (orientation: landscape) and (max-height: 225px) {
  .wallet, .loans .wallet { padding-block: 1px; }
  .bank, .bank b, .bank .lv-summary { line-height: 1.15; }
  .groups { font-size: 14px; gap: 2px; }
  .group { min-width: 28px; min-height: 22px; padding: 1px 3px; }
  .group.on:enabled:not(:active) { transform: none; }
  .act :deep(button), .act .pass :deep(button) { min-height: 27px; }
  .act .nudges :deep(button) { min-height: 22px; }
  .banner { font-size: 14px; padding: 6px 15px; }
}

@container lv (orientation: landscape) and (max-height: 195px) {
  .layout:not(.replay) { grid-template: "wallets tray" auto "strip tray" minmax(0, 1fr) "strip act" auto / minmax(0, 1fr) clamp(150px, 32%, 232px); }
  .wallets .wallet, .loans .wallet { grid-template: "name cash" auto "left left" auto / minmax(0, 1fr) auto; gap: 0; padding: 1px 3px 1px 5px; }
  .wallet .left, .wallet .name, .wallet .cash { line-height: 1.12; font-size: 11px; }
  .tray { gap: 2px; }
  .group { padding: 1px; min-width: 25px; }
  .bank { line-height: 1; }
  .group .pile > * + * { margin-left: -.52em; }
}
@container lv (orientation: landscape) and (max-height: 160px) {
  .layout:not(.replay) { gap: 2px 6px; }
  .groups { font-size: 13px; gap: 1px; }
  .group { min-height: 20px; padding-block: 0; }
  .act, .act.borrowing { gap: 2px; }
}
.act :deep(button), .act .pass :deep(button) { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
/* 平板坐满五人：一格一百四十来宽，大号现金会压住骰子和筹码 */
@container lv (min-width: 720px) and (max-width: 940px) and (min-height: 501px) {
  .five .wallet { gap: 3px 4px; padding-inline: 14px 8px; }
  .five .cash { font-size: 19px; } .five .cash small { margin-left: 1px; font-size: 11px; }
  .five .left { gap: 3px; font-size: 13px; } .five .chips, .five .white { gap: 2px; margin-left: 3px; }
  .five .rounds { gap: 3px; } .five .rounds i { padding: 1px 3px; font-size: 11.5px; } .five .rounds small { display: none; }
}
</style>
