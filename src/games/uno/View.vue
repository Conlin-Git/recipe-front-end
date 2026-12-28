<script setup lang="ts">
import { ArrowRightLeft, Ban, Hand, Megaphone, RefreshCw, X } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { ambient } from '../../design-system/lively'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { useWin } from '../shared/moments'
import { canChoose, canRecolor, cardName, type Color, COLOR_NAMES, COLORS, faceOf, isWild, nextSeat, mustPlay, playable, type UnoAction, type UnoState } from './model'
import Picnic from './Picnic.vue'
import UnoCard from './UnoCard.vue'

const props = defineProps<{ session: GameSession<UnoState, UnoAction> }>()
const root = ref<HTMLElement | null>(null)
const s = computed(() => props.session.state)
/** 观战与复盘时底部固定显示 1 号座位 */
const me = computed(() => props.session.mySeat ?? 0)
const live = computed(() => props.session.mode !== 'replay' && props.session.mySeat !== null && !props.session.result)
const canAct = computed(() => live.value && props.session.isMyTurn && !props.session.busy)
const nameOf = (seat: Seat) => props.session.players[seat]?.name ?? `玩家 ${seat + 1}`
/** 从自己的下家起按座位顺序围坐 */
const rivals = computed(() => {
  const n = s.value.counts.length
  return Array.from({ length: n - 1 }, (_, i) => {
    const seat = (me.value + 1 + i) % n
    const offset = n > 2 ? (i - (n - 2) / 2) / ((n - 2) / 2) : 0
    return { seat, name: nameOf(seat), count: s.value.counts[seat]!, arc: offset * offset }
  })
})
const nextUp = computed(() => nextSeat(s.value, s.value.turn))

// ---- 手牌 ----
const ORDER = '0123456789SRDWF'
const rank = (id: string) => 'rygbw'.indexOf(id[0]!) * 20 + ORDER.indexOf(faceOf(id))
const hand = computed(() => [...s.value.hands[me.value]!].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1)))
const hiddenCount = computed(() => (hand.value.length ? 0 : s.value.counts[me.value]!))
const slots = computed<Array<string | null>>(() => (hiddenCount.value ? Array(hiddenCount.value).fill(null) as null[] : hand.value))
const box = ref<HTMLElement | null>(null)
const size = ref({ w: 360, h: 640, hand: 340 })
let observer: ResizeObserver | null = null
onMounted(() => {
  const measure = () => { size.value = { w: root.value!.clientWidth, h: root.value!.clientHeight, hand: box.value!.clientWidth } }
  observer = new ResizeObserver(measure)
  observer.observe(root.value!)
  observer.observe(box.value!)
})
onBeforeUnmount(() => observer?.disconnect())
const MIN_GAP = 50
const fan = computed(() => {
  const n = slots.value.length
  const width = Math.max(MIN_GAP, Math.round(Math.min(size.value.w * 0.215, size.value.h * 0.165, size.value.h < 420 ? 62 : 104)))
  const room = size.value.hand - width - 28
  const step = Math.min(3.2, 22 / Math.max(1, n))
  // 扇形两端的牌绕下方旋转会向外甩出一截，先把这段留出来；放不下就改成平铺，再放不下才横向滑动
  const swing = Math.sin((step * (n - 1) * Math.PI) / 360) * width * 1.6
  const fanned = n < 2 || (room - swing * 2) / (n - 1) >= MIN_GAP
  const ideal = n > 1 ? (room - (fanned ? swing * 2 : 0)) / (n - 1) : 0
  const gap = Math.max(MIN_GAP, Math.min(width * 0.74, ideal))
  return { width, gap, step: fanned ? step : 0, scroll: n > 1 && ideal < MIN_GAP, total: width + gap * Math.max(0, n - 1), height: width * 1.5 }
})
function place(i: number) {
  const { gap, width, step } = fan.value
  const n = slots.value.length
  const off = i - (n - 1) / 2
  return { left: `${i * gap}px`, width: `${i === n - 1 ? width : gap}px`, '--tilt': `${off * step}deg`, '--sag': `${step ? off * off * Math.min(1.5, 26 / (n * n)) : 0}px`, '--card': `${width}px` }
}

