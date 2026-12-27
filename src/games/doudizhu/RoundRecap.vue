<script setup lang="ts">
/** 一局的结果：谁赢了、倍数怎么来的、每人得失和剩下的牌。局间到时自动继续，真人都点了就提前开始。 */
import { ArrowRight, Minimize2 } from 'lucide-vue-next'
import { computed } from 'vue'
import { useSeconds } from './clock'
import UiButton from '../../components/ui/UiButton.vue'
import MiniCards from './MiniCards.vue'
import RoleIcon from './RoleIcon.vue'
import { type DdzState, stakeOf, totalsOf } from './rules'

const props = defineProps<{ s: DdzState; nameOf: (seat: number) => string; me: number | null; canGo: boolean; clock: () => number; waiting: string }>()
const emit = defineEmits<{ go: []; fold: [] }>()
const r = computed(() => props.s.records.at(-1)!)
const over = computed(() => props.s.phase === 'over')
const lordWon = computed(() => r.value.out === r.value.landlord)
const totals = computed(() => totalsOf(props.s))
/** 倍数的来历：各项相乘等于总倍数 */
const factors = computed(() => {
  const { bid, robs, bombs, spring } = r.value, blown = bombs.reduce((a, b) => a + b, 0)
  const effective = r.value.countedBombs
  const factor = effective !== undefined ? `${blown} 炸计 ${effective} 次 ×${2 ** effective}` : blown ? `炸弹 ${blown} 个 ×${2 ** blown}` : ''
  return [props.s.options.rob ? '叫地主 1' : `叫 ${bid} 分`, robs ? `抢 ${robs} 次 ×${2 ** robs}` : '', factor, spring ? `${spring === 'anti' ? '反春天' : '春天'} ×2` : ''].filter(Boolean)
})
/** 有人加倍时每个人按几倍算：农民是他和地主之间的倍数，地主是两份 */
function shareOf(seat: number): string {
  const { landlord, doubled, times } = r.value
  if (!doubled?.some(Boolean)) return ''
  const own = doubled[seat] ? '加倍 · ' : ''
  return seat === landlord ? `${own}${[0, 1, 2].filter((i) => i !== landlord).map((i) => times * stakeOf(landlord, i, doubled)).join(' 加 ')} 倍` : `${own}和地主 ${times * stakeOf(landlord, seat, doubled)} 倍`
}
const rows = computed(() => [0, 1, 2].map((seat) => ({ seat, share: shareOf(seat), gain: r.value.gains[seat]!, total: totals.value[seat]!, lord: seat === r.value.landlord, hand: props.s.hands[seat]! })).sort((a, b) => b.gain - a.gain))
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

const left = useSeconds(() => props.s.restUntil, () => props.clock())
</script>

<template>
  <div class="veil">
    <section class="recap" data-table-keep aria-live="polite">
      <header>
        <RoleIcon class="seal" :landlord="lordWon" />
        <div><h3>{{ lordWon ? '地主赢了' : '农民赢了' }}<b class="num" :class="{ stamped: r.times >= 8 }">{{ r.times }} 倍</b></h3><p>第 {{ s.round }}/{{ s.options.rounds }} 局 · {{ factors.join(' · ') }}</p></div>
        <button type="button" class="fold" aria-label="收起，看牌桌" data-tip="收起，看看牌桌" @click="emit('fold')"><Minimize2 :size="17" /></button>
      </header>
      <ul>
        <li v-for="row in rows" :key="row.seat" :class="{ win: row.gain > 0, self: row.seat === me }">
          <RoleIcon class="face" :landlord="row.lord" /><b class="name">{{ nameOf(row.seat) }}</b><strong class="num" :class="{ minus: row.gain < 0 }">{{ signed(row.gain) }}</strong><small class="num">共 {{ signed(row.total) }}</small>
          <span class="rest"><em v-if="row.share" class="share num">{{ row.share }}</em><template v-if="row.hand.length"><em>剩 {{ row.hand.length }} 张</em><MiniCards :cards="row.hand" /></template><em v-else>出完了</em></span>
        </li>
      </ul>
      <footer v-if="!over">
        <UiButton v-if="canGo" variant="primary" @click="emit('go')">下一局<ArrowRight :size="17" /></UiButton>
        <p v-else-if="waiting">{{ waiting }}</p>
        <small v-if="left" class="num">{{ left }} 秒后自动开始</small>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 18; inset: 0; display: grid; place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 55%, transparent); }
