<script setup lang="ts">
/** 行动区：提示与当前阶段的按钮。roomy 时放在棋盘中央，连骰子和日志一起显示；否则放在棋盘外。 */
import { ArrowRightLeft, Ban, Check, Dices, Gavel, LogOut, Ticket } from 'lucide-vue-next'
import { computed, ref, watch } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import type { Seat } from '../core/types'
import { lotAt } from './data'
import Deed from './Deed.vue'
import Dice from './Dice.vue'
import DrawnCard from './DrawnCard.vue'
import { canSign, signRefund, alive, BAIL, canOffer, claimant, claimsOf, debtor, liquid, MAX_OFFERS, minBid, ownedBy, redeemCost, takeoverFee, type MonopolyAction, type MonopolyState } from './rules'
import { bundleText, feeText, fill, money, SEAT_COLORS } from './ui'

const props = defineProps<{
  s: MonopolyState; me: Seat | null; names: string[]; can: boolean; busy: boolean; playable: boolean; roomy: boolean
  dice: [number, number] | null; rolling: boolean; drawn: { deck: 0 | 1; id: number } | null
}>()
const emit = defineEmits<{ act: [action: MonopolyAction]; trade: [] }>()
const p = computed(() => (props.me === null ? null : props.s.players[props.me]!))
const lot = computed(() => props.s.forSale ?? props.s.auction?.at ?? null)
const debt = computed(() => (props.s.phase === 'debt' ? props.s.debts[0]! : null))
const broke = computed(() => !!debt.value && props.me === debt.value.from && liquid(props.s, props.me) < debt.value.amount)
const sign = ref(false)
watch(() => [props.s.auction, props.me, props.can], () => { sign.value = false })
const bids = computed(() => { const a = props.s.auction; if (!a || !p.value) return []; const least = minBid(a); return [least, least + 40, least + 90].filter((n, i) => !i || n <= p.value!.cash) })
/** 轮到我处理的抵押地 */
const claims = computed(() => (props.me !== null && claimant(props.s) === props.me ? claimsOf(props.s, props.me) : []))
const fee = computed(() => takeoverFee(props.s, claims.value))
const fees = computed(() => { const t = props.s.trade; return t ? feeText(props.s, props.names[t.from]!, props.names[t.to]!, t.give, t.want) : '' })
const dealable = computed(() => props.me !== null && canOffer(props.s, props.me))
const recent = computed(() => (props.roomy ? props.s.log.slice(-5).reverse() : []))

const hint = computed(() => {
  const { s, me, names } = props
  const who = (seat: Seat) => (seat === me ? '你' : names[seat]!)
  if (s.phase === 'over') return s.reason
  if (!props.playable && me !== null && p.value?.out && s.turn !== me) return `你已破产，正在看 ${names[s.turn]} 的回合`
  if (s.phase === 'auction') { const a = s.auction!; return `${lotAt(a.at).name}拍卖${s.estate?.length ? `（后面还有 ${s.estate.length} 块）` : ''}：${a.bidder === null ? '还没人出价' : `${who(a.bidder)}出价 ${money(a.bid)}`}${props.can ? '，要加价吗？' : `，等 ${who(a.queue[0]!)}`}` }
  if (s.phase === 'trade') return props.can ? `${names[s.trade!.from]} 想和你交易` : `等 ${who(s.trade!.to)} 回应 ${who(s.trade!.from)}的交易`
  if (s.phase === 'claim') {
    if (!props.can) return `等 ${who(claimant(s)!)} 处理接手的抵押地`
    return p.value!.cash < fee.value ? `接手了抵押地，利息 ${money(fee.value)} 现金不够：先抵押或拆房` : '接手了抵押地：现在赎回，或先只付利息（以后赎回要再付 10%）'
  }
  if (debt.value) {
    const d = debt.value, lack = d.amount - s.players[d.from]!.cash
    if (!props.can) return `${who(d.from)}欠 ${money(d.amount)}，正在筹钱`
    return broke.value ? `欠 ${money(d.amount)}（${d.why}），变卖全部资产也不够${dealable.value && ownedBy(s, d.from).length ? '。可以试试把地卖给别人' : ''}` : `欠 ${money(d.amount)}（${d.why}），还差 ${money(lack)}：在资产里抵押或拆房，够了自动付清`
  }
  if (!props.can) return `${who(s.turn)}的回合`
  if (s.phase === 'buy') { const { price, name } = lotAt(s.forSale!); return p.value!.cash < price ? `${name}要 ${money(price)}，现金不够：可以先抵押` : `要买下${name}吗？` }
  if (s.phase === 'end') return '可以盖房、抵押、交易，忙完结束回合'
  if (p.value!.jail) return p.value!.jail === 3 ? '狱中最后一回合：掷不出双数就要付罚款' : '你在监狱里，选一种方式出来'
  return s.again ? '掷出双数，再掷一次' : '轮到你，掷骰子前进'
})
</script>