// ---- 出牌 ----
const armed = ref<string | null>(null)
const asking = ref<{ kind: 'color' | 'target'; card: string } | null>(null)
const shout = ref(false)
const usable = computed(() => new Set(!props.session.isMyTurn || s.value.phase === 'choice' || s.value.phase === 'color' ? [] : (s.value.phase === 'drawn' ? [s.value.drawn!] : hand.value).filter((c) => playable(s.value, c))))
watch(() => [s.value.turn, s.value.turns, s.value.phase], () => { armed.value = null; asking.value = null; if (!props.session.isMyTurn) shout.value = false })
const canShout = computed(() => canAct.value && hand.value.length === 2 && usable.value.size > 0)
let pointer = 'mouse'
function tap(card: string | null) {
  if (!card || !canAct.value) return
  if (!usable.value.has(card)) { play('error'); armed.value = null; return }
  // 触屏先抬起再确认，避免叠牌时点错
  if (pointer !== 'mouse' && armed.value !== card) { armed.value = card; play('tick'); return }
  submit(card)
}
function submit(card: string) {
  if (isWild(card) || canRecolor(s.value, card)) { asking.value = { kind: 'color', card }; play('slide'); return }
  if (s.value.options.swap && faceOf(card) === '7' && hand.value.length > 1) {
    if (rivals.value.length > 1) { asking.value = { kind: 'target', card }; play('slide'); return }
    send({ type: 'play', card, target: rivals.value[0]!.seat, uno: shout.value })
    return
  }
  send({ type: 'play', card, uno: shout.value })
}
function send(action: UnoAction) { props.session.dispatch(action) }
function pickColor(color: Color) {
  if (s.value.phase === 'color') send({ type: 'color', color })
  else if (asking.value) send({ type: 'play', card: asking.value.card, color, uno: shout.value })
  asking.value = null
}
function pickTarget(seat: Seat) {
  if (asking.value) send({ type: 'play', card: asking.value.card, target: seat, uno: shout.value })
  asking.value = null
}
function pressUno() {
  if (s.value.open === me.value) send({ type: 'uno' })
  else { shout.value = !shout.value; play('pop') }
}
const mustColor = computed(() => canAct.value && s.value.phase === 'color')
const canDraw = computed(() => canAct.value && s.value.phase === 'play' && !mustPlay(s.value, s.value.turn))
const canCatch = computed(() => live.value && s.value.open !== null && s.value.open !== me.value)

const hint = computed(() => {
  const st = s.value
  if (props.session.result || st.winner !== null || st.halted) return '对局结束'
  if (!live.value || !props.session.isMyTurn) {
    if (live.value && st.open === me.value) return '你只剩一张，快喊 UNO'
    return st.pending ? `等 ${nameOf(st.turn)} 接招，累计 ${st.pending} 张` : `等 ${nameOf(st.turn)} 出牌`
  }
  if (st.phase === 'color') return '首张是变色牌，选一种颜色开局'
  if (armed.value) return isWild(armed.value) ? '再点一次，选颜色' : '再点一次出牌'
  if (st.phase === 'choice') return '留一张，另一张放到牌堆底'
  if (st.phase === 'play' && mustPlay(st, st.turn)) return '牌堆已空，请出牌'
  if (st.phase === 'drawn') return '摸到能出的了，打出还是留着？'
  if (st.pending) return usable.value.size ? `叠上去，或认罚摸 ${st.pending} 张` : `接不上，摸 ${st.pending} 张`
  return usable.value.size ? '轮到你出牌' : '没有能出的，点牌堆摸牌'
})

