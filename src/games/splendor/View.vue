<script setup lang="ts">
import { Bookmark, Check, Crown, X } from 'lucide-vue-next'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import FloatingDelta from '../../components/ui/FloatingDelta.vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { flyTo } from '../../design-system/motion'
import { play, vibrate } from '../../design-system/sound'
import type { GameSession, Seat } from '../core/types'
import CardBack from '../shared/CardBack.vue'
import { useWin } from '../shared/moments'
import { cardOf, GEM_NAMES, GOLD, NOBLE_POINTS, nobleOf } from './cards'
import Court from './Court.vue'
import DevCard from './DevCard.vue'
import { engine } from './engine'
import GemChip from './GemChip.vue'
import GemIcon from './GemIcon.vue'
import NobleArt from './NobleArt.vue'
import { canClaim, inShowcase, showcaseSlot, bonusOf, HAND_LIMIT, pointsOf, quote, RESERVE_LIMIT, type SplendorAction, type SplendorState, sum } from './model'
import Scenery from './Scenery.vue'

const props = defineProps<{ session: GameSession<SplendorState, SplendorAction> }>()
const root = ref<HTMLElement | null>(null)
const s = computed(() => props.session.state)
/** 观战与复盘时底部固定显示 1 号座位 */
const me = computed(() => props.session.mySeat ?? 0)
const mine = computed(() => s.value.players[me.value]!)
const live = computed(() => props.session.mode !== 'replay' && props.session.mySeat !== null && !props.session.result)
const canAct = computed(() => live.value && props.session.isMyTurn && !props.session.busy)
const boards = computed(() => s.value.players.map((p, seat) => ({ seat, name: props.session.players[seat]?.name ?? `玩家 ${seat + 1}`, gems: p.gems, total: sum(p.gems), bonus: bonusOf(p), points: pointsOf(p), commission: p.commission, selfBought: p.selfBought, reserved: p.reserved, nobles: p.nobles.length })))
const my = computed(() => boards.value[me.value]!)
/** 从自己的下家开始排，和出手顺序一致 */
const rivals = computed(() => Array.from({ length: s.value.players.length - 1 }, (_, i) => boards.value[(me.value + 1 + i) % s.value.players.length]!))
const ROWS = [2, 1, 0]
/** 三级牌背的底色，对应 1、2、3 级 */
const BACKS = ['#2d7353', '#c4821a', '#2d6699'] as const

// ---- 选择 ----
const picks = ref<number[]>([])
const drops = ref([0, 0, 0, 0, 0, 0])
const focus = ref<{ card: string } | { level: number } | null>(null)
const hover = ref<string | null>(null)
const clear = () => { picks.value = []; focus.value = null; drops.value = [0, 0, 0, 0, 0, 0] }
watch(() => [s.value.turn, s.value.phase], clear)
// 选中的卡被别人拿走时取消选中
watch(s, (next) => { const f = focus.value; if (f && 'card' in f && !next.table.some((r) => r.includes(f.card)) && !mine.value.reserved.some((r) => r.id === f.card)) focus.value = null })

const quotes = computed(() => {
  const ids = [...s.value.table.flat(), ...mine.value.reserved.map((r) => r.id)].filter((id): id is string => !!id)
  return new Map(ids.map((id) => [id, quote(mine.value.gems, my.value.bonus, cardOf(id))]))
})
const focused = computed(() => (focus.value && 'card' in focus.value ? focus.value.card : null))
const affordable = (id: string) => !props.session.result && !!quotes.value.get(id)?.ok
const shortOf = (id: string) => (focused.value === id || (hover.value === id && !focused.value) ? (quotes.value.get(id)?.ok ? null : quotes.value.get(id)?.short) : null)
const extra = computed(() => my.value.total - HAND_LIMIT)
const why = (action: SplendorAction) => (props.session.mySeat === null ? '观战中' : engine.validate(s.value, props.session.mySeat, action, { rand: 0, now: 0 }))

function tapGem(c: number) {
  if (!canAct.value || s.value.phase !== 'main') return
  focus.value = null
  const list = picks.value
  if (list.includes(c)) picks.value = list.length === 1 && s.value.bank[c]! >= 4 ? [c, c] : list.filter((x) => x !== c)
  else if (s.value.bank[c]) picks.value = list.length === 2 && list[0] === list[1] ? [c] : list.length === 3 ? [...list.slice(1), c] : [...list, c]
  else { play('error'); return }
  play('gem', c)
}
function tapCard(id: string) {
  picks.value = []
  focus.value = focused.value === id ? null : { card: id }
  play('slide')
}
function tapDeck(level: number) {
  if (!canAct.value || s.value.phase !== 'main' || !s.value.left[level]) return
  picks.value = []
  focus.value = focus.value && 'level' in focus.value && focus.value.level === level ? null : { level }
  play('slide')
}
function tapMine(c: number) {
  if (!canAct.value || s.value.phase !== 'discard') return
  const next = [...drops.value]
  if (next[c]! < my.value.gems[c]! && sum(next) < extra.value) next[c]!++
  else next[c] = 0
  drops.value = next
  play('gem', c)
}
function tapNoble(id: string) { if (canAct.value && s.value.phase === 'noble' && s.value.choice.includes(id)) send({ type: 'noble', id }) }
function send(action: SplendorAction) { if (canAct.value) props.session.dispatch(action) }

