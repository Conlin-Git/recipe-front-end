<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import PanZoom from '../../components/games/PanZoom.vue'
import { flyTo, reducedMotion } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import Assets from './Assets.vue'
import Board from './Board.vue'
import Console from './Console.vue'
import { DECK_NAME, DECKS, JAIL } from './data'
import Deed from './Deed.vue'
import Dice from './Dice.vue'
import type { Bundle, MonopolyAction, MonopolyState } from './rules'
import TradeDialog from './TradeDialog.vue'
import { BOARD_SIZE, fill, SEAT_COLORS } from './ui'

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
      void flyTo(coin(e.from), coin(e.to), { duration: 520 })
      later(110, () => { void flyTo(coin(e.from), coin(e.to), { duration: 520 }) })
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
const inspect = ref<number | null>(null)
const act = (action: MonopolyAction) => { if (can.value && !props.session.busy) { inspect.value = null; props.session.dispatch(action) } }
const viewing = ref<Seat>(me.value ?? 0)
watch(me, (seat) => { if (seat !== null) viewing.value = seat })
watch(() => can.value && s.value.phase === 'debt', (on) => { if (on && me.value !== null) viewing.value = me.value })
const trading = ref(false)
watch(can, (on) => { if (on) inspect.value = null; else trading.value = false })
function send(to: Seat, give: Bundle, want: Bundle) { trading.value = false; act({ type: 'offer', to, give, want }) }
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
const card = computed(() => (drawn.value ? { name: DECK_NAME[drawn.value.deck], ...DECKS[drawn.value.deck][drawn.value.id]! } : null))
</script>

<template>
  <div ref="root" class="mp" :class="{ wide, short: wide && size.h < 430 }">
    <div class="boardbox" :style="{ width: `${boardPx}px`, height: `${boardPx}px` }">
      <PanZoom v-slot="{ scale }" :width="BOARD_SIZE" :height="BOARD_SIZE" :padding="4">
        <Board :s="s" :positions="positions" :names="names" :focus="focus" :turn="s.turn" :hop="hop" @inspect="inspect = inspect === $event ? null : $event">
          <!-- 中央内容按真实像素排版，不随棋盘缩小 -->
          <div class="center" :style="{ width: `${736 * scale}px`, height: `${736 * scale}px`, transform: `scale(${1 / scale})` }">
            <Console v-if="roomy" v-bind="consoleProps" roomy @act="act" @trade="trading = true" />
            <Deed v-else-if="lot !== null && !rolling" :key="lot" class="deal" :at="lot" :s="s" :names="names" compact />
            <template v-else>
              <Dice :values="dice" :rolling="rolling" :size="Math.min(46, boardPx * 0.13)" />
              <div v-if="card && drawn" :key="`${drawn.deck}-${drawn.id}`" class="card" :class="`d${drawn.deck}`"><small>{{ card.name }}</small>{{ card.text }}</div>
              <ul v-else class="log"><li v-for="(l, i) in s.log.slice(-3).reverse()" :key="s.log.length - i"><i v-if="l.seat !== null" :style="{ background: SEAT_COLORS[l.seat] }" />{{ l.seat === null ? '' : names[l.seat] }} {{ fill(l.text, names) }}</li></ul>
            </template>
          </div>
        </Board>
      </PanZoom>
      <Transition name="pop"><div v-if="inspect !== null" class="peek"><Deed :at="inspect" :s="s" :names="names" /><button class="icon-button close" type="button" aria-label="关闭地契" @click="inspect = null"><X :size="18" /></button></div></Transition>
    </div>
    <div class="panel">
      <Console v-if="!roomy" v-bind="consoleProps" :roomy="false" @act="act" @trade="trading = true" />
      <Assets v-model="viewing" :s="s" :me="me" :names="names" :can="can" :busy="session.busy" :floats="floats" @act="act" @inspect="inspect = $event" />
    </div>
    <TradeDialog v-if="me !== null" :open="trading" :s="s" :me="me" :names="names" :busy="session.busy" :first="viewing" @close="trading = false" @send="send" />
  </div>
</template>

<style scoped>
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
.log { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; color: #2b3d32; font-size: 12px; line-height: 1.45; text-align: center; text-wrap: balance; }
.log i { display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; }
.log li:not(:first-child) { opacity: .65; }
.deal { max-width: 262px; animation: rise .34s var(--ease-spring); }
.card { max-width: 230px; padding: 8px 12px 10px; border-radius: 12px; background: #ffe1c4; color: #4b2a0d; font-size: 13.5px; font-weight: 600; line-height: 1.45; text-align: center; box-shadow: 0 5px 16px #0003; animation: rise .34s var(--ease-spring); }
.card small { display: block; font-size: 12px; opacity: .75; }
.card.d1 { background: #d5e6fb; color: #143456; }
@keyframes rise { from { transform: translateY(20px) scale(.86); opacity: 0; } }
.peek { position: absolute; z-index: 4; left: 50%; top: 50%; width: min(250px, 72%); transform: translate(-50%, -50%); }
.close { position: absolute; right: -14px; top: -14px; border: 1px solid var(--border); border-radius: 50%; background: var(--surface); color: var(--text-h); box-shadow: var(--shadow-2); }
.close:hover { background: var(--surface-2); }
.pop-enter-active { transition: transform .34s var(--ease-spring), opacity .15s; }
.pop-leave-active { transition: opacity .12s; }
.pop-enter-from { transform: translate(-50%, -44%) scale(.86); opacity: 0; }
.pop-leave-to { opacity: 0; }
</style>
