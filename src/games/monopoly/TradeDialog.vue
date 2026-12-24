<script setup lang="ts">
/** 发起交易：左边我给，右边我要。 */
import { computed, reactive, ref, watch } from 'vue'
import BaseDialog from '../../components/common/BaseDialog.vue'
import UiButton from '../../components/ui/UiButton.vue'
import type { Seat } from '../core/types'
import { GROUP_NAMES, lotAt } from './data'
import { alive, MAX_OFFERS, ownedBy, tradable, tradeProblem, type Bundle, type MonopolyState } from './rules'
import { emptyBundle, feeText, GROUP_COLORS, money, SEAT_COLORS, TOKENS } from './ui'

const props = defineProps<{ open: boolean; s: MonopolyState; me: Seat; names: string[]; busy: boolean; first: Seat | null; pick?: number | null }>()
const emit = defineEmits<{ close: []; send: [to: Seat, give: Bundle, want: Bundle] }>()
const partners = computed(() => alive(props.s).filter((seat) => seat !== props.me))
const to = ref<Seat>(0)
const give = reactive(emptyBundle()), want = reactive(emptyBundle())
watch(() => props.open, (open) => { if (open) { to.value = props.first !== null && partners.value.includes(props.first) ? props.first : partners.value[0] ?? 0; Object.assign(give, emptyBundle()); Object.assign(want, emptyBundle()); if (props.pick != null && tradable(props.s, to.value, props.pick)) want.lots = [props.pick]; else if (props.pick != null && tradable(props.s, props.me, props.pick)) give.lots = [props.pick] } }, { immediate: true })
// 换交易对象时清空「要对方的」；打开弹窗时的预选不算换人
watch(to, (seat) => { if (want.lots.some((at) => props.s.owner[at] !== seat) || want.cash || want.pardons) Object.assign(want, emptyBundle()) })
const sides = computed(() => [{ key: 'give', title: '我给', seat: props.me, bundle: give }, { key: 'want', title: `要 ${props.names[to.value]} 的`, seat: to.value, bundle: want }].map((side) => ({ ...side, player: props.s.players[side.seat]!, lots: ownedBy(props.s, side.seat).map((at) => ({ at, ...lotAt(at), ok: tradable(props.s, side.seat, at) })) })))
const started = computed(() => [give, want].some((b) => b.lots.length || b.cash || b.pardons))
const plain = (b: Bundle): Bundle => ({ lots: [...b.lots], cash: Number(b.cash) || 0, pardons: b.pardons })
const problem = computed(() => tradeProblem(props.s, props.me, to.value, plain(give), plain(want)))
const fees = computed(() => feeText(props.s, '你', props.names[to.value]!, give, want))
function toggle(b: Bundle, at: number) { b.lots = b.lots.includes(at) ? b.lots.filter((i) => i !== at) : [...b.lots, at] }
</script>

<template>
  <BaseDialog :open="open" title="发起交易" wide @close="emit('close')">
    <div v-if="partners.length > 1" class="who" role="radiogroup" aria-label="交易对象"><button v-for="seat in partners" :key="seat" type="button" role="radio" class="chip" :aria-checked="to === seat" :class="{ on: to === seat }" @click="to = seat"><i :style="{ background: SEAT_COLORS[seat] }"><component :is="TOKENS[seat]" :size="13" /></i>{{ names[seat] }}</button></div>
    <div class="sides">
      <section v-for="side in sides" :key="side.key">
        <h3>{{ side.title }}<small class="num">现金 {{ money(side.player.cash) }}</small></h3>
        <label class="cash"><span>现金</span><input v-model.number="side.bundle.cash" class="input num" type="number" inputmode="numeric" min="0" step="10" :max="side.player.cash" /></label>
        <button v-if="side.player.pardons.length" type="button" class="row" :aria-pressed="side.bundle.pardons > 0" @click="side.bundle.pardons = (side.bundle.pardons + 1) % (side.player.pardons.length + 1)"><i class="dot free" /><b>出狱卡</b><small>{{ side.bundle.pardons }} / {{ side.player.pardons.length }}</small></button>
        <button v-for="l in side.lots" :key="l.at" type="button" class="row" :disabled="!l.ok" :aria-pressed="side.bundle.lots.includes(l.at)" @click="toggle(side.bundle, l.at)"><i class="dot" :style="{ background: GROUP_COLORS[l.group] }" /><b>{{ l.name }}</b><small>{{ !l.ok ? '同色有房' : s.mortgaged[l.at] ? '抵押中' : `${GROUP_NAMES[l.group]} ${l.price}` }}</small></button>
        <p v-if="!side.lots.length" class="none">还没有地产</p>
      </section>
    </div>
    <template #footer><div class="foot"><p>{{ (started && problem) || `对方接受后立即交换。每回合最多发起 ${MAX_OFFERS} 次，还剩 ${MAX_OFFERS - s.players[me]!.offers} 次` }}<template v-if="fees"><br>{{ fees }}，也可当场赎回</template></p><UiButton variant="primary" :disabled="!!problem || busy" @click="emit('send', to, plain(give), plain(want))">提出交易</UiButton></div></template>
  </BaseDialog>
</template>

<style scoped>
.who { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.who i { display: grid; place-items: center; width: 22px; height: 22px; margin-left: -6px; border: 1.5px solid var(--ink); border-radius: 50%; color: var(--ivory); }
.sides { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
section { display: grid; gap: 6px; align-content: start; }
h3 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 8px; font-size: 15px; }
h3 small { font-size: 12.5px; font-weight: 500; color: var(--text); }
.cash { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.cash span { flex: none; }
.cash .input { min-width: 0; padding-inline: 10px; }
.row { display: flex; align-items: center; gap: 8px; min-width: 0; min-height: 44px; padding: 4px 10px; border: 1.5px solid var(--border); border-radius: 12px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); text-align: left; transition: transform .18s var(--ease-spring), box-shadow .14s; }
.row:active:enabled { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
.row b { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 600; }
.row small { flex: none; font-size: 12px; color: var(--text); }
.row[aria-pressed='true'] { border-color: var(--accent); background: var(--accent-bg); }
.row:disabled { opacity: .45; }
.dot { flex: none; width: 13px; height: 13px; border: 1px solid var(--ink); border-radius: 4px; }
.free { background: #f0c455; border-radius: 50%; }
.none { font-size: 13px; color: var(--text-faint); }
.foot { display: flex; align-items: center; gap: 14px; }
.foot p { flex: 1; font-size: 13px; line-height: 1.5; }
@media (max-width: 480px) { .sides { gap: 10px; } .row { padding-inline: 8px; gap: 6px; } .row small { font-size: 11px; } .cash span { display: none; } }
</style>