<template>
  <section class="console" data-tour="step-1" :class="roomy ? 'roomy' : 'compact'" aria-live="polite">
    <div class="line"><Dice v-if="roomy" :values="dice" :rolling="rolling" :size="46" /><p class="hint"><i v-if="s.phase !== 'over'" :style="{ background: SEAT_COLORS[s.turn] }" />{{ hint }}<span v-if="s.auction?.signed !== undefined" data-tip-tap data-table-keep tabindex="0" data-tip="首拍签|签主拍得并付清才返四分之一，最多 40 元，未拍得也耗签"> · {{ names[s.auction.signed] }}用签{{ s.auction.bidder === s.auction.signed ? `可返 ${signRefund(s.auction.bid)}` : '' }}</span></p></div>

    <Deed v-if="roomy && lot !== null && !rolling" :key="lot" class="deal" :at="lot" :s="s" :names="names" compact />
    <DrawnCard v-else-if="drawn && roomy" :key="`${drawn.deck}-${drawn.id}`" v-bind="drawn" />
    <div v-if="s.trade" class="offer">
      <p><b>{{ names[s.trade.from] }} 给出</b>{{ bundleText(s.trade.give) }}</p><ArrowRightLeft :size="18" /><p><b>{{ names[s.trade.to] }} 给出</b>{{ bundleText(s.trade.want) }}</p>
    </div>
    <p v-if="s.auction && s.signatures && can && p" class="fees" data-table-keep data-tip-tap tabindex="0" data-tip="首拍签|每人一次，在无人报价时随出价使用，拍得后先付全款再返四分之一，最多 40 元。未拍得也耗签。">现金 {{ money(p.cash) }} · {{ me !== null && s.signatures[me] ? '首拍签 1' : '签已用' }}</p>
    <p v-if="fees" class="fees">{{ fees }}</p>

    <div v-if="can" class="acts">
      <template v-if="s.phase === 'roll'">
        <UiButton variant="primary" :disabled="busy" @click="emit('act', { type: 'roll' })"><Dices :size="18" />{{ p?.jail ? '掷双数出狱' : s.again ? '再掷一次' : '掷骰子' }}</UiButton>
        <template v-if="p?.jail">
          <UiButton :disabled="busy || p.cash < BAIL" @click="emit('act', { type: 'bail' })">付 {{ money(BAIL) }} 出狱</UiButton>
          <UiButton v-if="p.pardons.length" :disabled="busy" @click="emit('act', { type: 'pardon' })"><Ticket :size="16" />用出狱卡</UiButton>
        </template>
      </template>
      <template v-else-if="s.phase === 'buy'">
        <UiButton variant="primary" :disabled="busy || p!.cash < lotAt(s.forSale!).price" @click="emit('act', { type: 'buy' })">买下 {{ money(lotAt(s.forSale!).price) }}</UiButton>
        <UiButton :disabled="busy" @click="emit('act', { type: 'decline' })"><Gavel v-if="s.auctions" :size="16" />{{ s.auctions ? '不买，拿去拍卖' : '不买' }}</UiButton>
      </template>
      <template v-else-if="s.phase === 'auction'">
        <UiButton v-if="me !== null && canSign(s, me)" size="sm" :aria-pressed="sign" :variant="sign ? 'primary' : 'secondary'" @click="sign = !sign">{{ sign ? '取消签' : '首拍签' }}</UiButton>
        <UiButton v-for="(n, i) in bids" :key="n" :variant="i ? 'secondary' : 'primary'" :disabled="busy || n > p!.cash" @click="emit('act', { type: 'bid', amount: n, ...(sign ? { sign: true } : {}) })">{{ money(n) }}<small v-if="sign || s.auction?.signed === me">返{{ signRefund(n) }}</small></UiButton>
        <UiButton variant="ghost" :disabled="busy" @click="emit('act', { type: 'pass' })">放弃</UiButton>
      </template>
      <template v-else-if="s.phase === 'trade'">
        <UiButton variant="primary" :disabled="busy" @click="emit('act', { type: 'accept' })"><Check :size="17" />接受</UiButton>
        <UiButton :disabled="busy" @click="emit('act', { type: 'reject' })"><Ban :size="16" />拒绝</UiButton>
      </template>
      <template v-else-if="s.phase === 'claim'">
        <UiButton variant="primary" :disabled="busy" @click="emit('act', { type: 'hold' })">只付利息 {{ money(fee) }}</UiButton>
        <UiButton v-for="at in claims" :key="at" :disabled="busy || p!.cash < redeemCost(at)" @click="emit('act', { type: 'redeem', at })">赎回{{ lotAt(at).name }} {{ money(redeemCost(at)) }}</UiButton>
      </template>
      <UiButton v-else-if="debtor(s) === me && broke" variant="danger" :disabled="busy" @click="emit('act', { type: 'bankrupt' })">宣布破产</UiButton>
      <UiButton v-else-if="s.phase === 'end'" variant="primary" :disabled="busy" @click="emit('act', { type: 'end' })"><LogOut :size="17" />结束回合</UiButton>
      <UiButton v-if="s.phase === 'roll' || s.phase === 'end' || (s.phase === 'debt' && s.turn === me)" :disabled="busy || !dealable || alive(s).length < 2" :title="dealable ? undefined : `每回合最多发起 ${MAX_OFFERS} 次`" @click="emit('trade')"><ArrowRightLeft :size="16" />交易</UiButton>
    </div>
    <ul v-if="recent.length" class="log"><li v-for="(l, i) in recent" :key="s.log.length - i"><i v-if="l.seat !== null" :style="{ background: SEAT_COLORS[l.seat] }" /><b v-if="l.seat !== null">{{ names[l.seat] }}</b>{{ fill(l.text, names) }}</li></ul>
  </section>
