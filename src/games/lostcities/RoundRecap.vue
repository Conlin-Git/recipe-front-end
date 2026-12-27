<script setup lang="ts">
/** 多局之间的小结：五条线各一行，加上满八奖励，合起来就是这一局的得分；下面是累计。 */
import { Check, Minimize2 } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import UiButton from '../../components/ui/UiButton.vue'
import { paint, signed } from './art'
import { type LostState, nextStarter, TERRAINS, totalOf } from './rules'
import TerrainIcon from './TerrainIcon.vue'

const props = defineProps<{ s: LostState; me: number; nameOf: (seat: number) => string; canGo: boolean; clock: () => number; waiting: string }>()
const emit = defineEmits<{ go: []; fold: [] }>()
const score = computed(() => props.s.history.at(-1)!)
const order = computed(() => [props.me, 1 - props.me])
const title = computed(() => { const [a, b] = score.value.scores as [number, number]; return a === b ? `第 ${props.s.round} 局打平` : `${props.nameOf(a > b ? 0 : 1)}拿下第 ${props.s.round} 局` })
const left = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => { left.value = props.s.restUntil ? Math.max(0, Math.ceil((props.s.restUntil - props.clock()) / 1000)) : 0 }
onMounted(() => { tick(); timer = setInterval(tick, 500) })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="veil">
    <section class="recap" aria-live="polite">
      <header><div><h3>{{ title }}</h3><p>下一局由{{ nameOf(nextStarter(s)) }}先手</p></div><button type="button" class="fold" aria-label="收起，看牌桌" data-tip="收起，看看牌桌" @click="emit('fold')"><Minimize2 :size="17" /></button></header>
      <div class="sheet">
        <table>
          <thead><tr><th scope="col">探险线</th><th v-for="seat in order" :key="seat" scope="col">{{ nameOf(seat) }}</th></tr></thead>
          <tbody>
            <tr v-for="(t, c) in TERRAINS" :key="t.key"><th scope="row"><i :style="paint(c)"><TerrainIcon :color="c" /></i>{{ t.name }}</th><td v-for="seat in order" :key="seat" class="num" :class="{ owing: score.nets[seat]![c]! < 0, idle: !s.lines[seat]![c]!.length }">{{ s.lines[seat]![c]!.length ? signed(score.nets[seat]![c]!) : '未开' }}</td></tr>
            <tr v-if="score.camps"><th scope="row">补给驿路</th><td v-for="seat in order" :key="seat" class="num">{{ score.camps[seat] }}</td></tr>
            <tr><th scope="row">满八奖励</th><td v-for="seat in order" :key="seat" class="num" :class="{ idle: !score.bonus[seat] }">{{ score.bonus[seat] ? signed(score.bonus[seat]!) : '无' }}</td></tr>
          </tbody>
          <tfoot><tr><th scope="row">本局得分</th><td v-for="seat in order" :key="seat" class="num">{{ signed(score.scores[seat]!) }}</td></tr><tr><th scope="row">累计</th><td v-for="seat in order" :key="seat" class="num">{{ signed(totalOf(s, seat)) }}</td></tr></tfoot>
        </table>
      </div>
      <footer><UiButton v-if="canGo" variant="primary" @click="emit('go')"><Check :size="17" />下一局</UiButton><p v-else>{{ waiting }}</p><small v-if="left" class="num">{{ left }} 秒后自动开始</small></footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: absolute; z-index: 18; inset: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: 10px; background: color-mix(in srgb, var(--canvas) 55%, transparent); }
.recap { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10px; width: min(420px, 100%); max-height: 100%; padding: 16px 18px; border: 1.5px solid var(--border-strong); border-radius: 20px; background: var(--surface); box-shadow: var(--shadow-3); }
@media (prefers-reduced-motion: no-preference) { .veil { animation: veil .2s backwards; } .recap { animation: arrive .36s var(--ease-spring) backwards; } }
@keyframes veil { from { opacity: 0; } }
@keyframes arrive { from { opacity: 0; transform: scale(.92) translateY(18px); } }
header { display: flex; align-items: center; gap: 12px; } header > div { flex: 1; min-width: 0; } h3 { font-size: 17px; line-height: 1.4; } header p { font-size: 13px; line-height: 1.5; }
.fold { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border: 0; border-radius: 12px; background: var(--surface-2); color: var(--text); }
.sheet { min-height: 0; overflow-y: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.4; }
th, td { padding: 6px 8px; border-top: 1px solid var(--border); text-align: right; white-space: nowrap; } tr > :first-child { padding-left: 2px; text-align: left; } thead th { max-width: 110px; overflow: hidden; border: 0; font-size: 12.5px; font-weight: 500; text-overflow: ellipsis; }
tbody th { font-weight: 500; color: var(--text-h); } td { color: var(--success); font-weight: 700; } td.owing { color: var(--danger); } td.idle { color: var(--text); font-weight: 400; font-size: 13px; }
tfoot th, tfoot td { color: var(--text-h); font-weight: 750; } tfoot tr:first-child > * { border-top: 2px solid var(--border-strong); }
th i { display: inline-grid; place-items: center; width: 21px; height: 21px; margin-right: 8px; border-radius: 6px; background: var(--tone); box-shadow: inset 0 0 0 1.200px var(--ink); color: var(--tone-ink); font-size: 13px; vertical-align: middle; translate: 0 -1px; }
footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px 14px; min-height: 44px; } footer p { color: var(--text-h); font-size: 14px; } footer small { font-size: 12.5px; }
/* 手机横屏：按钮挪到标题旁边，把高度都留给表格 */
@container lostcities (max-height: 430px) {
  .veil { padding: 4px; } .recap { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) auto; gap: 4px 12px; width: min(560px, 100%); padding: 5px 14px 7px; } .sheet { grid-area: 2 / 1 / 3 / 3; } footer { grid-area: 1 / 2; min-height: 40px; } header { flex-direction: row-reverse; } header p { display: none; }
  th, td { padding-block: 0; font-size: 12px; line-height: 1.4; } thead th { font-size: 11.500px; } td.idle { font-size: 12px; } th i { width: 14px; height: 14px; border-radius: 4px; font-size: 10px; }
}
/* 横屏复盘只剩窄窄一条，先保证看得到牌桌 */
@container lostcities (max-height: 200px) { .veil { display: none; } }
</style>
