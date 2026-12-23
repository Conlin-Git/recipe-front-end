<script setup lang="ts">
import { Check, Dices, Landmark, RotateCw } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import AssetImage from '../../components/games/AssetImage.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameEvent, GameSession, Seat } from '../core/types'
import { MARK_ART } from './art'
import BuildingCard from './BuildingCard.vue'
import { CARD, MARK, rangeText, type CardId, type Color, type MarkId } from './cards'
import Coin from './Coin.vue'
import Die from './Die.vue'
import { canPlus, canReroll, count, goal, has, minor, settle, total, type MachiAction, type MachiState, type Town } from './rules'

const props = defineProps<{ session: GameSession<MachiState, MachiAction>; conn: unknown }>()
const COLORS: Array<{ id: Color; name: string }> = [{ id: 'red', name: '红' }, { id: 'blue', name: '蓝' }, { id: 'green', name: '绿' }, { id: 'purple', name: '紫' }]

// ---------------- 演出队列：界面显示的局面跟着动画走，放完才追上真实局面 ----------------
const shown = shallowRef<MachiState>(props.session.state)
const animating = ref(false)
const rolling = ref(false)
const roll = ref(0)
const news = ref('')
const stage = ref<Color | null>(null)
const pulse = ref('')
const gains = ref<Array<{ id: number; seat: Seat; text: string; bad: boolean }>>([])
const root = ref<HTMLElement | null>(null)
const queue: Array<{ events: GameEvent[]; state: MachiState }> = []
let alive = true
let gainId = 0
onBeforeUnmount(() => { alive = false })
/** AI 连着走时积压的回合加快演出，不让人干等 */
const pace = () => (queue.length > 3 ? 0.4 : queue.length > 1 ? 0.6 : 1)
const spin = ref(0.9)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms * pace()))
/** 后台标签页里动画可能迟迟不结束，超时就继续，不让棋局卡住 */
const fly = (from: Element | null, to: Element | null, duration: number) => Promise.race([flyTo(from, to, { duration: duration * pace() }), wait(duration + 200)])
const find = (selector: string) => root.value?.querySelector(selector) ?? null
/** 对手的城在手机上是缩略条，找不到具体的卡就飞向整座城 */
const cardIn = (seat: Seat, card: CardId) => find(`[data-town="${seat}"] [data-card="${card}"]`) ?? find(`[data-town="${seat}"]`)
const purse = (seat: Seat | null) => find(seat === null ? '[data-bank] .coin' : `[data-town="${seat}"] [data-wallet] .coin`)

props.session.onEvents((events, state) => { queue.push({ events, state }); if (!animating.value) void run() })
watch(() => props.session.state, (state) => { if (!animating.value) shown.value = state })

async function run() {
  animating.value = true
  while (queue.length && alive) {
    const { events, state } = queue.shift()!
    if (!document.hidden && queue.length < 7) for (const e of events) { if (!alive) return; await perform(e, events) }
    else if (events.some((e) => e.type === 'roll')) roll.value++
    stage.value = null
    pulse.value = ''
    shown.value = state
  }
  animating.value = false
  shown.value = props.session.state
}
function edit(change: (s: MachiState) => void) { const s = JSON.parse(JSON.stringify(shown.value)) as MachiState; change(s); shown.value = s }
function gain(seat: Seat, amount: number) {
  const id = ++gainId
  gains.value = [...gains.value, { id, seat, text: amount > 0 ? `+${amount}` : `${amount}`, bad: amount < 0 }]
  setTimeout(() => { gains.value = gains.value.filter((g) => g.id !== id) }, 1100)
}
/** 金币从 from 飞进 seat 的钱包，落袋时才加数字 */
async function pay(from: Seat | null, seat: Seat, amount: number) {
  if (from !== null) { edit((s) => { s.towns[from]!.coins -= amount }); gain(from, -amount) }
  const source = purse(from), target = purse(seat)
  await Promise.all(Array.from({ length: Math.min(amount, 6) }, (_, i) => wait(i * 60).then(() => fly(source, target, 420)).then(() => { play('coin') })))
  edit((s) => { s.towns[seat]!.coins += amount })
  gain(seat, amount)
}