</template>

<style scoped>
.console { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 100%; }
.line { display: flex; flex-direction: column; align-items: center; gap: 10px; }
.hint { font-size: 15.5px; font-weight: 600; line-height: 1.45; color: var(--text-h); text-align: center; text-wrap: balance; }
.hint i, .log i { display: inline-block; width: 10px; height: 10px; margin-right: 6px; border-radius: 50%; vertical-align: 0; }
.acts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.deal { max-width: 290px; animation: rise .34s var(--ease-spring); }
@keyframes rise { from { transform: translateY(26px) scale(.86); opacity: 0; } }
.offer { display: flex; align-items: center; gap: 10px; width: 100%; max-width: 400px; padding: 9px 13px; border: 1.5px solid var(--border-strong); border-radius: 14px; background: var(--surface); box-shadow: 0 2.5px 0 var(--edge-3d); color: var(--text-h); font-size: 14px; line-height: 1.5; }
.offer p { flex: 1; min-width: 0; }
.fees { font-size: 13px; line-height: 1.5; text-align: center; }
.offer b { display: block; font-size: 12.5px; font-weight: 500; color: var(--text); }
.log { display: grid; gap: 3px; width: 100%; max-width: 400px; margin: 0; padding: 0; list-style: none; font-size: 13px; line-height: 1.5; }
.log b { margin-right: 5px; font-weight: 600; }
.log li:not(:first-child) { opacity: .72; }
/* 棋盘中央是地图台面，字色跟着台面走 */
.roomy .hint { color: var(--mp-felt-ink); font-size: 17px; }
.roomy .log { color: var(--mp-felt-ink-2); text-align: center; }
.roomy .fees { color: var(--mp-felt-ink-2); }
.compact { gap: 7px; }
.compact .hint { font-size: 14.5px; }
</style>
