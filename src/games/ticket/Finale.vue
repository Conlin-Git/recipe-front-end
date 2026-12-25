<script setup lang="ts">
/** 终局明细：逐张翻开车票，再算最长铁路，开了环球旅客房规最后还有这一项。每个人各项相加就是总分。 */
import { ChevronDown, ChevronUp, FastForward } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import TicketCard from './TicketCard.vue'
import { TICKETS } from './data'
import { SEAT_COLOR, SEAT_MARK } from './palette'
import type { Player, Tally } from './rules'

const props = defineProps<{
  tally: Tally[]
  players: Player[]
  names: string[]
  /** 已经翻开的车票张数（按座位、车票顺序数） */
  open: number
  /** 最长铁路亮出来没有 */
  trail: boolean
  /** 环球旅客亮出来没有 */
  globe: boolean
  running: boolean
  looking: string | null
  /** 复盘时先收起来，别挡住图 */
  tucked?: boolean
}>()
const emit = defineEmits<{ skip: []; ticket: [seat: number, ticket: number]; trail: [seat: number] }>()
const folded = ref(!!props.tucked)
const rows = computed(() => {
  let index = 0
  return props.tally.map((t, seat) => {
    const list = props.players[seat]!.tickets!.map((id) => ({ id, made: t.made.includes(id), shown: index++ < props.open }))
    const seen = list.filter((x) => x.shown), add = (made: boolean) => seen.filter((x) => x.made === made).reduce((n, x) => n + TICKETS[x.id]!.points, 0)
    const gained = add(true), lost = -add(false) || 0, bonus = props.trail ? t.bonus : 0, trip = props.globe ? t.globe ?? 0 : 0
    return { seat, list, rail: t.rail, gained, lost, bonus, longest: t.longest, trip, made: t.made.length, travel: t.globe !== undefined, total: t.rail + gained + lost + bonus + trip }
  })
})
const best = computed(() => Math.max(...rows.value.map((r) => r.total)))
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
</script>

<template>
  <section class="finale" :class="{ folded }" aria-label="终局明细">
    <header><b>终局明细</b><small>点车票或最长铁路，在图上看路线</small>
      <button v-if="running" type="button" class="skip" @click="emit('skip')"><FastForward :size="16" />跳过</button>
      <button v-else type="button" class="skip" :aria-expanded="!folded" @click="folded = !folded"><component :is="folded ? ChevronUp : ChevronDown" :size="16" />{{ folded ? '展开' : '收起' }}</button>
    </header>
    <div v-show="!folded" class="rows">
      <article v-for="r in rows" :key="r.seat" :class="{ top: !running && r.total === best }">
        <p class="line"><svg viewBox="-9 -9 18 18" aria-hidden="true"><rect x="-9" y="-9" width="18" height="18" rx="5" :fill="SEAT_COLOR[r.seat]" /><path :d="SEAT_MARK[r.seat]" fill="#fffdf7" /></svg><b>{{ names[r.seat] }}</b><em class="num"><RollingNumber :value="r.total" /><small>分</small></em></p>
        <p class="sums num"><span>线路<b>{{ r.rail }}</b></span><span>完成<b class="plus">{{ signed(r.gained) }}</b></span><span>未完成<b class="minus">{{ r.lost }}</b></span>
          <button type="button" :class="{ on: looking === `trail-${r.seat}` }" :disabled="running" @click="emit('trail', r.seat)">最长 {{ trail ? r.longest : '…' }} 节<b :class="{ plus: r.bonus }">{{ trail ? signed(r.bonus) : '…' }}</b></button>
          <span v-if="r.travel">环球旅客 {{ globe ? `${r.made} 张` : '' }}<b :class="{ plus: r.trip }">{{ globe ? signed(r.trip) : '…' }}</b></span></p>
        <div class="fares"><button v-for="x in r.list" :key="x.id" type="button" class="flip" :class="{ shown: x.shown }" :disabled="running || !x.shown" @click="emit('ticket', r.seat, x.id)"><TicketCard v-if="x.shown" :ticket="x.id" :state="x.made ? 'made' : 'lost'" :picked="looking === `ticket-${x.id}`" /><span v-else class="veil">车票</span></button></div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.finale { display: flex; flex-direction: column; gap: 8px; min-height: 0; padding: 10px 12px 12px; border: 1.5px solid var(--border-strong); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow-3); }
.folded { align-self: end; }
header { display: flex; align-items: center; gap: 8px; color: var(--text-h); } header b { flex: none; font-size: 15px; } header small { flex: 1; min-width: 0; overflow: hidden; color: var(--text); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.skip { flex: none; display: inline-flex; align-items: center; gap: 5px; min-height: 40px; padding: 0 12px; border: 1.5px solid var(--border-strong); border-radius: 11px; background: var(--surface-2); box-shadow: 0 2px 0 var(--edge-3d); color: var(--text-h); font-size: 13px; }
.rows { display: grid; gap: 8px; min-height: 0; overflow-y: auto; }
article { display: grid; gap: 5px; padding: 8px 10px; border-radius: 12px; background: var(--surface-2); } .top { box-shadow: inset 0 0 0 2px var(--brass); }
.line { display: flex; align-items: center; gap: 7px; color: var(--text-h); } .line svg { flex: none; width: 16px; height: 16px; } .line b { flex: 1; min-width: 0; overflow: hidden; font-size: 13.5px; text-overflow: ellipsis; white-space: nowrap; } .line em { font-size: 18px; font-style: normal; font-weight: 800; } .line small { margin-left: 2px; font-size: 11.5px; font-weight: 500; }
.sums { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; color: var(--text); font-size: 12px; } .sums b { margin-left: 4px; color: var(--text-h); font-size: 13px; } .sums .plus { color: var(--emerald); } .sums .minus { color: var(--rose); }
.sums button { min-height: 40px; padding: 0 9px; border: 1.5px solid var(--border-strong); border-radius: 9px; background: var(--surface); color: var(--text-h); font-size: 12px; } .sums .on { border-color: var(--accent); background: var(--accent-bg); }
.fares { display: flex; flex-wrap: wrap; gap: 6px; } .flip { min-height: 40px; padding: 0; border: 0; border-radius: 9px; background: none; }
.veil { display: grid; place-items: center; min-width: 118px; height: 40px; border-radius: 9px; background: repeating-linear-gradient(45deg, #b8502c 0 7px, #c4603c 7px 14px); box-shadow: inset 0 0 0 1.5px var(--ink); color: #fdeeb4; font-size: 12px; }
/* 外壳的「查看结果」按钮浮在底部中间：末尾留一截，滚到底时最后一位不会被挡住 */
@container ttr ((max-width: 859px) or (max-height: 519px)) { .rows { padding-bottom: 52px; } }
@media (prefers-reduced-motion: no-preference) { .shown { animation: flip .34s var(--ease-out) backwards; } @keyframes flip { from { opacity: .2; transform: rotateX(80deg); } } }
</style>