async function perform(e: GameEvent, all: GameEvent[]) {
  const mine = e.seat === props.session.mySeat
  switch (e.type) {
    case 'roll':
      news.value = e.again ? '重掷一次' : ''
      edit((s) => { s.dice = e.dice; s.plus = 0; s.turn = e.seat })
      spin.value = 0.9 * pace()
      roll.value++
      rolling.value = true
      play('dice')
      if (mine) vibrate([10, 60, 10])
      await wait(930)
      rolling.value = false
      break
    case 'plus':
      edit((s) => { s.plus = 2 })
      news.value = '港口：点数加 2'
      play('pop')
      await wait(420)
      break
    case 'settle':
      news.value = e.quiet ? '这个点数没有收入' : ''
      await wait(e.quiet ? 420 : 160)
      break
    case 'tuna':
      news.value = `金枪鱼船：再掷出 ${e.dice.join(' + ')} = ${e.total}`
      play('dice')
      await wait(800)
      break
    case 'income': {
      const color = CARD[e.card as CardId].color
      stage.value = color
      pulse.value = `${e.seat}-${e.card}`
      const many = all.filter((x) => x.type === 'income').length
      await Promise.all([pay(e.from, e.seat, e.amount), wait(many > 6 ? 300 : 460)])
      pulse.value = ''
      await wait(40)
      break
    }
    case 'cityhall': news.value = '市政厅补贴 1 块'; await pay(null, e.seat, 1); break
    case 'airport': news.value = '机场：没有购买，领取 10 块'; await pay(null, e.seat, e.amount); break
    case 'buy': {
      const card = e.card as CardId
      edit((s) => { s.towns[e.seat]!.coins -= CARD[card].cost })
      gain(e.seat, -CARD[card].cost)
      play('card')
      await fly(find(`[data-pile="${card}"]`), cardIn(e.seat, card), 520)
      edit((s) => { const t = s.towns[e.seat]!; t.cards[card] = count(t, card) + 1; const pile = s.piles.find((p) => p.card === card); if (pile) pile.left-- })
      pulse.value = `${e.seat}-${card}`
      if (mine) vibrate(10)
      await wait(260)
      break
    }
    case 'build': {
      const mark = e.mark as MarkId
      edit((s) => { const t = s.towns[e.seat]!; t.coins -= MARK[mark].cost; t.marks.push(mark) })
      gain(e.seat, -MARK[mark].cost)
      news.value = `${nameOf(e.seat)}建成了${MARK[mark].name}`
      play('stamp')
      if (mine) vibrate([14, 40, 14])
      await wait(650)
      break
    }
    case 'trade': {
      const [give, take] = [e.give as CardId, e.take as CardId]
      news.value = `${nameOf(e.seat)}用${CARD[give].name}换来${CARD[take].name}`
      play('card')
      await Promise.all([fly(cardIn(e.seat, give), cardIn(e.target, give), 620), fly(cardIn(e.target, take), cardIn(e.seat, take), 620)])
      await wait(400)
      break
    }
    case 'again': news.value = '两颗相同，再来一回合'; play('combo', 3); await wait(650); break
    case 'restock': play('slide'); await wait(160); break
    case 'win': play('combo', 6); break
  }
}

// ---------------- 操作 ----------------
const me = computed<Seat>(() => props.session.mySeat ?? 0)
const ready = computed(() => props.session.isMyTurn && !props.session.busy && !animating.value && !props.session.result && props.session.mode !== 'replay')
const phase = computed(() => (ready.value ? shown.value.phase : null))
const myTown = computed(() => shown.value.towns[me.value]!)
const act = (action: MachiAction) => { if (ready.value) props.session.dispatch(action) }

type Pick = { kind: 'card'; id: CardId } | { kind: 'mark'; id: MarkId }
const picked = ref<Pick | null>(null)
const tipOf = (id: CardId) => `${CARD[id].name} · ${rangeText(CARD[id])} 点|${CARD[id].text}`
const isCard = (id: CardId) => picked.value?.kind === 'card' && picked.value.id === id
const isMark = (id: MarkId) => picked.value?.kind === 'mark' && picked.value.id === id
function choose(p: Pick) { picked.value = picked.value?.id === p.id ? null : p; play('tick') }
/** 买不了的原因，写在卡上；能买返回空串 */
function shortage(t: Town, p: Pick): string {
  if (p.kind === 'mark') return has(t, p.id) ? '已建成' : t.coins < MARK[p.id].cost ? `差 ${MARK[p.id].cost - t.coins}` : ''
  if (!shown.value.piles.some((x) => x.card === p.id && x.left)) return '售罄'
  if (CARD[p.id].color === 'purple' && count(t, p.id)) return '已有'
  return t.coins < CARD[p.id].cost ? `差 ${CARD[p.id].cost - t.coins}` : ''
}
/** 轮到我买时标出差几块；其他时候只标售罄和已有 */
function noteOf(id: CardId): string { const why = shortage(myTown.value, { kind: 'card', id }); return why.startsWith('差') && phase.value !== 'buy' ? '' : why }
const detail = computed(() => {
  const p = picked.value
  if (!p) return null
  const def = p.kind === 'card' ? CARD[p.id] : MARK[p.id]
  return { name: def.name, text: def.text, cost: def.cost, tag: p.kind === 'card' ? `${rangeText(CARD[p.id])} 点` : '地标', tone: p.kind === 'card' ? CARD[p.id].color : 'mark', why: shortage(myTown.value, p) }
})
function buy() {
  const p = picked.value
  if (!p || detail.value?.why) return
  picked.value = null
  act(p.kind === 'card' ? { type: 'buy', card: p.id } : { type: 'build', mark: p.id })
}
watch(phase, (now) => { if (now !== 'buy' && now !== null) picked.value = null; swap.value = { target: null, take: null, give: null } })

