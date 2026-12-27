<script setup lang="ts">
import { Ban, Eye, Play as PlayIcon, Trophy } from 'lucide-vue-next'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import { tableNow } from '../core/clock'
import type { RoomConnection } from '../core/connection'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { paint, signed } from './art'
import LineChip from './LineChip.vue'
import LineStack from './LineStack.vue'
import LostCard from './LostCard.vue'
import RoundRecap from './RoundRecap.vue'
import { cardName, type Color, colorOf, COLORS, isWager, LONG, routeBlock, LOW, type LostAction, type LostState, pileBlock, routeScore, sorted, valueOf, TERRAINS, waitingFor } from './rules'
import SeatPanel from './SeatPanel.vue'
import TerrainIcon from './TerrainIcon.vue'

const props = defineProps<{ session: GameSession<LostState, LostAction>; conn: RoomConnection | null }>()
const root = ref<HTMLElement | null>(null)
/** 观战与复盘时下半边固定是 1 号座位 */
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const foe = computed<Seat>(() => 1 - me.value)
const replaying = computed(() => props.session.mode === 'replay')
const seated = computed(() => props.session.mySeat !== null && !replaying.value)
const nameOf = (seat: Seat) => (seat === me.value && seated.value ? '你' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)

// ---------------- 演出队列：画面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<LostState>(props.session.state)
const animating = ref(false)
/** 正在飞的牌：已经排进新位置，但落地前先藏着 */
const flying = ref<number | null>(null)
/** 对手正打出的牌，从名牌处起飞 */
const leaving = ref<number | null>(null)
/** 刚摸到手的牌 */
const gained = ref<number | null>(null)
/** 线上的一次性特效，键为「座位-颜色」 */
const fx = ref<Record<string, 'turned' | 'full'>>({})
const queue: Array<{ events: GameEvent[]; state: LostState }> = []
const timers = new Set<ReturnType<typeof setTimeout>>()
let alive = true
onBeforeUnmount(() => { alive = false; timers.forEach(clearTimeout) })
/** 积压时加快，不让人干等 */
const pace = () => (queue.length > 2 ? 0.4 : queue.length ? 0.7 : 1)
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
const wait = (ms: number) => new Promise<void>((resolve) => { later(resolve, ms * pace()) })
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 后台标签页里动画可能迟迟不结束，超时就继续 */
const fly = (from: Element | null, to: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration: duration * pace() }), wait(duration + 160)])
function edit(change: (s: LostState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as LostState; change(s); shown.value = s }

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) { shown.value = state; gained.value = null } })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    // 页面在后台或积压太多：不演了，直接到最新
    if (!document.hidden && queue.length < 5) for (const e of events) { if (!alive) return; await perform(e, state) }
    flying.value = leaving.value = null
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}
/** 观战时看不到下半边的手牌，用最右边那张牌背代替 */
const lastBack = () => find('.hand .hold:last-child .lost-card')
const heapCard = (color: number) => find(`[data-pile="${color}"] .top .lost-card`)
async function perform(e: GameEvent, final: LostState) {
  const mine = e.seat === props.session.mySeat && !replaying.value, lower = e.seat === me.value
  switch (e.type) {
    case 'deal':
      gained.value = null
      fx.value = {}
      shown.value = final
      play('slide')
      await wait(360)
      break
    case 'play': {
      const color = colorOf(e.card)
      play('card')
      if (mine) vibrate(10)
      gained.value = null
      // 先在目的地占好位置，再从手里飞过去
      flying.value = e.card
      if (!lower) leaving.value = e.card
      edit((s) => { s.last = final.last; if (e.to === 'line') s.lines[e.seat]![color]!.push(e.card); else s.piles[color]!.push(e.card) })
      await nextTick()
      const flight = fly(lower ? find(`[data-hold="${e.card}"] .lost-card`) ?? lastBack() : find('.proxy .lost-card'), find(e.to === 'line' ? `[data-line="${e.seat}-${color}"] [data-slot="${e.card}"]` : `[data-pile="${color}"] .top`), 360)
      leaving.value = null
      edit((s) => { s.hands[e.seat] = s.hands[e.seat]!.filter((c) => c !== e.card); s.known[e.seat] = s.known[e.seat]!.filter((c) => c !== e.card); s.counts[e.seat]! -= 1 })
      await flight
      flying.value = null
      play(e.to === 'line' ? 'stamp' : 'slide')
      if (e.turned || e.full) {
        const key = `${e.seat}-${color}`, kind = e.full ? 'full' : 'turned'
        fx.value = { ...fx.value, [key]: kind }
        if (e.full) play('combo', 6)
        else play('success')
        later(() => { const rest = { ...fx.value }; delete rest[key]; fx.value = rest }, e.full ? 1900 : 950)
        await wait(260)
      }
      break
    }
    case 'draw': {
      play('card')
      // 只有自己的手牌是亮着的；观战时下半边也是牌背，只飞过去不翻开
      const face = e.seat === props.session.mySeat && e.card !== null
      const from = e.from === 'deck' ? find('[data-deck] .layer:last-of-type') : heapCard(e.from)
      if (face) {
        flying.value = e.card
        edit((s) => { s.hands[e.seat]!.push(e.card); s.counts[e.seat]! += 1 })
        await nextTick()
      }
      const flight = fly(from, lower ? (face ? find(`[data-hold="${e.card}"] .lost-card`) : lastBack()) : find(`[data-hand="${e.seat}"]`), 340)
      edit((s) => { if (e.from === 'deck') s.left = Math.max(0, s.left - 1); else s.piles[e.from]!.pop() })
      await flight
      flying.value = null
      if (face) gained.value = e.card
      break
    }
    case 'round':
      play('combo', 4)
      await wait(420)
      break
  }
}