const takeIssue = computed(() => (picks.value.length ? why({ type: 'take', colors: picks.value }) : null))
const buyable = computed(() => !!focused.value && canAct.value && !why({ type: 'buy', card: focused.value }))
const reserveAction = computed<SplendorAction | null>(() => {
  if (!focus.value) return null
  if ('level' in focus.value) return { type: 'reserve', level: focus.value.level }
  return s.value.table.some((r) => r.includes((focus.value as { card: string }).card)) ? { type: 'reserve', card: focus.value.card } : null
})
const canPass = computed(() => canAct.value && s.value.phase === 'main' && !why({ type: 'pass' }))
const gift = computed(() => !!focused.value && canClaim(s.value, me.value, focused.value))
const payment = computed(() => (focused.value ? quotes.value.get(focused.value) ?? null : null))
const nameOf = (seat: Seat) => boards.value[seat]?.name ?? ''

const hint = computed(() => {
  const p = payment.value
  if (props.session.result || s.value.over) return '对局结束'
  if (focused.value && p && !p.ok) return `还差 ${p.gap} 颗${my.value.gems[GOLD] ? '（已算上黄金）' : ''}`
  if (focused.value && p && inShowcase(s.value, focused.value)) return `${gift.value ? `可领 1 颗${GEM_NAMES[cardOf(focused.value).color]}` : '展柜缺货'} · ${sum(p.pay) ? '支付' : '免费'}`
  if (focused.value && mine.value.commission && (mine.value.selfBought ?? 0) + 1 === mine.value.commission && mine.value.reserved.some(r => r.id === focused.value)) return '完成委托 +1 声望'
  if (focused.value && p) return sum(p.pay) ? '支付' : '折扣已经全部抵扣，免费'
  if (props.session.mode === 'replay') return `轮到 ${nameOf(s.value.turn)}`
  if (!props.session.isMyTurn) return `等 ${nameOf(s.value.turn)} 行动`
  if (s.value.phase === 'discard') return `宝石最多留 10 个，点自己的宝石放回 ${extra.value} 个`
  if (s.value.phase === 'noble') return `${s.value.choice.length} 位贵族都想来，点一位邀请`
  if (picks.value.length) return takeIssue.value ? (picks.value.length === 1 ? '再选两颗不同色，或再点一下拿两颗' : takeIssue.value) : '选好了，确认拿取'
  if (focus.value) return '暗中保留牌堆顶这张，别人看不到'
  if (canPass.value) return '这回合没有可以做的事'
  return '轮到你：选宝石，或点一张卡'
})

// ---- 动效与音效 ----
const at = (selector: string) => root.value?.querySelector(selector) ?? null
const spot = (seat: Seat, c: number) => at(`[data-gem="${seat}-${c}"]`)
/** 每一笔得分由事件给出：同屏对战时得分和换座位同时发生，盯着数字的差值会漏掉或算到别人头上；复盘没有事件，也就不会乱飘 */
const gains = ref<Array<{ id: number; seat: Seat; amount: number }>>([])
let gainId = 0
function score(seat: Seat, amount: number) {
  if (!amount) return
  const id = ++gainId
  gains.value = [...gains.value, { id, seat, amount }]
  later(() => { gains.value = gains.value.filter((g) => g.id !== id) }, 1100)
}
const gainsOf = (seat: Seat) => gains.value.filter((g) => g.seat === seat)
const visit = ref<{ id: string; seat: Seat; key: number } | null>(null)
const timers = new Set<ReturnType<typeof setTimeout>>()
const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
onBeforeUnmount(() => timers.forEach(clearTimeout))

/** 页面在后台时动画不推进，切回来会一次涌出，直接跳过 */
const fly: typeof flyTo = (...args) => (document.hidden ? Promise.resolve() : flyTo(...args))
props.session.onEvents((events) => {
  for (const e of events) {
    if (e.type === 'take') (e.colors as number[]).forEach((c, i) => later(() => { void fly(at(`[data-bank="${c}"]`), spot(e.seat, c), { duration: 420 }); play('gem', i) }, i * 95))
    if (e.type === 'discard') (e.gems as number[]).forEach((n, c) => { if (n) { void fly(spot(e.seat, c), at(`[data-bank="${c}"]`)); play('gem', c) } })
    if (e.type === 'reserve') {
      void fly(at(e.slot === null ? `[data-deck="${e.level}"]` : `[data-card="${e.card}"]`), at(`[data-hold="${e.seat}"]`), { duration: 480 })
      play('card')
      if (e.gold) later(() => { void fly(at(`[data-bank="${GOLD}"]`), spot(e.seat, GOLD)); play('coin') }, 180)
    }
    if (e.type === 'buy') {
      const { color, points } = cardOf(e.card)
      score(e.seat, points + Number(!!e.commission))
      if (e.showcase) later(() => { void fly(at(`[data-bank="${color}"]`), spot(e.seat, color)); play('gem', color) }, 400)
      const own = e.held !== null && e.seat === me.value
      void fly(at(e.held === null || own ? `[data-card="${e.card}"]` : `[data-hold="${e.seat}"]`), at(`[data-bonus="${e.seat}-${color}"]`), { duration: 520 })
      play('card')
      ;(e.pay as number[]).forEach((n, c) => { if (n) void fly(spot(e.seat, c), at(`[data-bank="${c}"]`), { duration: 380 }) })
      later(() => play('stamp'), 420)
    }
    if (e.type === 'noble') {
      visit.value = { id: e.id, seat: e.seat, key: Date.now() }
      score(e.seat, NOBLE_POINTS)
      later(() => play('combo', 6), 260)
      later(() => { visit.value = null }, 1700)
    }
    if (e.type === 'final') later(() => play('success'), 500)
    if (e.seat === props.session.mySeat) vibrate(10)
  }
})
/** 赢下那一刻：桌边的贵族起身鞠躬。请到赢家门下的站在前面，还坐在桌边的跟在后面 */
const won = useWin(() => props.session)
const court = computed(() => [...(props.session.result?.winners ?? []).flatMap((seat) => s.value.players[seat]!.nobles), ...s.value.nobles, ...s.value.players.flatMap((p) => p.nobles)].filter((id, i, all) => all.indexOf(id) === i))