/** 如果就用这个点数，我这回合的净收入 */
function forecast(sum: number): string {
  const { coins } = settle(shown.value.towns, me.value, sum)
  const d = coins[me.value]! - myTown.value.coins
  return d > 0 ? `赚 ${d}` : d < 0 ? `亏 ${-d}` : '不赚'
}

// ---------------- 商业中心 ----------------
const swap = ref<{ target: Seat | null; take: CardId | null; give: CardId | null }>({ target: null, take: null, give: null })
const cardsOf = (t: Town) => (Object.keys(CARD) as CardId[]).filter((id) => count(t, id))
/** 换建筑时，直接从下面自己的城里点一张交出去 */
const givable = (id: CardId) => phase.value === 'trade' && main.value === me.value && minor(id)
/** 点已建成的建筑：换建筑时交出它，其余时候看触发点数和收益 */
function tapOwned(id: CardId) {
  if (!givable(id)) return choose({ kind: 'card', id })
  picked.value = null
  swap.value = { ...swap.value, give: id }
}
const rivals = computed(() => shown.value.towns.map((_, i) => (me.value + i) % shown.value.towns.length).filter((i) => i !== me.value))
function trade() { const { target, take, give } = swap.value; if (target !== null && take && give) act({ type: 'trade', target, take, give }) }

// ---------------- 看谁的城 ----------------
const main = ref<Seat>(me.value)
watch([me, animating, () => props.session.isMyTurn], () => { if (!animating.value && props.session.isMyTurn) main.value = me.value })
const others = computed(() => shown.value.towns.map((_, i) => (me.value + i) % shown.value.towns.length).filter((i) => i !== main.value))
const mainTown = computed(() => shown.value.towns[main.value]!)
/** 同屏多人时每个人都坐在这台设备前，用名字而不是「我」 */
const shared = computed(() => props.session.mode === 'local' && props.session.players.filter((p) => p.kind === 'human').length > 1)
const nameOf = (seat: Seat) => (seat === props.session.mySeat && !shared.value ? '我' : props.session.players[seat]?.name ?? `玩家 ${seat + 1}`)
const gainsOf = (seat: Seat) => gains.value.filter((g) => g.seat === seat)
const marks = computed(() => goal(shown.value))
const sum = computed(() => total(shown.value))

const tip = computed(() => {
  const s = shown.value
  if (props.session.result && !animating.value) return '对局结束'
  if (rolling.value) return `${nameOf(s.turn)}掷骰子`
  if (stage.value) return `${sum.value} 点结算`
  if (props.session.mode === 'replay') return `${nameOf(s.turn)}的回合`
  if (!ready.value) return animating.value ? news.value || '结算中' : `等${nameOf(props.session.active[0] ?? s.turn)}${{ roll: '掷骰子', rolled: '决定是否重掷', tv: '选人收钱', trade: '交换建筑', buy: '购买', over: '' }[s.phase]}`
  if (s.phase === 'roll') return shared.value ? `轮到${nameOf(me.value)}：掷骰子` : '轮到你：掷骰子'
  if (s.phase === 'rolled') return `掷出 ${sum.value} 点`
  if (s.phase === 'tv') return '电视台：选一位对手收 5 块'
  if (s.phase === 'trade') return !swap.value.take ? '商业中心：选一张对手的建筑' : !swap.value.give ? `拿${CARD[swap.value.take].name}，再从我的城里选一张交出` : `用${CARD[swap.value.give].name}换${CARD[swap.value.take].name}`
  return `有 ${myTown.value.coins} 块，可以买一张建筑或建一座地标`
})
</script>

