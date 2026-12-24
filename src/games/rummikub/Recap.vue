<script setup lang="ts">
/** 多局赛中一局的结果：剩牌点数、本局得分与累计。等真人确认后开下一局，多人时带倒计时。 */
import { Flag, Minimize2, Trophy } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import RollingNumber from '../../components/ui/RollingNumber.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { type RummiState, totalsOf, waitingFor } from './rules'

const props = defineProps<{ s: RummiState; nameOf: (seat: number) => string; canGo: boolean; clock: () => number }>()
const emit = defineEmits<{ go: []; fold: [] }>()
const last = computed(() => props.s.rounds.at(-1)!)
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))
const rows = computed(() => {
  const totals = totalsOf(props.s)
  return totals.map((sum, seat) => ({ seat, sum, score: last.value.scores[seat]!, pips: last.value.pips[seat]!, win: last.value.winners.includes(seat) }))
    .sort((a, b) => Number(b.win) - Number(a.win) || b.score - a.score)
})
const title = computed(() => `${last.value.winners.map(props.nameOf).join('、')}${last.value.how === 'out' ? '出完了手牌' : '剩的点数最少'}`)
const left = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => { left.value = props.s.restUntil ? Math.max(0, Math.ceil((props.s.restUntil - props.clock()) / 1000)) : 0 }
onMounted(() => { tick(); timer = setInterval(tick, 500) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="veil">
    <section class="recap" role="dialog" aria-label="本局结果">
      <header><Trophy :size="24" /><div><h3>{{ title }}</h3><p>第 {{ s.round }}/{{ s.options.rounds }} 局{{ last.how === 'stuck' ? ' · 牌池摸空，按比赢家多出的点数记分' : '' }}</p></div><button type="button" class="fold" aria-label="收起，看桌面" @click="emit('fold')"><Minimize2 :size="17" /></button></header>
      <table>
        <thead><tr><th scope="col">玩家</th><th scope="col">剩牌</th><th scope="col">本局</th><th scope="col">累计</th></tr></thead>
        <tbody><tr v-for="row in rows" :key="row.seat" :class="{ win: row.win }"><th scope="row">{{ nameOf(row.seat) }}</th><td class="num">{{ row.pips }} 点</td><td class="num score" :class="{ minus: row.score < 0 }">{{ signed(row.score) }}</td><td class="num"><RollingNumber :value="row.sum" /></td></tr></tbody>
      </table>
      <footer>
        <UiButton v-if="canGo" variant="primary" data-act="ready" @click="emit('go')"><Flag :size="16" />下一局</UiButton>
        <p v-else>等{{ waitingFor(s).map(nameOf).join('、') }}看完结果</p>
        <small v-if="left" class="num">{{ left }} 秒后自动开始</small>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 20; inset: 0; display: grid; place-items: center; padding: 10px; overflow-y: auto; background: var(--scrim); }
.recap { width: min(440px, 100%); padding: 18px 20px; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .recap { animation: come .34s var(--ease-spring) backwards; } }
@keyframes come { from { opacity: 0; transform: translateY(18px) scale(.96); } }
header { display: flex; align-items: center; gap: 12px; } header > svg { flex: none; color: var(--warning); } header div { flex: 1; min-width: 0; } h3 { font-size: 16.5px; } header p { font-size: 12.5px; line-height: 1.5; }
.fold { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 11px; background: var(--surface-2); color: var(--text); }
table { width: 100%; margin-top: 12px; border-collapse: collapse; font-size: 14px; } th, td { padding: 7px 6px; text-align: right; color: var(--text-h); } tr > :first-child { max-width: 130px; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; } thead th { color: var(--text); font-size: 12px; font-weight: 500; } tbody tr { border-top: 1px solid var(--border); } tbody th { font-weight: 550; }
.win > * { background: var(--accent-bg); } .score { color: var(--success); font-weight: 700; } .minus { color: var(--danger); }
footer { display: flex; align-items: center; gap: 12px; margin-top: 14px; font-size: 13.5px; } footer small { margin-left: auto; font-size: 12px; }
/* 手机横屏：按钮挪到标题右边，省出一行 */
@container (max-height: 330px) {
  .veil { padding: 4px 10px; } .recap { display: grid; grid-template: 'head foot' auto 'list list' auto / minmax(0, 1fr) auto; align-items: center; gap: 2px 10px; width: min(500px, 100%); padding: 8px 14px 10px; }
  header { grid-area: head; } h3 { font-size: 14.5px; } header > svg { width: 20px; } table { grid-area: list; margin-top: 2px; font-size: 13px; line-height: 1.45; } th, td { padding: 3px 6px; } footer { grid-area: foot; margin: 0; font-size: 12px; }
}
</style>
