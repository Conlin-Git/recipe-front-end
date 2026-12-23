<script setup lang="ts">
/** 玩家筹码条 + 所选玩家的资产，按颜色分组。看自己的资产时可直接盖房、拆房、抵押、赎回。 */
import { Landmark } from 'lucide-vue-next'
import { computed } from 'vue'
import type { Seat } from '../core/types'
import { GROUP_NAMES, GROUPS, lotAt, STATION, UTILITY } from './data'
import { buildProblem, canManage, canRaise, hasSet, mortgageProblem, mortgageValue, netWorth, redeemCost, redeemProblem, rentOf, sellProblem, type MonopolyAction, type MonopolyState } from './rules'
import { GROUP_COLORS, levelText, money, SEAT_COLORS, TOKENS } from './ui'

const props = defineProps<{ s: MonopolyState; me: Seat | null; names: string[]; can: boolean; busy: boolean; floats: Array<{ id: number; seat: Seat; amount: number }> }>()
const emit = defineEmits<{ act: [action: MonopolyAction]; inspect: [at: number] }>()
const shown = defineModel<Seat>({ required: true })
const mine = computed(() => shown.value === props.me)
const player = computed(() => props.s.players[shown.value]!)
const groups = computed(() => GROUPS.flatMap((lots, group) => {
  const owned = lots.filter((at) => props.s.owner[at] === shown.value)
  return owned.length ? [{ group, lots: owned, total: lots.length, set: owned.length === lots.length && group < STATION }] : []
}))
const rent = (at: number) => (props.s.mortgaged[at] ? '抵押中' : lotAt(at).group === UTILITY ? `点数 ×${rentOf(props.s, at, 1)}` : `租 ${money(rentOf(props.s, at, 0))}`)
interface Op { type: 'build' | 'sell' | 'mortgage' | 'redeem'; label: string; amount: number; problem: string | null }
function ops(at: number): Op[] {
  const { s, me } = props
  if (!mine.value || me === null || s.phase === 'over') return []
  const { house } = lotAt(at), level = s.houses[at]!, list: Op[] = []
  const off = !props.can ? '还没轮到你' : null
  if (hasSet(s, at) && house && level < 5 && !s.mortgaged[at]) list.push({ type: 'build', label: level === 4 ? '升酒店' : '盖房', amount: -house, problem: off ?? (canManage(s, me) ? buildProblem(s, me, at) : '现在不能盖房') })
  if (level) list.push({ type: 'sell', label: '拆', amount: house / 2, problem: off ?? (canRaise(s, me) ? sellProblem(s, me, at) : '现在不能拆房') })
  else if (s.mortgaged[at]) list.push({ type: 'redeem', label: '赎回', amount: -redeemCost(at), problem: off ?? (canManage(s, me) ? redeemProblem(s, me, at) : '现在不能赎回') })
  else list.push({ type: 'mortgage', label: '抵押', amount: mortgageValue(at), problem: off ?? (canRaise(s, me) ? mortgageProblem(s, me, at) : '现在不能抵押') })
  return list
}
</script>