<template>
  <div ref="root" class="mk">
    <div class="layout" :class="`n${shown.towns.length}`">
      <section class="foes" aria-label="其他玩家的城">
        <button v-for="seat in others" :key="seat" type="button" class="foe" :class="{ on: shown.turn === seat && !session.result }" :data-town="seat" @click="main = seat">
          <span class="who"><b>{{ nameOf(seat) }}</b><span class="wallet num" data-wallet><Coin />{{ shown.towns[seat]!.coins }}<i v-for="g in gainsOf(seat)" :key="g.id" class="gain" :class="{ bad: g.bad }">{{ g.text }}</i></span></span>
          <span class="flags"><span v-for="m in marks" :key="m.id" class="flag" :class="{ up: has(shown.towns[seat]!, m.id) }" :data-tip="`${m.name}|${m.text}`"><svg viewBox="0 0 48 36" aria-hidden="true" v-html="MARK_ART[m.id]" /></span></span>
          <span class="chips"><span v-for="id in cardsOf(shown.towns[seat]!)" :key="id" class="chip-card num" :class="[CARD[id].color, { pulse: pulse === `${seat}-${id}` }]" :data-card="id" :data-tip="tipOf(id)"><b>{{ rangeText(CARD[id]) }}</b><em>{{ CARD[id].name }}</em><small v-if="count(shown.towns[seat]!, id) > 1">×{{ count(shown.towns[seat]!, id) }}</small></span></span>
        </button>
      </section>

      <section class="mid" aria-label="骰子与结算" :style="{ '--spin': `${spin}s` }">
        <span class="bank" data-bank><Coin /><Coin /><Coin /><small>银行</small></span>
        <span class="dice"><Die v-for="(v, i) in shown.dice.length ? shown.dice : [1]" :key="i" :value="v" :roll="roll" :index="i" :faded="!shown.dice.length" /></span>
        <span class="sum"><b class="num">{{ rolling || !shown.dice.length ? '·' : sum }}</b><small v-if="shown.plus && !rolling">含港口 +2</small></span>
        <span class="track">
          <span class="lights"><i v-for="c in COLORS" :key="c.id" :class="[c.id, { on: stage === c.id }]">{{ c.name }}</i></span>
          <small>{{ news || (shown.harbor ? `牌堆还有 ${shown.deckLeft} 张` : '结算顺序') }}</small>
        </span>
      </section>

      <section class="shop" data-tour="step-2" aria-label="市场">
        <div v-if="phase === 'tv'" class="panel">
          <button v-for="seat in rivals" :key="seat" type="button" class="target press" :disabled="!shown.towns[seat]!.coins" @click="act({ type: 'tv', target: seat })"><b>{{ nameOf(seat) }}</b><span class="wallet num"><Coin />{{ shown.towns[seat]!.coins }}</span><em>收 {{ Math.min(5, shown.towns[seat]!.coins) }} 块</em></button>
        </div>
        <div v-else-if="phase === 'trade'" class="panel swap">
          <div v-for="seat in rivals" :key="seat"><h4>拿{{ nameOf(seat) }}的</h4><div class="line"><button v-for="id in cardsOf(shown.towns[seat]!).filter(minor)" :key="id" type="button" @click="picked = null; swap = { ...swap, target: seat, take: id }"><BuildingCard mini :card="id" :count="count(shown.towns[seat]!, id)" :picked="swap.target === seat && swap.take === id" /></button></div></div>
        </div>
        <TransitionGroup v-else tag="div" name="pile" class="market" :class="{ few: shown.piles.length <= 10 }">
          <button v-for="p in shown.piles" :key="p.card" type="button" class="pile" :data-pile="p.card" :data-tip="tipOf(p.card)" :aria-label="`${CARD[p.card].name}，${rangeText(CARD[p.card])} 点，${CARD[p.card].cost} 块，余 ${p.left} 张。${CARD[p.card].text}`" @click="choose({ kind: 'card', id: p.card })">
            <BuildingCard :card="p.card" :left="p.left" :picked="isCard(p.card)" :note="noteOf(p.card)" :dim="!!noteOf(p.card)" />
          </button>
        </TransitionGroup>
      </section>

      <section class="mine" :class="{ on: shown.turn === main && !session.result }" :data-town="main">
        <header>
          <b>{{ nameOf(main) }}<template v-if="main === me && session.mySeat !== null && !shared">的城</template></b>
          <button v-if="main !== me && !animating" type="button" class="back" @click="main = me">回到{{ session.mySeat === null ? '第一位' : '我的城' }}</button>
          <span class="wallet big num" data-wallet><Coin />{{ mainTown.coins }}<i v-for="g in gainsOf(main)" :key="g.id" class="gain" :class="{ bad: g.bad }">{{ g.text }}</i></span>
        </header>
        <div class="marks" data-tour="step-3">
          <button v-for="m in marks" :key="m.id" type="button" class="mark" :data-mark="m.id" :data-tip="`${m.name} · ${m.cost} 块|${m.text}`" :class="{ up: has(mainTown, m.id), can: main === me && phase === 'buy' && !shortage(myTown, { kind: 'mark', id: m.id }), picked: isMark(m.id) }" :aria-label="`${m.name}，${has(mainTown, m.id) ? '已建成' : `${m.cost} 块`}。${m.text}`" @click="choose({ kind: 'mark', id: m.id })">
            <AssetImage class="shot" :src="`machikoro/landmarks/${m.id}`"><template #fallback><svg class="shot" viewBox="0 0 48 36" aria-hidden="true" v-html="MARK_ART[m.id]" /></template></AssetImage><b>{{ m.name }}</b><small class="num"><Check v-if="has(mainTown, m.id)" :size="13" /><template v-else><Coin />{{ m.cost }}</template></small>
          </button>
        </div>
        <div class="owned">
          <button
            v-for="id in cardsOf(mainTown)" :key="id" type="button" class="own" :class="{ give: givable(id) }" :data-card="id" :data-tip="tipOf(id)"
            :aria-label="givable(id) ? `交出${CARD[id].name}` : `${CARD[id].name}，${rangeText(CARD[id])} 点。${CARD[id].text}`" @click="tapOwned(id)"
          ><BuildingCard mini :card="id" :count="count(mainTown, id)" :pulse="pulse === `${main}-${id}`" :picked="givable(id) ? swap.give === id : isCard(id)" :dim="phase === 'trade' && !givable(id)" /></button>
        </div>
      </section>

      <footer class="act" data-tour="step-1" :class="{ stack: phase === 'rolled' }">
        <div class="say" aria-live="polite">
          <p v-if="detail" class="info"><i :class="detail.tone">{{ detail.tag }}</i><b>{{ detail.name }}</b><span>{{ detail.text }}</span></p>
          <p v-else>{{ tip }}</p>
        </div>
        <div v-if="ready" class="btns">
          <template v-if="phase === 'roll'">
            <UiButton variant="primary" @click="act({ type: 'roll', dice: 1 })"><Dices :size="18" />{{ has(myTown, 'station') ? '掷 1 颗' : '掷骰子' }}</UiButton>
            <UiButton v-if="has(myTown, 'station')" variant="primary" @click="act({ type: 'roll', dice: 2 })"><Dices :size="18" />掷 2 颗</UiButton>
          </template>
          <template v-else-if="phase === 'rolled'">
            <UiButton v-if="canReroll(shown)" @click="act({ type: 'reroll' })"><RotateCw :size="16" />重掷</UiButton>
            <UiButton v-if="canPlus(shown)" @click="act({ type: 'keep', plus: true })">+2 变 {{ sum + 2 }}<small>{{ forecast(sum + 2) }}</small></UiButton>
            <UiButton variant="primary" @click="act({ type: 'keep', plus: false })">就用 {{ sum }}<small>{{ forecast(sum) }}</small></UiButton>
          </template>
          <template v-else-if="phase === 'trade'">
            <UiButton @click="act({ type: 'notrade' })">不换</UiButton>
            <UiButton variant="primary" :disabled="!swap.take || !swap.give" @click="trade">交换</UiButton>
          </template>
          <template v-else-if="phase === 'buy'">
            <UiButton @click="act({ type: 'pass' })">{{ has(myTown, 'airport') ? '不买，领 10 块' : '不买' }}</UiButton>
            <UiButton v-if="detail" variant="primary" :disabled="!!detail.why" @click="buy"><Landmark v-if="picked?.kind === 'mark'" :size="16" />{{ detail.why ? (detail.why.startsWith('差') ? `还${detail.why} 块` : detail.why) : `${picked?.kind === 'mark' ? '建造' : '买下'} · ${detail.cost} 块` }}</UiButton>
          </template>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.mk { --mk-card: linear-gradient(#ffffff, #f2f6fb); --mk-ink: #1e293b; --mk-ink-2: #64748b; height: 100%; container-type: size; overflow: hidden; }
[data-theme='dark'] .mk { --mk-card: linear-gradient(#172033, #111827); --mk-ink: #eef2f9; --mk-ink-2: #94a3b8; }
.layout { display: grid; grid-template: "foes" auto "mid" auto "shop" minmax(0, 1fr) "mine" auto "act" auto / minmax(0, 1fr); gap: 7px; height: 100%; padding: 4px 8px max(6px, env(safe-area-inset-bottom)); }
.red { --tone: #c0432f; }
.blue { --tone: #3a78bd; }
.green { --tone: #43874a; }
.purple { --tone: #7a50a8; }

.wallet { position: relative; display: inline-flex; align-items: center; gap: 4px; font-size: 15px; font-weight: 750; color: var(--text-h); }
.big { --coin: 24px; font-size: 22px; }
.gain { position: absolute; right: 0; top: -4px; padding: 0 6px; border-radius: 8px; background: #1f7a50; color: #fff; font-size: 13px; font-style: normal; font-weight: 750; line-height: 20px; pointer-events: none; animation: rise 1.1s var(--ease-out) both; z-index: 5; }
.gain.bad { background: #b3261e; }
@keyframes rise { 0% { transform: translateY(8px); opacity: 0; } 25% { opacity: 1; } 70% { opacity: 1; } 100% { transform: translateY(-20px); opacity: 0; } }

.foe .gain { top: 14px; }
.mine .gain { left: calc(100% + 6px); right: auto; top: 6px; }
.foes { grid-area: foes; display: flex; gap: 6px; min-width: 0; }
.foe { flex: 1 1 0; display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 5px 7px 6px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface); text-align: left; }
.foe.on { border-color: var(--accent); }
.who { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.who > b { overflow: hidden; font-size: 13px; font-weight: 600; line-height: 1.4; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.flags { display: flex; gap: 2px; }
.flag { flex: 0 1 26px; padding: 1px; border-radius: 5px; background: var(--surface-3); filter: grayscale(1); opacity: .4; }
.flag.up { background: #f6d98b; filter: none; opacity: 1; }
[data-theme='dark'] .flag.up { background: #d977064d; box-shadow: inset 0 0 0 1px #d9770699; }
.chips { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 3px; }
.chip-card { display: inline-flex; align-items: center; border-radius: 6px; background: var(--tone); color: #fff; font-size: 11px; line-height: 17px; }
.chip-card b { padding: 0 4px; font-weight: 750; }
.chip-card em { display: none; font-style: normal; }
.chip-card small { padding-right: 4px; font-size: 11px; }
.chip-card.pulse { animation: glow .5s var(--ease-out); }
@keyframes glow { 0% { box-shadow: 0 0 0 0 var(--tone); } 35% { transform: scale(1.3); box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 55%, transparent), 0 0 16px var(--tone); } }

.mid { grid-area: mid; display: flex; align-items: center; gap: 12px; min-height: 66px; padding: 6px 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-2); --d: 40px; }
.bank { position: relative; display: grid; grid-template-columns: repeat(3, 9px); justify-items: center; padding-right: 9px; --coin: 20px; }
.bank small { grid-column: 1 / -1; margin: 1px -9px 0 0; font-size: 11.5px; color: var(--text); white-space: nowrap; }
.dice { display: flex; gap: 20px; padding: 0 6px; }
.sum { display: grid; justify-items: center; min-width: 30px; }
.sum b { font-size: 26px; font-weight: 750; line-height: 1; color: var(--text-h); }
.sum small { margin-top: 3px; font-size: 11px; white-space: nowrap; color: var(--text); }
.track { flex: 1; display: grid; gap: 5px; justify-items: end; min-width: 0; margin-left: auto; text-align: right; }
.track small { font-size: 12px; line-height: 1.35; color: var(--text); }
.lights { display: flex; gap: 4px; }
.lights i { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: color-mix(in srgb, var(--tone) 24%, var(--surface)); color: var(--text-h); font-size: 11.5px; font-style: normal; transition: transform .34s var(--ease-spring), background-color .2s; }
.lights .on { background: var(--tone); color: #fff; transform: scale(1.28); }

.shop { grid-area: shop; display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
.market { position: relative; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); grid-auto-rows: minmax(80px, 1fr); gap: 6px; flex: 1 0 auto; max-height: calc(var(--rows, 3) * 122px); margin-block: auto; padding: 3px; }
.market.few { --rows: 2; }
.pile, .line button { min-width: 0; padding: 0; border: 0; background: none; }
.pile { animation: none; }
.pile-enter-active { transition: transform .34s var(--ease-spring), opacity .3s; }
.pile-enter-from { opacity: 0; transform: rotateY(80deg) scale(.8); }
.pile-move { transition: transform .4s var(--ease-out); }
.pile-leave-active { display: none; }
.panel { display: flex; flex-direction: column; justify-content: center; gap: 10px; flex: 1 0 auto; }
.target { display: flex; align-items: center; gap: 14px; min-height: 58px; padding: 8px 16px; border: 1.5px solid var(--accent-border); border-radius: 14px; background: var(--surface); color: var(--text-h); }
.target:disabled { opacity: .45; }
.target em { margin-left: auto; padding: 5px 12px; border-radius: 9px; background: var(--accent); color: var(--on-accent); font-size: 14px; font-style: normal; font-weight: 600; }
.swap { justify-content: flex-start; gap: 4px; padding: 2px; }
.swap h4 { font-size: 13px; }
.line { display: flex; gap: 6px; padding: 4px 3px; overflow-x: auto; scrollbar-width: none; }
.line button { flex: 0 0 52px; height: 62px; }

.mine { grid-area: mine; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 8px; min-width: 0; padding: 6px 8px; border: 1.5px solid var(--border); border-radius: 14px; background: var(--surface); }
.mine.on { border-color: var(--accent-border); }
.mine header { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; min-width: 50px; font-size: 13px; color: var(--text-h); }
.mine header > b { max-width: 76px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.back { padding: 2px 8px; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--surface); font-size: 12.5px; color: var(--text-h); }
.marks { display: flex; align-items: center; gap: 5px; }
.mark { flex: 1 1 0; display: grid; justify-items: center; min-width: 0; padding: 2px 1px 3px; border: 1.5px dashed var(--border-strong); border-radius: 10px; background: var(--surface-2); color: var(--text-h); --coin: 12px; transition: transform .34s var(--ease-spring), border-color .2s; }
.mark :deep(.shot) { width: min(100%, 36px); aspect-ratio: 4 / 3; border-radius: 6px; object-fit: cover; opacity: .6; filter: grayscale(.9); transition: filter .4s, opacity .4s; }
.mark b { max-width: 100%; overflow: hidden; font-size: 11.5px; font-weight: 600; line-height: 1.3; white-space: nowrap; }
.mark small { display: flex; align-items: center; gap: 2px; min-height: 16px; font-size: 12px; font-weight: 700; line-height: 1.3; }
.mark.up { border-style: solid; border-color: #d9a233; background: linear-gradient(#fdf0cb, #f5d88c); color: #4a3510; animation: raise .34s var(--ease-spring); }
[data-theme='dark'] .mark.up { border-color: #d9770680; background: radial-gradient(90% 90% at 50% 0, #d9770642, transparent), #1a2133; color: #fbe3b4; box-shadow: 0 0 14px -4px #d9770699; }
.mark.up :deep(.shot) { opacity: 1; filter: none; }
@keyframes raise { from { transform: translateY(12px) scale(.8); } }
.mark.can { border-style: solid; border-color: var(--success); }
.mark.can :deep(.shot) { opacity: 1; filter: none; }
.mark.picked { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); transform: translateY(-2px); }
.owned { grid-column: 1 / -1; display: flex; gap: 5px; margin: -5px -8px -5px; padding: 8px 8px 7px; overflow-x: auto; scrollbar-width: none; }
.own { flex: 0 0 50px; height: 58px; padding: 0; border: 0; background: none; }
.marks:has(:nth-child(5)) { gap: 3px; }
.marks:has(:nth-child(5)) .mark { padding-inline: 0; }
.marks:has(:nth-child(5)) b { font-size: 10px; letter-spacing: -.3px; }

.act { grid-area: act; display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 52px; }
.say { flex: 1; min-width: 0; }
.say p { font-size: 14.5px; line-height: 1.4; color: var(--text-h); }
.info b { margin-right: 6px; }
.info span { color: var(--text); font-size: 13px; }
.info i { --tone: #a8741a; display: inline-block; margin-right: 6px; padding: 0 6px; border-radius: 6px; background: var(--tone); color: #fff; font-size: 12px; font-style: normal; font-weight: 650; line-height: 19px; }
.info i.red { --tone: #c0432f; } .info i.blue { --tone: #3a78bd; } .info i.green { --tone: #43874a; } .info i.purple { --tone: #7a50a8; }
.btns { flex: none; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; max-width: 64%; }
.btns small { font-size: 12.5px; opacity: .85; }
.stack { flex-direction: column; align-items: stretch; gap: 4px; }
.stack .say { flex: none; }
.stack .btns { flex-wrap: nowrap; max-width: none; }
.stack .btns > :deep(button) { flex: 1 1 auto; gap: 6px; padding: 0 8px; }

/* 桌面：左侧对手，右侧骰子、市场、我的城 */
@container (min-width: 820px) and (min-height: 480px) {
  .layout { grid-template: "foes mid" auto "foes shop" minmax(0, 1fr) "foes mine" auto "foes act" auto / 226px minmax(0, 1fr); gap: 10px 18px; padding: 4px 18px 14px; }
  .foes { flex-direction: column; gap: 10px; overflow-y: auto; scrollbar-width: none; }
  .foe { flex: none; gap: 7px; padding: 10px 12px 12px; border-radius: 16px; }
  .foe:hover { border-color: var(--border-strong); }
  .who > b { font-size: 15px; }
  .foe .wallet { --coin: 20px; font-size: 18px; }
  .flags { gap: 4px; }
  .flag { flex-basis: 34px; }
  .chips { gap: 4px; }
  .chip-card { font-size: 12.5px; line-height: 21px; }
  .chip-card em { display: inline; padding-right: 5px; }
  .chip-card b { padding: 0 5px; background: #0002; border-radius: 6px 0 0 6px; margin-right: 5px; }
  .mid { gap: 22px; min-height: 92px; padding: 10px 22px; --d: 54px; }
  .bank { --coin: 28px; grid-template-columns: repeat(3, 13px); padding-right: 13px; }
  .bank small { margin-right: -13px; }
  .dice { gap: 28px; padding: 0 12px; }
  .sum b { font-size: 36px; }
  .lights i { width: 30px; height: 30px; font-size: 13px; }
  .track small { font-size: 13.5px; }
  .market { grid-template-columns: repeat(8, minmax(0, 1fr)); grid-auto-rows: minmax(104px, 1fr); gap: 10px; max-height: 324px; }
  .market.few { grid-template-columns: repeat(5, minmax(0, 118px)); justify-content: center; }
  .pile { transition: transform .34s var(--ease-spring); }
  .pile:hover { transform: translateY(-3px); }
  .pile :deep(b) { font-size: 13.5px; }
  .panel { flex-direction: row; align-items: center; }
  .target { flex: 1; flex-direction: column; justify-content: center; gap: 8px; max-width: 220px; min-height: 130px; }
  .target em { margin: 0; }
  .swap { flex-direction: column; align-items: stretch; justify-content: center; gap: 4px; }
  .swap > div { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; }
  .swap h4 { margin: 0; font-size: 14px; }
  .line button { flex-basis: 60px; height: 71px; }
  .mine { gap: 8px 22px; padding: 10px 16px; }
  .mine header { gap: 4px; min-width: 96px; font-size: 16px; }
  .mine header > b { max-width: 130px; }
  .big { --coin: 32px; font-size: 30px; }
  .marks, .marks:has(:nth-child(5)) { gap: 8px; }
  .marks:has(:nth-child(5)) b { font-size: 12.5px; letter-spacing: 0; }
  .mark { flex: 0 0 74px; align-content: center; }
  .mark :deep(.shot) { width: 52px; }
  .mark b { font-size: 12.5px; }
  .owned { flex-wrap: wrap; gap: 6px; max-height: 162px; margin: -4px; padding: 7px; overflow-y: auto; }
  .own { flex-basis: 60px; height: 71px; }
  .act { min-height: 56px; }
  .stack { flex-direction: row; align-items: center; }
  .stack .say { flex: 1; }
  .stack .btns > :deep(button) { padding: 0 18px; }
  .say p { font-size: 15.5px; }
  .info span { font-size: 14px; }
}
/* 手机横屏：三栏 */
@container (max-height: 420px) {
  .layout { grid-template: "foes shop mid" auto "foes shop mine" minmax(0, 1fr) "act act act" auto / 118px minmax(0, 1fr) minmax(0, 300px); gap: 5px 8px; padding: 2px 8px 4px; }
  .foes { flex-direction: column; overflow-y: auto; scrollbar-width: none; }
  .foe { flex: none; }
  .mid { min-height: 50px; padding: 3px 10px; --d: 30px; }
  .mine { align-content: start; overflow-y: auto; }
  .act { min-height: 44px; }
}
</style>