/** 贵族的来访条件，以及我还差几张 */
function nobleTip(id: string) {
  const need = costs(nobleOf(id).cost), lack = need.flatMap((x) => (my.value.bonus[x.c]! < x.n ? [`${x.n - my.value.bonus[x.c]!} 张${GEM_NAMES[x.c]}卡`] : []))
  return `贵族 · ${NOBLE_POINTS} 分|需要 ${need.map((x) => `${x.n} 张${GEM_NAMES[x.c]}卡`).join('、')}，看的是买下的卡，不是宝石。${lack.length ? `还差 ${lack.join('、')}` : '条件已经满足'}`
}
const costs = (cost: number[]) => cost.flatMap((n, c) => (n ? [{ n, c }] : []))
const onHover = (e: PointerEvent, id: string | null) => { if (e.pointerType === 'mouse') hover.value = id }
</script>

<template>
  <div ref="root" class="sp">
    <Scenery />
    <div class="grid" :class="{ act: canAct && s.phase === 'main' }">
      <section class="rivals" aria-label="对手">
        <article v-for="b in rivals" :key="b.seat" class="rival" :class="{ on: session.active.includes(b.seat) }">
          <header><b>{{ b.name }}</b><span v-if="b.nobles" class="tag"><Crown :size="11" />{{ b.nobles }}</span><span class="tag" :data-hold="b.seat" :title="`保留 ${b.reserved.length} 张`"><Bookmark :size="11" />{{ b.reserved.length }}</span><span v-if="b.commission" class="tag" data-table-keep data-tip-tap tabindex="0" data-tip="熟客委托|累计购买指定数量的自留卡，首次达标加 1 声望">委{{ b.selfBought }}/{{ b.commission }}</span><strong class="num"><RollingNumber :value="b.points" /><FloatingDelta class="delta" :items="gainsOf(b.seat)" /></strong></header>
          <div class="cells">
            <span v-for="(n, c) in b.gems" :key="c" class="cell">
              <i v-if="c < GOLD" class="bonus num" :class="[`c${c}`, { zero: !b.bonus[c] }]" :data-bonus="`${b.seat}-${c}`">{{ b.bonus[c] }}</i><i v-else class="sum num" :title="`共 ${b.total} 个`">{{ b.total }}</i>
              <i class="coin num" :class="[`c${c}`, { zero: !n }]" :data-gem="`${b.seat}-${c}`"><span><GemIcon :color="c" /></span>{{ n }}</i>
            </span>
          </div>
          <div class="holds"><span v-for="(r, i) in b.reserved" :key="i" class="hold"><DevCard v-if="r.id" :id="r.id" small /><i v-else class="back"><CardBack :seal="'I'.repeat(r.level)" :tone="BACKS[r.level - 1]" /></i></span></div>
        </article>
      </section>

      <section class="nobles" data-tour="step-3" aria-label="贵族">
        <button v-for="id in s.nobles" :key="id" type="button" class="noble" :class="{ call: canAct && s.phase === 'noble' && s.choice.includes(id) }" :data-noble="id" :data-tip="nobleTip(id)" data-tip-tap :aria-disabled="!(canAct && s.phase === 'noble' && s.choice.includes(id))" :aria-label="`贵族，${NOBLE_POINTS} 分，需要 ${costs(nobleOf(id).cost).map((x) => `${x.n} 张${GEM_NAMES[x.c]}`).join('、')}`" @click="tapNoble(id)">
          <span class="face"><NobleArt :id="id" /><b class="num">{{ NOBLE_POINTS }}</b></span>
          <span class="needs"><i v-for="x in costs(nobleOf(id).cost)" :key="x.c" class="bonus num" :class="[`c${x.c}`, { met: my.bonus[x.c]! >= x.n }]">{{ x.n }}</i></span>
        </button>
      </section>

      <section class="market" data-tour="step-2" aria-label="发展卡">
        <div v-for="level in ROWS" :key="level" class="row">
          <button type="button" class="deck back" :class="{ focus: focus && 'level' in focus && focus.level === level, out: !s.left[level] }" :data-deck="level" :disabled="!s.left[level]" :aria-label="`${level + 1} 级牌堆，剩 ${s.left[level]} 张`" @click="tapDeck(level)"><CardBack :seal="'I'.repeat(level + 1)" :tone="BACKS[level]" /><small class="num">{{ s.left[level] }}</small></button>
          <div class="stock" v-for="(id, i) in s.table[level]" :key="id ?? `e${i}`">
            <button v-if="id" type="button" class="slot" :class="{ up: focused === id }" :data-card="id" :data-open-zone="`card-${level}-${i}`" @click="tapCard(id)" @pointerenter="onHover($event, id)" @pointerleave="onHover($event, null)"><DevCard :id="id" :ok="affordable(id)" :focus="focused === id" :short="shortOf(id)" /></button>
            <span v-else class="slot empty" />
            <span v-if="level === 2 && i === showcaseSlot(s)" class="gift tag" tabindex="0" data-table-keep data-tip-tap data-tip="巡回展柜|直接买下本列任一张卡，可领一颗同色宝石。缺货不赠，保留卡不参与，每轮向右一列。">赠 1</span>
          </div>
        </div>
      </section>

      <section class="bank" data-tour="step-1" aria-label="银行">
        <button v-for="(n, c) in s.bank" :key="c" type="button" class="pile" :data-open-zone="`gem-${c}`" :class="{ out: !n, picked: picks.includes(c), gold: c === GOLD, open: canAct && s.phase === 'main' && c < GOLD && n > 0 }" :disabled="c === GOLD" :aria-label="`${GEM_NAMES[c]}，剩 ${n} 个`" @click="tapGem(c)">
          <span class="disc" :data-bank="c"><GemChip :color="c" :stack="n" /></span>
          <b class="num">{{ n }}</b><em v-if="picks.includes(c)" class="num">+{{ picks.filter((x) => x === c).length }}</em>
        </button>
      </section>

      <section class="mine" :class="{ on: session.isMyTurn, hosting: won }">
        <Court v-if="won" :nobles="court" />
        <div class="bar" :class="{ claiming: live && gift }">
          <p aria-live="polite"><span v-if="s.final && !s.over" class="last">最后一轮</span>{{ hint }}<template v-if="payment?.ok"><i v-for="x in costs(payment.pay)" :key="x.c" class="pay num"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i><template v-if="payment.pay[GOLD]"><small class="cover">代</small><i v-for="x in costs(payment.short)" :key="`s${x.c}`" class="pay sub num"><span><GemIcon :color="x.c" /></span>{{ x.n }}</i></template></template></p>
          <div v-if="live" class="acts" :class="{ claiming: gift }">
            <button v-if="picks.length || focus || sum(drops)" type="button" class="undo" aria-label="取消选择" @click="clear"><X :size="19" /></button>
            <template v-if="canAct && s.phase === 'main'">
              <UiButton v-if="picks.length" variant="primary" :disabled="!!takeIssue" @click="send({ type: 'take', colors: picks })"><Check :size="17" />拿取</UiButton>
              <template v-else-if="focus">
                <UiButton v-if="reserveAction" :disabled="mine.reserved.length >= RESERVE_LIMIT" @click="send(reserveAction)"><Bookmark :size="16" />{{ gift ? '保留' : mine.reserved.length >= RESERVE_LIMIT ? '保留已满' : s.bank[GOLD] ? '保留 +1 金' : '保留' }}</UiButton>
                <UiButton v-if="focused && gift" :disabled="!buyable" @click="send({ type: 'buy', card: focused, showcase: true })">买并领</UiButton>
                <UiButton v-if="focused" variant="primary" :disabled="!buyable" @click="send({ type: 'buy', card: focused })">买下</UiButton>
              </template>
              <UiButton v-else-if="canPass" variant="primary" @click="send({ type: 'pass' })">跳过</UiButton>
            </template>
            <UiButton v-else-if="canAct && s.phase === 'discard'" variant="primary" :disabled="sum(drops) !== extra" @click="send({ type: 'discard', gems: drops })">放回 {{ sum(drops) }}/{{ extra }}</UiButton>
          </div>
        </div>
        <div class="tray">
          <div class="purse">
            <button v-for="(n, c) in my.gems" :key="c" type="button" class="own" :class="{ out: !n, pick: canAct && s.phase === 'discard' && n > 0, dropping: drops[c] }" :disabled="!(canAct && s.phase === 'discard' && n > 0)" :aria-label="`${GEM_NAMES[c]} ${n} 个${c < GOLD ? `，折扣 ${my.bonus[c]}` : ''}`" @click="tapMine(c)">
              <span class="disc" :data-gem="`${me}-${c}`"><GemChip :color="c" :stack="n" /></span><b class="num">{{ n }}</b>
              <i v-if="c < GOLD" class="bonus num" :class="[`c${c}`, { zero: !my.bonus[c] }]" :data-bonus="`${me}-${c}`">{{ my.bonus[c] }}</i><i v-else class="sum num" :class="{ full: my.total >= HAND_LIMIT }">{{ my.total }}/10</i>
              <em v-if="drops[c]" class="num">-{{ drops[c] }}</em>
            </button>
          </div>
          <div class="stash" :data-hold="me">
            <template v-for="(r, i) in mine.reserved" :key="r.id ?? `x${i}`">
              <button v-if="r.id" type="button" class="keep" :class="{ up: focused === r.id }" :data-card="r.id" @click="tapCard(r.id)" @pointerenter="onHover($event, r.id)" @pointerleave="onHover($event, null)"><DevCard :id="r.id" :ok="affordable(r.id)" :focus="focused === r.id" :short="shortOf(r.id)" small /></button>
              <span v-else class="keep"><i class="back"><CardBack :seal="'I'.repeat(r.level)" :tone="BACKS[r.level - 1]" /></i></span>
            </template>
            <span v-for="i in RESERVE_LIMIT - mine.reserved.length" :key="`f${i}`" class="keep free"><Bookmark :size="15" /></span>
          </div>
          <div class="total"><small v-if="mine.commission" class="commission" data-table-keep data-tip-tap tabindex="0" data-tip="熟客委托|买下自己的保留卡，首次达到目标加 1 声望，公开和暗留都算。">委 {{ mine.selfBought }}/{{ mine.commission }}</small><small v-else>{{ session.mySeat === null ? my.name : '声望' }}</small><b :key="me" class="num"><RollingNumber :value="my.points" /><FloatingDelta class="delta" :items="gainsOf(me)" /></b><span v-if="my.nobles" class="tag"><Crown :size="11" />{{ my.nobles }}</span></div>
        </div>
      </section>
    </div>

    <div v-if="visit" :key="visit.key" class="visit" aria-live="polite">
      <div class="guest"><span class="face"><NobleArt :id="visit.id" /></span><p><b>贵族来访</b><span>{{ nameOf(visit.seat) }} 得 {{ NOBLE_POINTS }} 分</span></p><span class="needs"><i v-for="x in costs(nobleOf(visit.id).cost)" :key="x.c" class="bonus num" :class="`c${x.c}`">{{ x.n }}</i></span></div>
    </div>
  </div>