// ---------------- 两步操作 ----------------
const live = computed(() => seated.value && props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result)
const playing = computed(() => live.value && shown.value.phase === 'play' && shown.value.step === 'play')
const drawing = computed(() => live.value && shown.value.phase === 'play' && shown.value.step === 'draw')
const picked = ref<number | null>(null)
/** 点了不能点的地方：提示行换成原因，抖一下 */
const refusal = ref<{ key: number; text: string } | null>(null)
let serial = 0
function refuse(text: string) {
  const key = ++serial
  refusal.value = { key, text }
  play('error')
  later(() => { if (refusal.value?.key === key) refusal.value = null }, 2600)
}
watch(() => props.session.state, () => { picked.value = null; refusal.value = null })
function send(action: LostAction) { picked.value = null; refusal.value = null; props.session.dispatch(action) }

const lines = (seat: Seat, color: number) => shown.value.lines[seat]![color]!
const target = computed(() => (playing.value && picked.value !== null ? colorOf(picked.value) : null))
/** 选中的牌放不进探险线的原因 */
const shift = ref<number>()
watch(picked, () => { shift.value = undefined })
const surveying = computed(() => playing.value && shown.value.surveys && !shown.value.surveys[me.value] && picked.value !== null && !isWager(picked.value))
const blocked = computed(() => picked.value === null ? null : routeBlock(shown.value, me.value, picked.value, shift.value))
const preview = computed(() => { if (target.value === null || blocked.value) return null; const line = lines(me.value, target.value); return { before: routeScore(shown.value, me.value, line), after: routeScore(shown.value, me.value, [...line, picked.value!], shift.value) } })
const canTake = (color: number) => drawing.value && pileBlock(shown.value, color) === null
/** 现在轮不到自己动手的原因 */
const idle = () => (props.session.result || shown.value.phase === 'over' ? '对局已经结束' : shown.value.phase === 'rest' ? '这一局已经结束' : shown.value.turn !== me.value ? `还没轮到你，等${nameOf(foe.value)}` : '')

function hold(card: number) {
  if (!seated.value || animating.value || props.session.busy) return
  if (drawing.value) return refuse('这一手已经出过牌，先摸一张')
  if (!playing.value) return refuse(idle())
  refusal.value = null
  picked.value = picked.value === card ? null : card
  play('tick')
}
/** 牌不对颜色，或者还没选牌 */
function mismatch(color: number): string {
  if (picked.value === null) return '先从手里选一张牌'
  return `${cardName(picked.value)}${isWager(picked.value) ? '' : ' '}只能放到${TERRAINS[colorOf(picked.value)]!.name}，不能放到${TERRAINS[color]!.name}`
}
function lay(color: number) {
  if (!seated.value || animating.value || props.session.busy) return
  if (!playing.value) return refuse(drawing.value ? '这一手已经出过牌，先摸一张' : idle())
  if (target.value !== color) return refuse(mismatch(color))
  if (blocked.value) return refuse(blocked.value)
  send({ type: 'play', card: picked.value!, to: 'line', ...(shift.value ? {shift: shift.value} : {}) })
}
function heap(color: Color) {
  if (!seated.value || animating.value || props.session.busy) return
  if (drawing.value) { const why = pileBlock(shown.value, color); return why ? refuse(why) : send({ type: 'draw', from: color }) }
  if (!playing.value) return refuse(idle())
  if (target.value !== color) return refuse(picked.value === null ? '先出一张牌，才能从弃牌堆拿' : mismatch(color))
  send({ type: 'play', card: picked.value!, to: 'pile' })
}
function deck() {
  if (!seated.value || animating.value || props.session.busy) return
  if (drawing.value) return send({ type: 'draw', from: 'deck' })
  refuse(playing.value ? '先出一张牌，再摸牌' : idle())
}