// ---- 弃牌堆：角度由牌编号推出，重绘时不会跳动 ----
const spin = (id: string) => (([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 1000) / 1000 - 0.5) * 2
const pile = computed(() => s.value.pile.slice(-5).map((id) => ({ id, style: { '--turn': `${spin(id) * 24}deg`, '--dx': `${spin(`${id}x`) * 9}px`, '--dy': `${spin(`${id}y`) * 7}px` } })))

// ---- 动效与音效 ----
interface Effect { key: number; kind: 'plus' | 'skip' | 'reverse' | 'color' | 'word' | 'swap'; text: string; tone: Color | null }
const effect = ref<Effect | null>(null)
const bubble = ref<{ seat: Seat; text: string; key: number } | null>(null)
const flying = ref<{ seat: Seat; card: string } | null>(null)
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))
const at = (selector: string) => root.value?.querySelector(selector) ?? null
const seatEl = (seat: Seat) => at(`[data-seat="${seat}"]`)
let serial = 0
function flash(kind: Effect['kind'], text: string, tone: Color | null) {
  const key = ++serial
  effect.value = { key, kind, text, tone }
  later(() => { if (effect.value?.key === key) effect.value = null }, 580)
}
function say(seat: Seat, text: string) {
  const key = ++serial
  bubble.value = { seat, text, key }
  later(() => { if (bubble.value?.key === key) bubble.value = null }, 1300)
}
/** 摸牌：最多飞 6 张，避免罚很多张时刷屏 */
function deal(e: GameEvent) {
  for (let i = 0; i < Math.min(6, e.count); i++) later(() => { void fly(at('[data-deck] .layer:last-of-type'), seatEl(e.seat), { duration: 380 }); play('card') }, i * 80)
}
/** 打光手牌的那一张：从手里抛起来，慢慢落到牌堆上。放映时长写在样式的 finale 里，SLAM 是拍下去的那一刻 */
const won = useWin(() => props.session)
const SLAM = 1090
const finale = computed(() => won.value && s.value.winner === me.value)
/** 收到动作的当下 won 还没来得及变，自己先判断一次，好把平时的飞牌省掉 */
const closing = (e: GameEvent) => !!props.session.result && props.session.mode !== 'replay' && e.seat === props.session.mySeat && ambient() && !document.hidden
/** 页面在后台时动画不推进，切回来会一次涌出，直接跳过 */
const fly: typeof flyTo = (...args) => (document.hidden ? Promise.resolve() : flyTo(...args))
props.session.onEvents((events) => {
  const wild = events.find((e) => e.type === 'play' && isWild(e.card))
  for (const e of events) {
    if (e.type === 'play') {
      const last = closing(e)
      if (last) vibrate(10)
      else if (e.seat === me.value && at(`[data-card="${e.card}"]`)) void fly(at(`[data-card="${e.card}"]`), at('[data-pile]'), { duration: 400 })
      else {
        flying.value = { seat: e.seat, card: e.card }
        void nextTick(() => { void fly(at('.proxy'), at('[data-pile]'), { duration: 400 }); flying.value = null })
      }
      play('card')
      later(() => { play('stamp'); if (last) vibrate([24, 30, 12]) }, last ? SLAM : 330)
      if (!last && e.seat === props.session.mySeat) vibrate(10)
    }
    if (e.type === 'plus') later(() => flash('plus', `+${e.n}`, wild?.color ?? null), 300)
    if (e.type === 'skip') later(() => { flash('skip', '跳过', null); play('slide') }, 300)
    if (e.type === 'reverse') later(() => { flash('reverse', '反转', null); play('slide') }, 300)
    if (e.type === 'draw') later(() => deal(e), e.why === 'turn' ? 0 : 420)
    if (e.type === 'uno') { say(e.seat, 'UNO!'); play('combo', 5) }
    if (e.type === 'catch') { flash('word', `抓到 ${nameOf(e.target)}`, null); play('error'); vibrate([20, 40, 20]) }
    if (e.type === 'challenge') { flash('word', e.success ? '质疑成功' : '质疑失败', null); play(e.success ? 'success' : 'error') }
    if (e.type === 'swap') later(() => { void fly(seatEl(e.seat), seatEl(e.target)); void fly(seatEl(e.target), seatEl(e.seat)); flash('swap', '换手牌', null); play('slide') }, 320)
    if (e.type === 'rotate') later(() => { flash('swap', '全体传牌', null); play('slide') }, 320)
    if (e.type === 'shuffle') play('slide')
    if (e.type === 'color' || (e === wild && !events.some((x) => x.type === 'plus'))) later(() => { flash('color', COLOR_NAMES[e.color as Color], e.color); play('gem', COLORS.indexOf(e.color)) }, e.type === 'color' ? 0 : 300)
  }
})
</script>