<template>
  <section class="assets">
    <div class="chips" role="tablist" aria-label="查看玩家资产">
      <button v-for="(q, seat) in s.players" :key="seat" type="button" role="tab" :aria-selected="shown === seat" class="chip-p" :class="{ on: shown === seat, now: s.turn === seat && s.phase !== 'over', out: q.out }" :style="{ '--c': SEAT_COLORS[seat] }" @click="shown = seat">
        <span class="face"><component :is="TOKENS[seat]" :size="15" /><i class="coin" :data-coin="seat" /></span>
        <span class="info"><b>{{ seat === me ? '我' : names[seat] }}</b><small class="num">{{ q.out ? '破产' : q.cash }}</small></span>
        <em v-for="f in floats.filter((x) => x.seat === seat)" :key="f.id" class="num" :class="{ minus: f.amount < 0 }">{{ f.amount > 0 ? '+' : '' }}{{ f.amount }}</em>
      </button>
      <span class="bank" title="银行剩余房屋与酒店"><Landmark :size="15" /><small class="num">房 {{ s.bank.houses }}<br>店 {{ s.bank.hotels }}</small><i class="coin" data-coin="bank" /></span>
    </div>
    <h3>{{ mine ? '我的资产' : `${names[shown]} 的资产` }}<span class="num">总值 {{ money(player.out ? 0 : netWorth(s, shown)) }}</span><span v-if="player.pardons.length">出狱卡 ×{{ player.pardons.length }}</span></h3>
    <p v-if="!groups.length" class="none">{{ player.out ? '已经破产' : '还没有地产，走到空地就能买' }}</p>
    <div class="list">
      <div v-for="g in groups" :key="g.group" class="group" :style="{ '--g': GROUP_COLORS[g.group] }">
        <p class="cap"><i />{{ GROUP_NAMES[g.group] }}<span>{{ g.set ? '已集齐' : `${g.lots.length} / ${g.total}` }}</span></p>
        <div v-for="at in g.lots" :key="at" class="lot" :class="{ pawned: s.mortgaged[at] }">
          <button type="button" class="title" :aria-label="`查看${lotAt(at).name}地契`" @click="emit('inspect', at)"><b>{{ lotAt(at).name }}</b><small>{{ rent(at) }}{{ s.houses[at] ? ` · ${levelText(s.houses[at]!)}` : '' }}</small></button>
          <button v-for="o in ops(at)" :key="o.type" type="button" class="op press" :class="{ up: o.type === 'build' }" :disabled="!!o.problem || busy" :title="o.problem ?? undefined" @click="emit('act', { type: o.type, at })">{{ o.label }}<small class="num">{{ o.amount > 0 ? '+' : '−' }}{{ Math.abs(o.amount) }}</small></button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.assets { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.chips { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 6px; }
.chip-p { position: relative; display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 44px; padding: 4px 4px 4px 5px; border: 2px solid transparent; border-radius: 13px; background: var(--surface-2); color: var(--text-h); text-align: left; transition: border-color .2s, background-color .2s; }
.chip-p.on { border-color: var(--c); background: var(--surface); }
.chip-p.out { opacity: .5; }
.face { position: relative; flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--c); color: #fff; }
.now .face { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--c); }
.info { min-width: 0; line-height: 1.25; }
.info b { display: block; overflow: hidden; font-size: 12.5px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.info small { display: block; font-size: 13px; font-weight: 700; letter-spacing: -.02em; }
.face .coin { position: absolute; right: -4px; bottom: -3px; }
.coin { flex: none; display: inline-block; width: 11px; height: 11px; border: 1.5px solid #b57a10; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffe89a, #e9ab2b); }
.chip-p em { position: absolute; right: 6px; top: -8px; padding: 0 7px; border-radius: 9px; background: #1f8a4c; color: #fff; font-size: 13px; font-style: normal; font-weight: 700; animation: float 1.3s var(--ease-out) both; pointer-events: none; }
.chip-p em.minus { background: #c9372c; }
@keyframes float { 0% { transform: translateY(12px); opacity: 0; } 18%, 70% { opacity: 1; } 100% { transform: translateY(-14px); opacity: 0; } }
.bank { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; padding: 3px 7px; border-radius: 13px; background: var(--surface-2); font-size: 12px; line-height: 1.3; }
h3 { flex: none; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; font-size: 14px; }
h3 span { font-size: 12.5px; font-weight: 500; color: var(--text); }
.none { font-size: 13.5px; color: var(--text-faint); }
.list { min-height: 0; overflow-y: auto; display: grid; gap: 8px; align-content: start; overscroll-behavior: contain; padding-bottom: 4px; }
.group { border: 1px solid var(--border); border-left: 5px solid var(--g); border-radius: 12px; background: var(--surface); }
.cap { display: flex; align-items: center; gap: 6px; padding: 5px 10px 0; font-size: 12px; }
.cap i { width: 9px; height: 9px; border-radius: 3px; background: var(--g); }
.cap span { margin-left: auto; }
.lot { display: flex; align-items: center; gap: 6px; padding: 3px 7px 5px 4px; }
.title { flex: 1; min-width: 0; min-height: 40px; padding: 0 6px; border: 0; border-radius: 8px; background: none; text-align: left; line-height: 1.3; }
.title:hover { background: var(--surface-2); }
.title b { display: block; font-size: 14.5px; color: var(--text-h); }
.title small { font-size: 12px; color: var(--text); }
.pawned .title b { text-decoration: line-through; text-decoration-color: var(--text-faint); }
.op { flex: none; display: grid; place-items: center; min-width: 52px; min-height: 40px; padding: 0 8px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-2); color: var(--text-h); font-size: 13px; font-weight: 600; line-height: 1.2; }
.op small { font-size: 11px; font-weight: 500; color: var(--text); }
.op.up:enabled { border-color: transparent; background: #1f8a4c; color: #fff; }
.op.up:enabled small { color: #d9f5e4; }
.op:disabled { opacity: .42; }
</style>