/** 上一手做了什么 */
const recent = computed(() => {
  const m = shown.value.last
  if (!m) return ''
  const did = `${nameOf(m.seat)}${m.to === 'line' ? '放上' : '弃了'}${cardName(m.card)}`
  return m.from === null ? did : `${did}，${m.from === 'deck' ? '摸了牌堆' : `拿了${TERRAINS[m.from]!.name}弃牌`}`
})
const say = computed<{ step: string; text: string; more?: string }>(() => {
  const s = shown.value
  if (s.phase === 'over' || props.session.result) return { step: '', text: '牌堆摸完，对局结束' }
  if (s.phase === 'rest') return { step: '', text: live.value ? '看清结果后，开始下一局' : `第 ${s.round} 局结束` }
  if (refusal.value) return { step: '', text: refusal.value.text }
  if (playing.value) {
    if (picked.value === null) return { step: '1', text: '选一张手牌，放上探险线或弃掉', more: recent.value }
    if (blocked.value) return { step: '1', text: `${blocked.value}${surveying.value ? '' : '，这张只能弃掉'}` }
    const { before, after } = preview.value!
    return { step: '1', text: before.count ? `放上${TERRAINS[target.value!]!.name}线，或点弃牌堆弃掉` : `开启${TERRAINS[target.value!]!.name}线，或点弃牌堆弃掉`, more: `放上去净分 ${signed(before.net)} 变 ${signed(after.net)}` }
  }
  if (drawing.value) {
    const some = COLORS.some((c) => pileBlock(s, c) === null)
    return { step: '2', text: some ? '摸一张：点牌堆，或拿亮起的弃牌' : '点牌堆摸一张', more: s.left === 1 ? '摸走最后一张，这一局立即结束' : some ? undefined : s.tossed === null ? '弃牌堆现在没有牌' : '不能拿刚弃的那张' }
  }
  const who = nameOf(s.turn)
  return { step: '', text: seated.value && s.turn === me.value ? '稍等…' : `${who}${s.step === 'play' ? '正在出牌' : '正在摸牌'}`, more: recent.value }
})

// ---------------- 手牌 ----------------
const hand = computed(() => sorted(shown.value.hands[me.value]!))
const backs = computed(() => (hand.value.length ? 0 : shown.value.counts[me.value]!))
/** 对手看见我拿走的牌 */
const watched = (card: number) => seated.value && shown.value.known[me.value]!.includes(card)
const layers = computed(() => Math.max(shown.value.left ? 1 : 0, Math.min(4, Math.ceil(shown.value.left / 11))))

// ---------------- 局间 ----------------
const folded = ref(false)
watch(() => shown.value.round, () => { folded.value = false })
const canGo = computed(() => live.value && shown.value.phase === 'rest')
const waiting = computed(() => { const list = waitingFor(shown.value).map(nameOf).join('、'); return seated.value && shown.value.ready[me.value] ? `已准备好，等${list}` : `等${list}继续` })
const clock = () => tableNow(props.session, props.conn)
</script>