<template>
  <div ref="root" class="uno" :class="[s.color ? `t-${s.color}` : 't-w', { mine: canAct }]">
    <Picnic />
    <div class="table" :class="{ crowd: rivals.length > 4 }">
      <section class="rivals" :class="`n${rivals.length}`" aria-label="对手">
        <article v-for="r in rivals" :key="r.seat" class="rival" :class="{ on: session.active.includes(r.seat), few: r.count <= 2 }" :style="{ '--arc': r.arc }">
          <div class="backs" :data-seat="r.seat">
            <span v-for="i in Math.min(6, r.count)" :key="i" :style="{ '--i': i - (Math.min(6, r.count) + 1) / 2 }"><UnoCard :id="null" /></span>
            <b class="num">{{ r.count }}</b>
          </div>
          <span v-if="flying?.seat === r.seat" class="proxy"><UnoCard :id="flying.card" /></span>
          <!-- 复盘的全明牌视角：把手牌逐张列出来 -->
          <div v-if="session.mode === 'replay' && s.hands[r.seat]!.length" class="laid"><span v-for="id in s.hands[r.seat]" :key="id"><UnoCard :id="id" /></span></div>
          <p><i v-if="!session.result && r.seat === nextUp && s.turn !== r.seat">下家</i><span>{{ r.name }}</span></p>
          <button v-if="canCatch && s.open === r.seat" type="button" class="catch" @click="send({ type: 'catch' })"><Hand :size="16" />抓</button>
          <em v-if="bubble?.seat === r.seat" :key="bubble.key" class="bubble">{{ bubble.text }}</em>
        </article>
      </section>

      <section class="center">
        <svg class="orbit" :class="{ back: s.dir < 0 }" viewBox="0 0 320 200" aria-hidden="true">
          <g><path d="M34 84C52 34 108 12 160 12s108 22 126 72" /><path d="M296 66l-8 26-22-16" /><path d="M286 116c-18 50-74 72-126 72S52 166 34 116" /><path d="M24 134l8-26 22 16" /></g>
        </svg>
        <button type="button" class="deck" :class="{ call: canDraw && !usable.size, open: canDraw }" :disabled="!canDraw" data-deck data-tour="step-2" :aria-label="s.pending ? `摸 ${s.pending} 张` : `摸牌，牌堆剩 ${s.left} 张`" @click="send({ type: 'draw' })">
          <span v-for="i in Math.min(4, Math.max(1, Math.ceil(s.left / 20)))" :key="i" class="layer" :style="{ '--i': i - 1 }"><UnoCard :id="null" /></span>
          <small class="num">{{ s.left }}</small>
          <strong v-if="canDraw">{{ s.pending ? `摸 ${s.pending} 张` : '摸牌' }}</strong>
        </button>
        <div class="pile" :class="{ finale }" data-pile>
          <svg v-if="finale" class="slam" viewBox="-100 -100 200 200" aria-hidden="true"><path v-for="n in 12" :key="n" d="M-3.500-62 0-97 3.500-62Z" :transform="`rotate(${n * 30})`" /></svg>
          <span v-for="p in pile" :key="p.id" class="tossed" :style="p.style"><UnoCard :id="p.id" /></span>
          <b v-if="s.pending" :key="s.pending" class="penalty num">+{{ s.pending }}</b>
        </div>
        <span class="live" aria-live="polite"><small v-if="s.gate" tabindex="0" data-tip-tap data-tip="转色站|打出该数字且仍有手牌时可任选颜色，下家也能按数字接。">站{{ s.gate }}</small><svg viewBox="0 0 20 20" aria-hidden="true"><circle v-if="s.color === 'r'" cx="10" cy="10" r="7" /><path v-else-if="s.color === 'y'" d="M10 2.5 18 17H2z" /><rect v-else-if="s.color === 'g'" x="3.5" y="3.5" width="13" height="13" rx="2" /><path v-else-if="s.color === 'b'" d="M10 1.5 18 10l-8 8.5L2 10z" /></svg>{{ s.color ? `${COLOR_NAMES[s.color]}色` : '待选色' }}</span>
      </section>

      <section class="bar" data-tour="step-3" :class="{ turn: session.isMyTurn && !session.result }">
        <p>{{ hint }}</p>
        <div v-if="live" class="acts">
          <button v-if="canCatch" type="button" class="shout grab" @click="send({ type: 'catch' })"><Hand :size="18" />抓 {{ nameOf(s.open!) }}</button>
          <button v-if="canShout || s.open === me" type="button" class="shout" :class="{ set: shout && s.open !== me }" :aria-pressed="shout" @click="pressUno"><Megaphone :size="18" />{{ shout && s.open !== me ? '会喊 UNO' : 'UNO!' }}</button>
          <UiButton v-if="canAct && canChoose(s, me)" data-tip="留一张|私看堆顶两张，留一张，另一张放到底。" size="sm" @click="send({ type: 'chooseDraw' })">留一张 ×{{ s.choices![me] }}</UiButton>
          <UiButton v-if="canAct && s.four && s.pending && s.options.challenge" @click="send({ type: 'challenge' })">质疑</UiButton>
          <UiButton v-if="canAct && s.phase === 'drawn'" @click="send({ type: 'pass' })">留着</UiButton>
          <UiButton v-if="canAct && armed" variant="primary" @click="submit(armed)">出牌</UiButton>
        </div>
      </section>

      <section ref="box" class="hand" data-tour="step-1" :class="{ scroll: fan.scroll, wait: !session.isMyTurn }" :aria-label="`${session.mySeat === null ? nameOf(me) : '我'}的手牌，${s.counts[me]} 张`" @pointerdown.capture="pointer = $event.pointerType">
        <div class="fan" :data-seat="me" :style="{ width: `${fan.total}px`, height: `${fan.height}px` }">
          <button v-for="(card, i) in slots" :key="card ?? i" type="button" class="held" :class="{ can: card && canAct && usable.has(card), cannot: canAct && s.phase !== 'color' && !(card && usable.has(card)), armed: card && armed === card, fresh: card && s.drawn === card }" :style="place(i)" :aria-disabled="!(card && usable.has(card))" @click="tap(card)">
            <span class="face" :data-card="card ?? undefined"><UnoCard :id="card" lift /></span>
          </button>
        </div>
        <span v-if="flying?.seat === me" class="proxy"><UnoCard :id="flying.card" /></span>
        <em v-if="bubble?.seat === me" :key="bubble.key" class="bubble own">{{ bubble.text }}</em>
        <span v-if="session.mySeat === null" class="whose">{{ nameOf(me) }}</span>
      </section>
    </div>

    <div v-if="effect" :key="effect.key" class="effect" :class="[effect.kind, effect.tone ? `t-${effect.tone}` : '']" aria-hidden="true">
      <span><Ban v-if="effect.kind === 'skip'" :size="96" /><RefreshCw v-else-if="effect.kind === 'reverse'" :size="96" /><ArrowRightLeft v-else-if="effect.kind === 'swap'" :size="84" /><b>{{ effect.text }}</b></span>
    </div>

    <div v-if="canAct && s.phase === 'choice'" class="ask">
      <div class="panel" role="dialog" aria-label="留一张">
        <header>选一张留在手中，另一张放到底</header>
        <div class="targets"><button v-for="(id,index) in s.preview" :key="id" type="button" @click="send({ type:'keep', index })">{{ cardName(id) }}<span style="width: 36px"><UnoCard :id="id" /></span></button></div>
      </div>
    </div>
    <div v-if="asking || mustColor" class="ask" @click.self="asking = null">
      <div class="panel" role="dialog" :aria-label="asking?.kind === 'target' ? '选择换牌对象' : '选择颜色'">
        <header><b>{{ asking?.kind === 'target' ? '和谁换手牌？' : '变成什么颜色？' }}</b><button v-if="asking" type="button" aria-label="取消" @click="asking = null"><X :size="20" /></button></header>
        <div v-if="asking?.kind === 'target'" class="targets"><button v-for="r in rivals" :key="r.seat" type="button" @click="pickTarget(r.seat)"><span>{{ r.name }}</span><b class="num">{{ r.count }} 张</b></button></div>
        <div v-else class="colors"><button v-for="c in COLORS" :key="c" type="button" :class="`t-${c}`" @click="pickColor(c)">{{ COLOR_NAMES[c] }}<small class="num">{{ hand.filter((x) => x[0] === c).length }} 张</small></button></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.uno { position: relative; isolation: isolate; height: 100%; overflow: hidden; container-type: size; }
