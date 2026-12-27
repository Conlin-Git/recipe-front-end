<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import PanZoom from '../../components/games/PanZoom.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import Assets from './Assets.vue'
import Board from './Board.vue'
import Console from './Console.vue'
import { BOARD, GROUP_NAMES, isLot, JAIL, STATION, UTILITY } from './data'
import Deed from './Deed.vue'
import Dice from './Dice.vue'
import DrawnCard from './DrawnCard.vue'
import { lotOps, type Op } from './ops'
import { renewalGroup, BAIL, canOffer, rentOf, SALARY, type Bundle, type MonopolyAction, type MonopolyState } from './rules'
import TradeDialog from './TradeDialog.vue'
import { BOARD_SIZE, fill, levelText, money, SEAT_COLORS } from './ui'

const props = defineProps<{ session: GameSession<MonopolyState, MonopolyAction> }>()

// ---------------- 演出队列：画面展示 shown，动画放完才追上真实状态 ----------------

const shown = shallowRef(props.session.state)
/** 演出中棋子的临时位置；没有演出时一律以状态为准 */
const walking = ref<Record<Seat, number>>({})
const dice = ref(props.session.state.dice)
const rolling = ref(false)
const drawn = ref<{ deck: 0 | 1; id: number } | null>(null)
const floats = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
const hop = ref(0)
const settled = ref(true)
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: MonopolyState }> = []
/** 每次强制同步加一，正在进行的演出发现编号变了就停下 */
let run = 0
let latest: MonopolyState | null = null
let floatId = 0
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (ms: number, fn: () => void) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
// 积压多了就加速，追上对局进度
const pause = (ms: number) => new Promise<void>((resolve) => later(queue.length > 2 ? ms * 0.35 : queue.length > 1 ? ms * 0.65 : ms, resolve))