.recap { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 12px; width: min(470px, 100%); max-height: 100%; padding: 16px 18px; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .veil { animation: veil .2s backwards; } .recap { animation: arrive .36s var(--ease-spring) backwards; } }
@keyframes veil { from { opacity: 0; } }
@keyframes arrive { from { opacity: 0; transform: scale(.92) translateY(18px); } }
header { display: flex; align-items: center; gap: 12px; } header > div { flex: 1; min-width: 0; }
.seal { font-size: 42px; }
h3 { display: flex; align-items: baseline; gap: 10px; font-size: 18px; line-height: 1.4; } h3 b { color: var(--amber); font-size: 16px; } header p { font-size: 13px; line-height: 1.55; }
.fold { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 1.5px solid var(--border-strong); border-radius: 12px; background: var(--surface); color: var(--text-h); box-shadow: 0 2px 0 var(--edge-3d); } .fold:active { transform: translateY(2px); box-shadow: 0 0 0 var(--edge-3d); }
ul { display: grid; gap: 8px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
li { display: grid; grid-template: 'face name gain total' auto 'face rest rest rest' auto / auto minmax(0, 1fr) auto auto; align-items: center; gap: 3px 10px; padding: 8px 14px 9px 10px; border: 1.5px solid transparent; border-radius: 14px; background: var(--surface-2); }
.win { background: var(--emerald-bg); } .self { border-color: var(--accent-border); }
.face { grid-area: face; align-self: start; font-size: 28px; }
.name { grid-area: name; overflow: hidden; color: var(--text-h); font-size: 14.5px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
strong { grid-area: gain; color: var(--emerald); font-size: 18px; font-weight: 800; } .minus { color: var(--rose); } li small { grid-area: total; min-width: 46px; color: var(--text); font-size: 12.5px; text-align: right; }
.rest { grid-area: rest; display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px; min-height: 22px; } .rest em { color: var(--text); font-size: 12px; font-style: normal; } .rest .share { color: var(--amber); font-weight: 650; }
footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 16px; min-height: 44px; } footer p { color: var(--text-h); font-size: 14px; } footer small { font-size: 12.5px; }
/* 手机横屏：三个人并排 */
@container ddz (min-width: 540px) and (max-height: 479.98px) {
  .veil { padding: 6px; } .recap { grid-template: 'head foot' auto 'list list' minmax(0, 1fr) / minmax(0, 1fr) auto; gap: 8px 14px; width: min(720px, 100%); padding: 9px 14px 11px; } header { grid-area: head; } footer { grid-area: foot; } ul { grid-area: list; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .seal { font-size: 34px; } li { grid-template: 'face name gain' auto 'face total total' auto 'rest rest rest' auto / auto minmax(0, 1fr) auto; align-content: start; gap: 1px 10px; } li small { text-align: left; } .rest { margin-top: 5px; } .face { font-size: 22px; } .rest { align-content: start; }
  .fold { order: -1; }
}
h3 .stamped { padding: 1px 6px; border: 2px solid var(--accent); border-image: var(--nib-sm); border-radius: 8px 6px 9px 5px; color: var(--accent); transform: rotate(-5deg); }
@media (prefers-reduced-motion: no-preference) {
  h3 .stamped { animation: stamp .32s .18s var(--ease-spring) backwards; }
}
@keyframes stamp { from { opacity: 0; transform: scale(1.6) rotate(-14deg); } }
@container ddz (max-height: 260px) {
  .veil { padding: 3px; }
  .recap { gap: 5px; padding: 5px 9px; }
  header { gap: 6px; }
  header p, footer small { font-size: 11px; }
  .seal { font-size: 22px; }
  h3 { gap: 6px; font-size: 15px; }
  h3 b { font-size: 14px; }
  ul { gap: 4px; }
  li { padding: 4px; gap: 1px 4px; }
  footer { gap: 4px; }
}
</style>