.t-r { --live: #d94a2b; --live-dark: #a63218; } .t-y { --live: #dd9f2c; --live-dark: #9c6a10; } .t-g { --live: #3b8a5c; --live-dark: #235c3b; } .t-b { --live: #2d6699; --live-dark: #1f486e; } .t-w { --live: #9a8c7a; --live-dark: #6b5f52; }
.uno::before { content: ''; position: absolute; inset: -20% -10%; background: radial-gradient(closest-side, var(--live), transparent); opacity: .15; transition: background .4s; pointer-events: none; }
.table { position: relative; display: grid; grid-template: 'rivals' auto 'center' minmax(0, 1fr) 'bar' auto 'hand' auto / minmax(0, 1fr); height: 100%; }
button { font: inherit; }
i, em { font-style: normal; }

.rivals { grid-area: rivals; display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; padding: 4px 8px 0; }
.rival { position: relative; flex: 0 1 calc(25% - 5px); display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 1px; min-width: 0; max-width: 150px; padding: 5px 4px 4px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: color-mix(in srgb, var(--surface) 82%, transparent); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s, box-shadow .2s; }
.rival.on { border-color: var(--accent); background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d), 0 0 0 4px var(--accent-bg); }
.backs { --thick: 1.5px; --line: 1px; position: relative; display: flex; justify-content: center; height: 34px; padding: 0 12px; }
.backs > span { width: 21px; margin: 0 -7px; transform: rotate(calc(var(--i) * 7deg)) translateY(calc(var(--i) * var(--i) * .7px)); transform-origin: 50% 120%; }
.backs b { position: absolute; right: -8px; bottom: -2px; min-width: 22px; padding: 0 5px; border: 2px solid var(--surface); border-radius: 11px; background: var(--text-h); color: var(--surface); font-size: 13px; line-height: 18px; text-align: center; }
.few .backs b { background: var(--danger); }
/* 复盘时摊开的手牌；不能叫 open，牌堆能摸时也用这个名字，会一起被缩小 */
.laid { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; max-width: 100%; max-height: 74px; overflow-y: auto; } .laid span { width: 22px; }
.rival p { display: flex; align-items: center; justify-content: center; gap: 4px; max-width: 100%; font-size: 12px; line-height: 1.4; color: var(--text-h); }
.rival p span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rival p i { flex: none; padding: 0 4px; border-radius: 5px; background: var(--surface-3); color: var(--text); font-size: 10.5px; }
.catch { position: absolute; z-index: 6; inset: 0; display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 44px; border: 0; border-radius: 13px; background: color-mix(in srgb, var(--paint-red) 94%, transparent); color: var(--ivory); font-size: 17px; font-weight: 700; box-shadow: inset 0 0 0 1.5px var(--ink); cursor: pointer; animation: throb .5s ease-in-out infinite alternate; }
.proxy { position: absolute; top: 0; left: 50%; width: 52px; margin-left: -26px; opacity: 0; pointer-events: none; }
.bubble { position: absolute; z-index: 8; left: 50%; bottom: -16px; padding: 2px 12px; border: 1.5px solid var(--ink); border-radius: 13px; background: var(--gold); color: var(--ink); font-size: 16px; font-weight: 800; font-style: italic; white-space: nowrap; box-shadow: 0 2.5px 0 var(--ink); translate: -50% 0; animation: shoutOut .34s var(--ease-spring) both; pointer-events: none; }
@keyframes shoutOut { 0% { transform: scale(.3) rotate(-8deg); } 22%, 80% { transform: scale(1) rotate(-3deg); opacity: 1; } 100% { transform: scale(.9); opacity: 0; } }