<template>
  <div ref="root" class="lostcities">
    <div class="felt">
      <SeatPanel class="area-foe" :s="shown" :seat="foe" :player="session.players[foe]" :name="nameOf(foe)" :active="shown.phase === 'play' && shown.turn === foe" :leaving="leaving" />

      <section class="board" data-tour="step-2" aria-label="探险线">
        <article v-for="c in COLORS" :key="`${shown.round}-${c}`" class="lane" :style="paint(c)">
          <div class="track up" :class="{ rich: lines(foe, c).length >= LONG, stream: fx[`${foe}-${c}`] === 'full' }" :data-line="`${foe}-${c}`"><LineStack :survey="shown.surveys?.[foe]" :cards="lines(foe, c)" foe :hidden="flying" :fresh="shown.last?.to === 'line' && shown.last.seat === foe ? shown.last.card : null" /></div>
          <LineChip :state="shown" :seat="foe" :cards="lines(foe, c)" :color="c" :owner="nameOf(foe)" :turned="fx[`${foe}-${c}`] === 'turned'" />
          <button type="button" class="heap" :class="{ take: canTake(c), toss: target === c, barred: drawing && shown.tossed === c, bare: !shown.piles[c]!.length }" :data-pile="c" :aria-label="`${TERRAINS[c]!.name}弃牌堆，${shown.piles[c]!.length} 张${shown.piles[c]!.length ? `，最上面是${cardName(shown.piles[c]!.at(-1)!)}` : ''}`" :data-tip="`${TERRAINS[c]!.name}弃牌堆，${shown.piles[c]!.length} 张|${shown.piles[c]!.length ? `从上往下：${[...shown.piles[c]!].reverse().map(cardName).join('、')}` : '还没有人弃过这个颜色'}`" @click="heap(c)">
            <TerrainIcon class="blank" :color="c" />
            <span v-for="card in shown.piles[c]!.slice(-2)" :key="card" class="layer" :class="{ top: card === shown.piles[c]!.at(-1), unseen: card === flying, fresh: shown.last?.to === 'pile' && shown.last.seat === foe && shown.last.card === card && shown.last.from === null }"><LostCard :card="card" /></span>
            <b v-if="shown.piles[c]!.length > 1" class="stock num">{{ shown.piles[c]!.length }}</b>
            <span v-if="target === c" class="label">弃到这</span><span v-else-if="drawing && shown.tossed === c" class="label no"><Ban :size="13" /><span>不能拿<br />刚弃的</span></span><span v-else-if="canTake(c)" class="label">可以拿</span>
          </button>
          <LineChip :state="shown" :seat="me" :cards="lines(me, c)" :color="c" :owner="nameOf(me)" :turned="fx[`${me}-${c}`] === 'turned'" />
          <button type="button" class="track down" :class="{ can: target === c && !blocked, cannot: target === c && blocked, rich: lines(me, c).length >= LONG, stream: fx[`${me}-${c}`] === 'full' }" :data-line="`${me}-${c}`" :aria-label="`${nameOf(me)}的${TERRAINS[c]!.name}线，${lines(me, c).length} 张`" @click="lay(c)">
            <LineStack :survey="shown.surveys?.[me]" :cards="lines(me, c)" :hidden="flying" :fresh="shown.last?.to === 'line' && shown.last.seat === me && !seated ? shown.last.card : null" :ghost="target === c && !blocked"><template #ghost><span class="here">放这里</span></template></LineStack>
            <span v-if="target === c && blocked" class="stop"><Ban :size="14" />放不了</span>
          </button>
        </article>
      </section>

      <button type="button" class="deck" :class="{ ready: drawing, low: shown.left <= LOW }" data-deck data-tour="step-3" :aria-label="`牌堆，剩 ${shown.left} 张`" :data-tip="`牌堆还剩 ${shown.left} 张|摸走最后一张，这一局立即结束`" @click="deck">
        <span class="pack"><span v-for="i in layers" :key="i" class="layer" :style="{ '--i': i - 1 }"><LostCard :card="null" /></span><b class="num">{{ shown.left }}</b></span>
        <small>{{ shown.left <= LOW && shown.phase === 'play' ? '快摸完了' : '牌堆' }}</small>
      </button>

      <section class="bar" :class="{ survey:surveying, mine: playing || drawing || canGo, stowed: folded && shown.phase === 'rest', warn: refusal || (picked !== null && blocked) }" aria-live="polite">
        <p :key="refusal?.key ?? 0" :class="{ shake: refusal }"><i v-if="say.step"><em>第 </em>{{ say.step }}<em> 步</em></i><span><b>{{ say.text }}</b><small v-if="say.more">{{ say.more }}</small></span></p>
        <template v-if="surveying && picked !== null">
          <small v-if="preview" class="survey-net">{{ signed(preview.after.net) }}分</small>
          <UiButton v-for="d in [-1, 1]" :key="d" size="sm" :variant="shift === d ? 'primary' : 'secondary'" :disabled="!!routeBlock(shown, me, picked, d)" :aria-pressed="shift === d" data-tip="借道勘测|点选数字调整，再点路线落牌。每局一次，再点按钮取消。" @click="shift = shift === d ? undefined : d">{{ valueOf(picked) }}→{{ valueOf(picked) + d }}</UiButton>
        </template>
        <UiButton v-if="canGo && folded" variant="primary" size="sm" @click="send({ type: 'ready' })"><PlayIcon :size="15" />下一局</UiButton>
        <UiButton v-if="folded && shown.phase === 'rest'" size="sm" @click="folded = false"><Trophy :size="15" />看结果</UiButton>
      </section>

      <SeatPanel class="area-mine" :s="shown" :seat="me" :player="session.players[me]" :name="nameOf(me)" own :active="shown.phase === 'play' && shown.turn === me" />

      <div class="hand" data-tour="step-1" role="group" :aria-label="`${nameOf(me)}的手牌，${shown.counts[me]} 张`">
        <button v-for="(card, i) in hand" :key="card" type="button" class="hold" :class="{ ready: playing, chosen: picked === card, unseen: card === flying, gained: card === gained, brk: i > 0 && colorOf(hand[i - 1]!) !== colorOf(card) }" :data-hold="card" :aria-pressed="picked === card" :aria-label="cardName(card)" @click="hold(card)">
          <LostCard :card="card" lift />
          <span v-if="card === gained" class="tag new">新</span><span v-else-if="watched(card)" class="tag" :data-tip="`${nameOf(foe)}知道你有这张|你从弃牌堆拿走的，双方都看见了`"><Eye :size="12" /></span>
        </button>
        <span v-for="i in backs" :key="`b${i}`" class="hold"><LostCard :card="null" /></span>
      </div>
    </div>

    <RoundRecap v-if="shown.phase === 'rest' && !folded" :key="shown.round" :s="shown" :me="me" :name-of="nameOf" :can-go="canGo" :clock="clock" :waiting="waiting" @go="send({ type: 'ready' })" @fold="folded = true" />
  </div>