function snap(state: MonopolyState) {
  run++
  queue.length = 0
  shown.value = state
  walking.value = {}
  dice.value = state.dice
  rolling.value = false
  settled.value = true
}
props.session.onEvents((events, state) => {
  latest = state
  if (document.hidden || reducedMotion()) { for (const e of events) if (e.type === 'dice') play('dice'); snap(state); return }
  // 落后太多（设备卡顿、对局推进很快）就不补演了
  if (queue.length > 7) { snap(state); return }
  queue.push({ events, state })
  if (settled.value) void perform()
})
// 没有伴随事件的状态变化（断线重连、复盘拖动）：直接落到终点
watch(() => props.session.state, (state) => { if (state !== latest) { latest = state; snap(state) } })
const onHide = () => { if (document.hidden && !settled.value) snap(props.session.state) }
onMounted(() => document.addEventListener('visibilitychange', onHide))
onBeforeUnmount(() => { run++; timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', onHide) })

async function perform() {
  const own = ++run
  settled.value = false
  while (queue.length) {
    const { events, state } = queue.shift()!
    for (const e of events) { await show(e); if (own !== run) return }
    shown.value = state
    dice.value = state.dice
    walking.value = {}
    await nextTick()
  }
  settled.value = true
}
const coin = (seat: Seat | null) => root.value?.querySelector(`[data-coin="${seat ?? 'bank'}"]`) ?? null
async function show(e: GameEvent) {
  switch (e.type) {
    case 'dice':
      drawn.value = null
      rolling.value = true
      play('dice')
      vibrate(12)
      await pause(620)
      dice.value = e.dice
      rolling.value = false
      return pause(180)
    case 'move':
      for (const [i, at] of (e.path as number[]).entries()) {
        walking.value = { ...walking.value, [e.seat]: at }
        hop.value++
        play('step', i)
        await pause(e.path.length > 12 ? 70 : 130)
      }
      return pause(120)
    case 'jail': walking.value = { ...walking.value, [e.seat]: JAIL }; play('alarm'); vibrate(40); return pause(420)
    case 'free': play('success'); return
    case 'card':
      drawn.value = { deck: e.deck, id: e.id }
      play('card')
      later(3600, () => { if (drawn.value?.id === e.id) drawn.value = null })
      return pause(1000)
    case 'pay': {
      play('coin')
      for (const [seat, sign] of [[e.from, -1], [e.to, 1]] as const) if (seat !== null) {
        const id = ++floatId
        floats.value = [...floats.value, { id, seat, amount: sign * e.amount }]
        later(1300, () => { floats.value = floats.value.filter((f) => f.id !== id) })
      }
      const fly = () => { const to = coin(e.to); void flyTo(coin(e.from), to, { duration: 520, catcher: to?.closest('.chip-p, .bank') }) }
      fly()
      later(110, fly)
      return pause(300)
    }
    case 'own': play('stamp'); vibrate(10); return pause(150)
    case 'build': play('wood'); return pause(120)
    case 'sell': play('slide'); return
    case 'mortgage': case 'redeem': play('card'); return
    case 'auction': play('pop'); return pause(200)
    case 'bid': play('tick'); return
    case 'offer': play('pop'); return
    case 'accept': play('success'); return pause(200)
    case 'reject': play('slide'); return
    case 'debt': play('error'); return
    case 'bankrupt': play('alarm'); vibrate([40, 40, 80]); return pause(500)
  }
}

// ---------------- 交互 ----------------

const s = computed(() => shown.value)
const names = computed(() => props.session.players.map((p) => p.name))
const me = computed(() => props.session.mySeat)
const positions = computed(() => s.value.players.map((p, seat) => walking.value[seat] ?? p.pos))
const playable = computed(() => props.session.mode !== 'replay' && me.value !== null && s.value.phase !== 'over')
const can = computed(() => playable.value && settled.value && props.session.isMyTurn)
const directory = ref(false)
const deeds = BOARD.flatMap((space, at) => isLot(space) ? [{ at, name: space.name }] : [])
const inspect = ref<number | null>(null)
const act = (action: MonopolyAction) => { if (can.value && !props.session.busy) { inspect.value = null; props.session.dispatch(action) } }
const viewing = ref<Seat>(me.value ?? 0)
watch(me, (seat) => { if (seat !== null) viewing.value = seat })
watch(() => can.value && (s.value.phase === 'debt' || s.value.phase === 'claim'), (on) => { if (on && me.value !== null) viewing.value = me.value })
const trading = ref(false)
/** 刚在地契上盖房、抵押过：动画放完后让地契继续开着，方便接着操作 */
let keep = false
watch(can, (on) => { if (on && !keep) inspect.value = null; if (on) keep = false; else trading.value = false })
function operate(type: Op['type']) { const at = inspect.value; if (at === null || !can.value || props.session.busy) return; keep = true; props.session.dispatch({ type, at }) }
/** 从地契发起交易时预选这块地 */
const pick = ref<number | null>(null)
const tradeWith = computed(() => (pick.value === null ? viewing.value : s.value.owner[pick.value] ?? viewing.value))
const dealable = computed(() => can.value && me.value !== null && canOffer(s.value, me.value) && inspect.value !== null && s.value.owner[inspect.value] != null)
function openTrade(at: number | null) { pick.value = at; trading.value = true; if (at !== null) inspect.value = null }
function send(to: Seat, give: Bundle, want: Bundle) { trading.value = false; act({ type: 'offer', to, give, want }) }
/** 棋盘格的悬停说明：地价、现在的过路费、特殊格规则 */
const SPECIAL: Record<string, string> = { go: `经过或停在这里，领 ${money(SALARY)}`, jail: '路过是探监，不受影响；被抓进来才算坐牢', parking: '歇一回合脚，什么都不会发生', police: `直接进监狱，不领起点的钱。掷双数、付 ${money(BAIL)} 或用出狱卡离开`, chance: '抽一张机会卡：可能移动、得钱或罚款', fate: '抽一张命运卡：多半和钱有关' }
const tips = computed(() => BOARD.map((space, at) => {
  if (!isLot(space)) return `${space.name}|${space.kind === 'tax' ? `停在这里付 ${money(space.amount!)}` : SPECIAL[space.kind]}`
  const owner = s.value.owner[at], rent = space.group === UTILITY ? `骰子点数 ×${rentOf(s.value, at, 1) || space.rent[0]}` : money(owner == null ? space.rent[0]! : rentOf(s.value, at, 0))
  const state = owner == null ? `无主，买下要 ${money(space.price)}` : `${names.value[owner]}的地${space.group < STATION ? `，${levelText(s.value.houses[at]!)}` : ''}`
  const renewal = s.value.renewal && space.group === renewalGroup(s.value) ? s.value.renewal.paidRound === s.value.round ? '翻修已返。' : `本组首次盖普通房屋返 ${money(s.value.renewal.amount)}。 ` : ''
  return `${space.name} · ${GROUP_NAMES[space.group]}|${renewal}${state}。${s.value.mortgaged[at] ? '抵押中，不收过路费' : `过路费 ${rent}`}`
}))
const lot = computed(() => s.value.forSale ?? s.value.auction?.at ?? null)
const focus = computed(() => inspect.value ?? lot.value)

// ---------------- 布局：宽屏左右分栏，竖屏上下分栏 ----------------

const size = ref({ w: 0, h: 0 })
let observer: ResizeObserver | null = null
onMounted(() => { observer = new ResizeObserver(([entry]) => { size.value = { w: entry!.contentRect.width, h: entry!.contentRect.height } }); observer.observe(root.value!) })
onBeforeUnmount(() => observer?.disconnect())
const wide = computed(() => size.value.w > size.value.h * 1.08)
const boardPx = computed(() => (wide.value ? Math.min(size.value.h, size.value.w - 280) : Math.min(size.value.w, size.value.h * 0.54)))
/** 棋盘够大时，行动区直接放进棋盘中央 */
const roomy = computed(() => boardPx.value >= 600)
const consoleProps = computed(() => ({ s: s.value, me: me.value, names: names.value, can: can.value, busy: props.session.busy, playable: playable.value, dice: dice.value, rolling: rolling.value, drawn: drawn.value }))
</script>

<template>
  <div ref="root" class="mp" :class="{ wide, short: wide && size.h < 430 }">
    <div class="boardbox" data-tour="step-2" :style="{ width: `${boardPx}px`, height: `${boardPx}px` }">
      <PanZoom v-slot="{ scale }" :width="BOARD_SIZE" :height="BOARD_SIZE" :padding="4">
        <Board :tips="tips" :s="s" :positions="positions" :names="names" :focus="focus" :turn="s.turn" :hop="hop" @inspect="inspect = inspect === $event ? null : $event">
          <!-- 中央内容按真实像素排版，不随棋盘缩小 -->
          <div class="center" :style="{ width: `${736 * scale}px`, height: `${736 * scale}px`, transform: `scale(${1 / scale})` }">
            <Console v-if="roomy" v-bind="consoleProps" roomy @act="act" @trade="openTrade(null)" />
            <Deed v-else-if="lot !== null && !rolling" :key="lot" class="deal" :at="lot" :s="s" :names="names" compact />
            <template v-else>
              <Dice :values="dice" :rolling="rolling" :size="Math.min(46, boardPx * 0.13)" />
              <DrawnCard v-if="drawn" :key="`${drawn.deck}-${drawn.id}`" v-bind="drawn" small />
              <ul v-else class="log"><li v-for="(l, i) in s.log.slice(-3).reverse()" :key="s.log.length - i"><i v-if="l.seat !== null" :style="{ background: SEAT_COLORS[l.seat] }" />{{ l.seat === null ? '' : names[l.seat] }} {{ fill(l.text, names) }}</li></ul>
            </template>
          </div>
        </Board>
      </PanZoom>
      <Transition name="pop"><div v-if="inspect !== null" class="peek"><Deed :at="inspect" :s="s" :names="names" :ops="lotOps(s, me, can, inspect)" :trade="dealable" :busy="session.busy" :compact="boardPx < 430" @op="operate" @trade="openTrade(inspect)" /><button class="icon-button close" type="button" aria-label="关闭地契" @click="inspect = null"><X :size="18" /></button></div></Transition>
    </div>
    <BaseDialog :open="directory" title="按棋盘顺序查看地契" @close="directory = false">
      <div class="deeds">
        <button v-for="d in deeds" :key="d.at" type="button" @click="directory = false; inspect = d.at">{{ d.at }} · {{ d.name }}</button>
      </div>
    </BaseDialog>
    <div class="panel">
      <button type="button" class="deed-index" @click="directory = true">全部地契</button>
      <Console v-if="!roomy" v-bind="consoleProps" :roomy="false" @act="act" @trade="openTrade(null)" />
      <Assets data-tour="step-3" v-model="viewing" :s="s" :me="me" :names="names" :can="can" :busy="session.busy" :floats="floats" @act="act" @inspect="inspect = $event" />
    </div>
    <TradeDialog v-if="me !== null" :open="trading" :s="s" :me="me" :names="names" :busy="session.busy" :first="tradeWith" :pick="pick" @close="trading = false" @send="send" />
  </div>
</template>

<style scoped>
/* 棋盘专用的一组颜色：浅色是旧地契纸面配手账城市地图，深色是胡桃木格面配夜里的地图 */
.mp {
  --mp-board-bg: #6b4a2e; --mp-line: #5a4a3a; --mp-tile-bg: #fffaf0; --mp-felt-a: #e3edd2; --mp-felt-b: #cddfbd; --mp-felt-ink: #2b2a1c; --mp-felt-ink-2: #55583f; --mp-emblem: #3f5a3c;
  --mp-road: #fbf5e2; --mp-road-edge: #9aa67f; --mp-river: #b4d3da; --mp-park: #b5d09d; --mp-block: #efdcb8;
  --mp-ink: #211b16; --mp-ink-2: #6f6152; --mp-icon: #4a3d31; --mp-orange: #c96a1c; --mp-blue: #2d6699; --mp-tan: #a8741a; --mp-red: #d0452a; --mp-cell: #e9a55f; --mp-bars: #4b3017;
  --mp-hatch-a: #e7decb; --mp-hatch-b: #988c7d; --mp-hover: rgba(33, 27, 22, .06); --mp-gold: #b98a2e;
}
[data-theme='dark'] .mp {
  --mp-board-bg: #0f0b08; --mp-line: #63523f; --mp-tile-bg: #2b241e; --mp-felt-a: #2c3428; --mp-felt-b: #222a21; --mp-felt-ink: #f3ecdc; --mp-felt-ink-2: #bdb79f; --mp-emblem: #b9cfa0;
  --mp-road: #3a4233; --mp-road-edge: #4b5440; --mp-river: #2c444b; --mp-park: #32452f; --mp-block: #3f3a2b;
  --mp-ink: #f3e9d8; --mp-ink-2: #b3a48f; --mp-icon: #d9cab3; --mp-orange: #eb9550; --mp-blue: #7fb2dc; --mp-tan: #e0b25c; --mp-red: #ef7552; --mp-cell: #9c5f2c; --mp-bars: #1d1108;
  --mp-hatch-a: #3d342b; --mp-hatch-b: #7d6d5a; --mp-hover: rgba(255, 242, 222, .07); --mp-gold: #d8b45c;
}
.mp { display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; padding: 0 8px max(8px, env(safe-area-inset-bottom)); overflow: hidden; }
.mp.wide { flex-direction: row; align-items: flex-start; justify-content: center; gap: 12px; padding: 4px 12px max(10px, env(safe-area-inset-bottom)); }
.boardbox { position: relative; flex: none; }
/* 资产列表至少留一段高度；放不下时整个面板滚动，任何内容都够得着 */
.panel { flex: 1; display: flex; flex-direction: column; gap: 10px; width: 100%; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-top: 6px; }
.wide .panel { max-width: 340px; height: 100%; }
.short .panel { max-width: 500px; }
.panel :deep(.console) { flex: none; }
.panel :deep(.assets) { flex: 1 0 auto; height: 0; min-height: min(270px, 100%); }
.short .panel :deep(.assets) { height: auto; }
.center { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 6px; transform-origin: 0 0; }
.log { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; color: var(--mp-felt-ink-2); font-size: 12px; line-height: 1.45; text-align: center; text-wrap: balance; }
.log i { display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; }
.log li:not(:first-child) { opacity: .65; }
.deal { max-width: 262px; animation: rise .34s var(--ease-spring); }
@keyframes rise { from { transform: translateY(20px) scale(.86); opacity: 0; } }
.peek { position: absolute; z-index: 4; left: 50%; top: 50%; width: min(286px, 78%); transform: translate(-50%, -50%); }
.close { position: absolute; right: -14px; top: -14px; border: 1.5px solid var(--border-strong); border-radius: 50%; background: var(--surface); color: var(--text-h); box-shadow: var(--shadow-2); }
.close:hover { background: var(--surface-2); }
.pop-enter-active { transition: transform .34s var(--ease-spring), opacity .15s; }
.pop-leave-active { transition: opacity .12s; }
.pop-enter-from { transform: translate(-50%, -44%) scale(.86); opacity: 0; }
.pop-leave-to { opacity: 0; }
.deeds { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.deeds button, .deed-index { flex: none; min-height: var(--tap-min, 44px); border: 1px solid var(--border-strong); border-radius: 10px; background: var(--surface); color: var(--text-h); }
</style>