.center { grid-area: center; position: relative; display: flex; align-items: center; justify-content: center; gap: 34px; min-height: 0; --size: min(100px, 14.5cqh, 25cqw); }
.orbit { position: absolute; top: 50%; left: 50%; width: min(calc(var(--size) * 4.3), 97cqw); height: calc(var(--size) * 2.3); translate: -50% -50%; overflow: visible; transition: transform .34s var(--ease-spring); }
.orbit.back { transform: scaleX(-1); }
.orbit path { fill: none; stroke: var(--live); stroke-width: 6; stroke-linecap: round; stroke-linejoin: round; opacity: .55; transition: stroke .3s; }
.deck, .pile { position: relative; flex: none; width: var(--size); height: calc(var(--size) * 1.5); }
.deck { padding: 0; border: 0; border-radius: 12px; background: none; }
.layer { position: absolute; inset: 0; transform: translate(calc(var(--i) * -1.6px), calc(var(--i) * -2.4px)); }
.deck small { position: absolute; left: 50%; bottom: 9%; translate: -50% 0; min-width: 28px; padding: 0 7px; border-radius: 9px; background: #211b16e6; color: var(--ivory); font-size: 12px; line-height: 18px; }
.deck strong { position: absolute; left: 50%; top: 50%; padding: 4.5px 10px; border: 1.5px solid var(--ink); border-radius: 11px; background: var(--ivory); color: var(--ink); font-size: 14px; font-weight: 700; white-space: nowrap; translate: -50% -50%; box-shadow: 0 2.5px 0 var(--ivory-edge); }
.open { cursor: pointer; transition: transform .2s var(--ease-spring); }
.call { animation: throb .7s ease-in-out infinite alternate; }
@keyframes throb { to { transform: scale(1.06); } }
.tossed { position: absolute; inset: 0; transform: translate(var(--dx), var(--dy)) rotate(var(--turn)); }
.tossed:last-of-type { animation: land .52s var(--ease-out); }
@keyframes land { 0%, 70% { opacity: 0; transform: translate(var(--dx), var(--dy)) rotate(calc(var(--turn) - 14deg)) scale(1.18); } 74% { opacity: 1; } }
/* 赢下来的最后一张：抛起来，在半空慢慢转，再拍下去 */
.finale { z-index: 6; } .finale .tossed:last-of-type { animation: last-card 1.34s both; }
@keyframes last-card {
  0% { opacity: 0; transform: translate(0, 40cqh) rotate(8deg) scale(1.05); animation-timing-function: cubic-bezier(.2, .8, .3, 1); } 6% { opacity: 1; }
  28% { transform: translate(-6%, -15cqh) rotate(-26deg) scale(2.05); animation-timing-function: linear; }
  72% { transform: translate(4%, -10cqh) rotate(-5deg) scale(1.86); animation-timing-function: cubic-bezier(.7, 0, 1, .6); }
  82% { transform: translate(var(--dx), var(--dy)) rotate(var(--turn)) scale(.93); } 90% { transform: translate(var(--dx), var(--dy)) rotate(var(--turn)) scale(1.05); } 100% { transform: translate(var(--dx), var(--dy)) rotate(var(--turn)); }
}
.slam { position: absolute; left: 50%; top: 50%; width: calc(var(--size) * 2.5); translate: -50% -50%; overflow: visible; fill: var(--gold); stroke: var(--ink); stroke-width: 1.6; stroke-linejoin: round; animation: slam .3s 1.08s var(--ease-out) both; }
@keyframes slam { 0% { opacity: 0; transform: scale(.55); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.25); } }
.penalty { position: absolute; z-index: 4; top: -15px; right: -23px; min-width: 50px; padding: 0 10px; border: 1.5px solid var(--ink); border-radius: 19px; background: var(--paint-red); color: var(--ivory); font-size: 23px; font-weight: 800; line-height: 35px; text-align: center; box-shadow: 0 3px 0 #a63218; animation: pop .34s var(--ease-spring); }
@keyframes pop { from { transform: scale(2); opacity: 0; } }
.live { box-shadow: 0 2px 0 var(--edge-3d); position: absolute; left: 50%; bottom: max(0px, calc(50% - var(--size) * 1.33)); translate: -50% 0; display: inline-flex; align-items: center; gap: 5px; padding: 2px 11px 2px 8px; border: 1.5px solid var(--live); border-radius: 13px; background: var(--surface); color: var(--text-h); font-size: 13px; font-weight: 600; }
.live svg { width: 13px; height: 13px; fill: var(--live); }

.bar { grid-area: bar; position: relative; z-index: 5; display: flex; align-items: center; justify-content: center; gap: 6px 14px; flex-wrap: wrap; align-content: center; min-height: min(98px, 15cqh); padding: 2px 12px; }
.bar p { padding: 5px 14px; border-radius: 99px; font-size: 15px; color: var(--text); transition: background-color .2s, color .2s; }
.bar.turn p { background: var(--accent-solid); color: var(--on-accent); font-weight: 600; animation: enter .34s var(--ease-spring); }
@keyframes enter { from { transform: scale(.8); } }
.acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.acts:empty { display: none; }
.shout { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 18px; border: 1.5px solid var(--ink); border-radius: 22px; background: var(--paint-red); color: var(--ivory); font-size: 17px; font-weight: 800; box-shadow: 0 var(--sink, 3px) 0 var(--base, #a63218); cursor: pointer; animation: throb .55s ease-in-out infinite alternate; }
/* 呼吸动画占着 transform，下沉用 translate */
.shout:active { --sink: 0px; translate: 0 3px; }
.shout.set { --base: #1c4f38; background: var(--paint-green); animation: none; }
.grab { --base: #0d0b09; background: #362d26; }

.hand { grid-area: hand; position: relative; z-index: 4; padding: 26px 14px max(15px, env(safe-area-inset-bottom)); }
.scroll { overflow-x: auto; overflow-y: hidden; overscroll-behavior-x: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.fan { position: relative; margin: 0 auto; }
.scroll .fan { margin: 0; }
.held { position: absolute; top: 0; height: 100%; padding: 0; border: 0; background: none; cursor: default; }
.face { position: absolute; top: 0; left: 0; width: var(--card); transform: translateY(var(--sag)) rotate(var(--tilt)); transform-origin: 50% 150%; transition: transform .24s var(--ease-spring), filter .2s; pointer-events: none; animation: draw .34s var(--ease-spring) backwards; }
@keyframes draw { from { transform: translateY(46px) rotate(var(--tilt)); opacity: 0; } }
.held.can { cursor: pointer; }
.can .face { transform: translateY(calc(var(--sag) - 13px)) rotate(var(--tilt)); }
.cannot .face { filter: brightness(.64) saturate(.75); }
.held.armed { z-index: 3; }
.armed .face { transform: translateY(-25px) scale(1.07); filter: drop-shadow(0 0 6px var(--brass)); }
.fresh .face { filter: drop-shadow(0 0 6px var(--brass)); }
/* 手牌的抬起由上面的 .face 负责，卡面只补扫光和按压；.face 不接收指针，要从按钮这层触发 */
.held.can:active :deep(.card-lift) { transform: scale(.97); }
@media (hover: hover) and (prefers-reduced-motion: no-preference) { .held.can:hover :deep(.card-lift)::after { transform: translateX(115%); } }
.own { bottom: auto; top: 0; }
.whose { position: absolute; top: 2px; left: 14px; font-size: 13px; color: var(--text); }
@media (hover: hover) {
  .held.can:hover { z-index: 3; }
  .held.can:hover .face { transform: translateY(-25px) scale(1.07); }
  .held:not(.can):hover .face { transform: translateY(calc(var(--sag) - 6px)) rotate(var(--tilt)); }
  .open:hover { transform: translateY(-4px); }
}

/* 全屏短促动效，不接收点击 */
.effect { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; pointer-events: none; animation: veil .57s ease-out both; }
.effect::before { content: ''; position: absolute; inset: 0; background: radial-gradient(circle, color-mix(in srgb, var(--live, #362d26) 60%, transparent), transparent 72%); }
.effect span { position: relative; display: grid; justify-items: center; color: var(--ivory); text-shadow: 2px 2px 0 var(--ink), -2px 2px 0 var(--ink), 2px -2px 0 var(--ink), -2px -2px 0 var(--ink), 0 3px 0 var(--ink); filter: drop-shadow(0 3px 0 var(--ink)); animation: burst .57s var(--ease-out) both; }
.effect b { font-size: 34px; font-weight: 800; line-height: 1.2; }
.plus b { font-size: 124px; font-style: italic; line-height: 1; }
.color b { font-size: 92px; }
.word b { font-size: 44px; }
.reverse svg { animation: whirl .5s var(--ease-out) both; }
.color::before { animation: spread .5s var(--ease-out) both; background: radial-gradient(circle, var(--live) 40%, transparent 72%); }
@keyframes veil { 0% { opacity: 0; } 16%, 62% { opacity: 1; } 100% { opacity: 0; } }
@keyframes burst { 0% { transform: scale(2.1); } 34% { transform: scale(1); } 100% { transform: scale(.94); } }
@keyframes whirl { from { transform: rotate(280deg); } }
@keyframes spread { from { transform: scale(.1); } to { transform: scale(1.3); opacity: .55; } }

.ask { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; padding: 14px; background: color-mix(in srgb, var(--canvas) 55%, transparent); animation: veilIn .16s; }
@keyframes veilIn { from { opacity: 0; } }
.panel { width: min(360px, 100%); max-height: 100%; padding: 14px 16px 16px; overflow-y: auto; border: 1.5px solid var(--border-strong); border-radius: 22px; background: var(--surface); box-shadow: var(--shadow-3); animation: enter .3s var(--ease-spring); }
.panel header { display: flex; align-items: center; justify-content: space-between; min-height: 42px; margin-bottom: 8px; font-size: 17px; color: var(--text-h); }
.panel header button { display: grid; place-items: center; width: 42px; height: 42px; border: 1.5px solid var(--border-strong); border-radius: 13px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); cursor: pointer; }
.panel header button:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.colors { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.colors button { display: grid; place-content: center; justify-items: center; height: min(96px, 24cqh); border: 1.5px solid var(--ink); border-radius: 17px; background: linear-gradient(160deg, #fffdf726, transparent 55%), var(--live); color: var(--ivory); font-size: 27px; font-weight: 800; line-height: 1.15; text-shadow: 0 1.5px 0 #211b1699; box-shadow: 0 3px 0 var(--live-dark); cursor: pointer; transition: transform .18s var(--ease-spring); }
.colors button:active, .targets button:active { transform: translateY(3px); box-shadow: 0 0 0 var(--edge-3d); }
.colors small { font-size: 13px; font-weight: 500; }
.targets { display: grid; gap: 8px; }
.targets button { display: flex; align-items: center; justify-content: space-between; min-height: 48px; padding: 0 16px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface-2); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); font-size: 16px; cursor: pointer; }
.targets button:hover { border-color: var(--accent); }

@container (min-width: 700px) and (min-height: 480px) {
  .rivals { flex-wrap: nowrap; gap: 10px; padding: 8px 16px 40px; }
  .rival { flex: 0 1 136px; padding: 9px 8px 7px; transform: translateY(calc(var(--arc) * 30px)); }
  .backs { height: 52px; padding: 0 18px; }
  .backs > span { width: 33px; margin: 0 -10px; }
  .backs b { min-width: 27px; font-size: 15px; line-height: 22px; border-radius: 13px; }
  .rival p { font-size: 13.5px; }
  .center { --size: min(116px, 16cqh); gap: 56px; }
  .bar { min-height: 56px; }
  .hand { padding-bottom: 20px; }
}
/* 手机横屏：左边牌堆，右边对手、提示与手牌 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .table { grid-template: 'center rivals' auto 'center bar' minmax(0, 1fr) 'center hand' auto / 37% minmax(0, 1fr); }
  .rivals { flex-wrap: nowrap; gap: 4px; padding: 4px 8px 0 0; }
  .rival { flex: 1 1 0; padding: 3px 2px 2px; }
  .backs { height: 27px; } .backs > span { width: 16px; margin: 0 -5.5px; }
  /* 七位对手：一格只有四五十宽，牌背叠紧，角标收回格子里 */
  .rivals:has(> :nth-child(6)) .backs { padding: 0 6px; } .rivals:has(> :nth-child(6)) .backs > span { width: 14px; margin: 0 -6px; } .rivals:has(> :nth-child(6)) .backs b { right: -4px; min-width: 18px; padding: 0 3px; font-size: 11.5px; line-height: 15px; }
  .rivals:has(> :nth-child(6)) .rival p { gap: 2px; font-size: 11px; } .rivals:has(> :nth-child(6)) .rival p i { padding: 0 2px; font-size: 9.5px; }
  .catch { min-height: 0; }
  .center { --size: min(78px, 25cqh, 10cqw); gap: 24px; }
  .bar { min-height: 44px; padding: 0 8px; }
  .hand { padding: 18px 8px 12px; }
}
</style>