</template>

<style scoped>
.lostcities { position: relative; height: 100%; overflow: hidden; container: lostcities / size; }
.felt {
  --gap: 21px; --strip: 14px; --card-w: 58px; --card-h: 66px; --line-num: 15px; --net: 15px; --note: 11px; --chip-h: 34px; --heap: 58px; --hold: 66px; --hand-num: 20px;
  display: grid; grid-template: 'foe foe foe' auto 'board board board' minmax(0, 1fr) 'deck bar mine' auto 'hand hand hand' auto / auto minmax(0, 1fr) auto;
  gap: 6px 8px; height: 100%; padding: 4px 8px max(6px, env(safe-area-inset-bottom));
}
.area-foe { grid-area: foe; } .area-mine { grid-area: mine; }

/* ---- 五条线 ---- */
.board { grid-area: board; position: relative; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; min-height: 0; }
/* 底下垫一张探险羊皮图，伸出边界一点，不占版面 */
.board::before { content: ''; position: absolute; inset: -4px; border: 1.500px solid var(--ink); border-radius: 15px; background: radial-gradient(70% 40% at 20% 0, #fffdf780, transparent), radial-gradient(60% 40% at 90% 100%, #b9853f33, transparent), #ecdcb8; }
[data-theme='dark'] .board::before { background: radial-gradient(70% 40% at 20% 0, #6b563c66, transparent), #382e22; }
.lane { position: relative; --edge: color-mix(in srgb, var(--deep) 55%, transparent); display: grid; grid-template-rows: minmax(0, 1fr) auto var(--heap) auto minmax(0, 1.12fr); gap: 4px; min-width: 0; min-height: 0; padding: 4px 3px; border-radius: 12px; background: var(--weave), color-mix(in srgb, var(--tone) 22%, var(--surface)); box-shadow: inset 0 0 0 1.500px color-mix(in srgb, var(--deep) 62%, transparent); }
.track { position: relative; container-type: size; min-width: 0; min-height: 0; padding: 0; border: 0; border-radius: 9px; background: none; color: inherit; font: inherit; transition: background-color .2s, box-shadow .2s; }
.track > .line-stack { position: absolute; inset: 0; }
.can { background: color-mix(in srgb, var(--brass) 18%, transparent); box-shadow: 0 0 0 2px var(--brass); cursor: pointer; }
.cannot { box-shadow: 0 0 0 2px color-mix(in srgb, var(--danger) 55%, transparent); }
.here { font-size: 12px; font-weight: 700; line-height: 1.25; text-align: center; }
.stop { position: absolute; z-index: 14; left: 50%; bottom: 6px; display: flex; align-items: center; gap: 3px; padding: 3px 7px; border-radius: 8px; background: var(--danger); color: var(--ivory); font-size: 11.500px; font-weight: 650; line-height: 1.4; white-space: nowrap; translate: -50% 0; } [data-theme='dark'] .stop { color: #2a0808; }
.rich { background: color-mix(in srgb, #e9b13c 22%, transparent); box-shadow: inset 0 0 0 1.500px #d99c26; } .rich.can { box-shadow: 0 0 0 2px var(--accent); }
/* 满八：一道金光顺着整条线流过去 */
.stream::after { content: ''; position: absolute; z-index: 15; inset: -4px; border-radius: 12px; background: linear-gradient(180deg, transparent, rgba(255, 243, 207, .95) 45%, #f6d365 52%, transparent) 0 -120% / 100% 60% no-repeat; box-shadow: 0 0 20px #f6d365; mix-blend-mode: screen; pointer-events: none; opacity: 0; animation: stream .85s ease-in-out 2; }
@keyframes stream { 0% { background-position: 0 -150%; opacity: 1; } 100% { background-position: 0 250%; opacity: 1; } }

/* ---- 弃牌堆 ---- */
.heap { position: relative; width: min(100%, var(--card-w)); height: var(--heap); min-width: 0; margin-inline: auto; padding: 0; border: 0; border-radius: 8px; background: none; color: inherit; font-size: var(--line-num); transition: transform .28s var(--ease-spring), box-shadow .2s; }
.bare { border: 1.500px dashed var(--edge); }
.blank { position: absolute; left: 50%; top: 50%; color: color-mix(in srgb, var(--deep) 60%, var(--text-h)); font-size: 21px; opacity: .55; translate: -50% -50%; }
.heap .layer { position: absolute; inset: 0; } .heap .layer:not(.top) { translate: 2px 2px; }
.unseen { visibility: hidden; }
.heap .fresh::after { content: ''; position: absolute; z-index: 3; inset: -2px; border: 2px solid var(--accent); border-radius: 9px; }
.stock { position: absolute; z-index: 4; right: -3px; top: -5px; min-width: 18px; padding: 0 4px; border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 11.500px; line-height: 18px; text-align: center; }
.label { position: absolute; z-index: 5; left: 0; right: 0; bottom: 0; display: flex; align-items: center; justify-content: center; gap: 3px; padding: 2px 0; border-radius: 0 0 7px 7px; background: var(--accent-solid); color: var(--on-accent); font-size: 11.500px; font-weight: 650; line-height: 1.35; white-space: nowrap; }
.no { padding: 3px 0; background: #211b16e0; color: #ffdccf; font-size: 11px; line-height: 1.25; } .no svg { flex: none; }
.toss, .take { box-shadow: 0 0 0 2.500px var(--accent), 0 0 14px var(--accent-border); } .toss { border-color: transparent; }
.barred .layer { filter: saturate(.4) brightness(.8); }

/* ---- 牌堆与提示 ---- */
.deck { grid-area: deck; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 54px; padding: 0 2px; border: 0; border-radius: 12px; background: none; color: var(--text); line-height: 1.2; }
.pack { position: relative; display: block; width: 40px; height: 46px; font-size: 12px; } .pack .layer { position: absolute; inset: 0; translate: calc(var(--i) * 1.500px) calc(var(--i) * -1.500px); }
.pack b { position: absolute; z-index: 4; left: 50%; top: 50%; min-width: 30px; padding: 0 5px; border-radius: 9px; border: 1px solid #f6d36599; background: #211b16eb; color: var(--ivory); font-size: 17px; font-weight: 800; line-height: 24px; text-align: center; translate: -45% -52%; }
.deck small { font-size: 11.500px; white-space: nowrap; }
.deck.ready { color: var(--accent); } .deck.ready .pack { border-radius: 8px; box-shadow: 0 0 0 2.500px var(--accent), 0 0 16px var(--accent); }
.low b { border-color: var(--ink); background: #e9b13c; color: #2b1a00; } .low small { color: var(--warning); font-weight: 700; }
.bar { grid-area: bar; display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 56px; padding: 5px 11px; border-radius: 14px; background: color-mix(in srgb, var(--surface) 90%, transparent); box-shadow: inset 0 0 0 1.500px var(--border-strong), 0 2px 0 var(--edge-3d); }
.survey-net { display:none; }
.bar p { display: flex; flex: 1; align-items: center; gap: 9px; min-width: 0; color: var(--text); font-size: 13px; line-height: 1.4; } .bar p > span { min-width: 0; } .bar p b { color: var(--text-h); font-weight: 600; } .bar p small { display: block; overflow: hidden; font-size: 11.500px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
.bar i em { font-style: normal; } .bar i { flex: none; padding: 1px 8px; border-radius: 99px; background: var(--accent-solid); color: var(--on-accent); font-size: 11.500px; font-style: normal; font-weight: 650; line-height: 20px; white-space: nowrap; }
.mine { box-shadow: inset 0 0 0 1.500px var(--accent-border), 0 2px 0 var(--edge-3d); background: color-mix(in srgb, var(--accent) 9%, var(--surface)); } .warn { box-shadow: inset 0 0 0 1.500px color-mix(in srgb, var(--danger) 55%, transparent), 0 2px 0 var(--edge-3d); background: color-mix(in srgb, var(--danger) 8%, var(--surface)); }

/* 收起小结后只留按钮，窄屏放不下文字 */
.stowed { justify-content: center; } .stowed p { display: none; }

/* ---- 手牌：每张露出的宽度就是点击宽度 ---- */
.hand { grid-area: hand; display: flex; justify-content: center; min-width: 0; height: calc(var(--hold) * 1.36 + 12px); padding: 12px 0 0; font-size: var(--hand-num); }
.hold { position: relative; flex: 0 1 calc(var(--hold) + 4px); min-width: 0; height: calc(var(--hold) * 1.36); padding: 0; border: 0; background: none; color: inherit; font: inherit; transition: transform .26s var(--ease-spring); }
.hold:last-child { flex: none; width: var(--hold); }
.hold > .lost-card { width: var(--hold); border-radius: 9px; }
.ready.hold { cursor: pointer; }
.chosen { transform: translateY(-10px); } .chosen > .lost-card { outline: 3px solid var(--accent); outline-offset: -1px; box-shadow: 0 0 16px 3px #f6d365; }
.tag { position: absolute; z-index: 3; left: 4px; top: calc(var(--hand-num) * 1.2 + 4px); display: grid; place-items: center; min-width: 20px; height: 20px; border-radius: 10px; background: #211b16d9; color: var(--ivory); font-size: 11.500px; font-weight: 700; line-height: 1; } .new { background: var(--accent-solid); color: var(--on-accent); }
@media (prefers-reduced-motion: no-preference) {
  .ready .pack, .take { animation: beckon 1.3s ease-in-out infinite alternate; }
  .low b { animation: urge .9s ease-in-out infinite alternate; }
  .hold.gained > .lost-card { animation: glow 1.100s var(--ease-out) backwards; }
}
@keyframes beckon { to { box-shadow: 0 0 0 4px var(--accent-border), 0 0 20px var(--accent-border); } }
@keyframes urge { to { box-shadow: 0 0 0 5px rgba(233, 177, 60, .36); } }
@keyframes glow { from { box-shadow: 0 0 0 4px var(--accent), 0 0 24px var(--accent); } }

/* 竖屏矮一些的手机：手牌、弃牌堆和提示行都收一点，把高度留给探险线 */
@container lostcities (max-height: 600px) {
  .felt { --hold: 62px; --heap: 48px; --card-h: 58px; --strip: 13px; --line-num: 14px; --net: 14px; --chip-h: 32px; gap: 5px 8px; }
  .lane { gap: 3px; } .bar { min-height: 50px; padding-block: 3px; } .bar p { font-size: 12.500px; line-height: 1.32; } .deck small { display: none; }
  .hand { height: 76px; padding-top: 10px; } .hold { height: 66px; } .chosen { transform: translateY(-8px); }
}
/* 竖屏复盘时下面还要让给播放条：提示行外壳已经有了，牌堆挪到上面 */
@container lostcities (max-height: 460px) and (max-aspect-ratio: 5/4) {
  .felt { --heap: 40px; --chip-h: 30px; grid-template: 'foe deck' auto 'board board' minmax(0, 1fr) 'hand hand' auto / minmax(0, 1fr) auto; gap: 4px 6px; padding-bottom: 2px; }
  .bar, .area-mine { display: none; } .deck { min-width: 46px; } .pack { width: 36px; height: 34px; } .hand { height: 52px; padding-top: 4px; } .hold { height: 48px; }
}
/* 平板竖屏：排法不变，整体放大 */
@container lostcities (min-width: 600px) and (min-height: 700px) { .felt { --gap: 32px; --strip: 22px; --card-w: 88px; --card-h: 117px; --line-num: 20px; --net: 19px; --note: 12.500px; --chip-h: 46px; --heap: 92px; --hold: 88px; --hand-num: 25px; gap: 10px 12px; padding: 8px 14px 14px; } .lane { gap: 7px; } .label { font-size: 13px; } }
/* 桌面：左边整块留给探险线，右边从上到下是对手、牌堆与提示、自己的手牌，和左边的上下半区对应 */
@container lostcities (min-width: 740px) and (min-height: 431px) and (min-aspect-ratio: 1/1) {
  .felt { --gap: 33px; --strip: 21px; --card-w: 92px; --card-h: 122px; --line-num: 21px; --net: 20px; --note: 12.500px; --chip-h: 46px; --heap: 92px; --hand-num: 24px; grid-template: 'board foe foe' auto 'board deck bar' minmax(0, 1fr) 'board mine mine' auto 'board hand hand' auto / minmax(0, 760px) 104px minmax(220px, 290px); justify-content: center; gap: 12px 16px; padding: 6px 18px 16px; }
  .board { gap: 10px; } .lane { gap: 7px; padding: 8px 6px; border-radius: 16px; } .here { font-size: 14px; } .blank { font-size: 32px; } .stop { font-size: 13px; }
  .label { font-size: 13px; } .no { font-size: 12.500px; } .stock { min-width: 22px; border-radius: 11px; font-size: 13px; line-height: 22px; }
  .deck { gap: 10px; min-width: 104px; padding: 6px; } .deck small { display: block; font-size: 13.500px; } .pack { width: 84px; height: 112px; font-size: 18px; } .pack .layer { translate: calc(var(--i) * 3px) calc(var(--i) * -3px); } .pack b { min-width: 54px; border-radius: 13px; font-size: 29px; line-height: 42px; }
  .bar { flex-direction: column; align-items: stretch; justify-content: center; align-self: center; gap: 10px; min-height: 112px; padding: 12px 16px; } .bar p { flex: none; flex-direction: column; align-items: flex-start; gap: 7px; font-size: 15px; line-height: 1.5; } .bar p small { margin-top: 3px; font-size: 13px; white-space: normal; } .stowed p { display: none; }
  .hand { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 8px; height: auto; padding: 0; } .hold, .hold:last-child { width: auto; height: auto; aspect-ratio: 3 / 4; } .hold > .lost-card { width: 100%; } .chosen { transform: translateY(-6px); }
}
/* 窗口矮一些，或者复盘时下面有播放条 */
@container lostcities (min-width: 740px) and (min-height: 431px) and (max-height: 600px) and (min-aspect-ratio: 1/1) {
  .felt { --strip: 17px; --line-num: 18px; --heap: 74px; --chip-h: 40px; --net: 18px; --note: 12px; --hand-num: 20px; gap: 8px 16px; padding-block: 2px 8px; } .lane { gap: 5px; padding: 6px 5px; }
  .deck { gap: 5px; } .pack { width: 60px; height: 78px; } .pack b { min-width: 44px; font-size: 23px; line-height: 34px; } .bar { min-height: 78px; padding: 8px 14px; } .bar p { gap: 4px; font-size: 14px; line-height: 1.4; } .hand { gap: 7px; } .hold, .hold:last-child { aspect-ratio: 9 / 10; }
}

/* 手机横屏：探险线转成横排，每种地貌一行，左边对手、右边自己；手牌收成两排放在右侧。双方总分外壳的玩家条上有，这里不重复 */
@container lostcities (max-height: 430px) and (min-aspect-ratio: 5/4) {
  .felt { --gap: 25px; --strip: 14px; --card-w: 34px; --line-num: 14px; --net: 14px; --chip-h: 100%; --hand-num: 17px; grid-template: 'board foe foe' auto 'board deck bar' auto 'board hand hand' minmax(0, 1fr) / minmax(0, 1fr) auto minmax(146px, 27%); gap: 4px 8px; padding: 0 8px 4px; }
  .board { grid-template: repeat(5, minmax(0, 1fr)) / none; gap: 3px; } .lane { grid-template: minmax(0, 1fr) / minmax(0, 1fr) 58px 44px 58px minmax(0, 1fr); gap: 4px; padding: 2px 3px; border-radius: 9px; }
  .bar.survey { gap: 3px; padding-inline: 3px; }
  .bar.survey p { display: none; }
  .bar.survey .ui-button { flex:1; padding-inline:2px; min-width:0; }
  .bar.survey .survey-net {display:inline;}
  .area-mine { display: none; }
  .heap { width: 100%; height: 100%; } .blank { font-size: 18px; } .label { padding: 1px 0; font-size: 11px; line-height: 1.2; } .no svg { display: none; }
  .here { font-size: 11px; line-height: 1.1; writing-mode: vertical-rl; } .stop { bottom: auto; top: 50%; left: auto; right: 6px; translate: 0 -50%; }
  .stream::after { background: linear-gradient(90deg, transparent, rgba(255, 243, 207, .95) 45%, #f6d365 52%, transparent) -120% 0 / 60% 100% no-repeat; animation-name: stream-x; }
  .deck { min-width: 44px; } .pack { width: 38px; height: 44px; } .bar { min-height: 48px; padding: 2px 8px; border-radius: 10px; } .bar p { gap: 6px; font-size: 11.500px; line-height: 1.25; } .bar p small, .bar i em { display: none; } .bar i { padding: 0 7px; line-height: 18px; } .stowed { gap: 5px; padding-inline: 5px; } .stowed .ui-button { flex: 1; min-width: 0; padding: 0; } .stowed svg { display: none; }
  .hand { display: grid; grid-template: repeat(2, minmax(0, 1fr)) / repeat(4, minmax(0, 1fr)); gap: 4px; height: auto; min-height: 0; padding: 0; } .hold, .hold:last-child { width: auto; height: auto; } .hold > .lost-card { width: 100%; border-radius: 7px; } .chosen { transform: translateY(-3px); }
}
@keyframes stream-x { 0% { background-position: -150% 0; opacity: 1; } 100% { background-position: 250% 0; opacity: 1; } }
/* 横屏复盘时只剩一百多像素高：只留牌桌和牌堆数字 */
@container lostcities (max-height: 200px) {
  .felt { --card-w: 28px; --line-num: 13px; --net: 13px; grid-template: 'board deck' minmax(0, 1fr) / minmax(0, 1fr) auto; }
  .lane { padding-block: 0; } .bar, .hand, .seat-panel, .stock { display: none; }
}
@container lostcities (max-width: 580px) and (min-height: 431px) {
  .hand { gap: 0; padding-inline: 0; }
  .hand .hold, .hand .hold:last-child { width: 12.5%; flex: 1 1 0; }
  .hand .hold > .lost-card { width: 100%; }
}
</style>