</template>

<style scoped>
/* 深木托盘：外圈胡桃木，里面一层沙色绒布，六色筹码放上去都分得清 */
.sp { --sp-wood: #7a5232; --sp-velvet: radial-gradient(90% 90% at 50% 40%, #ecd9b6, #d9bf93); --sp-rim: inset 0 0 0 1.5px var(--ink), inset 0 0 0 5px var(--sp-wood), inset 0 0 0 6px rgba(33, 27, 22, .55), inset 0 5px 8px rgba(38, 28, 16, .4); position: relative; isolation: isolate; height: 100%; overflow: hidden; container-type: size; }
[data-theme='dark'] .sp { --sp-wood: #553722; --sp-velvet: radial-gradient(90% 90% at 50% 40%, #6b573d, #54432f); }
/* 手机竖屏为默认：自上而下，三级卡一屏放完，底部固定自己的资源栏 */
.grid { --gap: 5px; --cw: min(calc((100cqw - 66px) / 4), 118px); --ch: min(calc(var(--cw) * 1.38), calc((100cqh - 346px) / 3)); display: flex; flex-direction: column; gap: 7px; height: 100%; padding: 2px 8px max(6px, env(safe-area-inset-bottom)); }
button { font: inherit; color: inherit; }
i { font-style: normal; }

.rivals { flex: none; display: flex; gap: 6px; }
.rival { flex: 1; min-width: 0; padding: 4px 6px 5px; border: 1.5px solid var(--border); border-radius: 11px; background: var(--surface); box-shadow: 0 2px 0 var(--edge-3d); transition: border-color .2s, box-shadow .2s; }
.rival.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-bg), 0 3.5px 0 var(--edge-3d); }
.rival header { display: flex; align-items: center; gap: 4px; height: 19px; }
.rival header b { flex: 1; min-width: 0; overflow: hidden; font-size: 12px; font-weight: 600; color: var(--text-h); text-overflow: ellipsis; white-space: nowrap; }
.rival strong { position: relative; min-width: 15px; font-size: 16px; line-height: 1; color: var(--text-h); text-align: right; }
/* 对手区贴着顶边，飘字放在分数下方，不会被裁掉，也不盖住分数 */
.rival .delta { top: 42px; }
.tag { display: inline-flex; align-items: center; gap: 1px; font-size: 11px; color: var(--text); }
.cells { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px; margin-top: 3px; }
.cell { display: grid; gap: 2px; justify-items: center; }
.bonus, .sum { display: grid; place-items: center; width: 100%; max-width: 26px; height: 17px; border-radius: 4px; font-size: 12px; font-weight: 750; line-height: 1; }
.sum { color: var(--text-faint); font-weight: 600; }
.c0, .c1, .c2, .c3, .c4, .c5 { box-shadow: inset 0 0 0 1px rgba(33, 27, 22, .75); }
.c0 { background: #fdf7e8; color: #211b16; } .c1 { background: #2f6ca2; color: #fffdf7; } .c2 { background: #2f8058; color: #fffdf7; } .c3 { background: #d0452a; color: #fffdf7; } .c4 { background: #40362e; color: #fffdf7; }
[data-theme='dark'] .bonus.c4 { box-shadow: inset 0 0 0 1px #8f8273; }
.zero { opacity: .3; }
.c5 { background: #f0c455; color: #3d2a02; }
/* 窄屏：方块是折扣、圆点是筹码；宽屏再补上宝石图形 */
.coin { display: grid; place-items: center; width: 16px; height: 16px; border-radius: 50%; font-size: 11.5px; font-weight: 750; line-height: 1; }
.coin span { display: none; }
.holds { display: none; }

.nobles { flex: none; display: flex; justify-content: center; gap: 5px; }
.noble { cursor: default; flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 3px; max-width: 128px; min-width: 0; height: 42px; padding: 3px 6px; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--ivory); color: var(--ink); box-shadow: inset 0 0 0 2px #e8c271, inset 0 0 0 3px #8f5c0d80, 0 2.5px 0 var(--ivory-edge); }
[data-theme='dark'] :is(.noble, .guest) { filter: brightness(.88); }
.face { position: relative; flex: none; align-self: stretch; width: 38px; margin: -3px 0 -3px -6px; overflow: hidden; border-right: 1.5px solid var(--ink); border-radius: 7px 0 0 7px; }
.face :deep(svg), .face :deep(img) { width: 100%; height: 100%; object-fit: cover; }
.face b { position: absolute; left: 3px; bottom: 2px; min-width: 15px; padding: 0 3px; border-radius: 5px; background: #a63218; color: #fff3dd; font-size: 12.5px; line-height: 16px; text-align: center; }
.needs { display: flex; gap: 2px; }
.needs .bonus { width: 15px; height: 23px; border-radius: 3px; }
.needs .met { box-shadow: 0 0 0 2px #5fb27f; }
@container (max-width: 480px) { .noble { gap: 1px; padding: 3px 3px; } .face { width: 24px; margin-left: -3px; } .needs { gap: 1px; } .needs .bonus { width: 11px; font-size: 11px; } }
.noble.call { cursor: pointer; border-color: var(--brass); animation: beckon .8s ease-in-out infinite alternate; }
@keyframes beckon { to { transform: translateY(-3px); box-shadow: 0 0 0 3px #f0c455b3, 0 8px 16px rgba(38, 28, 16, .3); } }

.market { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--gap); }
.row { display: flex; gap: var(--gap); height: var(--ch); }
.slot { position: relative; width: var(--cw); height: 100%; padding: 0; border: 0; border-radius: 9px; background: none; cursor: pointer; transition: transform .22s var(--ease-spring); animation: deal .34s var(--ease-spring) backwards; }
@keyframes deal { from { transform: translateX(-60px) rotateY(80deg); opacity: 0; } }
.slot.up { z-index: 2; transform: translateY(-4px) scale(1.05); }
.empty { border: 1.5px dashed var(--border); cursor: default; }
.back { position: relative; display: block; overflow: hidden; border: 1.5px solid var(--ink); border-radius: 9px; background: var(--ivory); box-shadow: 0 2.5px 0 var(--ivory-edge); }
.back .card-back { position: absolute; inset: 0; }
.deck { width: 30px; height: 100%; padding: 0; transition: transform .2s var(--ease-spring); }
.act .deck:enabled { cursor: pointer; }
.deck small { position: absolute; left: 50%; bottom: 4px; min-width: 20px; padding: 0 3px; border: 1px solid var(--ink); border-radius: 7px; background: var(--ivory); color: var(--ink); font-size: 12px; font-weight: 700; line-height: 16px; transform: translateX(-50%); }
.deck.focus { transform: translateY(-4px); box-shadow: 0 0 0 3px var(--accent), 0 8px 16px rgba(38, 28, 16, .4); }
.deck.out { opacity: .3; }

.bank { flex: none; display: flex; justify-content: center; gap: 2px; border-radius: 16px; background: var(--sp-velvet); box-shadow: var(--sp-rim), 0 2.5px 0 #4a3020; }
.pile { position: relative; flex: 1; display: grid; justify-items: center; max-width: 76px; height: 62px; padding: 5px 0 0; border: 0; border-radius: 12px; background: none; transition: transform .2s var(--ease-spring); }
.disc { display: block; width: 45px; transition: transform .2s var(--ease-spring); }
.pile b { position: absolute; right: calc(50% - 28px); bottom: 1px; min-width: 19px; padding: 0 4px; border: 1.5px solid var(--surface); border-radius: 9px; background: var(--text-h); color: var(--surface); font-size: 12px; line-height: 17px; text-align: center; }
.pile em, .own em { position: absolute; top: -3px; right: calc(50% - 30px); padding: 0 6px; border-radius: 9px; background: var(--accent-solid); color: var(--on-accent); font-size: 13px; font-style: normal; font-weight: 700; line-height: 19px; animation: bump .24s var(--ease-spring); }
@keyframes bump { from { transform: scale(.4); } }
/* 淡化写在外层：飞行动效复制的是 disc，拿走最后一颗时不会变淡 */
.pile.out .disc, .own.out .disc { opacity: .22; filter: grayscale(.6); }
.open { cursor: pointer; }
.picked .disc { transform: translateY(-5px) scale(1.06); filter: drop-shadow(0 0 6px #f0b53c); }

.mine { flex: none; padding: 7px 8px 8px; border: 1.5px solid var(--border); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-2); transition: border-color .2s; }
.mine.on { border-color: var(--accent); }
.hosting { position: relative; }
.bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 42px; }
.bar p { flex: 1; min-width: 0; font-size: 14px; line-height: 1.35; color: var(--text-h); }
.last { display: inline-block; margin-right: 6px; padding: 0 7px; border-radius: 7px; background: var(--danger); color: var(--surface); font-size: 12px; font-weight: 600; line-height: 20px; }
.pay { display: inline-flex; align-items: center; gap: 2px; margin-left: 7px; font-weight: 700; }
.pay span { width: 15px; height: 15px; }
.cover { margin-left: 7px; font-size: 12px; color: var(--text); }
.sub { margin-left: 4px; font-weight: 500; color: var(--text); }
.acts { flex: none; display: flex; align-items: center; gap: 6px; }
.acts :deep(.ui-button) { min-height: 42px; padding: 0 13px; }
.undo { display: grid; place-items: center; width: 40px; height: 40px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); cursor: pointer; }
.undo:active { transform: translateY(2.5px); box-shadow: none; }
.tray { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'purse purse' 'stash total'; align-items: center; gap: 6px 10px; margin-top: 4px; }
.purse { grid-area: purse; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 3px; }
.own { position: relative; display: flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; height: 44px; padding: 0 2px; border: 1.5px solid transparent; border-radius: 11px; background: var(--surface-2); }
.own .disc { width: 28px; }
.own b { position: absolute; left: 50%; bottom: 0; min-width: 17px; margin-left: -9px; padding: 0 3px; border: 1.5px solid var(--surface-2); border-radius: 8px; background: var(--text-h); color: var(--surface); font-size: 12px; line-height: 15px; text-align: center; transform: translateX(-50%); }
.own .bonus { width: 17px; height: 24px; font-size: 13px; }
.own .sum { width: auto; font-size: 10.5px; letter-spacing: -.3px; }
.own .full { color: var(--danger); }
.own em { top: -7px; right: -2px; background: var(--danger); color: var(--surface); }
.own.pick { cursor: pointer; border-color: var(--accent-border); background: var(--accent-bg); }
.own.dropping { border-color: var(--danger); }
.stash { grid-area: stash; justify-self: start; display: flex; gap: 6px; }
.keep { position: relative; display: block; width: 50px; height: 66px; padding: 0; border: 0; border-radius: 8px; background: none; transition: transform .22s var(--ease-spring); }
button.keep { cursor: pointer; }
.keep.up { z-index: 3; transform: translateY(-6px) scale(1.12); }
.keep .back { width: 100%; height: 100%; }
.free { display: grid; place-items: center; border: 1.5px dashed var(--border-strong); color: var(--text-faint); }
.total { grid-area: total; display: grid; justify-items: center; padding-right: 10px; }
.total small { max-width: 90px; overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.total b { position: relative; font-size: 34px; line-height: 1; color: var(--text-h); }
.total .delta { left: -15px; top: 28px; }

/* 贵族来访：从右侧滑入再离开，不挡操作 */
.visit { position: absolute; inset: 0; z-index: 30; display: grid; place-items: center; pointer-events: none; overflow: hidden; }
.guest { display: flex; align-items: center; gap: 14px; padding: 14px 20px; border: 1.5px solid var(--ink); border-radius: 18px; background: var(--ivory); color: var(--ink); box-shadow: inset 0 0 0 4px #e8c271, inset 0 0 0 5px #8f5c0d80, 0 3px 0 var(--ivory-edge), 0 18px 50px rgba(38, 28, 16, .5); animation: arrive 1.65s var(--ease-out) both; }
.guest .face { align-self: center; width: 64px; height: 64px; margin: 0; border: 1.5px solid var(--ink); border-radius: 14px; }
.guest p { display: grid; font-size: 13px; line-height: 1.35; color: #63584c; }
.guest p b { font-size: 18px; color: var(--ink); }
@keyframes arrive { 0% { transform: translateX(70cqw) rotate(6deg); opacity: 0; } 26%, 74% { transform: none; opacity: 1; } 100% { transform: translateY(26cqh) scale(.5); opacity: 0; } }

@media (hover: hover) {
  .open:hover .disc { transform: translateY(-3px); }
  .slot:not(.empty):hover { z-index: 1; }
  .slot.up:hover { z-index: 2; }
  .act .deck:enabled:hover { transform: translateY(-3px); }
}

/* 桌面：左对手、中间市场、右银行，底部一整条资源栏 */
@container (min-width: 900px) and (min-height: 480px) {
  .grid { --gap: 9px; --ch: min(calc((100cqh - 258px) / 3), 176px, calc((100cqw - 420px) / 5 * 1.36)); --cw: calc(var(--ch) * .735); display: grid; grid-template: 'rivals nobles bank' auto 'rivals market bank' minmax(0, 1fr) 'mine mine mine' auto / minmax(196px, 1fr) auto minmax(86px, .55fr); gap: 10px 20px; padding: 6px 16px 14px; }
  .rivals { grid-area: rivals; flex-direction: column; justify-content: center; gap: 10px; }
  .rival { flex: none; max-width: 290px; width: 100%; padding: 8px 11px 10px; border-radius: 15px; }
  .rival header { height: 26px; gap: 8px; }
  .rival header b { font-size: 14px; }
  .rival strong { font-size: 22px; }
  .tag { font-size: 13px; gap: 3px; }
  .cells { gap: 4px; }
  .bonus, .sum { max-width: 30px; height: 21px; font-size: 13px; }
  .coin { display: inline-flex; align-items: center; justify-content: center; width: auto; height: 18px; background: none; box-shadow: none; color: var(--text-h); font-size: 13px; font-weight: 650; }
  .coin span { display: block; width: 13px; height: 13px; margin-right: 3px; }
  .nobles { grid-area: nobles; gap: 9px; }
  .noble { height: 54px; padding: 4px 11px; border-radius: 12px; }
  .face { width: 52px; margin: -4px 0 -4px -11px; border-radius: 11px 0 0 11px; } .face b { font-size: 14px; line-height: 18px; }
  .needs { gap: 3px; }
  .needs .bonus { width: 20px; height: 29px; }
  .market { grid-area: market; }
  .deck { width: calc(var(--cw) * .62); }
  .deck small { bottom: 8px; min-width: 28px; font-size: 14px; line-height: 19px; }
  .bank { grid-area: bank; place-self: center; flex-direction: column; align-items: center; justify-content: center; gap: min(8px, 1cqh); padding: 8px 9px; }
  .pile { flex: none; width: 82px; height: min(84px, (100cqh - 210px) / 6); padding-top: 8px; }
  .pile .disc { width: min(62px, (100cqh - 260px) / 7); }
  .mine { grid-area: mine; display: grid; grid-template-columns: minmax(250px, 1fr) auto; align-items: center; gap: 18px; padding: 9px 16px; }
  .bar { flex-direction: column; align-items: flex-start; justify-content: center; gap: 7px; }
  .bar p { flex: none; font-size: 15px; }
  .acts { min-height: 42px; }
  .tray { display: flex; gap: 20px; margin: 0; }
  .purse { grid-template-columns: repeat(6, 72px); gap: 6px; }
  .own { height: 66px; }
  .own .disc { width: 40px; }
  .own .sum { font-size: 12px; letter-spacing: 0; }
  .own .bonus { width: 21px; height: 31px; font-size: 15px; }
  .own b { margin-left: -13px; }
  .keep { width: 60px; height: 80px; }
}
/* 中等宽度：底栏放不下整套大尺寸，筹码随宽度收窄，保留牌和声望始终留在框内 */
@container (min-width: 900px) and (max-width: 1079.98px) and (min-height: 480px) {
  .mine { --own: clamp(46px, calc((100cqw - 590px) / 6), 72px); grid-template-columns: minmax(0, 1fr) auto; gap: 14px; }
  .tray { gap: 12px; }
  .purse { grid-template-columns: repeat(5, var(--own)) calc(var(--own) + 14px); gap: 4px; }
  .acts { gap: 4px; }
  .acts :deep(.ui-button) { padding: 0 9px; }
  .own { gap: 2px; padding: 0; }
  .own .disc { width: 25px; }
  .own .bonus { width: 17px; height: 25px; font-size: 13px; }
  .own .sum { font-size: 11px; letter-spacing: -.3px; }
  .own b { margin-left: -9px; }
  .keep { width: 47px; height: 64px; }
  .total { padding-right: 0; }
}
/* 宽屏且够高时，对手的保留牌直接摊开 */
@container (min-width: 960px) and (min-height: 660px) {
  .holds { display: flex; gap: 5px; margin-top: 7px; }
  .holds:empty { display: none; }
  .hold { width: 46px; height: 60px; }
  .hold .back { width: 100%; height: 100%; border-radius: 7px; }
}
/* 手机横屏：左边三排卡，右边其余信息 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .grid { --gap: 4px; --ch: calc((100cqh - 18px) / 3); --cw: min(calc(var(--ch) * .8), calc((54cqw - 60px) / 4)); display: grid; grid-template: 'market rivals' auto 'market nobles' auto 'market bank' 1fr 'market mine' auto / auto minmax(0, 1fr); gap: 4px 10px; padding: 2px 10px 6px; }
  .rivals { grid-area: rivals; } .nobles { grid-area: nobles; } .market { grid-area: market; } .bank { grid-area: bank; align-items: center; } .mine { grid-area: mine; }
  .noble { gap: 1px; height: 32px; padding: 3px; } .noble .face { width: 20px; margin-left: -2px; } .noble .needs { gap: 1px; } .needs .bonus { height: 19px; } .noble .needs .bonus { width: 13px; font-size: 11.5px; }
  .pile { height: 46px; padding-top: 3px; } .pile .disc { width: 34px; }
  .mine { padding: 3px 7px 5px; border-radius: 13px; }
  .tray { grid-template: 'purse stash total' auto / minmax(0, 1fr) auto auto; gap: 6px; margin-top: 2px; }
  .own { flex-direction: column; gap: 0; height: 52px; } .own .disc { width: 22px; } .own b { left: auto; right: 0; bottom: auto; top: 0; margin: 0; transform: none; } .own .bonus { width: 20px; height: 15px; font-size: 12px; }
  .keep { width: 36px; height: 50px; } .total { padding: 0 4px; } .total b { font-size: 24px; } .total small { display: none; }
}
/* 手机横屏坐三位对手：并排一格只剩八九十像素，折扣和筹码会叠住，改成一人一行 */
@container (min-width: 540px) and (max-height: 479.98px) {
  .rivals:has(> :nth-child(3)) { flex-direction: column; gap: 4px; }
  .rivals:has(> :nth-child(3)) .rival { flex: none; display: grid; grid-template-columns: minmax(62px, .5fr) minmax(0, 1fr); align-items: center; gap: 0 8px; padding: 2px 7px 3px; }
  .rivals:has(> :nth-child(3)) .rival header { flex-wrap: wrap; justify-content: space-between; gap: 0 4px; height: auto; }
  .rivals:has(> :nth-child(3)) .rival header b { flex: 1 0 100%; line-height: 1.3; }
  .rivals:has(> :nth-child(3)) .cells { margin-top: 0; }
  .rivals:has(> :nth-child(3)) .cell { gap: 1px; } .rivals:has(> :nth-child(3)) :is(.bonus, .sum) { height: 15px; } .rivals:has(> :nth-child(3)) .coin { height: 15px; }
}
@container (min-width: 540px) and (max-width: 759.98px) and (max-height: 479.98px) {
  .bar { min-height: 40px; } .bar p { font-size: 13px; }
  .tray { grid-template: 'purse purse' auto 'stash total' auto / minmax(0, 1fr) auto; gap: 4px 8px; margin-top: 0; }
  .own { flex-direction: row; gap: 1px; height: 36px; } .own .disc { width: 20px; } .own .bonus { width: 15px; height: 21px; font-size: 11.5px; } .own b { left: -2px; right: auto; top: auto; bottom: -1px; min-width: 14px; padding: 0 2px; border-width: 1px; font-size: 10.5px; line-height: 13px; }
  .purse { grid-template-columns: repeat(5, minmax(0, 1fr)) 46px; }
  .keep { width: 30px; height: 38px; }
  /* 四五位贵族挤一排：头像只留声望数，需求方块收窄，不再压到隔壁 */
  .nobles:has(> :nth-child(4)) { gap: 3px; } .nobles:has(> :nth-child(4)) .noble { padding: 3px 1px 3px 2px; } .nobles:has(> :nth-child(4)) .face { width: 13px; } .nobles:has(> :nth-child(4)) .face b { left: 0; min-width: 11px; padding: 0 1px; font-size: 11px; } .nobles:has(> :nth-child(4)) .needs .bonus { width: 10px; font-size: 10.5px; }
}
.stock { position: relative; display: flex; }
.stock .gift { position: absolute; z-index: 3; top: 0; left: 50%; transform: translate(-50%, -25%); padding-inline: 4px; background: var(--accent-bg); color: var(--accent); white-space: nowrap; }
.acts.claiming { gap: 4px; }
.acts.claiming :deep(.ui-button) { padding-inline: clamp(4px, 1.3vmin, 10px); }
.total .commission { display: inline-block; white-space: nowrap; }
@container (max-width: 560px) {
  .bar.claiming { flex-wrap: wrap; }
  .bar.claiming p { flex-basis: 100%; }
}
.deck.back { min-height: var(--tap-min, 44px); min-width: var(--tap-min, 44px); }
</style>
